#!/usr/bin/env node
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const modes = ['Server', 'WebAssembly', 'Auto'];
const shell = 'awc-shell[data-awc-kind="awc-text-field"]';
const field = `${shell} awc-text-field`;
const frameworkScript = /\/_framework\/blazor\.web(?:\.[^/.]+)?\.js$/;
const timeout = 15_000;
const runtimeTimeout = 120_000;
const styles = ['core/md3/md3.css', 'awc-fonts.css', 'core/md3/pre-upgrade.css', 'awc-blazor.css'];

function fingerprintedAsset(prefix, file, extension = file.slice(file.lastIndexOf('.'))) {
  const stem = file.slice(0, -extension.length);
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escape(prefix + stem)}(?:\\.[^/.]+)?${escape(extension)}$`);
}

function observe(page, evidence) {
  let recording = true;
  const acceptedEnhancedRequests = new WeakSet();
  page.on('request', request => {
    if (recording) evidence.network.push({ event: 'request', method: request.method(), url: request.url() });
  });
  page.on('response', response => {
    if (!recording) return;
    const entry = { event: 'response', status: response.status(), url: response.url() };
    if (/\/packed-(?:field|form)$/.test(new URL(entry.url).pathname)) {
      const request = response.request();
      const headers = response.headers();
      if (evidence.csp && headers['content-security-policy']) {
        evidence.csp.responses.push({ url: entry.url, at: new Date().toISOString(),
          policy: headers['content-security-policy'], resourceType: request.resourceType() });
      }
      if (entry.status === 200 && request.resourceType() === 'fetch' && request.method() === 'GET' &&
          request.headers().accept?.includes('blazor-enhanced-nav=on') &&
          headers['blazor-enhanced-nav'] === 'allow') {
        acceptedEnhancedRequests.add(request);
      }
    }
    evidence.network.push(entry);
    if (entry.status >= 400) evidence.errors.push(entry);
  });
  page.on('requestfailed', request => {
    if (!recording) return;
    const entry = { event: 'requestfailed', url: request.url(), message: request.failure()?.errorText };
    if (evidence.csp) entry.at = new Date().toISOString();
    if (acceptedEnhancedRequests.has(request)) entry.acceptedEnhancedResponse = true;
    evidence.network.push(entry);
    evidence.errors.push(entry);
  });
  page.on('console', message => {
    if (!recording) return;
    const entry = { event: 'console', level: message.type(), message: message.text(), location: message.location() };
    if (evidence.csp) entry.at = new Date().toISOString();
    evidence.console.push(entry);
    if (entry.level === 'error') evidence.errors.push(entry);
  });
  page.on('pageerror', error => {
    if (recording) evidence.errors.push({ event: 'pageerror', message: error.stack ?? error.message });
  });
  page.on('websocket', socket => {
    if (recording) evidence.network.push({ event: 'websocket', url: socket.url() });
    socket.on('socketerror', message => {
      if (recording) evidence.errors.push({ event: 'socketerror', url: socket.url(), message });
    });
  });
  return () => { recording = false; };
}

async function documentAssets(page) {
  return page.evaluate(() => ({
    baseURI: document.baseURI,
    version: JSON.parse(document.querySelector('meta[name="awc-compat"]').content).library,
    styles: [...document.querySelectorAll('head link[rel="stylesheet"]')].map(link => link.getAttribute('href')),
    loadedSheets: [...document.styleSheets].map(sheet => sheet.href),
    modules: [...document.querySelectorAll('head script[type="module"][src]')].map(script => script.getAttribute('src')),
    scriptPreloads: [...document.querySelectorAll('head link[rel="modulepreload"], head link[rel="preload"][as="script"]')]
      .map(link => link.href),
  }));
}

function requireResponse(evidence, pattern, baseURI) {
  const response = evidence.network.find(entry => {
    const url = new URL(entry.url);
    return entry.event === 'response' && url.origin === new URL(baseURI).origin &&
      pattern.test(url.pathname) && (entry.status === 200 || entry.status === 304);
  });
  assert.ok(response, `No successful browser response matching ${pattern}`);
}

async function visit(page, url, waitUntil = 'load') {
  const response = await page.goto(url, { waitUntil, timeout });
  assert.equal(response?.status(), 200, `Could not open the published sample at ${url}`);
  return response;
}

async function checkHead(page, url, evidence, expect) {
  await visit(page, url);
  const head = evidence.head = await documentAssets(page);
  const prefix = `_content/Awc.Blazor/v/${head.version}/`;
  const headStyles = head.styles.filter(href => href.includes('_content/Awc.Blazor/'));
  assert.equal(headStyles.length, styles.length);
  for (const [index, file] of styles.entries()) {
    const href = headStyles[index];
    assert.match(href, fingerprintedAsset(prefix, file));
    const resolved = new URL(href, head.baseURI);
    assert.ok(head.loadedSheets.includes(resolved.href), `Stylesheet did not apply: ${resolved.href}`);
    requireResponse(evidence, fingerprintedAsset(new URL(prefix, head.baseURI).pathname, file), head.baseURI);
  }
  assert.equal(head.modules.filter(src => fingerprintedAsset(prefix, 'awc-early.js').test(src)).length, 1);
  evidence.primaryColor = await page.locator(field).evaluate(element =>
    getComputedStyle(element).getPropertyValue('--md-sys-color-primary').trim());
  assert.ok(evidence.primaryColor, 'Core primary color token is missing on the prerendered field');
  await expect(page.locator('#bound-value')).toHaveText('Initial');
  // The sample may contain no icon. Ask the browser to load the face declared by MdHead.
  const font = '24px "Material Symbols Outlined"';
  await page.evaluate(font => { void document.fonts.load(font, 'close').catch(() => {}); }, font);
  await expect.poll(() => page.evaluate(() => [...document.fonts].some(face =>
    face.family.replace(/^['"]|['"]$/g, '') === 'Material Symbols Outlined' && face.status === 'loaded')),
  { message: 'Material Symbols face did not load' }).toBe(true);
  requireResponse(evidence, fingerprintedAsset(new URL(prefix, head.baseURI).pathname,
    'fonts/material-symbols-outlined.woff2'), head.baseURI);
}

async function checkFirstPaint(page, url, evidence) {
  await visit(page, url);
  evidence.head = await documentAssets(page);
  const host = page.locator(field);
  const label = host.getByText('Name', { exact: true });
  const value = host.getByText('Initial', { exact: true });
  evidence.labelVisible = await label.count() === 1 && await label.isVisible();
  evidence.valueVisible = await value.count() === 1 && await value.isVisible();
  evidence.editable = await host.locator('input:enabled, textarea:enabled, [contenteditable="true"]').count();
  assert.ok(evidence.labelVisible && evidence.valueVisible && evidence.editable === 0,
    'First paint requires the visible label and value inside the field, with no editable control while JavaScript is disabled.');
}

async function checkEarlyModule(page, url, evidence, expect) {
  // The template's classic script blocks parsing. An empty response lets the parser
  // finish so the deferred early module can execute with Blazor startup withheld.
  await page.route(asset => frameworkScript.test(asset.pathname), async route => {
    evidence.withheldStartupUrl = route.request().url();
    await route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
  });
  await visit(page, url);
  assert.ok(evidence.withheldStartupUrl, 'Blazor startup script was not intercepted');
  await expect.poll(() => page.evaluate(() => window[Symbol.for('awc.blazor.ownership')]?.installedBy),
    { message: 'MdHead early module did not install ownership before Blazor startup' }).toBe('early');
  evidence.installedBy = 'early';
  await expect(page.locator('#packed-runtime')).toHaveAttribute('data-interactive', 'false');
  assert.equal(await page.locator(`${shell}[data-awc-ready~="attached"]`).count(), 0);
  const { baseURI, version } = evidence.head = await documentAssets(page);
  const prefix = new URL(`_content/Awc.Blazor/v/${version}/`, baseURI).pathname;
  requireResponse(evidence, fingerprintedAsset(prefix, 'awc-early.js'), baseURI);
}

async function checkBinding(page, url, evidence, expect, expectedRuntime) {
  evidence.expectedRuntime = expectedRuntime;
  await visit(page, url, 'domcontentloaded');
  const runtime = page.locator('#packed-runtime');
  await expect(runtime).toHaveAttribute('data-interactive', 'true', { timeout: runtimeTimeout });
  evidence.runtime = await runtime.getAttribute('data-renderer');
  assert.equal(evidence.runtime, expectedRuntime);

  const attached = page.locator(`${shell}[data-awc-ready~="attached"] awc-text-field`);
  await attached.waitFor({ state: 'attached', timeout: runtimeTimeout });
  const input = attached.locator('input');
  await expect(input).toBeVisible();
  await expect(input).toHaveValue('Initial');
  evidence.initial = await input.inputValue();

  const entered = `Packed consumer ${evidence.name}`;
  await input.fill(entered);
  await input.press('Tab');
  await expect(page.locator('#bound-value')).toHaveText(entered);
  await expect(page.locator('#changed-value')).toHaveText(entered);
  evidence.edit = entered;
  await page.getByRole('button', { name: 'Reset from .NET', exact: true }).click();
  await expect(page.locator('#bound-value')).toHaveText('Reset');
  await expect(input).toHaveValue('Reset');
  await expect.poll(() => attached.evaluate(element => element.value)).toBe('Reset');
  evidence.reset = await input.inputValue();

  const { baseURI, version } = evidence.head = await documentAssets(page);
  const packageBase = new URL('_content/Awc.Blazor/', baseURI).pathname;
  const prefix = `${packageBase}v/${version}/`;
  requireResponse(evidence, fingerprintedAsset(prefix, 'awc-early.js'), baseURI);
  requireResponse(evidence, frameworkScript, baseURI);
  requireResponse(evidence, fingerprintedAsset(packageBase, 'AWCUI.Blazor.lib.module.js', '.lib.module.js'), baseURI);
  requireResponse(evidence, fingerprintedAsset(prefix, 'awc-bridge.js'), baseURI);
  requireResponse(evidence, fingerprintedAsset(prefix, 'core/components/awc-text-field.js'), baseURI);
}

async function readTheme(page) {
  return page.locator('#packed-theme').evaluate(scope => {
    const components = [...scope.querySelectorAll('awc-shell')].map(shell => shell.firstElementChild);
    const [text, checkbox, select, button] = components;
    const color = (element, property) => getComputedStyle(element)[property];
    const field = select.shadowRoot.querySelector('awc-text-field[part="field"]');
    return {
      colors: [
        color(text.shadowRoot.querySelector('[part="label"]'), 'color'),
        color(checkbox.shadowRoot.querySelector('[part="container"]'), 'backgroundColor'),
        color(field.shadowRoot.querySelector('[part="label"]'), 'color'),
        color(button, 'backgroundColor'),
      ],
      primaries: components.map(element => getComputedStyle(element).getPropertyValue('--md-sys-color-primary').trim()),
      heights: components.map(element => element.getBoundingClientRect().height),
    };
  });
}

async function checkMutableForm(page, evidence, expect) {
  const form = page.locator('form');
  await page.getByRole('button', { name: 'Rename form controls' }).click();
  const input = form.getByRole('textbox', { name: 'Profile name', exact: true });
  const checkbox = form.getByRole('checkbox', { name: 'Confirm profile terms', exact: true });
  await expect(input).toHaveValue('Packed profile');
  await expect(checkbox).toBeChecked();
  const select = form.locator('awc-select');
  await expect(select).toHaveJSProperty('label', 'Shipping region');
  const selectTrigger = select.locator('awc-text-field[part="field"] input');
  await expect(selectTrigger).toHaveAccessibleName('Shipping region');
  await expect(selectTrigger).toHaveValue('Eastern region');

  const toggleFields = page.getByRole('button', { name: 'Toggle field availability' });
  await toggleFields.click();
  await expect(input).toBeDisabled();
  await expect(checkbox).toBeDisabled();
  await expect(selectTrigger).toBeDisabled();
  const checkboxLabel = await form.locator('label[data-awc-checkbox-label]').boundingBox();
  assert.ok(checkboxLabel, 'The disabled Checkbox label must remain visible.');
  await page.mouse.click(checkboxLabel.x + checkboxLabel.width / 2, checkboxLabel.y + checkboxLabel.height / 2);
  await expect(checkbox).toBeChecked();
  await expect(page.locator('#profile-draft')).toHaveText('Packed profile | True | East');
  await toggleFields.click();
  await expect(input).toBeEnabled();
  await expect(checkbox).toBeEnabled();
  await expect(selectTrigger).toBeEnabled();
  await expect(input).toHaveValue('Packed profile');
  await expect(checkbox).toBeChecked();
  await expect(selectTrigger).toHaveValue('Eastern region');

  const save = form.getByRole('button', { name: 'Save updated profile', exact: true });
  await expect(save).toBeEnabled();

  const toggleSave = page.getByRole('button', { name: 'Toggle save availability' });
  const clicks = page.locator('#profile-button-event-count');
  const submits = page.locator('#profile-save-count');
  await toggleSave.click();
  await expect(save).toBeDisabled();
  const bounds = await save.boundingBox();
  assert.ok(bounds, 'The disabled Button must remain visible and have a pointer hit target.');
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await toggleSave.click();
  await expect(save).toBeEnabled();
  await expect(clicks).toHaveText('1');
  await expect(submits).toHaveText('1');
  await save.click();
  await expect(clicks).toHaveText('2');
  await expect(submits).toHaveText('2');

  await page.getByRole('button', { name: 'Use empty profile' }).click();
  await expect(page.locator('#profile-draft')).toHaveText('| False |');
  await expect(input).toHaveValue('');
  await expect(checkbox).not.toBeChecked();
  await expect(selectTrigger).toHaveValue('');

  const controls = form.locator('awc-shell > :is(awc-text-field, awc-checkbox, awc-select)');
  const validity = () => controls.evaluateAll(hosts => Promise.all(hosts.map(async host => {
    const { valid, flags } = await host.getValidity();
    return { kind: host.localName, required: host.required, valid, valueMissing: Boolean(flags.valueMissing) };
  })));
  const expected = required => ['awc-text-field', 'awc-checkbox', 'awc-select'].map(kind => ({
    kind, required, valid: !required, valueMissing: required,
  }));
  await expect.poll(validity).toEqual(expected(false));
  const toggleRequired = page.getByRole('button', { name: 'Toggle required fields' });
  await toggleRequired.click();
  await expect.poll(validity).toEqual(expected(true));
  const required = await validity();
  await toggleRequired.click();
  await expect.poll(validity).toEqual(expected(false));
  evidence.mutableForm = { required, optional: await validity(), buttonClicks: 2, submissions: 2 };
}

async function checkPackedForm(page, url, evidence, expect, expectedRuntime, enhanced = false) {
  const formUrl = new URL('packed-form', url);
  if (enhanced) {
    const response = await visit(page, url, 'domcontentloaded');
    if (evidence.csp) await checkCspDocument(page, response, evidence);
    await expect(page.locator('#packed-runtime')).toHaveAttribute('data-interactive', 'true', { timeout: runtimeTimeout });
    await page.evaluate(() => { window.awcPackedNavigationDocument = true; });
    if (evidence.csp) evidence.csp.enhancedNavigationAt = new Date().toISOString();
    await page.getByRole('link', { name: 'Open packed form' }).click();
    await expect(page).toHaveURL(formUrl.href);
    if (evidence.csp) evidence.csp.enhancedNavigationCompletedAt = new Date().toISOString();
    evidence.stayedInDocument = await page.evaluate(() => window.awcPackedNavigationDocument === true);
    assert.ok(evidence.stayedInDocument, 'The form opened in a different document.');
  } else {
    const response = await visit(page, formUrl.href, 'domcontentloaded');
    if (evidence.csp) await checkCspDocument(page, response, evidence);
  }
  const runtime = page.locator('#packed-form-runtime');
  await expect(runtime).toHaveAttribute('data-interactive', 'true', {
    timeout: enhanced && evidence.csp ? timeout : runtimeTimeout,
  });
  evidence.runtime = await runtime.getAttribute('data-renderer');
  assert.equal(evidence.runtime, expectedRuntime);
  evidence.dotnetMajor = Number(await runtime.getAttribute('data-dotnet-major'));
  assert.ok(evidence.dotnetMajor >= 10, 'The packed form did not report its interactive .NET version.');
  const attached = page.locator('form awc-shell[data-awc-ready~="attached"]');
  await expect(attached).toHaveCount(4);
  if (evidence.csp) {
    evidence.csp.controlStyles = await attached.evaluateAll(shells => Object.fromEntries(shells.map(shell => {
      const host = shell.firstElementChild;
      const shadow = host.shadowRoot;
      return [host.localName, {
        constructable: shadow.adoptedStyleSheets.filter(sheet => sheet.cssRules.length > 0).length,
        inline: shadow.querySelectorAll('style').length,
      }];
    })));
    assert.deepEqual(Object.keys(evidence.csp.controlStyles).sort(), ['awc-button', 'awc-checkbox', 'awc-select', 'awc-text-field']);
    for (const [tag, style] of Object.entries(evidence.csp.controlStyles)) {
      assert.ok(style.constructable > 0 && style.inline === 0, `${tag} did not apply its constructable stylesheet`);
    }
  }

  const descriptions = () => page.locator('form awc-shell').evaluateAll(shells => shells.map(shell => {
    const host = shell.firstElementChild;
    const editor = field => field.shadowRoot.querySelector('[part~="input"]');
    const target = host.localName === 'awc-text-field' ? editor(host)
      : host.localName === 'awc-select' ? editor(host.shadowRoot.querySelector('[part~="field"]'))
      : host;
    return Array.from(target.ariaDescribedByElements ?? [], node => node.id).filter(id => id.startsWith('profile-help'));
  }));
  await expect.poll(descriptions).toEqual(Array.from({ length: 4 }, () => ['profile-help']));
  await page.getByRole('button', { name: 'Change description' }).click();
  await expect.poll(descriptions).toEqual(Array.from({ length: 4 }, () => ['profile-help-replacement']));
  await page.getByRole('button', { name: 'Change description' }).click();
  await expect.poll(descriptions).toEqual([[], [], [], []]);

  const input = page.getByRole('textbox', { name: 'Name', exact: true });
  await input.fill('Packed profile');
  await input.press('Tab');
  await page.locator('form label[data-awc-checkbox-label]').click();
  const select = page.locator('form awc-select');
  await select.locator('awc-text-field[part="field"] input').press('ArrowDown');
  await select.locator('awc-menu-item').filter({ hasText: 'Eastern region' }).click();
  const expected = 'Packed profile | True | East';
  await expect(page.locator('#profile-draft')).toHaveText(expected);
  await page.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(page.locator('#profile-saved')).toHaveText(expected);
  evidence.submitted = await page.locator('#profile-saved').textContent();

  const handlers = {
    text: 'Packed profile', checkbox: 'True | False', select: 'East', button: 'save-profile',
  };
  for (const [handler, value] of Object.entries(handlers)) {
    await expect(page.locator('#profile-' + handler + '-event')).toHaveText(value);
  }
  evidence.typedHandlers = handlers;

  const initial = await readTheme(page);
  await page.getByRole('button', { name: 'Toggle theme' }).click();
  await expect(page.locator('#packed-theme')).toHaveAttribute('data-theme', 'dark');
  await expect.poll(async () => (await readTheme(page)).colors.every((color, index) => color !== initial.colors[index]))
    .toBe(true);
  const dark = await readTheme(page);
  await page.getByRole('button', { name: 'Toggle primary token' }).click();
  await expect.poll(async () => (await readTheme(page)).primaries).toEqual(new Array(4).fill('#00506e'));
  const custom = await readTheme(page);
  await page.getByRole('button', { name: 'Toggle density' }).click();
  await expect.poll(async () => (await readTheme(page)).heights.every((height, index) => height < dark.heights[index]))
    .toBe(true);
  await expect(page.locator('#profile-draft')).toHaveText(expected);
  evidence.theme = { initial, dark, custom, dense: await readTheme(page) };
  await checkMutableForm(page, evidence, expect);
  if (enhanced) {
    await page.getByRole('link', { name: 'Return to packed field' }).click();
    await expect(page).toHaveURL(url);
    assert.ok(await page.evaluate(() => window.awcPackedNavigationDocument === true), 'The return opened a different document.');
    await expect(page.locator('#packed-runtime')).toHaveAttribute('data-interactive', 'true', { timeout: runtimeTimeout });
    await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Initial');
    evidence.returnedInDocument = true;
  }
}

async function checkCulture(page, url, evidence, expect, expectedRuntime, culture) {
  await visit(page, new URL('packed-culture', url).href, 'domcontentloaded');
  const runtime = page.locator('#packed-culture-runtime');
  await expect(runtime).toHaveAttribute('data-interactive', 'true', { timeout: runtimeTimeout });
  evidence.runtime = await runtime.getAttribute('data-renderer');
  assert.equal(evidence.runtime, expectedRuntime);
  evidence.dotnetMajor = Number(await runtime.getAttribute('data-dotnet-major'));
  assert.ok(evidence.dotnetMajor >= 10, 'The culture sample did not report its interactive .NET version.');
  await expect(page.locator('#current-culture')).toHaveText(culture);
  await expect(page.locator('#packed-culture')).toHaveAttribute('dir', culture === 'ar-SA' ? 'rtl' : 'ltr');
  await expect(page.locator('#packed-culture awc-shell[data-awc-ready~="attached"]')).toHaveCount(2);

  const title = 'Příliš žluťoučký — اللغة العربية';
  const input = page.getByRole('textbox', { name: 'Title', exact: true });
  await input.fill(title);
  await input.press('Tab');
  await expect(page.locator('#current-title')).toHaveText(title);
  const select = page.locator('#packed-culture awc-select');
  const trigger = select.locator('awc-text-field[part="field"] input');
  await expect(trigger).toHaveValue('Initial amount');
  await trigger.press('ArrowDown');
  await select.locator('awc-menu-item').filter({ hasText: 'Updated amount' }).click();
  await expect(trigger).toHaveValue('Updated amount');
  await expect(page.locator('#current-amount')).toHaveText('2.75');
  const separator = culture === 'ar-SA' ? '٫' : ',';
  const localizedAmount = page.locator('#localized-amount');
  await expect(localizedAmount).toHaveText(`2${separator}75`);
  evidence.amount = await page.locator('#current-amount').textContent();
  evidence.localizedAmount = await localizedAmount.textContent();

  await page.getByRole('button', { name: 'Reset localized fields' }).click();
  await expect(input).toHaveValue('Initial');
  await expect(page.locator('#current-title')).toHaveText('Initial');
  await expect(trigger).toHaveValue('Initial amount');
  await expect(page.locator('#current-amount')).toHaveText('1.5');
  await expect(localizedAmount).toHaveText(`1${separator}5`);
  evidence.localizedReset = await localizedAmount.textContent();
}

async function recordAutoCache(page, evidence) {
  // .NET 10 writes this marker after loading the WASM platform. This fresh context
  // only visits the published app, so the marker has to come from the cold visit.
  try {
    const marker = await page.waitForFunction(() =>
      Object.keys(localStorage).find(key => key.startsWith('blazor-resource-hash:') && localStorage.getItem(key)),
    null, { timeout: runtimeTimeout });
    evidence.resourceCacheKey = await marker.jsonValue();
  } catch (error) {
    evidence.resourceCacheFailure = error.message;
  }
}

async function runPhase(result, name, context, check, { scriptsDisabled = false, negative = false } = {}) {
  const evidence = { name, status: 'failed', executedAt: new Date().toISOString(), network: [], console: [], errors: [] };
  if (result.csp) evidence.csp = { mode: result.mode, engine: result.engine, responses: [], violations: [] };
  result.phases.push(evidence);
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(timeout);
    const stop = observe(page, evidence);
    try {
      if (result.csp && !scriptsDisabled) {
        await page.exposeFunction('awcRecordPackedCspViolation', event => { evidence.csp.violations.push(event); });
        await page.addInitScript(() => {
          document.addEventListener('securitypolicyviolation', event => {
            void window.awcRecordPackedCspViolation({
              at: new Date().toISOString(),
              timeStamp: event.timeStamp,
              documentURI: event.documentURI,
              blockedURI: event.blockedURI,
              directive: event.effectiveDirective,
              violatedDirective: event.violatedDirective,
              disposition: event.disposition,
              originalPolicy: event.originalPolicy,
              sourceFile: event.sourceFile,
              lineNumber: event.lineNumber,
              columnNumber: event.columnNumber,
              sample: event.sample,
              statusCode: event.statusCode,
            });
          });
        });
      }
      await check(page, evidence);
      if (result.csp && !negative) {
        assert.deepEqual(evidence.csp.violations, [], 'Browser enforced an unexpected CSP violation');
      }
      // Chromium can report a CSP cancellation for the template's runtime
      // script preload when this particular context intentionally disables JS.
      const blockedByHarness = entry => scriptsDisabled && entry.event === 'requestfailed' && entry.message === 'csp' &&
        evidence.head?.scriptPreloads.includes(entry.url) &&
        new URL(entry.url).origin === new URL(result.url).origin &&
        /\/_framework\/dotnet(?:\.[^/.]+)?\.js$/.test(new URL(entry.url).pathname);
      if (!negative) {
        // Blazor can cancel an enhanced response body. Count the phase only
        // after both in-document navigations and the form submission succeed.
        const cancelledEnhancedFetch = entry => (name === 'enhanced-form' || name === 'csp-enhanced-form') &&
          evidence.stayedInDocument && evidence.returnedInDocument && evidence.submitted &&
          entry.event === 'requestfailed' && entry.message === 'net::ERR_ABORTED' &&
          entry.acceptedEnhancedResponse && new URL(entry.url).origin === new URL(result.url).origin;
        assert.deepEqual(evidence.errors.filter(entry => !blockedByHarness(entry) && !cancelledEnhancedFetch(entry)), [],
          'Browser reported errors during the check');
      }
      evidence.status = 'passed';
    } finally {
      stop();
      await page.close();
    }
  } catch (error) {
    evidence.status = 'failed';
    evidence.failure = error.stack ?? String(error);
    console.error(`${result.mode} ${name}: ${error.message}`);
  }
  return evidence;
}

async function checkCspDocument(page, response, evidence, control) {
  const headers = (await response.headersArray())
    .filter(header => header.name.toLowerCase() === 'content-security-policy')
    .map(header => header.value);
  const policy = headers.find(value => value.startsWith("default-src 'none'"));
  assert.ok(policy, 'The host did not enforce the strict CSP response header');
  const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
  assert.ok(nonce && Buffer.from(nonce, 'base64').length === 24, 'Missing per-response cryptographic nonce');
  const wasm = evidence.csp.mode !== 'Server' && control !== 'no-wasm-eval' ? " 'wasm-unsafe-eval'" : '';
  assert.equal(policy, "default-src 'none'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; "
    + `script-src 'self' 'nonce-${nonce}'${wasm}; script-src-attr 'none'; `
    + "style-src 'self'; style-src-attr 'none'; connect-src 'self'; font-src 'self'; "
    + "img-src 'self' data:; worker-src 'self'; manifest-src 'self'; form-action 'self'");
  const head = await page.locator('head').evaluate(head => ({
    inline: Array.from(head.querySelectorAll('script:not([src])'), script => ({
      type: script.type, nonce: script.nonce,
    })),
    packageAssets: Array.from(head.querySelectorAll('link[href], script[src]'))
      .filter(node => (node.getAttribute('href') || node.getAttribute('src')).includes('_content/Awc.Blazor/'))
      .map(node => node.nonce),
  }));
  evidence.csp.document = { headers, nonce, head };
  assert.deepEqual(head.inline, [{ type: 'importmap', nonce: control === 'no-importmap-nonce' ? '' : nonce }]);
  assert.deepEqual(head.packageAssets, new Array(6).fill(nonce));
}

async function checkCspFirstPaint(page, url, evidence, expect) {
  const response = await visit(page, new URL('packed-form', url).href, 'domcontentloaded');
  await checkCspDocument(page, response, evidence);
  evidence.head = await documentAssets(page);
  const expected = {
    'awc-text-field': 'Initial profile',
    'awc-checkbox': 'Accept terms',
    'awc-select': 'Western region',
    'awc-button': 'Save profile',
  };
  for (const [tag, text] of Object.entries(expected)) {
    const host = page.locator(`form awc-shell > ${tag}`);
    const placeholder = host.locator(`[data-awc-browser-placeholder="${tag}"]`);
    if (tag === 'awc-checkbox') {
      await expect(host.locator('..').getByText(text, { exact: true })).toBeVisible();
      await expect(placeholder.getByRole('img', { name: 'Unchecked' })).toBeVisible();
    } else {
      await expect(placeholder.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(host.locator('input:enabled, button:enabled, textarea:enabled, [contenteditable="true"]')).toHaveCount(0);
  }
  await expect(page.locator('form awc-shell[style], form awc-shell :is([style], style, script:not([src]))')).toHaveCount(0);
  evidence.visibleReadouts = Object.keys(expected);
}

async function checkCspNegative(page, url, evidence, expect, control) {
  const target = new URL(url);
  target.searchParams.set('csp-control', control);
  const response = await visit(page, target.href, 'domcontentloaded');
  await checkCspDocument(page, response, evidence, control);
  const blocked = control === 'no-importmap-nonce' ? 'inline' : 'wasm-eval';
  const violation = () => evidence.csp.violations.find(event =>
    event.disposition === 'enforce' && /^script-src(?:-elem)?$/.test(event.directive) &&
    (event.blockedURI === blocked || blocked === 'wasm-eval' && event.blockedURI === 'eval'));
  // WebKit reports this compilation denial in the runtime diagnostic without a DOM violation event.
  const webkitDiagnostic = () => control === 'no-wasm-eval' && evidence.csp.engine === 'webkit' &&
    evidence.console.find(entry => entry.level === 'error' &&
      entry.message.includes('CompileError: Refused to create a WebAssembly object') &&
      entry.message.includes("'wasm-unsafe-eval' is not an allowed source of script") &&
      entry.message.includes('Content Security Policy directive: "script-src '));
  await expect.poll(() => Boolean(violation() || webkitDiagnostic()),
    { message: `CSP did not enforce the ${control} negative control` }).toBe(true);
  const event = violation();
  evidence.csp.enforcement = event ? { event } : { diagnostic: webkitDiagnostic() };
  if (control === 'no-wasm-eval') {
    await expect(page.locator('#packed-runtime')).toHaveAttribute('data-interactive', 'false');
    await expect(page.locator(`${shell}[data-awc-ready~="attached"]`)).toHaveCount(0);
  }
}

async function runCspBrowser(browser, result, expect) {
  const { mode, url } = result;
  const noScript = await browser.newContext({ javaScriptEnabled: false });
  try {
    await runPhase(result, 'csp-first-paint', noScript, (page, evidence) =>
      checkCspFirstPaint(page, url, evidence, expect), { scriptsDisabled: true });
  } finally {
    await noScript.close();
  }

  const context = await browser.newContext();
  try {
    const cold = await runPhase(result, 'csp-cold-form', context, async (page, evidence) => {
      await checkPackedForm(page, url, evidence, expect, mode === 'Auto' ? 'Server' : mode);
      if (mode === 'Auto') await recordAutoCache(page, evidence);
    });
    const warmRuntime = mode === 'Auto' ? 'WebAssembly' : mode;
    if (mode === 'Auto' && !cold.resourceCacheKey) {
      result.phases.push({ name: 'csp-warm-form', status: 'blocked', expectedRuntime: warmRuntime,
        failure: 'The cold form did not establish the WebAssembly resource-cache marker.' });
    } else {
      const warm = await runPhase(result, 'csp-warm-form', context, (page, evidence) =>
        checkPackedForm(page, url, evidence, expect, warmRuntime));
      if (cold.csp?.document?.nonce && warm.csp?.document?.nonce === cold.csp.document.nonce) {
        warm.status = 'failed';
        warm.failure = 'Cold and warm documents reused the CSP nonce.';
      }
      if (result.interactivity === 'per-page' && !result.culture) {
        await runPhase(result, 'csp-enhanced-form', context, (page, evidence) =>
          checkPackedForm(page, url, evidence, expect, warmRuntime, true));
      }
    }
  } finally {
    await context.close();
  }

  for (const control of ['no-importmap-nonce', ...(mode === 'WebAssembly' ? ['no-wasm-eval'] : [])]) {
    const negative = await browser.newContext();
    try {
      await runPhase(result, `csp-${control}`, negative,
        (page, evidence) => checkCspNegative(page, url, evidence, expect, control), { negative: true });
    } finally {
      await negative.close();
    }
  }
}

async function runBrowser(browser, result, expect) {
  const { mode, url } = result;
  const noScript = await browser.newContext({ javaScriptEnabled: false });
  try {
    await runPhase(result, 'head-without-scripts', noScript, (page, evidence) => checkHead(page, url, evidence, expect), { scriptsDisabled: true });
    await runPhase(result, 'first-paint', noScript, (page, evidence) => checkFirstPaint(page, url, evidence), { scriptsDisabled: true });
  } finally {
    await noScript.close();
  }

  const early = await browser.newContext();
  try {
    await runPhase(result, 'preboot-early-module', early,
      (page, evidence) => checkEarlyModule(page, url, evidence, expect));
  } finally {
    await early.close();
  }

  if (mode === 'Auto' && result.interactivity === 'per-page' && !result.culture) {
    const coldForm = await browser.newContext();
    try {
      await runPhase(result, 'packed-form-cold', coldForm, async (page, evidence) => {
        await checkPackedForm(page, url, evidence, expect, 'Server');
        evidence.autoVisit = 'cold';
      });
    } finally {
      await coldForm.close();
    }
  }

  const context = await browser.newContext();
  try {
    const coldRuntime = mode === 'Auto' ? 'Server' : mode;
    const warmRuntime = mode === 'Auto' ? 'WebAssembly' : mode;
    const cold = await runPhase(result, 'cold', context, async (page, evidence) => {
      try {
        await checkBinding(page, url, evidence, expect, coldRuntime);
      } finally {
        if (mode === 'Auto' && evidence.runtime) await recordAutoCache(page, evidence);
      }
    });
    if (mode === 'Auto' && !cold.resourceCacheKey) {
      result.phases.push({ name: 'warm', status: 'blocked', expectedRuntime: warmRuntime,
        failure: 'The cold visit did not establish the WebAssembly resource-cache marker.' });
    } else {
      await runPhase(result, 'warm', context, (page, evidence) =>
        checkBinding(page, url, evidence, expect, warmRuntime));
      await runPhase(result, 'packed-form', context, (page, evidence) =>
        checkPackedForm(page, url, evidence, expect, warmRuntime));
      if (result.interactivity === 'per-page' && !result.culture) {
        await runPhase(result, 'enhanced-form', context, async (page, evidence) => {
          await checkPackedForm(page, url, evidence, expect, warmRuntime, true);
          if (mode === 'Auto') evidence.autoVisit = 'warm';
        });
      }
      if (result.culture) {
        await runPhase(result, 'culture', context, (page, evidence) =>
          checkCulture(page, url, evidence, expect, warmRuntime, result.culture));
      }
    }
  } finally {
    await context.close();
  }
}

const { values } = parseArgs({ options: {
  mode: { type: 'string' },
  url: { type: 'string' },
  artifacts: { type: 'string' },
  engine: { type: 'string', default: 'chromium' },
  'interactivity-scope': { type: 'string', default: 'per-page' },
  culture: { type: 'string' },
  csp: { type: 'boolean' },
  help: { type: 'boolean' },
} });
if (values.help) {
  console.log('browser-hook.mjs --mode <Server|WebAssembly|Auto> --url <published page URL> --artifacts <directory> [--engine chromium|firefox|webkit] [--csp]');
} else {
  assert.ok(modes.includes(values.mode), 'Expected --mode Server, WebAssembly, or Auto');
  assert.ok(values.url && values.artifacts, 'Expected --url and --artifacts');
  const url = new URL(values.url);
  assert.ok(['http:', 'https:'].includes(url.protocol), 'Expected an HTTP(S) page URL');

  assert.ok(['chromium', 'firefox', 'webkit'].includes(values.engine), 'Expected --engine chromium, firefox, or webkit');
  const interactivity = values['interactivity-scope'];
  assert.ok(['per-page', 'global'].includes(interactivity), 'Expected --interactivity-scope per-page or global');
  const result = { mode: values.mode, engine: values.engine, interactivity, culture: values.culture, url: url.href, status: 'failed', phases: [] };
  if (values.csp) result.csp = true;
  const output = join(values.artifacts, values.csp ? 'browser-csp-result.json' : 'browser-result.json');
  try {
    const playwright = await import('@playwright/test');
    const browser = await playwright[values.engine].launch();
    try {
      const qualify = values.csp ? runCspBrowser : runBrowser;
      await qualify(browser, result, playwright.expect.configure({ timeout }));
    } finally {
      await browser.close();
    }
    if (result.phases.length > 0 && result.phases.every(phase => phase.status === 'passed')) result.status = 'passed';
  } catch (error) {
    result.failure = error.stack ?? String(error);
    console.error(error.message);
  } finally {
    await writeFile(output, `${JSON.stringify(result, null, 2)}\n`);
    console.log(`${result.mode} browser qualification ${result.status}. Evidence: ${output}`);
    if (result.status !== 'passed') process.exitCode = 1;
  }
}
