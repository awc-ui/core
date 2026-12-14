import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-snackbar-experimental';
const entry = /\/core\/components\/awc-snackbar(?:\.[^/.]+)?\.js$/;
const shell = (page, id) => page.getByTestId(id).locator('awc-shell');
const host = (page, id) => shell(page, id).locator('awc-snackbar');
const events = page => page.getByTestId('events').locator('li');
const control = (page, name) => page.getByRole('button', { name, exact: true });

function snackbarScenario(title, body) {
  scenario(title, engines, async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL });
    try { await body(page); }
    finally { await page.close(); }
  });
}

async function ready(page) {
  await expect(page.getByTestId('runtime')).toHaveText('Server');
  await expect(page.locator('awc-shell[data-awc-kind=awc-snackbar][data-awc-ready~=attached]')).toHaveCount(3);
}

snackbarScenario('Experimental Snackbar waits for a closed first render and a persistent live region',
  async page => {
    let unblock;
    const pending = new Promise(resolve => { unblock = resolve; });
    await page.route(entry, async route => { await pending; await route.continue(); });
    try {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      const archive = host(page, 'archive');
      await expect(archive).toHaveJSProperty('inert', true);
      await expect(control(page, 'Undo archive')).toHaveCount(0);
      await expect(events(page)).toHaveCount(0);
      await control(page, 'Show archive notice').press('Enter');
      await expect(events(page)).toHaveCount(0);
      unblock();
      await ready(page);
      await expect(page.getByTestId('result')).toHaveText('True');
      await expect(archive.getByRole('status')).toHaveText('File archived');
      await expect(archive.getByRole('status')).toHaveAttribute('aria-live', 'polite');
      await expect(control(page, 'Undo archive')).toBeVisible();
      await expect(control(page, 'Dismiss archive')).toBeVisible();
      await expect(control(page, 'Show archive notice')).toBeFocused();
      await expect(events(page)).toHaveText(['archive:open']);
      await expect(host(page, 'sync').getByRole('alert')).toBeEmpty();
      await expect(host(page, 'sync')).toHaveJSProperty('open', false);
    } finally { unblock(); }
  });

snackbarScenario('Experimental Snackbar routes action and typed close, then restores focus after exit',
  async page => {
    await page.addInitScript(() => {
      window.closedSnackbarAnimated = false;
      function sample() {
        for (const host of document.querySelectorAll('awc-snackbar')) {
          if (host.open === false && host.getAnimations().length) window.closedSnackbarAnimated = true;
        }
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
    await page.goto(path);
    await ready(page);
    const archive = host(page, 'archive');
    const opener = control(page, 'Show archive notice');
    const announcement = archive.getByRole('status');
    await expect(announcement).toBeEmpty();
    expect(await page.evaluate(() => window.closedSnackbarAnimated)).toBe(false);
    const region = await announcement.elementHandle();
    await opener.press('Enter');
    await expect(announcement).toHaveText('File archived');
    await control(page, 'Undo archive').press('Space');
    await expect(events(page)).toHaveText(['archive:open', 'archive:action', 'archive:action-reason', 'archive:closed']);
    await expect(opener).toBeFocused();
    await expect(control(page, 'Undo archive')).toHaveCount(0);
    expect(await announcement.evaluate((node, before) => node === before, region)).toBe(true);
    await expect(announcement).toBeEmpty();
  });

snackbarScenario('Experimental Snackbar keeps simultaneous requests and focus independent',
  async page => {
    await page.goto(path);
    await ready(page);
    const both = control(page, 'Show both notices');
    await both.press('Enter');
    await expect(page.getByTestId('result')).toHaveText('True,True');
    await expect(host(page, 'archive').getByRole('status')).toHaveText('File archived');
    await expect(host(page, 'sync').getByRole('alert')).toHaveText('Sync failed');
    await expect(host(page, 'sync').getByRole('alert')).toHaveAttribute('aria-live', 'assertive');
    await both.press('Enter');
    await expect(page.getByTestId('result')).toHaveText('False,False');

    const outside = control(page, 'Outside control');
    await outside.press('Escape');
    await expect(host(page, 'sync')).toHaveJSProperty('open', false);
    await expect(events(page)).toContainText(['sync:close-reason', 'sync:closed']);
    await expect(host(page, 'archive')).toHaveJSProperty('open', true);
    await expect(outside).toBeFocused();

    await control(page, 'Dismiss archive').press('Enter');
    await expect(events(page)).toContainText(['archive:close-reason', 'archive:closed']);
    await expect(both).toBeFocused();
    const log = await events(page).allTextContents();
    for (const name of ['archive', 'sync']) {
      expect(log.filter(entry => entry.startsWith(name))).toEqual([
        name + ':open', name + ':close-reason', name + ':closed',
      ]);
    }
  });

snackbarScenario('Experimental Snackbar keeps timeout on Core and recovers after a missing module',
  async page => {
    const reject = route => route.abort('failed');
    await page.route(entry, reject);
    await page.goto(path);
    const retry = shell(page, 'timed').getByRole('button', { name: 'Retry' });
    await expect(retry).toBeVisible({ timeout: 25_000 });
    await expect(host(page, 'timed')).toHaveJSProperty('inert', true);
    await page.unroute(entry, reject);
    await retry.press('Enter');
    await ready(page);

    const opener = control(page, 'Show timed notice');
    const timed = host(page, 'timed');
    await opener.press('Enter');
    await expect(timed.getByRole('status')).toHaveText('Preferences saved');
    await control(page, 'Saved details').focus();
    await page.waitForTimeout(1000);
    await expect(timed).toHaveJSProperty('open', true);
    await opener.focus();
    await expect(events(page)).toHaveText(['timed:open', 'timed:auto-reason', 'timed:closed']);
    await expect(opener).toBeFocused();
  });

snackbarScenario('Core Snackbar announces text changes inside a retained native slot',
  async page => {
    await page.goto(path);
    await ready(page);
    await page.evaluate(async () => {
      const snackbar = document.createElement('awc-snackbar');
      snackbar.id = 'native-notice';
      snackbar.autoHide = false;
      const text = document.createElement('span');
      text.textContent = 'Native slot';
      snackbar.append(text);
      document.body.append(snackbar);
      await snackbar.show();
    });
    const native = page.locator('#native-notice');
    const status = native.getByRole('status');
    await expect(status).toHaveText('Native slot');
    await native.evaluate(snackbar => { snackbar.firstElementChild.textContent = 'Updated native slot'; });
    await expect(status).toHaveText('Updated native slot');
    await native.evaluate(async snackbar => { await snackbar.hide(); await snackbar.whenClosed(); });
    await expect(status).toBeEmpty();
  });

snackbarScenario('An unconfirmed Snackbar exit exposes Retry without reporting completion', async page => {
  await page.goto(path);
  await ready(page);
  const archive = host(page, 'archive');
  await archive.evaluate(element => {
    Object.defineProperty(element, 'whenClosed', { value: () => new Promise(() => {}) });
  });

  await control(page, 'Show archive notice').press('Enter');
  await expect(control(page, 'Undo archive')).toBeVisible();
  await control(page, 'Undo archive').press('Enter');
  await expect(events(page)).toHaveText(['archive:open', 'archive:action', 'archive:action-reason']);
  const alert = page.getByTestId('archive').getByRole('alert');
  await expect(alert).toContainText('Could not load', { timeout: 15_000 });
  await expect(events(page)).toHaveText(['archive:open', 'archive:action', 'archive:action-reason']);

  await alert.getByRole('button', { name: 'Retry' }).press('Enter');
  await ready(page);
  await expect(alert).toHaveCount(0);
  await control(page, 'Show archive notice').press('Enter');
  await expect(control(page, 'Undo archive')).toBeVisible();
  await control(page, 'Undo archive').press('Enter');
  await expect(events(page)).toHaveText(['archive:open', 'archive:action', 'archive:action-reason', 'archive:closed']);
});
