import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createLibrary, installOwnership, recoverStartupDraft } = await loadModules([
  "./client/src/library.ts", "./client/src/ownership.ts", "./client/src/draft-storage.ts",
]);

const controlId = "a".repeat(32);
const connectionId = "b".repeat(32);
const scopeKey = "c".repeat(64);
const claim = "d".repeat(16) + ".0";
const initial = "Initial text";
const draft = "Pending text";
const storageKey = "awc.blazor.drafts.v1";
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Development", verbosity: "debug" });

async function fixture(t) {
  const { window } = new JSDOM("<!doctype html><head><base href='/app/'></head><body></body>", {
    url: "https://example.test/app/order/1",
  });
  t.after(() => window.close());
  const { document } = window;
  if (document.readyState === "loading") {
    await new Promise(resolve => document.addEventListener("DOMContentLoaded", resolve, { once: true }));
  }

  class TextField extends window.HTMLElement {
    constructor() {
      super();
      const input = document.createElement("input");
      input.setAttribute("part", "input");
      this.attachShadow({ mode: "open" }).append(input);
    }

    get value() { return this.shadowRoot.firstElementChild.value; }
    set value(value) { this.shadowRoot.firstElementChild.value = value ?? ""; }
  }

  window.customElements.define("awc-text-field", TextField);
  const ownership = installOwnership(window, "initializer");
  const library = createLibrary({
    scope: window,
    ownership: { claim: ownership.claimShell },
    core: { async applyFirstSnapshot(_host, _signal, apply) { apply(); } },
  });

  function mount({ formName = "Order", recoveryScope = scopeKey, editorType = "text", identity = controlId } = {}) {
    const form = document.createElement("form");
    form.setAttribute("name", formName);
    const shell = document.createElement("awc-shell");
    shell.setAttribute("data-awc-id", identity);
    shell.setAttribute("data-awc-kind", "awc-text-field");
    shell.setAttribute("data-awc-mode", "shell");
    shell.setAttribute("data-awc-draft-claim", claim);
    if (recoveryScope) shell.setAttribute("data-awc-draft-key", recoveryScope);
    const host = document.createElement("awc-text-field");
    host.shadowRoot.firstElementChild.type = editorType;
    shell.append(host);
    form.append(shell);
    document.body.append(form);
    return { form, shell, host };
  }

  function receive(message, id = connectionId) {
    return library.receive(controlId, id, JSON.stringify(message));
  }

  async function connect(baseline = initial, id = connectionId) {
    const messages = [];
    let settleEdit;
    library.connect(controlId, id, {
      invokeMethodAsync(_method, json) {
        const message = JSON.parse(json);
        messages.push(message);
        return message.type === "edit" ? new Promise(resolve => { settleEdit = resolve; }) : Promise.resolve(null);
      },
    }, connected, "server");
    receive({ type: "snapshot", stateVersion: 2, generation: 0, revision: 0, presentation: {} }, id);
    receive({ type: "value", stateVersion: 3, generation: 0, revision: 0, directive: "apply", value: baseline }, id);
    await delay(0);
    return { messages, settleEdit(reply) { settleEdit(reply); } };
  }

  return { window, ownership, mount, connect, receive };
}

function edit(window, host, value = draft) {
  host.value = value;
  host.dispatchEvent(new window.CustomEvent("mdInput", { detail: value }));
}

for (const removal of ["shell", "ancestor"]) {
  test(`permanent ${removal} removal recovers an attached Edit without replay`, async t => {
    const { window, mount, connect, receive, ownership } = await fixture(t);
    const nodes = mount();
    const old = await connect();
    edit(window, nodes.host);
    nodes.host.dispatchEvent(new window.CustomEvent("mdChange", { detail: draft }));
    assert.deepEqual(old.messages.map(({ type }) => type), ["edit"]);
    assert.equal(window.sessionStorage.getItem(storageKey), null, "a live Edit does not write to storage");

    if (removal === "ancestor") window.history.replaceState({}, "", "/app/order/2");
    nodes[removal === "ancestor" ? "form" : "shell"].remove();
    await delay(0);
    assert.deepEqual(ownership.controlIds(), []);
    assert.ok(window.sessionStorage.getItem(storageKey), "permanent removal persists the uncertain Edit");
    assert.equal(receive({
      type: "methodCall", stateVersion: 4, correlationId: 7, name: "setFocus", args: [],
    }), "ignored");
    old.settleEdit(JSON.stringify({ type: "value", stateVersion: 5, generation: 0, revision: 1, directive: "apply", value: "Late overwrite" }));
    await delay(0);
    assert.equal(nodes.host.value, draft);
    assert.deepEqual(old.messages.map(({ type }) => type), ["edit"], "the queued command and late reply remain inert");

    if (removal === "ancestor") {
      const wrongRoute = mount();
      assert.equal(recoverStartupDraft(window, wrongRoute.host, initial), undefined);
      wrongRoute.form.remove();
      await delay(0);
      window.history.replaceState({}, "", "/app/order/1");
    }
    const wrongForm = mount({ formName: "Other order" });
    assert.equal(recoverStartupDraft(window, wrongForm.host, initial), undefined);
    wrongForm.form.remove();
    await delay(0);

    const replacement = mount();
    const next = await connect(initial, "e".repeat(32));
    assert.equal(replacement.host.value, initial);
    assert.deepEqual(next.messages, [], "an uncertain Edit has no automatic replay");
    const recovery = replacement.shell.querySelector("[data-awc-draft-recovery] button");
    assert.ok(recovery, "show a confirmation for the original route and form");
    recovery.click();
    assert.equal(replacement.host.value, draft);
    assert.equal(next.messages.length, 1);
    assert.equal(next.messages[0].value, draft);
  });
}

for (const [label, options, beforeRemoval, beforeEdit] of [
  ["scope is absent", { recoveryScope: null }],
  ["scope is ambiguous", {}, undefined, context => context.mount({ identity: "f".repeat(32) })],
  ["editor is sensitive", { editorType: "password" }],
  ["scope changed before removal", {}, (_window, nodes) => nodes.shell.setAttribute("data-awc-draft-key", "f".repeat(64))],
  ["editor becomes sensitive before removal", {}, (_window, nodes) => { nodes.host.shadowRoot.firstElementChild.autocomplete = "one-time-code"; }],
  ["Edit was acknowledged", {}, (_window, _nodes, receive) => receive({
    type: "value", stateVersion: 4, generation: 0, revision: 0, directive: "ackOnly", sequence: 1, value: draft,
  })],
  ["model has applied an intentional reset", {}, (_window, _nodes, receive) => receive({
    type: "value", stateVersion: 4, generation: 0, revision: 1, directive: "apply", value: "Reset value",
  })],
]) {
  test(`permanent removal does not store an Edit when ${label}`, async t => {
    const context = await fixture(t);
    const { window, mount, connect, receive, ownership } = context;
    const nodes = mount(options);
    const extra = beforeEdit?.(context);
    const old = await connect();
    edit(window, nodes.host);
    assert.deepEqual(old.messages.map(({ type }) => type), ["edit"]);
    beforeRemoval?.(window, nodes, receive);
    nodes.form.remove();
    extra?.form.remove();
    await delay(0);
    assert.deepEqual(ownership.controlIds(), []);
    assert.equal(window.sessionStorage.getItem(storageKey), null);
    old.settleEdit(null);
  });
}
