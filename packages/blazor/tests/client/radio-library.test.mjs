import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createRadioGroupPeer, installOwnership } = await loadModules(["./client/src/radio-library.ts", "./client/src/ownership.ts"]);
const id = "a".repeat(32);
const channel = "b".repeat(32);
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" });
const member = (key, incarnation = key) => ({ key, data: {
  instance: incarnation.repeat(32), value: "shared", density: 0, required: false, disabled: false,
  softDisabled: false, valueMissingLabel: "", attributes: { id: key },
} });

function fixture(t, gate, deliver = () => null) {
  const { window } = new JSDOM(`<awc-shell data-awc-id="${id}" data-awc-attach="${id}" data-awc-kind="div" data-awc-mode="shell"><div role="radiogroup"></div></awc-shell>`);
  t.after(() => window.close());
  const root = window.document.querySelector("div");
  installOwnership(window, "early");
  let focuses = 0;
  window.customElements.define("awc-radio", class extends window.HTMLElement {
    get checked() { return this.hasAttribute("checked"); }
    set checked(value) { this.toggleAttribute("checked", value); }
    async setFocus() { focuses++; }
    async syncValidityFromGroup() {}
  });

  const options = { scope: window, core: { async applyFirstSnapshot(_host, signal, apply) {
    await gate;
    signal.throwIfAborted();
    apply();
  } } };
  const peer = createRadioGroupPeer(root.parentElement, options);
  const sent = [];
  const endpoint = { async invokeMethodAsync(_method, json) {
    const message = JSON.parse(json);
    sent.push(message);
    return deliver(message);
  } };
  peer.connect(id, channel, endpoint, connected, "server", id);
  const receive = message => peer.receive(id, channel, message);
  const snapshot = (stateVersion, generation, revision, children, selected = null) =>
    receive({ type: "snapshot", stateVersion, generation, revision, presentation: { name: "choices", selected }, children });
  const method = (stateVersion, correlationId, generation, revision, data) =>
    receive({ type: "methodCall", stateVersion, correlationId, name: "setFocus",
      args: [generation, revision, data.key, data.data.instance] });
  return { window, root, peer, options, sent, endpoint, snapshot, method, focuses: () => focuses };
}

test("one peer owns keyed DOM order and ignores the disposal of a different connection", async t => {
  const { window, root, peer, options, snapshot, endpoint } = fixture(t);
  const other = createRadioGroupPeer(root.parentElement, options);
  assert.throws(() => other.connect(id, "c".repeat(32), endpoint, connected, "server", id), /Invalid MdRadioGroup connection/);
  snapshot(2, 1, 1, [member("a"), member("b")], "a");
  await setImmediate();
  const [a, b] = root.children;
  assert.equal(a.checked, true);
  assert.equal(b.checked, false);
  assert.equal(root.hasAttribute("data-awc-radio-ready"), true);

  snapshot(3, 1, 2, [member("b"), member("c"), member("a")], "b");
  await setImmediate();
  assert.equal(root.children[0], b);
  assert.equal(root.children[2], a);
  assert.equal(a.checked, false);
  assert.equal(b.checked, true);
  peer.disconnect(id, "d".repeat(32));
  assert.equal(root.childElementCount, 3);

  root.remove();
  await setImmediate();
  assert.equal(root.childElementCount, 3, "closing a lease retains DOM while removing its handlers");
  assert.equal(window.document.querySelector("md-radio-group"), null);
});

test("consumer class updates preserve Core radio state on the same awc-radio host", async t => {
  const { root, snapshot } = fixture(t);
  snapshot(2, 1, 1, [member("a")], "a");
  await setImmediate();
  const radio = root.firstElementChild;
  assert.equal(radio.localName, "awc-radio");
  radio.classList.add("hydrated", "md-radio", "md-radio--checked");

  const first = member("a");
  first.data.attributes.class = "first md-radio md-radio--checked md-radio--disabled";
  snapshot(3, 1, 2, [first], "a");
  await setImmediate();
  assert.deepEqual([...radio.classList].sort(), ["first", "hydrated", "md-radio", "md-radio--checked"]);

  const second = member("a");
  second.data.attributes.class = "second md-radio--unchecked";
  snapshot(4, 1, 3, [second], "a");
  await setImmediate();
  assert.equal(root.firstElementChild, radio);
  assert.deepEqual([...radio.classList].sort(), ["hydrated", "md-radio", "md-radio--checked", "second"]);
});

test("in-flight methods cannot follow an obsolete generation or a reused key", async t => {
  let open;
  const gate = new Promise(resolve => { open = resolve; });
  const { root, sent, snapshot, method, focuses } = fixture(t, gate);
  const old = member("a");
  const replacement = member("a", "c");
  snapshot(2, 1, 1, [old]);
  method(3, 1, 1, 1, old);
  const retired = root.firstElementChild;
  snapshot(4, 2, 2, [replacement]);
  open();
  await setImmediate();
  assert.equal(retired.isConnected, false);
  assert.equal(focuses(), 0);
  assert.deepEqual(sent, [{ type: "methodResult", correlationId: 1, status: "notReady" }]);

  method(5, 2, 2, 2, replacement);
  await setImmediate();
  assert.equal(focuses(), 1);
  assert.deepEqual(sent.at(-1), { type: "methodResult", correlationId: 2, status: "ok", result: null });
});

test("native reset reports once per group, without a change command or stale default", async t => {
  const { root, window, sent, snapshot } = fixture(t);
  const a = member("a"), b = member("b");
  snapshot(2, 1, 1, [a, b], "a");
  await setImmediate();
  const reset = radio => radio.dispatchEvent(new window.CustomEvent("awc-form-lifecycle", { detail: { source: "formReset" } }));
  for (const radio of root.children) reset(radio);
  await setImmediate();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].name, "radioReset");
  assert.equal(sent[0].childKey, "a");
  assert.equal(sent[0].payload.instance, a.data.instance);

  snapshot(3, 2, 2, [member("a", "c"), b], "b");
  await setImmediate();
  for (const radio of root.children) reset(radio);
  await setImmediate();
  assert.equal(sent.length, 2);
  assert.equal(sent[1].name, "radioReset");
  assert.ok(!("childKey" in sent[1]));
  assert.equal(sent[1].payload.generation, 2);
  assert.ok([...root.children].every(radio => !radio.checked));
});

test("selection commands wait in browser order without reissuing a held command", async t => {
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const { root, window, sent, snapshot } = fixture(t, undefined, message =>
    message.type === "command" && message.payload.sequence === 1 ? held : null);
  snapshot(2, 1, 1, [member("a"), member("b")]);
  await setImmediate();

  for (const radio of root.children) {
    radio.checked = true;
    radio.dispatchEvent(new window.CustomEvent("mdChange"));
  }
  await setImmediate();
  assert.deepEqual(sent.map(message => message.childKey), ["a"]);
  release(null);
  await setImmediate();
  assert.deepEqual(sent.map(message => [message.childKey, message.payload.sequence]), [["a", 1], ["b", 2]]);
});


for (const consumerInert of [false, true]) test(`prerender group survives delayed peer/Core, keyed adoption and rehome (consumer inert ${consumerInert})`, async t => {
  const { window } = new JSDOM(`<awc-shell data-awc-id="${id}" data-awc-kind="div" data-awc-mode="shell" data-awc-restore="server:5000">
    <div role="radiogroup" data-awc-catalog-pending inert="${consumerInert ? '' : 'awc-catalog'}">
      <awc-radio data-awc-child-key="a" checked data-awc-catalog-pending inert="awc-catalog"></awc-radio>
      <span data-awc-catalog-status role="status">Loading</span>
      <awc-radio data-awc-child-key="b" data-awc-catalog-pending inert="${consumerInert ? '' : 'awc-catalog'}"></awc-radio>
      <span data-awc-catalog-status role="status">Loading</span>
    </div><span data-awc-catalog-status role="status">Loading group</span></awc-shell>`);
  t.after(() => window.close());
  const store = installOwnership(window, "early");
  const originalShell = window.document.querySelector('awc-shell');
  const root = originalShell.querySelector('div');
  const [a, b] = root.querySelectorAll('awc-radio');
  let releaseCore;
  const gate = new Promise(resolve => { releaseCore = resolve; });
  window.customElements.define('awc-radio', class extends window.HTMLElement {
    get checked() { return this.hasAttribute('checked'); }
    set checked(value) { this.toggleAttribute('checked', value); }
    async syncValidityFromGroup() {}
  });
  const replacement = () => {
    const shell = window.document.createElement('awc-shell');
    for (const [name, value] of Object.entries({ 'data-awc-id': id, 'data-awc-kind': 'div', 'data-awc-mode': 'shell', 'data-awc-attach': id })) shell.setAttribute(name, value);
    return shell;
  };
  const interactive = replacement();
  originalShell.replaceWith(interactive);
  assert.equal(interactive.querySelector('div'), root, 'synchronous transfer before library import');
  await setImmediate();
  assert.equal(root.querySelectorAll('awc-radio').length, 2);
  assert.equal(root.querySelector('awc-radio'), a);
  assert.equal(a.checked, true);
  assert.equal(root.hasAttribute('inert'), true);
  const options = { scope: window, core: { async applyFirstSnapshot(node, signal, apply) {
    assert.equal(node.hasAttribute('data-awc-catalog-pending'), false, 'group owns nested readiness');
    await gate; signal.throwIfAborted(); apply();
  } } };
  const peer = createRadioGroupPeer(interactive, options);
  const sent = [];
  const endpoint = { async invokeMethodAsync(_method, json) { sent.push(JSON.parse(json)); return null; } };
  peer.present(consumerInert ? { inert: '', 'aria-label': 'Choices' } : { 'aria-label': 'Choices' });
  assert.equal(peer.connect(id, channel, endpoint, connected, 'server', id), 'connected');
  const children = [member('a', 'c'), member('b', 'd')]; // fresh managed declaration instances
  if (consumerInert) children[1].data.attributes.inert = '';
  peer.receive(id, channel, { type: 'snapshot', stateVersion: 2, generation: 1, revision: 1,
    presentation: { name: 'choices', selected: 'a' }, children });
  assert.deepEqual([...root.querySelectorAll('awc-radio')], [a, b]);
  a.dispatchEvent(new window.CustomEvent('mdChange'));
  assert.equal(sent.length, 0, 'commands stay gated before Core/listeners are ready');
  releaseCore(); await setImmediate();
  assert.equal(root.hasAttribute('data-awc-radio-ready'), true);
  assert.equal(root.hasAttribute('inert'), consumerInert);
  assert.equal(a.hasAttribute('inert'), false);
  assert.equal(b.hasAttribute('inert'), consumerInert);
  assert.equal(root.querySelectorAll('[data-awc-catalog-status]').length, 0);
  assert.equal(interactive.querySelectorAll('[data-awc-catalog-status]').length, 0);
  assert.equal(root.hasAttribute('data-awc-catalog-pending'), false);
  b.checked = true;
  b.dispatchEvent(new window.CustomEvent('mdChange'));
  await setImmediate();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].childKey, 'b');
  assert.equal(sent[0].payload.instance, children[1].data.instance);
  const rehomed = replacement();
  interactive.replaceWith(rehomed);
  await setImmediate();
  assert.equal(rehomed.querySelector('div'), root);
  assert.deepEqual([...root.querySelectorAll('awc-radio')], [a, b]);
  b.dispatchEvent(new window.CustomEvent('mdChange'));
  await setImmediate();
  assert.equal(sent.length, 2, 'lease follows the group without duplicate listeners');
  const next = createRadioGroupPeer(rehomed, options);
  next.present({});
  next.connect(id, 'e'.repeat(32), endpoint, connected, 'server', id);
  next.receive(id, 'e'.repeat(32), { type: 'snapshot', stateVersion: 2, generation: 1, revision: 1,
    presentation: { name: 'choices', selected: 'a' }, children: [member('a'), member('b')] });
  await setImmediate();
  assert.deepEqual([...root.querySelectorAll('awc-radio')], [a, b]);
  assert.equal(root.hasAttribute('inert'), false, 'new consumer snapshot removes old group inert');
  assert.equal(b.hasAttribute('inert'), false, 'new consumer snapshot removes old member inert');
  peer.close(); // Delayed disposal of the old managed component cannot close its successor.
  assert.equal(root.hasAttribute('data-awc-radio-ready'), true);
  b.checked = true; b.dispatchEvent(new window.CustomEvent('mdChange'));
  await setImmediate();
  assert.equal(sent.length, 3, 'replacement peer forwards exactly once');
  assert.equal(sent[2].payload.instance, member('b').data.instance);
  rehomed.remove();
  await new Promise(resolve => window.setTimeout(resolve, 5));
  b.checked = true; b.dispatchEvent(new window.CustomEvent('mdChange'));
  await setImmediate();
  assert.equal(sent.length, 3, 'permanent removal disconnects the replacement peer');
  assert.equal(store.controlIds().length, 0);
  next.close();
});


for (const removal of ['root', 'shell']) test(`failed native group retains its unique owned host and cleans up on ${removal} removal`, async t => {
  let rejectCore;
  const gate = new Promise((_resolve, reject) => { rejectCore = reject; });
  const { window, root, snapshot } = fixture(t, gate);
  const shell = root.parentElement;
  const store = installOwnership(window, "early");
  snapshot(2, 1, 1, [member("a"), member("b")], "a");
  const originals = [...root.children];
  rejectCore(new Error("Core entry returned 404"));
  await setImmediate();
  const failure = window.document.querySelector('[data-awc-startup-failure]');
  assert.ok(failure, "failure must survive the ownership MutationObserver");
  assert.equal(failure, shell.nextElementSibling, "native-group alert lives beside the shell");
  assert.equal(failure.getAttribute('role'), 'alert');
  assert.equal(failure.querySelector('button').textContent, 'Retry');
  assert.equal(store.host(id), root, "alert insertion must not retire or replace the original host");
  assert.deepEqual([...shell.children].filter(node => node.localName === 'div'), [root]);
  assert.deepEqual([...root.children], originals);
  assert.equal(root.hasAttribute('inert'), true);
  assert.equal(root.hasAttribute('data-awc-radio-failed'), true);
  snapshot(3, 1, 2, [member("b"), member("a")], "b");
  await setImmediate();
  assert.equal(window.document.querySelectorAll('[data-awc-startup-failure]').length, 1);
  assert.equal(window.document.querySelector('[data-awc-startup-failure]'), failure);
  assert.deepEqual([...root.children], [originals[1], originals[0]]);
  (removal === 'root' ? root : shell).remove();
  // Ownership defers whole-shell disposal by one timer task to allow rehome.
  if (removal === 'shell') await new Promise(resolve => window.setTimeout(resolve, 0));
  await setImmediate();
  assert.equal(window.document.querySelector('[data-awc-startup-failure]'), null);
  assert.equal(store.host(id), undefined);
  assert.equal(root.hasAttribute('data-awc-radio-failed'), false);
  assert.equal(root.hasAttribute('inert'), false, "removed roots must release only their temporary guards");
});

test("failed native group still rejects an ambiguous div host inside its shell", async t => {
  let rejectCore;
  const gate = new Promise((_resolve, reject) => { rejectCore = reject; });
  const { window, root, snapshot } = fixture(t, gate);
  const shell = root.parentElement;
  const store = installOwnership(window, "early");
  snapshot(2, 1, 1, [member("a")], "a");
  rejectCore(new Error("Core entry returned 404"));
  await setImmediate();
  assert.equal(store.host(id), root);
  assert.ok(window.document.querySelector('[data-awc-startup-failure]'));
  const foreign = window.document.createElement('div');
  // Even an alert-looking div inside the shell is not an allowed second host.
  foreign.setAttribute('data-awc-startup-failure', '');
  shell.append(foreign);
  await setImmediate();
  assert.equal(store.host(id), undefined, "ownership must not choose a host from multiple matching divs");
  assert.equal(root.hasAttribute('data-awc-radio-failed'), false);
  assert.equal(root.hasAttribute('inert'), true, "retained connected DOM remains guarded after retirement");
  assert.equal(foreign.parentElement, shell, "cleanup must not remove unrelated alert-looking DOM");
  assert.equal(window.document.querySelectorAll('[data-awc-startup-failure]').length, 1);
});
