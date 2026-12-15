import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-dialog-preview';
const root = (page, id = 'first-dialog') => page.getByTestId(id);
const dialog = (page, id) => root(page, id).locator('awc-shell > awc-dialog');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const model = (page, id, value) => expect(page.getByTestId(id)).toHaveText(JSON.stringify(value));
const attached = (page, id) => expect(root(page, id).locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/);

async function start(page) {
  await page.goto(path);
  await expect(page.getByTestId('runtime')).toHaveText('Server');
  await attached(page, 'first-dialog');
  await attached(page, 'nested-dialog');
}

scenario('Experimental MdDialog stacks independent modals and restores both openers', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await start(page);
    const outer = dialog(page);
    const inner = dialog(page, 'nested-dialog');
    const trigger = button(page, 'Open first dialog');
    const nestedTrigger = outer.getByRole('button', { name: 'Open nested dialog' });
    const first = page.getByTestId('first-state');
    const nested = page.getByTestId('nested-state');
    await page.evaluate(() => { document.body.style.overflow = 'auto'; });
    await trigger.press('Enter');
    await expect(first).toHaveText('open');
    await expect(outer.getByRole('alertdialog')).toHaveAccessibleName('First dialog');
    await expect(nestedTrigger).toBeFocused();
    const confirm = outer.getByRole('button', { name: 'OK' });
    await confirm.focus();
    await page.keyboard.press('Tab');
    await expect(nestedTrigger).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(confirm).toBeFocused();

    await nestedTrigger.press('Enter');
    await expect(first).toHaveText('open');
    await expect(nested).toHaveText('open');
    await expect(outer).toHaveAttribute('data-awc-overlay-covered', '');
    await expect(outer.locator('[part=container]')).toHaveAttribute('inert', '');
    await expect(inner.getByRole('alertdialog')).toHaveAccessibleName('Nested dialog');
    await expect(inner.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(nested).toHaveText('closed');
    await expect(first).toHaveText('open');
    await model(page, 'commands', ['nested:Escape']);
    await model(page, 'completed', ['nested']);
    await expect(nestedTrigger).toBeFocused();
    await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('hidden');

    await confirm.press('Enter');
    await expect(first).toHaveText('closed');
    await model(page, 'commands', ['nested:Escape', 'first:Confirm']);
    await model(page, 'completed', ['nested', 'first']);
    await expect(trigger).toBeFocused();
    await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('auto');
  } finally { await page.close(); }
});

scenario('Experimental MdDialog distinguishes dismissal, guarded close, and programmatic reset', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await start(page);
    const outer = dialog(page);
    const trigger = button(page, 'Open first dialog');
    const guard = button(page, 'Toggle close guard');
    const open = async () => {
      await trigger.press('Enter');
      await expect(outer.getByRole('button', { name: 'Open nested dialog' })).toBeFocused();
    };

    await guard.click();
    await open();
    await page.keyboard.press('Escape');
    await expect(outer).toHaveJSProperty('open', true);
    await expect(page.getByTestId('first-state')).toHaveText('open');
    await model(page, 'commands', []);
    await button(page, 'Reset first dialog closed').dispatchEvent('click');
    await expect(outer).toHaveJSProperty('open', false);
    await expect(trigger).toBeFocused();
    await model(page, 'completed', ['first']);
    await model(page, 'commands', []);

    await guard.click();
    await open();
    await outer.getByRole('button', { name: 'Cancel' }).press('Enter');
    await model(page, 'commands', ['first:Cancel']);
    await model(page, 'completed', ['first', 'first']);
    await open();
    await outer.locator('[part=scrim]').click({ position: { x: 8, y: 8 } });
    await model(page, 'commands', ['first:Cancel', 'first:Scrim']);
    await model(page, 'completed', ['first', 'first', 'first']);

    await button(page, 'Toggle full screen').click();
    await trigger.press('Enter');
    await expect(outer.getByRole('dialog')).toHaveAccessibleName('First dialog');
    await outer.getByRole('button', { name: 'Close', exact: true }).press('Enter');
    await model(page, 'commands', ['first:Cancel', 'first:Scrim', 'first:CloseButton']);
    await model(page, 'completed', ['first', 'first', 'first', 'first']);
  } finally { await page.close(); }
});

scenario('Dialog waits for the current Core exit through the shared method channel', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  try {
    await start(page);
    const outer = dialog(page);
    const surface = outer.locator('[part=container]');
    const state = page.getByTestId('exit-wait');
    await outer.evaluate(host => host.style.setProperty('--md-sys-motion-duration-medium2', '700ms'));
    await button(page, 'Open first dialog').press('Enter');
    await expect(surface).toHaveCSS('opacity', '1');
    await button(page, 'Wait for first dialog exit').dispatchEvent('click');
    await expect(state).toHaveText('waiting');
    await page.keyboard.press('Escape');
    await expect.poll(() => surface.evaluate(element =>
      element.getAnimations().some(animation => animation.playState === 'running'))).toBe(true);
    await expect(state).toHaveText('waiting');
    await expect(state).toHaveText('completed');
    await model(page, 'commands', ['first:Escape']);
  } finally { await page.close(); }
});

scenario('Native Dialog cancellation wins and a newer app revision reopens after exit', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  try {
    await start(page);
    const outer = dialog(page);
    const trigger = button(page, 'Open first dialog');
    const nestedTrigger = outer.getByRole('button', { name: 'Open nested dialog' });
    const surface = outer.locator('[part=container]');
    await outer.evaluate(host => {
      host.style.setProperty('--md-sys-motion-duration-medium2', '700ms');
      host.addEventListener('mdCancel', event => event.preventDefault(), { once: true });
    });
    await trigger.press('Enter');
    await expect(nestedTrigger).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(outer).toHaveJSProperty('open', true);
    await model(page, 'commands', []);
    await expect(surface).toHaveCSS('opacity', '1');

    await button(page, 'Close and remove after exit').dispatchEvent('click');
    await expect(outer).toHaveJSProperty('open', false);
    await trigger.dispatchEvent('click');
    await expect(page.getByTestId('first-state')).toHaveText('open');
    await expect(nestedTrigger).toBeFocused();
    await model(page, 'completed', []);
    await page.keyboard.press('Escape');
    await model(page, 'commands', ['first:Escape']);
    await model(page, 'completed', ['first']);
    await expect(trigger).toBeFocused();
  } finally { await page.close(); }
});

scenario('Experimental MdDialog keeps the host through exit and can be reopened after removal', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  try {
    await start(page);
    const outer = dialog(page);
    const trigger = button(page, 'Open first dialog');
    await outer.evaluate(host => host.style.setProperty('--md-sys-motion-duration-medium2', '700ms'));
    await trigger.press('Enter');
    const surface = outer.locator('[part=container]');
    await expect(outer.getByRole('alertdialog')).toBeVisible();
    await expect(surface).toHaveCSS('opacity', '1');
    await button(page, 'Close and remove after exit').dispatchEvent('click');
    await expect(outer).toHaveJSProperty('open', false);
    await expect.poll(() => surface.evaluate(element =>
      element.getAnimations().some(animation => animation.playState === 'running'))).toBe(true);
    await model(page, 'completed', []);
    await expect(outer).toHaveCount(0, { timeout: 5000 });
    await model(page, 'completed', ['first']);
    await expect(trigger).toBeFocused();
    await trigger.press('Enter');
    await attached(page, 'first-dialog');
    await expect(outer.getByRole('alertdialog')).toBeVisible();
    await model(page, 'commands', []);
  } finally { await page.close(); }
});

for (const missing of ['awc-dialog', 'awc-button']) {
  scenario(`Experimental MdDialog recovers after a failed ${missing} module`, engines,
    async ({ browser }, testInfo) => {
      testInfo.setTimeout(60_000);
      const page = await browser.newPage({ reducedMotion: 'reduce' });
      const asset = new RegExp(`/core/components/${missing}(?:[.][^/.]+)?[.]js$`);
      try {
        let failures = 0;
        await page.route(asset, route => {
          failures++;
          return route.fulfill({ status: 404, contentType: 'text/javascript', body: '' });
        });
        await page.goto(path);
        const notice = root(page, 'first-dialog').locator('[data-awc-startup-failure]');
        await expect(notice).toBeVisible({ timeout: 30_000 });
        expect(failures).toBeGreaterThan(0);
        await page.unroute(asset);
        await notice.getByRole('button', { name: 'Retry' }).click();
        await attached(page, 'first-dialog');
        await expect(notice).toHaveCount(0);
        await button(page, 'Open first dialog').press('Enter');
        await expect(dialog(page).getByRole('button', { name: 'Open nested dialog' })).toBeFocused();
        await page.keyboard.press('Escape');
        await model(page, 'commands', ['first:Escape']);
      } finally { await page.close(); }
    });
}

scenario('A stalled Core dialog opening exposes Retry and can open after reload', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await start(page);
    const outer = dialog(page);
    await outer.evaluate(host => {
      Object.defineProperty(host, 'show', { value: () => new Promise(() => {}) });
    });
    const trigger = button(page, 'Open first dialog');
    await trigger.press('Enter');
    await expect(page.getByTestId('first-state')).toHaveText('open');
    const notice = root(page, 'first-dialog').getByRole('alert');
    await expect(notice).toContainText('Could not load', { timeout: 15_000 });
    await expect(dialog(page, 'nested-dialog')).toHaveJSProperty('open', false);

    await notice.getByRole('button', { name: 'Retry' }).press('Enter');
    await attached(page, 'first-dialog');
    await expect(notice).toHaveCount(0);
    await trigger.press('Enter');
    await expect(outer.getByRole('alertdialog')).toHaveAccessibleName('First dialog');
    await expect(outer.getByRole('button', { name: 'Open nested dialog' })).toBeFocused();
    await page.keyboard.press('Escape');
    await model(page, 'commands', ['first:Escape']);
  } finally { await page.close(); }
});

scenario('A stalled nested dialog exposes Retry within the surviving modal', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await start(page);
    const outer = dialog(page);
    const inner = dialog(page, 'nested-dialog');
    await inner.evaluate(host => {
      Object.defineProperty(host, 'whenClosed', { value: () => new Promise(() => {}) });
    });
    await button(page, 'Open first dialog').press('Enter');
    await expect(outer.getByRole('button', { name: 'Open nested dialog' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(inner.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Escape');
    await model(page, 'commands', ['nested:Escape']);
    await expect(outer.getByRole('alertdialog')).toBeVisible();

    const alert = outer.getByRole('alert');
    await expect(alert).toContainText('Could not load', { timeout: 15_000 });
    await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
    await model(page, 'completed', []);
    const retry = alert.getByRole('button', { name: 'Retry' });
    await retry.focus();
    await expect(retry).toBeFocused();
    await retry.click();
    await attached(page, 'first-dialog');
    await attached(page, 'nested-dialog');
    await expect(page.getByTestId('first-state')).toHaveText('closed');
    await expect(outer.getByRole('alert')).toHaveCount(0);
  } finally { await page.close(); }
});

scenario('A dialog respects atomic inert changes and contains focus once open', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await start(page);
    const outer = dialog(page);
    await button(page, 'Stage inert dialog').press('Enter');
    await expect(page.getByTestId('first-state')).toHaveText('open');
    await expect(outer).toHaveAttribute('inert', '');
    await expect(outer).toHaveJSProperty('open', false);
    await expect(page.locator('body')).not.toHaveCSS('overflow', 'hidden');

    const enable = button(page, 'Enable staged dialog');
    await enable.press('Enter');
    await expect(outer).toHaveJSProperty('open', true);
    const nestedTrigger = outer.getByRole('button', { name: 'Open nested dialog' });
    await expect(nestedTrigger).toBeFocused();
    await button(page, 'Toggle close guard').evaluate(node => node.focus());
    await expect(nestedTrigger).toBeFocused();
    await page.keyboard.press('Escape');
    await model(page, 'commands', ['first:Escape']);
    await model(page, 'completed', ['first']);
    await expect(enable).toBeFocused();
  } finally { await page.close(); }
});
