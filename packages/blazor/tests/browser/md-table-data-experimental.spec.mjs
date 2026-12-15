import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-table-data-experimental';
const tableHost = page => page.locator('awc-table-container > awc-table');
const body = page => tableHost(page).locator(':scope > awc-table-body');
const rows = page => body(page).locator(':scope > awc-table-row');
const row = (page, key) => rows(page).and(body(page).locator('[data-awc-child-key="' + key + '"]'));
const grid = page => page.getByRole('table', { name: 'Ordered inventory' });
const click = (page, name) => page.getByRole('button', { name, exact: true }).click();

function withData(title, run) {
  scenario(title, engines, async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
    const faults = [];
    page.on('pageerror', error => faults.push(error.message));
    try {
      await page.goto(path);
      await expect(page.getByTestId('runtime')).toHaveText('Server');
      await expect(page.locator('awc-shell[data-awc-kind="awc-table-container"][data-awc-ready~="attached"]')).toHaveCount(1);
      await run(page);
      expect(faults).toEqual([]);
    } finally { await page.close(); }
  });
}

withData('Small and large ordered updates retain record nodes and clear removed rows', async page => {
  await expect(rows(page)).toHaveCount(25);
  await row(page, 'r-12').evaluate(node => {
    window.keptRow = node;
    window.keptCell = node.firstElementChild;
  });
  await click(page, 'Large full dataset');
  await expect(rows(page)).toHaveCount(500);
  await expect(rows(page).last()).toHaveAttribute('data-awc-child-key', 'r-499');
  await click(page, 'Reverse full dataset');
  await expect(rows(page).first()).toHaveAttribute('data-awc-child-key', 'r-499');
  expect(await row(page, 'r-12').evaluate(node => node === window.keptRow &&
    node.firstElementChild === window.keptCell)).toBe(true);
  await expect(grid(page)).not.toHaveAttribute('aria-rowcount');
  await expect(row(page, 'r-12')).not.toHaveAttribute('aria-rowindex');

  await click(page, 'Small full dataset');
  await expect(rows(page)).toHaveCount(25);
  await expect(row(page, 'r-499')).toHaveCount(0);
  expect(await row(page, 'r-12').evaluate(node => node === window.keptRow)).toBe(true);
});

withData('A read-only subset keeps overlapping rows and announces absolute ARIA coordinates', async page => {
  await click(page, 'Show subset');
  await expect(rows(page)).toHaveCount(12);
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '5002');
  await expect(rows(page).first()).toHaveAttribute('aria-rowindex', '102');
  await expect(rows(page).last()).toHaveAttribute('aria-rowindex', '113');
  await expect(tableHost(page).locator('awc-table-foot > awc-table-row')).toHaveAttribute('aria-rowindex', '5002');
  await row(page, 'r-106').evaluate(node => { window.overlapping = node; });

  await click(page, 'Advance subset');
  await expect(rows(page)).toHaveCount(12);
  await expect(rows(page).first()).toHaveAttribute('data-awc-child-key', 'r-101');
  await expect(row(page, 'r-100')).toHaveCount(0);
  await expect(row(page, 'r-112')).toHaveCount(1);
  await expect(row(page, 'r-106')).toHaveAttribute('aria-rowindex', '108');

  await click(page, 'Insert before subset');
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '5003');
  await expect(row(page, 'r-106')).toHaveAttribute('aria-rowindex', '109');
  expect(await row(page, 'r-106').evaluate(node => node === window.overlapping)).toBe(true);

  await click(page, 'Add heading and footer');
  await expect(grid(page)).toHaveAttribute('aria-rowcount', '5005');
  await expect(row(page, 'r-106')).toHaveAttribute('aria-rowindex', '110');
  await expect(tableHost(page).locator('awc-table-foot > awc-table-row').last()).toHaveAttribute('aria-rowindex', '5005');

  await click(page, 'Show subset as full');
  await expect(grid(page)).not.toHaveAttribute('aria-rowcount');
  await expect(row(page, 'r-106')).not.toHaveAttribute('aria-rowindex');
  expect(await row(page, 'r-106').evaluate(node => node === window.overlapping)).toBe(true);

  await click(page, 'Remove table');
  await expect(tableHost(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.overlapping.isConnected)).toBe(false);
});
