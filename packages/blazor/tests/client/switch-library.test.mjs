import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createSwitchLibrary, metadata, submitFlushFeature } = await loadModules([
  "./client/src/switch-library.ts", "./client/src/generated/metadata.ts", "./client/src/submit-flush.ts",
]);

const id = "a".repeat(32);
const channel = "b".repeat(32);
const binding = { generation: 0, revision: 0 };

test("Switch keeps native submission text independent through edit, submit, and history repair", async t => {
  const { window } = new JSDOM(
    `<form><span id="label">Send updates</span>
      <awc-shell data-awc-kind="awc-switch" data-awc-mode="shell" data-awc-ready="mounting"
          data-awc-attach="yes" data-awc-id="${id}"><awc-switch></awc-switch></awc-shell>
    </form>`,
    { url: "https://example.test/", pretendToBeVisual: true },
  );
  t.after(() => window.close());
  const form = window.document.querySelector("form");
  const host = form.querySelector("awc-switch");
  class NativeSwitch extends window.HTMLElement {
    value = "on";
    #selected = false;

    get selected() { return this.#selected; }
    set selected(value) {
      this.#selected = value;
      this.setAttribute("aria-checked", String(value));
    }

    set checked(_value) { assert.fail("Switch must never write the checked property"); }
  }
  window.customElements.define("awc-switch", NativeSwitch);
  host.setAttribute("role", "switch");
  host.setAttribute("aria-checked", "false");
  submitFlushFeature.install({ window });

  const messages = [];
  let attached = false;
  const library = createSwitchLibrary({
    scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) {
      signal.throwIfAborted();
      host.setAttribute("data-awc-motion-ready", "");
      apply();
    } },
  }, { tag: "awc-switch", ...metadata["awc-switch"] });
  let stateVersion = 1;
  let finishEdit;
  const send = (type, fields) => library.receive(id, channel, { type, stateVersion: ++stateVersion, ...fields });
  library.connect(id, channel, { async invokeMethodAsync(_method, json) {
    const message = JSON.parse(json);
    if (message.type === "diagnostic") return null;
    messages.push(message);
    if (message.type === "edit") return await new Promise(resolve => { finishEdit = resolve; });
    if (message.type === "nonEdit") {
      return JSON.stringify({ type: "value", stateVersion: ++stateVersion, ...binding, directive: "apply", value: false });
    }
    return null;
  } }, JSON.stringify({ type: "connected", stateVersion, environment: "Production", verbosity: "none" }), "server");
  t.after(() => library.disconnect(id, channel));
  send("snapshot", { ...binding, presentation: {
    properties: { value: "weekly", required: true, softDisabled: false },
    attributes: { "aria-labelledby": "label", checked: "true" },
  } });
  send("value", { ...binding, directive: "apply", value: false });
  await until(() => attached);
  assert.equal(host.getAttribute("aria-labelledby"), "label");
  assert.equal(host.hasAttribute("checked"), false);
  assert.equal(host.value, "weekly");
  assert.equal(host.required, true);
  assert.equal(host.selected, false);

  let submitted = 0;
  form.addEventListener("submit", event => { event.preventDefault(); submitted++; });
  const emit = (name, detail) => host.dispatchEvent(new window.CustomEvent(name, { detail }));
  emit("mdInput", { selected: true });
  emit("mdChange", { checked: true });
  emit("mdChange", { selected: "true" });
  host.selected = true;
  emit("mdChange", { selected: true });
  form.requestSubmit();
  assert.equal(submitted, 0);
  await until(() => messages.some(message => message.type === "submitRequested"));
  const [edit, request] = messages;
  assert.equal(edit.type, "edit");
  assert.equal(edit.value, true);
  assert.deepEqual(request.after, { bindingGeneration: 0, baseRevision: 0, sequence: edit.sequence });
  finishEdit(JSON.stringify({ type: "outcome", stateVersion: ++stateVersion, kind: "accepted", sequence: edit.sequence }));
  send("submitDecision", { formKey: request.formKey, decision: "release" });
  await until(() => submitted === 1);

  host.selected = false;
  emit("awc-form-lifecycle", { source: "stateRestore", value: false });
  await until(() => messages.some(message => message.type === "nonEdit"));
  await setImmediate();
  send("value", { ...binding, directive: "ackOnly", sequence: edit.sequence, value: true });
  assert.equal(host.selected, true);
  assert.equal(host.getAttribute("aria-checked"), "true");
  assert.equal(host.value, "weekly");
  assert.deepEqual(messages.map(message => message.type), ["edit", "submitRequested", "nonEdit"]);

  async function until(condition) {
    for (let frame = 0; frame < 30 && !condition(); frame++) {
      await new Promise(resolve => window.requestAnimationFrame(resolve));
    }
    assert.ok(condition(), "expected the adapter to reach the requested state");
  }
});
