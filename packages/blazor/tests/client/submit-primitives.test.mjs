import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createRuntimeDelivery, listenToTextField, createSubmitReplay } = await loadModules([
  "./client/src/runtime-delivery.ts",
  "./client/src/text-field-events.ts",
  "./client/src/submit-replay.ts",
]);

const controlId = "a".repeat(32);
const connectionId = "b".repeat(32);
const buttonId = "c".repeat(32);
const buttonConnectionId = "d".repeat(32);
const replacementId = "e".repeat(32);
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Development", verbosity: "none" });

function endpoint() {
  const calls = [];
  return {
    calls,
    invokeMethodAsync(method, payload) {
      assert.equal(method, "Receive");
      return new Promise((resolve, reject) => calls.push({ message: JSON.parse(payload), resolve, reject }));
    },
  };
}

async function drainContinuations() {
  for (let index = 0; index < 20; index++) await Promise.resolve();
}

test("a submit cut sees a coalesced text Edit still queued behind another adapter", async () => {
  const bind = createRuntimeDelivery(undefined);
  const text = bind({ onMessage() {} });
  const button = bind({ onMessage() {} });
  const textEndpoint = endpoint();
  const buttonEndpoint = endpoint();
  text.module.connect(controlId, connectionId, textEndpoint, connected, "server");
  button.module.connect(buttonId, buttonConnectionId, buttonEndpoint, connected, "server");

  assert.deepEqual(text.submitCut(controlId, connectionId), {});
  const command = button.command(buttonId, "mdClick", null);
  text.edit(controlId, "first draft");
  text.edit(controlId, "latest draft");

  const cut = text.submitCut(controlId, connectionId);
  assert.deepEqual(cut, { after: { bindingGeneration: 0, baseRevision: 0, sequence: 2 } });
  assert.equal(textEndpoint.calls.length, 0);
  assert.equal(buttonEndpoint.calls.length, 1);
  assert.equal(text.submitCut(controlId, replacementId), undefined);

  buttonEndpoint.calls[0].resolve(null);
  assert.equal(await command, "delivered");
  await drainContinuations();
  assert.deepEqual(textEndpoint.calls.map(call => call.message.value), ["latest draft"]);
  textEndpoint.calls[0].resolve(null);
  await drainContinuations();
  assert.deepEqual(text.submitCut(controlId, connectionId), cut);
});

test("a submit cut survives view acknowledgement but never follows a superseded binding or connection", async () => {
  const bind = createRuntimeDelivery(undefined);
  const text = bind({ onMessage() {} });
  const transport = endpoint();
  text.module.connect(controlId, connectionId, transport, connected, "server");
  text.edit(controlId, "draft");
  const outcome = { type: "outcome", kind: "accepted", stateVersion: 2, sequence: 1 };
  transport.calls[0].resolve(JSON.stringify(outcome));
  await drainContinuations();

  assert.equal(text.takeCurrentEdit(controlId, outcome).value, "draft");
  assert.deepEqual(text.submitCut(controlId, connectionId), {
    after: { bindingGeneration: 0, baseRevision: 0, sequence: 1 },
  });
  text.module.receive(controlId, connectionId, JSON.stringify({
    type: "value", stateVersion: 3, generation: 0, revision: 1, directive: "apply", value: "reset",
  }));
  assert.deepEqual(text.submitCut(controlId, connectionId), {});

  const replacement = endpoint();
  text.module.connect(controlId, replacementId, replacement, connected, "server");
  assert.equal(text.submitCut(controlId, connectionId), undefined);
  assert.deepEqual(text.submitCut(controlId, replacementId), {});
  text.edit(controlId, "replacement draft");
  assert.deepEqual(text.submitCut(controlId, replacementId), {
    after: { bindingGeneration: 0, baseRevision: 0, sequence: 2 },
  });
  replacement.calls[0].reject(new Error("Transport stopped"));
  await drainContinuations();
  assert.equal(text.submitCut(controlId, replacementId), undefined);
});

test("submit prepares a change-mode draft once and leaves IME candidates alone", (t) => {
  const { window } = new JSDOM("<awc-text-field></awc-text-field>");
  t.after(() => window.close());
  const host = window.document.querySelector("awc-text-field");
  const editor = window.document.createElement("input");
  editor.setAttribute("part", "input");
  host.attachShadow({ mode: "open" }).append(editor);
  host.value = "model";
  const calls = [];
  const events = listenToTextField(window, host, {
    tag: "awc-text-field",
    edit: value => calls.push(["edit", value]),
    command: (name, payload) => calls.push([name, payload.detail]),
    notify: () => assert.fail("submit should not replay a notification"),
    report: () => assert.fail("submit should not report an error"),
  }, "change");

  editor.dispatchEvent(new window.CompositionEvent("compositionstart", { bubbles: true, composed: true }));
  host.value = editor.value = "latest draft";
  assert.equal(events.prepareForSubmit(), "composing");
  assert.deepEqual(calls, []);
  editor.dispatchEvent(new window.CompositionEvent("compositionend", { bubbles: true, composed: true }));
  assert.equal(events.prepareForSubmit(), "ready");
  assert.equal(events.prepareForSubmit(), "ready");
  host.dispatchEvent(new window.FocusEvent("blur"));
  assert.deepEqual(calls, [["edit", "latest draft"], ["mdChange", "latest draft"]]);

  events.release();
  host.value = "later";
  assert.equal(events.prepareForSubmit(), "unavailable");
  assert.equal(calls.length, 2);
});

test("native replay keeps an external submitter and consumes the bypass once", (t) => {
  const { window } = new JSDOM(`
    <form id="target"><input required value="valid"></form>
    <form id="other"></form>
    <button id="save" form="target" name="intent" value="save" formnovalidate>Save</button>`);
  t.after(() => window.close());
  const document = window.document;
  const form = document.querySelector("#target");
  const other = document.querySelector("#other");
  const submitter = document.querySelector("#save");
  form.requestSubmit = () => assert.fail("use the native prototype even when the form shadows it");
  const registry = createSubmitReplay(window);
  const released = [];
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    assert.equal(registry.consume(event), true);
    assert.equal(registry.consume(event), false);
    assert.equal(registry.replay(form, submitter), false);
    assert.equal(registry.consume(new window.SubmitEvent("submit", { submitter })), false);
    released.push(event.submitter);
  });

  assert.equal(registry.replay(form, submitter), true);
  assert.equal(registry.replay(form, null), true);
  assert.deepEqual(released, [submitter, null]);
  assert.equal(released[0].name, "intent");
  assert.equal(released[0].value, "save");
  assert.equal(released[0].formNoValidate, true);
  assert.equal(registry.replay(other, submitter), false);
  submitter.remove();
  assert.equal(registry.replay(form, submitter), false);
});

test("failed native validation cannot leak the replay bypass to a later ordinary submit", (t) => {
  const { window } = new JSDOM('<form><input required><button>Save</button></form>');
  t.after(() => window.close());
  const form = window.document.querySelector("form");
  const registry = createSubmitReplay(window);
  const events = [];
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    events.push(registry.consume(event));
  });
  assert.equal(registry.replay(form, null), true);
  assert.deepEqual(events, []);
  form.querySelector("input").value = "valid";
  form.requestSubmit();
  assert.deepEqual(events, [false]);
});
