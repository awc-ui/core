import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { loadModules } from './support/bundle.mjs';

const { installOwnership, PROTOCOL_VERSION } = await loadModules([
  './client/src/ownership.ts', './client/src/protocol/messages.ts',
]);
const A = 'a'.repeat(32);
const B = 'b'.repeat(32);
const motion = 'data-awc-motion-ready';
const core = Symbol.for('@awc-ui/core/interaction-motion/v1');

async function setup(t) {
  const { window } = new JSDOM('<meta name="awc-compat"><main></main>', { url: 'https://app.example/' });
  t.after(() => window.close());
  const compat = window.document.querySelector('meta');
  function version(coreVersion) {
    compat.content = JSON.stringify({ library: '1.1.0', core: coreVersion, protocol: PROTOCOL_VERSION });
  }
  version('1.1.0');
  if (window.document.readyState === 'loading') {
    await new Promise(resolve => window.document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  }
  const main = window.document.querySelector('main');
  const store = installOwnership(window, 'early');
  assert.ok(store);
  return { window, main, store, version, flush: () => new Promise(resolve => window.setTimeout(resolve, 0)) };
}

function shell({ window, main }, id = A, body = '', tag = 'awc-text-field') {
  const node = window.document.createElement('awc-shell');
  node.setAttribute('data-awc-id', id);
  node.setAttribute('data-awc-kind', tag);
  node.setAttribute('data-awc-mode', 'shell');
  node.innerHTML = body;
  main.append(node);
  return node;
}

test('moves the exact inert nodes and builds nested open roots before the outer root', async t => {
  const f = await setup(t);
  const node = shell(f, A, '<awc-text-field><template shadowrootmode="open" shadowrootdelegatesfocus><div><template shadowrootmode="open"><input value="SSR"></template></div></template></awc-text-field>');
  const host = node.firstElementChild;
  const nested = host.firstElementChild.content.firstElementChild;
  const input = nested.firstElementChild.content.firstElementChild;
  const calls = [];
  for (const element of [host, nested]) {
    const attach = element.attachShadow;
    element.attachShadow = function (options) {
      calls.push([this, options]);
      return attach.call(this, options);
    };
  }

  await f.flush();
  assert.deepEqual(calls, [
    [nested, { mode: 'open', delegatesFocus: false }],
    [host, { mode: 'open', delegatesFocus: true }],
  ]);
  assert.equal(host.shadowRoot.firstChild, nested);
  assert.equal(nested.shadowRoot.firstChild, input);
  assert.equal(host.querySelector('template'), null);
  assert.equal(f.store.host(A), host);
});

test('repairs Core markers on a retained lease while keeping the existing tree and listeners', async t => {
  const f = await setup(t);
  const node = shell(f, A, '<awc-text-field class="hydrated consumer" data-awc-motion-ready></awc-text-field>');
  const host = node.firstElementChild;
  const root = host.attachShadow({ mode: 'open' });
  const editor = f.window.document.createElement('input');
  root.append(editor);
  let repairs = 0;
  let listenerCalls = 0;
  Object.defineProperty(host, core, { value: {
    run(target, apply) {
      assert.equal(apply, null);
      repairs++;
      target.classList.add('hydrated');
      target.setAttribute(motion, '');
      return true;
    },
  } });
  editor.addEventListener('input', () => listenerCalls++);
  const lease = f.store.claimShell(A, 'awc-text-field', () => assert.fail('retained lease removed'));
  lease.markAttached();
  host.classList.remove('hydrated');
  host.removeAttribute(motion);
  node.removeAttribute('data-awc-ready');
  host.insertAdjacentHTML('beforeend', '<template shadowrootmode="open"><input value="incoming"></template>');
  const incoming = host.firstElementChild;

  await f.flush();
  assert.equal(host.shadowRoot, root);
  assert.equal(root.firstChild, editor);
  assert.equal(host.firstElementChild, incoming);
  assert.equal(repairs, 1);
  assert.equal(node.getAttribute('data-awc-ready'), 'attached');
  assert.ok(host.classList.contains('consumer'));
  editor.dispatchEvent(new f.window.Event('input'));
  assert.equal(listenerCalls, 1);

  const records = [];
  const observer = new f.window.MutationObserver(batch => records.push(...batch));
  observer.observe(node, { subtree: true, attributes: true, childList: true });
  f.main.append(f.window.document.createElement('aside'));
  await f.flush();
  assert.deepEqual(records, []);
  assert.equal(repairs, 1);
  observer.disconnect();
  lease.release();
});

test('adopts all qualified Core roots and removes only matching SSR templates in existing roots', async t => {
  const f = await setup(t);
  for (const [index, tag] of ['awc-text-field', 'awc-checkbox', 'awc-select', 'awc-button'].entries()) {
    const node = shell(f, String(index).repeat(32), `<${tag}><template shadowrootmode="open">
      <style sty-id="sc-${tag}">span{color:red}</style><span>SSR</span></template></${tag}>`, tag);
    const host = node.firstElementChild;
    const initialTemplate = host.firstElementChild;
    await f.flush();
    const root = host.shadowRoot;
    assert.ok(root, tag);
    assert.equal(root.querySelector('span').textContent, 'SSR');
    assert.equal(initialTemplate.isConnected, false);
    const original = root.querySelector('span');

    host.insertAdjacentHTML('beforeend', `<template shadowrootmode="open"><style sty-id="sc-${tag}">
      span{color:blue}</style><span>stale</span></template>`);
    await f.flush();
    assert.equal(root.querySelector('span'), original);
    assert.equal(host.querySelector('template'), null);
  }
});

test('leaves duplicate, ambiguous, closed, unrelated, and incompatible markup untouched', async t => {
  const f = await setup(t);
  const ambiguous = shell(f, A, '<awc-text-field><template shadowrootmode="open"></template><template shadowrootmode="open"></template></awc-text-field>').firstElementChild;
  const closed = shell(f, B, '<awc-text-field><template shadowrootmode="open"></template></awc-text-field>').firstElementChild;
  const hiddenRoot = closed.attachShadow({ mode: 'closed' });
  const input = f.window.document.createElement('input');
  hiddenRoot.append(input);
  f.main.insertAdjacentHTML('beforeend', '<awc-text-field><template shadowrootmode="open"></template></awc-text-field>');
  const unrelated = f.main.lastElementChild;
  const duplicate = shell(f, A, '<awc-text-field><template shadowrootmode="open"><input></template></awc-text-field>').firstElementChild;

  await f.flush();
  assert.equal(duplicate.shadowRoot, null);
  assert.equal(f.store.host(A), ambiguous);
  assert.equal(ambiguous.shadowRoot, null);
  assert.equal(ambiguous.children.length, 2);
  assert.equal(closed.children.length, 1);
  assert.equal(hiddenRoot.firstChild, input);
  assert.equal(unrelated.shadowRoot, null);

  f.version('1.2.0');
  const changed = shell(f, 'c'.repeat(32), '<awc-text-field><template shadowrootmode="open"></template></awc-text-field>').firstElementChild;
  await f.flush();
  assert.equal(changed.shadowRoot, null);
  assert.equal(changed.children.length, 1);
});

test('gives an empty successor one retry after the conflicting Shell disconnects in the patch', async t => {
  const f = await setup(t);
  const original = shell(f, A, '<awc-text-field class="hydrated" data-awc-motion-ready></awc-text-field>');
  const host = original.firstChild;
  const root = host.attachShadow({ mode: 'open' });
  const editor = f.window.document.createElement('input');
  editor.value = 'typed draft';
  root.append(editor);
  const lease = f.store.claimShell(A, 'awc-text-field', () => assert.fail('lease was removed'));
  lease.markAttached();
  editor.focus();
  editor.setSelectionRange(1, 4, 'backward');

  const successor = shell(f);
  original.remove();
  await f.flush();
  assert.equal(successor.firstChild, host);
  assert.equal(host.shadowRoot, root);
  assert.equal(root.activeElement, editor);
  assert.equal(editor.value, 'typed draft');
  assert.equal(editor.selectionStart, 1);
  assert.equal(editor.selectionEnd, 4);
  assert.equal(editor.selectionDirection, 'backward');
  assert.equal(successor.getAttribute('data-awc-ready'), 'attached');
  lease.release();
});

test('leaves initial parser streaming to its own readiness path', async t => {
  const f = await setup(t);
  Object.defineProperty(f.window.document, 'readyState', { configurable: true, value: 'loading' });
  const node = shell(f, A, '<awc-text-field><template shadowrootmode="open"><input value="SSR"></template></awc-text-field>');
  const host = node.firstElementChild;
  await f.flush();
  assert.equal(host.shadowRoot, null);
  assert.ok(host.querySelector('template'));

  Object.defineProperty(f.window.document, 'readyState', { configurable: true, value: 'complete' });
  f.main.append(f.window.document.createElement('aside'));
  await f.flush();
  assert.equal(host.shadowRoot, null);
  node.setAttribute('data-awc-ready', 'markup-available');
  await f.flush();
  assert.equal(host.shadowRoot.querySelector('input').value, 'SSR');
});
