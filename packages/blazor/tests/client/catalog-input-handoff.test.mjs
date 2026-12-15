import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createOtpFieldLibrary, createAutocompleteLibrary, createDatePickerLibrary,
  prepareCatalogStartup, readCatalogDraft, completeCatalogStartup, submitFlushFeature, submitFlush,
} = await loadModules(["./client/src/otp-field-library.ts", "./client/src/autocomplete-library.ts",
  "./client/src/date-picker-library.ts", "./client/src/catalog-startup.ts", "./client/src/submit-flush.ts"]);
const id = "a".repeat(32), channel = "b".repeat(32), secondChannel = "c".repeat(32);

function fixture(t, tag, { raw, normalize = value => value, composing = false, collapseAtAttach = false } = {}) {
  const { window } = new JSDOM(`<form><awc-shell data-awc-id="${id}" data-awc-kind="${tag}" data-awc-mode="shell" data-awc-attach="yes"><${tag} data-awc-catalog-pending inert="awc-catalog"></${tag}></awc-shell></form>`,
    { url: "https://example.test/", pretendToBeVisual: true });
  const host = window.document.querySelector(tag), root = host.attachShadow({ mode: "open" });
  Object.assign(host, { length: 4, mask: false, disabled: false, inputValue: "", value: "" });
  let field = host;
  if (tag !== "awc-otp-field") {
    field = window.document.createElement("awc-text-field");
    field.setAttribute("part", "field"); root.append(field); field.attachShadow({ mode: "open" });
  }
  field.shadowRoot.innerHTML = tag === "awc-otp-field" ? '<input part="cell"><input part="cell"><input part="cell"><input part="cell">'
    : '<input part="input" role="combobox">';
  const inputs = [...field.shadowRoot.children], input = inputs[0];
  if (tag === "awc-otp-field") {
    let value = "";
    Object.defineProperty(host, "value", { get: () => value, set(rawValue) {
      value = normalize(rawValue);
      window.queueMicrotask(() => inputs.forEach((cell, index) => { cell.value = value.charAt(index); }));
    } });
  } else {
    let value = "";
    Object.defineProperty(field, "value", { get: () => value, set(next) { value = next; input.value = next; } });
    if (tag === "awc-autocomplete") {
      let query = "";
      Object.defineProperty(host, "inputValue", { get: () => query, set(next) { query = next; field.value = next; } });
    } else {
      host.setCommittedValue = async (value, preserveDraft) => {
        host.value = value;
        if (!preserveDraft || !host.hasAttribute("data-awc-date-draft")) field.value = value;
      };
      field.addEventListener("mdInput", () => host.setAttribute("data-awc-date-draft", ""));
    }
  }
  Object.defineProperty(host, Symbol.for("@awc-ui/core/interaction-motion/v1"), { value: {
    run(_host, apply) { if (!host.hasAttribute("data-awc-motion-ready")) return false; apply?.(); return true; },
  } });
  const capture = new Map(), add = window.document.addEventListener.bind(window.document);
  window.document.addEventListener = (name, listener, options) => {
    if (["input", "compositionstart", "compositionend"].includes(name)) {
      const entries = capture.get(name) ?? []; entries.push(listener); capture.set(name, entries);
    }
    add(name, listener, options);
  };
  if (raw !== undefined) input.value = raw;
  prepareCatalogStartup(window, host);
  input.focus();
  // Exercise the trusted native recorder without claiming this simulates an OS IME.
  const native = type => {
    for (const listener of capture.get(type) ?? []) listener({ type, isTrusted: true, composedPath: () => [input] });
  };
  if (composing) native("compositionstart");
  const listeners = new Set(), addHost = host.addEventListener.bind(host), removeHost = host.removeEventListener.bind(host);
  host.addEventListener = (name, listener, options) => {
    if (name.startsWith("composition")) listeners.add(listener);
    addHost(name, listener, options);
  };
  host.removeEventListener = (name, listener, options) => {
    if (name.startsWith("composition")) listeners.delete(listener);
    removeHost(name, listener, options);
  };
  submitFlushFeature.install({ window });
  const participants = [], flush = submitFlush(window), register = flush.register.bind(flush);
  flush.register = (element, participant) => { participants.push(participant); return register(element, participant); };
  const sent = [];
  let attached = 0, gate = Promise.resolve(), currentChannel = channel;
  const factory = { "awc-otp-field": createOtpFieldLibrary, "awc-autocomplete": createAutocompleteLibrary, "awc-date-picker": createDatePickerLibrary }[tag];
  const library = factory({ scope: window,
    ownership: { claim() { return { host, markAttached() { attached++; if (collapseAtAttach) input.setSelectionRange(0, 0); completeCatalogStartup(window, host); }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) { await gate; signal.throwIfAborted(); host.setAttribute("data-awc-motion-ready", ""); apply(); } },
  }, { tag, properties: {}, falsy: {}, reserved: { classes: [], attributes: [], declarations: [] } });
  let version = 0;
  function connect(next = channel, value = "") {
    currentChannel = next; version = 1;
    library.connect(id, next, { async invokeMethodAsync(_method, json) { sent.push(JSON.parse(json)); return null; } },
      JSON.stringify({ type: "connected", stateVersion: version, environment: "Production", verbosity: "none" }), "server");
    library.receive(id, next, { type: "snapshot", stateVersion: ++version, generation: 0, revision: 0, presentation: {} });
    library.receive(id, next, { type: "value", stateVersion: ++version, generation: 0, revision: 0, directive: "apply", value });
  }
  function dispose() { library.disconnect(id, currentChannel); }
  t.after(() => { dispose(); window.close(); });
  return { window, host, input, inputs, field, native, library, connect, sent, listeners, participants, dispose,
    get attached() { return attached; },
    hold() { let release; gate = new Promise(resolve => { release = resolve; }); return release; },
    composition(type) { native(type); input.dispatchEvent(new window.CompositionEvent(type, { bubbles: true, composed: true })); },
    apply(value) { library.receive(id, currentChannel, { type: "value", stateVersion: ++version, generation: 0, revision: 1, directive: "apply", value }); },
  };
}
async function attached(f, count = 1) {
  for (let frame = 0; frame < 20 && f.attached < count; frame++) await new Promise(resolve => f.window.requestAnimationFrame(resolve));
  assert.equal(f.attached, count); await setImmediate();
}

for (const tag of ["awc-otp-field", "awc-autocomplete"]) {
  test(`${tag}: active composition survives attachment and an authoritative value until compositionend`, async t => {
    const f = fixture(t, tag, { raw: "a", composing: true });
    f.connect(); await attached(f);
    assert.equal(f.participants.at(-1).prepare(), "composing");
    assert.equal(f.sent.some(message => message.type === "edit"), false);
    f.apply("a");
    assert.equal(f.participants.at(-1).prepare(), "composing", "a snapshot cannot end a browser composition session");
    f.composition("compositionend");
    assert.equal(f.participants.at(-1).prepare(), "ready");
    f.dispose(); assert.equal(f.listeners.size, 0);
  });
  test(`${tag}: reconnect observes compositionend during asynchronous attachment and removes old listeners`, async t => {
    const f = fixture(t, tag, { raw: "a", composing: true });
    f.connect(); await attached(f);
    assert.equal(f.listeners.size, 2);
    const release = f.hold(); f.connect(secondChannel, "a");
    assert.equal(f.listeners.size, 2, "only the new connection observes composition");
    f.composition("compositionend"); release(); await attached(f, 2);
    assert.equal(f.participants.at(-1).prepare(), "ready");
    f.composition("compositionstart");
    assert.equal(f.participants.at(-1).prepare(), "composing");
    f.composition("compositionend");
    assert.equal(f.participants.at(-1).prepare(), "ready");
    f.dispose(); assert.equal(f.listeners.size, 0);
  });
}

const canonicalCases = [
  ["lowercase", "ab12", "AB12", raw => raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4)],
  ["numeric filtering", "a1 2b", "12", raw => raw.replace(/[^0-9]/g, "").slice(0, 4)],
  ["whitespace/autofill burst", " 1 2 3 4 ", "1234", raw => raw.replace(/\s+/g, "").slice(0, 4)],
];
for (const [label, raw, expected, normalize] of canonicalCases) test(`OTP ${label}: only Core's settled canonical value is admitted`, async t => {
  const f = fixture(t, "awc-otp-field", { raw, normalize });
  assert.equal(readCatalogDraft(f.window, f.host).text, raw);
  f.connect(); await attached(f);
  assert.equal(f.host.value, expected);
  assert.equal(f.inputs.map(cell => cell.value).join(""), expected);
  assert.deepEqual(f.sent.filter(message => message.type === "edit").map(message => message.value), [expected]);
  assert.equal(f.sent.some(message => ["command", "notification", "submitRequested"].includes(message.type)), false, "recovery cannot replay completion/submit");
});

test("OTP IME draft is not normalized or admitted while composing; the final Core input supplies the canonical edit", async t => {
  const f = fixture(t, "awc-otp-field", { raw: "a", composing: true, normalize: raw => raw.toUpperCase() });
  f.connect(); await attached(f);
  assert.equal(f.input.value, "a");
  assert.equal(f.sent.some(message => message.type === "edit"), false);
  f.composition("compositionend");
  f.host.value = "ab12";
  f.host.dispatchEvent(new f.window.CustomEvent("mdInput", { detail: f.host.value }));
  await setImmediate();
  assert.deepEqual(f.sent.filter(message => message.type === "edit").map(message => message.value), ["AB12"]);
  assert.equal(f.sent.some(message => message.type === "submitRequested" || message.name === "mdComplete"), false);
  assert.equal(f.participants.at(-1).prepare(), "ready");
});

for (const tag of ["awc-date-picker", "awc-otp-field", "awc-autocomplete"]) test(`${tag}: Blazor-first connection keeps a clean SSR editor available for a later draft`, async t => {
  const f = fixture(t, tag);
  const release = f.hold();
  f.connect(); await setImmediate();
  assert.equal(f.host.hasAttribute("inert"), false, "attachment must not re-inert an editor with capture installed");
  assert.equal(f.host.inert, false);
  const text = tag === "awc-date-picker" ? "29.02.2024" : "7";
  f.input.value = text; f.native("input");
  assert.equal(readCatalogDraft(f.window, f.host).text, text);
  release(); await attached(f);
  assert.equal(f.input.value, text);
  if (tag === "awc-date-picker") {
    assert.equal(f.host.hasAttribute("data-awc-date-draft"), true);
    assert.equal(f.sent.some(message => message.type === "edit"), false, "a raw date waits for normal commit");
  }
});

test("Autocomplete publishes one retained query notification without selecting or replaying a command", async t => {
  const f = fixture(t, "awc-autocomplete", { raw: "Lon" });
  f.connect(channel, "bos"); await attached(f);
  assert.equal(f.input.value, "Lon");
  assert.equal(f.host.value, "bos");
  const queries = f.sent.filter(message => message.name === "mdInput");
  assert.equal(queries.length, 1);
  assert.deepEqual(queries[0].payload, { detail: "Lon" });
  assert.equal(f.sent.some(message => message.type === "edit" || message.type === "command" || message.type === "submitRequested"), false);
});


test("attachment restores the captured range after ownership restores focus", async t => {
  const f = fixture(t, "awc-autocomplete", { raw: "query", collapseAtAttach: true });
  f.input.setSelectionRange(1, 3, "backward"); f.native("input");
  f.connect(); await attached(f);
  assert.deepEqual([f.input.selectionStart, f.input.selectionEnd, f.input.selectionDirection], [1, 3, "backward"]);
});
