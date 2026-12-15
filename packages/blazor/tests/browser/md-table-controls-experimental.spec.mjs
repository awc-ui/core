import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-table-controls-experimental';
const shell = page => page.locator('awc-shell[data-awc-kind="awc-table-container"]');
const host = page => shell(page).locator(':scope > awc-table-container');
const table = page => host(page).locator(':scope > awc-table');
const rows = page => table(page).locator(':scope > awc-table-body > awc-table-row');
const row = (page, key) => rows(page).and(page.locator(`[data-awc-child-key="${key}"]`));
const pager = page => host(page).locator(':scope > awc-table-pagination[slot=bottom]');
const toolbar = page => host(page).locator(':scope > awc-table-toolbar[slot=top]');
const button = (page, name) => page.getByRole('button', { name, exact: true });
const model = (page, value) => expect(page.getByTestId('events')).toHaveText(JSON.stringify(value));

async function setup(page) {
  await page.goto(path);
  await expect(page.getByTestId('runtime')).toHaveText('Server');
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
}

scenario('Table controls use Core roles, retain selection and focus on keyed reorder, and emit ordered requests', engines,
  async ({ browser, browserName }, info) => {
    const page = await browser.newPage({ baseURL: info.project.use.baseURL, reducedMotion: 'reduce' });
    try {
      await setup(page);
      const grid = page.getByRole('treegrid', { name: 'Project inventory' });
      await expect(grid).toBeVisible();
      await expect(grid).toHaveAttribute('aria-rowcount', '7');
      await expect(table(page).getByRole('rowgroup')).toHaveCount(2);
      await expect(table(page).getByRole('row')).toHaveCount(3);
      await expect(table(page).getByRole('rowheader', { name: 'Beta' })).toBeVisible();
      await expect(toolbar(page)).toHaveRole('toolbar');
      await expect(toolbar(page)).toHaveAccessibleName('Projects');
      await expect(pager(page)).toHaveRole('navigation');
      await expect(pager(page)).toHaveAccessibleName('Pagination');
      const sort = table(page).locator(':scope > awc-table-head > awc-table-row > awc-table-cell > awc-table-sort-label[column=name]');
      const header = table(page).getByRole('columnheader', { name: /^Project/ });
      await expect(sort).toHaveRole('button');
      await expect(sort).toHaveAccessibleName('Project');
      await expect(header).toHaveAttribute('aria-sort', 'none');
      await expect(button(page, 'Status')).toBeDisabled();
      await expect(row(page, 'Beta').locator(':scope > awc-table-cell')).toHaveCount(3);
      const toggle = row(page, 'Beta').getByRole('button', { name: 'Details for Beta' });
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(row(page, 'Beta').locator('[part=expanded]')).toHaveAttribute('aria-hidden', 'true');
      await expect(button(page, 'Previous page')).toBeDisabled();

      if (browserName === 'chromium') {
        const session = await page.context().newCDPSession(page);
        const { nodes } = await session.send('Accessibility.getFullAXTree');
        const byId = new Map(nodes.map(node => [node.nodeId, node]));
        const gridNode = nodes.find(node => !node.ignored && node.role?.value === 'treegrid' && node.name?.value === 'Project inventory');
        expect(gridNode).toBeDefined();
        const descend = node => [node, ...(node.childIds ?? []).flatMap(id => descend(byId.get(id)))];
        const roles = descend(gridNode).filter(node => !node.ignored).map(node => [node.role?.value, node.name?.value]);
        expect(roles).toContainEqual(['columnheader', 'Project']);
        expect(roles).toContainEqual(['checkbox', 'Select Beta']);
        expect(roles).toContainEqual(['button', 'Details for Beta']);
      }

      await button(page, 'Status').dispatchEvent('click');
      await model(page, []);
      const betaCheckbox = table(page).getByRole('checkbox', { name: 'Select Beta' });
      await betaCheckbox.press('Space');
      await expect(betaCheckbox).toBeChecked();
      await expect(row(page, 'Beta')).toHaveAttribute('aria-selected', 'true');
      await expect(toolbar(page).getByText('1 selected')).toBeVisible();
      await model(page, ['select:Beta']);

      await toggle.press('Enter');
      await expect(toggle).toBeFocused();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(row(page, 'Beta').getByText('Beta project details')).toBeVisible();
      await model(page, ['select:Beta', 'expand:Beta:True']);
      expect(await row(page, 'Beta').locator(':scope > [slot=expanded]').evaluate(el => el.localName)).toBe('div');

      const before = await row(page, 'Beta').elementHandle();
      await button(page, 'Reverse current rows').dispatchEvent('click');
      await expect(rows(page).first()).toHaveAttribute('data-awc-child-key', 'Alpha');
      expect(await row(page, 'Beta').evaluate((element, old) => element === old, before)).toBe(true);
      await expect(toggle).toBeFocused();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(betaCheckbox).toBeChecked();
      await expect(toolbar(page).getByText('1 selected')).toBeVisible();
      await model(page, ['select:Beta', 'expand:Beta:True']);

      await sort.press('Space');
      await expect(sort).toBeFocused();
      await expect(header).toHaveAttribute('aria-sort', 'ascending');
      await model(page, ['select:Beta', 'expand:Beta:True', 'sort:name:Ascending']);
      await button(page, 'Toggle Beta').dispatchEvent('click');
      await expect(row(page, 'Beta')).toHaveCount(0);
      await expect(toolbar(page).getByRole('heading', { name: 'Projects' })).toBeVisible();
      await model(page, ['select:Beta', 'expand:Beta:True', 'sort:name:Ascending']);
      await button(page, 'Next page').press('Enter');
      await expect(pager(page)).toHaveAttribute('page', '1');
      await expect(pager(page).getByText('3–4 of 6')).toBeVisible();
      await expect(rows(page).first()).toHaveAttribute('aria-rowindex', '4');
      const events = ['select:Beta', 'expand:Beta:True', 'sort:name:Ascending', 'page:1:2'];
      await model(page, events);
      await sort.press('Enter');
      await expect(header).toHaveAttribute('aria-sort', 'descending');
      events.push('sort:name:Descending');
      await model(page, events);
      await sort.press('Enter');
      await expect(header).toHaveAttribute('aria-sort', 'none');
      events.push('sort::None');
      await model(page, events);
    } finally { await page.close(); }
  });

scenario('Table control proposals leave sort, disclosure, and paired pagination unchanged when rejected', engines,
  async ({ browser }, info) => {
    const page = await browser.newPage({ baseURL: info.project.use.baseURL, reducedMotion: 'reduce' });
    try {
      await setup(page);
      const accept = button(page, 'Accept proposals');
      await accept.click();
      await expect(accept).toHaveAttribute('aria-pressed', 'false');
      const sort = table(page).locator('awc-table-sort-label[column=name]');
      const toggle = row(page, 'Beta').getByRole('button', { name: 'Details for Beta' });
      const next = pager(page).getByRole('button', { name: 'Next page' });
      const pageSize = pager(page).getByRole('textbox', { name: 'Rows per page:' });
      await sort.press('Enter');
      await toggle.click();
      await next.press('Space');
      await model(page, ['sort:name:Ascending', 'expand:Beta:True', 'page:1:2']);
      await expect(sort.locator('..')).toHaveAttribute('aria-sort', 'none');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(pager(page).getByText('1–2 of 6')).toBeVisible();
      await expect(rows(page).first()).toHaveAttribute('data-awc-child-key', 'Beta');

      await pageSize.press('Enter');
      await page.getByRole('option', { name: '3', exact: true }).click();
      await expect(pager(page).locator('awc-menu')).toHaveAttribute('aria-hidden', 'true');
      await model(page, ['sort:name:Ascending', 'expand:Beta:True', 'page:1:2', 'page:0:3']);
      await expect(pager(page).locator('awc-select')).toHaveJSProperty('value', '2');
      await expect(pager(page).getByText('1–2 of 6')).toBeVisible();

      await accept.click();
      await next.press('Enter');
      await expect(pager(page).getByText('3–4 of 6')).toBeVisible();
      await pageSize.press('Enter');
      await page.getByRole('option', { name: '3', exact: true }).click();
      await expect(pager(page).locator('awc-menu')).toHaveAttribute('aria-hidden', 'true');
      await expect(pager(page).getByText('1–3 of 6')).toBeVisible();
      await expect(rows(page)).toHaveCount(3);
      await expect(pager(page).locator('awc-select')).toHaveJSProperty('value', '3');
      await model(page, ['sort:name:Ascending', 'expand:Beta:True', 'page:1:2', 'page:0:3', 'page:1:2', 'page:0:3']);
    } finally { await page.close(); }
  });

scenario('Table controls retry safely when the pagination definition is missing', engines, async ({ browser }, info) => {
  const page = await browser.newPage({ baseURL: info.project.use.baseURL });
  const asset = /\/core\/components\/awc-table-pagination(?:[.][^/.]+)?[.]js$/;
  let failures = 0;
  try {
    await page.route(asset, route => {
      failures++;
      return route.fulfill({ status: 404, contentType: 'text/javascript', body: '' });
    });
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    const error = shell(page).locator('[data-awc-startup-failure]');
    await expect(error).toBeVisible({ timeout: 20_000 });
    expect(failures).toBeGreaterThan(0);
    await model(page, []);
    await page.unroute(asset);
    await error.getByRole('button', { name: 'Retry' }).click();
    await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
    await pager(page).getByRole('button', { name: 'Next page' }).press('Enter');
    await model(page, ['page:1:2']);
  } finally { await page.close(); }
});
