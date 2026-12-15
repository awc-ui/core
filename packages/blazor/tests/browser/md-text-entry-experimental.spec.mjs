import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { delayServerTransport, observeControlChannel } from './transport-latency.mjs';

const searchPath = '/md-search-experimental';
const otpPath = '/md-otp-field-experimental';
const query = (page, name = 'Find a book') => page.getByRole('combobox', { name, exact: true });
const codeCells = page => page.locator('awc-otp-field input[part="cell"]');
const press = (page, name) => page.getByRole('button', { name, exact: true }).click();
const shell = (page, kind) => page.locator(`awc-shell[data-awc-kind="${kind}"]`);
const coreEntry = kind => url => new RegExp(`/core/components/${kind}(?:[.][^/.]+)?[.]js$`).test(url.pathname);

async function pasteCode(cell, code) {
  await cell.evaluate((input, value) => {
    const event = new Event('paste', { bubbles: true, cancelable: true, composed: true });
    Object.defineProperty(event, 'clipboardData', { value: { getData: () => value } });
    input.dispatchEvent(event);
  }, code);
}

scenario('Experimental MdSearch binds immediately, debounces fetches, and handles Enter outside composition', engines, async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 850 }, reducedMotion: 'reduce' });
  try {
    await page.goto(searchPath);
    const input = query(page);
    await expect(shell(page, 'awc-search')).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(input).toHaveValue('forest');
    await press(page, 'Focus query');
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute('aria-expanded', 'false');
    await input.fill('  river  ');
    await expect(page.getByTestId('bound-query')).toHaveText('  river  ', { useInnerText: false });
    expect(await page.getByTestId('bound-query').textContent()).toBe('  river  ');
    await expect(page.getByTestId('searched-query')).toHaveText('river');
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await input.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
    await expect(page.getByTestId('entered-query')).toBeEmpty();
    await input.press('Enter');
    await expect(page.getByTestId('entered-query')).toHaveText('river');
    await press(page, 'Save query');
    await expect.poll(() => page.getByTestId('saved-query').textContent()).toBe('  river  ');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(402);
  } finally { await page.close(); }
});

scenario('Experimental MdSearch keeps the same editor through updates, reset, and disable', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.goto(searchPath);
    const input = query(page);
    await expect(input).toHaveValue('forest');
    const original = await input.elementHandle();
    await input.fill('lake');
    await expect(page.getByTestId('bound-query')).toHaveText('lake');
    await press(page, 'Reset query');
    await expect(input).toHaveValue('forest');
    await expect(page.getByTestId('bound-query')).toHaveText('forest');
    await press(page, 'Rename search');
    const renamed = query(page, 'Library query');
    expect(await renamed.evaluate((current, old) => current === old, original)).toBe(true);
    await original.dispose();
    await press(page, 'Disable search');
    await expect(renamed).toBeDisabled();
    await press(page, 'Disable search');
    await expect(renamed).toBeEnabled();
    await expect(renamed).toHaveValue('forest');
  } finally { await page.close(); }
});

scenario('Experimental MdSearch clears a prefilled query and prevents hidden or disabled Clear activation', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.goto(searchPath);
    const input = query(page);
    await expect(input).toHaveValue('forest');
    const clear = page.getByRole('button', { name: 'Clear search', exact: true });
    await press(page, 'Disable search');
    await expect(clear).toBeDisabled();
    await press(page, 'Disable search');
    await press(page, 'Show loading');
    await expect(clear).toBeDisabled();
    await expect(input).toHaveValue('forest');
    await press(page, 'Show loading');
    await clear.click();
    await expect(page.getByTestId('bound-query')).toBeEmpty();
    await expect(page.getByTestId('search-events')).toHaveText('1');
    await expect(page.getByTestId('searched-query')).toBeEmpty();
  } finally { await page.close(); }
});

scenario('Experimental MdSearch flushes a new query before delayed form submission', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let transport;
  try {
    transport = await delayServerTransport(page);
    await page.goto(searchPath);
    const input = query(page);
    await expect(shell(page, 'awc-search')).toHaveAttribute('data-awc-ready', /\battached\b/);
    const before = transport.measure();
    await input.evaluate(editor => {
      editor.value = 'ocean';
      editor.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      document.querySelector('awc-search').closest('form').requestSubmit();
    });
    await expect(page.getByTestId('saved-query')).toHaveText('ocean');
    transport.assertUsed(before);
  } finally {
    transport?.stop();
    await page.close();
  }
});

scenario('Experimental MdSearch waits for composition before releasing the form', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.goto(searchPath);
    const input = query(page);
    await expect(shell(page, 'awc-search')).toHaveAttribute('data-awc-ready', /\battached\b/);
    await input.evaluate(editor => {
      editor.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, composed: true }));
      editor.value = 'draft';
      editor.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, isComposing: true }));
      document.querySelector('awc-search').closest('form').requestSubmit();
    });
    await expect(page.getByTestId('saved-query')).toBeEmpty();
    await expect(page.getByTestId('bound-query')).toHaveText('forest');
    await input.evaluate(editor => {
      editor.value = 'final query';
      editor.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, composed: true }));
      editor.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
    });
    await expect(page.getByTestId('saved-query')).toHaveText('final query');
  } finally { await page.close(); }
});

scenario('Experimental MdSearch discards queued query callbacks after an authoritative reset', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    const channel = await observeControlChannel(page, 0);
    await page.goto(searchPath);
    const input = query(page);
    await expect(shell(page, 'awc-search')).toHaveAttribute('data-awc-ready', /\battached\b/);
    await page.evaluate(() => window.__awcLatency.holds.set('ocean', null));
    await input.fill('ocean');
    await expect.poll(async () => (await channel.calls()).some(call => call.held)).toBe(true);
    await input.press('Enter');
    await press(page, 'Reset query');
    await expect(input).toHaveValue('forest');
    await page.evaluate(() => window.__awcLatency.holds.get('ocean')());
    await expect.poll(async () => (await channel.calls()).some(call => call.held && call.acknowledgedAt)).toBe(true);
    const calls = await channel.calls();
    expect(calls.filter(({ message }) => ['mdSearch', 'mdSubmit'].includes(message.name))).toHaveLength(0);
    await expect(page.getByTestId('bound-query')).toHaveText('forest');
    await expect(page.getByTestId('searched-query')).toBeEmpty();
    await expect(page.getByTestId('entered-query')).toBeEmpty();
  } finally { await page.close(); }
});

scenario('Experimental MdOtpField validates partial codes, distributes paste, and resets without persisting the code', engines, async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 402, height: 850 }, reducedMotion: 'reduce' });
  try {
    await page.addInitScript(() => {
      const original = ElementInternals.prototype.setFormValue;
      window.otpRestorationState = [];
      ElementInternals.prototype.setFormValue = function(value, state) {
        if (value === '246810') window.otpRestorationState.push(state);
        return arguments.length === 2 ? original.call(this, value, state) : original.call(this, value);
      };
    });
    await page.goto(otpPath);
    const cells = codeCells(page);
    await expect(shell(page, 'awc-otp-field')).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(cells).toHaveCount(6);
    await expect(cells.first()).toHaveAccessibleName('Character 1 of 6');
    await expect(cells.first()).toHaveAttribute('autocomplete', 'one-time-code');
    await press(page, 'Focus code');
    await expect(cells.first()).toBeFocused();
    await cells.first().press('2');
    await expect(cells.nth(1)).toBeFocused();
    await expect(page.getByTestId('code-length')).toHaveText('1');
    await press(page, 'Verify code');
    await expect(page.locator('.validation-message')).toBeVisible();
    await expect(page.getByTestId('verified-code')).toBeEmpty();

    await pasteCode(cells.nth(1), '24 68-10');
    await expect.poll(() => cells.evaluateAll(inputs => inputs.map(input => input.value).join(''))).toBe('246810');
    await expect(page.getByTestId('code-length')).toHaveText('6');
    await expect(page.getByTestId('completions')).toHaveText('1');
    await expect.poll(() => page.evaluate(() => window.otpRestorationState)).toContain('');
    expect(await page.evaluate(() => window.otpRestorationState.every(value => value === ''))).toBe(true);
    await press(page, 'Verify code');
    await expect(page.getByTestId('verified-code')).toHaveText('Verified');
    await press(page, 'Mask characters');
    await expect(cells.first()).toHaveAttribute('type', 'password');
    await press(page, 'Clear code');
    await expect(page.getByTestId('code-length')).toHaveText('0');
    await expect(cells.first()).toHaveValue('');

    await pasteCode(cells.first(), '246810');
    await expect(page.getByTestId('code-length')).toHaveText('6');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(402);
    expect(await page.evaluate(() => [localStorage, sessionStorage].some(storage =>
      Object.values(storage).some(value => value.includes('246810'))))).toBe(false);
    await page.reload();
    await expect(cells.first()).toHaveValue('');
    await expect(page.getByTestId('code-length')).toHaveText('0');
  } finally { await page.close(); }
});

scenario('Experimental MdOtpField flushes a complete paste before delayed automatic submission', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let transport;
  try {
    transport = await delayServerTransport(page);
    await page.goto(otpPath);
    const cells = codeCells(page);
    await expect(shell(page, 'awc-otp-field')).toHaveAttribute('data-awc-ready', /\battached\b/);
    await press(page, 'Submit when complete');
    await expect(page.locator('awc-otp-field')).toHaveJSProperty('autoSubmit', true);
    const before = transport.measure();
    await pasteCode(cells.first(), '246810');
    await expect(page.getByTestId('verified-code')).toHaveText('Verified');
    await expect(page.getByTestId('completion-at-submit')).toHaveText('1');
    await expect(page.getByTestId('completions')).toHaveText('1');
    transport.assertUsed(before);
  } finally {
    transport?.stop();
    await page.close();
  }
});

for (const { kind, path, editor, initial } of [
  { kind: 'awc-search', path: searchPath, editor: query, initial: 'forest' },
  { kind: 'awc-otp-field', path: otpPath, editor: page => codeCells(page).first(), initial: '' },
]) {
  scenario(`Experimental ${kind} remains inert for delayed assets and recovers after failure`, engines, async ({ browser }) => {
    const page = await browser.newPage();
    const entry = coreEntry(kind);
    const release = Promise.withResolvers();
    try {
      await page.route(entry, async route => {
        await release.promise;
        await route.fulfill({ status: 404, contentType: 'text/javascript', body: '' });
      });
      const requested = page.waitForRequest(request => entry(new URL(request.url())), { timeout: 15_000 });
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await requested;
      await expect(editor(page)).toHaveCount(0);
      if (kind === 'awc-search') await press(page, 'Focus query');
      release.resolve();
      const notice = shell(page, kind).locator('[data-awc-startup-failure]');
      await expect(notice).toBeVisible({ timeout: 30_000 });
      await page.unroute(entry);
      await notice.getByRole('button', { name: 'Retry' }).click();
      await expect(shell(page, kind)).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
      await expect(editor(page)).toHaveValue(initial);
      await expect(notice).toHaveCount(0);
    } finally {
      release.resolve();
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await page.close();
    }
  });
}
