import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createMultiSelectLibrary } = await loadModules(["./client/src/multi-select-library.ts"]);
const tag = "awc-multi-select";
const id = "a".repeat(32);
const channel = "b".repeat(32);
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" });
const kind = { tag, properties: {}, falsy: {}, reserved: { classes: [], attributes: [], declarations: [] } };
const option = key => ({ key, data: { value: key, label: key, disabled: false } });

test("projects stale keys without replacing equal arrays and sends only native selection edits", async t => {
  const { window } = new JSDOM(`<awc-shell data-awc-id="${id}"><${tag}></${tag}></awc-shell>`, {
    url: "https://example.test/", pretendToBeVisual: true,
  });
  t.after(() => window.close());
  window.customElements.define(tag, class extends window.HTMLElement { value = []; });
  const host = window.document.querySelector(tag);
  const trigger = window.document.createElement("awc-text-field");
  trigger.setAttribute("part", "field");
  trigger.attachShadow({ mode: "open" }).append(window.document.createElement("input"));
  host.attachShadow({ mode: "open" }).append(trigger);
  const messages = [];
  let attached = false;
  const adapter = createMultiSelectLibrary({
    scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) {
      signal.throwIfAborted();
      host.setAttribute("data-awc-motion-ready", "");
      apply();
    } },
  }, kind);
  adapter.connect(id, channel, { async invokeMethodAsync(_method, json) {
    messages.push(JSON.parse(json));
    return null;
  } }, connected, "server");

  let version = 1;
  function receive(type, fields) {
    return adapter.receive(id, channel, { type, stateVersion: ++version, generation: 1, revision: 0, ...fields });
  }
  function options(keys, role = "group") {
    receive("snapshot", { presentation: { attributes: { role } }, children: keys.map(option) });
  }

  options(["a", "b"]);
  assert.equal(attached, false);
  receive("value", { directive: "apply", value: ["late", "a"] });
  await setImmediate();
  assert.equal(attached, true);
  assert.equal(host.getAttribute("role"), "group");
  const initial = host.value;
  assert.deepEqual(initial, ["a"]);
  const [a, b] = host.children;

  options(["b", "a"], "region");
  assert.equal(host.getAttribute("role"), "region");
  assert.equal(host.value, initial);
  assert.deepEqual([...host.children], [b, a]);
  options(["b", "a", "late"]);
  assert.deepEqual(host.value, ["late", "a"]);
  options(["b", "a"]);
  assert.deepEqual(host.value, ["a"]);
  assert.deepEqual(messages, []);

  // A stale click can occur before Core has rendered the new options.
  host.value = ["a", "late"];
  host.dispatchEvent(new window.CustomEvent("mdChange", { detail: host.value }));
  assert.deepEqual(host.value, ["a"]);
  assert.deepEqual(messages, []);

  host.value = ["a", "b"];
  const edit = new window.CustomEvent("mdChange", { detail: [...host.value] });
  host.dispatchEvent(edit);
  host.dispatchEvent(edit);
  assert.deepEqual(messages.filter(message => message.type === "edit").map(message => message.value), [["a", "b"]]);

  host.value = [];
  host.dispatchEvent(new window.CustomEvent("awc-form-lifecycle", { detail: { source: "formReset" } }));
  assert.deepEqual(host.value, ["a", "b"]);
  assert.equal(messages.filter(message => message.type === "edit").length, 1);
  adapter.disconnect(id, channel);
});
