import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, expect, firefox, webkit } from '@playwright/test';

const [url, artifacts, mode = 'Server', autoVisit, prerendering = 'on', navigation = 'stock'] = process.argv.slice(2);
assert.ok(['stock', 'persistent-root', 'full-only'].includes(navigation), 'Unknown SSR navigation profile.');
const anchorSelector = '[data-awc-qualification-anchor]';
const expectedRuntime = mode === 'Auto' ? (autoVisit === 'cold' ? 'Server' : 'WebAssembly') : mode;
const pageUrl = new URL(url);
const base = new URL('./', pageUrl);
const field = 'awc-shell > awc-text-field';
const icons = `${field} > [data-awc-slot]`;
const select = 'awc-shell > awc-select';
const selectReadout = `${select} > [data-awc-browser-placeholder="awc-select"]`;
const selectOptions = `${select} > awc-select-option`;
const framework = resource => /\/_framework\/blazor\.web(?:\.[^/.]+)?\.js$/.test(resource.pathname);
const css = ['core/md3/md3', 'awc-fonts', 'core/md3/pre-upgrade', 'awc-blazor'];
const escape = part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const asset = (stem, ext) => new RegExp(`^${escape(stem)}(?:\\.[^/.]+)?\\.${escape(ext)}$`);

function watch(page, requests) {
  page.on('request', request => requests.push({ url: request.url(), request: true }));
  page.on('response', response => requests.push({ url: response.url(), status: response.status() }));
  page.on('websocket', socket => requests.push({ url: socket.url(), websocket: true }));
}

function fetched(requests, pattern) {
  assert.ok(requests.some(entry => pattern.test(new URL(entry.url).pathname) &&
    (entry.websocket || entry.status === 200 || entry.status === 304)), `No successful request matching ${pattern}`);
}

function checkScope(requests) {
  for (const entry of requests) {
    const request = new URL(entry.url);
    // Ignore the template's external links, while requiring any package,
    // runtime, or circuit request to use this app's origin and mount.
    if (!entry.websocket && !/\/(?:_content\/Awc\.Blazor|_framework|_blazor)(?:\/|$)/.test(request.pathname)) continue;
    assert.equal(request.host, base.host, `Unexpected asset host: ${entry.url}`);
    assert.ok(request.pathname.startsWith(base.pathname), `Request escaped path base: ${entry.url}`);
    assert.ok(entry.request || entry.websocket || entry.status < 400, `HTTP ${entry.status}: ${entry.url}`);
  }
}

async function warmAuto(page, evidence) {
  if (mode !== 'Auto' || autoVisit !== 'warm') return;
  assert.equal((await page.goto(url)).status(), 200);
  const resourceCache = await page.waitForFunction(() => Object.keys(localStorage).find(key =>
    key.startsWith('blazor-resource-hash:') && localStorage.getItem(key)), null, { timeout: 120_000 });
  evidence.resourceCacheKey = await resourceCache.jsonValue();
  await resourceCache.dispose();
}

async function checkRuntime(page, evidence) {
  const runtime = page.locator('#packed-runtime');
  await expect(runtime).toHaveAttribute('data-interactive', 'true', { timeout: 30_000 });
  evidence.runtime = await runtime.getAttribute('data-renderer');
  evidence.dotnetMajor = Number(await runtime.getAttribute('data-dotnet-major'));
  assert.equal(evidence.runtime, expectedRuntime);
  assert.ok(evidence.dotnetMajor >= 10);
}

async function exerciseControls(page, initialValue) {
  const updates = page.getByRole('checkbox', { name: 'Send updates' });
  await expect(updates).toHaveAttribute('aria-checked', 'mixed');
  await expect(page.getByRole('checkbox', { name: 'Send reminders' })).toHaveAttribute('aria-checked', 'false');
  await updates.press('Space');
  await expect(page.locator('#bound-updates')).toHaveText('checked | ordinary');
  await updates.press('Space');
  await expect(page.locator('#bound-updates')).toHaveText('unchecked | ordinary');
  await page.getByRole('button', { name: 'Continue order' }).click();
  await expect(page.locator('#continue-count')).toHaveText('1');

  const activeSelect = page.locator('awc-shell[data-awc-ready~="attached"] > awc-select');
  const selectTrigger = activeSelect.locator('awc-text-field[part="field"] input');
  await expect(selectTrigger).toHaveValue('Southern region', { timeout: 20_000 });
  await selectTrigger.press('ArrowDown');
  await activeSelect.locator('awc-menu-item').filter({ hasText: 'Northern region' }).click();
  await expect(page.locator('#bound-region')).toHaveText('north');

  const editor = page.locator('awc-shell[data-awc-ready~="attached"] > awc-text-field input');
  await expect(editor).toHaveValue(initialValue);
  await expect(page.locator('#bound-value')).toHaveText(initialValue);
  await editor.fill('SSR under a path base');
  await editor.press('Tab');
  await expect(page.locator('#bound-value')).toHaveText('SSR under a path base');
  await expect(page.locator('#changed-value')).toHaveText('SSR under a path base');
  await page.getByRole('button', { name: 'Reset from .NET' }).click();
  await expect(editor).toHaveValue('Reset');
}

async function exerciseEnhancedSsr(page, evidence) {
  const formUrl = new URL('packed-form', base).href;
  const anchor = page.locator(anchorSelector);
  if (navigation === 'persistent-root') {
    await expect(anchor).toHaveCount(1);
    await expect(anchor).toHaveAttribute('data-renderer', expectedRuntime);
    await anchor.evaluate(node => { window.awcSsrRendererAnchor = node; });
  } else {
    await expect(anchor).toHaveCount(0);
  }
  const verifyAnchor = async () => {
    if (navigation === 'persistent-root') {
      await expect(anchor).toHaveAttribute('data-renderer', expectedRuntime);
      assert.ok(await anchor.evaluate(node => window.awcSsrRendererAnchor === node), 'The renderer root changed during navigation.');
    }
  };
  await page.evaluate(() => { window.awcSsrEnhancedDocument = true; });
  await page.getByRole('link', { name: 'Open packed form' }).click();
  await expect(page).toHaveURL(formUrl);
  await expect(page.locator('#packed-form-runtime')).toHaveAttribute('data-interactive', 'true', { timeout: 30_000 });
  assert.ok(await page.evaluate(() => window.awcSsrEnhancedDocument === true), 'The form opened in a different document.');
  await expect(page.locator('form awc-shell[data-awc-ready~="attached"]')).toHaveCount(4);
  await verifyAnchor();

  const tags = ['awc-text-field', 'awc-checkbox', 'awc-select', 'awc-button'];
  await page.evaluate(tags => {
    const sample = { active: true, frames: [], incoming: new Map(), stopObserving: undefined };
    window.awcSsrEnhancedFrames = sample;
    const previous = new Set(document.querySelectorAll('form awc-shell > awc-text-field, form awc-shell > awc-checkbox, form awc-shell > awc-select, form awc-shell > awc-button'));
    function remember(shell, host) {
      if (!(shell instanceof Element) || !shell.matches('awc-shell[data-awc-restore]:not([data-awc-attach])') || !host || previous.has(host)) return;
      if (tags.includes(host.localName) && shell.getAttribute('data-awc-kind') === host.localName && !sample.incoming.has(host.localName)) {
        sample.incoming.set(host.localName, host);
      }
    }
    const observer = new MutationObserver(records => {
      if (!document.getElementById('packed-runtime')) return;
      for (const record of records) {
        // Removal records also retain the exact SSR child when the renderer
        // moves it before the observer gets its first turn.
        for (const node of [...record.addedNodes, ...record.removedNodes]) {
          if (node instanceof Element) remember(record.target, node);
        }
      }
      for (const tag of tags) {
        const host = document.querySelector('awc-shell > ' + tag);
        remember(host?.parentElement, host);
      }
    });
    observer.observe(document, { childList: true, subtree: true });
    sample.stopObserving = () => observer.disconnect();
    function frame(time) {
      if (!sample.active) return;
      if (document.getElementById('packed-runtime')) {
        sample.frames.push({ time, controls: tags.map(tag => {
          const host = document.querySelector('awc-shell > ' + tag);
          const rect = host?.getBoundingClientRect();
          const css = host && getComputedStyle(host);
          return {
            tag,
            label: host?.getAttribute('label'),
            shadow: Boolean(host?.shadowRoot),
            inert: Boolean(host?.querySelector(':scope > template[shadowrootmode]')),
            visible: Boolean(rect?.width && rect.height && css?.visibility === 'visible'),
            width: rect?.width, height: rect?.height, display: css?.display, visibility: css?.visibility,
            classes: host?.className, stage: host?.parentElement.getAttribute('data-awc-ready'),
            readout: Boolean(host?.querySelector(':scope > [data-awc-browser-placeholder]')),
          };
        }) });
      }
      if (sample.frames.length < 300) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }, tags);

  await page.getByRole('link', { name: 'Return to packed field' }).click();
  await expect(page).toHaveURL(url);
  const initial = page.locator('#packed-runtime');
  await expect(initial).toHaveAttribute('data-interactive', 'true', { timeout: 30_000 });
  assert.ok(await page.evaluate(() => window.awcSsrEnhancedDocument === true), 'The return opened a different document.');
  await exerciseControls(page, 'Initial');
  await verifyAnchor();
  const { frames, identity } = await page.evaluate(tags => {
    const sample = window.awcSsrEnhancedFrames;
    sample.active = false;
    sample.stopObserving();
    return {
      frames: sample.frames,
      identity: tags.map(tag => {
        const original = sample.incoming.get(tag);
        const current = document.querySelector('awc-shell[data-awc-ready~="attached"] > ' + tag);
        return { tag, captured: Boolean(original), same: Boolean(original && original === current) };
      }),
    };
  }, tags);
  evidence.enhanced = { stayedInDocument: true, runtime: await initial.getAttribute('data-renderer'), frames, identity,
    retainedRendererRoot: navigation === 'persistent-root' };
  assert.ok(identity.every(item => item.captured && item.same), JSON.stringify(identity));
  assert.ok(frames.length, 'The enhanced SSR return produced no measured animation frame.');
  for (const { controls } of frames) {
    assert.ok(controls.every(control => control.shadow && !control.inert && control.visible), JSON.stringify(controls));
  }
}

async function exerciseFullSsr(page, evidence) {
  await expect(page.locator(anchorSelector)).toHaveCount(0);
  evidence.fullNavigation = [];
  for (const [name, destination, runtimeId, count] of [
    ['Open packed form', new URL('packed-form', base).href, '#packed-form-runtime', 4],
    ['Return to packed field', pageUrl.href, '#packed-runtime', 5],
  ]) {
    const link = page.getByRole('link', { name });
    await expect(link).toHaveAttribute('data-enhance-nav', 'false');
    await page.evaluate(() => { window.awcSsrFullNavigationSource = true; });
    let release;
    const start = new Promise(resolve => { release = resolve; });
    await page.route(framework, async route => {
      await start;
      await route.continue();
    }, { times: 1 });
    try {
      await Promise.all([page.waitForURL(destination, { waitUntil: 'commit' }), link.click({ noWaitAfter: true })]);
      assert.ok(await page.evaluate(() => window.awcSsrFullNavigationSource !== true), 'The link stayed in the same document.');
      const sources = page.locator('awc-shell[data-awc-restore]:not([data-awc-attach])');
      await expect(sources).toHaveCount(count);
      const incoming = await sources.evaluateAll(shells => {
        window.awcSsrFullNavigationHosts = shells.map(shell => {
          const tag = shell.getAttribute('data-awc-kind');
          const host = Array.from(shell.children).find(child => child.localName === tag);
          return { id: shell.getAttribute('data-awc-id'), tag, host, shadow: host?.shadowRoot };
        });
        return window.awcSsrFullNavigationHosts.every(({ host }) => Boolean(host));
      });
      assert.ok(incoming, 'Every prerendered shell needs a Core host.');
    } finally {
      release();
    }
    const runtime = page.locator(runtimeId);
    await expect(runtime).toHaveAttribute('data-interactive', 'true', { timeout: 30_000 });
    const actualRuntime = await runtime.getAttribute('data-renderer');
    const available = mode === 'Auto' && autoVisit === 'cold' ? ['Server', 'WebAssembly'] : [expectedRuntime];
    assert.ok(available.includes(actualRuntime), `Unexpected renderer after full navigation: ${actualRuntime}`);
    await expect(page.locator('awc-shell[data-awc-ready~="attached"]')).toHaveCount(count);
    const retained = await page.evaluate(() => window.awcSsrFullNavigationHosts.map(({ id, tag, host, shadow }) => {
      const attached = document.querySelector(`awc-shell[data-awc-id="${id}"][data-awc-ready~="attached"] > ${tag}`);
      return { tag, same: host === attached, shadowRetained: !shadow || shadow === attached?.shadowRoot };
    }));
    assert.ok(retained.every(host => host.same && host.shadowRetained), JSON.stringify(retained));
    evidence.fullNavigation.push({ runtime: actualRuntime, newDocument: true, retained });
  }
  await exerciseControls(page, 'Initial');
}

const result = {};
let failed = false;
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch();
  const evidence = result[name] = { status: 'failed', executedAt: new Date().toISOString(),
    url: pageUrl.href, mode, autoVisit: autoVisit || undefined, prerendering,
    navigationTopology: navigation === 'persistent-root' ? navigation : 'stock', firstPaint: [], interactive: [] };
  try {
    const staticContext = await browser.newContext({ javaScriptEnabled: false });
    const staticPage = await staticContext.newPage();
    watch(staticPage, evidence.firstPaint);
    assert.equal((await staticPage.goto(url)).status(), 200);
    if (prerendering === 'off') {
      await expect(staticPage.locator('awc-shell')).toHaveCount(0);
      await staticContext.close();
      const page = await browser.newPage();
      watch(page, evidence.interactive);
      await warmAuto(page, evidence);
      assert.equal((await page.goto(url)).status(), 200);
      await checkRuntime(page, evidence);
      await exerciseControls(page, 'Initial');
      checkScope([...evidence.firstPaint, ...evidence.interactive]);
      assert.ok(evidence.interactive.every(entry => !/\/api\/awc\/render\b/.test(new URL(entry.url).pathname)));
      evidence.status = 'passed';
      console.log(`PASS ${name}: four controls locally mounted on ${mode}${autoVisit ? ' ' + autoVisit : ''} with prerender off`);
      continue;
    }
    evidence.paint = await staticPage.locator(field).evaluate(host => {
      const shadow = host.shadowRoot;
      const input = shadow?.querySelector('input');
      return {
        base: document.baseURI,
        version: JSON.parse(document.querySelector('meta[name="awc-compat"]').content).library,
        value: input?.value,
        width: input?.getBoundingClientRect().width,
        shadowRules: shadow?.querySelector('style')?.sheet?.cssRules.length,
        primary: getComputedStyle(host).getPropertyValue('--md-sys-color-primary').trim(),
        sheets: [...document.styleSheets].map(sheet => sheet.href).filter(Boolean),
      };
    });
    assert.equal(evidence.paint.base, base.href);
    assert.equal(evidence.paint.value, 'Initial');
    await expect(staticPage.locator(icons)).toHaveText(['search', 'info']);
    assert.ok(evidence.paint.width > 0 && evidence.paint.shadowRules > 0 && evidence.paint.primary);
    const library = `${base.pathname}_content/Awc.Blazor/`;
    const versioned = `${library}v/${evidence.paint.version}/`;
    for (const sheet of css) {
      const pattern = asset(versioned + sheet, 'css');
      assert.ok(evidence.paint.sheets.some(href => pattern.test(new URL(href).pathname)), `Stylesheet did not apply: ${sheet}`);
      fetched(evidence.firstPaint, pattern);
    }
    const pendingGroup = staticPage.getByRole('group', { name: 'Send updates', exact: true });
    await expect(pendingGroup.getByRole('img', { name: 'Mixed' })).toBeVisible();
    await expect(staticPage.getByRole('group', { name: 'Send reminders', exact: true })
      .getByRole('img', { name: 'Unchecked' })).toBeVisible();
    await expect(staticPage.getByRole('checkbox')).toHaveCount(0);
    evidence.checkboxFirstPaint = await pendingGroup.evaluate(readout => {
      const host = readout.closest('awc-checkbox');
      const sibling = host.nextElementSibling;
      return {
        shadow: Boolean(host.shadowRoot),
        pending: host.hasAttribute('data-awc-browser-pending'),
        adjacentLabel: sibling?.matches('label[data-awc-checkbox-label]') &&
          readout.getAttribute('aria-labelledby') === sibling.id && !sibling.hasAttribute('for'),
        submissionValue: host.getAttribute('value'),
      };
    });
    assert.deepEqual(evidence.checkboxFirstPaint, {
      shadow: true, pending: true, adjacentLabel: true, submissionValue: 'opt-in',
    });
    await expect(staticPage.locator(selectReadout)).toContainText('Southern region');
    await expect(staticPage.locator(`${select} awc-text-field[part="field"]`)).toBeHidden();
    assert.deepEqual(await staticPage.locator(selectOptions).evaluateAll(nodes =>
      nodes.map(node => node.getAttribute('data-awc-child-key'))), ['region-north', 'region-south']);
    await expect(staticPage.locator('awc-shell > awc-button > [data-awc-browser-placeholder="awc-button"]'))
      .toHaveText('Continue order');
    await expect(staticPage.getByRole('button', { name: 'Continue order' })).toHaveCount(0);
    await staticContext.close();

    const earlyPage = await browser.newPage();
    evidence.beforeAttach = [];
    watch(earlyPage, evidence.beforeAttach);
    // Let Core upgrade while withholding Blazor's interactive startup.
    await earlyPage.route(framework, route => route.fulfill({ contentType: 'text/javascript', body: '' }));
    assert.equal((await earlyPage.goto(url)).status(), 200);
    await earlyPage.evaluate(async args => {
      // Force the Core-first order without involving the Blazor initializer.
      for (const [tag, url] of args) {
        const module = await import(url);
        if (!customElements.get(tag)) module.defineCustomElement();
      }
    }, ['awc-checkbox', 'awc-select', 'awc-button'].map(tag => [tag,
      new URL(`_content/Awc.Blazor/v/${evidence.paint.version}/core/components/${tag}.js`, base).href]));
    const earlyCheckbox = earlyPage.locator('awc-shell > awc-checkbox').first();
    const earlyReminder = earlyPage.locator('awc-shell > awc-checkbox').nth(1);
    await expect.poll(() => earlyCheckbox.evaluate(host => [host.checked, host.indeterminate, host.value]))
      .toEqual([true, true, 'opt-in']);
    await expect.poll(() => earlyReminder.evaluate(host => [host.checked, host.indeterminate, host.value]))
      .toEqual([false, false, 'remind']);
    await earlyCheckbox.click();
    await earlyPage.locator('label[data-awc-checkbox-label]').first().click();
    await earlyCheckbox.dispatchEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    assert.deepEqual(await earlyCheckbox.evaluate(host => [host.checked, host.indeterminate]), [true, true]);
    await expect(earlyPage.getByRole('checkbox')).toHaveCount(0);
    const earlySelect = earlyPage.locator(select);
    await earlyPage.locator(selectReadout).click();
    await earlySelect.dispatchEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    assert.deepEqual(await earlySelect.evaluate(host => [host.value, host.open]), ['south', false]);
    await expect(earlyPage.locator(`${select} awc-text-field[part="field"]`)).toBeHidden();
    const earlyButton = earlyPage.locator('awc-shell > awc-button');
    await earlyButton.evaluate(host => host.addEventListener('mdClick', () => {
      host.setAttribute('data-probe-unexpected-click', '');
    }));
    await earlyButton.click();
    await earlyButton.dispatchEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    assert.equal(await earlyButton.getAttribute('data-probe-unexpected-click'), null);
    checkScope(evidence.beforeAttach);
    await earlyPage.close();

    const page = await browser.newPage();
    watch(page, evidence.interactive);
    await warmAuto(page, evidence);
    let startBlazor;
    const resume = new Promise(resolve => { startBlazor = resolve; });
    await page.route(framework, async route => {
      await resume;
      await route.continue();
    });
    let originalOptions;
    let originalIcons;
    let originalEditor;
    const earlyDraft = 'Entered in the SSR editor before Core';
    const editor = page.locator(`${field} input`);
    const focusAndSelection = () => editor.evaluate(input => ({
      focused: input.getRootNode().activeElement === input,
      start: input.selectionStart,
      end: input.selectionEnd,
      direction: input.selectionDirection,
    }));
    const selection = { focused: true, start: earlyDraft.length - 1, end: earlyDraft.length, direction: 'backward' };
    try {
      assert.equal((await page.goto(url, { waitUntil: 'commit' })).status(), 200);
      await expect(page.locator(selectOptions)).toHaveCount(2);
      originalOptions = await page.evaluateHandle(selector => Array.from(document.querySelectorAll(selector)), selectOptions);
      await expect(page.locator(icons)).toHaveCount(2);
      originalIcons = await page.evaluateHandle(selector => Array.from(document.querySelectorAll(selector)), icons);
      await expect(editor).toHaveValue('Initial');
      await expect.poll(() => page.evaluate(() => !!window[Symbol.for('awc.blazor.ownership')])).toBe(true);
      assert.deepEqual(await page.evaluate(() =>
        ['awc-text-field', 'awc-checkbox', 'awc-select', 'awc-button'].filter(tag => customElements.get(tag))), []);
      await expect(page.getByRole('checkbox')).toHaveCount(0);
      await expect(page.getByRole('group', { name: 'Send updates', exact: true })
        .getByRole('img', { name: 'Mixed' })).toBeVisible();
      await expect(page.locator(`${select} awc-text-field[part="field"]`)).toBeHidden();
      await expect(page.getByRole('button', { name: 'Continue order' })).toHaveCount(0);
      await page.locator('label[data-awc-checkbox-label]').first().click();
      await page.locator(selectReadout).click();
      await page.locator('awc-shell > awc-button > [data-awc-browser-placeholder="awc-button"]').click();
      await expect(page.locator(selectReadout)).toContainText('Southern region');
      await expect(page.locator('#continue-count')).toHaveText('0');
      await editor.fill(earlyDraft + '!');
      await editor.press('End');
      await editor.press('Backspace');
      await editor.press('Shift+ArrowLeft');
      await expect(editor).toHaveValue(earlyDraft);
      await expect.poll(focusAndSelection).toEqual(selection);
      originalEditor = await editor.elementHandle();
      await expect(page.locator('#edit-count')).toHaveText('0');
    } finally {
      startBlazor();
    }
    await checkRuntime(page, evidence);
    await expect(page.locator('awc-shell[data-awc-kind="awc-select"][data-awc-ready~="attached"]')).toHaveCount(1);
    await expect(page.locator('awc-shell[data-awc-kind="awc-text-field"][data-awc-ready~="attached"]')).toHaveCount(1);
    evidence.selectRetainedOptions = await originalOptions.evaluate(nodes =>
      nodes.map(node => node.getAttribute('data-awc-child-key')));
    assert.deepEqual(evidence.selectRetainedOptions, ['region-north', 'region-south']);
    assert.ok(await page.locator(selectOptions).evaluateAll((nodes, original) =>
      nodes.length === original.length && nodes.every((node, index) => node === original[index]), originalOptions));
    await originalOptions.dispose();
    assert.ok(await page.locator(icons).evaluateAll((nodes, original) =>
      nodes.length === original.length && nodes.every((node, index) => node === original[index]), originalIcons));
    await originalIcons.dispose();
    await expect.poll(focusAndSelection).toEqual(selection);
    assert.ok(await editor.evaluate((input, original) => input === original, originalEditor));
    await originalEditor.dispose();
    await expect(page.locator('#bound-value')).toHaveText(earlyDraft);
    await expect(page.locator('#edit-count')).toHaveText('1');
    evidence.earlyText = { focusAndSelection: await focusAndSelection(), edits: 1 };
    await exerciseControls(page, earlyDraft);
    await expect(page.locator('#edit-count')).toHaveText('2');
    await page.unroute(framework);
    if (navigation === 'full-only') await exerciseFullSsr(page, evidence);
    else await exerciseEnhancedSsr(page, evidence);

    const loaded = await page.evaluate(async () =>
      (await document.fonts.load('24px "Material Symbols Outlined"', 'close')).some(face => face.status === 'loaded'));
    assert.ok(loaded, 'Material Symbols font did not load');
    fetched(evidence.interactive, asset(versioned + 'fonts/material-symbols-outlined', 'woff2'));
    fetched(evidence.interactive, asset(versioned + 'awc-early', 'js'));
    fetched(evidence.interactive, asset(versioned + 'awc-bridge', 'js'));
    fetched(evidence.interactive, asset(versioned + 'core/components/awc-text-field', 'js'));
    fetched(evidence.interactive, asset(versioned + 'core/components/awc-checkbox', 'js'));
    fetched(evidence.interactive, asset(versioned + 'core/components/awc-select', 'js'));
    fetched(evidence.interactive, asset(versioned + 'core/components/awc-button', 'js'));
    fetched(evidence.interactive, asset(library + 'AWCUI.Blazor', 'lib.module.js'));
    fetched(evidence.interactive, asset(base.pathname + '_framework/blazor.web', 'js'));
    if (expectedRuntime === 'Server') {
      fetched(evidence.interactive, new RegExp(`^${escape(base.pathname)}_blazor(?:/|$)`));
    }
    checkScope([...evidence.firstPaint, ...evidence.interactive]);
    evidence.status = 'passed';
    console.log(`PASS ${name}: SSR paint, adopted icons and options, four controls on ${mode}${autoVisit ? ' ' + autoVisit : ''} (${expectedRuntime}) under ${base.pathname}`);
  } catch (error) {
    evidence.error = String(error.stack ?? error);
    console.error(evidence.error);
    failed = true;
  } finally {
    await browser.close();
  }
}
const name = autoVisit ? `ssr-browser-${autoVisit}.json` : 'ssr-browser.json';
await writeFile(join(artifacts, name), JSON.stringify(result, null, 2) + '\n');
if (failed) process.exitCode = 1;
