import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { findTestHooks, findTextHooks } from '../../scripts/test-hooks.mjs';

// FR-5: the shipped script contains no test hook, meaning no code that
// switches behavior from the query string, environment variables, or a global
// flag (like the laboratory's `?blazorDelay`). The rules and their allowlists
// live in scripts/test-hooks.mjs (`findTestHooks`, owned by workstream b),
// which the package-content check also applies; a reviewer extends them there
// when the bridge legitimately grows. This test runs them over the build and
// checks that they still catch the hook forms below.
const lab = new URL('../../dist/lab/bridge.mjs', import.meta.url);
const build = new URL('../../src/Awc.Blazor/wwwroot/dist/awc-bridge.js', import.meta.url);

test('the built bridge has no query-string, environment, or global-flag switch', () => {
  // The scan must catch the kinds of hook it exists to keep out of the build.
  const inBridge = (hook) => `export function createBridge(scope) { ${hook} }`;
  for (const hook of [
    inBridge("Number(new URLSearchParams(location.search).get('blazorDelay') ?? 0);"),
    inBridge('if (process.env.AWC_BLAZOR_TEST) return;'),
    inBridge('if (import.meta.env.DEV) return;'),
    inBridge("if (localStorage.getItem('awc-delay')) return;"),
    inBridge('if (globalThis.__awcBridgeTest) return;'),
    inBridge('if (window.awcPrototypeCoreReady) return;'),
    inBridge('if (globalThis.window.awcTestMode) return;'),
    inBridge('const g = globalThis; if (g.awcTest) return;'),
    inBridge('if (navigator.webdriver) return;'),
    inBridge('if (scope.awcTestMode) return;'),
    inBridge("if (scope['awcTestMode']) return;"),
    inBridge('if (scope.document.defaultView.awcTestMode) return;'),
    inBridge("if (Reflect.get(scope, 'awcTestMode')) return;"),
    inBridge('const { awcTestMode } = scope; if (awcTestMode) return;'),
    inBridge('if (document.body.hasAttribute("data-awc-test")) return;'),
    inBridge('const shell = scope.document.querySelectorAll("awc-blazor-host[data-bridge-id]")[0]; if (shell.querySelector("meta[name=awc-test]")) return;'),
    inBridge('if (name === "awc-test") return;'),
    'export function createBridge(scope2) { if (scope2.awcTestMode) return; }',
    'export const awcTestMode = true;',
  ]) {
    assert.notDeepEqual(findTestHooks(hook), [], `scanner missed: ${hook}`);
  }

  const source = readFileSync(lab, 'utf8');
  assert.match(source, /function createBridge\(scope\)/, 'expected the createBridge(scope) entry point the scope check keys on');
  assert.match(source, /createBridge\(globalThis\.window\)/, 'expected the module-level createBridge(globalThis.window) binding');
  const findings = findTestHooks(source);
  assert.deepEqual(findings, [], `test hooks in dist/lab/bridge.mjs:\n${findings.join('\n')}`);
});

test('the built production channel keeps the full test-hook checks', () => {
  const source = readFileSync(build, 'utf8');
  assert.match(source, /function createLibrary\(/);
  assert.deepEqual(findTestHooks(source), []);
  for (const extra of [
    'function injected(scope) { if (scope.awcTestMode) return; }',
    'function injected() { if (globalThis.awcTestMode) return; }',
    'function injected() { if (awcTesting) return; }',
    'function injected(document) { if (document.URL.includes("?awcTest=1")) return; }',
  ]) assert.notDeepEqual(findTestHooks(source + extra), []);
});

test('the production scanner admits the enhanced adoption DOM reads and scope forwarding', () => {
  const source = `
    function createLibrary(scope) {
      function openTemplate(child, scope) {
        if (child instanceof scope.HTMLTemplateElement && child.hasAttribute("shadowrootmode") &&
            child.getAttribute("shadowrootmode") === "open" && child.hasAttribute("shadowrootdelegatesfocus")) return child;
      }
      function materialize(node, scope) {
        if (!(node instanceof scope.Element)) return;
        const template = openTemplate(node, scope);
        try {
          for (const child of template.content.querySelectorAll('template[shadowrootmode="open"]')) {
            materialize(child, scope);
          }
        } catch (error) {
          if (!(error instanceof scope.DOMException)) throw error;
        }
      }
      function observeEnhancedAdoption(scope, compatible, resolve, onError) {}
      observeEnhancedAdoption(scope, () => true, node => materialize(node, scope), error => {});
    }
  `;
  assert.deepEqual(findTestHooks(source), []);
  assert.ok(findTestHooks(source.replace('createLibrary', 'createBridge')).includes('global flag: scope.Element'));
});

test('enhanced adoption allowances still reject new hooks and other uses of the approved surface', () => {
  for (const [extra, finding] of [
    ['if (scope.awcTestMode) return;', 'scope.awcTestMode'],
    ['if (node instanceof scope.AwcTestMode) return;', 'scope.AwcTestMode'],
    ['if (node instanceof scope["Element"]) return;', 'scope'],
    ['if (scope.Element) return;', 'scope.Element'],
    ['if (node instanceof scope.Element.awcTestMode) return;', 'scope.Element.awcTestMode'],
    ['materialize(scope, node);', 'scope'],
    ['materialize(node, scope, true);', 'scope'],
    ['node.materialize(node, scope);', 'scope'],
    ['observeEnhancedAdoption(node, scope, node, node);', 'scope'],
    ['node.setAttribute("shadowrootmode", "open");', 'node.setAttribute("shadowrootmode", "open")'],
    ['node.getAttribute("shadowrootdelegatesfocus");', 'node.getAttribute("shadowrootdelegatesfocus")'],
    ['node.hasAttribute("data-awc-test");', 'node.hasAttribute("data-awc-test")'],
    ['node.querySelectorAll(\'template[shadowrootmode="open"][data-awc-test]\');',
      'node.querySelectorAll(\'template[shadowrootmode="open"][data-awc-test]\')'],
  ]) {
    const source = `function createLibrary(scope, node) {
      function materialize(node, scope) {}
      function observeEnhancedAdoption(scope, compatible, resolve, onError) {}
      ${extra}
    }`;
    assert.deepEqual(findTestHooks(source), [`global flag: ${finding}`], extra);
  }
});

test('the production scanner allows reading Core accessibility metadata for handoff', () => {
  const scan = call => findTestHooks(`function createLibrary(scope, host) { return ${call}; }`);
  assert.deepEqual(scan('host.getAttribute("aria-orientation")'), []);
  assert.deepEqual(scan('host.getAttribute("aria-live")'), []);
  for (const call of [
    'host.setAttribute("aria-orientation", "vertical")',
    'host.setAttribute("aria-live", "polite")',
    'host.getAttribute("data-awc-test")',
  ]) {
    assert.deepEqual(scan(call), [`global flag: ${call}`]);
  }
});

test('the recovered date draft marker is readable but not an arbitrary DOM switch', () => {
  const scan = call => findTestHooks(`function createLibrary(scope, host) { return ${call}; }`);
  assert.deepEqual(scan('host.hasAttribute("data-awc-date-draft")'), []);
  for (const call of [
    'host.setAttribute("data-awc-date-draft", "invalid")',
    'host.removeAttribute("data-awc-date-draft")',
    'host.hasAttribute("data-awc-date-test")',
    'host.hasAttribute("data-awc-date-draft-test")',
  ]) assert.deepEqual(scan(call), [`global flag: ${call}`]);
});

test('the submit lookup is restricted to its named ownership feature', () => {
  const source = `
    const featureKey = Symbol.for("awc.blazor.submit-flush.v1");
    function createLibrary(scope) {}
    function submitFlush(scope) { return scope[featureKey]; }
  `;
  assert.deepEqual(findTestHooks(source), []);
  assert.deepEqual(findTestHooks(source.replace('submitFlush(scope)', 'unexpected(scope)')), ['global flag: scope']);
  assert.deepEqual(findTestHooks(source.replace('awc.blazor.submit-flush.v1', 'awc.fake-flag')), ['global flag: scope']);
  assert.deepEqual(findTestHooks('function createLibrary(scope) { const Observer = scope.document.defaultView?.MutationObserver; }'),
    ['global flag: defaultView', 'global flag: scope.document.defaultView?.MutationObserver']);
});

test('the Core preload snapshot shares only its fixed registry key', () => {
  const source = `
    const startupDefinitionsKey = Symbol.for("awc.blazor.startup-core-definitions.v1");
    function createLibrary(scope) {}
    function startupDefinitions(scope, tag) { Object.defineProperty(scope, startupDefinitionsKey, { value: tag }); }
    function loadCoreDefinition(scope, tag) { return startupDefinitions(scope, tag); }
  `;
  assert.deepEqual(findTestHooks(source), []);
  assert.notDeepEqual(findTestHooks(source.replace('awc.blazor.startup-core-definitions.v1', 'test.flag')), []);
  assert.notDeepEqual(findTestHooks(source.replace('startupDefinitions(scope, tag);', 'startupDefinitions(scope, tag, true);')), []);
  assert.notDeepEqual(findTestHooks(source.replace('defineProperty(scope, startupDefinitionsKey', 'defineProperty(scope, "testFlag"')), []);
});

test('draft removal may forward the current browser scope only to its three-argument helper', () => {
  const source = `
    function prepareUnacknowledgedText(scope, host, text) {}
    function createLibrary(scope, host, value) { return prepareUnacknowledgedText(scope, host, value); }
  `;
  assert.deepEqual(findTestHooks(source), []);
  assert.deepEqual(findTestHooks(source.replace('scope, host, value);', 'scope, host, value, true);')), ['global flag: scope']);
  assert.deepEqual(findTestHooks(source.replace('scope, host, value);', 'host, scope, value);')), ['global flag: scope']);
});

test('whitespace optimization preserves the narrow storage and realm allowlists', () => {
  const storage = 'function sessionDraftStorage(scope){try{return scope.sessionStorage}catch{return}}';
  const observer = 'function bind(host){const Observer=host.ownerDocument.defaultView?.MutationObserver;return Observer}';
  assert.deepEqual(findTextHooks(storage + observer), []);
  assert.deepEqual(findTextHooks(storage.replace('.sessionStorage', '.sessionStorage.testDelay')), ['global flag: sessionStorage']);
  assert.deepEqual(findTextHooks(observer.replace('MutationObserver;', 'MutationObserver.testDelay;')), ['global flag: defaultView']);
  assert.deepEqual(findTextHooks(storage + 'function read(){return window.sessionStorage}'), ['global flag: sessionStorage']);
});

test('readable catalog policy admits only the marker presence read in production', () => {
  const scan = call => findTestHooks(`function createLibrary(scope, host) { return ${call}; }`);
  assert.deepEqual(scan('host.hasAttribute("data-awc-catalog-readable")'), []);
  for (const call of [
    'host.getAttribute("data-awc-catalog-readable")',
    'host.setAttribute("data-awc-catalog-readable", "test")',
    'host.removeAttribute("data-awc-catalog-readable")',
    'host.hasAttribute("data-awc-catalog-readable", true)',
    'host.hasAttribute("data-awc-catalog-readable-test")',
  ]) assert.deepEqual(scan(call), [`global flag: ${call}`]);
  assert.deepEqual(findTestHooks('function createBridge(scope, host) { host.hasAttribute("data-awc-catalog-readable"); }'),
    ['global flag: host.hasAttribute("data-awc-catalog-readable")']);
});

const catalogGuard = `
  const key = Symbol.for("awc.blazor.catalog-startup.v1");
  const catalogInert = "awc-catalog";
  function createLibrary(scope) {}
  function prepareCatalogStartup(scope, host) {
    const readable = host.hasAttribute("data-awc-catalog-readable");
    if (readable && host.getAttribute("inert") === catalogInert) {
      host.removeAttribute("inert");
    }
  }
`;

test('catalog inert removal requires its readable policy and exact owned SSR token', () => {
  assert.deepEqual(findTestHooks(catalogGuard), []);
  const removal = 'global flag: host.removeAttribute("inert")';
  for (const changed of [
    catalogGuard.replace('catalog-startup.v1', 'test-mode'),
    catalogGuard.replace('"awc-catalog"', '"consumer-inert"'),
    catalogGuard.replace('prepareCatalogStartup', 'injected'),
    catalogGuard.replace('const readable = host.hasAttribute("data-awc-catalog-readable")', 'const readable = true'),
    catalogGuard.replace('data-awc-catalog-readable', 'data-awc-test-mode'),
    catalogGuard.replace('readable && ', ''),
    catalogGuard.replace(' && host.getAttribute("inert") === catalogInert', ''),
    catalogGuard.replace('=== catalogInert', '!== catalogInert'),
    catalogGuard.replace('=== catalogInert', '=== ""'),
    catalogGuard.replace('if (readable && host.getAttribute("inert") === catalogInert)', 'if (true)'),
    catalogGuard.replace('host.removeAttribute("inert");', '} host.removeAttribute("inert"); {'),
    catalogGuard.replace('createLibrary', 'createBridge'),
  ]) assert.ok(findTestHooks(changed).includes(removal), changed);
  for (const call of ['host.removeAttribute("inert", true)', 'other.removeAttribute("inert")']) {
    assert.ok(findTestHooks(catalogGuard.replace('host.removeAttribute("inert")', call)).includes(`global flag: ${call}`));
  }
});

const catalogRetirement = `
  const key = Symbol.for("awc.blazor.catalog-startup.v1");
  function createLibrary(scope) {}
  function prepareCatalogStartup(scope, host) { return () => retirePending(scope, host); }
  function retirePending(scope, host) { const startup = scope[key]; return startup; }
  function completeCatalogStartup(scope, host) { retirePending(scope, host); }
`;

test('pending retirement forwards scope and reads only the fixed catalog registry', () => {
  assert.deepEqual(findTestHooks(catalogRetirement), []);
  for (const changed of [
    catalogRetirement.replace('catalog-startup.v1', 'test-mode'),
    catalogRetirement.replace('prepareCatalogStartup', 'injected'),
    catalogRetirement.replace('completeCatalogStartup', 'injected'),
    catalogRetirement.replace('retirePending(scope, host);', 'retirePending(scope, host, true);'),
    catalogRetirement.replace('retirePending(scope, host);', 'retirePending(host, scope);'),
    catalogRetirement.replace('retirePending(scope, host);', 'host.retirePending(scope, host);'),
    catalogRetirement.replace('retirePending(scope, host);', 'retirePending(scope, host.awcTestMode);'),
    catalogRetirement.replace('scope[key]', 'scope["awcTestMode"]'),
    catalogRetirement.replace('const startup = scope[key]', 'const exposed = scope[key]'),
    catalogRetirement.replace('createLibrary', 'createBridge'),
  ]) assert.ok(findTestHooks(changed).some(finding => finding.startsWith('global flag: scope')), changed);
});
