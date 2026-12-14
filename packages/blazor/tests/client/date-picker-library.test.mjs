import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createDatePickerLibrary, metadata, submitFlushFeature, catalogStartupFeature, completeCatalogStartup } = await loadModules([
  "./client/src/catalog-startup.ts", "./client/src/date-picker-library.ts", "./client/src/generated/metadata.ts", "./client/src/submit-flush.ts",
]);

test("DatePicker blocks invalid submissions and flushes corrected text before capturing the edit", async t => {
  const id = "a".repeat(32);
  const channel = "b".repeat(32);
  const binding = { generation: 0, revision: 0 };
  const initial = "2024-02-28";
  const { window } = new JSDOM(
    `<form><awc-shell data-awc-kind="awc-date-picker" data-awc-mode="shell" data-awc-ready="mounting"
          data-awc-attach="yes" data-awc-id="${id}"><awc-date-picker></awc-date-picker></awc-shell></form>`,
    { url: "https://example.test/", pretendToBeVisual: true },
  );
  t.after(() => window.close());
  const form = window.document.querySelector("form");
  const host = form.querySelector("awc-date-picker");
  const root = host.attachShadow({ mode: "open" });
  const field = window.document.createElement("awc-text-field");
  field.setAttribute("part", "field");
  root.append(field);
  const input = window.document.createElement("input");
  field.attachShadow({ mode: "open" }).append(input);
  let flushes = 0;
  let next = null;
  host.setCommittedValue = async value => {
    host.value = value;
    field.value = input.value = value;
  };
  host.commitDraft = async () => {
    flushes++;
    if (next === null) {
      host.setAttribute("data-awc-date-draft", "invalid");
      return;
    }
    host.value = next;
    host.removeAttribute("data-awc-date-draft");
    host.dispatchEvent(new window.CustomEvent("mdChange", { detail: { value: next } }));
  };
  submitFlushFeature.install({ window });
  let stateVersion = 1;
  let attached = false;
  const messages = [];
  const library = createDatePickerLibrary({
    scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) {
      signal.throwIfAborted();
      host.setAttribute("data-awc-motion-ready", "");
      apply();
    } },
  }, { tag: "awc-date-picker", ...metadata["awc-date-picker"] });
  const send = (type, fields) => library.receive(id, channel, { type, stateVersion: ++stateVersion, ...fields });
  library.connect(id, channel, { async invokeMethodAsync(_method, json) {
    const message = JSON.parse(json);
    if (message.type === "diagnostic") return null;
    messages.push(message);
    if (message.type === "edit") {
      return JSON.stringify({ type: "outcome", stateVersion: ++stateVersion, kind: "accepted", sequence: message.sequence });
    }
    if (message.type === "submitRequested") {
      send("submitDecision", { formKey: message.formKey, decision: "release" });
    }
    return null;
  } }, JSON.stringify({ type: "connected", stateVersion, environment: "Production", verbosity: "none" }), "server");
  t.after(() => library.disconnect(id, channel));
  send("snapshot", { ...binding, presentation: { properties: { locale: "de-DE" } } });
  send("value", { ...binding, directive: "apply", value: initial });
  await until(() => attached);
  assert.equal(host.value, initial);

  let submitted = 0;
  form.addEventListener("submit", event => { event.preventDefault(); submitted++; });
  host.setAttribute("data-awc-date-draft", "");
  form.requestSubmit();
  await until(() => flushes === 1 && host.getAttribute("data-awc-date-draft") === "invalid");
  // Allow the submit coordinator to observe the invalid result and end this attempt.
  await new Promise(resolve => window.setTimeout(resolve, 50));
  assert.equal(submitted, 0);
  assert.equal(host.value, initial);
  assert.deepEqual(messages, []);

  next = "2024-02-29";
  host.setAttribute("data-awc-date-draft", "");
  form.requestSubmit();
  await until(() => submitted === 1);
  const [edit, request] = messages;
  assert.equal(edit.value, next);
  assert.equal(request.after.sequence, edit.sequence);

  async function until(condition) {
    for (let frame = 0; frame < 60 && !condition(); frame++) {
      await new Promise(resolve => window.requestAnimationFrame(resolve));
    }
    assert.ok(condition(), "expected the adapter to reach the requested state");
  }
});

for (const recovered of [true, false]) test(`DatePicker native blur commits only a recovered draft (${recovered}) once after attachment`, async t => {
  const id = "a".repeat(32), channel = "b".repeat(32);
  const { window } = new JSDOM(`<awc-shell data-awc-kind="awc-date-picker" data-awc-mode="shell" data-awc-id="${id}"><awc-date-picker data-awc-catalog-pending></awc-date-picker></awc-shell>`, { url: "https://example.test/", pretendToBeVisual: true });
  t.after(() => window.close());
  const host = window.document.querySelector("awc-date-picker");
  const field = window.document.createElement("awc-text-field"); field.setAttribute("part", "field");
  host.attachShadow({ mode: "open" }).append(field);
  const input = window.document.createElement("input");input.setAttribute("part", "input");input.defaultValue = "28.02.2024";
  field.attachShadow({ mode: "open" }).append(input);
  if (recovered) input.value = "29.02.2024";
  catalogStartupFeature.install({ window });
  let attached = false, commits = 0, stateVersion = 1;
  const edits = [];
  host.setCommittedValue = async value => { host.value = value; };
  field.addEventListener("mdInput", () => host.setAttribute("data-awc-date-draft", ""));
  host.commitDraft = async () => {
    commits++;host.value = "2024-02-29";host.removeAttribute("data-awc-date-draft");
    host.dispatchEvent(new window.CustomEvent("mdChange", { detail: { value: host.value } }));
  };
  // JSDOM cannot manufacture trusted browser input. Invoke the captured native
  // listener explicitly to unit-test its guards; real Tab proof is separate.
  const blurs = new Set();
  const add = input.addEventListener.bind(input), remove = input.removeEventListener.bind(input);
  input.addEventListener = (name, listener, options) => { if (name === "blur") blurs.add(listener);add(name, listener, options); };
  input.removeEventListener = (name, listener, options) => { if (name === "blur") blurs.delete(listener);remove(name, listener, options); };
  const blur = (trusted = true, source = input) => { for (const listener of blurs) listener({ isTrusted: trusted, composedPath: () => [source, field, host] }); };
  let allowCore;const core = new Promise(resolve => { allowCore = resolve; });
  const library = createDatePickerLibrary({ scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true;completeCatalogStartup(window, host); }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) { await core;signal.throwIfAborted();host.setAttribute("data-awc-motion-ready", "");apply();field.value = input.value; } },
  }, { tag: "awc-date-picker", ...metadata["awc-date-picker"] });
  library.connect(id, channel, { async invokeMethodAsync(_method, json) { const message = JSON.parse(json);if (message.type === "edit") edits.push(message);return null; } }, JSON.stringify({ type: "connected", stateVersion, environment: "Production", verbosity: "none" }), "server");
  const send = (type, fields) => library.receive(id, channel, { type, stateVersion: ++stateVersion, ...fields });
  send("snapshot", { generation: 0, revision: 0, presentation: {} });
  send("value", { generation: 0, revision: 0, directive: "apply", value: "2024-02-28" });
  blur();assert.equal(commits, 0, "attachment must not commit an early draft");
  allowCore();for (let i = 0; i < 30 && !attached; i++) await new Promise(resolve => window.requestAnimationFrame(resolve));
  assert.equal(attached, true);
  host.setAttribute("data-awc-date-draft", "");
  blur(false);blur(true, host);assert.equal(commits, 0, "ignore synthetic and non-editor blur");
  input.dispatchEvent(new window.CompositionEvent("compositionstart", { bubbles: true, composed: true }));
  blur();assert.equal(commits, 0, "active composition is never committed by blur");
  input.dispatchEvent(new window.CompositionEvent("compositionend", { bubbles: true, composed: true }));
  blur();await new Promise(resolve => window.requestAnimationFrame(resolve));
  assert.equal(commits, recovered ? 1 : 0);
  assert.deepEqual(edits.map(e => e.value), recovered ? ["2024-02-29"] : []);
  blur();assert.equal(commits, recovered ? 1 : 0, "a native change followed by blur cannot duplicate the commit");
  library.disconnect(id, channel);assert.equal(blurs.size, 0, "dispose removes the blur listener");
});
