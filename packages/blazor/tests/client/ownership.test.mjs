import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { loadModules, readFixture } from './support/bundle.mjs';
const { installOwnership, diagnostics } = await loadModules(['./client/src/ownership.ts', './client/src/generated/diagnostics.ts']);
const A = 'a'.repeat(32), B = 'b'.repeat(32);
const key = Symbol.for('awc.blazor.ownership');
function fixture(t, html = '') {
  const dom = new JSDOM(html, { url: 'https://h/app/' });
  t.after(() => dom.window.close());
  const errors = [], warnings = [];
  dom.window.console.error = e => errors.push(e);
  dom.window.console.warn = e => warnings.push(e);
  return { window: dom.window, errors, warnings };
}
function markup(id = A, children = '<awc-text-field></awc-text-field>') {
  return `<awc-shell data-awc-id="${id}" data-awc-kind="awc-text-field">${children}</awc-shell>`;
}
function shell(window, id = A, children = '') {
  const template = window.document.createElement('template'); template.innerHTML = markup(id, children);
  const node = template.content.firstElementChild; window.document.body.append(node); return node;
}
const expiry = window => new Promise(resolve => window.setTimeout(resolve, 15));

test('install retains each host synchronously and both entry orders reuse the verifiable pair', t => {
  for (const order of [['early', 'initializer'], ['initializer', 'early']]) {
    const { window } = fixture(t, markup(A) + markup(B));
    let definitions = 0; const define = window.customElements.define.bind(window.customElements);
    window.customElements.define = (...args) => { definitions++; define(...args); };
    const first = installOwnership(window, order[0]);
    assert.equal(first, installOwnership(window, order[1]));
    assert.equal(first.installedBy, order[0]); assert.equal(definitions, 1);
    assert.deepEqual(first.controlIds(), [A, B]);
    assert.equal(first.host(A), window.document.querySelector('awc-text-field'));
    assert.equal(first.shellConstructor, window.customElements.get('awc-shell'));
    assert.equal(first.shellConstructor[Symbol.for('awc.blazor.shell')], readFixture('catalog.json').protocol);
    assert.equal(Object.getOwnPropertyDescriptor(window, key).writable, false);
    assert.equal(Object.getOwnPropertyDescriptor(first, 'shellConstructor').writable, false);
  }
});
test('activation retains whole child list, host identity and shadow root through the task', async t => {
  const { window } = fixture(t, markup(A, 'before<label>Label</label><awc-text-field></awc-text-field><!--after-->'));
  const store = installOwnership(window, 'early'); const host = store.host(A); const shadow = host.attachShadow({ mode: 'open' });
  const old = host.parentElement; const nodes = [...old.childNodes]; old.remove();
  await Promise.resolve(); assert.equal(store.host(A), host);
  const next = shell(window); await expiry(window);
  assert.equal(store.host(A), host); assert.equal(host.shadowRoot, shadow); assert.deepEqual([...next.childNodes], nodes);
});
test('a replacement with its own host takes ownership without moving the old one', t => {
  const { window } = fixture(t, markup()); const store = installOwnership(window, 'early');
  const old = store.host(A); old.parentElement.remove(); const next = shell(window, A, '<awc-text-field></awc-text-field>');
  assert.equal(store.host(A), next.firstElementChild); assert.notEqual(store.host(A), old); assert.notEqual(old.parentElement, next);
});
test('unclaimed removal expires after the task', async t => {
  const { window } = fixture(t, markup()); const store = installOwnership(window, 'early'); store.host(A).parentElement.remove();
  await expiry(window); assert.equal(store.host(A), undefined); assert.deepEqual(store.controlIds(), []);
});
test('invalid identities and absent, ambiguous or mismatched hosts retain nothing', t => {
  for (const [id, child, reports] of [['bad', '<awc-text-field></awc-text-field>', 0], [A, '', 1], [A, '<awc-checkbox></awc-checkbox>', 1], [A, '<awc-text-field></awc-text-field><awc-text-field></awc-text-field>', 1]]) {
    const { window, errors } = fixture(t, markup(id, child)); const store = installOwnership(window, 'early');
    assert.deepEqual(store.controlIds(), []); assert.equal(errors.length, reports);
  }
});
test('duplicate reports once per Shell and moves nothing', t => {
  const { window, errors } = fixture(t, markup()); const store = installOwnership(window, 'early'); const host = store.host(A);
  const duplicate = shell(window); duplicate.remove(); window.document.body.append(duplicate);
  assert.equal(store.host(A), host); assert.equal(duplicate.childNodes.length, 0);
  assert.equal(errors.length, 1); assert.match(errors[0], new RegExp(diagnostics.duplicateControlIdentity.id));
});
test('foreign constructor, malformed store and mismatched pair are untouched conflicts', t => {
  for (const variant of ['constructor', 'malformed', 'pair', 'version']) {
    const { window, errors } = fixture(t); let calls = 0;
    if (variant === 'constructor') window.customElements.define('awc-shell', class extends window.HTMLElement {});
    else if (variant === 'pair') {
      const foreign = { ...installOwnership(window, 'early'), shellConstructor: class extends window.HTMLElement {} };
      // Use another window: the real store itself is deliberately non-replaceable.
      const second = fixture(t);
      class DifferentShell extends second.window.HTMLElement {}
      Object.defineProperty(DifferentShell, Symbol.for('awc.blazor.shell'), { value: 1 });
      second.window.customElements.define('awc-shell', DifferentShell);
      Object.defineProperty(second.window, key, { value: foreign });
      assert.equal(installOwnership(second.window, 'initializer', [{ name: 'x', install() { calls++; } }]), undefined);
      assert.equal(second.window[key], foreign); assert.equal(calls, 0); continue;
    } else Object.defineProperty(window, key, { value: Object.freeze({ version: variant === 'version' ? 2 : 1, installed: true }) });
    const previous = window[key]; const constructor = window.customElements.get('awc-shell');
    assert.equal(installOwnership(window, 'early', [{ name: 'x', install() { calls++; } }]), undefined);
    installOwnership(window, 'initializer');
    assert.equal(window[key], previous); assert.equal(window.customElements.get('awc-shell'), constructor);
    assert.equal(calls, 0); assert.equal(errors.length, 1);
  }
});
test('features run once by name across units, continuing after a throw', t => {
  const { window, errors } = fixture(t); const calls = [];
  const features = [{ name: 'x', install() { calls.push('x'); throw Error('x'); } }, { name: 'y', install() { calls.push('y'); } }];
  installOwnership(window, 'early', features); installOwnership(window, 'initializer', features);
  assert.deepEqual(calls, ['x', 'y']); assert.equal(errors.length, 1);
});
test('reporter logs all reports, buffers first 32, drains, and validates arguments', t => {
  const { window, errors, warnings } = fixture(t); const store = installOwnership(window, 'early');
  for (let i = 0; i < 33; i++) store.report(i % 2 ? diagnostics.ownershipConflict : diagnostics.coreRegistrationVersionMismatch, i % 2 ? [] : ['1.0.0', '1.1.0']);
  assert.equal(errors.length + warnings.length, 33); assert.equal(store.takeDiagnostics().length, 32); assert.deepEqual(store.takeDiagnostics(), []);
  assert.throws(() => store.report(diagnostics.coreModuleUnavailable, ['bad tag', '1.0.0']), TypeError);
  assert.throws(() => store.report(diagnostics.ownershipConflict, ['extra']), TypeError);
});
test('synchronous A to B rekey allows an immediate new A; invalid and occupied rekeys release A', t => {
  for (const destination of [B, 'invalid', 'occupied']) {
    const { window } = fixture(t, markup() + (destination === 'occupied' ? markup(B) : ''));
    const store = installOwnership(window, 'early'); const old = store.host(A); const occupied = store.host(B);
    old.parentElement.setAttribute('data-awc-id', destination === 'occupied' ? B : destination);
    assert.equal(store.host(A), undefined);
    const next = shell(window, A, '<awc-text-field></awc-text-field>'); assert.equal(store.host(A), next.firstElementChild);
    if (destination === B) assert.equal(store.host(B), old);
    if (destination === 'occupied') assert.equal(store.host(B), occupied);
  }
});
test('disconnect, reconnect and rekey before expiry cannot delete a replacement', async t => {
  const { window } = fixture(t, markup()); const store = installOwnership(window, 'early'); const host = store.host(A); const node = host.parentElement;
  node.remove(); window.document.body.append(node); node.setAttribute('data-awc-id', B); const replacement = shell(window, A, '<awc-text-field></awc-text-field>');
  await expiry(window); assert.equal(store.host(B), host); assert.equal(store.host(A), replacement.firstElementChild);
});
test('multiple holds extend retention, and a later-task replacement receives all children', async t => {
  const { window } = fixture(t, markup(A, '<label>Label</label><awc-text-field></awc-text-field>text'));
  const store = installOwnership(window, 'early'); const host = store.host(A); const nodes = [...host.parentElement.childNodes];
  const one = store.hold(A), two = store.hold(A); host.parentElement.remove(); await expiry(window);
  one(); one(); assert.equal(store.host(A), host);
  const next = shell(window); two(); assert.equal(store.host(A), host); assert.deepEqual([...next.childNodes], nodes);
});
test('closing the last unclaimed hold releases the entry; absent holds are no-ops', async t => {
  const { window } = fixture(t, markup()); const store = installOwnership(window, 'early'); const release = store.hold(A);
  store.hold(B)(); store.host(A).parentElement.remove(); await expiry(window); release(); assert.equal(store.host(A), undefined);
});
test('held disconnected rekey invalidates every old hold and cannot let A steal B children', async t => {
  const { window } = fixture(t, markup(A, '<label>Label</label><awc-text-field></awc-text-field>text'));
  const store = installOwnership(window, 'early'); const host = store.host(A); const node = host.parentElement; const nodes = [...node.childNodes];
  const one = store.hold(A), two = store.hold(A); node.remove(); node.setAttribute('data-awc-id', B); window.document.body.append(node);
  const empty = shell(window); one(); two(); await expiry(window);
  assert.equal(store.host(A), undefined); assert.equal(empty.childNodes.length, 0); assert.equal(store.host(B), host); assert.deepEqual([...node.childNodes], nodes);
});

test('a retained host rekeying its destination during append cannot register the old identity', t => {
  const { window } = fixture(t, markup()); let rekey = false;
  window.customElements.define('awc-text-field', class extends window.HTMLElement {
    connectedCallback() { if (rekey) this.parentElement.setAttribute('data-awc-id', B); }
  });
  const store = installOwnership(window, 'early'); const host = store.host(A);
  host.parentElement.remove(); rekey = true; const destination = shell(window);
  assert.equal(destination.getAttribute('data-awc-id'), B);
  assert.equal(store.host(A), undefined); assert.equal(store.host(B), host);
  assert.deepEqual(store.controlIds(), [B]); assert.equal(host.parentElement, destination);
});
test('an emptied or mismatched reconnect cannot retain its previous detached host', t => {
  for (const replacement of ['', '<awc-checkbox></awc-checkbox>']) {
    const { window } = fixture(t, markup()); const store = installOwnership(window, 'early');
    const host = store.host(A), node = host.parentElement; node.remove(); node.innerHTML = replacement;
    window.document.body.append(node);
    assert.equal(store.host(A), undefined); assert.deepEqual(store.controlIds(), []);
    assert.equal(host.parentElement, null); assert.equal(node.innerHTML, replacement);
  }
});
test('an empty new Shell cannot adopt a host detached from its retained source Shell', t => {
  const { window } = fixture(t, markup()); const store = installOwnership(window, 'early');
  const host = store.host(A); host.parentElement.remove(); host.remove(); const destination = shell(window);
  assert.equal(store.host(A), undefined); assert.equal(destination.childNodes.length, 0); assert.equal(host.parentElement, null);
});
test('foreign null ownership slots are preserved and reported once regardless of configurability', t => {
  for (const configurable of [false, true]) {
    const { window, errors } = fixture(t); let features = 0;
    Object.defineProperty(window, key, { value: null, configurable }); const descriptor = Object.getOwnPropertyDescriptor(window, key);
    for (const entry of ['early', 'initializer']) assert.equal(installOwnership(window, entry, [{ name: 'x', install() { features++; } }]), undefined);
    assert.deepEqual(Object.getOwnPropertyDescriptor(window, key), descriptor);
    assert.equal(window.customElements.get('awc-shell'), undefined); assert.equal(features, 0);
    assert.equal(errors.length, 1); assert.match(errors[0], new RegExp(diagnostics.ownershipConflict.id));
  }
});

test('the destination reservation prevents a reentrant competing A from stealing ownership', t => {
  const { window, errors } = fixture(t, markup()); let duringTransfer = false, competitor;
  window.customElements.define('awc-text-field', class extends window.HTMLElement {
    connectedCallback() {
      if (duringTransfer) {
        duringTransfer = false;
        competitor = shell(window, A, '<awc-text-field></awc-text-field>');
      }
    }
  });
  const store = installOwnership(window, 'early'); const host = store.host(A); host.parentElement.remove();
  duringTransfer = true; const destination = shell(window);
  assert.equal(store.host(A), host); assert.equal(host.parentElement, destination);
  assert.notEqual(competitor.firstElementChild, host); assert.equal(competitor.children.length, 1);
  assert.equal(errors.length, 1); assert.match(errors[0], new RegExp(diagnostics.duplicateControlIdentity.id));
});
test('a destination removed during append retains its full list for a same-task microtask claimant', async t => {
  const { window } = fixture(t, markup(A, 'before<label>Label</label><awc-text-field></awc-text-field><!--after-->'));
  let duringTransfer = false, claimant;
  window.customElements.define('awc-text-field', class extends window.HTMLElement {
    connectedCallback() {
      if (duringTransfer) {
        duringTransfer = false;
        this.parentElement.remove();
        window.queueMicrotask(() => { claimant = shell(window); });
      }
    }
  });
  const store = installOwnership(window, 'early'); const host = store.host(A); const original = host.parentElement;
  const nodes = [...original.childNodes]; original.remove(); duringTransfer = true;
  const destination = shell(window); assert.equal(destination.isConnected, false);
  assert.equal(store.host(A), host);
  await Promise.resolve();
  assert.equal(store.host(A), host); assert.equal(host.parentElement, claimant); assert.deepEqual([...claimant.childNodes], nodes);
  await expiry(window); assert.equal(store.host(A), host);
});

test('an eligible empty Shell creates one host only when claimed', async t => {
  const { window } = fixture(t, `<awc-shell data-awc-id="${A}" data-awc-kind="awc-text-field" data-awc-mode="shell"></awc-shell>`);
  const store = installOwnership(window, 'early');
  assert.deepEqual(store.controlIds(), [A]);
  const node = window.document.querySelector('awc-shell');
  assert.equal(node.firstChild, null);
  const first = store.claimShell(A, 'awc-text-field', () => assert.fail('lease was released'));
  assert.equal(first.host, node.firstElementChild);
  assert.equal(node.getAttribute('data-awc-ready'), 'mounting');
  assert.equal(store.claimShell(A, 'awc-text-field', () => {}), undefined);
  first.release();
  const second = store.claimShell(A, 'awc-text-field', () => {});
  assert.equal(second.host, first.host);
  second.markAttached();
  assert.equal(node.getAttribute('data-awc-ready'), 'mounting');
  second.host.setAttribute('data-awc-motion-ready', '');
  await Promise.resolve();
  assert.equal(node.getAttribute('data-awc-ready'), 'attached');
  assert.equal(node.children.length, 1);
});

test('an SSR lease follows the same host across a held Shell move and ends when the child is removed', async t => {
  const { window } = fixture(t, markup(A, '<label>Label</label><awc-text-field></awc-text-field>'));
  const store = installOwnership(window, 'early');
  let removals = 0;
  const lease = store.claimShell(A, 'awc-text-field', () => removals++);
  const original = lease.host.parentElement;
  const shadow = lease.host.attachShadow({ mode: 'open' });
  const nodes = [...original.childNodes];
  const releaseHold = store.hold(A);
  original.remove();
  await expiry(window);
  const next = shell(window);
  releaseHold();
  lease.markAttached();
  assert.deepEqual([...next.childNodes], nodes);
  assert.equal(lease.host.shadowRoot, shadow);
  assert.equal(removals, 0);
  assert.equal(next.getAttribute('data-awc-ready'), 'attached');
  lease.host.remove();
  await expiry(window);
  lease.release();
  assert.equal(removals, 1);
  assert.equal(next.hasAttribute('data-awc-ready'), false);
});

test('early ownership restores only the retained focused editor and its backward selection', async t => {
  const { window } = fixture(t, markup() + '<button>Elsewhere</button>');
  const store = installOwnership(window, 'early');
  const host = store.host(A);
  const root = host.attachShadow({ mode: 'open' });
  const input = window.document.createElement('input');
  input.value = 'initial value';
  root.append(input);
  input.focus();
  input.setSelectionRange(2, 7, 'backward');
  assert.equal(root.activeElement, input);

  const releaseHold = store.hold(A);
  host.parentElement.remove();
  await expiry(window);
  const next = shell(window);
  input.setSelectionRange(0, 0);
  const lease = store.claimShell(A, 'awc-text-field', () => {});
  assert.equal(lease.host, host);
  lease.markAttached();
  releaseHold();
  assert.equal(next.firstElementChild, host);
  assert.equal(root.activeElement, input);
  assert.deepEqual([input.selectionStart, input.selectionEnd, input.selectionDirection], [2, 7, 'backward']);
  lease.release();

  const nextHold = store.hold(A);
  next.remove();
  const elsewhere = window.document.querySelector('button');
  elsewhere.focus();
  await expiry(window);
  shell(window);
  store.claimShell(A, 'awc-text-field', () => {}).markAttached();
  nextHold();
  assert.equal(window.document.activeElement, elsewhere);
  assert.equal(root.activeElement, null);
});

test('early installation seeds an already focused declarative editor and its collapsed caret', t => {
  const { window } = fixture(t, markup());
  const host = window.document.querySelector('awc-text-field');
  const root = host.attachShadow({ mode: 'open' });
  const input = window.document.createElement('input');
  input.value = 'existing draft';
  root.append(input);
  input.focus();
  input.setSelectionRange(5, 5);

  const store = installOwnership(window, 'early');
  host.parentElement.remove();
  shell(window);
  input.setSelectionRange(0, 0);
  store.claimShell(A, 'awc-text-field', () => {}).markAttached();

  assert.equal(root.activeElement, input);
  assert.deepEqual([input.selectionStart, input.selectionEnd], [5, 5]);
});

function restoreShell(window, id, hint, { host = true, attach } = {}) {
  const node = window.document.createElement('awc-shell');
  node.setAttribute('data-awc-id', id);
  node.setAttribute('data-awc-kind', 'awc-text-field');
  node.setAttribute('data-awc-mode', 'shell');
  node.setAttribute('data-awc-restore', hint);
  if (attach) node.setAttribute('data-awc-attach', attach);
  if (host) node.append(window.document.createElement('awc-text-field'));
  window.document.body.append(node);
  return node;
}

test('an explicit restore hold survives task expiry and ignores the other runtime', async t => {
  const { window } = fixture(t);
  const store = installOwnership(window, 'early');
  const original = restoreShell(window, A, 'server:1000');
  const stream = restoreShell(window, B, 'server:1000', { host: false });
  const streamedHost = window.document.createElement('awc-text-field');
  stream.append(streamedHost);
  const host = original.firstElementChild;
  store.releaseRestoreWindow('webAssembly', [A, B]);
  original.remove();
  stream.remove();
  await expiry(window);
  assert.equal(store.host(A), host);
  assert.equal(store.host(B), streamedHost);
  assert.throws(() => store.releaseRestoreWindow('server', [A, 'invalid-id']), TypeError);
  assert.equal(store.host(A), host);
  assert.throws(() => store.releaseRestoreWindow('server', [A, A]), TypeError);
  store.releaseRestoreWindow('server', [A, B]);
  store.releaseRestoreWindow('server', [A, B]);
  assert.deepEqual(store.controlIds(), []);
});

test('a release before streamed markup is remembered, and a timeout releases only the automatic hold', async t => {
  const { window } = fixture(t);
  const store = installOwnership(window, 'early');
  store.releaseRestoreWindow('server', [A]);
  const late = restoreShell(window, A, 'server:1000');
  const capped = restoreShell(window, B, 'server:30');
  const manual = store.hold(B);
  late.remove();
  capped.remove();
  await new Promise(resolve => window.setTimeout(resolve, 75));
  assert.equal(store.host(A), undefined);
  assert.equal(store.host(B), capped.firstElementChild);
  manual();
  assert.equal(store.host(B), undefined);
});

test('an unclaimed Auto hold survives the first runtime close; actual attachment binds the runtime', async t => {
  const { window } = fixture(t);
  const store = installOwnership(window, 'early');
  const a = restoreShell(window, A, 'auto:1000');
  const b = restoreShell(window, B, 'auto:1000');
  store.releaseRestoreWindow('server', [A, B]);
  const attachment = 'c'.repeat(32);
  b.setAttribute('data-awc-attach', attachment);
  store.bindRestoreRuntime(B, 'd'.repeat(32), 'server'); // Stale locator.
  store.bindRestoreRuntime(B, attachment, 'webAssembly');
  a.remove();
  b.remove();
  await expiry(window);
  assert.equal(store.host(A), a.firstElementChild);
  assert.equal(store.host(B), b.firstElementChild);
  store.releaseRestoreWindow('webAssembly', [A, B]);
  assert.deepEqual(store.controlIds(), []);
});

test('a retired restore generation cannot hold a replacement or release its manual hold', async t => {
  const { window } = fixture(t);
  const store = installOwnership(window, 'early');
  const original = restoreShell(window, A, 'server:1000');
  original.remove();
  await expiry(window);
  const destination = restoreShell(window, A, 'server:1000', { host: false });
  const manual = store.hold(A);
  store.releaseRestoreWindow('server', [A]);
  destination.remove();
  await expiry(window);
  assert.equal(store.host(A), destination.firstElementChild);
  manual();
  assert.equal(store.host(A), undefined);
  const recycled = restoreShell(window, A, 'server:1000');
  recycled.remove();
  await expiry(window);
  assert.equal(store.host(A), undefined);
});

test('restore hints require prerender, a known runtime and a bounded whole-millisecond ceiling', async t => {
  const { window } = fixture(t);
  const store = installOwnership(window, 'early');
  for (const [index, hint] of ['wasm:5000', 'server:0', 'auto:2147483648', 'server:50\n', 'webAssembly:1000'].entries()) {
    const id = String(index).repeat(32);
    const node = restoreShell(window, id, hint, { attach: index === 4 ? 'd'.repeat(32) : undefined });
    node.remove();
  }
  await expiry(window);
  assert.deepEqual(store.controlIds(), []);
});

test('an in-place Auto attachment consumes a close already sent by its chosen runtime', async t => {
  const { window } = fixture(t);
  const store = installOwnership(window, 'early');
  const original = restoreShell(window, A, 'auto:1000');
  const attachment = 'e'.repeat(32);
  store.releaseRestoreWindow('server', [A]);
  original.setAttribute('data-awc-attach', attachment);
  store.bindRestoreRuntime(A, attachment, 'server');
  original.remove();
  await expiry(window);
  assert.equal(store.host(A), undefined);
});

test('unknown release tombstones are bounded and repeating an ID never refreshes its position', async t => {
  const { window } = fixture(t);
  const store = installOwnership(window, 'early');
  store.releaseRestoreWindow('server', [A]);
  const firstBatch = Array.from({ length: 512 }, (_, index) => index.toString(16).padStart(32, '0'));
  const secondBatch = Array.from({ length: 512 }, (_, index) => (index + 512).toString(16).padStart(32, '0'));
  store.releaseRestoreWindow('server', firstBatch);
  for (let repeat = 0; repeat < 4; repeat++) store.releaseRestoreWindow('server', firstBatch);
  store.releaseRestoreWindow('server', secondBatch);
  const evicted = restoreShell(window, A, 'server:1000');
  const stillKnownId = secondBatch.at(-1);
  const stillKnown = restoreShell(window, stillKnownId, 'server:1000');
  evicted.remove();
  stillKnown.remove();
  await expiry(window);
  assert.equal(store.host(A), evicted.firstElementChild);
  assert.equal(store.host(stillKnownId), undefined);
});

test('enhanced navigation forgets late notices without losing active Auto release bits', async t => {
  const { window } = fixture(t);
  const store = installOwnership(window, 'early');
  const active = restoreShell(window, A, 'auto:1000');
  store.releaseRestoreWindow('server', [A, B]);
  store.clearRestoreHistory();
  const late = restoreShell(window, B, 'server:1000');
  active.remove();
  late.remove();
  await expiry(window);
  store.releaseRestoreWindow('webAssembly', [A]);
  assert.equal(store.host(A), undefined);
  assert.equal(store.host(B), late.firstElementChild);
});

test('automatic detached retention is capped to the two runtime identity maps', async t => {
  const { window } = fixture(t);
  const store = installOwnership(window, 'early');
  const ids = Array.from({ length: 1025 }, (_, index) => index.toString(16).padStart(32, '0'));
  // Keep the entire batch live while measuring capacity. The expiry tests cover shorter windows.
  for (const id of ids) restoreShell(window, id, 'server:120000').remove();
  await expiry(window);
  assert.equal(store.controlIds().length, 1024);
  assert.equal(store.host(ids.at(-1)), undefined);
  store.releaseRestoreWindow('server', ids.slice(0, 512));
  store.releaseRestoreWindow('server', ids.slice(512, 1024));
  assert.deepEqual(store.controlIds(), []);
});
