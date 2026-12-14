import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expectedPackageVersion } from './expected-package-version.mjs';
import { scenario } from './scenario.mjs';
const engines = ['chromium', 'firefox', 'webkit'];
const registry = JSON.parse(readFileSync(new URL('../../diagnostics.json', import.meta.url), 'utf8')).diagnostics;
const diagnostic = name => registry.find(entry => entry.name === name).id;
const bridgePattern = /\/v\/[^/]+\/awc-bridge(?:\.[^/]+)?\.js$/;
const frameworkPattern = /\/_framework\/blazor\.web(?:\.[^/.]+)?\.js$/;
const initializerPattern = /\/AWCUI\.Blazor(?:\.[^/.]+)?\.lib\.module\.js$/;

async function setup(browser) {
  const context = await browser.newContext(); const page = await context.newPage(); const requests = [], messages = [], errors = [];
  page.on('request', request => requests.push({ url: request.url(), document: request.isNavigationRequest() }));
  page.on('console', message => messages.push(message.text())); page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.initializerEvidence = { definitions: 0, events: 0, errors: [], probes: new Map() };
    const evidence = window.initializerEvidence;
    window.addEventListener('error', event => evidence.errors.push(event.message));
    window.addEventListener('unhandledrejection', event => evidence.errors.push(String(event.reason)));
    const define = customElements.define.bind(customElements);
    customElements.define = (name, constructor, options) => {
      if (name === 'awc-shell') {
        evidence.definitions++;
        const connected = constructor.prototype.connectedCallback;
        constructor.prototype.connectedCallback = function () {
          const id = this.getAttribute('data-awc-id'); const host = [...this.children].find(child => child.localName === 'awc-text-field');
          if (host && !evidence.probes.has(id)) evidence.probes.set(id, { shell: this, host, shadow: host.shadowRoot });
          connected.call(this);
        };
      }
      return define(name, constructor, options);
    };
    let blazor;
    Object.defineProperty(window, 'Blazor', { configurable: true, get: () => blazor, set(value) {
      blazor = value;
      if (value) {
        const observeRegistration = add => typeof add === 'function' ? function (name, listener) {
          if (name === 'enhancedload') evidence.enhancedSubscribed = true;
          return add.call(this, name, listener);
        } : add;
        let addEventListener = observeRegistration(value.addEventListener);
        Object.defineProperty(value, 'addEventListener', {
          configurable: true,
          get: () => addEventListener,
          set: add => { addEventListener = observeRegistration(add); },
        });
      }
      if (typeof value?.registerCustomEventType === 'function') {
        const register = value.registerCustomEventType.bind(value);
        value.registerCustomEventType = (...args) => { evidence.events++; return register(...args); };
      }
    } });
  });
  let startup;
  function holdStartup() {
    let release;
    const ready = new Promise(resolve => { release = resolve; });
    startup = { ready, release, requested: false };
  }
  holdStartup();
  await page.route(url => frameworkPattern.test(url.pathname), async route => {
    const gate = startup;
    gate.requested = true;
    await gate.ready;
    await route.continue();
  });
  return { context, page, requests, messages, errors, holdStartup,
    awaitStartup: () => expect.poll(() => startup.requested).toBe(true),
    releaseStartup: () => startup.release() };
}
async function interactive(page) {
  await page.waitForSelector('#initializer-lab[data-interactive="true"]');
}
async function captureShadows(fixture) {
  const { page } = fixture;
  await fixture.awaitStartup();
  await expect(page.locator('#initializer-lab awc-shell > awc-text-field')).toHaveCount(2);
  // Define real Core against the prerendered probes while the actual framework
  // response is held. Blazor still starts through its standard deferred script.
  await page.evaluate(async () => {
    const { library } = JSON.parse(document.querySelector('meta[name="awc-compat"]').content);
    const url = new URL('_content/Awc.Blazor/v/' + library + '/core/components/awc-text-field.js', document.baseURI);
    const core = await import(url.href);
    core.defineCustomElement();
  });
  await expect(page.locator('#initializer-lab awc-text-field.hydrated')).toHaveCount(2);
  await page.evaluate(() => {
    const lab = document.querySelector('#initializer-lab');
    if (lab.getAttribute('data-interactive') !== 'false') throw Error('SSR snapshot was captured after activation');
    for (const shell of lab.querySelectorAll('awc-shell')) {
      const host = shell.firstElementChild;
      if (!shell.isConnected || !host?.isConnected || !host.shadowRoot) throw Error('SSR host must have a connected, non-null shadow root');
      window.initializerEvidence.probes.set(shell.getAttribute('data-awc-id'), { shell, host, shadow: host.shadowRoot });
    }
    if (window.initializerEvidence.probes.size !== 2) throw Error('Expected two SSR probes');
  });
  fixture.releaseStartup();
}
async function verify(page, installedBy = 'early', requireOriginalShadow = true) {
  const evidence = await page.evaluate(requireOriginalShadow => {
    const store = window[Symbol.for('awc.blazor.ownership')];
    return { definitions: window.initializerEvidence.definitions, events: window.initializerEvidence.events, installedBy: store?.installedBy,
      probes: [...window.initializerEvidence.probes].map(([id, old]) => {
        const shell = document.querySelector(`awc-shell[data-awc-id="${id}"]`);
        return { newShell: shell !== old.shell, sameHost: shell?.firstElementChild === old.host, sameShadow: old.shadow !== null ? old.host.shadowRoot === old.shadow : !requireOriginalShadow && old.host.shadowRoot !== null, children: shell?.children.length };
      }) };
  }, requireOriginalShadow);
  assert.equal(evidence.definitions, 1); assert.equal(evidence.events, 0); assert.equal(evidence.installedBy, installedBy);
  assert.equal(evidence.probes.length, 2);
  for (const probe of evidence.probes) assert.deepEqual(probe, { newShell: true, sameHost: true, sameShadow: true, children: 1 });
}
for (const mode of ['server', 'wasm', 'auto']) {
  for (const blocked of [false, true]) scenario(`initializer ${mode}: ${blocked ? 'Library unavailable' : 'activation'}`, engines, async ({ browser }) => {
    const f = await setup(browser);
    try {
      if (blocked) await f.page.route(bridgePattern, route => route.abort());
      await f.page.goto(`/initializer/${mode}`, { waitUntil: 'commit' }); await captureShadows(f); await interactive(f.page); await verify(f.page);
      await f.page.locator('#initializer-count').click(); await f.page.getByRole('button', { name: 'Count: 1', exact: true }).waitFor();
      assert.equal(f.requests.filter(r => initializerPattern.test(r.url)).length, 1);
      assert.equal(f.requests.filter(r => bridgePattern.test(r.url)).length, 1);
      if (blocked) assert.ok(f.messages.some(m => m.includes(diagnostic('LibraryScriptUnavailable'))));
      assert.deepEqual(f.errors, []);
    } finally { await f.context.close(); }
  });
}
scenario('initializer takes ownership when early module is unavailable', engines, async ({ browser }) => {
  const f = await setup(browser);
  try {
    await f.page.route(/\/awc-early(?:\.[^/]+)?\.js$/, route => route.abort());
    await f.page.goto('/initializer/server', { waitUntil: 'commit' }); await captureShadows(f); await interactive(f.page); await verify(f.page, 'initializer');
    assert.deepEqual(f.errors, []);
  } finally { await f.context.close(); }
});
scenario('initializer enhanced navigation reuses ownership and reloads a changed Compatibility set once', engines, async ({ browser }) => {
  const f = await setup(browser);
  try {
    await f.page.goto('/', { waitUntil: 'commit' });
    await f.awaitStartup();
    f.releaseStartup();
    await f.page.waitForFunction(() => window.initializerEvidence.enhancedSubscribed, null, { timeout: 15_000 });
    await f.page.evaluate(() => { window.originalOwnershipStore = window[Symbol.for('awc.blazor.ownership')]; });
    const before = f.requests.filter(r => r.document).length;
    await f.page.evaluate(() => Blazor.navigateTo('/initializer/server')); await interactive(f.page);
    // Enhanced navigation may insert a raw host before Core has made its root.
    // Rehoming must preserve that exact host; an existing root must also survive.
    await f.page.waitForFunction(() => window.initializerEvidence.probes.size === 2 &&
      [...window.initializerEvidence.probes.values()].every(probe =>
        probe.host.isConnected && probe.host.classList.contains('hydrated') && probe.host.shadowRoot !== null));
    await verify(f.page, 'early', false);
    assert.equal(f.requests.filter(r => r.document).length, before);
    assert.equal(await f.page.evaluate(() => window.originalOwnershipStore === window[Symbol.for('awc.blazor.ownership')]), true);
    assert.equal(f.requests.filter(r => bridgePattern.test(r.url)).length, 1);
    assert.deepEqual(f.errors, []);
    let patched = 0;
    await f.page.route('**/initializer/wasm', async route => {
      if (route.request().isNavigationRequest()) return route.continue();
      const response = await route.fetch(); const html = await response.text();
      const modified = html.replace(/(<meta\s+name="awc-compat"\s+content=")([^"]*)(")/, (_, start, content, end) => start + content.replace(/(&quot;library&quot;:&quot;)[^&]+/, (_, prefix) => prefix + '9.9.9') + end);
      assert.notEqual(modified, html); patched++; await route.fulfill({ response, body: modified });
    });
    f.holdStartup();
    await f.page.evaluate(() => Blazor.navigateTo('/initializer/wasm'));
    await f.page.waitForURL('**/initializer/wasm', { waitUntil: 'commit' });
    await f.page.waitForFunction(() => !window.originalOwnershipStore && window.initializerEvidence);
    await captureShadows(f); await interactive(f.page); await verify(f.page);
    assert.equal(patched, 1); assert.equal(f.requests.filter(r => r.document && new URL(r.url).pathname === '/initializer/wasm').length, 1);
    assert.equal(await f.page.evaluate(() => window.initializerEvidence.definitions), 1);
    assert.notEqual(JSON.parse(await f.page.locator('meta[name="awc-compat"]').getAttribute('content')).library, '9.9.9');
    // The forced reload cancels the departing document's in-flight WASM startup.
    // Check the new document independently, including its interactive event handling.
    await f.page.locator('#initializer-count').click();
    await f.page.getByRole('button', { name: 'Count: 1', exact: true }).waitFor();
    assert.deepEqual(await f.page.evaluate(() => window.initializerEvidence.errors), []);
  } finally { await f.context.close(); }
});
scenario('early module diagnoses duplicates before initializer and imports real Core', engines, async ({ browser }) => {
  const f = await setup(browser);
  try {
    const response = await f.page.request.get('/initializer/server'); const html = await response.text();
    const metas = html.match(/<meta name="awc-(?:compat|config|strings)"[^>]*>/g).join('\n');
    const early = html.match(/<script[^>]+src="([^"]*awc-early[^"]*)"[^>]*>/)[1];
    const id = 'a'.repeat(32); const shell = `<awc-shell data-awc-id="${id}" data-awc-kind="awc-text-field" data-awc-mode="shell"><awc-text-field label="Probe"></awc-text-field></awc-shell>`;
    let duplicateBeforeRequest = false;
    f.page.on('request', request => { if (initializerPattern.test(request.url())) duplicateBeforeRequest = f.messages.some(m => m.includes(diagnostic('DuplicateControlIdentity'))); });
    await f.page.route('**/initializer-fixture', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><base href="/">${metas}</head><body>${shell}${shell}<script type="module">await import(new URL(${JSON.stringify(early)}, document.baseURI).href); const initializer = await import('./_content/Awc.Blazor/AWCUI.Blazor.lib.module.js'); initializer.beforeWebStart({});</script></body></html>` }));
    await f.page.goto('/initializer-fixture'); await f.page.waitForSelector('awc-text-field.hydrated');
    assert.equal(duplicateBeforeRequest, true);
    assert.equal(f.requests.filter(r => bridgePattern.test(r.url)).length, 1);
    assert.equal(f.requests.filter(r => r.url.endsWith(`/v/${expectedPackageVersion}/core/components/awc-text-field.js`)).length, 1);
    assert.equal(await f.page.evaluate(() => window[Symbol.for('awc.blazor.ownership')].host('a'.repeat(32)).classList.contains('hydrated')), true);
    assert.deepEqual(f.errors, []);
  } finally { await f.context.close(); }
});
