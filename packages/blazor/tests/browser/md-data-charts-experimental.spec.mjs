import { test, expect } from '@playwright/test';
import { allEngineOptions } from './scenario.mjs';

const families = ['area', 'bar', 'line', 'pie'];
const shell = (page, family) => page.locator(`awc-shell[data-awc-kind=awc-${family}-chart]`);
const chart = (page, family) => shell(page, family).locator(`:scope > awc-${family}-chart`);
const plot = (page, family) => chart(page, family).locator('[part=canvas]');
const events = page => page.getByTestId('chart-events');
const method = page => page.getByTestId('chart-method');

async function ready(page) {
  await page.goto('/md-data-charts-experimental');
  for (const family of families) {
    await expect(shell(page, family)).toHaveAttribute('data-awc-ready', /\battached\b/);
    await expect(plot(page, family).locator('canvas')).toBeVisible();
  }
}

async function activate(page, family) {
  const panel = plot(page, family);
  await panel.focus();
  await panel.press('Home');
  await panel.press('Enter');
}

test('Core keyboard interaction emits typed chart payloads once and redraws changed data', allEngineOptions, async ({ page }) => {
  await ready(page);
  await plot(page, 'area').press('Home');
  await expect(chart(page, 'area').locator('[aria-live=polite]')).toContainText('2.5');
  const position = await chart(page, 'area').evaluate(async node => {
    // Core scene geometry is a test oracle for an actual pointer input.
    const scene = (await node.getInstance()).getScene();
    return { x: scene.xPositions[0] + 2, y: scene.plot.y + 2 };
  });
  await plot(page, 'area').locator('canvas').click({ position });
  await expect(events(page)).toHaveText('area:0');
  await activate(page, 'bar');
  await activate(page, 'line');
  await activate(page, 'pie');
  await expect(events(page)).toHaveText('area:0|bar:0:0:2.5|line:0|pie:0:0:3.75');

  await page.getByRole('button', { name: 'Replace chart data' }).click();
  await expect(chart(page, 'area')).toHaveJSProperty('series', [
    { id: 'votes', label: 'Votes', data: [13.25, 16, null, 20] },
  ]);
  await expect(chart(page, 'line')).toHaveJSProperty('series', [
    { label: 'Rate', data: [{ x: 10, y: 14 }, { x: 20, y: 17 }, { x: 30, y: null }, { x: 40, y: 22 }] },
  ]);
  await expect(chart(page, 'pie')).toHaveJSProperty('data', [
    { label: 'East', value: 6.25 }, { label: 'West', value: 12 },
  ]);
  await activate(page, 'pie');
  await expect(events(page)).toHaveText('area:0|bar:0:0:2.5|line:0|pie:0:0:3.75|pie:0:0:6.25');
});

test('typed methods call the owned Core chart and retain exact zoom results', allEngineOptions, async ({ page }) => {
  await ready(page);
  for (const family of families) {
    await chart(page, family).evaluate((node, id) => {
      window.chartCalls ??= [];
      for (const name of ['resize', 'refreshTheme', 'setZoom', 'resetZoom']) {
        const original = node[name]?.bind(node);
        if (!original) continue;
        Object.defineProperty(node, name, {
          configurable: true,
          value(...args) {
            window.chartCalls.push([id, name, ...args]);
            return original(...args);
          },
        });
      }
    }, family);
  }

  for (const [label, expected] of [['Resize charts', 'resize'], ['Refresh chart themes', 'theme'],
    ['Zoom charts', 'zoom'], ['Reset chart zoom', 'reset']]) {
    await page.getByRole('button', { name: label }).click();
    await expect(method(page)).toHaveText(expected + ':ok');
  }

  const calls = await page.evaluate(() => window.chartCalls);
  for (const family of families) {
    const expected = [[family, 'resize'], [family, 'refreshTheme']];
    if (family !== 'pie') expected.push([family, 'setZoom', 1, 2], [family, 'resetZoom']);
    expect(calls.filter(([id]) => id === family)).toEqual(expected);
  }
  await expect.poll(async () => (await events(page).textContent()).split('|').sort()).toEqual([
    'area:zoom:0:3:True', 'area:zoom:1:2:False',
    'bar:zoom:0:3:True', 'bar:zoom:1:2:False',
    'line:zoom:0:3:True', 'line:zoom:1:2:False',
  ]);
});

for (const { family, cursorKey, activationKey, announcement, index } of [
  { family: 'area', cursorKey: 'Home', activationKey: 'Enter', announcement: 'Votes 5', index: 1 },
  { family: 'line', cursorKey: 'End', activationKey: 'Space', announcement: '30:', index: 2 },
]) {
  test(`${family} keyboard activation uses the visible zoom window and emits an absolute index`, allEngineOptions, async ({ page }) => {
    await ready(page);
    await page.getByRole('button', { name: 'Zoom charts' }).click();
    await expect(method(page)).toHaveText('zoom:ok');
    await expect.poll(async () => (await events(page).textContent()).split('|').sort()).toEqual([
      'area:zoom:1:2:False', 'bar:zoom:1:2:False', 'line:zoom:1:2:False',
    ]);

    const panel = plot(page, family);
    await panel.press(cursorKey);
    await expect(chart(page, family).locator('[aria-live="polite"]')).toContainText(announcement);
    await panel.press(activationKey);
    await expect(events(page)).toHaveText(new RegExp(`(?:^|\\|)${family}:${index}$`));
  });
}

test('a retired reference and its detached chart cannot act on the replacement', allEngineOptions, async ({ page }) => {
  await ready(page);
  const old = await chart(page, 'line').elementHandle();
  await old.evaluate(node => {
    window.retiredCalls = 0;
    Object.defineProperty(node, 'resize', { configurable: true, value() { window.retiredCalls++; } });
  });
  await page.getByRole('button', { name: 'Toggle line chart' }).click();
  await expect(shell(page, 'line')).toHaveCount(0);
  await page.getByRole('button', { name: 'Resize line', exact: true }).click();
  await expect(method(page)).toHaveText('line:ObjectDisposedException');
  expect(await page.evaluate(() => window.retiredCalls)).toBe(0);
  await old.evaluate(node => node.dispatchEvent(new CustomEvent('mdAxisClick', {
    detail: { dataIndex: 2, nativeEvent: new MouseEvent('click') },
  })));
  await expect(events(page)).toHaveText('');
  await page.getByRole('button', { name: 'Toggle line chart' }).click();
  await expect(shell(page, 'line')).toHaveAttribute('data-awc-ready', /\battached\b/);
  await activate(page, 'line');
  await expect(events(page)).toHaveText('line:0');
});

test('A missing chart entry leaves the other charts interactive and exposes Retry', allEngineOptions, async ({ page }) => {
  const entry = /\/core\/components\/awc-area-chart(?:[.][^/.]+)?[.]js$/;
  let rejected = 0;
  await page.route(entry, route => {
    rejected++;
    return route.fulfill({ status: 404, contentType: 'text/javascript', body: '' });
  });
  await page.goto('/md-data-charts-experimental');
  const notice = shell(page, 'area').getByRole('alert');
  await expect(notice).toContainText('Could not load');
  expect(rejected).toBeGreaterThan(0);
  for (const family of ['bar', 'line', 'pie']) {
    await expect(shell(page, family)).toHaveAttribute('data-awc-ready', /\battached\b/);
  }
  await activate(page, 'pie');
  await expect(events(page)).toHaveText('pie:0:0:3.75');

  await page.unroute(entry);
  await notice.getByRole('button', { name: 'Retry' }).press('Enter');
  await expect(shell(page, 'area')).toHaveAttribute('data-awc-ready', /\battached\b/);
  await expect(notice).toHaveCount(0);
});

test('focused chart announces replacement data and activates the same new value', allEngineOptions, async ({ page }) => {
  await ready(page);
  const panel = plot(page, 'bar');
  const announcement = chart(page, 'bar').locator('[aria-live="polite"]');
  await panel.press('Home');
  await expect(announcement).toContainText('2.5');

  // Model the update from a poll or push while the user stays in the chart.
  await page.getByRole('button', { name: 'Replace chart data' }).evaluate(button => button.click());
  await expect(panel).toBeFocused();
  await expect(announcement).toContainText('13.25');
  await expect(events(page)).toBeEmpty();
  await panel.press('Enter');
  await expect(events(page)).toHaveText('bar:0:0:13.25');
});

test('moving an attached Shell retains the engine and keeps managed Resize effective', allEngineOptions, async ({ page }) => {
  await ready(page);
  await page.evaluate(async () => {
    window.retainedCharts = [];
    for (const host of document.querySelectorAll('awc-area-chart,awc-bar-chart,awc-line-chart,awc-pie-chart')) {
      const ownedShell = host.parentElement;
      const engine = await host.getInstance();
      const canvas = host.shadowRoot.querySelector('[part="canvas"] canvas');
      const originalResize = engine.resize.bind(engine);
      const entry = { host, ownedShell, engine, canvas, resizeCalls: 0 };
      engine.resize = () => {
        entry.resizeCalls++;
        originalResize();
      };
      window.retainedCharts.push(entry);
      // The DOM operation used to reorder retained keyed wrappers.
      ownedShell.parentElement.append(ownedShell);
    }
    const group = window.retainedCharts[0].ownedShell.parentElement;
    group.style.width = '300px';
  });

  await expect.poll(() => page.evaluate(async () => Promise.all(window.retainedCharts.map(async entry => {
    const { host, ownedShell, engine, canvas } = entry;
    return ownedShell.contains(host) && await host.getInstance() === engine &&
      host.shadowRoot.querySelector('[part="canvas"] canvas') === canvas &&
      host.shadowRoot.querySelectorAll('[part="canvas"] canvas').length === 1;
  })))).toEqual([true, true, true, true]);
  const before = await page.evaluate(() => window.retainedCharts.map(entry => entry.resizeCalls));
  await page.getByRole('button', { name: 'Resize charts' }).click();
  await expect(method(page)).toHaveText('resize:ok');
  expect(await page.evaluate(before => window.retainedCharts.every((entry, index) =>
    entry.resizeCalls > before[index] && entry.canvas.width > 0 &&
    entry.canvas.getBoundingClientRect().width <= 300), before)).toBe(true);
});

test('a later native reconnect recreates a disposed canvas with no new entrance', allEngineOptions, async ({ page }) => {
  await ready(page);
  const result = await page.evaluate(async () => {
    const native = document.createElement('awc-pie-chart');
    native.data = [{ label: 'East', value: 3 }, { label: 'West', value: 5 }];
    let readyEvents = 0;
    native.addEventListener('mdReady', () => readyEvents++);
    const ready = new Promise(resolve => native.addEventListener('mdReady', resolve, { once: true }));
    document.body.append(native);
    await ready;
    const initial = await native.getInstance();
    native.remove();
    await new Promise(resolve => queueMicrotask(resolve));
    const disposed = await native.getInstance() === null;
    document.body.append(native);
    const rebuilt = await native.getInstance();
    const canvas = native.shadowRoot.querySelector('[part="canvas"] canvas');
    const opacity = canvas ? getComputedStyle(canvas).opacity : null;
    native.remove();
    await new Promise(resolve => queueMicrotask(resolve));
    return { disposed, rebuilt: !!rebuilt && rebuilt !== initial, opacity, readyEvents,
      disposedAgain: await native.getInstance() === null };
  });
  expect(result).toEqual({ disposed: true, rebuilt: true, opacity: '1', readyEvents: 1, disposedAgain: true });
});

test('Authored chart height reserves space while the Core modules are delayed', allEngineOptions, async ({ page }) => {
  const entry = /\/core\/components\/awc-(area|bar|line|pie)-chart(?:[.][^/.]+)?[.]js$/;
  const requested = new Set();
  const gate = Promise.withResolvers();
  await page.route(entry, async route => {
    requested.add(new URL(route.request().url()).pathname);
    await gate.promise;
    await route.continue();
  });
  try {
    await page.goto('/md-data-charts-experimental');
    await expect.poll(() => requested.size).toBe(families.length);
    const result = () => events(page).evaluate(node => node.getBoundingClientRect().top);
    const before = await result();
    gate.resolve();
    for (const family of families) {
      await expect(shell(page, family)).toHaveAttribute('data-awc-ready', /\battached\b/);
      await expect(plot(page, family).locator('canvas')).toBeVisible();
    }
    const after = await result();
    expect(Math.abs(after - before)).toBeLessThan(1);
  } finally {
    gate.resolve();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});
