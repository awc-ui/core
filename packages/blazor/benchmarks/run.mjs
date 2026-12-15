import assert from 'node:assert/strict';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';

const { values } = parseArgs({ options: {
  base: { type: 'string' }, out: { type: 'string' },
  samples: { type: 'string', default: '3' },
  plan: { type: 'string', default: 'main' },
} });
const { base, out, plan } = values;
const samples = Number(values.samples);
assert.ok(base && /^http:\/\/127\.0\.0\.1:\d+$/.test(base), 'Use a dedicated loopback benchmark host');
assert.ok(out && Number.isInteger(samples) && samples > 0 && samples <= 30);
assert.ok(['main', 'ssr', 'smoke'].includes(plan));
await mkdir(out, { recursive: true });
const raw = join(out, 'samples.jsonl');

const text = [1, 10, 50, 100].map(count => ['text', count, 0]);
const select = [['select', 1, 10], ['select', 1, 50], ['select', 1, 100], ['select', 10, 50]];
const cases = plan === 'smoke' ? [text[0], select[0]] : [...text, ...select];
const variants = plan === 'ssr' ? ['wrapped'] : ['plain', 'core', 'wrapped'];
const throttle = { cpuRate: 2, latency: 40, download: 500_000, upload: 125_000 };
const browser = await chromium.launch();
const app = await fetch(base + '/benchmarks/health').then(response => response.json());
if (app.ssr) {
  let ready = false;
  for (let attempt = 0; attempt < 40 && !ready; attempt++) {
    const response = await fetch(base + '/benchmarks/forms/wrapped/text/1/0');
    ready = response.ok && (await response.text()).includes('shadowrootmode="open"');
    if (!ready) await new Promise(resolve => setTimeout(resolve, 125));
  }
  assert.ok(ready, 'Node provider did not serve a declarative shadow before the benchmark');
}
await writeFile(join(out, 'environment.json'), JSON.stringify({
  browser: browser.version(), node: process.version, app, plan, samples, cases, variants, throttle,
  platform: os.platform(), osRelease: os.release(), arch: os.arch(), cpu: os.cpus()[0]?.model,
  viewport: { width: 1280, height: 900 }, timestamp: new Date().toISOString(),
}, null, 2) + '\n');

function installObserver() {
  const mark = {};
  const now = () => performance.now();
  const visible = element => {
    if (!element || element.getBoundingClientRect().height <= 0) return false;
    const style = getComputedStyle(element);
    return style.visibility === 'visible' && style.display !== 'none';
  };
  const root = () => document.querySelector('[data-bench-run]');
  const target = row => {
    const core = row?.querySelector('awc-text-field,awc-select');
    if (!core) return row?.querySelector('input,select');
    return core.shadowRoot?.querySelector('[part~="input"]') ??
      core.shadowRoot?.querySelector('awc-text-field')?.shadowRoot?.querySelector('[part~="input"]');
  };
  const coreReady = row => target(row) &&
    row.querySelector('awc-text-field,awc-select')?.classList.contains('hydrated');
  const attached = row => row.querySelector('awc-shell')?.getAttribute('data-awc-ready')
    ?.split(/\s+/).includes('attached');
  const captureEdit = event => {
    if (mark.action === undefined || mark.edit !== undefined) return;
    const main = root();
    if (!main?.contains(event.target)) return;
    const expected = main.dataset.benchRun === 'plain'
      ? main.dataset.benchKind === 'text' ? 'input' : 'change'
      : main.dataset.benchKind === 'text' ? 'mdInput' : 'mdChange';
    if (event.type !== expected) return;
    mark.edit = now();
    requestAnimationFrame(() => { mark.editFrame = now(); });
  };
  for (const name of ['input', 'change', 'mdInput', 'mdChange']) {
    document.addEventListener(name, captureEdit, true);
  }
  function sample() {
    const main = root();
    if (main) {
      const rows = [...main.querySelectorAll('[data-bench-row]')];
      const n = Number(main.dataset.benchCount);
      const variant = main.dataset.benchRun;
      const first = rows[0];
      const readout = first?.querySelector('[data-awc-browser-placeholder]');
      if (visible(readout) || visible(target(first))) mark.visible ??= now();
      if (variant !== 'plain' && rows.length === n && rows.every(coreReady)) mark.coreReady ??= now();
      const output = main.querySelector('output');
      if (output?.dataset.benchReady === 'true') mark.blazorReady ??= now();
      if (first && mark.blazorReady !== undefined &&
          (variant === 'plain' ? target(first) : coreReady(first)) &&
          (variant !== 'wrapped' || attached(first))) mark.firstControlReady ??= now();
      if ((variant !== 'wrapped' || rows.every(attached)) && mark.blazorReady !== undefined &&
          (variant === 'plain' || mark.coreReady !== undefined) && rows.length === n) mark.interactive ??= now();
      if (mark.edit !== undefined && Number(output?.dataset.benchCommit) > 0) {
        mark.commit ??= now();
        mark.value = output.dataset.benchValue;
      }
      if (mark.commit !== undefined && mark.editFrame !== undefined) return;
    }
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
  window.benchmarkMarks = mark;
}

function classify(url) {
  const path = new URL(url).pathname;
  if (path.includes('/_framework/')) return 'dotnetRuntime';
  if (/\/_content\/Awc\.Blazor\/.*\/core\//.test(path)) return 'core';
  if (path.includes('/_content/Awc.Blazor/')) return 'wrapper';
  if (path.includes('/benchmarks/core-baseline')) return 'nativeAdapter';
  return 'fixture';
}
const bytes = categories => Object.fromEntries(Object.entries(categories).map(([key, assets]) => [
  key, { requests: assets.length, networkBytes: assets.reduce((sum, asset) => sum + (asset.networkBytes ?? 0), 0) },
]));
async function takeMetrics() {
  const response = await fetch(base + '/benchmarks/metrics');
  assert.ok(response.ok);
  return response.json();
}

async function measure(context, variant, kind, count, size, cache, repetition) {
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  const assets = new Map();
  const sockets = { sent: 0, received: 0, sentBytes: 0, receivedBytes: 0 };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const sent = boundary => ({ response }) => {
    const size = Buffer.byteLength(response.payloadData, response.opcode === 2 ? 'base64' : 'utf8');
    sockets[boundary]++;
    sockets[boundary + 'Bytes'] += size;
  };
  session.on('Network.webSocketFrameSent', sent('sent'));
  session.on('Network.webSocketFrameReceived', sent('received'));
  session.on('Network.responseReceived', ({ requestId, type, response }) => {
    if (new URL(response.url).origin !== base || type === 'Document') return;
    assets.set(requestId, { path: new URL(response.url).pathname, bucket: classify(response.url), cached: response.fromDiskCache });
  });
  session.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
    const asset = assets.get(requestId);
    if (asset) asset.networkBytes = encodedDataLength;
  });
  await session.send('Network.enable');
  await session.send('Network.emulateNetworkConditions', {
    offline: false, latency: throttle.latency, downloadThroughput: throttle.download,
    uploadThroughput: throttle.upload, connectionType: 'wifi',
  });
  await session.send('Emulation.setCPUThrottlingRate', { rate: throttle.cpuRate });
  await session.send('Performance.enable');
  await page.addInitScript(installObserver);
  const key = { variant, kind, count, size, cache, repetition, provider: app.ssr ? 'node' : 'browser' };
  try {
    await takeMetrics();
    const response = await page.goto(base + `/benchmarks/forms/${variant}/${kind}/${count}/${size}`, { waitUntil: 'commit' });
    assert.equal(response.status(), 200);
    await page.waitForFunction(() => window.benchmarkMarks?.interactive !== undefined, undefined, { timeout: 25_000 });
    const source = await response.body();
    const html = source.toString();
    const startupSockets = { ...sockets };
    const row = page.locator('[data-bench-row="0"]');
    const target = row.locator(kind === 'select' && variant === 'plain' ? 'select' : 'input').first();
    await page.evaluate(() => { window.benchmarkMarks.action = performance.now(); });
    if (kind === 'text') {
      await target.focus();
      await target.evaluate(input => input.setSelectionRange(input.value.length, input.value.length));
      await target.press('x');
    } else if (variant === 'plain') {
      await target.selectOption('1');
    } else {
      await target.press('ArrowDown');
      await row.locator('awc-menu-item[part~="option"]').filter({ hasText: 'Option 0001' }).click({ timeout: 4_000 });
    }
    const expectedValue = kind === 'text' ? 'initialx' : '1';
    await page.waitForFunction(expected => window.benchmarkMarks?.value === expected &&
      window.benchmarkMarks.editFrame !== undefined, expectedValue, { timeout: 8_000 });
    const marks = await page.evaluate(() => window.benchmarkMarks);
    assert.equal(await page.locator('output').getAttribute('data-bench-commit'), '1');
    assert.deepEqual(errors, []);
    const interactionSockets = Object.fromEntries(Object.entries(sockets).map(([key, count]) => [key, count - startupSockets[key]]));
    const resourceSizes = await page.evaluate(() => Object.fromEntries(
      performance.getEntriesByType('resource').map(resource => [new URL(resource.name).pathname, {
        transferBytes: resource.transferSize, encodedBodyBytes: resource.encodedBodySize,
        decodedBodyBytes: resource.decodedBodySize,
      }]),
    ));
    const allAssets = Array.from(assets.values(), asset => ({ ...asset, ...resourceSizes[asset.path] }));
    const coreCode = allAssets.filter(asset => asset.bucket === 'core' && /\.m?js$/.test(asset.path));
    await session.send('HeapProfiler.collectGarbage');
    const heap = await session.send('Runtime.getHeapUsage');
    const dom = await session.send('Memory.getDOMCounters');
    const bench = {
      ...key, result: 'ok', html: { rawBytes: source.length, gzip6Bytes: gzipSync(source).length,
        contentEncoding: (await response.allHeaders())['content-encoding'] ?? null,
        declarativeShadows: Array.from(html.matchAll(/shadowrootmode=/g)).length },
      serverTiming: (await response.allHeaders())['server-timing'] ?? null,
      marks, interaction: { actionToCommitMs: marks.commit - marks.action,
        editToCommitMs: marks.commit - marks.edit, editToNextFrameMs: marks.editFrame - marks.edit },
      assets: allAssets, assetTotals: bytes(Object.groupBy(allAssets, asset => asset.bucket)),
      coreCode: { requests: coreCode.length,
        transferBytes: coreCode.reduce((sum, asset) => sum + (asset.transferBytes ?? 0), 0),
        encodedBodyBytes: coreCode.reduce((sum, asset) => sum + (asset.encodedBodyBytes ?? 0), 0),
        decodedBodyBytes: coreCode.reduce((sum, asset) => sum + (asset.decodedBodyBytes ?? 0), 0),
      },
      sockets: { startup: startupSockets, interaction: interactionSockets },
      heap: { usedBytes: heap.usedSize, domNodes: dom.nodes, documents: dom.documents },
      ssr: await takeMetrics(),
    };
    return bench;
  } catch (error) {
    const observed = await page.evaluate(() => window.benchmarkMarks ?? null).catch(() => null);
    return { ...key, result: 'fail', error: String(error), errors, observed };
  } finally {
    await page.close();
  }
}

let failures = 0;
try {
  for (let repetition = 0; repetition < samples; repetition++) {
    for (const [kind, count, size] of cases) {
      const ordered = variants.map((_, index) => variants[(index + repetition) % variants.length]);
      for (const variant of ordered) {
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
        try {
          for (const cache of ['cold', 'warm']) {
            const result = await measure(context, variant, kind, count, size, cache, repetition + 1);
            if (result.result === 'fail') failures++;
            await appendFile(raw, JSON.stringify(result) + '\n');
            console.log([variant, kind, count, size, cache, repetition + 1, result.result, result.error ?? ''].join(' '));
          }
        } finally {
          await context.close();
        }
      }
    }
  }
} finally {
  await browser.close();
}
if (failures) process.exitCode = 1;
