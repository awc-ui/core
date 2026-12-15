import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-accordion-experimental';
const host = page => page.locator('awc-accordion');
const shell = page => page.locator('awc-shell[data-awc-kind="awc-accordion"]');
const header = (page, name) => host(page).getByRole('button', { name, exact: true });
const model = page => page.getByTestId('expanded');

async function ready(page) {
  await expect(page.getByTestId('runtime')).toHaveText('Server');
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
  await expect(host(page).locator(':scope > awc-accordion-item')).toHaveCount(4);
}

scenario('Experimental Accordion keeps Core keyboard semantics and one typed toggle per gesture', engines, async ({ browser }, testInfo) => {
  const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    await ready(page);
    const overview = header(page, 'Overview');
    const details = header(page, 'Details');
    const unavailable = header(page, 'Unavailable');
    await expect(unavailable).toBeDisabled();
    await expect(host(page).getByRole('heading', { name: 'Overview', level: 2 })).toBeVisible();
    await overview.focus();
    await overview.press('Enter');
    await expect(model(page)).toHaveText('overview');
    await expect(overview).toHaveAttribute('aria-expanded', 'true');
    await expect(host(page).getByRole('region', { name: 'Overview' })).toBeVisible();

    await overview.press('ArrowDown');
    await expect(details).toBeFocused();
    await details.press('Space');
    await expect(model(page)).toHaveText('details');
    await expect(overview).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('toggle')).toHaveText('details:open');
    await expect(page.getByTestId('toggle-count')).toHaveText('2');
    const region = host(page).getByRole('region', { name: 'Details' });
    await expect(region).toBeVisible();
    await expect.poll(() => region.evaluate(panel =>
      panel.querySelector("slot").assignedNodes({ flatten: true }).map(node => node.textContent).join("")
    )).toBe('Keep <strong>this</strong> as text.');
    await expect(host(page).locator('awc-accordion-item strong')).toHaveCount(0);
    const validLink = await details.evaluate(button => {
      const root = button.getRootNode();
      const panel = root.getElementById(button.getAttribute('aria-controls'));
      return panel?.getAttribute('aria-labelledby') === button.id;
    });
    expect(validLink).toBe(true);

    await page.getByRole('button', { name: 'Allow multiple' }).click();
    await expect(host(page)).toHaveJSProperty('exclusive', false);
    await overview.press('Enter');
    await expect(model(page)).toHaveText('details,overview');
    await expect(details).toHaveAttribute('aria-expanded', 'true');
    await expect(overview).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('toggle-count')).toHaveText('3');

    await page.getByRole('button', { name: 'Limit to one' }).click();
    await expect(host(page)).toHaveJSProperty('exclusive', true);
    await expect(details).toHaveAttribute('aria-expanded', 'false');
    await overview.press('Enter');
    await expect(model(page)).toBeEmpty();
    await expect(details).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('toggle-count')).toHaveText('4');
  } finally { await page.close(); }
});

scenario('Experimental Accordion retains keyed children through moves and handles dynamic removal', engines, async ({ browser }, testInfo) => {
  const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
  try {
    await page.goto(path);
    await ready(page);
    await header(page, 'Details').click();
    await expect(model(page)).toHaveText('details');
    const order = () => host(page).locator(':scope > awc-accordion-item').evaluateAll(items => items.map(item => item.getAttribute('value')));
    await host(page).evaluate(element => { window.__accordionDetails = [...element.children].find(item => item.value === 'details'); });
    await page.getByRole('button', { name: 'Reverse items' }).click();
    await expect.poll(order).toEqual(['notes', 'details', 'unavailable', 'overview']);
    expect(await host(page).evaluate(element => [...element.children].find(item => item.value === 'details') === window.__accordionDetails)).toBe(true);
    await expect(header(page, 'Details')).toHaveAttribute('aria-expanded', 'true');
    await header(page, 'Details').press('ArrowDown');
    await expect(header(page, 'Overview')).toBeFocused();

    // Keep focus on the item during a circuit-driven removal.
    await header(page, 'Details').focus();
    await page.getByRole('button', { name: 'Remove details' }).evaluate(button => button.click());
    await expect(header(page, 'Details')).toHaveCount(0);
    await expect(model(page)).toBeEmpty();
    await expect(header(page, 'Overview')).toBeFocused();
    await page.getByRole('button', { name: 'Add details' }).click();
    await expect.poll(order).toEqual(['notes', 'unavailable', 'overview', 'details']);
    await page.getByRole('button', { name: 'Expand overview' }).click();
    await expect(model(page)).toHaveText('overview');
    await expect(header(page, 'Overview')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('toggle-count')).toHaveText('1');
  } finally { await page.close(); }
});

scenario('Experimental Accordion exposes a retry after its Core module fails', engines, async ({ browser }, testInfo) => {
  const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
  try {
    const entry = url => /\/core\/components\/awc-accordion(?:\.[^/.]+)?\.js$/.test(url.pathname);
    await page.route(entry, route => route.fulfill({ status: 404, body: 'Unavailable' }));
    await page.goto(path);
    const retry = page.getByRole('button', { name: /retry/i });
    await expect(retry).toBeVisible({ timeout: 25_000 });
    await page.unroute(entry);
    await retry.click();
    await ready(page);
    await header(page, 'Notes').click();
    await expect(model(page)).toHaveText('notes');
  } finally { await page.close(); }
});

scenario('Experimental Accordion streams an exact toggle value and survives reset to an inline value', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
    const oversized = [];
    page.on('console', message => { if (message.text().includes('AWC2002')) oversized.push(message.text()); });
    try {
      await page.goto(path + '?large=true');
      await expect(page.getByTestId('runtime')).toHaveText('Server');
      await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
      const initialKeys = await host(page).evaluate(element => element.value);
      expect(initialKeys).toHaveLength(64);
      expect(Buffer.byteLength(JSON.stringify(initialKeys))).toBeGreaterThan(31_744);
      await page.evaluate(() => {
        const original = window.DotNet.createJSStreamReference;
        window.accordionStreams = [];
        window.DotNet.createJSStreamReference = function (blob) {
          window.accordionStreams.push(blob.size);
          return original.call(this, blob);
        };
      });

      const toggleCount = page.getByTestId('toggle-count');
      const toggle = page.getByTestId('toggle');
      const toggleValue = page.getByTestId('toggle-value');
      const details = header(page, 'Details');
      await details.press('Enter');
      await expect(toggleCount).toHaveText('1');
      await expect(toggle).toHaveText('details:open');
      const opened = [...initialKeys, 'details'].join(',');
      await expect(model(page)).toHaveText(opened);
      await expect(toggleValue).toHaveText(opened);

      await details.press('Space');
      await expect(toggleCount).toHaveText('2');
      await expect(toggle).toHaveText('details:closed');
      await expect(model(page)).toHaveText(initialKeys.join(','));
      await expect(toggleValue).toHaveText(initialKeys.join(','));

      await page.getByRole('button', { name: 'Expand overview' }).click();
      await expect(model(page)).toHaveText('overview');
      await expect(header(page, 'Overview')).toHaveAttribute('aria-expanded', 'true');
      await expect(toggleCount).toHaveText('2');
      await header(page, 'Notes').press('Enter');
      await expect(toggleCount).toHaveText('3');
      await expect(toggle).toHaveText('notes:open');
      await expect(model(page)).toHaveText('overview,notes');
      await expect(toggleValue).toHaveText('overview,notes');

      const streams = await page.evaluate(() => window.accordionStreams);
      expect(streams).toHaveLength(2);
      expect(streams.every(size => size > 31_744)).toBe(true);
      expect(oversized).toEqual([]);
    } finally { await page.close(); }
  });
