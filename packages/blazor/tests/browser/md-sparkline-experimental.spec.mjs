import { test, expect } from '@playwright/test';
import { allEngineOptions } from './scenario.mjs';

const path = '/md-sparkline-experimental';
const shell = page => page.locator('awc-shell[data-awc-kind=awc-sparkline]');
const host = page => shell(page).locator(':scope > awc-sparkline');
const events = page => page.getByTestId('spark-events');
const method = page => page.getByTestId('spark-method');

async function ready(page) {
  await page.goto(path);
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
  await expect(host(page)).toHaveJSProperty('data', [3.25, null, 9.5]);
  await expect(page.getByRole('img', { name: /Sparkline, latest 9.5, range 3.25 to 9.5/ })).toBeVisible();
}

async function stopAndCountNativeMethods(page) {
  await host(page).evaluate(node => {
    window.sparkCalls = [];
    // Count calls at the actual Core boundary while preserving their effects.
    for (const name of ['resize', 'refreshTheme']) {
      const core = node[name].bind(node);
      Object.defineProperty(node, name, {
        configurable: true,
        value() {
          window.sparkCalls.push(name);
          return core();
        },
      });
    }
  });
}

async function clickLastBar(page) {
  const canvas = host(page).locator('[part=canvas] canvas');
  const box = await canvas.boundingBox();
  expect(box).toBeTruthy();
  await page.mouse.click(box.x + box.width * (5 / 6), box.y + box.height * 0.6);
}

test('canvas clicks report the exact point once and typed methods call only their Core counterparts', allEngineOptions, async ({ page }) => {
  await ready(page);
  await stopAndCountNativeMethods(page);
  await clickLastBar(page);
  await expect(events(page)).toHaveText('2:9.5');
  await page.getByRole('button', { name: 'Resize chart' }).click();
  await expect(method(page)).toHaveText('resize:ok');
  await page.getByRole('button', { name: 'Refresh chart theme' }).click();
  await expect(method(page)).toHaveText('theme:ok');
  expect(await page.evaluate(() => window.sparkCalls)).toEqual(['resize', 'refreshTheme']);

  await page.getByRole('button', { name: 'Replace series' }).click();
  await expect(host(page)).toHaveJSProperty('data', [11.75, null, 19.125]);
  await expect(host(page)).toHaveAttribute('aria-label', /latest 19.125/);
  await clickLastBar(page);
  await expect(events(page)).toHaveText('2:9.5|2:19.125');
});

test('disposing the chart closes its reference and a new owner receives only new events', allEngineOptions, async ({ page }) => {
  await ready(page);
  await stopAndCountNativeMethods(page);
  const old = await host(page).elementHandle();
  await page.getByRole('button', { name: 'Toggle chart' }).click();
  await expect(shell(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Resize chart' }).click();
  await expect(method(page)).toHaveText('resize:ObjectDisposedException');
  expect(await page.evaluate(() => window.sparkCalls)).toEqual([]);
  const retired = await old.evaluate(async node => {
    node.dispatchEvent(new CustomEvent('mdSparkClick', { detail: { dataIndex: 2, value: 9.5 } }));
    const refresh = Object.getPrototypeOf(node).refreshTheme;
    // Core method invoked directly in this test to check its detached behavior.
    await refresh.call(node);
    return { connected: node.isConnected, hasEngine: (await node.getInstance()) !== null };
  });
  expect(retired).toEqual({ connected: false, hasEngine: false });
  await expect(events(page)).toHaveText('');

  await page.getByRole('button', { name: 'Toggle chart' }).click();
  await expect(shell(page)).toHaveAttribute('data-awc-ready', /\battached\b/);
  await clickLastBar(page);
  await expect(events(page)).toHaveText('2:9.5');
});
