import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createColorPickerLibrary, metadata } = await loadModules([
  "./client/src/color-picker-library.ts", "./client/src/generated/metadata.ts",
]);
const tag = "awc-color-picker";
const id = "a".repeat(32);
const connectionId = "b".repeat(32);
const initial = "#12345680";

function fixture(t) {
  const { window } = new JSDOM(`<form><awc-shell data-awc-ready="mounting"><${tag}></${tag}></awc-shell></form>`,
    { url: "https://example.test/", pretendToBeVisual: true });
  const writes = [];
  const messages = [];
  window.customElements.define(tag, class extends window.HTMLElement {
    set awcManagedValue(state) { writes.push(state); this.value = state.value; }
  });
  const host = window.document.querySelector(tag);
  const root = host.attachShadow({ mode: "open" });
  const preview = window.document.createElement("div");
  preview.setAttribute("part", "preview");
  root.append(preview);
  let attached = false;
  const lib = createColorPickerLibrary({
    scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) {
      signal.throwIfAborted();
      host.setAttribute("data-awc-motion-ready", "");
      apply();
    } },
  }, { tag, ...metadata[tag] });
  lib.connect(id, connectionId, { async invokeMethodAsync(method, json) {
    if (method === "Receive") messages.push(JSON.parse(json));
    return null;
  } }, JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" }), "server");
  t.after(() => { lib.disconnect(id, connectionId); window.close(); });
  let stateVersion = 1;
  return {
    host, writes, messages, preview,
    receive(type, fields) {
      const binding = type === "snapshot" || type === "value" ? { generation: 0, revision: 0 } : {};
      return lib.receive(id, connectionId, { type, stateVersion: ++stateVersion, ...binding, ...fields });
    },
    emit(name, value, source = host) {
      source.dispatchEvent(new window.CustomEvent(name, { bubbles: true, composed: true, detail: { value } }));
    },
    async waitForAttach() {
      for (let frame = 0; frame < 20 && !attached; frame++) await new Promise(resolve => window.requestAnimationFrame(resolve));
      assert.equal(attached, true);
    },
    get attached() { return attached; },
  };
}

test("color selection waits for the current Core preview and projects preset arrays as properties", async t => {
  const f = fixture(t);
  const presets = [initial, "#FFFFFF"];
  f.receive("snapshot", { presentation: { properties: { presets }, attributes: { variant: "popover", format: "rgb" } } });
  f.receive("value", { directive: "apply", value: initial });
  await setImmediate();
  assert.equal(f.attached, false);
  assert.equal(f.host.inert, true);
  assert.deepEqual(f.host.presets, presets);
  assert.notEqual(f.host.presets, presets);
  assert.equal(f.host.hasAttribute("variant"), false);
  assert.equal(f.host.hasAttribute("format"), false);
  f.emit("mdChange", "#FFFFFF");
  f.preview.setAttribute("aria-label", `Current color ${initial}`);
  await f.waitForAttach();
  assert.equal(f.host.inert, false);
  assert.deepEqual(f.messages.map(message => message.id), ["AWC2006"]);
  assert.deepEqual(f.writes, [{ value: initial }]);
});

test("only a host commit edits the model; snapshots and acknowledgements do not reset a draft", async t => {
  const f = fixture(t);
  f.receive("snapshot", { presentation: {} });
  f.receive("value", { directive: "apply", value: initial });
  f.preview.setAttribute("aria-label", `Current color ${initial}`);
  await f.waitForAttach();
  f.emit("mdInput", "#222222");
  f.emit("mdChange", "#FF3300", f.preview);
  f.emit("mdChange", "rgb(1,2,3)");
  f.emit("awc-form-lifecycle", "#333333");
  await setImmediate();
  assert.deepEqual(f.messages, []);
  f.emit("mdChange", "#FF3300FF");
  await setImmediate();
  const edit = f.messages.find(message => message.type === "edit");
  assert.equal(edit.value, "#FF3300");
  f.receive("value", { directive: "ackOnly", sequence: edit.sequence, value: "#FF3300" });
  f.receive("outcome", { sequence: edit.sequence, kind: "accepted" });
  f.receive("snapshot", { presentation: { properties: { presets: ["#FF3300"] } } });
  assert.equal(f.writes.length, 1);
  f.receive("value", { directive: "apply", revision: 1, value: "#FF3300" });
  assert.deepEqual(f.writes, [{ value: initial }, { value: "#FF3300" }]);
  f.receive("value", { directive: "apply", revision: 2, value: "#FF3300" });
  assert.equal(f.writes.length, 3);
  assert.notEqual(f.writes[1], f.writes[2]);
});
