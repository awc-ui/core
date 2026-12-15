import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createListLibrary, metadata } = await loadModules([
  "./client/src/list-library.ts", "./client/src/generated/metadata.ts",
]);

test("List sends one keyed command per native row event and resolves methods against current order", async t => {
  const { window } = new JSDOM("<awc-shell><awc-list></awc-list></awc-shell>", { pretendToBeVisual: true });
  t.after(() => window.close());
  const host = window.document.querySelector("awc-list");
  class NativeRow extends window.HTMLElement {
    get disabled() { return this.hasAttribute("disabled"); }
    get softDisabled() { return this.hasAttribute("soft-disabled"); }
    get type() { return this.getAttribute("type"); }
    connectedCallback() {
      this.setAttribute("role", this.parentElement.getAttribute("role") === "listbox" ? "option" : "listitem");
      this.setAttribute("data-awc-motion-ready", "");
    }
    async focusItem() {
      this.tabIndex = 0;
      this.focus();
    }
  }
  window.customElements.define("awc-list-item", NativeRow);
  class NativeList extends window.HTMLElement {
    #mode = "none";
    lastSelection;
    get selectionMode() { return this.#mode; }
    set selectionMode(value) {
      this.#mode = value;
      this.setAttribute("role", value === "none" ? "list" : "listbox");
      for (const row of this.children) row.connectedCallback();
    }
    async selectItem(index) { this.lastSelection = this.children[index].getAttribute("data-awc-child-key"); }
  }
  window.customElements.define("awc-list", NativeList);
  let attached = false;
  const library = createListLibrary({
    scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, _signal, apply) {
      host.setAttribute("data-awc-motion-ready", "");
      apply();
    } },
  }, { tag: "awc-list", ...metadata["awc-list"] });
  const control = "a".repeat(32);
  const channel = "b".repeat(32);
  let stateVersion = 1;
  const calls = [];
  const send = (type, fields) => library.receive(control, channel, { type, stateVersion: ++stateVersion, ...fields });
  library.connect(control, channel, { async invokeMethodAsync(_method, json) {
    calls.push(JSON.parse(json));
    return null;
  } }, JSON.stringify({ type: "connected", stateVersion, environment: "Production", verbosity: "none" }), "server");
  t.after(() => library.disconnect(control, channel));

  const child = (key, disabled = false, version = key) => ({ key, data: {
    version,
    type: "button", headline: key, overline: "", "supporting-text": "", "trailing-supporting-text": "",
    "leading-icon": "", "trailing-icon": "", href: "", target: "_self", lines: 1, density: 0,
    disabled, "soft-disabled": false,
  } });
  const snapshot = children => send("snapshot", { generation: 0, revision: 0, children,
    presentation: { properties: { selectionMode: "multi-select" } },
  });
  const invoke = (name, key, correlationId) => send("methodCall", { name, args: [key], correlationId });
  invoke("focusItem", "beta", 1);
  assert.deepEqual(calls, []);

  snapshot([child("alpha"), child("beta"), child("disabled", true)]);
  await until(() => attached && calls.some(message => message.type === "methodResult"));
  assert.equal(calls.shift().result, true);
  const [alpha, beta, disabled] = host.children;
  assert.equal(window.document.activeElement, beta);
  const emit = (source, name, detail) =>
    source.dispatchEvent(new window.CustomEvent(name, { bubbles: true, composed: true, cancelable: true, detail }));

  emit(beta, "mdClick", { item: beta });
  emit(alpha, "mdClick", { item: beta });
  emit(disabled, "mdClick", { item: disabled });
  emit(host, "mdSelect", { item: beta, selected: true });
  emit(beta, "mdSelect", { item: beta, selected: true });
  emit(host, "mdActivate", { item: beta });
  await until(() => calls.length >= 3);
  assert.deepEqual(calls.splice(0).map(({ name, childKey, payload }) => [name, childKey, payload.detail]), [
    ["mdClick", "beta", {}], ["mdSelect", "beta", { selected: true }], ["mdActivate", "beta", {}],
  ]);

  const cancel = event => event.preventDefault();
  for (const [target, capture] of [[host.parentElement, true], [host, false], [host.parentElement, false]]) {
    target.addEventListener("mdClick", cancel, { once: true, capture });
    assert.equal(emit(beta, "mdClick", { item: beta }), false);
  }
  emit(beta, "mdClick", { item: beta });
  snapshot([child("alpha"), child("beta", false, "beta-rebound"), child("disabled", true)]);
  await setImmediate();
  assert.deepEqual(calls, []);

  emit(beta, "mdClick", { item: beta });
  snapshot([child("beta", false, "beta-rebound"), child("alpha"), child("disabled", true)]);
  await until(() => calls.length === 1);
  assert.deepEqual(calls.shift().payload, { version: "beta-rebound", detail: {} });
  assert.equal(host.firstElementChild, beta);
  invoke("selectItem", "beta", 2);
  invoke("selectItem", "disabled", 3);
  invoke("focusItem", "unknown", 4);
  await until(() => calls.filter(message => message.type === "methodResult").length === 3);
  assert.equal(host.lastSelection, "beta");
  assert.deepEqual(calls.splice(0).map(({ correlationId, result }) => [correlationId, result]).sort(), [[2, true], [3, false], [4, false]]);
  emit(beta, "mdClick", { item: beta });
  library.disconnect(control, channel);
  await setImmediate();
  assert.deepEqual(calls, []);

  async function until(condition) {
    for (let frame = 0; frame < 30 && !condition(); frame++) {
      await new Promise(resolve => window.requestAnimationFrame(resolve));
    }
    assert.ok(condition(), "expected the adapter to reach the requested state");
  }
});
