import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createSegmentedSetLibrary } = await loadModules(["./client/src/segmented-set-library.ts"]);
const tag = "awc-segmented-button-set";
const control = "a".repeat(32);
const channel = "b".repeat(32);
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" });
const kind = { tag, properties: { multiselect: "consumer" }, falsy: {}, reserved: { classes: [], attributes: [], declarations: [] } };
const member = (key, changes = {}) => ({ key, data: {
  label: key, ariaLabel: "", icon: "", disabled: false, softDisabled: false, noCheckmark: false, ripple: true,
  density: 0, ...changes,
} });

test("Segmented selection waits for a versioned value and retains a newer draft through a presentation update", async t => {
  const { window } = new JSDOM(`<awc-shell data-awc-id="${control}"><${tag}></${tag}></awc-shell>`, {
    url: "https://example.test/", pretendToBeVisual: true,
  });
  t.after(() => window.close());
  window.customElements.define("awc-segmented-button", class extends window.HTMLElement {
    connectedCallback() {
      this.setAttribute("data-awc-motion-ready", "");
      this.setAttribute("tabindex", "0");
    }
    get segmentTotal() { return this.parentElement?.children.length; }
    get disabled() { return this.hasAttribute("disabled"); }
  });
  window.customElements.define(tag, class extends window.HTMLElement {
    multiselect = true;
    value = null;
  });
  const host = window.document.querySelector(tag);
  host.attachShadow({ mode: "open" }).append(window.document.createElement("slot"));
  const edits = [];
  let attachments = 0;
  let acknowledge;
  const adapter = createSegmentedSetLibrary({
    scope: window,
    ownership: { claim() { return { host, markAttached() { attachments++; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) {
      signal.throwIfAborted();
      host.setAttribute("role", "group");
      host.setAttribute("data-awc-motion-ready", "");
      apply();
    } },
  }, kind);
  adapter.connect(control, channel, { async invokeMethodAsync(_method, json) {
    const message = JSON.parse(json);
    if (message.type !== "edit") return null;
    edits.push(message);
    if (edits.length === 1) return new Promise(resolve => { acknowledge = resolve; });
    return null;
  } }, connected, "server");

  function receive(type, stateVersion, fields) {
    return adapter.receive(control, channel, { type, stateVersion, generation: 1, revision: 0, ...fields });
  }
  receive("snapshot", 2, { presentation: {}, children: [member("one"), member("two")] });
  await setImmediate();
  assert.equal(attachments, 0);
  assert.equal(host.inert, true);
  assert.equal(host.children.length, 0);

  receive("value", 3, { directive: "apply", value: ["one"] });
  await setImmediate();
  assert.equal(attachments, 1);
  assert.equal(host.inert, false);
  assert.deepEqual(host.value, ["one"]);
  const [one, two] = host.children;
  assert.equal(two.hasAttribute("disabled"), false);
  assert.equal(two.getAttribute("ripple"), "true");

  function activate(keys) {
    host.value = keys;
    const event = new window.CustomEvent("awc-segmented-set-selection", { detail: keys });
    host.dispatchEvent(event);
    host.dispatchEvent(event);
  }

  activate(["one", "two"]);
  activate(["two"]);
  assert.deepEqual(edits.map(edit => edit.value), [["one", "two"]]);
  receive("snapshot", 4, {
    presentation: {},
    children: [member("two", { label: "Renamed", ripple: false }), member("one")],
  });
  assert.deepEqual([...host.children], [two, one]);
  assert.deepEqual(host.value, ["two"]);
  assert.equal(two.getAttribute("label"), "Renamed");
  assert.equal(two.getAttribute("ripple"), "false");

  receive("value", 5, { directive: "apply", value: ["one"] });
  acknowledge(null);
  await setImmediate();
  assert.deepEqual(host.value, ["one"]);
  assert.deepEqual(edits.map(edit => edit.value), [["one", "two"]]);

  adapter.disconnect(control, channel);
  activate(["two"]);
  assert.deepEqual(edits.map(edit => edit.value), [["one", "two"]]);
});
