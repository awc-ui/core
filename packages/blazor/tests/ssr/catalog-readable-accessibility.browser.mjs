// Run explicitly with node --test; this actual-browser regression requires
// Playwright Chromium and does not add a browser dependency to the Node unit glob.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '@playwright/test';
import { renderControl } from '../../src/Awc.Blazor.Ssr/node/renderer.mjs';
const table = { label: 'Inventory', columns: 1 };
const request = (tag, properties = {}, attributes = {}) => ({ kind: 'catalog', props: { tag, snapshot: {
  presentation: { properties, attributes }, value: tag === 'awc-slider' ? 0 : null, children: [],
} } });

test('actual browser accessibility tree exposes server meter/status/chart tables before any runtime', async () => {
  const meter = request('awc-meter', { label: 'Storage', value: 42 });
  const status = request('awc-status-dot', { label: 'Online' });
  const chart = request('awc-bar-chart', { label: 'Revenue', series: JSON.stringify([{ label: 'Sales', data: [3, 5] }]) });
  const inventory = request('awc-table', table);
  const hidden = request('awc-meter', { label: 'Authored hidden', value: 3 }, { inert: '' });
  const control = request('awc-slider', { sliderAriaLabel: 'Pending slider' });
  const html = (await Promise.all([meter, status, chart, inventory, hidden, control].map(renderControl))).map(value => value.html).join('');
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(html);
    assert.ok(await page.locator('awc-bar-chart').evaluate(host => !!host.shadowRoot), 'real parsed declarative shadow DOM');
    const cdp = await page.context().newCDPSession(page);
    const tree = (await cdp.send('Accessibility.getFullAXTree')).nodes.filter(node => !node.ignored);
    const has = (role, name) => tree.some(node => node.role?.value === role && node.name?.value === name);
    assert.ok(has('meter', 'Storage'), 'meter remains accessible while pending');
    assert.ok(has('image', 'Online'), 'labelled status remains accessible while pending');
    assert.ok(tree.some(node => node.role?.value === 'table' && /Revenue|data/i.test(node.name?.value ?? '')), 'chart data table remains accessible');
    assert.ok(has('table', 'Inventory'), 'structural table remains accessible');
    assert.equal(tree.some(node => node.name?.value === 'Authored hidden'), false, 'authored inert remains effective');
    assert.equal(tree.some(node => node.name?.value === 'Pending slider'), false, 'control guard remains effective');
  } finally { await browser.close(); }
});
