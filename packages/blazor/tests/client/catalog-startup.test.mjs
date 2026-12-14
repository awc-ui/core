import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { installOwnership, catalogStartupFeature, readCatalogDraft, restoreCatalogDraft,
  completeCatalogStartup, prepareCatalogStartup, createStringControlLibrary, createSelectOptions } = await loadModules([
  "./client/src/ownership.ts", "./client/src/catalog-startup.ts", "./client/src/string-control-library.ts",
  "./client/src/select-options.ts",
]);
const id = "a".repeat(32), channel = "b".repeat(32);
function fixture(t, tag = "awc-search", inert = "awc-catalog") {
  const { window } = new JSDOM(`<awc-shell data-awc-id="${id}" data-awc-kind="${tag}" data-awc-mode="shell"><${tag} data-awc-catalog-pending inert="${inert}"></${tag}></awc-shell>`,
    { url: "https://example.test/", pretendToBeVisual: true });
  t.after(() => window.close());
  const shell = window.document.querySelector("awc-shell"), host = shell.firstElementChild;
  Object.defineProperty(host, Symbol.for("@awc-ui/core/interaction-motion/v1"), { value: {
    run(_host, apply) {
      if (!host.hasAttribute("data-awc-motion-ready")) return false;
      if (apply) apply();
      return true;
    },
  } });
  const root = host.attachShadow({ mode: "open" });
  let field = host;
  if (["awc-number-field", "awc-date-picker", "awc-autocomplete"].includes(tag)) {
    field = window.document.createElement("awc-text-field");
    field.setAttribute("part", "field");
    root.append(field);
    field.attachShadow({ mode: "open" });
  }
  const inputs = [];
  for (let index = 0; index < (tag === "awc-otp-field" ? 4 : 1); index++) {
    const input = window.document.createElement("input");
    input.setAttribute("part", tag === "awc-otp-field" ? "cell" : "input");
    input.defaultValue = tag === "awc-otp-field" ? "" : "Initial";
    field.shadowRoot.append(input);
    inputs.push(input);
  }
  const boot = () => installOwnership(window, "early", [catalogStartupFeature]);
  return { window, shell, host, field, inputs, boot };
}

for (const tag of ["awc-search", "awc-autocomplete", "awc-number-field", "awc-date-picker", "awc-otp-field"]) {
  test(`${tag}: captures dirty native SSR text before Core and restores the same editor after upgrade`, async t => {
    const f = fixture(t, tag);
    const draft = tag === "awc-otp-field" ? "1234" : "Draft";
    f.inputs.forEach((input, index) => { input.value = tag === "awc-otp-field" ? draft[index] : draft; });
    f.inputs[0].focus();
    f.inputs[0].setSelectionRange(1, tag === "awc-otp-field" ? 1 : 3, "backward");
    f.boot();
    assert.equal(f.host.hasAttribute("inert"), false, "capture installs before startup-owned inertness releases");
    assert.equal(readCatalogDraft(f.window, f.host).text, draft);
    const before = [...f.inputs];
    // Simulate Core's initial baseline synchronization, while its parent endpoint is delayed.
    f.inputs.forEach(input => { input.value = input.defaultValue; });
    f.field.value = "Initial";
    if (["awc-number-field", "awc-date-picker"].includes(tag)) f.field.addEventListener("mdInput", event => {
      f.host.setAttribute(tag === "awc-number-field" ? "data-awc-number-draft" : "data-awc-date-draft", "");
      assert.equal(event.detail, draft);
    });
    f.host.setAttribute("data-awc-motion-ready", "");
    await setImmediate();
    assert.deepEqual(f.inputs, before);
    assert.equal(f.inputs.map(input => input.value).join(""), draft);
    assert.equal(f.inputs[0].selectionStart, 1);
    assert.equal(f.inputs[0].selectionDirection, "backward");
    assert.equal(f.shell.getAttribute("aria-busy"), "true");
  });
}

test("commands are guarded through Core-first upgrade and release only after listener attachment", t => {
  const f = fixture(t, "awc-button");
  const button = f.window.document.createElement("button");
  f.host.shadowRoot.append(button);
  let commands = 0;
  button.addEventListener("click", () => commands++);
  const store = f.boot();
  f.host.setAttribute("data-awc-motion-ready", "");
  button.click();
  assert.equal(commands, 0);
  assert.equal(f.host.hasAttribute("inert"), true);
  assert.ok(f.shell.querySelector('[data-awc-catalog-status][role="status"]').textContent);
  const owned = store.claimShell(id, "awc-button", () => {});
  owned.markAttached();
  assert.equal(f.host.hasAttribute("inert"), false);
  assert.equal(f.host.hasAttribute("data-awc-catalog-pending"), false);
  assert.equal(f.shell.getAttribute("aria-busy"), null);
  assert.equal(f.shell.querySelector('[data-awc-catalog-status]'), null);
  button.click();
  assert.equal(commands, 1);
  owned.release();
});

test("consumer-authored inertness survives editor startup and attachment", t => {
  const f = fixture(t, "awc-search", "");
  f.boot();
  assert.equal(f.host.getAttribute("inert"), "");
  completeCatalogStartup(f.window, f.host);
  assert.equal(f.host.getAttribute("inert"), "");
});

for (const revision of [0, 1]) test(`first snapshot revision ${revision} arbitrates a native draft without replaying commands`, async t => {
  const f = fixture(t);
  f.inputs[0].value = "Typed before Core";
  f.boot();
  const sent = [], writes = [];
  let stateVersion = 1, attached = false;
  let allowCore;
  const core = new Promise(resolve => { allowCore = resolve; });
  const library = createStringControlLibrary({
    scope: f.window,
    ownership: { claim() { return { host: f.host, markAttached() { attached = true; completeCatalogStartup(f.window, f.host); }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, signal, apply) { await core; signal.throwIfAborted(); apply(); } },
  }, { tag: "awc-search", properties: {}, falsy: {}, reserved: { classes: [], attributes: [], declarations: [] } }, {
    name: "MdSearch", holdUntilRendered: true, tracksComposition: true, formAssociated: false,
    routes: [{ name: "mdInput", class: "value", readValue: event => event.detail }],
    create(host) { return {
      applyOptions() {}, draftValue: draft => draft.text,
      writeValue(value) { writes.push(value); host.value = f.inputs[0].value = value; },
      waitForPresentation() {},
    }; }, method() {},
  });
  library.connect(id, channel, { async invokeMethodAsync(_name, json) {
    sent.push(JSON.parse(json)); return null;
  } }, JSON.stringify({ type: "connected", stateVersion, environment: "Production", verbosity: "none" }), "server");
  t.after(() => library.disconnect(id, channel));
  const send = (type, fields) => library.receive(id, channel, { type, stateVersion: ++stateVersion, ...fields });
  send("snapshot", { generation: 0, revision, presentation: {} });
  send("value", { generation: 0, revision, directive: "apply", value: "Server" });
  assert.equal(f.host.hasAttribute("inert"), false, "a focused accepted draft is not made inert at connect");
  allowCore();
  await setImmediate();
  assert.equal(attached, true);
  const expected = revision === 0 ? "Typed before Core" : "Server";
  assert.deepEqual(writes, [expected]);
  assert.equal(f.inputs[0].value, expected);
  assert.deepEqual(sent.filter(message => message.type === "edit").map(message => message.value), revision === 0 ? [expected] : []);
  assert.equal(sent.some(message => message.type === "command"), false);
});

test("catalog select adoption retains Core-mutated selected options and nested state", t => {
  const f = fixture(t, "awc-multi-select");
  f.host.innerHTML = '<awc-select-option data-awc-child-key="one" value="1" label="One" selected="true"></awc-select-option><span slot="supporting-text">Help</span>';
  const option = f.host.firstElementChild, slot = f.host.lastElementChild;
  const shadow = option.attachShadow({ mode: "open" });
  shadow.innerHTML = '<button>One</button>';
  const apply = createSelectOptions(f.host, () => assert.fail("same keyed declaration should adopt"));
  apply([{ key: "one", data: { value: "1", label: "One" } }]);
  assert.equal(f.host.firstElementChild, option);
  assert.equal(option.shadowRoot, shadow);
  assert.equal(option.getAttribute("selected"), "true");
  assert.equal(f.host.lastElementChild, slot);
});


test("pending editors permit composition completion while blocking submit/step commands", t => {
  const f = fixture(t);
  f.boot();
  const send = options => {
    const event = new f.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, composed: true, cancelable: true, ...options });
    f.inputs[0].dispatchEvent(event);
    return event.defaultPrevented;
  };
  assert.equal(send({}), true);
  assert.equal(send({ isComposing: true }), false);
  assert.equal(send({ key: "a" }), false);
});

test("early and Library bundles share the restoration guard without recapturing synthetic Core input", async t => {
  const other = await loadModules(["./client/src/catalog-startup.ts"]);
  const f = fixture(t, "awc-number-field");
  f.inputs[0].value = "12.";
  f.boot();
  const draft = readCatalogDraft(f.window, f.host);
  f.host.setAttribute("data-awc-motion-ready", "");
  f.field.addEventListener("mdInput", () => { f.host.setAttribute("data-awc-number-draft", ""); });
  other.restoreCatalogDraft(f.host, draft, true);
  assert.equal(readCatalogDraft(f.window, f.host), draft);
  assert.equal(f.inputs[0].value, "12.");
});


test("a number/date commit before attachment is retained as a value, while later text supersedes it", t => {
  for (const [tag, value] of [["awc-number-field", 12], ["awc-date-picker", "2026-12-04"]]) {
    const f = fixture(t, tag);
    f.inputs[0].value = String(value);
    f.boot();
    f.host.dispatchEvent(new f.window.CustomEvent("mdChange", { bubbles: true, composed: true, detail: { value } }));
    assert.equal(readCatalogDraft(f.window, f.host).committedValue, value);
    f.inputs[0].focus();
    f.inputs[0].dispatchEvent(new f.window.Event("selectionchange"));
    assert.equal(readCatalogDraft(f.window, f.host).committedValue, value);
    f.inputs[0].value = "Next draft";
    f.field.dispatchEvent(new f.window.CustomEvent("mdInput", { bubbles: true, composed: true, detail: "Next draft" }));
    assert.equal(readCatalogDraft(f.window, f.host).committedValue, undefined);
    assert.equal(readCatalogDraft(f.window, f.host).text, "Next draft");
  }
});


test("first snapshot leaves an active native composition untouched and admits its final edit once", async t => {
  const f = fixture(t);
  const listeners = [];
  const add = f.window.document.addEventListener.bind(f.window.document);
  f.window.document.addEventListener = (name, listener, options) => {
    if (name === "compositionstart") listeners.push(listener);
    add(name, listener, options);
  };
  f.boot();
  f.inputs[0].focus();
  f.inputs[0].value = "かな";
  // Exercise the trusted native capture branch without pretending JSDOM can run an IME.
  for (const listener of listeners) listener({ type: "compositionstart", isTrusted: true, composedPath: () => [f.inputs[0]] });
  assert.equal(readCatalogDraft(f.window, f.host).composing, true);
  const writes = [], sent = [];
  Object.defineProperty(f.host, "value", { get: () => "Initial", set: value => writes.push(value) });
  f.host.setAttribute("data-awc-motion-ready", "");
  let attached = false;
  const library = createStringControlLibrary({ scope: f.window,
    ownership: { claim() { return { host: f.host, markAttached() { attached = true; completeCatalogStartup(f.window, f.host); }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, _signal, apply) { apply(); } },
  }, { tag: "awc-search", properties: {}, falsy: {}, reserved: { classes: [], attributes: [], declarations: [] } }, {
    name: "MdSearch", formAssociated: false, holdUntilRendered: true, tracksComposition: true,
    routes: [{ name: "mdInput", class: "value", readValue: event => event.detail }],
    create() { return { applyOptions() {}, writeValue(value) { f.host.value = value; }, draftValue: draft => draft.text, waitForPresentation() {} }; },
    method() {},
  });
  library.connect(id, channel, { async invokeMethodAsync(_method, json) { sent.push(JSON.parse(json)); return null; } },
    JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" }), "server");
  t.after(() => library.disconnect(id, channel));
  library.receive(id, channel, { type: "snapshot", stateVersion: 2, generation: 0, revision: 0, presentation: {} });
  library.receive(id, channel, { type: "value", stateVersion: 3, generation: 0, revision: 0, directive: "apply", value: "Initial" });
  await setImmediate();
  assert.equal(attached, true);
  assert.deepEqual(writes, []);
  assert.equal(f.inputs[0].value, "かな");
  assert.equal(sent.filter(message => message.type === "edit").length, 0);
  f.inputs[0].dispatchEvent(new f.window.CompositionEvent("compositionend", { bubbles: true, composed: true }));
  f.host.dispatchEvent(new f.window.CustomEvent("mdInput", { detail: "かな", bubbles: true, composed: true }));
  await setImmediate();
  assert.deepEqual(sent.filter(message => message.type === "edit").map(message => message.value), ["かな"]);
});


test("catalog protects a trusted composition from intermediate Core blur/rehome notifications", t => {
  const f = fixture(t, "awc-number-field");
  const input = f.inputs[0];
  const captured = new Map(), add = f.window.document.addEventListener.bind(f.window.document);
  f.window.document.addEventListener = (name, listener, options) => {
    if (name.startsWith("composition")) captured.set(name, listener);
    add(name, listener, options);
  };
  f.boot(); input.focus();
  // Exercise the trusted recorder directly; browser CDP coverage supplies actual
  // trusted composition events. Untrusted events remain ignored in production.
  const native = (type, data) => captured.get(type)({ type, data, isTrusted: true, composedPath: () => [input] });
  f.field.dispatchEvent(new f.window.CustomEvent("mdInput", { detail: "", bubbles: true, composed: true }));
  native("compositionstart", "");
  input.value = "7,";
  native("compositionupdate", "7,");
  assert.equal(readCatalogDraft(f.window, f.host).text, "7,");
  assert.equal(readCatalogDraft(f.window, f.host).composing, true);
  // Core blur/rehome notifications do not finish the native composition session.
  input.value = "";
  f.field.dispatchEvent(new f.window.CustomEvent("mdInput", { detail: "", bubbles: true, composed: true }));
  f.host.dispatchEvent(new f.window.CustomEvent("mdChange", { detail: { value: null }, bubbles: true, composed: true }));
  assert.equal(readCatalogDraft(f.window, f.host).text, "7,");
  assert.equal(readCatalogDraft(f.window, f.host).composing, true);
  input.value = "7,5";
  native("compositionend", "7,5");
  assert.equal(readCatalogDraft(f.window, f.host).text, "7,5");
  assert.equal(readCatalogDraft(f.window, f.host).composing, false);
});


test("catalog restores a captured range while rehomed/unfocused without taking focus", t => {
  const f = fixture(t, "awc-number-field");
  f.inputs[0].value = "7,"; f.inputs[0].setSelectionRange(1, 2, "backward"); f.boot();
  const draft = readCatalogDraft(f.window, f.host);
  f.inputs[0].value = "";
  restoreCatalogDraft(f.host, draft);
  assert.deepEqual([f.inputs[0].selectionStart, f.inputs[0].selectionEnd, f.inputs[0].selectionDirection], [1, 2, "backward"]);
  assert.notEqual(f.inputs[0].getRootNode().activeElement, f.inputs[0]);
});

test("clean catalog seeding cannot turn transient Core hydration writes into a user draft", async t => {
  const f = fixture(t, "awc-autocomplete");
  const input = f.inputs[0];
  const listeners = [], add = f.window.document.addEventListener.bind(f.window.document);
  f.window.document.addEventListener = (name, listener, options) => {
    if (name === "input") listeners.push(listener);
    add(name, listener, options);
  };
  f.boot();
  assert.equal(readCatalogDraft(f.window, f.host), undefined);
  input.value = ""; // Core's transient nested editor hydration, without user input.
  f.host.classList.add("hydrating");
  await setImmediate();
  assert.equal(readCatalogDraft(f.window, f.host), undefined);
  input.value = input.defaultValue;
  f.host.setAttribute("data-awc-motion-ready", "");
  await setImmediate();
  assert.equal(input.value, "Initial");
  assert.equal(readCatalogDraft(f.window, f.host), undefined);
  // A real subsequent deletion must still become an empty draft.
  input.focus(); input.value = "";
  for (const listener of listeners) listener({ type: "input", isTrusted: true, composedPath: () => [input] });
  assert.equal(readCatalogDraft(f.window, f.host).text, "");
});

test("catalog seeds a pre-capture deletion and retries initial seeding until editors exist", async t => {
  const deleted = fixture(t, "awc-autocomplete");
  deleted.inputs[0].value = ""; deleted.boot();
  assert.equal(readCatalogDraft(deleted.window, deleted.host).text, "");
  const streamed = fixture(t, "awc-autocomplete");
  const input = streamed.inputs[0]; input.remove(); streamed.boot();
  assert.equal(readCatalogDraft(streamed.window, streamed.host), undefined);
  input.value = "Typed before capture"; streamed.field.shadowRoot.append(input);
  await setImmediate();
  assert.equal(readCatalogDraft(streamed.window, streamed.host).text, "Typed before capture");
});

for (const claimed of [false, true]) test(`pending catalog transfer restores focus before async attachment (lease claimed: ${claimed})`, t => {
  const f = fixture(t, "awc-number-field");
  const input = f.inputs[0]; input.value = "7,";
  input.focus(); input.setSelectionRange(1, 2, "backward");
  const store = f.boot();
  const lease = claimed ? store.claimShell(id, "awc-number-field", () => {}) : undefined;
  // Core blur normalization can collapse the ownership bookmark before detach;
  // the accepted native draft still carries the original composition range.
  input.setSelectionRange(2, 2);
  const replacement = f.shell.cloneNode(false);
  f.shell.remove();
  // JSDOM retains focus inside a removed shadow subtree. Removing/reinserting
  // the same editor models the browser's observed focus loss on shell removal.
  input.remove(); f.field.shadowRoot.append(input);
  f.window.document.body.append(replacement);
  assert.equal(replacement.firstElementChild, f.host);
  assert.equal(f.window.document.activeElement, f.host, "document focus must return at transfer, before markAttached");
  assert.equal(f.host.shadowRoot.activeElement, f.field);
  assert.equal(input.getRootNode().activeElement, input);
  assert.deepEqual([input.value, input.selectionStart, input.selectionEnd, input.selectionDirection], ["7,", 1, 2, "backward"]);
  assert.equal(replacement.getAttribute("data-awc-ready")?.includes("attached") ?? false, false);
  lease?.release();
});

test("pending catalog transfer does not steal focus chosen after removal", t => {
  const f = fixture(t, "awc-number-field");
  const input = f.inputs[0]; input.value = "7,"; f.boot(); input.focus();
  const elsewhere = f.window.document.createElement("input"); f.window.document.body.append(elsewhere);
  const replacement = f.shell.cloneNode(false);
  f.shell.remove(); elsewhere.focus(); f.window.document.body.append(replacement);
  assert.equal(replacement.firstElementChild, f.host);
  assert.equal(f.window.document.activeElement, elsewhere);
  assert.notEqual(input.getRootNode().activeElement, input);
});


test("pending command guard follows the retained host into its interactive shell", async t => {
  const f = fixture(t, "awc-button");
  f.boot();
  const notice = f.shell.querySelector('[data-awc-catalog-status]');
  const next = f.window.document.createElement('awc-shell');
  next.setAttribute('data-awc-id', 'c'.repeat(32));
  next.setAttribute('data-awc-kind', 'awc-button');
  next.setAttribute('data-awc-mode', 'shell');
  // Blazor replaces the shell while ownership retains its Core subtree.
  f.shell.replaceWith(next);
  next.append(f.host);
  assert.equal(prepareCatalogStartup(f.window, f.host), true);
  assert.equal(next.getAttribute('aria-busy'), 'true');
  assert.equal(notice.parentElement, next);
  assert.equal(next.querySelectorAll('[data-awc-catalog-status]').length, 1);
  assert.equal(notice.getAttribute('role'), 'status');
  assert.ok(notice.textContent);
  assert.equal(f.host.hasAttribute('inert'), true);
  prepareCatalogStartup(f.window, f.host);
  assert.equal(next.querySelectorAll('[data-awc-catalog-status]').length, 1);
  completeCatalogStartup(f.window, f.host);
  assert.equal(next.getAttribute('aria-busy'), null);
  assert.equal(notice.isConnected, false);
  assert.equal(f.host.hasAttribute('inert'), false);
});

for (const tag of ['awc-date-picker', 'awc-autocomplete']) test(`${tag}: pending buttons allow Tab but reject activation`, t => {
  const f = fixture(t, tag), button = f.window.document.createElement('button');f.host.shadowRoot.append(button);f.boot();
  for (const [key, shiftKey, blocked] of [['Tab', false, false], ['Tab', true, false], ['Enter', false, true], [' ', false, true], ['ArrowDown', false, true]]) {
    const event = new f.window.KeyboardEvent('keydown', { key, shiftKey, bubbles: true, composed: true, cancelable: true });button.dispatchEvent(event);assert.equal(event.defaultPrevented, blocked, `${key}/${shiftKey}`);
  }
});
for (const existing of [false, true]) test(`catalog status uses configured Slow exactly, existing=${existing}`, t => {
  const f = fixture(t, 'awc-autocomplete'), meta = f.window.document.createElement('meta');meta.name = 'awc-strings';meta.content = JSON.stringify({ slow: 'Chargement en cours' });f.window.document.head.append(meta);
  if (existing) {const notice = f.window.document.createElement('span');notice.setAttribute('data-awc-catalog-status', '');notice.textContent = 'Old server text';f.shell.append(notice);}
  f.boot();assert.equal(f.shell.querySelector('[data-awc-catalog-status]').textContent, 'Chargement en cours');
});
for (const tag of ['awc-meter', 'awc-bar-chart', 'awc-organization-chart', 'awc-table']) for (const authored of [false, true]) test(`${tag}: readable pending/failure preserves authored inert=${authored}`, async t => {
  const { showStartupFailure } = await loadModules(['./client/src/startup-failure.ts']);const f = fixture(t, tag, '');f.host.setAttribute('data-awc-catalog-readable', '');if (!authored) f.host.removeAttribute('inert');
  const button = f.window.document.createElement('button');f.host.shadowRoot.append(button);let commands = 0;button.addEventListener('click', () => commands++);
  f.boot();assert.equal(f.host.hasAttribute('inert'), authored);button.click();assert.equal(commands, 0);
  showStartupFailure(f.host, () => {});assert.equal(f.host.hasAttribute('inert'), authored);assert.equal(f.shell.hasAttribute('aria-busy'), false);assert.equal(f.shell.querySelector('[data-awc-catalog-status]'), null);
  f.host.classList.add('still-readable');await setImmediate();assert.equal(f.shell.querySelector('[data-awc-catalog-status]'), null);button.click();assert.equal(commands, 0);
});
for (const prior of [false, true]) test(`property failure retires status; Retry persists only eligible other drafts, prior=${prior}`, async t => {
  const { textFieldDraftFeature } = await loadModules(['./client/src/draft-capture.ts']);const f = fixture(t, 'awc-search');f.window.console.error = () => {};
  if (f.window.document.readyState === 'loading') await new Promise(resolve => f.window.document.addEventListener('DOMContentLoaded', resolve, { once: true }));textFieldDraftFeature.install({ window: f.window });
  for (const [index, type, autocomplete] of [[0, 'text', ''], [1, 'password', ''], [2, 'text', 'one-time-code'], [3, 'text', 'cc-number'], [4, 'text', 'off']]) {
    const shell = f.window.document.createElement('awc-shell');shell.setAttribute('data-awc-kind', 'awc-text-field');shell.setAttribute('data-awc-id', String(index));shell.setAttribute('data-awc-draft-key', 'a'.repeat(64));shell.setAttribute('data-awc-draft-claim', index.toString(16).padStart(16, '0') + '.0');
    const host = f.window.document.createElement('awc-text-field'), input = f.window.document.createElement('input');input.setAttribute('part', 'input');input.type = type;input.autocomplete = autocomplete;input.defaultValue = 'Initial';host.attachShadow({ mode: 'open' }).append(input);shell.append(host);f.window.document.body.append(shell);input.value = index ? 'Sensitive' : 'Keep this';host.dispatchEvent(new f.window.CustomEvent('mdInput', { detail: input.value, bubbles: true, composed: true }));
  }
  f.inputs[0].value = 'Native draft';if (prior) f.boot();f.host.setAttribute('data-awc-catalog-props', '{"unsupported":true}');if (!prior) f.boot();else assert.equal(prepareCatalogStartup(f.window, f.host), false);
  assert.equal(f.shell.querySelector('[data-awc-catalog-status]'), null);assert.equal(f.shell.hasAttribute('aria-busy'), false);assert.equal(f.inputs[0].value, 'Native draft');assert.equal(readCatalogDraft(f.window, f.host), undefined);
  f.host.classList.add('later');await setImmediate();assert.equal(f.shell.querySelector('[data-awc-catalog-status]'), null);
  let reloads = 0;f.window.history.go = delta => {assert.equal(delta, 0);reloads++;assert.deepEqual(JSON.parse(f.window.sessionStorage.getItem('awc.blazor.drafts.v1')).map(item => item.text), ['Keep this']);};f.shell.querySelector('[data-awc-startup-failure] button').click();assert.equal(reloads, 1);
});
test('OTP composing cell retains multi-character content/range until composition ends', t => {
  const f = fixture(t, 'awc-otp-field'), captured = new Map(), add = f.window.document.addEventListener.bind(f.window.document);
  f.window.document.addEventListener = (name, listener, options) => {if ((name.startsWith('composition') || name === 'input') && !captured.has(name)) captured.set(name, listener);add(name, listener, options);};f.boot();const input = f.inputs[1];f.inputs[0].value = '9';input.focus();
  // Unit-test the recorder's trusted boundary; separate CDP evidence uses real events.
  const native = (type, data) => captured.get(type)({ type, data, isTrusted: true, composedPath: () => [input] });native('compositionstart', '');input.value = '12';input.setSelectionRange(0, 2, 'forward');native('input', '12');
  const draft = readCatalogDraft(f.window, f.host);let writes = 0, canonical = '9';Object.defineProperty(f.host, 'value', { get: () => canonical, set(value) {writes++;canonical = value.replace(/[^0-9]/g, '');} });f.inputs.forEach(cell => {cell.value = '';});restoreCatalogDraft(f.host, draft, true);
  assert.deepEqual(f.inputs.map(cell => cell.value), ['9', '12', '', '']);assert.equal(writes, 0);assert.deepEqual([input.selectionStart, input.selectionEnd, input.selectionDirection], [0, 2, 'forward']);native('compositionend', '12');const settled = readCatalogDraft(f.window, f.host);assert.equal(settled.composing, false);restoreCatalogDraft(f.host, settled, true);assert.equal(writes, 1);assert.equal(canonical, '912');assert.deepEqual(f.inputs.map(cell => cell.value), ['9', '1', '2', '']);
});

for (const authoredInert of [false, true]) test(`readable attachment failure blocks only activation until cleared, authored inert=${authoredInert}`, async t => {
  const { showStartupFailure, clearStartupFailure } = await loadModules(['./client/src/startup-failure.ts']);
  const f = fixture(t, 'awc-organization-chart');
  f.host.setAttribute('data-awc-catalog-readable', '');
  if (authoredInert) f.host.setAttribute('inert', '');
  const button = f.window.document.createElement('button');
  button.textContent = 'Expand readable tree';
  f.host.shadowRoot.append(button);
  let actions = 0;
  for (const type of ['click', 'pointerdown', 'keydown']) button.addEventListener(type, event => {
    if (event.key !== 'Tab') actions++;
  });
  f.boot();
  completeCatalogStartup(f.window, f.host);
  assert.equal(f.host.hasAttribute('data-awc-catalog-pending'), false);
  showStartupFailure(f.host, () => {});
  assert.equal(f.host.hasAttribute('inert'), authoredInert);
  assert.equal(button.textContent, 'Expand readable tree');
  button.click();
  button.dispatchEvent(new f.window.Event('pointerdown', { bubbles: true, composed: true, cancelable: true }));
  for (const key of ['Enter', ' ', 'ArrowDown']) {
    const event = new f.window.KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true });
    button.dispatchEvent(event);
    assert.equal(event.defaultPrevented, true);
  }
  assert.equal(actions, 0);
  for (const shiftKey of [false, true]) {
    const event = new f.window.KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, composed: true, cancelable: true });
    button.dispatchEvent(event);
    assert.equal(event.defaultPrevented, false);
  }
  clearStartupFailure(f.host);
  clearStartupFailure(f.host);
  button.click();
  assert.equal(actions, 1);
  assert.equal(f.host.hasAttribute('inert'), authoredInert);
});
