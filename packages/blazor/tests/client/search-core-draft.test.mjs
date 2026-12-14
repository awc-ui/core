import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { setImmediate, setTimeout as sleep } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

// Actual built Core and its real debounce timer. Input is DOM-dispatched in
// JSDOM: this tests the query/delivery boundary, not trusted browser input or IME.
test("Core-first recovered Search admits its pending debounced query once, then the next query", async t => {
  const { window } = new JSDOM('<body></body>', { url: 'https://example.test/', pretendToBeVisual: true });
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  const globals = ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Document', 'ShadowRoot', 'CustomEvent',
    'Event', 'customElements', 'MutationObserver', 'DOMException', 'HTMLSlotElement', 'HTMLInputElement',
    'HTMLTemplateElement', 'HTMLButtonElement', 'HTMLFormElement'];
  for (const name of globals) Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
  const extras = {
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
  };
  for (const [name, value] of Object.entries(extras)) Object.defineProperty(globalThis, name, { value, configurable: true });
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  let library;
  const id = 'a'.repeat(32), channel = 'b'.repeat(32);
  t.after(() => {
    library?.disconnect(id, channel);
    window.close();
    for (const name of [...globals, ...Object.keys(extras)]) {
      if (previous[name]) Object.defineProperty(globalThis, name, previous[name]);
      else delete globalThis[name];
    }
  });
  const { createSearchLibrary, catalogStartupFeature, completeCatalogStartup } = await loadModules([
    './client/src/search-library.ts', './client/src/catalog-startup.ts',
  ]);
  const { applyWithoutInteractionMotion } = await import('../../../core/interaction-motion.mjs');
  const coreUrl = new URL('../../../core/dist/components/awc-search.js', import.meta.url);
  await import(coreUrl.href);
  t.diagnostic(`Core awc-search.js SHA-256 ${createHash('sha256').update(readFileSync(coreUrl)).digest('hex')}`);
  const shell = window.document.createElement('awc-shell');
  shell.setAttribute('data-awc-kind', 'awc-search');
  shell.setAttribute('data-awc-mode', 'shell');
  shell.setAttribute('data-awc-id', id);
  const host = window.document.createElement('awc-search');
  host.value = 'Initial';
  host.debounce = 400;
  host.layout = 'docked';
  host.initialFocus = 'none';
  host.setAttribute('data-awc-catalog-pending', '');
  shell.append(host);
  window.document.body.append(shell);
  async function until(condition) {
    for (let attempt = 0; attempt < 100 && !condition(); attempt++) await sleep(10);
    assert.ok(condition(), 'actual Core/adapter reached the requested state');
  }
  await until(() => host.shadowRoot?.querySelector('input') && host.hasAttribute('data-awc-motion-ready'));
  const input = host.shadowRoot.querySelector('input');
  input.defaultValue = 'Initial';
  catalogStartupFeature.install({ window });
  const rawQueries = [], messages = [];
  host.addEventListener('mdSearch', event => rawQueries.push(event.detail.value));
  function type(value) {
    input.value = value;
    input.dispatchEvent(new window.InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: value }));
  }
  type('  harbor  ');
  let attached = false;
  library = createSearchLibrary({ scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; completeCatalogStartup(window, host); }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) {
      signal.throwIfAborted();
      assert.equal(applyWithoutInteractionMotion(host, apply), true);
    } },
  }, { tag: 'awc-search', properties: {}, falsy: {}, reserved: { classes: [], attributes: [], declarations: [] } });
  library.connect(id, channel, { async invokeMethodAsync(_method, json) { messages.push({ ...JSON.parse(json), attached }); return null; } },
    JSON.stringify({ type: 'connected', stateVersion: 1, environment: 'Production', verbosity: 'none' }), 'server');
  library.receive(id, channel, { type: 'snapshot', stateVersion: 2, generation: 0, revision: 0, presentation: {} });
  library.receive(id, channel, { type: 'value', stateVersion: 3, generation: 0, revision: 0, directive: 'apply', value: 'Initial' });
  const notifications = () => messages.filter(message => message.type === 'notification');
  await until(() => attached && notifications().length === 1);
  assert.deepEqual(rawQueries, [], 'attachment must overlap the real positive debounce timer');
  assert.deepEqual(notifications().map(message => [message.name, message.payload.detail, message.attached]), [
    ['mdSearch', { value: 'harbor' }, true],
  ]);
  assert.deepEqual(messages.filter(message => message.type === 'edit').map(message => message.value), ['  harbor  ']);
  await until(() => rawQueries.length === 1);
  await setImmediate();
  assert.deepEqual(rawQueries, ['harbor'], 'Core really fired its delayed event');
  assert.equal(notifications().length, 1, 'the recovered query must not reach .NET twice');
  type('  harbor next  ');
  await until(() => rawQueries.length === 2);
  await setImmediate();
  assert.deepEqual(notifications().map(message => message.payload.detail), [{ value: 'harbor' }, { value: 'harbor next' }]);
  assert.deepEqual(messages.filter(message => message.type === 'edit').map(message => message.value), ['  harbor  ', '  harbor next  ']);
  assert.equal(messages.some(message => message.type === 'command'), false, 'no early submit/change command is replayed');
});
