import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { checkPresentation, listenToTextField, metadata } = await loadModules([
  "./client/src/protocol/presentation.ts",
  "./client/src/text-field-events.ts",
  "./client/src/generated/metadata.ts",
]);
const tag = "awc-text-field";

test("presentation admits only generated plain-text slots and a boolean input notification option", () => {
  const kind = metadata[tag];
  const defaults = checkPresentation({}, kind);
  assert.equal(defaults.slots.size, 0);
  assert.equal(defaults.notifyInput, false);

  const text = "<img src=x onerror=alert(1)>";
  const checked = checkPresentation({ slots: { "leading-icon": text, "clear-icon": "" }, notifyInput: true }, kind);
  assert.deepEqual([...checked.slots], [["leading-icon", text], ["clear-icon", ""]]);
  assert.equal(checked.notifyInput, true);
  assert.equal(checkPresentation({ notifyInput: false }, kind).notifyInput, false);
  for (const slots of [{ "awc-browser-placeholder": "placeholder" }, { "leading-icon": false }, { "clear-icon": null }, []]) {
    assert.throws(() => checkPresentation({ slots }, kind), error => error.member === "presentation.slots");
  }
  for (const notifyInput of ["true", 1, null, []]) {
    assert.throws(() => checkPresentation({ notifyInput }, kind), error => error.member === "presentation.notifyInput");
  }
});

test("subscribed input forwards the edit first and notifies live drafts in change timing", (t) => {
  const { window } = new JSDOM(`<${tag}></${tag}>`);
  t.after(() => window.close());
  const host = window.document.querySelector(tag);
  host.value = "initial";
  const calls = [];
  const listeners = listenToTextField(window, host, {
    tag,
    edit: (value) => calls.push(["edit", value]),
    command: (name, payload) => calls.push(["command", name, payload]),
    notify: (name, payload) => calls.push(["notify", name, payload]),
    report: () => assert.fail("an input could not be forwarded"),
  }, "input", true);
  const fireInput = (detail) => host.dispatchEvent(new window.CustomEvent("mdInput", { detail }));

  host.value = "first draft";
  fireInput("Core detail");
  fireInput("Repeated Core detail");
  listeners.updateTiming("change", true);
  host.value = "change draft";
  fireInput("change draft");
  host.dispatchEvent(new window.FocusEvent("blur"));
  listeners.updateTiming("input");
  host.value = "unsubscribed";
  fireInput("unsubscribed");
  listeners.release();
  fireInput("removed");

  assert.deepEqual(calls, [
    ["edit", "first draft"],
    ["notify", "mdInput", { detail: "Core detail" }],
    ["notify", "mdInput", { detail: "Repeated Core detail" }],
    ["notify", "mdInput", { detail: "change draft" }],
    ["edit", "change draft"],
    ["command", "mdChange", { detail: "change draft" }],
    ["edit", "unsubscribed"],
  ]);
});

test("a captured draft commits on blur against the separately seeded model baseline", (t) => {
  const { window } = new JSDOM(`<${tag}></${tag}>`);
  t.after(() => window.close());
  const host = window.document.querySelector(tag);
  host.value = "captured before attach";
  const calls = [];
  const listeners = listenToTextField(window, host, {
    tag,
    edit: (value) => calls.push(["edit", value]),
    command: (name, payload) => calls.push(["command", name, payload]),
    notify: () => assert.fail("input notifications are disabled"),
    report: () => assert.fail("an event could not be forwarded"),
  }, "change", false, { lastCommitted: null });
  t.after(() => listeners.release());

  assert.deepEqual(calls, []);
  host.dispatchEvent(new window.FocusEvent("blur"));
  host.dispatchEvent(new window.FocusEvent("blur"));
  assert.deepEqual(calls, [
    ["edit", "captured before attach"],
    ["command", "mdChange", { detail: "captured before attach" }],
  ]);
});

test("a captured composition blocks Enter until the native editor ends it", async (t) => {
  const { window } = new JSDOM(`<${tag}></${tag}>`);
  t.after(() => window.close());
  const host = window.document.querySelector(tag);
  const editor = window.document.createElement("input");
  editor.setAttribute("part", "input");
  host.attachShadow({ mode: "open" }).append(editor);
  host.value = "captured composition";
  editor.value = host.value;
  const calls = [];
  const listeners = listenToTextField(window, host, {
    tag,
    edit: (value) => calls.push(["edit", value]),
    command: (name, payload) => calls.push(["command", name, payload]),
    notify: () => assert.fail("input notifications are disabled"),
    report: () => assert.fail("an event could not be forwarded"),
  }, "change", false, { lastCommitted: "committed", composing: true });
  t.after(() => listeners.release());
  const enter = () => editor.dispatchEvent(new window.KeyboardEvent("keydown", {
    key: "Enter", bubbles: true, composed: true, cancelable: true,
  }));

  assert.equal(enter(), true);
  await setTimeout(10);
  assert.deepEqual(calls, []);
  editor.dispatchEvent(new window.CompositionEvent("compositionend", { bubbles: true, composed: true }));
  assert.equal(enter(), true);
  await setTimeout(10);
  assert.deepEqual(calls, [
    ["edit", "captured composition"],
    ["command", "mdChange", { detail: "captured composition" }],
  ]);
});

test("duplicate Core input after a native reset preserves the authoritative repair", t => {
  const { window } = new JSDOM(`<${tag}></${tag}>`);
  t.after(() => window.close());
  const host = window.document.querySelector(tag);
  host.value = "committed";
  const edits = [];
  let canRepair;
  const listeners = listenToTextField(window, host, {
    tag,
    edit: value => edits.push(value),
    command: () => undefined,
    notify: () => assert.fail("input notifications are disabled"),
    nonEdit: (_, current) => { canRepair = current; },
    report: () => assert.fail("could not forward a Core event"),
  }, "input");
  t.after(() => listeners.release());

  host.value = "browser reset";
  host.dispatchEvent(new window.CustomEvent("awc-form-lifecycle", {
    detail: { source: "formReset", value: host.value },
  }));
  host.dispatchEvent(new window.CustomEvent("mdInput", { detail: host.value }));
  assert.equal(canRepair(), true);
  assert.deepEqual(edits, []);

  host.value = "new draft";
  host.dispatchEvent(new window.CustomEvent("mdInput", { detail: host.value }));
  assert.equal(canRepair(), false);
  assert.deepEqual(edits, ["new draft"]);
});
