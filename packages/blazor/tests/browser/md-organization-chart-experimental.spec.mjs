import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { encodeSsrAttributes } from '../../../core/ssr/attributes.mjs';

const path = '/md-organization-chart-experimental';
const host = page => page.locator('awc-shell[data-awc-kind="awc-organization-chart"] > awc-organization-chart');
const node = (page, id) => host(page).locator('[role="treeitem"][data-id="' + id + '"]');
const button = (page, text) => page.getByRole('button', { name: text, exact: true });

function withChart(title, run) {
  scenario(title, engines, async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
    const faults = [];
    page.on('pageerror', error => faults.push(error.message));
    try {
      await page.goto(path);
      await expect(page.getByTestId('runtime')).toHaveText('Server');
      await expect(page.locator('awc-shell[data-awc-kind="awc-organization-chart"]')).toHaveAttribute('data-awc-ready', /attached/);
      await run(page);
      expect(faults).toEqual([]);
    } finally { await page.close(); }
  });
}

withChart('Organization chart exposes tree semantics, keyboard selection and stable collapse state', async page => {
  const tree = page.getByRole('tree', { name: 'Reporting structure' });
  await expect(tree).toBeVisible();
  await expect(tree.getByRole('group')).toHaveCount(2);
  await expect(tree.getByRole('treeitem')).toHaveCount(4);
  const director = node(page, 'director');
  const eng = node(page, 'eng');
  const analyst = node(page, 'analyst');
  await expect(director).toHaveAccessibleName('Director');
  await expect(analyst).toHaveAccessibleName('Analyst');
  await expect(director).toHaveAttribute('tabindex', '0');
  await expect(analyst).toHaveAttribute('aria-level', '3');
  await expect(eng).toHaveAttribute('aria-posinset', '1');
  await director.focus();
  await director.press('ArrowRight');
  await expect(eng).toBeFocused();
  await eng.press('ArrowRight');
  await expect(analyst).toBeFocused();
  await analyst.press('Enter');
  await expect(page.getByTestId('selection')).toHaveText('analyst|analyst');
  await expect(analyst).toHaveAttribute('aria-selected', 'true');
  await analyst.press('ArrowLeft');
  await eng.press('ArrowLeft');
  await expect(page.getByTestId('toggle')).toHaveText('eng|False');
  await expect(eng).toHaveAttribute('aria-expanded', 'false');
  await expect(analyst).toHaveCount(0);
  await button(page, 'Rename director').click();
  await expect(director.locator('[part="name"]').first()).toHaveText('Director & team');
  await expect(eng).toHaveAttribute('aria-expanded', 'false');
});

withChart('Pointer toggling keeps focus on the owning treeitem and supports the next key', async page => {
  const engineer = node(page, 'eng');
  const analyst = node(page, 'analyst');
  await analyst.focus();
  const toggle = engineer.locator('[part="toggle"]').first();
  await toggle.click();
  await expect(engineer).toBeFocused();
  await expect(engineer).toHaveAttribute('tabindex', '0');
  await expect(engineer).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('toggle')).toHaveText('eng|False');

  await page.keyboard.press('ArrowRight');
  await expect(engineer).toBeFocused();
  await expect(engineer).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('toggle')).toHaveText('eng|True');
  await page.keyboard.press('ArrowRight');
  await expect(analyst).toBeFocused();
});

withChart('An ordered update retains nodes and repairs focus after removal and collapse', async page => {
  const eng = node(page, 'eng');
  const analyst = node(page, 'analyst');
  const ops = node(page, 'ops');
  await ops.evaluate(node => { window.operations = node; });
  await ops.focus();
  await button(page, 'Reverse teams').evaluate(node => node.click());
  await expect(ops).toHaveAttribute('aria-posinset', '1');
  await expect(ops).toBeFocused();
  expect(await ops.evaluate(node => node === window.operations)).toBe(true);
  await analyst.focus();
  await button(page, 'Remove analyst').evaluate(node => node.click());
  await expect(analyst).toHaveCount(0);
  await expect(eng).toBeFocused();
  await expect(eng).toHaveAttribute('tabindex', '0');

  await button(page, 'Collapse director').evaluate(node => node.click());
  await expect(node(page, 'director')).toBeFocused();
  await expect(eng).toHaveCount(0);
  await host(page).evaluate(node => { window.oldChart = node; });
  await button(page, 'Toggle chart').click();
  await expect(host(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.oldChart.isConnected)).toBe(false);
  await button(page, 'Toggle chart').click();
  await expect(page.getByRole('tree', { name: 'Reporting structure' })).toBeVisible();
  expect(await host(page).evaluate(node => node !== window.oldChart)).toBe(true);
});

withChart('Core reads escaped SSR JSON node attributes without creating markup', async page => {
  const name = '<button id="native-injected">Quoted & named</button>';
  const { attributes } = encodeSsrAttributes('awc-organization-chart', {
    label: 'Core SSR encoding',
    nodes: [{ id: 'ssr-root', name, children: [{ id: 'ssr-child', name: 'Native child' }] }],
  }, { label: 'label', nodes: 'nodes' });
  await page.evaluate(attributes => {
    const container = document.createElement('div');
    container.id = 'ssr-chart-probe';
    container.innerHTML = '<awc-organization-chart' + attributes + '></awc-organization-chart>';
    document.body.append(container);
  }, attributes);
  const tree = page.getByRole('tree', { name: 'Core SSR encoding' });
  await expect(tree.getByRole('treeitem')).toHaveCount(2);
  await expect(tree.locator('[part="name"]').first()).toHaveText(name);
  await expect(page.locator('#native-injected')).toHaveCount(0);
});

scenario('Organization chart exposes Retry after its Core module fails', engines, async ({ browser }, testInfo) => {
  const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
  const entry = /\/core\/components\/awc-organization-chart(?:[.][^/.]+)?[.]js$/;
  try {
    let rejected = 0;
    await page.route(entry, route => {
      rejected++;
      return route.fulfill({ status: 404, contentType: 'text/javascript', body: '' });
    });
    await page.goto(path);
    const shell = page.locator('awc-shell[data-awc-kind="awc-organization-chart"]');
    const notice = shell.getByRole('alert');
    await expect(notice).toContainText('Could not load');
    expect(rejected).toBeGreaterThan(0);
    await page.unroute(entry);
    await notice.getByRole('button', { name: 'Retry' }).press('Enter');
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(page.getByRole('tree', { name: 'Reporting structure' })).toBeVisible();
    await node(page, 'director').press('Enter');
    await expect(page.getByTestId('selection')).toHaveText('director|director');
  } finally { await page.close(); }
});
