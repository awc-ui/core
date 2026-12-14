import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createSearchLibrary, createOtpFieldLibrary, submitFlushFeature } = await loadModules([
  "./client/src/search-library.ts", "./client/src/otp-field-library.ts", "./client/src/submit-flush.ts",
]);

const controlId = "a".repeat(32);
const channelId = "b".repeat(32);
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" });
const formState = { generation: 1, revision: 0 };

function fixture(t, tag, create, properties) {
  const { window } = new JSDOM(
    `<form><awc-shell data-awc-kind="${tag}" data-awc-mode="shell" data-awc-ready="mounting" data-awc-attach="yes" data-awc-id="${controlId}"><${tag}></${tag}></awc-shell></form>`,
    { url: "https://example.test/", pretendToBeVisual: true },
  );
  t.after(() => window.close());
  const form = window.document.querySelector("form");
  const host = form.querySelector(tag);
  const shell = host.parentElement;
  const root = host.attachShadow({ mode: "open" });
  window.customElements.define(tag, class extends window.HTMLElement {});
  const messages = [];
  const diagnostics = [];
  const library = create({
    scope: window,
    console: Object.fromEntries(["error", "warn", "info", "debug"].map(level => [level, (...args) => diagnostics.push(args)])),
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) {
      signal.throwIfAborted();
      host.setAttribute("data-awc-motion-ready", "");
      apply();
    } },
  }, {
    tag, properties, falsy: {},
    reserved: { classes: [], attributes: [], declarations: [] },
  });
  let attached = false;
  let version = 1;
  let respond = () => null;
  library.connect(controlId, channelId, { async invokeMethodAsync(method, json) {
    if (method !== "Receive") return null;
    const message = JSON.parse(json);
    messages.push(message);
    return respond(message);
  } }, connected, "server");
  t.after(() => library.disconnect(controlId, channelId));
  function receive(type, fields) {
    return library.receive(controlId, channelId, { type, stateVersion: ++version, ...fields });
  }
  return {
    form, host, shell, root, window, messages, diagnostics, receive,
    get attached() { return attached; },
    snapshot(properties = {}, attributes = {}) {
      receive("snapshot", { ...formState, presentation: { properties, attributes } });
    },
    value(value) {
      receive("value", { ...formState, directive: "apply", value });
    },
    respond(callback) { respond = callback; },
    emit(name, detail, source = host) {
      source.dispatchEvent(new window.CustomEvent(name, { bubbles: true, composed: true, detail }));
    },
  };
}

async function until(window, condition) {
  for (let frame = 0; frame < 20 && !condition(); frame++) {
    await new Promise(resolve => window.requestAnimationFrame(resolve));
  }
  assert.ok(condition(), "expected the adapter to reach the requested state");
}

test("Search keeps capture and methods off until the latest native value and label render", async t => {
  const f = fixture(t, "awc-search", createSearchLibrary, { inputAriaLabel: "consumer" });
  Object.assign(f.host, {
    layout: "full-screen",
    trigger: "icon",
    triggerFor: "button",
    triggerElement: f.form,
    voiceSearch: true,
  });
  const called = [];
  let finishClose;
  const methods = ["focusInput", "show", "whenClosed", "close", "toggle"];
  for (const [index, name] of methods.entries()) {
    f.host[name] = async () => {
      called.push(name);
      if (name === "whenClosed") await new Promise(resolve => { finishClose = resolve; });
      if (name === "close") finishClose();
    };
    f.receive("methodCall", { correlationId: index + 1, name, args: [] });
  }

  f.root.innerHTML = '<input part="input" type="search" aria-label="Old label">';
  const input = f.root.firstElementChild;
  f.snapshot({ inputAriaLabel: "Old label" }, { "voice-search": "", "trigger-for": "button" });
  f.value("old");
  await setImmediate();
  f.snapshot({ inputAriaLabel: "New label" });
  f.value("new");
  input.value = "old";
  f.emit("mdInput", { value: "ignore" });
  await setImmediate();
  assert.equal(f.attached, false);
  assert.equal(f.host.inert, true);
  assert.deepEqual(called, []);
  assert.equal(f.host.layout, "docked");
  assert.equal(f.host.trigger, "bar");
  assert.equal(f.host.triggerFor, "");
  assert.equal(f.host.triggerElement, undefined);
  assert.equal(f.host.voiceSearch, false);

  input.value = "new";
  await setImmediate();
  assert.equal(f.attached, false);
  input.setAttribute("aria-label", "New label");
  await until(f.window, () => f.messages.filter(message => message.type === "methodResult").length === methods.length);
  assert.equal(f.attached, true);
  assert.equal(f.host.inert, false);
  assert.deepEqual(called, methods);
  assert.ok(f.messages.filter(message => message.type === "methodResult").every(message => message.status === "ok"));
  assert.equal(f.messages.some(message => message.type === "edit"), false);
});

test("Search binds the mdInput value and preserves native query and action details", async t => {
  const f = fixture(t, "awc-search", createSearchLibrary, {});
  f.root.innerHTML = '<input part="input" type="search" aria-label="Search">';
  f.snapshot();
  f.value("");
  await until(f.window, () => f.attached);

  f.host.value = "live fallback";
  f.emit("mdInput", { value: "  query  " }, f.root.firstElementChild);
  f.emit("mdInput", { value: "  query  " });
  f.emit("mdSearch", { value: "query" });
  f.emit("mdSubmit", { value: "  query  " });
  f.emit("mdChange", { value: "  query  " });
  f.emit("mdOpen");
  f.emit("mdClose");
  f.emit("mdClear");
  f.emit("mdInput");
  await setImmediate();
  assert.deepEqual(f.messages.map(m => [m.type, m.name, m.value ?? m.payload?.detail]), [
    ["edit", undefined, "  query  "],
    ["notification", "mdSearch", { value: "query" }],
    ["command", "mdSubmit", { value: "  query  " }],
    ["command", "mdChange", { value: "  query  " }],
    ["edit", undefined, "live fallback"],
  ]);
});

test("OTP stays inert until every cell reflects the latest normalized snapshot", async t => {
  const f = fixture(t, "awc-otp-field", createOtpFieldLibrary, { length: "consumer", transform: "consumer", mask: "consumer" });
  f.host.length = 4;
  let value = "";
  Object.defineProperty(f.host, "value", {
    get: () => value,
    set: raw => { value = raw.replace(/\s/g, "").toUpperCase().slice(0, f.host.length); },
  });
  f.root.innerHTML = '<input part="cell"><input part="cell"><input part="cell"><input part="cell">';
  const cells = [...f.root.children];
  f.snapshot({ length: 4, transform: "uppercase" });
  f.value("a b c d");
  await setImmediate();
  assert.equal(f.host.value, "ABCD");
  assert.equal(f.host.inert, true);
  f.snapshot({ length: 3, transform: "uppercase", mask: true });
  f.value(" x y ");
  cells[3].remove();
  cells[0].value = "X";
  cells[1].value = "Y";
  cells[2].value = "C";
  await until(f.window, () => f.host.value === "XY");
  assert.equal(f.attached, false);
  assert.doesNotMatch(f.shell.getAttribute("data-awc-ready"), /capture-ready/);
  cells[2].value = "";
  await setImmediate();
  assert.equal(f.attached, false);
  for (const cell of cells.slice(0, 3)) cell.type = "password";
  await until(f.window, () => f.attached);
  assert.equal(f.host.inert, false);
  assert.equal(f.host.hasAttribute("value"), false);
  assert.deepEqual(f.messages, []);
});

test("OTP paste binds before guarded AutoSubmit and preserves separate completion and change", async t => {
  const f = fixture(t, "awc-otp-field", createOtpFieldLibrary, { length: "consumer", autoSubmit: "consumer" });
  submitFlushFeature.install({ window: f.window });
  f.root.innerHTML = '<input part="cell"><input part="cell">';
  f.host.value = "";
  f.snapshot({ length: 2, autoSubmit: true });
  f.value("");
  await until(f.window, () => f.attached);

  const fakeCode = "42";
  let releaseEdit;
  let releaseComplete;
  f.respond(message => {
    if (message.type === "edit") return new Promise(resolve => { releaseEdit = resolve; });
    if (message.name === "mdComplete") return new Promise(resolve => { releaseComplete = resolve; });
    return null;
  });
  let submitted = 0;
  f.form.addEventListener("submit", event => {
    event.preventDefault();
    submitted++;
  });

  // Use a later task to model clipboard/autofill input arriving after attachment.
  await setImmediate();
  f.host.value = fakeCode;
  f.emit("mdInvalidInput", { attempted: "4x2", reason: "input-paste" });
  f.emit("mdInput", fakeCode);
  f.emit("mdChange", fakeCode);
  f.emit("mdComplete", { value: fakeCode });
  f.form.requestSubmit();

  assert.equal(submitted, 0);
  assert.equal(f.messages[0].type, "edit");
  assert.equal(f.messages[0].value, fakeCode);
  assert.equal(f.messages.some(message => message.type === "submitRequested"), false);
  releaseEdit(null);
  await until(f.window, () => typeof releaseComplete === "function");
  assert.equal(f.messages.some(message => message.type === "submitRequested"), false);
  releaseComplete(null);
  await until(f.window, () => f.messages.some(message => message.type === "submitRequested"));
  const request = f.messages.find(message => message.type === "submitRequested");
  assert.deepEqual(request?.after, { bindingGeneration: 1, baseRevision: 0, sequence: 1 });
  assert.deepEqual(f.messages.filter(message => message.type === "notification").map(m => [m.name, m.payload.detail]), [
    ["mdChange", fakeCode],
    ["mdComplete", { value: fakeCode }],
  ]);
  assert.equal(f.messages.some(message => message.name === "mdInvalidInput"), false);
  assert.equal(submitted, 0);
  f.receive("submitDecision", { formKey: request.formKey, decision: "release" });
  await until(f.window, () => submitted === 1);
  assert.equal(f.host.hasAttribute("value"), false);
  assert.equal(f.window.sessionStorage.length, 0);
  assert.deepEqual(f.diagnostics, []);
});

for (const revision of [0, 1, "late"]) test(`Search recovers one query notification after attachment, revision=${revision}`, async t => {
  const { catalogStartupFeature, completeCatalogStartup } = await loadModules(['./client/src/catalog-startup.ts']);const { window } = new JSDOM(`<awc-shell data-awc-kind="awc-search" data-awc-mode="shell" data-awc-id="${controlId}"><awc-search data-awc-catalog-pending></awc-search></awc-shell>`, { url: 'https://example.test/', pretendToBeVisual: true });t.after(() => window.close());
  const host = window.document.querySelector('awc-search');host.attachShadow({ mode: 'open' }).innerHTML = '<input part="input" type="search" aria-label="Search" value="Initial">';const input = host.shadowRoot.firstElementChild;input.value = '  harbor  ';catalogStartupFeature.install({ window });let value = '', attached = false, stateVersion = 1;const messages = [];let releaseCore;const coreReady = new Promise(resolve => {releaseCore = resolve;});
  Object.defineProperty(host, 'value', { get: () => value, set(next) {value = next;input.value = next;} });
  const library = createSearchLibrary({ scope: window, ownership: { claim() {return {host, markAttached() {attached = true;completeCatalogStartup(window, host);}, release() {}};} }, core: { async applyFirstSnapshot(_host, _signal, apply) {await coreReady;host.setAttribute('data-awc-motion-ready', '');apply();} } }, {tag: 'awc-search', properties: {}, falsy: {}, reserved: {classes: [], attributes: [], declarations: []}});
  library.connect(controlId, channelId, {async invokeMethodAsync(_method, json) {const m = JSON.parse(json);messages.push({...m, attached});return null;}}, connected, 'server');t.after(() => library.disconnect(controlId, channelId));const send = (type, fields) => library.receive(controlId, channelId, {type, stateVersion: ++stateVersion, ...fields});host.dispatchEvent(new window.CustomEvent('mdSubmit', {detail: {value:'  harbor  '}}));send('snapshot', {generation: 0, revision: revision === 'late' ? 0 : revision, presentation: {}});send('value', {generation: 0, revision: revision === 'late' ? 0 : revision, directive: 'apply', value: 'Initial'});if (revision === 'late') send('value', {generation: 0, revision: 1, directive: 'apply', value: 'New authority'});releaseCore();
  await until(window, () => attached);await setImmediate();assert.equal(messages.some(m => m.type === 'command'), false);assert.deepEqual(messages.filter(m => m.type === 'notification').map(m => [m.name, m.payload?.detail, m.attached]), revision ? [] : [['mdSearch', {value:'harbor'}, true]]);assert.deepEqual(messages.filter(m => m.type === 'edit').map(m => m.value), revision ? [] : ['  harbor  ']);send('snapshot', {generation: 0, revision: revision === 'late' ? 1 : revision, presentation: {}});await setImmediate();assert.equal(messages.filter(m => m.type === 'notification').length, revision ? 0 : 1);
  if (revision === 0) {
    const emitQuery = () => host.dispatchEvent(new window.CustomEvent('mdSearch', { detail: { value: 'harbor' } }));
    emitQuery();
    await setImmediate();
    assert.equal(messages.filter(m => m.type === 'notification').length, 1, 'matching delayed query is already admitted');
    send('value', { generation: 0, revision: 1, directive: 'apply', value: '  harbor  ' });
    emitQuery();
    await setImmediate();
    assert.equal(messages.filter(m => m.type === 'notification').length, 2, 'new authority clears only the recovered-query suppression');
  }
});
