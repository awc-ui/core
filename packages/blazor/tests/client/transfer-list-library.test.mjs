import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createTransferListLibrary, metadata, submitFlushFeature } = await loadModules([
  "./client/src/transfer-list-library.ts", "./client/src/generated/metadata.ts", "./client/src/submit-flush.ts",
]);

test("TransferList sends only atomic host commits and retires a rejected move before resubmit", async t => {
  const id = "a".repeat(32);
  const channel = "b".repeat(32);
  const binding = { generation: 0, revision: 0 };
  const { window } = new JSDOM(
    `<form><awc-shell data-awc-kind="awc-transfer-list" data-awc-mode="shell" data-awc-attach="yes"
       data-awc-ready="mounting" data-awc-id="${id}"><awc-transfer-list></awc-transfer-list></awc-shell></form>`,
    { url: "https://example.test/", pretendToBeVisual: true },
  );
  t.after(() => window.close());
  const form = window.document.querySelector("form");
  const host = form.querySelector("awc-transfer-list");
  window.customElements.define("awc-transfer-list", class extends window.HTMLElement { value = []; });
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = '<div part="controls"><awc-checkbox></awc-checkbox></div>';
  host.setAttribute("role", "group");
  submitFlushFeature.install({ window });

  let attached = false;
  const library = createTransferListLibrary({
    scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, _signal, apply) {
      host.setAttribute("data-awc-motion-ready", "");
      apply();
    } },
  }, { tag: "awc-transfer-list", ...metadata["awc-transfer-list"] });
  let stateVersion = 1;
  let finishEdit;
  const messages = [];
  const send = (type, fields) => library.receive(id, channel, { type, stateVersion: ++stateVersion, ...fields });
  library.connect(id, channel, { async invokeMethodAsync(_method, json) {
    const message = JSON.parse(json);
    if (message.type === "diagnostic") return null;
    messages.push(message);
    if (message.type === "edit") return await new Promise(resolve => { finishEdit = resolve; });
    return null;
  } }, JSON.stringify({ type: "connected", stateVersion, environment: "Production", verbosity: "none" }), "server");
  t.after(() => library.disconnect(id, channel));
  send("snapshot", { ...binding, presentation: { properties: {
    items: '[{"value":"beta","label":"Beta"}]',
  } } });
  send("value", { ...binding, directive: "apply", value: ["beta"] });
  await until(() => attached);
  assert.deepEqual(host.value, ["beta"]);
  assert.equal(host.items, '[{"value":"beta","label":"Beta"}]');

  const emit = (source, name, detail) => source.dispatchEvent(new window.CustomEvent(name, { detail, bubbles: true, composed: true }));
  emit(shadow.querySelector("awc-checkbox"), "mdChange", ["alpha"]);
  emit(host, "mdMove", { target: ["alpha"] });
  emit(host, "awc-form-lifecycle", { source: "formReset", value: false });
  await setImmediate();
  assert.deepEqual(messages, []);

  host.value = ["beta", "alpha"];
  emit(host, "mdChange", host.value);
  const edit = messages[0];
  assert.equal(edit.type, "edit");
  assert.deepEqual(edit.value, ["beta", "alpha"]);
  finishEdit(JSON.stringify({ type: "outcome", stateVersion: ++stateVersion, kind: "rejected", sequence: edit.sequence }));
  await until(() => host.value.length === 1);
  assert.deepEqual(host.value, ["beta"]);

  let submitted = 0;
  form.addEventListener("submit", event => { event.preventDefault(); submitted++; });
  form.requestSubmit();
  assert.equal(submitted, 0);
  await until(() => messages.some(message => message.type === "submitRequested"));
  const request = messages.find(message => message.type === "submitRequested");
  assert.equal(request.after, undefined);
  send("submitDecision", { formKey: request.formKey, decision: "release" });
  await until(() => submitted === 1);

  async function until(condition) {
    for (let frame = 0; frame < 30 && !condition(); frame++) {
      await new Promise(resolve => window.requestAnimationFrame(resolve));
    }
    assert.ok(condition(), "expected the adapter to reach the requested state");
  }
});
