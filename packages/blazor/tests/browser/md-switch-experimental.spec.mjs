import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { observeControlChannel } from './transport-latency.mjs';

const path = '/md-switch-experimental';
const shell = page => page.locator('awc-shell[data-awc-kind="awc-switch"]');
const toggle = page => page.getByRole('switch', { name: 'Enable alerts', exact: true });
const model = page => page.getByTestId('alerts-model');
const saved = page => page.getByTestId('alerts-saved');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const submission = control => control.evaluate(host => new FormData(host.closest('form')).get('alerts'));

async function open(page) {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  return ready(page);
}

async function ready(page) {
  await expect(page.getByTestId('runtime')).toHaveText('Server', { timeout: 30_000 });
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
  const control = toggle(page);
  await expect(control).toBeVisible();
  await expect(control).toHaveAttribute('aria-checked', 'false');
  await expect(model(page)).toHaveText('false');
  return control;
}

scenario('Experimental MdSwitch binds the named Core switch and keeps keyboard focus when soft-disabled', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL });
    try {
      const control = await open(page);
      await control.press('Space');
      await expect(control).toHaveAttribute('aria-checked', 'true');
      await expect(model(page)).toHaveText('true');

      await button(page, 'Soft disable').click();
      await expect(control).toHaveAttribute('aria-disabled', 'true');
      // The switch precedes the submit button in the tab order.
      await button(page, 'Save alerts').focus();
      await page.keyboard.press('Shift+Tab');
      await expect(control).toBeFocused();
      await page.keyboard.press('Space');
      await expect(control).toHaveAttribute('aria-checked', 'true');
      await expect(model(page)).toHaveText('true');

      await button(page, 'Turn off from model').click();
      await expect(model(page)).toHaveText('false');
      await expect(control).toHaveAttribute('aria-checked', 'false');
      await expect.poll(() => submission(control)).toBeNull();
    } finally {
      await page.close();
    }
  });

scenario('Experimental MdSwitch enforces required, flushes a held edit, and repairs native reset', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL });
    try {
      const channel = await observeControlChannel(page, 0);
      const control = await open(page);
      await expect(control).toHaveAttribute('aria-required', 'true');
      await expect.poll(() => submission(control)).toBeNull();

      // The browser's constraint validation must stop the initial form submission.
      await button(page, 'Save alerts').click();
      await expect(control).toHaveAttribute('aria-invalid', 'true');
      await expect(saved(page)).toBeEmpty();
      expect((await channel.calls()).some(call => call.message.type === 'submitRequested')).toBe(false);

      // Hold the real bridge edit before .NET while the browser is already valid.
      await page.evaluate(() => { window.__awcLatency.holds.set(true, null); });
      await control.press('Space');
      await expect(control).toHaveAttribute('aria-checked', 'true');
      await expect(control).not.toHaveAttribute('aria-invalid', 'true');
      await expect.poll(() => submission(control)).toBe('enabled');
      await button(page, 'Save alerts').click();
      await expect.poll(async () => (await channel.calls()).some(call =>
        call.message.type === 'submitRequested')).toBe(true);
      const calls = await channel.calls();
      const edit = calls.find(call => call.message.type === 'edit');
      const request = calls.find(call => call.message.type === 'submitRequested');
      expect(edit).toMatchObject({ held: true, message: { value: true } });
      expect(request.message.after).toEqual({
        bindingGeneration: edit.message.bindingGeneration,
        baseRevision: edit.message.baseRevision,
        sequence: edit.message.sequence,
      });
      await expect(model(page)).toHaveText('false');
      await expect(saved(page)).toBeEmpty();

      await page.evaluate(() => { window.__awcLatency.holds.get(true)(); });
      await expect(model(page)).toHaveText('true');
      await expect(saved(page)).toHaveText('true');
      await channel.assertUsed();

      const beforeReset = (await channel.calls()).length;
      await control.evaluate(host => host.closest('form').reset());
      await expect.poll(async () => (await channel.calls()).slice(beforeReset).some(call =>
        call.message.type === 'nonEdit' && call.message.source === 'formReset' &&
        call.message.value === false && call.acknowledgedAt !== undefined &&
        call.reply?.type === 'value' && call.reply.directive === 'apply' &&
        call.reply.value === true)).toBe(true);
      await expect(control).toHaveAttribute('aria-checked', 'true');
      await expect(model(page)).toHaveText('true');
      await expect.poll(() => submission(control)).toBe('enabled');
      expect((await channel.calls()).slice(beforeReset).filter(call => call.message.type === 'edit')).toEqual([]);
    } finally {
      await page.close();
    }
  });

scenario('Experimental MdSwitch recovers from a Core module 404 using the visible retry action', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL });
    const moduleUrl = url => /\/core\/components\/awc-switch(?:\.[^/.]+)?\.js$/.test(url.pathname);
    const rejectModule = route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' });
    try {
      await page.route(moduleUrl, rejectModule);
      await Promise.all([
        page.waitForResponse(response => moduleUrl(new URL(response.url())) && response.status() === 404),
        page.goto(path, { waitUntil: 'domcontentloaded' }),
      ]);

      const failure = shell(page).locator('[data-awc-startup-failure]');
      await expect(failure).toBeVisible({ timeout: 30_000 });
      await expect(toggle(page)).toHaveCount(0);
      await expect(model(page)).toHaveText('false');

      await page.unroute(moduleUrl, rejectModule);
      await failure.getByRole('button', { name: 'Retry', exact: true }).click();
      const control = await ready(page);
      await expect(failure).toHaveCount(0);
      await control.press('Space');
      await expect(model(page)).toHaveText('true');
      await expect.poll(() => submission(control)).toBe('enabled');
    } finally {
      await page.close();
    }
  });

scenario('Experimental MdSwitch follows the disabled fieldset state for tab order and edits', engines, async ({ browser }) => {
  const page = await browser.newPage();
  try {
    const control = await open(page);
    const fieldset = page.getByTestId('alerts-fieldset');
    await fieldset.evaluate(node => { node.disabled = true; });
    await expect(control).toHaveAttribute('aria-disabled', 'true');
    await expect(control).toHaveAttribute('tabindex', '-1');
    await control.evaluate(host => host.click());
    await expect(model(page)).toHaveText('false');
    await fieldset.evaluate(node => { node.disabled = false; });
    await expect(control).not.toHaveAttribute('aria-disabled', 'true');
    await expect(control).toHaveAttribute('tabindex', '0');
    await control.press('Space');
    await expect(model(page)).toHaveText('true');
  } finally { await page.close(); }
});
