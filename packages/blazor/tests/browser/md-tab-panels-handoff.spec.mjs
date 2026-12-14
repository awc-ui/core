import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const route = '/md-tab-panels-preview';
const childAsset = /\/core\/components\/awc-tab-panel(?:[.][^/.]+)?[.]js$/;
const shell = page => page.locator('awc-shell[data-awc-kind=awc-tabs]').first();
const tabs = page => shell(page).locator('awc-tabs');
const panels = page => shell(page).locator('[data-awc-tab-panels]');
const selected = page => page.getByTestId('selected');
const summary = page => tabs(page).locator('awc-tab[label=Summary]');
const archive = page => tabs(page).locator('awc-tab[label=Archive]');
const fire = (page, name) => page.getByRole('button', { name, exact: true }).evaluate(button => button.click());

async function usingPage(browser, body, options = {}) {
  const page = await browser.newPage({ reducedMotion: 'reduce', ...options });
  try {
    await body(page);
  } finally {
    await page.close();
  }
}

async function start(page, legacy = false) {
  await page.goto(route + (legacy ? '?legacy=true' : ''));
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
}

scenario('Native handoff blocks input until the ordered panels are ready', engines, ({ browser }) =>
  usingPage(browser, async page => {
    await start(page, true);
    const box = await archive(page).boundingBox();
    if (!box) throw new Error('Archive was not visible before handoff');

    let release;
    const pending = new Promise(resolve => { release = resolve; });
    let requested = false;
    await page.route(childAsset, async request => {
      requested = true;
      await pending;
      await request.continue();
    });

    try {
      await fire(page, 'Toggle native panels');
      await expect.poll(() => requested).toBe(true);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(summary(page)).toHaveAttribute('aria-selected', 'true');
      await expect(selected(page)).toHaveText('0');
    } finally { release(); }

    await expect(panels(page).locator('awc-tab-panel[active]')).toHaveText('<b>Summary text</b>');
    await expect(shell(page)).not.toHaveAttribute('inert');
    await archive(page).click();
    await expect(selected(page)).toHaveText('2');
    await expect(panels(page).getByRole('tabpanel', { name: 'Archive' })).toHaveText('Archive fallback');
  }));

scenario('A native panel without a Core readout cannot make Tabs attached', engines, ({ browser }, testInfo) => {
  testInfo.setTimeout(60_000);
  return usingPage(browser, async page => {
    await page.addInitScript(() => customElements.define('awc-tab-panel', class extends HTMLElement {}));
    await page.goto(route);
    const retry = shell(page).getByRole('button', { name: 'Retry' });
    const attached = shell(page).and(page.locator('[data-awc-ready~="attached"]'));
    await expect(retry.or(attached).first()).toBeAttached({ timeout: 35_000 });
    await expect(retry).toBeVisible();
    await expect(attached).toHaveCount(0);
    await expect(shell(page).getByRole('tabpanel')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Legacy panel' })).toBeVisible();
  });
});

scenario('A late panel asset failure retires the old projection outside the Retry notice', engines,
  ({ browser }) => usingPage(browser, async page => {
    await start(page, true);
    await expect(panels(page).getByRole('tabpanel', { name: 'Summary' })).toHaveText('Summary fallback');
    await page.route(childAsset, request => request.fulfill({ status: 404, body: '' }));
    await fire(page, 'Toggle native panels');
    const retry = shell(page).getByRole('button', { name: 'Retry' });
    await expect(retry).toBeVisible();
    await expect(panels(page)).toHaveCount(0);
    await expect(tabs(page)).toHaveAttribute('inert');
    await retry.focus();
    await expect(retry).toBeFocused();
    await expect(page.getByRole('tab', { name: 'Legacy panel' })).toBeVisible();
  }));

scenario('Focus follows the selected tab after a native panel hides or is replaced', engines,
  ({ browser }) => usingPage(browser, async page => {
    await start(page);
    const active = name => panels(page).getByRole('tabpanel', { name });
    await active('Summary').focus();
    await expect(active('Summary')).toBeFocused();

    await fire(page, 'Select archive in app');
    await expect(active('Archive')).toBeVisible();
    await expect(archive(page)).toBeFocused();

    await active('Archive').focus();
    await expect(active('Archive')).toBeFocused();
    await fire(page, 'Toggle native panels');
    await expect(panels(page)).toHaveJSProperty('localName', 'div');
    await expect(archive(page)).toBeFocused();

    const external = page.getByRole('button', { name: 'Toggle native panels' });
    await external.focus();
    await fire(page, 'Toggle native panels');
    await expect(panels(page)).toHaveJSProperty('localName', 'awc-tab-panels');
    await expect(active('Archive')).toBeVisible();
    await expect(external).toBeFocused();
  }));
