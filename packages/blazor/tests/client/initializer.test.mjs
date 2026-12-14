import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import ts from 'typescript';
import { loadModules, readFixture } from './support/bundle.mjs';
import { findTextHooks } from '../../scripts/test-hooks.mjs';
const { createInitializer, installOwnership, diagnostics, CIRCUIT_CONNECTION_EVENT } = await loadModules(['./client/src/initializer.ts', './client/src/ownership.ts', './client/src/generated/diagnostics.ts', './client/src/reconnection.ts']);
const A = 'a'.repeat(32);
const { protocol } = readFixture('catalog.json');
const valid = { library: '1.2.0', core: '1.2.0', protocol };
function fixture(t, meta = valid, importer) {
  const dom = new JSDOM('<head></head><body></body>', { url: 'https://h/app/' }); t.after(() => dom.window.close());
  const window = dom.window, calls = [], errors = []; let reloads = 0, enhanced;
  window.console.error = message => errors.push(message);
  function setMeta(value) {
    window.document.querySelector('meta')?.remove();
    if (value === undefined) return;
    const node = window.document.createElement('meta'); node.name = 'awc-compat'; node.content = typeof value === 'string' ? value : JSON.stringify(value); window.document.head.append(node);
  }
  setMeta(meta);
  const hooks = createInitializer({ window, importModule: url => { calls.push(url); return importer?.(url) ?? new Promise(() => {}); }, reload: () => reloads++ });
  hooks.afterWebStarted(Object.freeze({ addEventListener(name, callback) { assert.equal(name, 'enhancedload'); enhanced = callback; } }));
  return { window, calls, errors, hooks, setMeta, enhanced: () => enhanced(), reloads: () => reloads };
}
function add(window, tag = 'awc-text-field', id = A) {
  const shell = window.document.createElement('awc-shell'); shell.setAttribute('data-awc-id', id); shell.setAttribute('data-awc-kind', tag);
  shell.append(window.document.createElement(tag)); window.document.body.append(shell); return shell;
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('start loads bridge and unique undefined retained Core tags at the page base without awaiting imports', async t => {
  const f = fixture(t); add(f.window); add(f.window, 'awc-text-field', 'b'.repeat(32)); add(f.window, 'awc-checkbox', 'c'.repeat(32));
  f.window.customElements.define('awc-checkbox', class extends f.window.HTMLElement {});
  assert.equal(f.hooks.beforeWebStart({}), undefined);
  await settle();
  assert.deepEqual(f.calls, ['https://h/app/_content/Awc.Blazor/v/1.2.0/awc-bridge.js', 'https://h/app/_content/Awc.Blazor/v/1.2.0/core/components/awc-text-field.js']);
});
test('all start hooks return undefined and share one install/load with deep-frozen options', t => {
  const f = fixture(t); const options = Object.freeze({ webAssembly: Object.freeze({ environment: 'Test' }), circuit: Object.freeze({}) });
  for (const hook of ['beforeWebStart', 'beforeServerStart', 'beforeWebAssemblyStart']) assert.equal(f.hooks[hook](options), undefined);
  assert.equal(f.calls.length, 1); assert.deepEqual(options, { webAssembly: { environment: 'Test' }, circuit: {} });
});
test('single-runtime hooks start independently', t => {
  for (const hook of ['beforeServerStart', 'beforeWebAssemblyStart']) { const f = fixture(t); f.hooks[hook]({}); assert.equal(f.calls.length, 1); }
});
test('invalid head metas import nothing and report only once while retaining SSR nodes', t => {
  const cases = [null, 'not JSON', {}, { ...valid, extra: true }, { ...valid, library: '1.1' }, { ...valid, library: '1.2.0\n' }, { ...valid, library: '1.1.0+x' }, { ...valid, core: '01.1.0' }, { ...valid, protocol: 0 }, { ...valid, protocol: '1' }, { ...valid, protocol: 2147483648 }, ' '.repeat(1025)];
  for (const meta of cases) {
    const f = fixture(t, meta); if (meta === null) f.setMeta(undefined); const shell = add(f.window);
    f.hooks.beforeWebStart(); f.enhanced(); assert.equal(f.calls.length, 0); assert.equal(f.reloads(), 0);
    assert.equal(f.window[Symbol.for('awc.blazor.ownership')].host(A), shell.firstElementChild);
    assert.equal(f.errors.length, 1); assert.match(f.errors[0], new RegExp(diagnostics.headMetaInvalid.id));
  }
});
test('head fixture is accepted without changing its version path', t => {
  const f = fixture(t, readFixture('head/metas.json')['awc-compat']); f.hooks.beforeWebStart();
  assert.match(f.calls[0], /\/v\/0\.0\.0-fixture\/awc-bridge\.js$/);
});
test('cold unsupported protocol installs and imports nothing, reports conflict once across units', t => {
  const f = fixture(t, { ...valid, protocol: protocol - 1 }); add(f.window);
  assert.equal(installOwnership(f.window, 'early'), undefined); f.hooks.beforeWebStart();
  assert.equal(f.window.customElements.get('awc-shell'), undefined); assert.equal(f.window[Symbol.for('awc.blazor.ownership')], undefined);
  assert.equal(f.calls.length, 0); assert.equal(f.errors.length, 1); assert.match(f.errors[0], new RegExp(diagnostics.ownershipConflict.id));
});
test('foreign shapes and malformed same-version stores never import or mutate foreign state', t => {
  for (const shape of [{ version: 2 }, { version: 1, installed: true }, undefined]) {
    const f = fixture(t); const foreign = shape && Object.freeze(shape);
    if (foreign) Object.defineProperty(f.window, Symbol.for('awc.blazor.ownership'), { value: foreign });
    else f.window.customElements.define('awc-shell', class extends f.window.HTMLElement {});
    f.hooks.beforeWebStart(); assert.equal(f.calls.length, 0); assert.equal(f.errors.length, 1);
    assert.equal(f.window[Symbol.for('awc.blazor.ownership')], foreign);
  }
});
test('equal enhanced meta loads newly retained tags once without reload', async t => {
  const f = fixture(t); add(f.window); f.hooks.beforeWebStart(); add(f.window, 'awc-select', 'd'.repeat(32)); f.enhanced(); f.enhanced();
  await settle();
  assert.equal(f.calls.length, 3); assert.match(f.calls[2], /awc-select\.js$/); assert.equal(f.reloads(), 0);
});
test('enhanced changes of any member reload exactly once before importing a destination set', t => {
  for (const next of [{ ...valid, library: '9.9.9' }, { ...valid, core: '9.9.9' }, { ...valid, protocol: protocol - 1 }]) {
    const f = fixture(t); f.hooks.beforeWebStart(); f.setMeta(next); f.enhanced(); f.enhanced();
    assert.equal(f.reloads(), 1); assert.equal(f.calls.length, 1);
  }
});
test('enhanced valid set after missing start meta reloads; unusable meta does not', t => {
  const f = fixture(t); f.setMeta(undefined); f.hooks.beforeWebStart(); f.enhanced(); assert.equal(f.reloads(), 0);
  f.setMeta(valid); f.enhanced(); assert.equal(f.reloads(), 1); assert.equal(f.calls.length, 0);
  const g = fixture(t); g.hooks.beforeWebStart(); g.setMeta('broken'); g.enhanced(); assert.equal(g.reloads(), 0);
});
for (const length of [64, 65, 128]) test(`rejected imports retain full ${length}-character URLs and bound diagnostic arguments`, async t => {
  const version = '1.0.0-' + 'x'.repeat(length - 6); const f = fixture(t, { ...valid, library: version }, () => Promise.reject(Error('network')));
  add(f.window); f.hooks.beforeWebStart(); await settle();
  assert.equal(f.calls.length, 2); for (const url of f.calls) assert.ok(url.includes(`/v/${version}/`));
  const entries = f.window[Symbol.for('awc.blazor.ownership')].takeDiagnostics();
  assert.deepEqual(entries.map(e => e.descriptor.id), [diagnostics.libraryScriptUnavailable.id, diagnostics.coreModuleUnavailable.id]);
  for (const e of entries) assert.equal(e.args.at(-1), length > 64 ? version.slice(0, 61) + '...' : version);
  assert.equal(f.errors.length, 2);
});
test('throwing import, reporter and console do not stop other imports or reject handlers', async t => {
  const f = fixture(t, valid, () => { throw Error('synchronous failure'); }); add(f.window); f.window.console.error = () => { throw Error('console'); };
  f.hooks.beforeWebStart(); await settle(); assert.equal(f.calls.length, 2);
  // A verifiable compatible store may supply a throwing reporter; rejection handling contains it.
  const g = fixture(t, valid, () => Promise.reject(Error('async failure')));
  class Shell extends g.window.HTMLElement {}
  Object.defineProperty(Shell, Symbol.for('awc.blazor.shell'), { value: 1 }); g.window.customElements.define('awc-shell', Shell);
  Object.defineProperty(g.window, Symbol.for('awc.blazor.ownership'), { value: Object.freeze({ version: 1, installed: true, installedBy: 'early', shellConstructor: Shell, host() {}, controlIds: () => [], hold: () => () => {}, releaseRestoreWindow() {}, bindRestoreRuntime() {}, clearRestoreHistory() {}, takeDiagnostics: () => [], validateShell() {}, claimShell() {}, report() { throw Error('reporter'); } }) });
  g.window.console.error = () => { throw Error('console'); }; assert.equal(g.hooks.beforeWebStart(), undefined); await settle();
});
test('built entries have no text hooks or prohibited sinks; initializer has no static imports or top-level await', () => {
  for (const name of ['awc-early.js', 'AWCUI.Blazor.lib.module.js']) {
    const source = readFileSync(new URL(`../../src/Awc.Blazor/wwwroot/dist/${name}`, import.meta.url), 'utf8');
    assert.deepEqual(findTextHooks(source), []); assert.doesNotMatch(source, /innerHTML|outerHTML|insertAdjacentHTML|registerCustomEventType|Blazor\.start/);
    if (name === 'awc-early.js') assert.doesNotMatch(source, /import\s*\(/);
    const file = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    function visit(node, functionDepth = 0) {
      assert.equal(ts.isImportDeclaration(node) || (ts.isExportDeclaration(node) && !!node.moduleSpecifier), false);
      if (ts.isAwaitExpression(node)) assert.ok(functionDepth > 0, 'top-level await');
      ts.forEachChild(node, child => visit(child, functionDepth + (ts.isFunctionLike(node) ? 1 : 0)));
    }
    visit(file);
  }
});

test('duplicate members and non-integer protocol tokens are rejected at cold and enhanced startup', t => {
  const malformed = [
    '{"library":"1.2.0","library":"1.2.0","core":"1.2.0","protocol":1}',
    '{"library":"1.2.0","core":"1.2.0","core":"1.2.0","protocol":1}',
    '{"library":"1.2.0","core":"1.2.0","protocol":1,"protoc\\u006fl":1}',
    ...['1.0', '1e0', '1E+0', '1.00000000000000001'].map(token => `{"library":"1.2.0","core":"1.2.0","protocol":${token}}`),
  ];
  for (const meta of malformed) {
    const cold = fixture(t, meta); cold.hooks.beforeWebStart(); cold.enhanced();
    assert.equal(cold.calls.length, 0, meta); assert.equal(cold.reloads(), 0, meta);
    assert.equal(cold.errors.length, 1); assert.match(cold.errors[0], new RegExp(diagnostics.headMetaInvalid.id));
    const warm = fixture(t); warm.hooks.beforeWebStart(); const calls = [...warm.calls]; warm.setMeta(meta); warm.enhanced();
    assert.deepEqual(warm.calls, calls, meta); assert.equal(warm.reloads(), 0, meta);
    assert.equal(warm.errors.length, 1); assert.match(warm.errors[0], new RegExp(diagnostics.headMetaInvalid.id));
  }
});
test('strict flat compat parser accepts reordered and escaped members with JSON whitespace', t => {
  const f = fixture(t, ` \r\n{ "protoc\\u006fl" : ${protocol}, "core":"1.2.0", "library":"1.2.0" }\t`);
  f.hooks.beforeWebStart(); assert.equal(f.calls.length, 1); assert.deepEqual(f.errors, []);
});
test('a foreign null ownership slot blocks imports without replacing the slot', t => {
  for (const configurable of [false, true]) {
    const f = fixture(t); Object.defineProperty(f.window, Symbol.for('awc.blazor.ownership'), { value: null, configurable });
    f.hooks.beforeWebStart(); assert.equal(f.calls.length, 0); assert.equal(f.window[Symbol.for('awc.blazor.ownership')], null);
    assert.equal(f.errors.length, 1); assert.match(f.errors[0], new RegExp(diagnostics.ownershipConflict.id));
  }
});

test('enhancedload resets the closed-window cache for late Shells', async t => {
  const f = fixture(t);
  f.hooks.beforeWebStart();
  const store = f.window[Symbol.for('awc.blazor.ownership')];
  store.releaseRestoreWindow('server', [A]);
  f.enhanced();

  const shell = f.window.document.createElement('awc-shell');
  shell.setAttribute('data-awc-id', A);
  shell.setAttribute('data-awc-kind', 'awc-text-field');
  shell.setAttribute('data-awc-mode', 'shell');
  shell.setAttribute('data-awc-restore', 'server:1000');
  const host = f.window.document.createElement('awc-text-field');
  shell.append(host);
  f.window.document.body.append(shell);
  shell.remove();
  await new Promise(resolve => f.window.setTimeout(resolve, 20));
  assert.equal(store.host(A), host);
});


test('native radio group hosts are retained without trying to import a Core div module', async t => {
  const f = fixture(t);
  const shell = add(f.window, 'div');
  shell.setAttribute('data-awc-mode', 'shell');
  const group = shell.firstElementChild;
  group.setAttribute('role', 'radiogroup');
  const radio = f.window.document.createElement('awc-radio');
  group.append(radio);
  f.hooks.beforeWebStart({});
  await settle();
  assert.deepEqual(f.calls, ['https://h/app/_content/Awc.Blazor/v/1.2.0/awc-bridge.js']);
  assert.equal(shell.firstElementChild, group);
  assert.equal(group.firstElementChild, radio);
  assert.deepEqual(f.errors, []);
});


test('only beforeServerStart decorates reconnection, including after Web startup has already run', t => {
  const f = fixture(t), webOptions = { circuit: {} }, wasmOptions = {}, events = [];
  f.window.document.addEventListener(CIRCUIT_CONNECTION_EVENT, event => events.push(event.detail.state));
  f.hooks.beforeWebStart(webOptions);
  f.hooks.beforeWebAssemblyStart(wasmOptions);
  assert.deepEqual(webOptions, { circuit: {} }); assert.deepEqual(wasmOptions, {});
  const serverOptions = {};
  f.hooks.beforeServerStart(serverOptions);
  const handler = serverOptions.reconnectionHandler;
  assert.equal(typeof handler.onConnectionDown, 'function');
  assert.equal(f.window.Blazor, undefined);
  f.window.Blazor = { defaultReconnectionHandler: { onConnectionDown() {}, onConnectionUp() {} } };
  handler.onConnectionDown({}); handler.onConnectionUp();
  assert.deepEqual(events, ['down', 'up']);
  f.hooks.beforeServerStart(serverOptions);
  assert.equal(serverOptions.reconnectionHandler, handler);
  const replacement = { onConnectionDown() {}, onConnectionUp() {} };
  serverOptions.reconnectionHandler = replacement;
  f.hooks.beforeServerStart(serverOptions);
  assert.equal(serverOptions.reconnectionHandler, replacement);
  assert.equal(f.calls.length, 1);
  assert.deepEqual(f.errors, []);
});

test('Server startup decorates the resolved copy while preserving frozen host startup options', t => {
  const f = fixture(t), result = {}, calls = [];
  const host = Object.freeze({
    onConnectionDown(...args) { assert.equal(this, host); calls.push(args); return result; },
    onConnectionUp() { assert.equal(this, host); },
  });
  const retryOptions = Object.freeze({ dialogId: 'host-ui', maxRetries: 4 });
  const startup = Object.freeze({ circuit: Object.freeze({ reconnectionHandler: host, reconnectionOptions: retryOptions }) });
  f.hooks.beforeWebStart(startup);
  // Blazor resolves a writable circuit-options copy before invoking this hook.
  const resolved = { ...startup.circuit };
  f.hooks.beforeServerStart(resolved);
  assert.equal(startup.circuit.reconnectionHandler, host);
  assert.equal(resolved.reconnectionOptions, retryOptions);
  const args = [retryOptions, Error('transport'), false, false];
  assert.equal(resolved.reconnectionHandler.onConnectionDown(...args), result);
  resolved.reconnectionHandler.onConnectionUp();
  assert.deepEqual(calls, [args]);
  assert.deepEqual(f.errors, []);
});
