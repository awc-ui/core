#!/usr/bin/env node
import assert from 'node:assert/strict';
import { basename } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { chromium, expect } from '@playwright/test';
import { parse } from 'parse5';

const { values } = parseArgs({ options: {
  url: { type: 'string' },
  output: { type: 'string' },
  duration: { type: 'string', default: '1800' },
  interval: { type: 'string', default: '4' },
  warmup: { type: 'string', default: '10' },
  'capture-browser-heap': { type: 'boolean', default: false },
  jitless: { type: 'boolean', default: false },
  catalog: { type: 'boolean', default: false },
  'measure-managed': { type: 'boolean', default: false },
  'collect-managed-at-boundaries': { type: 'boolean', default: false },
} });

assert.ok(values.url && values.output, 'Use --url <running lab origin> --output <evidence.json>.');
const collectManaged = values['collect-managed-at-boundaries'];
assert.ok(!collectManaged || values['measure-managed'], 'Boundary collection requires --measure-managed.');
const duration = Number(values.duration) * 1000;
const interval = Number(values.interval) * 1000;
const warmup = Number(values.warmup);
assert.ok(Number.isFinite(duration) && duration > 0 && Number.isFinite(interval) && interval >= 0 &&
  Number.isSafeInteger(warmup) && warmup >= 2, 'Set positive duration, nonnegative interval, and at least two warm-up cycles.');

const root = new URL(values.url);
const fieldUrl = new URL('md-text-field-binding/server/prerender-on?provider=browser', root).href;
const buttonUrl = new URL('awc-button/server/prerender-on', root).href;
const catalogRoutes = values.catalog ? [
  { path: 'catalog-prerender/numeric-controls-experimental', tags: ['awc-number-field', 'awc-slider', 'awc-slider'],
    action: 'German native number draft + Tab commits target-model' },
  { path: 'catalog-prerender/md-tabs-experimental', tags: ['awc-tabs', 'awc-tabs'],
    action: 'Insert and remove a direct MdTab declaration' },
  { path: 'catalog-prerender/md-data-charts-experimental', tags: ['awc-area-chart', 'awc-bar-chart', 'awc-line-chart', 'awc-pie-chart'],
    action: 'Line chart Home + Enter delivers exactly one managed axis callback' },
].map(route => ({ ...route, url: new URL(route.path, root).href,
  profile: 'Interactive Server, server SSR with DSD, prerender on, Enhanced navigation',
  verifiedSsrVisits: 0, completedActions: 0 })) : [];
const owns = Symbol.for('awc.blazor.ownership');
const browser = await chromium.launch(values.jitless ? { args: ['--js-flags=--jitless'] } : {});
const context = await browser.newContext();
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
const evidence = { browser: browser.version(), requestedSeconds: duration / 1000, maximumRetainedHeapRatio: 1.05,
  warmupCycles: warmup, intervalSeconds: interval / 1000, jitless: values.jitless,
  mode: values.catalog ? 'Interactive Server, catalog server SSR + Browser-only baseline, prerender on, Enhanced navigation'
    : 'Interactive Server, Browser-only, prerender on, Enhanced navigation',
  catalog: values.catalog, cycleRoutes: [fieldUrl, ...catalogRoutes.map(route => route.url), buttonUrl],
  catalogRoutes, samples: [], errors: [],
  catalogResponseCapture: values.catalog ? { protocol: 'CDP Fetch Response-stage; original request continued unchanged',
    capturedResponses: 0, continuedResponses: 0, activeBodies: 0, activeListeners: 0, maxActiveBodies: 0,
    totalHeldMilliseconds: 0, maximumHeldMilliseconds: 0 } : undefined };
page.on('pageerror', error => evidence.errors.push(error.message));
page.on('console', message => {
  if (message.type() === 'error') evidence.errors.push(message.text());
});

async function checkpoint(cycles, boundary = false) {
  if (values.catalog) {
    assert.equal(evidence.catalogResponseCapture.activeBodies, 0, 'Catalog body capture leaked across a checkpoint.');
    assert.equal(evidence.catalogResponseCapture.activeListeners, 0, 'Catalog interception listener leaked across a checkpoint.');
  }
  await cdp.send('HeapProfiler.collectGarbage');
  const [heap, dom, identity] = await Promise.all([
    cdp.send('Runtime.getHeapUsage'),
    cdp.send('Memory.getDOMCounters'),
    page.evaluate(() => ({
      controls: window[Symbol.for('awc.blazor.ownership')].controlIds().length,
      document: window.awcSoakDocument,
    })),
  ]);
  assert.equal(identity.document, 'initial', 'Enhanced navigation changed the document.');
  if (values.catalog) assert.equal(identity.controls, 4, 'Catalog cycles must return to the four-Button ownership baseline.');
  let managed;
  if (values['measure-managed']) {
    const metricsUrl = new URL('benchmark/interop-references', root);
    async function sampleManaged() {
      const response = await page.request.get(metricsUrl.href);
      try {
        assert.ok(response.ok(), 'Start the laboratory with --BenchmarkInteropReferences true.');
        return await response.json();
      } finally {
        await response.dispose();
      }
    }
    await expect.poll(async () => {
      managed = await sampleManaged();
      return managed.active;
    }, { timeout: 10_000, message: 'Managed references did not settle to the active control count.' }).toBe(identity.controls);
    if (collectManaged && boundary) {
      metricsUrl.searchParams.set('collect', 'true');
      managed = await sampleManaged();
      assert.equal(managed.collectedManagedHeap, true, 'Set --BenchmarkCollectManagedHeap true on the dedicated host.');
      assert.equal(managed.active, identity.controls);
    }
  }
  evidence.samples.push({
    cycles, timestamp: new Date().toISOString(), usedHeap: heap.usedSize, backingStorage: heap.backingStorageSize,
    documents: dom.documents, nodes: dom.nodes, listeners: dom.jsEventListeners, controls: identity.controls,
    managedReferences: managed?.active,
    estimatedManagedBytes: managed?.estimatedManagedBytes,
    fullCollectionCount: managed?.fullCollectionCount,
    collectedManagedHeap: managed?.collectedManagedHeap,
    managedHeapBytesAfterLastCollection: managed?.managedHeapBytesAfterLastCollection,
    managedCommittedBytes: managed?.managedCommittedBytes,
    managedFragmentedBytes: managed?.managedFragmentedBytes,
    managedTotalAllocatedBytes: managed?.managedTotalAllocatedBytes,
    processWorkingSetBytes: managed?.processWorkingSetBytes,
  });
}

async function captureHeap(cycles) {
  const chunks = [];
  const onChunk = ({ chunk }) => chunks.push(chunk);
  cdp.on('HeapProfiler.addHeapSnapshotChunk', onChunk);
  try {
    await cdp.send('HeapProfiler.takeHeapSnapshot');
  } finally {
    cdp.off('HeapProfiler.addHeapSnapshotChunk', onChunk);
  }
  const path = values.output + '.' + cycles + '.heapsnapshot';
  await writeFile(path, chunks.join(''));
  evidence.heapSnapshots ??= [];
  evidence.heapSnapshots.push({ cycles, file: basename(path) });
}

async function navigate(url, selector, count) {
  await page.evaluate(destination => window.Blazor.navigateTo(destination), url);
  await page.waitForURL(url, { timeout: 10_000 });
  await expect(page.locator(selector)).toHaveCount(count, { timeout: 10_000 });
  assert.equal(await page.evaluate(() => window.awcSoakDocument), 'initial');
}

function catalogSsrHosts(html) {
  const hosts = [];
  const attribute = (node, name) => node.attrs?.find(attr => attr.name === name)?.value;
  function visit(node) {
    if (node.tagName === 'awc-shell') {
      const tag = attribute(node, 'data-awc-kind');
      const owned = (node.childNodes ?? []).filter(child => child.tagName === tag);
      assert.equal(owned.length, 1, `Server HTML must contain one owned ${tag}.`);
      const templates = (owned[0].childNodes ?? []).filter(child => child.tagName === 'template' &&
        attribute(child, 'shadowrootmode') === 'open' && child.content?.childNodes.some(child => child.tagName));
      assert.equal(templates.length, 1, `${tag} must arrive with its own server-rendered shadow tree.`);
      hosts.push(tag);
    }
    for (const child of node.childNodes ?? []) visit(child);
  }
  visit(parse(html));
  return hosts.sort();
}

async function navigateCatalog(route) {
  // Fetch owns this original response until continueRequest. Unlike Network's
  // retained response body, it cannot be evicted while we are reading it.
  const capture = evidence.catalogResponseCapture;
  const pending = new Set();
  let resolveCapture, rejectCapture;
  const captured = new Promise((resolve, reject) => { resolveCapture = resolve; rejectCapture = reject; });
  let responses = 0;
  let failed = false;
  const onPaused = event => {
    responses++;
    capture.activeBodies++;
    capture.maxActiveBodies = Math.max(capture.maxActiveBodies, capture.activeBodies);
    const heldAt = performance.now();
    const job = (async () => {
      let html;
      try {
        assert.equal(event.request.url, route.url, 'Intercepted a different catalog response.');
        assert.equal(event.request.method, 'GET');
        assert.equal(event.responseStatusCode, 200, `Catalog navigation failed: ${route.path}`);
        const body = await cdp.send('Fetch.getResponseBody', { requestId: event.requestId });
        html = body.base64Encoded ? Buffer.from(body.body, 'base64').toString('utf8') : body.body;
        capture.capturedResponses++;
      } finally {
        // No URL/header/body overrides, fulfillment or second HTTP request.
        await cdp.send('Fetch.continueRequest', { requestId: event.requestId });
        capture.continuedResponses++;
        const heldMs = performance.now() - heldAt;
        capture.totalHeldMilliseconds += heldMs;
        capture.maximumHeldMilliseconds = Math.max(capture.maximumHeldMilliseconds, heldMs);
      }
      // Only parsed tag names survive the job; no response body/DOM is retained.
      return catalogSsrHosts(html);
    })();
    pending.add(job);
    job.then(hosts => {
      pending.delete(job); capture.activeBodies--; resolveCapture(hosts);
    }, error => {
      pending.delete(job); capture.activeBodies--; rejectCapture(error);
    });
  };
  const timer = setTimeout(() => rejectCapture(new Error(`Catalog response capture timed out: ${route.path}`)), 10_000);
  cdp.on('Fetch.requestPaused', onPaused);
  capture.activeListeners++;
  let hosts;
  try {
    [hosts] = await Promise.all([
      captured,
      (async () => {
        await cdp.send('Fetch.enable', { patterns: [{ urlPattern: route.url, requestStage: 'Response' }] });
        await navigate(route.url, 'awc-shell[data-awc-ready~="attached"]', route.tags.length);
      })(),
    ]);
    await expect(page.locator('awc-shell')).toHaveCount(route.tags.length);
    await expect(page.locator('[data-awc-startup-failure]')).toHaveCount(0);
  } catch (error) {
    failed = true;
    // Aborting a failed run closes paused requests, including a stalled body
    // read, before awaiting cleanup. Never disable Fetch during a body read.
    await context.close().catch(() => {});
    throw error;
  } finally {
    clearTimeout(timer);
    cdp.off('Fetch.requestPaused', onPaused);
    capture.activeListeners--;
    await Promise.allSettled([...pending]);
    pending.clear();
    if (!failed) await cdp.send('Fetch.disable');
  }
  assert.equal(responses, 1, 'Expected exactly one actual catalog navigation response.');
  assert.equal(capture.activeBodies, 0);
  assert.equal(capture.activeListeners, 0);
  assert.deepEqual(hosts, [...route.tags].sort());
  route.verifiedSsrVisits++;
}

async function catalogCycle(index) {
  await navigateCatalog(catalogRoutes[0]);
  await expect(page.getByTestId('runtime')).toHaveText('Server');
  await expect(page.getByTestId('target-model')).toHaveText('1.5');
  const target = 2.5 + index % 7;
  const input = page.locator('awc-number-field awc-text-field[part="field"] input');
  await input.fill(String(target).replace('.', ','));
  await input.press('Tab');
  await expect(page.getByTestId('target-model')).toHaveText(String(target));
  catalogRoutes[0].completedActions++;

  await navigateCatalog(catalogRoutes[1]);
  await expect(page.getByTestId('tabs-runtime')).toHaveText('Server');
  const declared = page.getByRole('tablist', { name: 'Direct declarations', exact: true });
  await expect(declared.getByRole('tab')).toHaveCount(2);
  await page.getByRole('button', { name: 'Toggle declaration', exact: true }).click();
  await expect(declared.getByRole('tab', { name: 'Inserted', exact: true })).toBeVisible();
  await expect(declared.getByRole('tab')).toHaveCount(3);
  await page.getByRole('button', { name: 'Toggle declaration', exact: true }).click();
  await expect(declared.getByRole('tab')).toHaveCount(2);
  catalogRoutes[1].completedActions++;

  await navigateCatalog(catalogRoutes[2]);
  for (const tag of catalogRoutes[2].tags) await expect(page.locator(`${tag} [part="canvas"] canvas`)).toBeVisible();
  const plot = page.locator('awc-line-chart [part="canvas"]');
  await expect(page.getByTestId('chart-events')).toHaveText('');
  await plot.press('Home');
  await plot.press('Enter');
  await expect(page.getByTestId('chart-events')).toHaveText('line:0');
  catalogRoutes[2].completedActions++;
}

async function cycle(index) {
  await navigate(fieldUrl, '[data-testid="text-draft"] awc-shell[data-awc-ready~="attached"]', 1);
  const input = page.locator('[data-testid="text-draft"] awc-text-field input');
  const value = 'Soak ' + String(index).padStart(5, '0');
  await input.fill(value);
  await expect(page.getByTestId('text-model')).toHaveText(value);
  if (values.catalog) await catalogCycle(index);
  await navigate(buttonUrl, 'awc-shell[data-awc-kind="awc-button"][data-awc-ready~="attached"]', 4);
}

try {
  await page.goto(buttonUrl);
  await expect(page.locator('awc-shell[data-awc-kind="awc-button"][data-awc-ready~="attached"]')).toHaveCount(4);
  await page.evaluate(() => { window.awcSoakDocument = 'initial'; });
  assert.ok(await page.evaluate(symbol => !!window[Symbol.for(symbol)], Symbol.keyFor(owns)));
  for (let index = 0; index < warmup; index++) await cycle(index);
  await checkpoint(0, true);
  if (values['capture-browser-heap']) await captureHeap(0);
  const started = performance.now();
  let cycles = 0;
  do {
    const cycleStarted = performance.now();
    await cycle(warmup + cycles);
    cycles++;
    if (cycles % 20 === 0) {
      await checkpoint(cycles);
      console.log(`Interactive soak: ${cycles} completed cycles, ${Math.round((performance.now() - started) / 1000)} seconds.`);
    }
    const pause = cycleStarted + interval - performance.now();
    if (pause > 0) await delay(pause);
  } while (performance.now() - started < duration);
  evidence.measuredSeconds = (performance.now() - started) / 1000;
  await checkpoint(cycles, true);
  if (values['capture-browser-heap']) await captureHeap(cycles);
  const initial = evidence.samples[0];
  const final = evidence.samples.at(-1);
  evidence.heapRatio = final.usedHeap / initial.usedHeap;
  assert.equal(final.controls, initial.controls, 'The ownership store retained controls from old pages.');
  assert.equal(final.listeners, initial.listeners, 'The browser listener count did not return to its warm baseline.');
  assert.equal(final.managedReferences, initial.managedReferences, 'Managed references did not return to the warm baseline.');
  assert.ok(evidence.heapRatio <= evidence.maximumRetainedHeapRatio, 'Retained browser heap exceeded the 5% limit.');
  assert.deepEqual(evidence.errors, []);
  evidence.status = 'passed';
} catch (error) {
  evidence.status = 'failed';
  evidence.failure = error.stack ?? String(error);
  throw error;
} finally {
  await writeFile(values.output, JSON.stringify(evidence, null, 2) + '\n');
  await browser.close();
}
