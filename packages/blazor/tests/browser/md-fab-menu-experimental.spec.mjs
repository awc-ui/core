import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

const path = '/md-fab-menu-experimental';
const shellFor = page => page.locator('awc-shell[data-awc-kind="awc-fab-menu"]');
const coreFor = page => shellFor(page).locator(':scope > awc-fab-menu');
const triggerFor = page => page.locator('awc-fab#quick-actions');
const control = (page, name) => page.getByRole('button', { name, exact: true });
const item = (page, key) => coreFor(page).locator(`awc-fab-menu-item[data-awc-child-key="${key}"]`);
const outside = page => page.getByRole('textbox', { name: 'After menu' });
const events = (page, expected) => expect(page.getByTestId('events')).toHaveText(JSON.stringify(expected));

async function ready(page) {
  await expect(shellFor(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
  await expect(page.locator('awc-shell[data-awc-kind="awc-fab"]')).toHaveAttribute('data-awc-ready', /\battached\b/);
  await expect(triggerFor(page)).toHaveAttribute('aria-expanded', 'false');
}

async function openWithKeyboard(page) {
  await triggerFor(page).press('Enter');
  await expect(triggerFor(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('menu', { name: 'File actions' })).toBeVisible();
}

scenario('Experimental MdFabMenu keeps keyed focus and sends ordered actions through native exit', engines,
  async ({ browser }, testInfo) => {
    testInfo.setTimeout(60_000);
    const page = await browser.newPage();
    try {
      await gateBlazor(page);
      await page.goto(path);
      await expect(shellFor(page)).toHaveCount(0);
      await page.waitForFunction(() => typeof window.awcStartBlazor === 'function');
      await page.evaluate(() => window.awcStartBlazor());
      await ready(page);
      await expect(page.getByTestId('runtime')).toHaveText('Server');
      await expect(triggerFor(page)).toHaveAttribute('aria-haspopup', 'menu');
      await expect(triggerFor(page)).toHaveAttribute('aria-controls', await coreFor(page).getAttribute('id'));
      await expect(item(page, 'hard')).toHaveAttribute('tabindex', '-1');

      await page.getByRole('textbox', { name: 'Before menu' }).focus();
      await page.keyboard.press('Tab');
      await expect(triggerFor(page)).toBeFocused();
      await openWithKeyboard(page);
      await expect(item(page, 'edit')).toBeFocused();
      await expect(item(page, 'hard')).toHaveAttribute('aria-disabled', 'true');
      await events(page, ['open']);

      await page.keyboard.press('ArrowUp');
      await expect(item(page, 'soft')).toBeFocused();
      await page.keyboard.press('Enter');
      await item(page, 'hard').dispatchEvent('click');
      await events(page, ['open']);
      await expect(triggerFor(page)).toHaveAttribute('aria-expanded', 'true');

      await page.keyboard.press('ArrowDown');
      await expect(item(page, 'edit')).toBeFocused();
      const originalEdit = await item(page, 'edit').elementHandle();
      await control(page, 'Reverse actions').dispatchEvent('keydown', { key: 'F2' });
      await expect(coreFor(page).locator(':scope > awc-fab-menu-item').first()).toHaveAttribute('data-awc-child-key', 'share');
      expect(await item(page, 'edit').evaluate((node, old) => node === old, originalEdit)).toBe(true);
      await expect(item(page, 'edit')).toBeFocused();
      await expect(coreFor(page).locator(':scope > [tabindex="0"]')).toHaveCount(1);

      await page.keyboard.press('Home');
      await expect(item(page, 'share')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(item(page, 'soft')).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(item(page, 'share')).toBeFocused();
      await coreFor(page).evaluate(host =>
        host.parentElement.addEventListener('mdClick', event => event.preventDefault(), { once: true }));
      await page.keyboard.press('Enter');
      await events(page, ['open']);
      await expect(item(page, 'share')).toBeFocused();
      await page.keyboard.press('Enter');
      await events(page, ['open', 'share', 'closed']);
      await expect(triggerFor(page)).toBeFocused();
      await expect(coreFor(page).locator(':scope > [tabindex="0"]')).toHaveCount(0);

      await openWithKeyboard(page);
      await expect(item(page, 'share')).toBeFocused();
      await control(page, 'Toggle dismissal veto').dispatchEvent('keydown', { key: 'F2' });
      await expect(coreFor(page)).toHaveAttribute('awc-fab-menu-cancel-dismiss', 'true');
      await page.keyboard.press('Escape');
      await expect(item(page, 'share')).toBeFocused();
      await events(page, ['open', 'share', 'closed', 'open']);
      await control(page, 'Toggle dismissal veto').dispatchEvent('keydown', { key: 'F2' });
      await expect(coreFor(page)).toHaveAttribute('awc-fab-menu-cancel-dismiss', 'false');
      await page.keyboard.press('Escape');
      await events(page, ['open', 'share', 'closed', 'open', 'closed']);
      await expect(triggerFor(page)).toBeFocused();

      await openWithKeyboard(page);
      await expect(item(page, 'share')).toBeFocused();
      await page.keyboard.press('End');
      await expect(item(page, 'edit')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(outside(page)).toBeFocused();
      await events(page, ['open', 'share', 'closed', 'open', 'closed', 'open', 'closed']);
      await expect(outside(page)).toBeFocused();

      await triggerFor(page).click();
      await expect(triggerFor(page)).toHaveAttribute('aria-expanded', 'true');
      await triggerFor(page).focus();
      await page.keyboard.press('Tab');
      await expect(item(page, 'share')).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(triggerFor(page)).toBeFocused();
      await page.keyboard.press('Escape');
      await events(page, ['open', 'share', 'closed', 'open', 'closed', 'open', 'closed', 'open', 'closed']);
      await expect(triggerFor(page)).toBeFocused();
    } finally { await page.close(); }
  });

scenario('Experimental MdFabMenu preserves exit content, recovers after removal, and tracks late triggers', engines,
  async ({ browser }, testInfo) => {
    testInfo.setTimeout(60_000);
    const page = await browser.newPage();
    try {
      await page.goto(path);
      await ready(page);
      await control(page, 'Toggle trigger disabled').dispatchEvent('click');
      await expect(triggerFor(page)).toBeDisabled();
      await triggerFor(page).dispatchEvent('click');
      await expect(triggerFor(page)).toHaveAttribute('aria-expanded', 'false');
      await events(page, []);
      await control(page, 'Toggle trigger disabled').dispatchEvent('click');
      await expect(triggerFor(page)).toBeEnabled();

      await control(page, 'Show from app').focus();
      await control(page, 'Show from app').dispatchEvent('click');
      await events(page, ['open']);
      await expect(control(page, 'Show from app')).toBeFocused();
      await control(page, 'Close from app').focus();
      await control(page, 'Close from app').dispatchEvent('click');
      await events(page, ['open', 'closed']);
      await expect(control(page, 'Close from app')).toBeFocused();

      await openWithKeyboard(page);
      await expect(item(page, 'edit')).toBeFocused();
      await outside(page).click();
      await events(page, ['open', 'closed', 'open', 'closed']);
      await expect(outside(page)).toBeFocused();

      await control(page, 'Toggle removal after exit').dispatchEvent('click');
      await coreFor(page).evaluate(host => {
        const whenClosed = host.whenClosed.bind(host);
        const gate = new Promise(resolve => { window.releaseFabExit = resolve; });
        host.whenClosed = async () => { await whenClosed(); await gate; };
      });
      await openWithKeyboard(page);
      await expect(item(page, 'edit')).toBeFocused();
      await item(page, 'edit').click();
      await control(page, 'Toggle last action').dispatchEvent('keydown', { key: 'F2' });
      await expect(control(page, 'Toggle last action')).toHaveAttribute('aria-pressed', 'true');
      await expect(coreFor(page)).toHaveAttribute('aria-hidden', 'true');
      await expect(item(page, 'share')).toHaveCount(1);
      await events(page, ['open', 'closed', 'open', 'closed', 'open', 'edit']);
      await page.evaluate(() => window.releaseFabExit());
      await events(page, ['open', 'closed', 'open', 'closed', 'open', 'edit', 'closed']);
      await expect(shellFor(page)).toHaveCount(0);
      await expect(triggerFor(page)).toBeFocused();
      await expect(triggerFor(page)).not.toHaveAttribute('aria-controls', /.+/);

      await control(page, 'Toggle removal after exit').dispatchEvent('click');
      await control(page, 'Toggle trigger').dispatchEvent('click');
      await expect(triggerFor(page)).toHaveCount(0);
      await control(page, 'Toggle menu').dispatchEvent('click');
      await expect(shellFor(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
      await control(page, 'Toggle trigger').dispatchEvent('click');
      await ready(page);
      await openWithKeyboard(page);
      await expect(item(page, 'edit')).toBeFocused();
      await expect(item(page, 'share')).toHaveCount(0);
      await control(page, 'Toggle menu').dispatchEvent('click');
      await expect(shellFor(page)).toHaveCount(0);
      await expect(triggerFor(page)).not.toHaveAttribute('aria-controls', /.+/);
      await expect(triggerFor(page)).not.toHaveAttribute('data-shape', 'circle');
      await events(page, ['open', 'closed', 'open', 'closed', 'open', 'edit', 'closed', 'open']);
      await triggerFor(page).press('Enter');
      await expect(shellFor(page)).toHaveCount(0);
    } finally { await page.close(); }
  });

for (const missing of ['awc-fab-menu', 'awc-fab-menu-item', 'awc-fab']) {
  scenario(`Experimental MdFabMenu recovers after a missing ${missing} module`, engines,
    async ({ browser }, testInfo) => {
      testInfo.setTimeout(60_000);
      const page = await browser.newPage();
      const asset = new RegExp(`/core/components/${missing}(?:[.][^/.]+)?[.]js$`);
      try {
        let failures = 0;
        await page.route(asset, route => {
          failures++;
          return route.fulfill({ status: 404, contentType: 'text/javascript', body: '' });
        });
        await page.goto(path, { waitUntil: 'domcontentloaded' });
        const failure = shellFor(page).locator('[data-awc-startup-failure]');
        await expect(failure).toBeVisible({ timeout: 30_000 });
        expect(failures).toBeGreaterThan(0);
        await events(page, []);
        await page.unroute(asset);
        await failure.getByRole('button', { name: 'Retry' }).click();
        await ready(page);
        await openWithKeyboard(page);
        await expect(item(page, 'edit')).toBeFocused();
        await page.keyboard.press('Enter');
        await events(page, ['open', 'edit', 'closed']);
        await expect(triggerFor(page)).toBeFocused();
      } finally { await page.close(); }
    });
}
