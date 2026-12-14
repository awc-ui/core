import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-table-experimental';
const roster = page => page.getByRole('table', { name: 'Project roster' });
const inventory = page => page.getByRole('table', { name: 'Warehouse inventory' });
const tableHost = page => page.locator('awc-shell[data-awc-kind="awc-table"] > awc-table');
const part = (table, name) => table.locator('awc-table-' + name);
const keyed = (table, key) => table.locator('awc-table-row[data-awc-child-key="' + key + '"]');

function withTable(title, exercise) {
  scenario(title, engines, async ({ browser, browserName }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(path);
      await expect(page.getByTestId('runtime')).toHaveText('Server');
      await expect(page.locator('awc-shell[data-awc-kind="awc-table"][data-awc-ready~="attached"]')).toHaveCount(1);
      await expect(page.locator('awc-shell[data-awc-kind="awc-table-container"][data-awc-ready~="attached"]')).toHaveCount(1);
      await exercise(page, browserName);
      expect(errors).toEqual([]);
    } finally { await page.close(); }
  });
}

withTable('Structural tables expose native Core roles, names, descriptions and groups', async (page, browserName) => {
  const table = roster(page);
  await expect(table).toHaveAccessibleDescription('Teams and their current status.');
  await expect(tableHost(page).getByRole('rowgroup')).toHaveCount(3);
  await expect(tableHost(page).getByRole('row')).toHaveCount(4);
  await expect(table).toMatchAriaSnapshot(`
    - table "Project roster":
      - rowgroup:
        - row "Project Status":
          - columnheader "Project"
          - columnheader "Status"
      - rowgroup:
        - row "Atlas Active":
          - rowheader "Atlas"
          - cell "Active"
        - row "Boreal Review":
          - rowheader "Boreal"
          - cell "Review"
      - rowgroup:
        - row "Total 2":
          - rowheader "Total"
          - cell "2"
  `);
  await expect(tableHost(page).locator(':scope > awc-table-head > awc-table-row > awc-table-cell')).toHaveCount(2);
  await expect(tableHost(page).locator(':scope > awc-table-body > awc-table-row')).toHaveCount(2);
  await expect(tableHost(page).locator('awc-shell')).toHaveCount(0);

  if (browserName === 'chromium') {
    // Playwright role checks run in all engines. Chromium also exposes its browser AX tree.
    const session = await page.context().newCDPSession(page);
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    const byId = new Map(nodes.map(node => [node.nodeId, node]));
    const named = nodes.find(node => !node.ignored && node.role?.value === 'table' && node.name?.value === 'Project roster');
    expect(named?.description?.value).toBe('Teams and their current status.');
    const descendants = node => [node, ...(node.childIds ?? []).flatMap(id => {
      const child = byId.get(id);
      return child ? descendants(child) : [];
    })];
    const structural = descendants(named).filter(node => !node.ignored);
    const expected = [
      ['rowgroup', ''], ['columnheader', 'Project'], ['rowheader', 'Atlas'], ['cell', 'Review'],
    ];
    expect(structural.filter(node => node.role?.value === 'row')).toHaveLength(4);
    for (const [role, name] of expected) {
      expect(structural.some(node => node.role?.value === role && (node.name?.value ?? '') === name), role + ' ' + name).toBe(true);
    }
    await session.detach();
  }
});

withTable('Declarative row and cell updates preserve keyed nodes and Core context', async page => {
  const table = tableHost(page);
  const atlas = keyed(table, 'atlas');
  const footer = keyed(table, 'footer');
  await atlas.evaluate(node => {
    window.heldRow = node;
    window.heldCell = node.lastElementChild;
  });
  await footer.evaluate(node => { window.heldFooter = node; });
  await page.getByRole('button', { name: 'Insert project' }).click();
  await expect(part(table, 'body').locator('awc-table-row').first()).toHaveAttribute('data-awc-child-key', 'cirrus');
  await expect(atlas).toHaveAttribute('data-stripe', 'true');
  await expect(atlas).toHaveJSProperty('rowgroup', 'body');
  await expect(atlas).toHaveAttribute('highlight', '');

  await page.getByRole('button', { name: 'Update Atlas' }).click();
  await expect(table.getByRole('cell', { name: '<b>Ready</b>', exact: true })).toBeVisible();
  expect(await atlas.evaluate(node => node === window.heldRow &&
    node.lastElementChild === window.heldCell && !node.querySelector('b'))).toBe(true);

  await page.getByRole('button', { name: 'Remove Boreal' }).click();
  await expect(keyed(table, 'boreal')).toHaveCount(0);
  await expect(footer.getByRole('cell', { name: '2' })).toBeVisible();
  expect(await footer.evaluate(node => node === window.heldFooter)).toBe(true);

  await page.getByRole('button', { name: 'Toggle headings' }).click();
  await expect(part(table, 'head')).toHaveCount(0);
  await page.getByRole('button', { name: 'Toggle headings' }).click();
  await expect(table.getByRole('columnheader', { name: 'Project' })).toBeVisible();
  await expect.poll(() => table.evaluate(node => Array.from(node.children, child => child.localName)))
    .toEqual(['awc-table-head', 'awc-table-body', 'awc-table-foot']);
  expect(await atlas.evaluate(node => node === window.heldRow)).toBe(true);
});

withTable('Container scrolls by keyboard at a narrow viewport and Data moves the original row', async (page, browserName) => {
  await page.setViewportSize({ width: 320, height: 900 });
  const container = page.locator('awc-table-container');
  const table = container.locator(':scope > awc-table');
  const scroller = container.locator('[part="scroll"]');
  await expect(inventory(page)).toBeVisible();
  await expect(table.getByRole('columnheader')).toHaveCount(3);
  await expect(table.getByRole('rowgroup')).toHaveCount(3);
  const widths = await scroller.evaluate(node => [node.clientWidth, node.scrollWidth, document.documentElement.scrollWidth]);
  expect(widths[1]).toBeGreaterThan(widths[0]);
  expect(widths[2]).toBeLessThanOrEqual(320);
  await expect(scroller).toHaveAttribute('tabindex', '0');
  await expect(container.getByRole('region', { name: 'Scrollable table' })).toBeVisible();
  await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
  await expect(scroller).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => scroller.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);

  const bolts = keyed(table, 'bolts');
  await bolts.evaluate(node => { window.stockRow = node; });
  await page.getByRole('button', { name: 'Reverse inventory' }).click();
  await expect(part(table, 'body').locator('awc-table-row').first()).toHaveAttribute('data-awc-child-key', 'washers');
  await expect(bolts).toHaveAttribute('data-stripe', 'true');
  expect(await bolts.evaluate(node => node === window.stockRow)).toBe(true);
  await expect.poll(() => scroller.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
  await page.setViewportSize({ width: 1000, height: 900 });
  await expect(scroller).not.toHaveAttribute('tabindex');
  await expect(container.getByRole('region', { name: 'Scrollable table' })).toHaveCount(0);
  await expect(table.getByRole('rowgroup')).toHaveCount(3);
});

withTable('Removing and recreating a table releases its old Shell without changing its sibling', async page => {
  await tableHost(page).evaluate(node => {
    window.previousTable = node;
    window.siblingTable = document.querySelector('awc-table-container > awc-table');
  });
  await page.getByRole('button', { name: 'Toggle roster' }).click();
  await expect(tableHost(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.previousTable.isConnected)).toBe(false);
  await expect(page.locator('awc-table-container > awc-table').getByRole('row')).toHaveCount(4);
  await page.getByRole('button', { name: 'Toggle roster' }).click();
  await expect(tableHost(page).getByRole('row')).toHaveCount(4);
  expect(await tableHost(page).evaluate(node => node !== window.previousTable &&
    document.querySelector('awc-table-container > awc-table') === window.siblingTable)).toBe(true);
});
