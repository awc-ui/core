import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createChipLibrary, metadata } = await loadModules([
  "./client/src/action-library.ts", "./client/src/generated/metadata.ts",
]);
const tag = "awc-chip";
const control = "a".repeat(32);
const connection = "b".repeat(32);
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" });

function fixture(t, { duringSnapshot, deliver } = {}) {
  const { window } = new JSDOM('<awc-shell><awc-chip></awc-chip></awc-shell>', { url: "https://example.test/" });
  t.after(() => window.close());
  class Chip extends window.HTMLElement {
    disabled = false;
    softDisabled = false;
    removable;
    selectable;
    selected = false;
    variant = "assist";
  }
  window.customElements.define(tag, Chip);
  const host = window.document.querySelector(tag);
  const shadow = host.attachShadow({ mode: "open" });
  const commands = [];
  let attached = false;
  const module = createChipLibrary({
    scope: window,
    console: { warn() {}, error() {}, info() {}, debug() {} },
    ownership: {
      claim() { return { host, markAttached() { attached = true; }, release() {} }; },
    },
    core: {
      async applyFirstSnapshot(_host, _signal, apply) {
        apply();
        duringSnapshot?.(host);
        host.setAttribute("data-awc-motion-ready", "");
        host.setAttribute("role", "group");
        shadow.innerHTML = '<button part="remove">Remove</button>';
      },
    },
  }, { ...metadata[tag], tag });
  const endpoint = {
    async invokeMethodAsync(_method, json) {
      const message = JSON.parse(json);
      if (message.type !== "command") return null;
      commands.push([message.name, message.payload]);
      return deliver?.(message) ?? null;
    },
  };
  const send = (version, properties) => module.receive(control, connection, {
    type: "snapshot", stateVersion: version, generation: 1, revision: 0,
    presentation: { properties },
  });
  const dispatch = (name, detail, target = host) =>
    target.dispatchEvent(new window.CustomEvent(name, { detail, bubbles: true, composed: true, cancelable: true }));
  function requestRemoval() {
    // Match Core's synchronous default action.
    if (dispatch("mdRemove")) host.remove();
  }

  const activate = () => {
    host.selected = !host.selected;
    dispatch("mdSelect", { selected: host.selected });
    dispatch("mdClick");
  };
  return {
    host, shadow, commands, send, dispatch, requestRemoval, activate,
    claim: () => module.connect(control, connection, endpoint, connected, "server"),
    disconnect: () => module.disconnect(control, connection),
    isAttached: () => attached,
  };
}

test("Chip preserves ownership through ordered commands, nullable snapshots and failed transport", async t => {
  let failTransport = false;
  const { host, shadow, commands, send, dispatch, requestRemoval, claim, disconnect, isAttached } = fixture(t, {
    deliver() {
      if (failTransport) throw new Error("transport unavailable");
    },
  });
  claim();
  send(2, { removable: true, selectable: false, selected: false, variant: "input" });
  await setImmediate();
  assert.equal(isAttached(), true);
  assert.equal(host.removable, true);
  assert.equal(host.selectable, false);

  send(3, { removable: null, selectable: null, selected: true, variant: "input" });
  assert.equal(host.removable, undefined);
  assert.equal(host.selectable, undefined);
  assert.equal(host.selected, true);
  send(4, { removable: false, selectable: true, selected: false, variant: "input" });
  assert.equal(host.removable, false);
  assert.equal(host.selectable, true);
  assert.equal(host.selected, false);
  send(5, { removable: null, selectable: null, selected: false, variant: "input" });
  assert.equal(host.removable, undefined);
  assert.equal(host.selectable, undefined);

  const nested = shadow.appendChild(host.ownerDocument.createElement("awc-chip"));
  assert.equal(dispatch("mdRemove", undefined, nested), true);
  dispatch("mdClick", undefined, nested);
  dispatch("mdSelect", { selected: "true" });
  dispatch("mdSelect", { selected: true });
  dispatch("mdClick");
  requestRemoval();
  assert.equal(host.isConnected, true);
  await setImmediate();
  assert.deepEqual(commands, [
    ["mdSelect", { detail: { selected: true } }],
    ["mdClick", { detail: {} }],
    ["mdRemove", { detail: {} }],
  ]);

  failTransport = true;
  requestRemoval();
  await setImmediate();
  requestRemoval();
  assert.equal(host.isConnected, true);
  assert.deepEqual(commands.slice(3), [["mdRemove", { detail: {} }]]);
  disconnect();
});

test("Chip keeps the committed selection through repeated proposals and delayed acceptance", async t => {
  let reply;
  const outstanding = new Promise(resolve => { reply = resolve; });
  let first = true;
  const { host, send, activate, commands, claim, disconnect, isAttached } = fixture(t, {
    deliver() {
      if (!first) return;
      first = false;
      return outstanding;
    },
  });
  claim();
  send(2, { selected: false, variant: "input" });
  await setImmediate();
  assert.equal(isAttached(), true);

  activate();
  assert.equal(host.selected, false);
  activate();
  assert.equal(host.selected, false);
  await setImmediate();
  assert.deepEqual(commands, [["mdSelect", { detail: { selected: true } }]]);
  // An unrelated snapshot keeps the current value while the first proposal is pending.
  send(3, { selected: false, variant: "input", density: -1 });
  assert.equal(host.selected, false);

  send(5, { selected: true, variant: "input" });
  assert.equal(host.selected, true);
  activate();
  assert.equal(host.selected, true);
  send(4, { selected: false, variant: "input" });
  assert.equal(host.selected, true);
  reply(null);
  await setImmediate();
  assert.deepEqual(commands, [true, true, false].flatMap(selected => [
    ["mdSelect", { detail: { selected } }], ["mdClick", { detail: {} }],
  ]));

  send(6, { selected: null, variant: "input" });
  assert.equal(host.selected, true);
  activate();
  assert.equal(host.selected, false);
  send(7, { selected: null, variant: "input", density: -2 });
  assert.equal(host.selected, false);
  activate();
  assert.equal(host.selected, true);
  send(8, { selected: false, variant: "input" });
  assert.equal(host.selected, false);
  disconnect();
});

test("Chip vetoes startup self-removal before the first snapshot and during Core handoff", async t => {
  const { host, send, commands, requestRemoval, dispatch, claim, disconnect, isAttached } = fixture(t, {
    duringSnapshot() {
      requestRemoval();
      assert.equal(host.isConnected, true);
    },
  });
  claim();
  requestRemoval();
  assert.equal(host.isConnected, true);
  send(2, { selected: null, variant: "input" });
  await setImmediate();
  assert.equal(isAttached(), true);
  assert.deepEqual(commands, []);

  requestRemoval();
  await setImmediate();
  assert.equal(host.isConnected, true);
  assert.deepEqual(commands, [["mdRemove", { detail: {} }]]);
  disconnect();
  assert.equal(dispatch("mdRemove"), true);
});

test("Chip removes the startup veto when disconnected before a snapshot", t => {
  const { dispatch, claim, disconnect } = fixture(t);
  claim();
  assert.equal(dispatch("mdRemove"), false);
  disconnect();
  assert.equal(dispatch("mdRemove"), true);
});
