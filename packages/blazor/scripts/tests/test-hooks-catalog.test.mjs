import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findTextHooks, findTestHooks } from '../test-hooks.mjs';

const registry = 'var key = Symbol.for("awc.blazor.catalog-startup.v1");';
const installed = 'function installed(host) { return host.ownerDocument.defaultView?.[key]; }';

test('catalog realm lookup requires the exact private startup symbol', () => {
  assert.deepEqual(findTextHooks(registry + installed), []);
  for (const source of [installed, registry.replace('catalog-startup.v1', 'test-mode') + installed,
    registry + installed.replace('?.[key]', '.awcTestMode'),
    'const Event = host.ownerDocument.defaultView.awcTestMode;']) {
    assert.ok(findTextHooks(source).includes('global flag: defaultView'));
  }
  assert.deepEqual(findTextHooks('const Event = host.ownerDocument.defaultView.CustomEvent;'), []);
});

test('catalog scope lookup stays limited to the fixed key and startup helpers', () => {
  const source = registry + 'function createLibrary() {} function readCatalogDraft(scope) { return scope[key]?.capture; }';
  assert.deepEqual(findTestHooks(source), []);
  for (const changed of [source.replace('catalog-startup.v1', 'test-mode'),
    source.replace('readCatalogDraft', 'injected'), source.replace('scope[key]', 'scope["awcTestMode"]')]) {
    assert.ok(findTestHooks(changed).some(finding => finding.startsWith('global flag: scope')));
  }
});

test('bundled overlay focus aliases do not allow arbitrary document-root reads', () => {
  assert.deepEqual(findTextHooks('active2 === document.body || active2 === document.documentElement || inside(active2, host)'), []);
  assert.ok(findTextHooks('active2 === document.body || other === document.documentElement || inside(active2, host)').length > 0);
  assert.ok(findTextHooks('document.documentElement.dataset.awcTestMode').length > 0);
});


test('native radio peers may validate only their owning Shell realm', () => {
  const source = 'function createLibrary() {} function createRadioGroupPeer(shell, options) { const scope = shell.ownerDocument.defaultView; if (!scope) return; }';
  assert.deepEqual(findTestHooks(source), []);
  for (const changed of [source.replace('createRadioGroupPeer', 'testMode'),
    source.replace('shell.ownerDocument.defaultView', 'shell.ownerDocument.defaultView.awcTestMode')]) {
    assert.ok(findTestHooks(changed).some(finding => finding.startsWith('global flag:')));
  }
  assert.deepEqual(findTestHooks('function createLibrary() {} function close(host) { host.setAttribute("inert", "awc-catalog"); }'), []);
  assert.ok(findTestHooks('function createLibrary() {} function close(host) { host.setAttribute("inert", "test-mode"); }').some(finding => finding.includes('setAttribute')));
  assert.ok(findTestHooks('function createLibrary() {} function close(host) { host.getAttribute("data-awc-test-mode"); }').some(finding => finding.includes('getAttribute')));
});
