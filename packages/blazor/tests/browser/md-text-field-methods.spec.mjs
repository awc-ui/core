import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const entry = url => /\/core\/components\/awc-text-field(?:\.[^/.]+)?\.js$/.test(url.pathname);
const route = '/md-text-field-methods';

scenario('A public FocusAsync call waits for Core then focuses the actual editor', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  let release;
  try {
    const pending = new Promise(resolve => { release = resolve; });
    await page.route(entry, async request => { await pending; await request.continue(); });
    await page.goto(route, { waitUntil: 'commit' });
    const shell = page.getByTestId('method-lab').locator('awc-shell');
    await expect(shell).toHaveAttribute('data-awc-ready', /\bblazor-connected\b/);
    await page.getByTestId('focus-method').click();
    await expect(page.getByTestId('method-result')).toHaveText('Requested');
    await expect(shell).not.toHaveAttribute('data-awc-ready', /\battached\b/);

    release();
    await expect(page.getByTestId('method-result')).toHaveText('Focused');
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(page.getByRole('textbox', { name: 'Display name' })).toBeFocused();
  } finally {
    release?.();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

scenario('Public TextField methods preserve typed selection and validity results', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto(route);
    const shell = page.getByTestId('method-lab').locator('awc-shell');
    const input = page.getByRole('textbox', { name: 'Display name' });
    const result = page.getByTestId('method-result');
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await page.getByTestId('select-method').click();
    await expect(result).toHaveText('Selected');
    expect(await input.evaluate(editor => [editor.selectionStart, editor.selectionEnd])).toEqual([0, 12]);

    await page.getByTestId('check-method').click();
    await expect(result).toHaveText('Valid');
    await page.getByTestId('mark-invalid').click();
    await expect(result).toHaveText('Invalid');
    await page.getByTestId('clear-invalid').click();
    await expect(result).toHaveText('Valid');
  } finally {
    await context.close();
  }
});

scenario('A focus call that times out never becomes a later focus when the asset arrives', engines, async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  let release;
  try {
    await page.addInitScript(() => {
      window.awcLateFieldFocus = 0;
      document.addEventListener('focus', event => {
        if (event.target.localName === 'awc-text-field') window.awcLateFieldFocus++;
      }, true);
    });
    const pending = new Promise(resolve => { release = resolve; });
    await page.route(entry, async request => { await pending; await request.continue(); });
    await page.goto(route, { waitUntil: 'commit' });
    const shell = page.getByTestId('method-lab').locator('awc-shell');
    await expect(shell).toHaveAttribute('data-awc-ready', /\bblazor-connected\b/);
    await page.getByTestId('focus-method').click();
    await expect(page.getByTestId('method-result')).toHaveText('Requested');
    await expect(page.getByTestId('method-result')).toHaveText('setFocus was not ready', { timeout: 20_000 });
    await expect(shell).toHaveAttribute('data-awc-ready', /\bfailed\b/);

    release();
    await expect.poll(() => page.evaluate(() => Boolean(customElements.get('awc-text-field')))).toBe(true);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await page.evaluate(() => window.awcLateFieldFocus)).toBe(0);
    await expect(page.getByTestId('method-result')).toHaveText('setFocus was not ready');
  } finally {
    release?.();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});
