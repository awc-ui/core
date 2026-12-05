import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";
const { createMenuLibrary } = await loadModules(["./client/src/menu-library.ts"]);
const id = "a".repeat(32), channel = "b".repeat(32);
const oldInstance = "1".repeat(32), currentInstance = "2".repeat(32), replacementInstance = "3".repeat(32);
const child = (key, tag = "md-menu-item", instance = currentInstance, attributes = {}, children = []) =>
  ({ key, data: { tag, instance, attributes, children } });

function fixture(t, { pending = true } = {}) {
  const { window } = new JSDOM(`<awc-shell data-awc-id="${id}" data-awc-kind="md-menu" data-awc-mode="shell"><md-menu ${pending ? "data-awc-catalog-pending" : ""}></md-menu></awc-shell>`, { pretendToBeVisual: true, url: "https://example.test/" });
  for (const tag of ["md-menu", "md-menu-item", "md-menu-item-group", "md-sub-menu-item"]) {
    window.customElements.define(tag, class extends window.HTMLElement { constructor() { super(); this.attachShadow({ mode: "open" }).innerHTML = "<slot></slot>"; } });
  }
  const host = window.document.querySelector("md-menu");
  Object.assign(host, { open: false, show: async () => {}, close: async () => {}, whenClosed: async () => {} });
  let onMessage, attached = false;
  const commands = [], errors = [];
  const library = createMenuLibrary({ scope: window, console: { error: (...args) => errors.push(args) },
    ownership: { claim() { return { host, markAttached() { attached = true; host.removeAttribute("data-awc-catalog-pending"); }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, _signal, apply) { host.setAttribute("data-awc-motion-ready", ""); apply(); } },
    createChannelDelivery(options) {
      onMessage = options.onMessage;
      return { module: { connect() {}, receive() {}, disconnect() {} }, sink() { return { report() {}, command(...args) { commands.push(args); } }; } };
    },
  }, { tag: "md-menu", properties: {}, falsy: {}, reserved: { classes: [], attributes: [], declarations: [] } });
  function insert(parent, key, tag = "md-menu-item", instance = oldInstance) {
    const node = window.document.createElement(tag); node.setAttribute("data-awc-child-key", key); node.setAttribute("data-awc-menu-instance", instance); parent.append(node); return node;
  }
  function update(children) { onMessage({ type: "snapshot", presentation: {}, children }, id); }
  async function connect(children) {
    library.connect(id, channel, {}, "", "server"); update(children);
    for (let count = 0; count < 20 && !attached && !errors.length; count++) await new Promise(resolve => window.requestAnimationFrame(resolve));
    assert.deepEqual(errors, []); assert.equal(attached, true);
  }
  t.after(() => { host.remove(); library.disconnect(id, channel); window.close(); });
  return { host, window, insert, connect, update, commands };
}

test("menu adopts nested SSR declarations once while replacing server instance tokens and stale inputs", async t => {
  const f = fixture(t);
  const group = f.insert(f.host, "group", "md-menu-item-group"), leaf = f.insert(group, "leaf");
  leaf.setAttribute("disabled", ""); leaf.setAttribute("data-awc-menu-cancel-click", "");
  const branch = f.insert(f.host, "branch", "md-sub-menu-item");
  const nested = f.window.document.createElement("md-menu"); nested.slot = "submenu"; branch.append(nested);
  const nestedLeaf = f.insert(nested, "nested");
  await f.connect([
    child("group", "md-menu-item-group", currentInstance, {}, [child("leaf", "md-menu-item", currentInstance, { headline: "Current label" })]),
    child("branch", "md-sub-menu-item", currentInstance, {}, [child("nested")]),
  ]);
  assert.equal(f.host.children[0], group); assert.equal(group.firstElementChild, leaf);
  assert.equal(f.host.children[1], branch); assert.equal(branch.firstElementChild, nested);
  assert.equal(nested.firstElementChild, nestedLeaf);
  for (const node of [group, leaf, branch, nestedLeaf]) assert.equal(node.getAttribute("data-awc-menu-instance"), currentInstance);
  assert.equal(leaf.hasAttribute("disabled"), false); assert.equal(leaf.hasAttribute("data-awc-menu-cancel-click"), false);
  assert.equal(leaf.getAttribute("headline"), "Current label");
  f.host.open = true; leaf.dispatchEvent(new f.window.CustomEvent("mdClick", { bubbles: true, composed: true }));
  assert.deepEqual(f.commands, [["mdClick", { instance: currentInstance, selected: false }, "leaf"]]);
});

test("after SSR adoption a new instance with the same key replaces the old node", async t => {
  const f = fixture(t), old = f.insert(f.host, "one");
  await f.connect([child("one")]); assert.equal(f.host.firstElementChild, old);
  f.update([child("one", "md-menu-item", replacementInstance)]);
  assert.notEqual(f.host.firstElementChild, old); assert.equal(old.isConnected, false);
  assert.equal(f.host.firstElementChild.getAttribute("data-awc-menu-instance"), replacementInstance);
});

test("a non-SSR first connection retains instance replacement semantics", async t => {
  const f = fixture(t, { pending: false }), old = f.insert(f.host, "one");
  await f.connect([child("one")]); assert.notEqual(f.host.firstElementChild, old);
});

test("SSR adoption never keeps a different tag under the same key", async t => {
  const f = fixture(t), old = f.insert(f.host, "one", "md-menu-item-group");
  await f.connect([child("one")]); assert.notEqual(f.host.firstElementChild, old);
  assert.equal(f.host.firstElementChild.localName, "md-menu-item");
});

test("later keyed reorder retains native local selection without repeating SSR adoption", async t => {
  const f = fixture(t), first = f.insert(f.host, "one"), second = f.insert(f.host, "two");
  const one = child("one", "md-menu-item", currentInstance, { headline: "One" });
  const two = child("two", "md-menu-item", currentInstance, { headline: "Two" });
  await f.connect([one, two]); first.setAttribute("selected", "");
  f.update([two, one]); await setImmediate();
  assert.equal(f.host.children[0], second); assert.equal(f.host.children[1], first);
  assert.equal(first.hasAttribute("selected"), true);
});
