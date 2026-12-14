#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  url: { type: 'string' },
  output: { type: 'string' },
  'playwright-root': { type: 'string' },
  'package-digests': { type: 'string' },
  workload: { type: 'string', default: 'wrapped' },
  warmup: { type: 'string', default: '6' },
  cycles: { type: 'string', default: '30' },
  'settle-ms': { type: 'string', default: '4000' },
  expect: { type: 'string', default: 'report' },
  jitless: { type: 'boolean', default: false },
  'keep-snapshots': { type: 'boolean', default: false },
} });

assert.ok(values.url && values.output, 'Use --url <running lab origin> --output <evidence.json>.');
assert.ok(['wrapped', 'native'].includes(values.workload), 'Use --workload wrapped or native.');
assert.ok(['report', 'growth', 'stable'].includes(values.expect), 'Use --expect report, growth, or stable.');
const [warmup, cycles, settle] = [values.warmup, values.cycles, values['settle-ms']].map(Number);
assert.ok([warmup, cycles, settle].every(Number.isSafeInteger) && warmup >= 2 && cycles >= 8 && settle >= 2500,
  'Use at least two warm-up cycles, eight measured cycles, and 2500 ms to settle.');
const origin = new URL(values.url);
const chartUrl = new URL('/md-data-charts-experimental', origin).href;
const catalogUrl = new URL('/component-catalog', origin).href;
const load = values['playwright-root'] ? createRequire(resolve(values['playwright-root'], 'package.json')) : createRequire(import.meta.url);
const packageDigests = values['package-digests'] && JSON.parse(await readFile(values['package-digests'], 'utf8'));
const { chromium, expect } = load('@playwright/test');
const browser = await chromium.launch(values.jitless ? { args: ['--js-flags=--jitless'] } : {});
const context = await browser.newContext({ reducedMotion: 'reduce' });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
const evidence = {
  browser: browser.version(), workload: values.workload, warmup, cycles, settle, jitless: values.jitless,
  packageDigests, samples: [], errors: [],
};
page.on('pageerror', error => evidence.errors.push(error.message));
page.on('console', message => {
  if (message.type() === 'error') evidence.errors.push(message.text());
});

async function navigate(url, shells) {
  await page.evaluate(href => window.Blazor.navigateTo(href), url);
  await page.waitForURL(url, { timeout: 10_000 });
  await expect(page.locator('awc-shell[data-awc-attach]')).toHaveCount(shells);
  await expect(page.locator('awc-shell[data-awc-ready~="attached"]')).toHaveCount(shells);
  if (!shells) await expect(page.locator('.catalog-group').first()).toBeVisible();
  assert.equal(await page.evaluate(() => performance.timeOrigin), evidence.timeOrigin);
}

async function wrappedCycle() {
  await navigate(chartUrl, 4);
  const plot = page.locator('awc-line-chart [part=canvas]');
  await plot.press('Home');
  await plot.press('Enter');
  await expect(page.getByTestId('chart-events')).toHaveText('line:0');
  const toggle = page.getByRole('button', { name: 'Toggle line chart', exact: true });
  await toggle.click();
  await expect(page.locator('awc-line-chart')).toHaveCount(0);
  await toggle.click();
  await expect(plot.locator('canvas')).toBeVisible();
  await navigate(catalogUrl, 0);
}

async function nativeCycle() {
  await page.evaluate(async () => {
    const chart = document.createElement('awc-bar-chart');
    chart.noAnimation = true;
    chart.series = [{ label: 'Value', data: Array.from({ length: 201 }, (_, index) => index) }];
    let timeout;
    const ready = new Promise((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error('Native chart never became ready.')), 5000);
      chart.addEventListener('mdReady', resolve, { once: true });
    });
    try {
      document.body.append(chart);
      await ready;
      if (!chart.shadowRoot?.querySelector('table thead') || !chart.shadowRoot.querySelector('table tfoot')) {
        throw new Error('Expected the accessible table header and truncation footer.');
      }
      chart.getBoundingClientRect();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    } finally {
      clearTimeout(timeout);
      chart.remove();
    }
  });
}

async function census(index) {
  const chunks = [];
  const onChunk = ({ chunk }) => chunks.push(chunk);
  cdp.on('HeapProfiler.addHeapSnapshotChunk', onChunk);
  try {
    await cdp.send('HeapProfiler.takeHeapSnapshot', { exposeInternals: true, captureNumericValue: false });
  } finally {
    cdp.off('HeapProfiler.addHeapSnapshotChunk', onChunk);
  }
  const raw = chunks.join('');
  if (values['keep-snapshots']) await writeFile(values.output + '.' + index + '.heapsnapshot', raw);
  const { snapshot, nodes, strings } = JSON.parse(raw);
  const { node_fields: fields, node_types: types } = snapshot.meta;
  const type = fields.indexOf('type');
  const name = fields.indexOf('name');
  const size = fields.indexOf('self_size');
  const native = types[type].indexOf('native');
  const code = types[type].indexOf('code');
  const query = strings.indexOf('blink::MediaQuerySet');
  const listener = strings.indexOf('V8EventListener');
  assert.ok(type >= 0 && name >= 0 && size >= 0 && native >= 0 && code >= 0 && query >= 0 && listener >= 0,
    'Chromium did not expose the expected native heap snapshot schema.');
  let querySets = 0;
  let nativeListeners = 0;
  let codeBytes = 0;
  for (let offset = 0; offset < nodes.length; offset += fields.length) {
    if (nodes[offset + type] === native) {
      querySets += Number(nodes[offset + name] === query);
      nativeListeners += Number(nodes[offset + name] === listener);
    }
    if (nodes[offset + type] === code) codeBytes += nodes[offset + size];
  }
  return { querySets, nativeListeners, codeBytes };
}

async function checkpoint(index) {
  await delay(settle);
  await cdp.send('HeapProfiler.collectGarbage');
  await delay(50);
  await cdp.send('HeapProfiler.collectGarbage');
  const [heap, dom, owners] = await Promise.all([
    cdp.send('Runtime.getHeapUsage'),
    cdp.send('Memory.getDOMCounters'),
    page.evaluate(() => window[Symbol.for('awc.blazor.ownership')].controlIds().length),
  ]);
  assert.equal(owners, 0);
  assert.equal(await page.evaluate(() => performance.timeOrigin), evidence.timeOrigin);
  const sample = { cycles: index, ...heap, ...dom, owners, ...await census(index) };
  evidence.samples.push(sample);
  console.log(JSON.stringify(sample));
}

try {
  await page.goto(chartUrl);
  await expect(page.locator('awc-shell[data-awc-ready~="attached"]')).toHaveCount(4);
  evidence.timeOrigin = await page.evaluate(() => performance.timeOrigin);
  await navigate(catalogUrl, 0);
  const cycle = values.workload === 'wrapped' ? wrappedCycle : nativeCycle;
  for (let index = 0; index < warmup; index++) await cycle();
  await checkpoint(0);
  for (let index = 0; index < cycles; index++) await cycle();
  await checkpoint(cycles);
  const [before, after] = evidence.samples;
  evidence.querySetGrowth = after.querySets - before.querySets;
  if (values.expect === 'growth') {
    assert.ok(evidence.querySetGrowth >= cycles, 'Expected one or more additional native media query sets per cycle.');
  } else if (values.expect === 'stable') {
    assert.ok(Math.abs(evidence.querySetGrowth) <= 4, 'Native media query set count left its warm plateau.');
  }
  assert.deepEqual(evidence.errors, []);
  evidence.status = 'passed';
} catch (error) {
  evidence.status = 'failed';
  evidence.failure = error.stack ?? String(error);
  throw error;
} finally {
  await browser.close();
  await writeFile(values.output, JSON.stringify(evidence, null, 2) + '\n');
}
