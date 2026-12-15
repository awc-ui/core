import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadProtocol } from "./support/bundle.mjs";

// Story 1.15 (FR-21): listeners on the Core element itself. A Core element sits
// inside a shadow root, as in an embedding host; the endpoint is a fake whose
// calls stay pending; the console is injected; no timers.
const { createDelivery, diagnostics, eventPayload, listen } = await loadProtocol();

const A = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

async function flush() {
  for (let index = 0; index < 20; index++) await null;
}

function page(t) {
  const { window } = new JSDOM("<!doctype html><div id=\"host\"></div>", { url: "http://localhost/" });
  t.after(() => window.close());
  const errors = [];
  window.addEventListener("error", (event) => errors.push(event.error ?? event.message));
  const host = window.document.getElementById("host");
  const shadow = host.attachShadow({ mode: "open" });
  const menu = window.document.createElement("awc-menu");
  const field = window.document.createElement("awc-text-field");
  shadow.append(menu, field);
  return { window, document: window.document, menu, field, errors };
}

function connected(tag = "awc-menu") {
  const calls = [];
  const lines = [];
  const output = {
    error: (text) => lines.push(["error", text]),
    warn: (text) => lines.push(["warn", text]),
    info: (text) => lines.push(["info", text]),
    debug: (text) => lines.push(["debug", text]),
  };
  const delivery = createDelivery({ onMessage() {}, console: output });
  const endpoint = {
    invokeMethodAsync(identifier, json) {
      calls.push(JSON.parse(json));
      return new Promise((resolve) => calls.at(-1).resolve = resolve);
    },
  };
  delivery.module.connect(A, "1".repeat(32), endpoint, JSON.stringify({ type: "connected", stateVersion: 1, environment: "Development", verbosity: "warning" }), "server");
  const sent = () => calls.map(({ resolve, ...message }) => message);
  return { calls, sent, lines, sink: delivery.sink(A, tag) };
}

test("Non-bubbling: an uncomposed, non-bubbling event on a Core element inside a shadow root reaches .NET; a document listener sees nothing", (t) => {
  const { window, document, menu } = page(t);
  const { sent, sink } = connected();
  const seen = [];
  document.addEventListener("mdOpen", (event) => seen.push(event.type), true);
  document.addEventListener("mdOpen", (event) => seen.push(event.type));
  listen(menu, [{ name: "mdOpen", class: "command" }, { name: "mdClose", class: "command" }], sink);

  menu.dispatchEvent(new window.CustomEvent("mdOpen", { bubbles: false, composed: false }));
  assert.deepEqual(sent(), [{ type: "command", name: "mdOpen", payload: { detail: null } }]);
  assert.deepEqual(seen, [], "the event never left the shadow root");
});

test("Nesting: a nested Core element's bubbling event never fires the ancestor's routes", (t) => {
  const { window, menu, errors } = page(t);
  const { sent, sink } = connected("awc-select");
  const inner = window.document.createElement("awc-menu");
  menu.append(inner);
  listen(menu, [{ name: "mdClose", class: "command" }, { name: "mdChange", class: "value", property: "value" }], sink);
  inner.dispatchEvent(new window.CustomEvent("mdClose", { bubbles: true, composed: true }));
  inner.dispatchEvent(new window.CustomEvent("mdChange", { bubbles: true, composed: true, detail: "x" }));
  assert.deepEqual(sent(), [], "the inner element is its own control");
  menu.dispatchEvent(new window.CustomEvent("mdClose", { bubbles: true, composed: true }));
  assert.deepEqual(sent(), [{ type: "command", name: "mdClose", payload: { detail: null } }]);
  assert.deepEqual(errors, []);
});

test("A value route edits with the element's property as it is; the detail is not used and nothing is converted", (t) => {
  const { window, field } = page(t);
  const { calls, sent, sink } = connected("awc-text-field");
  listen(field, [{ name: "mdInput", class: "value", property: "value" }], sink);
  field.value = "ab";
  field.dispatchEvent(new window.CustomEvent("mdInput", { bubbles: true, composed: true, detail: "ignored" }));
  calls[0].resolve(null);
  assert.deepEqual(sent(), [{ type: "edit", controlId: A, bindingGeneration: 0, baseRevision: 0, sequence: 1, value: "ab" }]);

  const { calls: numbers, sent: sentNumbers, sink: numberSink } = connected("awc-slider");
  const slider = window.document.createElement("awc-slider");
  slider.value = 42;
  listen(slider, [{ name: "mdChange", class: "value", property: "value" }], numberSink);
  slider.dispatchEvent(new window.CustomEvent("mdChange"));
  assert.equal(sentNumbers()[0].value, 42);
  assert.equal(numbers.length, 1);
});

test("An event that cannot be forwarded is reported as EventNotForwarded instead of throwing in the listener", (t) => {
  const { window, field, errors } = page(t);
  const { sent, lines, sink } = connected("awc-text-field");
  listen(field, [{ name: "mdInput", class: "value", property: "value" }], sink);
  field.value = { not: "a control value" };
  field.dispatchEvent(new window.CustomEvent("mdInput", { bubbles: true, composed: true }));
  assert.deepEqual(errors, [], "nothing escaped the listener");
  assert.deepEqual(sent(), [{ type: "diagnostic", id: diagnostics.eventNotForwarded.id, args: ["mdInput", "awc-text-field"] }]);
  assert.equal(lines.length, 1);
  assert.match(lines[0][1], /^AWC2005: The mdInput event of awc-text-field was not forwarded to \.NET/);
});

test("A detail is made JSON-safe: an Event is {}, a Date its ISO string, and what JSON cannot carry is dropped", async (t) => {
  const { window, menu, errors } = page(t);
  const { calls, sent, sink } = connected();
  listen(menu, [{ name: "mdOpen", class: "command" }, { name: "mdClose", class: "notification" }], sink);
  menu.dispatchEvent(new window.CustomEvent("mdOpen", { detail: new window.MouseEvent("click", { clientX: 3 }) }));
  assert.deepEqual(sent()[0], { type: "command", name: "mdOpen", payload: { detail: {} } });
  calls[0].resolve(null);
  await flush();
  menu.dispatchEvent(new window.CustomEvent("mdClose", { detail: new Date(Date.UTC(2026, 10, 26)) }));
  assert.deepEqual(sent()[1].payload, { detail: "2026-11-26T00:00:00.000Z" });
  assert.deepEqual(errors, []);

  class Selection { constructor() { this.start = 1; } }
  const cycle = { name: "loop" };
  cycle.self = cycle;
  let deep = { leaf: 1 };
  for (let level = 0; level < 40; level++) deep = { deep };
  assert.deepEqual(eventPayload(undefined), { detail: null });
  assert.deepEqual(eventPayload(Number.NaN), { detail: null });
  assert.deepEqual(eventPayload("a\ud800"), { detail: "a�" });
  assert.deepEqual(eventPayload(new Selection()), { detail: null });
  assert.deepEqual(eventPayload(new Date(Number.NaN)), { detail: null });
  assert.deepEqual(eventPayload({
    keep: 1, fn() {}, symbol: Symbol("s"), big: 1n, instance: new Selection(), element: menu, map: new Map(), nan: Number.POSITIVE_INFINITY,
    list: [undefined, () => 1, "x", new Selection()], "\udc00key": true, nested: Object.assign(Object.create(null), { a: 1 }),
  }), { detail: { keep: 1, nan: null, list: [null, null, "x", null], "�key": true, nested: { a: 1 } } });
  assert.doesNotThrow(() => JSON.stringify(eventPayload(cycle)), "a cycle is cut at the catalog's depth");
  assert.doesNotThrow(() => JSON.stringify(eventPayload(deep)));
  const json = JSON.stringify(eventPayload({ __proto__: null, ["__proto__"]: 1 }));
  assert.equal(JSON.parse(json).detail.__proto__, 1, "an own __proto__ member stays a member");
});

test("A notification sends {detail} even when the event is uncomposed, and a child key goes with it", async (t) => {
  const { window, field, menu } = page(t);
  const { calls, sent, sink } = connected();
  listen(field, [{ name: "mdValidityChange", class: "notification" }], sink);
  const detail = { valid: false, validationMessage: "Required", flags: { valueMissing: true } };
  field.dispatchEvent(new window.CustomEvent("mdValidityChange", { bubbles: true, composed: false, detail }));
  assert.deepEqual(sent()[0], { type: "notification", name: "mdValidityChange", payload: { detail } });

  const dispose = listen(menu, [{ name: "mdClose", class: "command" }], sink, "option-2");
  menu.dispatchEvent(new window.CustomEvent("mdClose", { bubbles: false, composed: false, detail: 0 }));
  dispose();
  assert.equal(sent().length, 1, "the command waits until the notification's send settles");
  calls[0].resolve(null);
  await flush();
  assert.deepEqual(sent()[1], { type: "command", name: "mdClose", payload: { detail: 0 }, childKey: "option-2" });
});

test("The disposer removes every listener once, and invalid arguments are TypeErrors", (t) => {
  const { window, menu } = page(t);
  const { sent, sink } = connected();
  const dispose = listen(menu, [{ name: "mdOpen", class: "command" }, { name: "mdClose", class: "notification" }], sink);
  dispose();
  dispose();
  menu.dispatchEvent(new window.CustomEvent("mdOpen"));
  menu.dispatchEvent(new window.CustomEvent("mdClose"));
  assert.deepEqual(sent(), []);

  assert.throws(() => listen({}, [], sink), TypeError);
  assert.throws(() => listen(menu, null, sink), TypeError);
  assert.throws(() => listen(menu, [], { edit() {}, command() {}, notify() {} }), TypeError, "a sink needs a tag and report");
  assert.throws(() => listen(menu, [{ name: "mdInput", class: "value" }], sink), TypeError, "a value route needs a property");
  assert.throws(() => listen(menu, [{ name: "mdChange", class: "value", property: "value" }], sink, "option-1"), TypeError,
    "a registration-only child has no bound value");
  assert.throws(() => listen(menu, [{ name: "mdOpen", class: "other" }], sink), TypeError);
  assert.throws(() => listen(menu, [{ name: "", class: "command" }], sink), TypeError);
  assert.throws(() => listen(menu, [], sink, ""), TypeError);
});
