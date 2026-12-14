import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-stepper-experimental';
const host = page => page.locator('awc-stepper');
const shell = page => page.locator('awc-shell[data-awc-kind="awc-stepper"]');
const step = (page, key) => host(page).locator(`awc-step[value="${key}"]`);
const current = (page, key) => expect(step(page, key)).toHaveAttribute('aria-current', 'step');
const header = (page, key, name) => step(page, key).getByRole('button', { name });
const model = page => page.getByTestId('active-step');
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function ready(page) {
  await expect(page.getByTestId('runtime')).toHaveText('Server');
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
  await expect(host(page).getByRole('listitem')).toHaveCount(4);
}

scenario('Experimental Stepper preserves Core validation, keyboard navigation and Finish', engines, async ({ browser }, testInfo) => {
  const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    await ready(page);
    await expect(page.getByRole('navigation', { name: 'Checkout progress' })).toBeVisible();
    await current(page, 'account');
    await expect(button(page, 'Continue')).toBeDisabled();
    await expect(header(page, 'review', /Review/)).toBeDisabled();
    await button(page, 'Enable Continue').click();
    await expect(button(page, 'Continue')).toBeEnabled();

    // Synchronous cancellation remains in Core's normal DOM event path.
    await host(page).evaluate(element => element.addEventListener('mdBeforeChange', event => event.preventDefault(), { once: true }));
    await button(page, 'Continue').press('Enter');
    await current(page, 'account');
    await expect(page.getByTestId('step-changes')).toHaveText('0');

    await button(page, 'Continue').press('Enter');
    await expect(model(page)).toHaveText('shipping');
    await current(page, 'shipping');
    await expect(step(page, 'account')).toHaveAttribute('completed', '');
    await expect(page.getByTestId('step-change')).toHaveText('account:shipping');

    await header(page, 'account', /Account/).press('Space');
    await expect(model(page)).toHaveText('account');
    await button(page, 'Continue').click();
    await expect(model(page)).toHaveText('shipping');
    await button(page, 'Continue').press('Space');
    await expect(model(page)).toHaveText('review');
    await current(page, 'review');
    await expect(step(page, 'skip')).not.toHaveAttribute('completed');
    await expect(page.getByTestId('step-change')).toHaveText('shipping:review');

    await button(page, 'Finish').click();
    await expect(page.getByTestId('step-completions')).toHaveText('1');
    await expect(page.getByTestId('step-changes')).toHaveText('4');
  } finally { await page.close(); }
});

scenario('Experimental Stepper preserves keyed identity, text and progress across dynamic updates', engines, async ({ browser }, testInfo) => {
  const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    await ready(page);
    await button(page, 'Enable Continue').click();
    await button(page, 'Continue').click();
    await expect(model(page)).toHaveText('shipping');
    const order = () => host(page).locator(':scope > awc-step').evaluateAll(steps => steps.map(item => item.getAttribute('value')));
    await step(page, 'shipping').evaluate(element => { window.__shippingStep = element; });

    await button(page, 'Update shipping text').click();
    const region = step(page, 'shipping').getByRole('region', { name: 'Shipping' });
    await expect.poll(() => region.evaluate(panel =>
      panel.querySelector('slot').assignedNodes({ flatten: true }).map(node => node.textContent).join('')
    )).toBe('Keep <strong>this</strong> as text.');
    await expect(step(page, 'shipping').locator('strong')).toHaveCount(0);
    await expect(step(page, 'account')).toHaveAttribute('completed', '');

    await button(page, 'Reverse steps').click();
    await expect.poll(order).toEqual(['review', 'skip', 'shipping', 'account']);
    expect(await step(page, 'shipping').evaluate(element => element === window.__shippingStep)).toBe(true);
    await current(page, 'shipping');
    await expect(step(page, 'account')).toHaveAttribute('completed', '');

    await header(page, 'shipping', /Shipping/).focus();
    await button(page, 'Remove shipping').evaluate(element => element.click());
    await expect(step(page, 'shipping')).toHaveCount(0);
    await current(page, 'review');
    await expect(header(page, 'review', /Review/)).toBeFocused();
    await expect(model(page)).toHaveText('shipping');

    await button(page, 'Add shipping').click();
    await current(page, 'shipping');
    await button(page, 'Activate review').click();
    await current(page, 'review');
    await expect(model(page)).toHaveText('review');
    await expect(page.getByTestId('step-changes')).toHaveText('1');
  } finally { await page.close(); }
});

scenario('Experimental Stepper gives a visible retry when the Core module fails', engines, async ({ browser }, testInfo) => {
  const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
  try {
    const entry = url => /\/core\/components\/awc-stepper(?:\.[^/.]+)?\.js$/.test(url.pathname);
    await page.route(entry, route => route.fulfill({ status: 404, body: 'Unavailable' }));
    await page.goto(path);
    const retry = page.getByRole('button', { name: /retry/i });
    await expect(retry).toBeVisible({ timeout: 25_000 });
    await page.unroute(entry);
    await retry.click();
    await ready(page);
    await current(page, 'account');
  } finally { await page.close(); }
});


scenario('Experimental Stepper restores header focus when a model update hides the focused vertical panel', engines, async ({ browser }, testInfo) => {
  const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    await ready(page);
    await button(page, 'Toggle orientation').click();
    await expect(host(page)).toHaveJSProperty('orientation', 'vertical');
    await button(page, 'Enable Continue').click();
    await expect(button(page, 'Continue')).toBeEnabled();
    await button(page, 'Continue').focus();
    await expect(button(page, 'Continue')).toBeFocused();
    await button(page, 'Activate review').evaluate(element => element.click());
    await current(page, 'review');
    await expect(header(page, 'review', /Review/)).toBeFocused();

    const external = button(page, 'Activate account');
    await external.focus();
    await external.evaluate(element => element.click());
    await current(page, 'account');
    await expect(external).toBeFocused();
    await expect(page.getByTestId('step-changes')).toHaveText('0');
  } finally { await page.close(); }
});

scenario('Mixed Stepper panels keep headers in order without viewport overflow', engines, async ({ browser }) => {
  for (const width of [402, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    try {
      await page.goto('/md-stepper-experimental');
      const stepper = page.locator('awc-stepper');
      await expect(stepper.locator('awc-step')).toHaveCount(4);
      await expect(page.locator('awc-shell[data-awc-kind="awc-stepper"]')).toHaveAttribute('data-awc-ready', /\battached\b/);
      const geometry = await stepper.locator('awc-step').evaluateAll(steps => ({
        width: document.documentElement.scrollWidth,
        centers: steps.map(step => {
          const label = step.shadowRoot.querySelector('[part="label"]').getBoundingClientRect();
          return label.x + label.width / 2;
        }),
      }));
      expect(geometry.width).toBe(width);
      expect(geometry.centers).toEqual([...geometry.centers].sort((a, b) => a - b));
      await expect(page.getByText('Enter your account information.')).toBeVisible();
    } finally { await page.close(); }
  }
});
