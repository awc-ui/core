import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { bundleOptions } from "../../client/build.mjs";
import { findTextHooks } from "../../scripts/test-hooks.mjs";
import { loadModules, packageRoot, readFixture } from "./support/bundle.mjs";

// Story 1.16 (AD-5; FR-28, FR-29, FR-60): the single-writer reconciler and the
// presentation schema, in jsdom. One test per row of the spec's I/O matrix, the
// presentation fixture replay, and the bundle and source scans. Real Core in
// three engines is tests/browser/reconcile.spec.mjs.
const { acquireInertGuard, createReconciler, checkPresentation, PresentationError, PRESENTATION_MEMBERS, metadata, diagnostics } = await loadModules([
  "./client/src/inert-guard.ts",
  "./client/src/reconcile.ts",
  "./client/src/protocol/presentation.ts",
  "./client/src/generated/metadata.ts",
  "./client/src/generated/diagnostics.ts",
]);

const TAG = "awc-text-field";
/** Core's internal host class keeps the md- spelling; the tag does not. */
const HOST = "md-text-field";
const KIND = { tag: TAG, ...metadata[TAG] };
const IGNORED = diagnostics.consumerMetadataIgnored.id;
const SOURCES = ["client/src/reconcile.ts", "client/src/protocol/presentation.ts"];

// Core's values before any write, for the properties the tests read.
const DEFAULTS = { label: "", error: false, supportingText: "", disabled: false, clearable: false, multiline: false };

/**
 * Defines a stand-in for Core's element whose property accessors record every
 * assignment; the setters of `throws` record the attempt, then throw.
 */
function defineCore(window, sets, { throws = [] } = {}) {
  class Core extends window.HTMLElement {}
  for (const name of Object.keys(KIND.properties)) {
    const slot = Symbol(name);
    Object.defineProperty(Core.prototype, name, {
      configurable: true,
      get() { return Object.hasOwn(this, slot) ? this[slot] : DEFAULTS[name]; },
      set(value) {
        sets.push([name, value]);
        if (throws.includes(name)) throw new Error(`setter ${name}`);
        this[slot] = value;
      },
    });
  }
  window.customElements.define(TAG, Core);
}

const copy = (value) => JSON.parse(JSON.stringify(value));

/**
 * A page with one Core host inside a Shell, a recorder of every DOM mutation
 * under the Shell, every property assignment, and every listener added to or
 * removed from the host, the Shell, the document, and the window.
 */
function page(t, { host = `<${TAG} id="field"></${TAG}>`, define = true, throws = [], wrapScope = (scope) => scope, onEvent, onDiagnostic } = {}) {
  const { window } = new JSDOM(`<!doctype html><div class="form"><awc-shell data-awc-id="c1" data-awc-kind="${TAG}" data-awc-mode="shell">${host}</awc-shell></div>`, { url: "http://localhost/" });
  t.after(() => window.close());
  const { document } = window;
  const shell = document.querySelector("awc-shell");
  const element = shell.firstElementChild;
  const sets = [];
  if (define) defineCore(window, sets, { throws });
  const listenerCalls = [];
  for (const [label, target] of [["host", element], ["shell", shell], ["document", document], ["window", window]]) {
    for (const method of ["addEventListener", "removeEventListener"]) {
      const original = target[method];
      target[method] = function (...args) {
        listenerCalls.push({ target: label, method, type: args[0], options: args[2] });
        return original.apply(this, args);
      };
    }
  }
  const observer = new window.MutationObserver(() => {});
  observer.observe(shell, { attributes: true, attributeOldValue: true, childList: true, subtree: true, characterData: true });
  const events = [];
  const reports = [];
  const scope = wrapScope({ customElements: window.customElements, document });
  const reconciler = createReconciler({
    scope,
    host: element,
    kind: KIND,
    onEvent: onEvent ?? ((name, event) => events.push({ name, event })),
    onDiagnostic: (id, args) => {
      reports.push([id, [...args]]);
      onDiagnostic?.(id, args);
    },
  });
  const take = () => observer.takeRecords();
  const reset = () => {
    take();
    sets.length = 0;
    listenerCalls.length = 0;
    events.length = 0;
    reports.length = 0;
  };
  const apply = (presentation) => reconciler.apply(copy(presentation));
  return { window, document, shell, host: element, scope, reconciler, apply, take, reset, sets, listenerCalls, events, reports };
}

const tokens = (value) => new Set((value ?? "").split(/[\t\n\f\r ]+/).filter(Boolean));
const classes = (host) => [...host.classList];
const ignored = (member, reason) => [IGNORED, ["MdTextField", member, reason]];

// Each class record of a take as { removed, added } token lists, from its old value to the next one.
function classChanges(records, host) {
  const list = records.filter((record) => record.attributeName === "class");
  return list.map((record, index) => {
    const before = tokens(record.oldValue);
    const after = tokens(index + 1 < list.length ? list[index + 1].oldValue : host.getAttribute("class"));
    return { removed: [...before].filter((token) => !after.has(token)), added: [...after].filter((token) => !before.has(token)) };
  });
}

// ---------------------------------------------------------------- matrix rows

test("Re-render: after the first apply, the same presentation applied 100 times writes nothing and adds no listener", (t) => {
  const p = page(t, { host: `<${TAG} id="field" class="${HOST} hydrated"></${TAG}>` });
  const presentation = {
    class: "field wide", style: "color: red; margin-top: 1px",
    attributes: { title: "t", "data-testid": "email" },
    properties: { label: "Email", error: true, supportingText: "" },
    events: ["focus", "blur"],
  };
  p.apply(presentation);
  assert.ok(p.take().length > 0 && p.sets.length > 0, "the first apply writes");
  p.reset();
  for (let index = 0; index < 100; index++) p.apply(presentation);
  assert.deepEqual(p.take(), [], "no DOM write");
  assert.deepEqual(p.sets, [], "no property assignment");
  assert.deepEqual(p.listenerCalls, [], "no listener added or removed");
  assert.deepEqual(p.reports, []);
});

test("Class change: applied \"a b\", next \"a c\" removes b and adds c, one token per write, and no other token changes", (t) => {
  const p = page(t, { host: `<${TAG} class="${HOST} hydrated"></${TAG}>` });
  p.apply({ class: "a b" });
  p.reset();
  p.apply({ class: "a c" });
  assert.deepEqual(classChanges(p.take(), p.host), [{ removed: ["b"], added: [] }, { removed: [], added: ["c"] }]);
  assert.deepEqual(classes(p.host), [HOST, "hydrated", "a", "c"]);
});

test("Classes after the first apply: a token another writer placed is not owned, and one another writer removed is not the reconciler's", (t) => {
  const p = page(t, { host: `<${TAG} class="${HOST} hydrated"></${TAG}>` });
  p.apply({ class: "a c" });
  // Another writer's d survives when the consumer drops d.
  p.host.classList.add("d");
  p.reset();
  p.apply({ class: "a c d" });
  assert.deepEqual(p.take(), [], "a token already on the host is not written again");
  p.apply({ class: "a c" });
  assert.deepEqual(classes(p.host), [HOST, "hydrated", "a", "c", "d"]);
  // Another writer removes owned a, then the snapshot drops a: no class record.
  p.host.classList.remove("a");
  p.reset();
  p.apply({ class: "c" });
  assert.deepEqual(p.take(), []);
  // Another writer removes owned c, then the same snapshot is re-applied: no record, and c is not re-added.
  p.host.classList.remove("c");
  p.reset();
  p.apply({ class: "c" });
  assert.deepEqual(p.take(), []);
  assert.deepEqual(classes(p.host), [HOST, "hydrated", "d"]);
  // Another writer then puts c back: it is theirs, so it survives when the consumer drops c.
  p.host.classList.add("c");
  p.apply({ class: "c" });
  p.apply({});
  assert.deepEqual(classes(p.host), [HOST, "hydrated", "d", "c"]);
});

test("No class: an absent, null, or empty class removes every token the reconciler owns and nothing else", (t) => {
  for (const next of [{}, { class: null }, { class: "" }]) {
    const p = page(t, { host: `<${TAG} class="${HOST} hydrated sc-awc-text-field-h"></${TAG}>` });
    p.apply({ class: "a  b\tc" });
    p.host.classList.add(`${HOST}--focused`); // Core
    p.reset();
    p.apply(next);
    assert.deepEqual(classChanges(p.take(), p.host).map((change) => change.removed), [["a"], ["b"], ["c"]], JSON.stringify(next));
    assert.deepEqual(classes(p.host), [HOST, "hydrated", "sc-awc-text-field-h", `${HOST}--focused`]);
  }
});

test("First apply on an adopted host: its non-reserved tokens are the baseline, so b is removed and Core's tokens are kept", (t) => {
  const p = page(t, { host: `<${TAG} class="${HOST} hydrated sc-awc-text-field-h a b"></${TAG}>` });
  p.apply({ class: "a" });
  assert.deepEqual(classChanges(p.take(), p.host), [{ removed: ["b"], added: [] }]);
  assert.deepEqual(classes(p.host), [HOST, "hydrated", "sc-awc-text-field-h", "a"]);
  assert.deepEqual(p.reports, []);
});

test("Reserved class: x is added, md-text-field--error is not written, and the class member is reported once", (t) => {
  const p = page(t, { host: `<${TAG} class="${HOST} hydrated"></${TAG}>` });
  p.apply({ class: `${HOST}--error x` });
  assert.deepEqual(classes(p.host), [HOST, "hydrated", "x"]);
  assert.deepEqual(p.reports, [ignored("class", "reserved")]);
  // Once per control per (member, name): a returning token is not reported again...
  p.apply({ class: "x" });
  p.apply({ class: `${HOST}--error x` });
  assert.equal(p.reports.length, 1);
  // ...and a new reserved token is.
  p.apply({ class: `${HOST}--error sc-awc-x x` });
  assert.equal(p.reports.length, 2);
  assert.ok(p.reports.every(([id, args]) => id === IGNORED && args[1] === "class" && args[2] === "reserved"));
  // A reserved token Core holds is never removed.
  p.host.classList.add(`${HOST}--error`);
  p.apply({ class: "" });
  assert.deepEqual(classes(p.host), [HOST, "hydrated", `${HOST}--error`]);
});

test("Attributes: {id: e, title: t}, then {id: f}, sets id to f and removes title", (t) => {
  const p = page(t);
  p.host.removeAttribute("id");
  p.apply({ attributes: { id: "e", title: "t" } });
  assert.equal(p.host.getAttribute("id"), "e");
  assert.equal(p.host.getAttribute("title"), "t");
  p.reset();
  p.apply({ attributes: { id: "f" } });
  assert.equal(p.host.getAttribute("id"), "f");
  assert.equal(p.host.hasAttribute("title"), false);
  assert.deepEqual(p.take().map((record) => [record.attributeName, record.oldValue]), [["title", "t"], ["id", "e"]]);
  assert.deepEqual(p.reports, []);
});

test("Style: applied color:red;margin:1px, next color:blue, sets color and removes margin; other declarations stay", (t) => {
  const p = page(t, { host: `<${TAG} style="--md-text-field-focus-inset: -1px"></${TAG}>` });
  p.apply({ style: "color:red;margin:1px" });
  assert.equal(p.host.style.getPropertyValue("color"), "red");
  assert.equal(p.host.style.getPropertyValue("margin"), "1px");
  p.apply({ style: "color:blue" });
  assert.equal(p.host.style.getPropertyValue("color"), "blue");
  assert.equal(p.host.style.getPropertyValue("margin"), "");
  assert.equal(p.host.style.getPropertyValue("--md-text-field-focus-inset"), "-1px", "a declaration Core wrote is never touched");
  assert.deepEqual(p.reports, []);
});

test("Value held by another writer: neither overwritten nor removed, reported once; on first apply an equal value is adopted", (t) => {
  // A custom property another writer holds.
  const styled = page(t, { host: `<${TAG} style="--field-accent: green"></${TAG}>` });
  styled.apply({ style: "--field-accent: blue; color: red" });
  assert.equal(styled.host.style.getPropertyValue("--field-accent"), "green");
  assert.equal(styled.host.style.getPropertyValue("color"), "red");
  assert.deepEqual(styled.reports, [ignored("style", "held")]);
  styled.apply({ style: "--field-accent: blue; color: red" });
  styled.apply({ style: "--field-accent: navy; color: blue" });
  assert.equal(styled.reports.length, 1, "not repeated while it persists");
  styled.apply({ style: "" });
  assert.equal(styled.host.style.getPropertyValue("--field-accent"), "green", "not removed");
  assert.equal(styled.host.style.getPropertyValue("color"), "");

  // An attribute another writer holds.
  const held = page(t, { host: `<${TAG} title="core"></${TAG}>` });
  held.apply({ attributes: { title: "mine" } });
  assert.equal(held.host.getAttribute("title"), "core");
  assert.deepEqual(held.reports, [ignored("attribute", "held")]);
  held.apply({ attributes: { title: "mine" } });
  held.apply({ attributes: { title: "mine again" } });
  assert.equal(held.reports.length, 1);
  held.apply({});
  assert.equal(held.host.getAttribute("title"), "core", "not removed");

  // Adopted on the first apply, then owned: changed and removed.
  const adopted = page(t, { host: `<${TAG} title="same" style="color: red"></${TAG}>` });
  adopted.apply({ attributes: { title: "same" }, style: "color: red" });
  assert.deepEqual(adopted.take(), [], "adopting writes nothing");
  adopted.apply({ attributes: { title: "next" }, style: "color: blue" });
  assert.equal(adopted.host.getAttribute("title"), "next");
  assert.equal(adopted.host.style.getPropertyValue("color"), "blue");
  adopted.apply({});
  assert.equal(adopted.host.hasAttribute("title"), false);
  assert.equal(adopted.host.style.getPropertyValue("color"), "");
  assert.deepEqual(adopted.reports, []);

  // Only the first apply adopts; a value the reconciler wrote and Core then replaced is Core's.
  const later = page(t);
  later.apply({ attributes: { title: "a" }, style: "color: red" });
  later.host.setAttribute("title", "core");
  later.host.style.setProperty("color", "green");
  later.apply({ attributes: { title: "b" }, style: "color: blue" });
  assert.equal(later.host.getAttribute("title"), "core");
  assert.equal(later.host.style.getPropertyValue("color"), "green");
  assert.deepEqual(later.reports, [ignored("style", "held"), ignored("attribute", "held")]);
  later.apply({});
  assert.equal(later.host.getAttribute("title"), "core");
  assert.equal(later.host.style.getPropertyValue("color"), "green");

  // A removal while another writer holds the value: not removed, and reported.
  const removal = page(t);
  removal.apply({ attributes: { title: "a" }, style: "color: red" });
  removal.host.setAttribute("title", "core");
  removal.host.style.setProperty("color", "green");
  removal.apply({});
  assert.equal(removal.host.getAttribute("title"), "core");
  assert.equal(removal.host.style.getPropertyValue("color"), "green");
  assert.deepEqual(removal.reports, [ignored("style", "held"), ignored("attribute", "held")]);

  // A value another writer removed is not re-asserted while the snapshot keeps it unchanged.
  const removed = page(t);
  removed.apply({ attributes: { title: "a", lang: "en" }, style: "color: red; margin-top: 1px" });
  removed.host.removeAttribute("title");
  removed.host.style.removeProperty("color");
  removed.reset();
  removed.apply({ attributes: { title: "a", lang: "fr" }, style: "color: red; margin-top: 2px" });
  assert.equal(removed.host.hasAttribute("title"), false);
  assert.equal(removed.host.style.getPropertyValue("color"), "");
  assert.deepEqual(removed.take().map((record) => record.attributeName), ["style", "lang"]);
  assert.deepEqual(removed.reports, []);
});

test("Reserved attribute: a generated name, data-awc-*, on*, or an invalid name is not written and reported once", (t) => {
  const p = page(t);
  const before = [...p.host.attributes].map((attribute) => attribute.name);
  p.apply({ attributes: { label: "x", "s-id": "9", slot: "x", "data-awc-id": "x", onclick: "x", ONFOCUS: "x", "a b": "x", "1x": "x", "é": "x", "data-ok": "y" } });
  assert.deepEqual([...p.host.attributes].map((attribute) => attribute.name), [...before, "data-ok"]);
  assert.deepEqual(p.reports, [ignored("attribute", "reserved")], "one report, with the first new name's reason");
  p.apply({ attributes: { label: "x", onclick: "y", "data-ok": "z" } });
  assert.equal(p.reports.length, 1, "not repeated while it persists");
  assert.equal(p.host.getAttribute("data-ok"), "z");
  for (const name of ["label", "s-id", "slot", "data-awc-id", "onclick", "onfocus"]) assert.equal(p.host.hasAttribute(name), false, name);
});

test("Properties: a consumer or semantic property is assigned once when changed; Core's own change is not re-asserted; an absent one is not written", (t) => {
  const p = page(t);
  // First apply: only the values that differ from the element's.
  p.apply({ properties: { label: "", error: true, name: "email" } });
  assert.deepEqual(p.sets, [["error", true], ["name", "email"]]);
  p.reset();
  p.host.error = false; // Core changes its own value.
  p.sets.length = 0;
  p.apply({ properties: { label: "", error: true, name: "email" } });
  assert.deepEqual(p.sets, [], "not re-asserted");
  p.apply({ properties: { label: "Email" } });
  assert.deepEqual(p.sets, [["label", "Email"]], "error and name are absent, so not written");
  assert.equal(p.host.error, false);
  p.sets.length = 0;
  p.apply({ properties: { label: "Email", maxLength: null, rows: 4 } });
  assert.deepEqual(p.sets, [["maxLength", null], ["rows", 4]]);
});

test("Tag not defined: classes, style, and attributes are written now; properties from the latest snapshot once the tag is defined", async (t) => {
  const p = page(t, { define: false });
  p.apply({ class: "a", style: "color: red", attributes: { title: "t" }, properties: { label: "A" } });
  p.apply({ class: "a", style: "color: red", attributes: { title: "t" }, properties: { label: "B", error: true } });
  assert.deepEqual(classes(p.host), ["a"]);
  assert.equal(p.host.style.getPropertyValue("color"), "red");
  assert.equal(p.host.getAttribute("title"), "t");
  assert.equal(Object.hasOwn(p.host, "label"), false, "no property shadows Core's accessor");
  defineCore(p.window, p.sets);
  await p.window.customElements.whenDefined(TAG);
  await Promise.resolve();
  assert.deepEqual(p.sets, [["label", "B"], ["error", true]]);
  p.sets.length = 0;
  p.apply({ class: "a", style: "color: red", attributes: { title: "t" }, properties: { label: "B", error: true } });
  assert.deepEqual(p.sets, []);
  // Released before the definition: nothing is written.
  const released = page(t, { define: false });
  released.apply({ properties: { label: "A" } });
  released.reconciler.release();
  defineCore(released.window, released.sets);
  await released.window.customElements.whenDefined(TAG);
  await Promise.resolve();
  assert.deepEqual(released.sets, []);
});

test("Events: one passive host listener per name; a removed name loses its listener; onEvent runs once per occurrence; preventDefault has no effect", (t) => {
  const p = page(t);
  p.apply({ events: ["focus", "blur"] });
  p.apply({ events: ["focus", "blur"] });
  assert.deepEqual(p.listenerCalls.map(({ target, method, type, options }) => [target, method, type, options?.passive]), [
    ["host", "addEventListener", "focus", true],
    ["host", "addEventListener", "blur", true],
  ]);
  p.listenerCalls.length = 0;
  p.apply({ events: ["focus", "keydown"] });
  assert.deepEqual(p.listenerCalls.map(({ target, method, type }) => [target, method, type]), [
    ["host", "removeEventListener", "blur"],
    ["host", "addEventListener", "keydown"],
  ]);
  const focus = new p.window.FocusEvent("focus");
  p.host.dispatchEvent(focus);
  p.host.dispatchEvent(new p.window.FocusEvent("blur"));
  assert.deepEqual(p.events.map(({ name, event }) => [name, event === focus]), [["focus", true]]);
  // A handler that cancels: the listener is passive, so Core's default stays.
  const prevented = [];
  const target = p.document.createElement(TAG);
  const cancelling = createReconciler({
    scope: p.scope, host: target, kind: KIND,
    onEvent: (name, event) => { event.preventDefault(); prevented.push(event.defaultPrevented); },
    onDiagnostic: () => {},
  });
  cancelling.apply({ events: ["keydown"] });
  const enter = new p.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
  target.dispatchEvent(enter);
  assert.deepEqual(prevented, [false]);
  assert.equal(enter.defaultPrevented, false);
  cancelling.release();
  assert.ok(p.listenerCalls.every((call) => call.target === "host"), "the Shell, the document, and the window get no listener");
});

test("Markup: values reach the DOM only as attribute, property, or declaration text; no node or handler is created", (t) => {
  const markup = "<img src=x onerror=globalThis.pwned=1>";
  const p = page(t);
  p.apply({
    class: `safe ${markup}`,
    style: `content: "${markup}"`,
    attributes: { title: markup, onclick: "globalThis.pwned=1" },
    properties: { label: markup },
  });
  const records = p.take();
  assert.ok(records.every((record) => record.type === "attributes"), "no node was added or removed");
  assert.equal(p.host.children.length, 0);
  assert.equal(p.document.querySelectorAll("img").length, 0);
  assert.equal(p.host.getAttribute("title"), markup);
  assert.equal(p.host.label, markup);
  assert.ok(p.host.classList.contains("<img"));
  assert.equal(p.host.hasAttribute("onclick"), false);
  assert.equal(p.host.onclick, null);
  p.host.click();
  assert.equal(p.window.pwned, undefined);
  assert.deepEqual(p.reports, [ignored("attribute", "reserved")]);
});

test("Malformed: every fixture cause throws TypeError naming its member, and nothing is written, before or after a valid apply", (t) => {
  const fixture = readFixture("presentation.json");
  for (const entry of fixture.invalid) {
    if (entry.host) {
      const { window } = new JSDOM(`<!doctype html><${entry.host}></${entry.host}>`);
      t.after(() => window.close());
      const host = window.document.querySelector(entry.host);
      assert.throws(() => createReconciler({ scope: { customElements: window.customElements, document: window.document }, host, kind: KIND, onEvent() {}, onDiagnostic() {} }),
        (error) => error instanceof TypeError && error instanceof PresentationError && error.member === entry.member, entry.name);
      continue;
    }
    for (const primed of [false, true]) {
      const p = page(t, { host: `<${TAG} class="${HOST} hydrated b"></${TAG}>` });
      if (primed) p.apply({ class: "a", attributes: { title: "t" }, style: "color: red", properties: { label: "L" }, events: ["focus"] });
      p.reset();
      assert.throws(() => p.reconciler.apply(entry.presentation),
        (error) => error instanceof TypeError && error.name === "PresentationError" && error.member === entry.member, entry.name);
      assert.deepEqual(p.take(), [], `${entry.name}: nothing written`);
      assert.deepEqual([p.sets, p.listenerCalls, p.reports], [[], [], []], entry.name);
    }
  }
});

test("Released: after release() the listeners are gone and apply writes nothing", (t) => {
  const p = page(t);
  p.apply({ class: "a", events: ["focus", "blur"] });
  p.reset();
  p.reconciler.release();
  assert.deepEqual(p.listenerCalls.map(({ method, type }) => [method, type]), [["removeEventListener", "focus"], ["removeEventListener", "blur"]]);
  p.listenerCalls.length = 0;
  p.apply({ class: "b", attributes: { title: "t" }, properties: { label: "L" }, events: ["keydown"] });
  p.host.dispatchEvent(new p.window.FocusEvent("focus"));
  assert.deepEqual([p.take(), p.sets, p.listenerCalls, p.events], [[], [], [], []]);
  assert.deepEqual(classes(p.host), ["a"]);
});

// ---------------------------------------------------------------- review 1

test("Reserved declaration: a declaration Core writes on its host is never written, adopted, or removed, and is reported as reserved", (t) => {
  const p = page(t, { host: `<${TAG} style="--md-text-field-focus-border-width: 2px"></${TAG}>` });
  // Equal to Core's value on the first apply: still not adopted.
  p.apply({ style: "--md-text-field-focus-border-width: 2px; --md-text-field-focus-inset: -1px; color: red" });
  assert.equal(p.host.style.getPropertyValue("--md-text-field-focus-inset"), "", "not written");
  assert.equal(p.host.style.getPropertyValue("color"), "red");
  assert.deepEqual(p.reports, [ignored("style", "reserved")]);
  p.apply({ style: "color: red" });
  assert.equal(p.host.style.getPropertyValue("--md-text-field-focus-border-width"), "2px", "Core's value is not removed when the consumer drops it");
  assert.deepEqual(KIND.reserved.declarations, ["--md-text-field-focus-border-width", "--md-text-field-focus-inset"]);
});

test("VG1: on a later apply a value equal to another writer's is not adopted, and survives the next snapshot that drops it", (t) => {
  const p = page(t);
  p.apply({ attributes: { lang: "en" }, style: "margin-top: 1px" });
  p.host.setAttribute("title", "x");
  p.host.style.setProperty("color", "red");
  p.apply({ attributes: { lang: "en", title: "x" }, style: "margin-top: 1px; color: red" });
  p.apply({ attributes: { lang: "en" }, style: "margin-top: 1px" });
  assert.equal(p.host.getAttribute("title"), "x");
  assert.equal(p.host.style.getPropertyValue("color"), "red");
  assert.deepEqual(p.reports, []);
});

test("VG2: after the reconciler dropped a value, another writer's later equal value survives an unrelated snapshot", (t) => {
  const p = page(t);
  p.apply({ attributes: { title: "a" }, style: "color: red" });
  p.apply({});
  assert.equal(p.host.hasAttribute("title"), false);
  assert.equal(p.host.style.getPropertyValue("color"), "");
  p.host.setAttribute("title", "a");
  p.host.style.setProperty("color", "red");
  p.apply({ attributes: { lang: "en" }, style: "margin-top: 1px" });
  assert.equal(p.host.getAttribute("title"), "a");
  assert.equal(p.host.style.getPropertyValue("color"), "red");
});

test("VG4: an !important declaration keeps its priority, on the first apply and on a change to !important", (t) => {
  const first = page(t);
  first.apply({ style: "color: red !important" });
  assert.deepEqual([first.host.style.getPropertyValue("color"), first.host.style.getPropertyPriority("color")], ["red", "important"]);
  const changed = page(t);
  changed.apply({ style: "color: red" });
  assert.equal(changed.host.style.getPropertyPriority("color"), "");
  changed.apply({ style: "color: red !important" });
  assert.deepEqual([changed.host.style.getPropertyValue("color"), changed.host.style.getPropertyPriority("color")], ["red", "important"]);
  changed.apply({ style: "color: red" });
  assert.equal(changed.host.style.getPropertyPriority("color"), "");
});

test("Exception safety: a throwing setter leaves the other writes and the bookkeeping done, then apply rethrows it", (t) => {
  const p = page(t, { host: `<${TAG} class="${HOST} hydrated"></${TAG}>`, throws: ["label"] });
  const snapshot = { class: `a ${HOST}--error`, attributes: { title: "t" }, properties: { label: "L", error: true }, events: ["focus"] };
  assert.throws(() => p.apply(snapshot), /setter label/);
  assert.deepEqual(p.sets, [["label", "L"], ["error", true]], "the other setters still run");
  assert.deepEqual(classes(p.host), [HOST, "hydrated", "a"]);
  assert.equal(p.host.getAttribute("title"), "t");
  assert.deepEqual(p.reports, [ignored("class", "reserved")]);
  p.host.dispatchEvent(new p.window.FocusEvent("focus"));
  assert.deepEqual(p.events.map(({ name }) => name), ["focus"], "the listener was committed");
  // Committed: the same snapshot writes nothing, reports nothing, and does not throw again.
  p.reset();
  p.apply(snapshot);
  assert.deepEqual([p.take(), p.sets, p.reports, p.listenerCalls], [[], [], [], []]);
});

test("Exception safety: a throwing setter after the tag is defined rejects the definition callback, after the other writes", async (t) => {
  let settled;
  const p = page(t, {
    define: false,
    throws: ["label"],
    wrapScope: ({ customElements, document }) => ({
      document,
      customElements: {
        get: (name) => customElements.get(name),
        whenDefined: (name) => ({
          then(onDefined, onFailed) {
            settled = customElements.whenDefined(name).then(onDefined, onFailed);
            return settled;
          },
        }),
      },
    }),
  });
  p.apply({ properties: { label: "L", error: true } });
  defineCore(p.window, p.sets, { throws: ["label"] });
  await assert.rejects(settled, /setter label/, "rethrown, so the platform reports it as an unhandled rejection");
  assert.deepEqual(p.sets, [["label", "L"], ["error", true]]);
});

test("Exception safety: a throwing onEvent is reported as EventNotForwarded, and a throwing onDiagnostic never escapes", (t) => {
  const errors = [];
  const p = page(t, {
    onEvent: () => { throw new Error("handler"); },
    onDiagnostic: () => { throw new Error("diagnostic handler"); },
  });
  p.window.addEventListener("error", (event) => errors.push(event.message));
  p.apply({ class: `${HOST}--error`, events: ["focus"] });
  assert.deepEqual(p.reports, [ignored("class", "reserved")], "apply did not throw although onDiagnostic did");
  p.host.dispatchEvent(new p.window.FocusEvent("focus"));
  assert.deepEqual(p.reports.at(-1), [diagnostics.eventNotForwarded.id, ["focus", TAG]]);
  assert.deepEqual(errors, [], "nothing reached the event dispatch");
});

test("One writer per host: a second live reconciler throws; after release() the next one resumes the ownership record", (t) => {
  const p = page(t, { host: `<${TAG} class="${HOST} hydrated"></${TAG}>` });
  const options = { scope: p.scope, host: p.host, kind: KIND, onEvent() {}, onDiagnostic() {} };
  p.apply({ class: "a", attributes: { title: "old" }, style: "color: red", events: ["focus"] });
  assert.throws(() => createReconciler(options), (error) => error instanceof TypeError && /another reconciler is live/.test(error.message));
  p.reconciler.release();
  p.host.classList.add("foreign"); // another writer, after the release
  const next = createReconciler(options);
  next.apply({});
  assert.deepEqual(classes(p.host), [HOST, "hydrated", "foreign"], "a resumed first apply takes no baseline");
  assert.equal(p.host.hasAttribute("title"), false, "the new reconciler removes what the old one wrote");
  assert.equal(p.host.style.getPropertyValue("color"), "");
  assert.throws(() => createReconciler(options), TypeError);
  next.release();
  assert.doesNotThrow(() => createReconciler(options).release());
});

test("Null enum values: null for a property in the kind's falsy table is written and compared as Core's value", (t) => {
  assert.equal(KIND.falsy.clearable, false);
  const p = page(t);
  p.apply({ properties: { clearable: null, multiline: null } });
  assert.deepEqual(p.sets, [], "null equals Core's false, so nothing is written");
  p.apply({ properties: { clearable: "internal", multiline: null } });
  p.apply({ properties: { clearable: null, multiline: null } });
  assert.deepEqual(p.sets, [["clearable", "internal"], ["clearable", false]]);
  assert.equal(p.host.clearable, false);
  p.sets.length = 0;
  p.apply({ properties: { clearable: null, multiline: null, maxLength: null } });
  assert.deepEqual(p.sets, [["maxLength", null]], "a property outside the table takes null as is");
});

// ---------------------------------------------------------------- schema and options

// Every string of a JSON value, keys included.
function leafStrings(value) {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(leafStrings);
  if (value !== null && typeof value === "object") return Object.entries(value).flatMap(([key, item]) => [key, ...leafStrings(item)]);
  return [];
}

test("the presentation fixture replays: valid entries check to their expected form; invalid ones name their member", () => {
  const fixture = readFixture("presentation.json");
  assert.equal(fixture.kind, TAG);
  assert.deepEqual([...PRESENTATION_MEMBERS], ["class", "style", "attributes", "properties", "events", "slots", "button", "checkboxIndeterminateRevision", "checkboxLabel", "notifyInput", "updateOn"]);
  assert.ok(fixture.valid.length > 0 && fixture.invalid.length > 0);
  for (const entry of fixture.valid) {
    const checked = checkPresentation(entry.presentation, KIND);
    assert.deepEqual({
      class: checked.class,
      style: checked.style,
      attributes: Object.fromEntries(checked.attributes),
      properties: Object.fromEntries(checked.properties),
      events: [...checked.events],
    }, entry.checked, entry.name);
  }
  const members = new Set();
  for (const entry of fixture.invalid) {
    members.add(entry.member);
    if (entry.host) continue;
    const leaves = leafStrings(entry.presentation).filter((leaf) => !PRESENTATION_MEMBERS.includes(leaf));
    assert.throws(() => checkPresentation(entry.presentation, KIND), (error) => {
      assert.ok(error instanceof PresentationError && error.member === entry.member, entry.name);
      const leaked = leaves.filter((leaf) => error.message.includes(leaf));
      assert.deepEqual(leaked, [], `${entry.name}: the message carries ${leaked.join(", ")}`);
      return true;
    }, entry.name);
  }
  // One invalid entry per Malformed cause: every member, an unknown one, a non-object, and the host.
  assert.deepEqual([...members].sort(), ["host", "presentation", "presentation.*", "presentation.attributes", "presentation.class", "presentation.events", "presentation.properties", "presentation.style"]);
});

test("createReconciler rejects a scope, kind, callback, or host it cannot use, with TypeError", (t) => {
  const { window } = new JSDOM(`<!doctype html><${TAG}></${TAG}>`);
  t.after(() => window.close());
  const host = window.document.querySelector(TAG);
  const scope = { customElements: window.customElements, document: window.document };
  const valid = { scope, host, kind: KIND, onEvent() {}, onDiagnostic() {} };
  for (const options of [
    { ...valid, scope: {} },
    { ...valid, scope: { customElements: window.customElements } },
    { ...valid, kind: { tag: TAG } },
    { ...valid, kind: { ...KIND, reserved: undefined } },
    { ...valid, kind: { ...KIND, reserved: { ...KIND.reserved, declarations: undefined } } },
    { ...valid, kind: { ...KIND, falsy: undefined } },
    { ...valid, onEvent: undefined },
    { ...valid, onDiagnostic: "x" },
    { ...valid, host: null },
    { ...valid, host: window.document.createElement("div") },
  ]) {
    assert.throws(() => createReconciler(options), TypeError);
  }
  assert.doesNotThrow(() => createReconciler(valid));
});

// ---------------------------------------------------------------- build and source

test("the built stylesheet equals its source and keeps the Shell layout and staged local host rules", () => {
  const source = readFileSync(join(packageRoot, "client/src/awc-blazor.css"), "utf8");
  assert.equal(readFileSync(join(packageRoot, "src/Awc.Blazor/wwwroot/dist/awc-blazor.css"), "utf8"), source);
  const rules = source.replace(/\/\*[\s\S]*?\*\//g, "").trim();
  assert.match(rules, /^awc-shell\s*\{\s*display:\s*contents;\s*\}/);
  assert.match(rules, /awc-shell\[data-awc-ready~="mounting"\]:not\(\[data-awc-ready~="capture-ready"\], \[data-awc-ready~="presentation-ready"\]\) > \:is\(awc-area-chart, awc-bar-chart, awc-line-chart, awc-pie-chart, awc-dialog, awc-bottom-sheet, awc-side-sheet, awc-sparkline, awc-snackbar, awc-app-bar, awc-tooltip, awc-tabs, awc-stepper, awc-navigation-bar, awc-breadcrumbs, awc-text-field, awc-checkbox, awc-radio, awc-time-picker, awc-color-picker, awc-transfer-list, awc-avatar, awc-card, awc-accordion, awc-list, awc-organization-chart, awc-table, awc-table-container, awc-badge, awc-chip, awc-date-picker, awc-divider, awc-loading-indicator, awc-meter, awc-progress-indicator, awc-skeleton, awc-status-dot, awc-select, awc-autocomplete, awc-search, awc-otp-field, awc-rating, awc-number-field, awc-slider, awc-switch, awc-button, awc-fab, awc-icon-button, awc-split-button, awc-button-group, awc-segmented-button-set, awc-multi-select\):not\(\[data-awc-browser-pending\]\)\s*\{\s*visibility:\s*hidden;\s*\}/);
});

test("findTextHooks finds nothing in the reconciler bundle", async () => {
  const result = await build({ ...bundleOptions, absWorkingDir: packageRoot, entryPoints: ["client/src/reconcile.ts"], write: false });
  const text = result.outputFiles[0].text;
  assert.match(text, /function createReconciler\(/);
  assert.deepEqual(findTextHooks(text), []);
  for (const file of SOURCES) assert.deepEqual(findTextHooks(readFileSync(join(packageRoot, file), "utf8")), [], file);
});

test("a source scan finds none of the Never sinks, no node operation, and no whole class or style replacement on the host", () => {
  const forbidden = [
    /innerHTML|outerHTML|insertAdjacentHTML|DOMParser|createContextualFragment|document\.write|ssr\/classes/,
    // Node operations; classList.remove removes a token, not a node.
    /\.(?:appendChild|insertBefore|removeChild|replaceChild|replaceChildren|replaceWith|prepend|append|before|after)\(|(?<!classList)\.remove\(/,
    /\.className\s*=|\.style\s*=[^=]|setAttribute\(\s*["'`](?:class|style)["'`]/,
    /host\.style\.cssText/,
    /\b(?:globalThis|window|self)\b/,
  ];
  for (const file of SOURCES) {
    const source = readFileSync(join(packageRoot, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const pattern of forbidden) assert.doesNotMatch(source, pattern, `${file} matches ${pattern}`);
  }
  // The bridge stays untouched: nothing imports the new modules into it.
  const bridge = readFileSync(join(packageRoot, "client/src/bridge.ts"), "utf8");
  assert.doesNotMatch(bridge, /(?:import|from)\s*\(?\s*["'][^"']*(?:reconcile|presentation)/);
});

test("the Shell and the document never get a listener, and no write reaches the Shell", (t) => {
  const p = page(t, { host: `<${TAG} class="${HOST} hydrated"></${TAG}>` });
  const shellAttributes = () => [...p.shell.attributes].map((attribute) => [attribute.name, attribute.value]);
  const before = shellAttributes();
  for (const events of [["focus", "blur", "keydown", "click"], ["focus"], []]) {
    p.apply({ class: "a", style: "margin-top: 4px", attributes: { id: "field" }, properties: { label: "L" }, events });
  }
  assert.ok(p.listenerCalls.length > 0);
  assert.ok(p.listenerCalls.every((call) => call.target === "host" && call.options?.passive === true), JSON.stringify(p.listenerCalls));
  assert.ok(p.take().every((record) => record.target === p.host && record.type === "attributes"));
  assert.deepEqual(shellAttributes(), before);
  assert.equal(p.shell.hasAttribute("style"), false);
});

test("applying a checked presentation preserves the snapshot and the raw validation boundary", t => {
  const { host, reconciler, sets } = page(t);
  const raw = { class: "consumer-style", properties: { label: "Validated" } };
  const presented = checkPresentation(raw, KIND);

  raw.unexpected = true;
  assert.throws(() => reconciler.apply(raw), PresentationError);
  assert.deepEqual(sets, []);
  assert.equal(host.getAttribute("class"), null);

  reconciler.applyChecked(presented);
  assert.deepEqual(sets, [["label", "Validated"]]);
  assert.ok(host.classList.contains("consumer-style"));
});

test("consumer inertness and two temporary guards keep separate ownership", (t) => {
  const { host, apply, take } = page(t);
  const releaseAppearance = acquireInertGuard(host);
  const releaseReplacement = acquireInertGuard(host);

  apply({ attributes: { inert: "" } });
  assert.equal(host.getAttribute("inert"), "");
  take();
  apply({});
  assert.equal(host.hasAttribute("inert"), true);
  assert.ok(take().every(record => record.attributeName === "inert" && record.oldValue !== null));
  releaseAppearance();
  releaseAppearance();
  assert.equal(host.hasAttribute("inert"), true);
  releaseReplacement();
  assert.equal(host.hasAttribute("inert"), false);
});

test("releasing a guard keeps consumer inertness with the same attribute value", (t) => {
  const { host, apply } = page(t);
  const release = acquireInertGuard(host);
  apply({ attributes: { inert: host.getAttribute("inert") } });
  release();
  assert.equal(host.hasAttribute("inert"), true);
  apply({});
  assert.equal(host.hasAttribute("inert"), false);
});

test("temporary guards preserve existing and later external inert attributes", (t) => {
  const { host } = page(t);
  host.setAttribute("inert", "");
  acquireInertGuard(host)();
  assert.equal(host.getAttribute("inert"), "");

  host.removeAttribute("inert");
  const release = acquireInertGuard(host);
  host.setAttribute("inert", "");
  release();
  assert.equal(host.getAttribute("inert"), "");
});
