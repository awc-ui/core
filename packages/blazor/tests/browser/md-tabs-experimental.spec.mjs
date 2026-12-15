import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { delayTabsWasmStartup } from './tabs-startup-regression.mjs';

const path = '/md-tabs-experimental';
const shell = 'awc-shell[data-awc-kind="awc-tabs"]';
const framework = /\/_framework\/blazor\.web(?:\.[^/]+)?\.js(?:\?.*)?$/;
const attached = `${shell}[data-awc-ready~="attached"]`;
const labels = list => list.getByRole('tab').evaluateAll(tabs => tabs.map(tab => tab.getAttribute('label')));

// Match the MdSelect ownership harness's .NET startup ceiling, independently
// of the ordinary 5s component-adoption and functional assertions.
const runtimeTimeout = 30_000;

async function ready(page, route = path, runtime = 'Server') {
  await page.goto(route);
  await expect(page.getByTestId('tabs-runtime')).toHaveText(runtime, { timeout: runtimeTimeout });
  await expect(page.locator(attached)).toHaveCount(2);
  return page.getByRole('tablist', { name: 'Project views' });
}

scenario('Product Tabs retains prerendered tabs and text panels, with direct MdTab declarations', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  try {
    await page.route(framework, async route => { await gate; await route.continue(); });
    await page.goto('/catalog-prerender/md-tabs-experimental', { waitUntil: 'commit' });
    const initial = page.locator('awc-tabs[aria-label="Project views"]');
    await expect(initial.locator(':scope > awc-tab')).toHaveCount(3);
    await expect(initial.locator(':scope > awc-tab').first()).toHaveAttribute('icon', 'home');
    await expect(page.locator('awc-tabs[aria-label="Direct declarations"] > awc-tab')).toHaveCount(2);
    await expect(page.locator('awc-tabs[aria-label="Project views"] + div > div').first()).toHaveText('<b>Summary as text</b>');
    await initial.evaluate(host => {
      host.originalTabs = [...host.children];
      host.originalPanels = [...host.nextElementSibling.children];
    });
    release();
    await expect(page.getByTestId('tabs-runtime')).toHaveText('Server', { timeout: runtimeTimeout });
    await expect(page.locator(attached)).toHaveCount(2);
    const list = page.getByRole('tablist', { name: 'Project views' });
    const first = list.getByRole('tab', { name: 'Summary' });
    await expect(first).toHaveAttribute('aria-selected', 'true');
    const panel = page.getByRole('tabpanel', { name: 'Summary' });
    await expect(panel).toBeVisible();
    await expect(panel).toHaveText('<b>Summary as text</b>');
    await expect(panel.locator('b')).toHaveCount(0);
    expect(await first.getAttribute('aria-controls')).toBe(await panel.getAttribute('id'));
    expect(await list.evaluate(host => host.originalTabs.every((node, index) => host.children[index] === node) &&
      host.originalPanels.every((node, index) => host.nextElementSibling.children[index] === node))).toBe(true);
    await expect(page.getByTestId('tabs-edits')).toHaveText('0');

    const direct = page.getByRole('tablist', { name: 'Direct declarations' });
    await expect(direct.getByRole('tab')).toHaveCount(2);
    await page.getByRole('button', { name: 'Toggle declaration' }).click();
    await expect.poll(() => labels(direct)).toEqual(['Overview', 'Inserted', 'Archive']);
  } finally { release(); await page.close(); }
});

scenario('Product Tabs follows keyed active and focused nodes across reorder and removal', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    const list = await ready(page);
    const summary = list.getByRole('tab', { name: 'Summary' });
    const activity = list.getByRole('tab', { name: 'Activity' });
    await summary.focus();
    await summary.press('ArrowRight');
    await expect(activity).toBeFocused();
    await expect(activity).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel', { name: 'Activity' })).toBeVisible();
    await expect(page.getByTestId('tabs-index')).toHaveText('2');
    await list.evaluate(host => { host.selectedTab = host.children[2]; host.selectedPanel = host.nextElementSibling.children[2]; });

    // Invoke without moving focus out of the tab strip.
    await page.getByRole('button', { name: 'Reorder tabs' }).evaluate(button => button.click());
    await expect.poll(() => labels(list)).toEqual(['Activity', 'Summary', 'Blocked']);
    await expect(page.getByTestId('tabs-index')).toHaveText('0');
    await expect(page.getByTestId('tabs-structure')).toHaveText('1');
    await expect(activity).toBeFocused();
    await expect(activity).toHaveAttribute('tabindex', '0');
    expect(await list.evaluate(host => host.children[0] === host.selectedTab &&
      host.nextElementSibling.children[0] === host.selectedPanel)).toBe(true);

    await page.getByRole('button', { name: 'Remove first tab' }).evaluate(button => button.click());
    await expect.poll(() => labels(list)).toEqual(['Summary', 'Blocked']);
    await expect(summary).toBeFocused();
    await expect(page.getByRole('tabpanel', { name: 'Summary' })).toBeVisible();
    await expect(page.getByTestId('tabs-structure')).toHaveText('2');

    await page.getByRole('button', { name: 'Remove first tab' }).evaluate(button => button.click());
    await expect.poll(() => labels(list)).toEqual(['Blocked']);
    await expect(page.getByTestId('tabs-index')).toHaveText('-1');
    await expect(list.getByRole('tab', { name: 'Blocked' })).toHaveAttribute('aria-selected', 'false');
    const disabledPanel = page.locator('awc-tabs#product-tabs + div > [role="tabpanel"]');
    await expect(disabledPanel).toHaveCount(1);
    await expect(disabledPanel).toBeHidden();
    await expect(disabledPanel).toHaveAttribute('inert', '');
    await expect(page.getByTestId('tabs-structure')).toHaveText('3');
  } finally { await page.close(); }
});

scenario('Product Tabs repairs persisted history state from the committed model without an edit', engines, async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  try {
    const list = await ready(page);
    await list.getByRole('tab', { name: 'Activity' }).click();
    await expect(page.getByTestId('tabs-index')).toHaveText('2');
    await expect(page.getByTestId('tabs-edits')).toHaveText('1');
    await list.evaluate(host => {
      host.activeTabIndex = 0;
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await expect(list.getByRole('tab', { name: 'Activity' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel', { name: 'Activity' })).toBeVisible();
    await expect(page.getByTestId('tabs-edits')).toHaveText('1');
    await page.getByRole('button', { name: 'Reset to first tab' }).click();
    await expect(page.getByTestId('tabs-index')).toHaveText('0');
    await expect(page.getByRole('tabpanel', { name: 'Summary' })).toBeVisible();
    await expect(page.getByTestId('tabs-structure')).toHaveText('0');
  } finally { await page.close(); }
});

for (const [mode, runtime, warm, slowStartup = false] of [
  ['wasm', 'WebAssembly', false], ['auto', 'Server', false], ['auto', 'WebAssembly', true],
  ['auto', 'WebAssembly', true, true],
]) {
  scenario(`Product Tabs attaches to the product bridge in ${mode}${warm ? ' warm' : ''}${slowStartup ? ' with delayed WASM warm-up' : ''}`, engines, async ({ browser }) => {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    let delayed;
    try {
      if (slowStartup) delayed = await delayTabsWasmStartup(page);
      if (warm) {
        await ready(page, `${path}/wasm`, 'WebAssembly');
        // Prove the cold warm-up delay before Auto uses the browser's real cache.
        if (delayed) {
          expect(delayed.deliveries).toHaveLength(1);
          expect(delayed.deliveries.every(delivery => delivery.heldMs > 5_000)).toBe(true);
          await delayed.dispose();
        }
      }
      const list = await ready(page, `${path}/${mode}`, runtime);
      await list.getByRole('tab', { name: 'Activity' }).click();
      await expect(page.getByRole('tabpanel', { name: 'Activity' })).toBeVisible();
      await expect(page.getByTestId('tabs-index')).toHaveText('2');
    } finally {
      try { await delayed?.dispose(); } finally { await page.close(); }
    }
  });
}
