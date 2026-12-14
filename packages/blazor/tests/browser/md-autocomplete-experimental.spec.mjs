import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { delayServerTransport } from './transport-latency.mjs';

const path = '/md-autocomplete-experimental';
const shellSelector = 'awc-shell[data-awc-kind="awc-autocomplete"]';
const entry = url => /\/core\/components\/awc-autocomplete(?:\.[^/.]+)?\.js$/.test(url.pathname);
const field = (page, name = 'Destination') => page.getByRole('combobox', { name, exact: true });
const press = (page, name) => page.getByRole('button', { name, exact: true }).click();

async function openLab(page) {
  await page.goto(path);
  const input = field(page);
  await expect(page.locator(shellSelector)).toHaveAttribute('data-awc-ready', /\battached\b/);
  await expect(input).toHaveValue('Boston');
  return input;
}

scenario('Experimental MdAutocomplete filters a query without committing and selects by keyboard', engines, async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 850 }, reducedMotion: 'reduce' });
  try {
    const input = await openLab(page);
    await expect(input).toHaveAttribute('aria-autocomplete', 'list');
    await press(page, 'Focus field');
    await expect(input).toBeFocused();
    await input.fill('sea');
    await expect(page.getByTestId('last-query')).toHaveText('sea');
    await expect(page.getByTestId('bound-city')).toHaveText('bos');
    await expect(input).toHaveValue('sea');
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    const seattle = page.getByRole('option', { name: /Seattle/ });
    await expect(seattle).toBeVisible();
    await expect(page.getByRole('option', { name: /Boston/ })).toHaveCount(0);
    await input.press('ArrowDown');
    await expect(seattle).toBeFocused();
    await seattle.press('Enter');
    await expect(page.getByTestId('bound-city')).toHaveText('sea');
    await expect(input).toHaveValue('Seattle');
    await expect(input).toHaveAttribute('aria-expanded', 'false');
    await press(page, 'Save destination');
    await expect(page.getByTestId('submitted-city')).toHaveText('sea');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(402);
  } finally { await page.close(); }
});

scenario('Experimental MdAutocomplete resets the same value and updates a selected label without an edit', engines, async ({ browser }) => {
  // The narrow layout puts the toolbar beneath the open options menu.
  const page = await browser.newPage({ viewport: { width: 402, height: 850 }, reducedMotion: 'reduce' });
  try {
    const input = await openLab(page);
    const original = await input.elementHandle();
    await input.fill('san');
    await expect(page.getByTestId('last-query')).toHaveText('san');
    await expect(input).toHaveValue('san');
    await expect(page.getByTestId('bound-city')).toHaveText('bos');
    const rename = page.getByRole('button', { name: 'Rename Boston', exact: true });
    await input.press('F3');
    await expect(rename).toHaveAttribute('aria-pressed', 'true');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('san');
    await expect(page.getByRole('option', { name: /San Jose/ })).toBeVisible();
    // F2 issues the reset without an outside click or focus loss.
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await input.press('F2');
    await expect(input).toHaveValue('Boston Logan');
    await expect(input).toHaveAttribute('aria-expanded', 'false');
    await expect(input).toBeFocused();
    await expect(page.getByTestId('bound-city')).toHaveText('bos');
    await expect(page.getByTestId('selection-changes')).toHaveText('0');
    await press(page, 'Show options');
    await expect(page.getByRole('option', { name: /Seattle/ })).toBeVisible();
    await expect(page.getByRole('option', { name: /Boston Logan/ })).toBeVisible();
    // F3 updates the selected label while the menu stays open and owns pointer hits.
    await input.press('F3');
    await expect(rename).toHaveAttribute('aria-pressed', 'false');
    await expect(input).toHaveValue('Boston');
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('option', { name: /Boston Logan/ })).toHaveCount(0);
    await expect(page.getByRole('option', { name: /Boston/ })).toBeVisible();
    await expect(page.getByTestId('bound-city')).toHaveText('bos');
    await expect(page.getByTestId('selection-changes')).toHaveText('0');
    await expect(page.getByTestId('last-query')).toHaveText('san');
    expect(await input.evaluate((element, previous) => element === previous, original)).toBe(true);
    await original.dispose();
  } finally { await page.close(); }
});

scenario('Experimental MdAutocomplete keeps filtered rows during the normal close transition', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  try {
    const input = await openLab(page);
    await input.fill('san');
    await expect(page.getByRole('option', { name: /San Jose/ })).toBeVisible();
    await expect(page.getByRole('option')).toHaveCount(1);

    await page.locator('awc-autocomplete').evaluate(host => {
      const menu = host.shadowRoot.querySelector('awc-menu');
      const surface = menu.shadowRoot.querySelector('[part="surface"]');
      const samples = [];
      window.autocompleteClosingRows = samples;
      const observe = () => {
        if (menu.classList.contains('md-menu--closing')) {
          const opacity = Number(getComputedStyle(surface).opacity);
          if (opacity > 0) samples.push(menu.querySelectorAll('awc-menu-item').length);
        } else if (samples.length) {
          window.autocompleteClosingDone = true;
          return;
        }
        requestAnimationFrame(observe);
      };
      requestAnimationFrame(observe);
    });

    await input.press('F2');
    await expect(input).toHaveValue('Boston');
    await expect.poll(() => page.evaluate(() => window.autocompleteClosingDone)).toBe(true);
    const rows = await page.evaluate(() => window.autocompleteClosingRows);
    expect(rows.length).toBeGreaterThan(0);
    expect([...new Set(rows)]).toEqual([1]);
    await press(page, 'Show options');
    await expect(page.getByRole('option', { name: /Seattle/ })).toBeVisible();
  } finally { await page.close(); }
});

scenario('Experimental MdAutocomplete clears required selection and commits free text after composition', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    const input = await openLab(page);
    await press(page, 'Clear value');
    await expect(page.getByTestId('bound-city')).toHaveText('');
    await expect(input).toHaveValue('');
    await press(page, 'Save destination');
    await expect(page.getByText('Choose a destination.', { exact: true }).last()).toBeVisible();
    await expect(page.getByTestId('submitted-city')).toHaveText('');
    await press(page, 'Allow free text');
    await input.fill('New port');
    await input.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
    await expect(page.getByTestId('last-query')).toHaveText('New port');
    await expect(page.getByTestId('bound-city')).toHaveText('');
    await input.press('Enter');
    await expect(page.getByTestId('bound-city')).toHaveText('New port');
    await press(page, 'Save destination');
    await expect(page.getByTestId('submitted-city')).toHaveText('New port');
    await expect(page.getByText('Choose a destination.', { exact: true })).toHaveCount(0);
  } finally { await page.close(); }
});

scenario('Experimental MdAutocomplete keeps soft-disabled input focusable without accepting edits', engines, async ({ browser }) => {
  const page = await browser.newPage();
  try {
    const input = await openLab(page);
    await press(page, 'Soft disable');
    await expect(input).toHaveAttribute('readonly');
    await press(page, 'Focus field');
    await expect(input).toBeFocused();
    await input.press('X');
    await input.press('ArrowDown');
    await expect(input).toHaveValue('Boston');
    await expect(input).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('bound-city')).toHaveText('bos');
    await press(page, 'Show options');
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await expect(input).toHaveAttribute('readonly');
  } finally { await page.close(); }
});

scenario('Experimental MdAutocomplete uses the option value as a label and reconciles native form reset', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    const input = await openLab(page);
    await input.fill('Lima');
    const lima = page.getByRole('option', { name: 'Lima', exact: true });
    await expect(lima).toBeVisible();
    await input.press('ArrowDown');
    await expect(lima).toBeFocused();
    await lima.press('Enter');
    await expect(input).toHaveValue('Lima');
    await expect(page.getByTestId('bound-city')).toHaveText('Lima');
    await expect(page.getByTestId('selection-changes')).toHaveText('1');
    await press(page, 'Browser reset');
    await expect(input).toHaveValue('Lima');
    await expect(page.locator('awc-autocomplete')).toHaveJSProperty('value', 'Lima');
    await expect(page.getByTestId('selection-changes')).toHaveText('1');
    await press(page, 'Save destination');
    await expect(page.getByTestId('submitted-city')).toHaveText('Lima');
  } finally { await page.close(); }
});

scenario('Experimental MdAutocomplete submits the in-flight selection through delayed Server transport', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let transport;
  try {
    transport = await delayServerTransport(page);
    const input = await openLab(page);
    await input.fill('sea');
    const option = page.getByRole('option', { name: /Seattle/ });
    await expect(option).toBeVisible();
    const before = transport.measure();
    await option.evaluate(element => {
      element.click();
      document.querySelector('awc-autocomplete').closest('form').requestSubmit();
    });
    await expect(page.getByTestId('bound-city')).toHaveText('sea');
    await expect(page.getByTestId('submitted-city')).toHaveText('sea');
    transport.assertUsed(before);
  } finally {
    transport?.stop();
    await page.close();
  }
});

scenario('Experimental MdAutocomplete displays the latest selection on the first editable frame', engines, async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 850 }, reducedMotion: 'no-preference' });
  const requested = Promise.withResolvers();
  const release = Promise.withResolvers();
  try {
    await page.addInitScript(() => {
      const sample = () => {
        const host = document.querySelector('awc-autocomplete');
        const field = host?.shadowRoot?.querySelector('awc-text-field');
        const input = field?.shadowRoot?.querySelector('input');
        if (!input || input.closest('[inert]') || host.inert || getComputedStyle(input).visibility !== 'visible' ||
            !input.getBoundingClientRect().width) {
          requestAnimationFrame(sample);
          return;
        }
        window.autocompleteFirstFrame = {
          value: input.value, role: input.getAttribute('role'),
          width: Math.round(host.getBoundingClientRect().width),
          transitioning: field.getAnimations({ subtree: true }).some(animation => animation instanceof CSSTransition),
        };
      };
      requestAnimationFrame(sample);
    });
    await page.route(entry, async route => {
      requested.resolve();
      await release.promise;
      await route.continue();
    });
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await requested.promise;
    await press(page, 'Rename Boston');
    await press(page, 'Change label');
    await expect(page.getByRole('button', { name: 'Change label', exact: true })).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => window.autocompleteFirstFrame)).toBeUndefined();
    release.resolve();
    await expect(field(page, 'Arrival city')).toHaveValue('Boston Logan');
    const width = await page.locator('awc-autocomplete').evaluate(host => Math.round(host.getBoundingClientRect().width));
    await expect.poll(() => page.evaluate(() => window.autocompleteFirstFrame)).toEqual({
      value: 'Boston Logan', role: 'combobox', width, transitioning: false,
    });
  } finally {
    release.resolve();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.close();
  }
});

scenario('Experimental MdAutocomplete recovers after the Core module fails to load', engines, async ({ browser }) => {
  const page = await browser.newPage();
  try {
    await page.route(entry, route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    const shell = page.locator(shellSelector);
    const notice = shell.getByRole('alert');
    await expect(notice).toBeVisible({ timeout: 30_000 });
    await expect(field(page)).toHaveCount(0);
    await page.unroute(entry);
    await notice.getByRole('button', { name: 'Retry' }).click();
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
    await expect(field(page)).toHaveValue('Boston');
    await expect(notice).toHaveCount(0);
  } finally { await page.close(); }
});
