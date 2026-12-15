#!/usr/bin/env node
import { chromium, firefox, webkit, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { hiddenInitially, inspectPrerenderHtml, shellCounts } from './catalog-prerender.mjs';
import { observeCatalogInteractions, observeCatalogSockets, catalogInteractionDiagnostics, deferSearchFocusUntilNumberFocus } from './catalog-interaction-probe.mjs';

const { values } = parseArgs({ options: {
  url: { type: 'string' }, artifacts: { type: 'string' },
  prerender: { type: 'boolean', default: false },
  'browser-engine': { type: 'string', multiple: true },
} });
if (!values.url || !values.artifacts) throw new Error('--url and --artifacts are required');
const origin = new URL(values.url);
if (!['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname)) throw new Error('Use a loopback consumer URL');
await mkdir(values.artifacts, { recursive: true });
const engines = { chromium, firefox, webkit };
const report = { scope: 'local-catalog-family-smoke', url: values.url,
  profile: { mode: 'Server', prerender: values.prerender, provider: values.prerender ? 'SSR' : 'Browser-only' },
  startedAt: new Date().toISOString(), engines: [] };
const output = (page, id) => page.locator(`#${id}`);
const click = (page, name) => page.getByRole('button', { name, exact: true }).click();
const checks = [
  ['baseline-form', async page => {
    await page.getByRole('textbox', { name: 'Delivery name', exact: true }).fill('Packed');
    await page.getByRole('checkbox', { name: 'Delivery accepted', exact: true }).click();
    await page.locator('awc-select').getByRole('textbox').press('Enter');
    await page.getByRole('option', { name: 'East', exact: true }).click();
    await expect(output(page, 'baseline-model')).toHaveText('Packed|True|east');
    await click(page, 'Save delivery');
    await expect(output(page, 'baseline-saved')).toHaveText('Packed|True|east');
    await click(page, 'Reset delivery');
    await expect(output(page, 'baseline-model')).toHaveText('Initial|False|west');
    await expect(page.getByRole('textbox', { name: 'Delivery name', exact: true })).toHaveValue('Initial');
    await expect(page.getByRole('checkbox', { name: 'Delivery accepted', exact: true })).not.toBeChecked();
    await expect(page.locator('awc-select')).toHaveJSProperty('value', 'west');
  }],
  ['actions', async page => {
    await click(page, 'Create delivery');
    await expect(output(page, 'action-count')).toHaveText('1');
  }],
  ['selection', async page => {
    await page.getByRole('switch', { name: 'Delivery alerts', exact: true }).click();
    await expect(output(page, 'switch-model')).toHaveText('True');
    await page.getByText('Grid view', { exact: true }).click();
    await expect(output(page, 'selection-model')).toHaveText('grid');
  }],
  ['text-input', async page => {
    const editor = page.getByRole('combobox', { name: 'Find delivery', exact: true });
    await editor.fill('parcel');
    await expect(output(page, 'search-model')).toHaveText('parcel');
    await editor.press('Enter');
    await expect(output(page, 'search-count')).toHaveText('1');
  }],
  ['numeric-input', async page => {
    const editor = page.getByRole('textbox', { name: 'Delivery weight', exact: true });
    await editor.fill('7.5');
    expect(await editor.inputValue(), 'Numeric fill must insert into the focused native editor').toBe('7.5');
    await editor.press('Tab');
    await expect(output(page, 'number-model')).toHaveText('7.5');
    await expect(editor).toHaveValue('7.5');
  }],
  ['pickers', async page => {
    const editor = page.getByRole('textbox', { name: 'Delivery date', exact: true });
    await editor.fill('29.02.2024');
    await editor.press('Tab');
    await expect(output(page, 'date-model')).toHaveText('2024-02-29');
    await expect(editor).toHaveValue('29.02.2024');
  }],
  ['keyed-collections', async page => {
    await click(page, 'Delivery details');
    await expect(output(page, 'collection-model')).toHaveText('details');
    await expect(page.getByText('Packed catalog details', { exact: true })).toBeVisible();
  }],
  ['navigation', async page => {
    await page.getByRole('tab', { name: 'Delivery history', exact: true }).click();
    await expect(output(page, 'navigation-count')).toHaveText('1');
  }],
  ['overlays', async page => {
    await page.getByRole('button', { name: 'Open delivery dialog', exact: true }).press('Enter');
    const surface = page.locator('awc-dialog [part=container]');
    await expect(page.getByRole('alertdialog', { name: 'Delivery dialog', exact: true })).toBeVisible();
    await expect(surface).toHaveCSS('opacity', '1');
    await expect(output(page, 'dialog-model')).toHaveText('True');
    await page.keyboard.press('Escape');
    await expect(output(page, 'dialog-model')).toHaveText('False');
    await expect(output(page, 'dialog-closed')).toHaveText('1');
    // Core retains its closed surface for transitions; opacity and inertness
    // express closure, whereas Playwright's visibility ignores opacity.
    await expect(page.locator('awc-dialog')).toHaveJSProperty('open', false);
    await expect(surface).toHaveCSS('opacity', '0');
    await expect(surface).toHaveCSS('pointer-events', 'none');
    await expect(surface).toHaveAttribute('inert', '');
    await expect(page.getByRole('button', { name: 'Open delivery dialog', exact: true })).toBeFocused();
  }],
  ['menus', async page => {
    await click(page, 'Delivery actions');
    await page.getByRole('menuitem', { name: 'Archive delivery', exact: true }).click();
    await expect(output(page, 'menu-model')).toHaveText('archive');
  }],
  ['feedback', async page => {
    await click(page, 'Show delivery notice');
    await click(page, 'Undo delivery');
    await expect(output(page, 'feedback-count')).toHaveText('1');
    await expect(page.getByRole('button', { name: 'Undo delivery', exact: true })).toBeHidden();
  }],
  ['presentation', async page => {
    const meter = page.getByRole('meter', { name: 'Delivery capacity', exact: true });
    await expect(meter).toHaveAttribute('aria-valuenow', '25');
    await click(page, 'Update delivery capacity');
    await expect(meter).toHaveAttribute('aria-valuenow', '75');
  }],
  ['tables', async page => {
    await click(page, 'Delivery project');
    await expect(output(page, 'table-model')).toHaveText('Ascending');
    await expect(page.locator('awc-table-body > awc-table-row').first()).toHaveAttribute('data-awc-child-key', 'Alpha');
    await expect(page.getByRole('columnheader', { name: 'Delivery project sorted ascending', exact: true })).toHaveAttribute('aria-sort', 'ascending');
  }],
  ['charts', async page => {
    const canvas = page.locator('awc-sparkline [part=canvas] canvas');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    expect(box).toBeTruthy();
    await page.mouse.click(box.x + box.width * (5 / 6), box.y + box.height * 0.6);
    await expect(output(page, 'chart-model')).toHaveText('2:9.5');
  }],
  ['hierarchy', async page => {
    const node = page.getByRole('treeitem', { name: 'Delivery analyst', exact: true });
    await node.press('Enter');
    await expect(output(page, 'hierarchy-model')).toHaveText('analyst');
    await expect(node).toHaveAttribute('aria-selected', 'true');
  }],
  ['search-focus-handoff', async page => {
    // A separate fresh circuit keeps the original family checks unchanged.
    await ready(page);
    const dispose = await deferSearchFocusUntilNumberFocus(page);
    try {
      const search = page.getByRole('combobox', { name: 'Find delivery', exact: true });
      await search.fill('parcel');
      await expect(output(page, 'search-model')).toHaveText('parcel');
      await search.press('Enter');
      await expect(output(page, 'search-count')).toHaveText('1');
      expect((await catalogInteractionDiagnostics(page)).searchFocusGate.scheduled,
        'The test must capture exactly the pending Search focus callback').toBe(1);
      const editor = page.getByRole('textbox', { name: 'Delivery weight', exact: true });
      await editor.fill('7.5');
      expect(await editor.inputValue(), 'Pending Search focus must not redirect the native numeric insertion').toBe('7.5');
      await editor.press('Tab');
      await expect(output(page, 'number-model')).toHaveText('7.5');
      await expect(editor).toHaveValue('7.5');
      await expect(output(page, 'search-model')).toHaveText('parcel');
      const evidence = await catalogInteractionDiagnostics(page);
      const gate = evidence.searchFocusGate;
      expect(gate.handoffs).toBeGreaterThan(0);
      expect(gate.cancelled + gate.released, 'The captured callback must be cancelled or safely evaluated').toBe(1);
      return evidence;
    } finally {
      await dispose();
    }
  }],
];

async function attached(page) {
  await expect(output(page, 'catalog-runtime')).toHaveText('Server', { timeout: 30_000 });
  await expect(output(page, 'catalog-runtime')).toHaveAttribute('data-interactive', 'true');
  await expect(output(page, 'catalog-type-count')).toHaveText('344');
  const shells = page.locator('awc-shell[data-awc-kind]');
  expect(await shells.count()).toBeGreaterThan(20);
  for (const shell of await shells.all()) await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 30_000 });
  await observeCatalogInteractions(page);
}

async function ready(page) {
  await page.goto(values.url, { waitUntil: 'domcontentloaded' });
  await attached(page);
}

async function initialStylesReady(page) {
  await expect.poll(() => page.evaluate(() => {
    const sheets = [...document.querySelectorAll('link[rel="stylesheet"]')];
    return sheets.length > 0 && sheets.every(sheet => sheet.sheet !== null);
  }), { message: 'Published styles must load before measuring the first styled frame' }).toBe(true);
  // Firefox with page JavaScript disabled can report loaded fonts while
  // never settling a page-world FontFaceSet promise. Keep this evaluation
  // entirely synchronous, including checks of the fonts used by actual text.
  await expect.poll(() => page.evaluate(() => {
    const roots = [document];
    const required = new Map();
    for (let index = 0; index < roots.length; index++) {
      for (const element of roots[index].querySelectorAll('*')) {
        if (element.shadowRoot) roots.push(element.shadowRoot);
        if (['STYLE', 'SCRIPT', 'TEMPLATE'].includes(element.tagName)) continue;
        let content = '';
        for (const node of element.childNodes) {
          if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
          const range = document.createRange();
          range.selectNode(node);
          if ([...range.getClientRects()].some(rect => rect.width > 0 && rect.height > 0)) content += node.textContent;
        }
        if (element.matches('input,textarea') && element.getBoundingClientRect().width > 0) content += element.value || element.placeholder;
        if (!content.trim()) continue;
        const css = getComputedStyle(element);
        if (css.display === 'none' || css.visibility === 'hidden') continue;
        const font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
        required.set(font, (required.get(font) ?? '') + content);
      }
    }
    return {
      status: document.fonts.status,
      pending: [...required].filter(([font, content]) => !document.fonts.check(font, content)).map(([font]) => font),
    };
  }), { message: 'FontFaceSet and fonts used by rendered text must be loaded before sampling' })
    .toEqual({ status: 'loaded', pending: [] });
}

async function prerenderThenAttach(page, name, result) {
  result.initialHtml = { status: 'running' };
  const framework = url => /\/_framework\/blazor\.web(?:\.[^/.]+)?\.js$/.test(url.pathname);
  let blocked = 0;
  // Finish the parser-blocking request while retaining explicit activation.
  // A pending classic script keeps FontFaceSet.ready unresolved in Firefox
  // and WebKit, even after the visible fonts have loaded.
  await page.route(url => framework(url) && !url.searchParams.has('awcConsumerOriginal'), async route => {
    blocked++;
    const original = new URL(route.request().url());
    original.searchParams.set('awcConsumerOriginal', '1');
    await route.fulfill({ contentType: 'text/javascript', body: `window.awcConsumerStart = () => {
      const script = document.createElement('script');
      script.src = ${JSON.stringify(original.href)};
      document.head.append(script);
    };` });
  });
  let originals;
  try {
    const response = await page.goto(values.url, { waitUntil: 'domcontentloaded' });
    expect(response?.status()).toBe(200);
    const html = await response.text();
    await writeFile(path.join(values.artifacts, `${name}-catalog-initial.html`), html);
    result.initialHtml = inspectPrerenderHtml(html);
    // Keep this phase running until the browser has consumed DSD and displayed it.
    result.initialHtml.status = 'running';
    await expect(output(page, 'catalog-rendered')).toHaveCount(1);
    await expect(output(page, 'catalog-runtime')).toHaveAttribute('data-interactive', 'false');
    await expect.poll(() => blocked, { message: 'Blazor bootstrap must be withheld' }).toBe(1);
    await expect.poll(() => page.evaluate(() => typeof window.awcConsumerStart)).toBe('function');
    await initialStylesReady(page);
    const shells = page.locator('awc-shell');
    await expect(shells).toHaveCount(Object.values(shellCounts).reduce((sum, count) => sum + count, 0));
    for (const [tag, count] of Object.entries(shellCounts)) {
      const hosts = page.locator(`awc-shell > ${tag}`);
      await expect(hosts).toHaveCount(count);
      const initialRoots = result.initialHtml.roots.filter(root => root.tag === tag);
      for (const [index, host] of (await hosts.all()).entries()) {
        // Supported buttons also contain placeholders. Only the Submit fixture
        // identified by the HTTP inspection may use its Browser-only readout.
        const submitReadout = tag === 'awc-button' && initialRoots[index]?.markup === 'baseline-submit-readout';
        if (submitReadout) {
          const readout = host.locator(':scope > [data-awc-browser-placeholder="awc-button"]');
          await expect(readout).toHaveCount(1);
          await expect(readout).toHaveText('Save delivery');
          await expect(host).toHaveAttribute('data-awc-browser-pending', '');
          await expect(readout).toHaveAttribute('aria-busy', 'true');
          await expect(readout).toBeVisible();
        } else {
          expect(await host.evaluate(node => Boolean(node.shadowRoot?.children.length)), `${tag}: DSD was not adopted`).toBe(true);
        }
        if (tag === 'awc-status-dot') {
          await expect(host).toHaveAttribute('role', 'img');
          await expect(host).toHaveAttribute('aria-label', 'Delivery service online');
          await expect.poll(() => host.evaluate(node => getComputedStyle(node).backgroundColor)).not.toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/);
        }
        if (!hiddenInitially.includes(tag)) {
          await expect(host).toBeVisible();
          await expect.poll(() => host.evaluate(node => Number(getComputedStyle(node).opacity)),
            { message: `${tag}: initial content must not be transparent` }).toBeGreaterThan(0);
        }
      }
    }
    await expect(page.locator('awc-shell > awc-text-field input')).toHaveValue('Initial');
    result.initialHtml.geometry = await shells.evaluateAll(nodes => nodes.map(shell => {
      const host = Array.from(shell.children).find(child => child.localName === shell.getAttribute('data-awc-kind'));
      const rect = host.getBoundingClientRect();
      return { tag: host.localName, width: rect.width, height: rect.height, visibility: getComputedStyle(host).visibility };
    }));
    await page.screenshot({ path: path.join(values.artifacts, `${name}-catalog-before-bootstrap.png`), fullPage: true });
    originals = await page.evaluateHandle(() => Array.from(document.querySelectorAll('awc-shell'), shell =>
      Array.from(shell.children).find(child => child.localName === shell.getAttribute('data-awc-kind'))));
    result.initialHtml.status = 'passed';
  } catch (error) {
    result.initialHtml.status = 'failed';
    result.initialHtml.error = String(error);
    await page.screenshot({ path: path.join(values.artifacts, `${name}-catalog-prerender-failure.png`), fullPage: true }).catch(() => {});
    throw error;
  } finally {
    await page.evaluate(() => window.awcConsumerStart?.());
    await page.unrouteAll({ behavior: 'wait' });
  }
  try {
    await attached(page);
    result.retainedPrerenderHosts = await originals.evaluate(nodes => nodes.map(host =>
      host.isConnected && host.parentElement?.localName === 'awc-shell'
      && host.parentElement.getAttribute('data-awc-kind') === host.localName
      && host.parentElement.getAttribute('data-awc-ready')?.split(/\s+/).includes('attached')));
    expect(result.retainedPrerenderHosts.every(Boolean), 'Activation replaced a prerendered Core host').toBe(true);
  } finally {
    await originals.dispose();
  }
}

const selectedEngines = values['browser-engine'] ?? (values.prerender ? Object.keys(engines) : ['chromium']);
for (const name of [...new Set(selectedEngines)]) {
  if (!engines[name]) throw new Error(`Unknown browser engine: ${name}`);
  const result = { name, checks: [], errors: [], consoleErrors: [], failedResponses: [],
    initialHtml: { status: values.prerender ? 'not-run' : 'not-applicable' } };
  report.engines.push(result);
  let browser;
  try {
    browser = await engines[name].launch({ headless: true });
    result.version = browser.version();
    async function monitoredPage() {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', locale: 'en-US' });
      page.setDefaultTimeout(15_000);
      const socketFrames = observeCatalogSockets(page);
      page.on('pageerror', error => result.errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') result.consoleErrors.push(message.text()); });
      page.on('response', response => { if (response.status() >= 400) result.failedResponses.push({ url: response.url(), status: response.status() }); });
      return { page, socketFrames };
    }
    const original = await monitoredPage();
    const { page } = original;
    if (values.prerender) await prerenderThenAttach(page, name, result);
    else await ready(page);
    result.publicMdTypes = Number(await output(page, 'catalog-type-count').textContent());
    for (const [family, check] of checks) {
      const started = Date.now();
      const isolated = family === 'search-focus-handoff';
      let probe = original;
      try {
        // Keep the existing circuit alive while its final notifications settle.
        // Both contexts are owned by browser and closed by the outer finally.
        if (isolated) probe = await monitoredPage();
        const evidence = await check(probe.page);
        result.checks.push({ family, status: 'passed', durationMs: Date.now() - started, ...(evidence ? { evidence } : {}) });
      } catch (error) {
        const diagnostics = await catalogInteractionDiagnostics(probe.page).catch(error => ({ captureError: String(error) }));
        diagnostics.socketFrames = probe.socketFrames();
        result.checks.push({ family, status: 'failed', error: String(error), durationMs: Date.now() - started, diagnostics });
        // Persist the native/Core/protocol boundary before screenshot or reload can lose it.
        await writeFile(path.join(values.artifacts, `${name}-${family}-failure.json`), JSON.stringify(diagnostics, null, 2) + '\n');
        await writeFile(path.join(values.artifacts, 'catalog-browser-result.json'), JSON.stringify(report, null, 2) + '\n');
        await probe.page.screenshot({ path: path.join(values.artifacts, `${name}-${family}-failure.png`), fullPage: true }).catch(() => {});
        if (!isolated) await ready(page);
      }
      console.log(`${name}/${family}: ${result.checks.at(-1).status}`);
      await writeFile(path.join(values.artifacts, 'catalog-browser-result.json'), JSON.stringify(report, null, 2) + '\n');
    }
    result.status = result.checks.every(check => check.status === 'passed')
      && !result.errors.length && !result.consoleErrors.length && !result.failedResponses.length ? 'passed' : 'failed';
  } catch (error) {
    result.status = 'failed';
    result.errors.push(String(error));
  } finally {
    await browser?.close();
    await writeFile(path.join(values.artifacts, 'catalog-browser-result.json'), JSON.stringify(report, null, 2) + '\n');
  }
  console.log(`${name}: ${result.status}; ${result.checks.filter(check => check.status === 'passed').length}/${checks.length} families`);
}
report.finishedAt = new Date().toISOString();
report.status = report.engines.every(result => result.status === 'passed') ? 'passed' : 'failed';
await writeFile(path.join(values.artifacts, 'catalog-browser-result.json'), JSON.stringify(report, null, 2) + '\n');
if (report.status !== 'passed') process.exitCode = 1;
