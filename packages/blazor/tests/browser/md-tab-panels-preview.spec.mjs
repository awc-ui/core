import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const route = '/md-tab-panels-preview';
const project = page => page.getByRole('tablist', { name: 'Project' });
const region = page => page.locator('awc-tabs[aria-label="Project"] + awc-tab-panels');
const panel = (page, name) => region(page).getByRole('tabpanel', { name });
const open = (page, name) => page.getByRole('button', { name, exact: true }).click();

scenario('Native tab panels keep one light-DOM owner, keyed association, and app selection', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    await page.goto(route);
    const list = project(page);
    const summary = list.getByRole('tab', { name: 'Summary' });
    const archive = list.getByRole('tab', { name: 'Archive' });
    await expect(region(page)).toHaveAttribute('sizing', 'stable');
    await expect(region(page).locator(':scope > awc-tab-panel')).toHaveCount(3);
    await expect(panel(page, 'Summary')).toHaveText('<b>Summary text</b>');
    await expect(panel(page, 'Summary').locator('b')).toHaveCount(0);
    expect(await summary.getAttribute('aria-controls')).toBe(await panel(page, 'Summary').getAttribute('id'));
    await expect(region(page).locator(':scope > [data-awc-child-key="disabled"]')).toHaveAttribute('inert', '');

    await summary.press('ArrowRight');
    await expect(archive).toBeFocused();
    await expect(panel(page, 'Archive')).toHaveText('Archive fallback');
    await open(page, 'Load archive text');
    await expect(panel(page, 'Archive')).toHaveText('Archive loaded');
    await panel(page, 'Archive').evaluate(node => { node.retainedAfterReorder = true; });
    await open(page, 'Reverse tabs');
    await expect(page.getByTestId('selected')).toHaveText('0');
    await expect(region(page).locator(':scope > awc-tab-panel').first()).toHaveAttribute('data-awc-child-key', 'archive');
    await expect(panel(page, 'Archive')).toHaveJSProperty('retainedAfterReorder', true);

    await archive.press('ArrowRight');
    await expect(summary).toBeFocused();
    await expect(panel(page, 'Summary')).toBeVisible();
    await open(page, 'Select first in app');
    await expect(panel(page, 'Archive')).toBeVisible();
    await open(page, 'Toggle stable sizing');
    await expect(region(page)).toHaveAttribute('sizing', 'active');
    await open(page, 'Remove selected tab');
    await expect(region(page).locator(':scope > awc-tab-panel')).toHaveCount(2);
    await expect(panel(page, 'Summary')).toBeVisible();
    await expect(page.locator('awc-tabs[aria-label="Legacy"] + div > div')).toHaveText('Legacy text');
  } finally { await page.close(); }
});

scenario('A missing native panel module leaves the legacy Tabs path working and supports retry', engines,
  async ({ browser }, testInfo) => {
    testInfo.setTimeout(60_000);
    const page = await browser.newPage();
    const asset = /\/core\/components\/awc-tab-panels(?:[.][^/.]+)?[.]js$/;
    try {
      await page.route(asset, request => request.fulfill({ status: 404, contentType: 'text/javascript', body: '' }));
      await page.goto(route);
      const shell = page.locator('awc-shell[data-awc-kind=awc-tabs]').first();
      const notice = shell.locator('[data-awc-startup-failure]');
      await expect(notice).toBeVisible();
      await expect(page.locator('awc-tabs[aria-label="Legacy"] + div > div')).toHaveText('Legacy text');
      await page.unroute(asset);
      await notice.getByRole('button', { name: 'Retry' }).click();
      await expect(panel(page, 'Summary')).toBeVisible();
    } finally { await page.close(); }
  },
);
