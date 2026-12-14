import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import { loadModules } from './support/bundle.mjs';

const { createTabsLibrary, metadata } = await loadModules([
  './client/src/tabs-library.ts', './client/src/generated/metadata.ts',
]);
const tag = 'awc-tabs';
const id = 'a'.repeat(32);
const connectionId = 'b'.repeat(32);
const member = (key, disabled = false) => ({ key, data: {
  label: key, icon: 'home', disabled, panelText: `<b>${key}</b>`, inlineIcon: false, density: 0,
} });

async function until(window, predicate) {
  for (let frame = 0; frame < 20 && !predicate(); frame++) await new Promise(resolve => window.requestAnimationFrame(resolve));
  assert.ok(predicate(), 'expected the Tabs snapshot to settle');
}

test('Tabs adopts keyed nodes, waits for selection coordinates, and separates structural and user changes', async t => {
  const { window } = new JSDOM('<awc-shell><awc-tabs><awc-tab data-awc-child-key="one"></awc-tab></awc-tabs><div data-awc-tab-panels><div data-awc-child-key="one">One</div></div></awc-shell>',
    { url: 'https://example.test/', pretendToBeVisual: true });
  const { document } = window;
  window.customElements.define('awc-tab', class extends window.HTMLElement {
    connectedCallback() { this.setAttribute('role', 'tab'); }
  });
  window.customElements.define(tag, class extends window.HTMLElement {
    get activeTabIndex() { return this.index ?? 0; }
    set activeTabIndex(index) {
      this.index = index;
      [...this.children].forEach((tab, position) => {
        tab.tabIndex = position === index ? 0 : -1;
        tab.setAttribute('aria-selected', String(position === index));
      });
    }
  });
  const host = document.querySelector(tag);
  const original = host.firstElementChild;
  const panel = host.nextElementSibling.firstElementChild;
  const sent = [];
  let attached = false;
  const library = createTabsLibrary({ scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) { signal.throwIfAborted(); host.setAttribute('data-awc-motion-ready', ''); apply(); } },
  }, { tag, ...metadata[tag] });
  library.connect(id, connectionId, { async invokeMethodAsync(method, json) {
    if (method === 'Receive') sent.push(JSON.parse(json));
    return null;
  } }, JSON.stringify({ type: 'connected', stateVersion: 1, environment: 'Production', verbosity: 'none' }), 'server');
  t.after(() => { library.disconnect(id, connectionId); window.close(); });
  let stateVersion = 1;
  const snapshot = (revision, children) => library.receive(id, connectionId, {
    type: 'snapshot', stateVersion: ++stateVersion, revision, generation: 0, presentation: {}, children,
  });
  const select = (revision, value) => library.receive(id, connectionId, {
    type: 'value', stateVersion: ++stateVersion, revision, generation: 0, directive: 'apply', value,
  });
  snapshot(0, [member('one'), member('blocked', true), member('one-panel')]);
  await setImmediate();
  assert.equal(attached, false);
  select(0, 0);
  await until(window, () => attached);
  assert.equal(host.firstElementChild, original);
  assert.equal(host.nextElementSibling.firstElementChild, panel);
  assert.equal(panel.textContent, '<b>one</b>');
  assert.equal(panel.querySelector('b'), null);
  assert.equal(original.getAttribute('controls'), panel.id);
  const ids = [...document.querySelectorAll('[id]')].map(element => element.id);
  assert.equal(new Set(ids).size, ids.length);
  original.focus();

  snapshot(1, [member('blocked', true), member('one'), member('one-panel')]);
  await setImmediate();
  assert.equal(host.firstElementChild, original);
  select(1, 1);
  await until(window, () => host.activeTabIndex === 1 && sent.some(event => event.source === 'structure' && event.revision === 1));
  assert.equal(host.children[1], original);
  assert.equal(document.activeElement, original);
  assert.equal(host.nextElementSibling.children[1], panel);
  assert.equal(panel.hidden, false);
  assert.ok(!sent.some(event => event.type === 'edit'));

  host.activeTabIndex = 2;
  host.dispatchEvent(new window.CustomEvent('mdTabChange', { detail: { index: 2 } }));
  await setImmediate();
  const edit = sent.find(event => event.type === 'edit');
  assert.equal(edit.value, 2);
  assert.equal(edit.baseRevision, 1);
  assert.equal(host.nextElementSibling.children[2].hidden, false);
});

for (const initial of [0, 1]) test(`native panels repair adopted tab stops before readiness (selected ${initial})`, async t => {
  const { window } = new JSDOM(`<awc-shell><awc-tabs data-awc-motion-ready></awc-tabs><awc-tab-panels data-awc-tab-panels data-awc-motion-ready></awc-tab-panels></awc-shell>`,
    { url: 'https://example.test/', pretendToBeVisual: true });
  const host = window.document.querySelector('awc-tabs'), root = host.nextElementSibling;
  window.customElements.define('awc-tab', class extends window.HTMLElement {
    static get observedAttributes() { return ['controls']; }
    attributeChangedCallback() { this.setAttribute('aria-controls', this.getAttribute('controls')); }
  });
  for (const [index, key] of ['one', 'two'].entries()) {
    const tab = window.document.createElement('awc-tab');
    tab.setAttribute('data-awc-child-key', key); tab.setAttribute('role', 'tab'); host.append(tab);
    const panel = window.document.createElement('awc-tab-panel');
    panel.setAttribute('data-awc-child-key', key); panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('data-awc-motion-ready', ''); panel.tabIndex = 0;
    if (index === initial) panel.setAttribute('active', ''); else panel.setAttribute('inert', '');
    root.append(panel);
  }
  let selected = initial;
  Object.defineProperty(host, 'activeTabIndex', { get: () => selected, set(value) {
    selected = value;
    [...root.children].forEach((panel, index) => {
      panel.setAttribute('aria-labelledby', host.children[index].id);
      panel.toggleAttribute('active', index === value); panel.toggleAttribute('inert', index !== value);
      // Same-selection Core hydration does not rewrite an authored tabindex.
    });
  } });
  const originalTabs = [...host.children], originalPanels = [...root.children];
  let attached = false;
  const library = createTabsLibrary({ scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) { signal.throwIfAborted(); apply(); } },
  }, { tag, ...metadata[tag] }, async () => {});
  library.connect(id, connectionId, { async invokeMethodAsync() { return null; } },
    JSON.stringify({ type: 'connected', stateVersion: 1, environment: 'Production', verbosity: 'none' }), 'server');
  t.after(() => { library.disconnect(id, connectionId); window.close(); });
  const members = ['one', 'two'].map(key => { const item = member(key); item.data.panelSizing = 'stable'; return item; });
  library.receive(id, connectionId, { type: 'snapshot', stateVersion: 2, revision: 0, generation: 0, presentation: {}, children: members });
  library.receive(id, connectionId, { type: 'value', stateVersion: 3, revision: 0, generation: 0, directive: 'apply', value: initial });
  await until(window, () => attached);
  assert.deepEqual([...host.children], originalTabs); assert.deepEqual([...root.children], originalPanels);
  assert.equal(host.hasAttribute('inert'), false);
  for (const [index, panel] of originalPanels.entries()) {
    assert.equal(panel.tabIndex, index === initial ? 0 : -1);
    assert.equal(panel.getAttribute('aria-labelledby'), originalTabs[index].id);
  }
  host.activeTabIndex = 1 - initial;
  host.dispatchEvent(new window.CustomEvent('mdTabChange', { detail: { index: 1 - initial } }));
  await setImmediate();
  assert.deepEqual(originalPanels.map(panel => panel.tabIndex), initial === 0 ? [-1, 0] : [0, -1]);
});
