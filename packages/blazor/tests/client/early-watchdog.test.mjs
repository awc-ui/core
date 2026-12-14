import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { JSDOM, VirtualConsole } from "jsdom";
import { loadModules, readFixture } from "./support/bundle.mjs";

const { libraryStartupWatchdogFeature, showStartupFailure, waitForCoreSlow } = await loadModules([
  "./client/src/early-watchdog.ts", "./client/src/startup-failure.ts",
]);
const { markLibraryStartupRegistered } = await loadModules(["./client/src/early-watchdog.ts"]);

function fixture(t) {
  const { window } = new JSDOM('<meta name="awc-config" content=\'{"assetSlowMs":30,"assetFailureMs":73}\'>');
  const set = window.setTimeout;
  const clear = window.clearTimeout;
  const timers = new Map();
  let next = 0;
  window.setTimeout = (callback, delay) => {
    timers.set(++next, { callback, delay });
    return next;
  };
  window.clearTimeout = (id) => timers.delete(id);
  let reloads = 0;
  window.history.go = (delta) => { assert.equal(delta, 0); reloads++; };
  t.after(() => {
    markLibraryStartupRegistered(window);
    window.setTimeout = set;
    window.clearTimeout = clear;
    window.close();
  });

  const hosts = new Map();
  const store = { controlIds: () => Array.from(hosts.keys()), host: id => hosts.get(id) };
  return {
    window, timers, hosts,
    install: () => libraryStartupWatchdogFeature.install({ window, store }),
    expire(delay = Infinity) {
      for (const [id, timer] of timers) {
        if (timer.delay > delay) continue;
        timers.delete(id);
        timer.callback();
      }
    },
    add(id, shellAttributes = 'data-awc-restore="server:5000"') {
      const template = window.document.createElement("template");
      template.innerHTML = `<awc-shell ${shellAttributes}><awc-text-field></awc-text-field></awc-shell>`;
      const shell = template.content.firstElementChild;
      const host = shell.firstElementChild;
      hosts.set(id, host);
      window.document.body.append(shell);
      return { shell, host };
    },
    reloads: () => reloads,
  };
}

test("the watchdog uses the configured deadline and shows one announced failure with explicit retry", (t) => {
  const page = fixture(t);
  const pending = page.add("pending");
  const attached = page.add("attached", 'data-awc-attach="id" data-awc-ready="attached"');
  const staticField = page.add("static", "");
  page.install();
  page.install();
  assert.deepEqual([...page.timers.values()].map(timer => timer.delay), [30, 73]);
  assert.equal(pending.shell.querySelector('[role="alert"]'), null);
  assert.equal(pending.shell.querySelector('[role="status"]'), null);
  page.expire(30);
  assert.equal(pending.shell.querySelector('[role="status"]').textContent, "Still loading");
  assert.equal(pending.shell.getAttribute("data-awc-ready"), "slow");
  assert.equal(pending.shell.querySelector('[role="alert"]'), null);
  assert.ok(!pending.host.inert);
  assert.equal(staticField.shell.querySelector('[role="status"]'), null);
  assert.equal(attached.shell.querySelector('[role="status"]'), null);
  page.expire();
  assert.equal(pending.shell.querySelector('[role="status"]'), null);
  const notice = pending.shell.querySelector('[role="alert"]');
  assert.match(notice.textContent, /Could not load.*may discard unsaved input/);
  assert.equal(pending.host.inert, true);
  assert.equal(pending.shell.getAttribute("data-awc-ready"), "failed");
  assert.equal(page.reloads(), 0);
  notice.querySelector("button").click();
  assert.equal(page.reloads(), 1);
  assert.equal(attached.shell.querySelector('[role="alert"]'), null);
  assert.equal(staticField.shell.querySelector('[role="alert"]'), null);
});

test("registration in either order cancels the watchdog without changing host readiness", (t) => {
  for (const first of ["module", "early"]) {
    const page = fixture(t);
    const { host, shell } = page.add("pending");
    if (first === "module") markLibraryStartupRegistered(page.window);
    page.install();
    if (first === "early") markLibraryStartupRegistered(page.window);
    markLibraryStartupRegistered(page.window);
    assert.equal(page.timers.size, 0);
    page.expire();
    assert.equal(shell.querySelector('[role="alert"]'), null);
    assert.ok(!host.inert);
  }
});

test("registration clears Library slow status without removing an overlapping Core status", (t) => {
  const page = fixture(t);
  const { host, shell } = page.add("pending");
  shell.setAttribute("data-awc-ready", "markup-available");
  const meta = page.window.document.createElement("meta");
  meta.name = "awc-strings";
  meta.content = JSON.stringify({ slow: "<Local slow>" });
  page.window.document.head.append(meta);
  page.install();
  const abort = waitForCoreSlow(page.window, host, 30);
  page.expire(30);
  const status = shell.querySelector('[role="status"]');
  assert.equal(status.textContent, "<Local slow>");
  assert.equal(status.childElementCount, 0);
  assert.equal(status.className, "awc-startup-slow-assistive");
  assert.equal(shell.querySelectorAll('[role="status"]').length, 1);
  markLibraryStartupRegistered(page.window);
  assert.equal(shell.querySelector('[role="status"]'), status);
  abort();
  abort();
  assert.equal(shell.querySelector('[role="status"]'), null);
  assert.equal(shell.getAttribute("data-awc-ready"), "markup-available");
  assert.equal(page.timers.size, 0);
});

test("fast Core startup aborts its slow timer before publishing status", (t) => {
  const page = fixture(t);
  const { host, shell } = page.add("pending");
  waitForCoreSlow(page.window, host, 30)();
  page.expire();
  assert.equal(shell.querySelector('[role="status"]'), null);
  assert.equal(shell.getAttribute("data-awc-ready"), null);
});


test("late registration clears only watchdog failures, including hosts added after timeout", async (t) => {
  const page = fixture(t);
  const original = page.add("original");
  const separateFailure = page.add("separate");
  showStartupFailure(separateFailure.host, () => {});
  page.install();
  page.expire();
  original.shell.remove();
  const destination = page.add("destination", 'data-awc-attach="id"');
  const moved = page.add("moved", 'data-awc-attach="id"');
  moved.host.remove();
  moved.shell.append(original.host, ...original.shell.querySelectorAll('[role="alert"]'));
  page.hosts.set("moved", original.host);
  await Promise.resolve();

  assert.equal(moved.shell.querySelectorAll('[role="alert"]').length, 1);
  assert.equal(moved.shell.getAttribute("data-awc-ready"), "failed");
  assert.equal(destination.shell.querySelectorAll('[role="alert"]').length, 1);
  markLibraryStartupRegistered(page.window);
  assert.equal(moved.shell.querySelector('[role="alert"]'), null);
  assert.equal(original.host.inert, false);
  assert.equal(destination.shell.querySelector('[role="alert"]'), null);
  assert.equal(separateFailure.shell.querySelectorAll('[role="alert"]').length, 1);
  const fresh = page.add("fresh");
  await Promise.resolve();
  assert.equal(fresh.shell.querySelector('[role="alert"]'), null);
});


test("the product entry clears hostless alerts on registration before its first connect", async (t) => {
  const errors = [];
  const virtualConsole = new VirtualConsole().on("jsdomError", error => errors.push(error));
  const { window } = new JSDOM(`<!doctype html>
    <meta name="awc-compat" content='{"library":"1.2.0","core":"1.2.0","protocol":${readFixture("catalog.json").protocol}}'>
    <meta name="awc-config" content='{"assetFailureMs":1}'>
    <main></main><aside></aside>`, { virtualConsole });
  const names = [
    "document", "customElements", "Element", "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement",
    "HTMLTemplateElement", "DOMException", "ShadowRoot", "MutationObserver", "history", "addEventListener", "removeEventListener",
  ];
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  for (const name of names) {
    const value = name.endsWith("EventListener") ? window[name].bind(window) : window[name];
    Object.defineProperty(globalThis, name, { value, configurable: true });
  }
  t.after(() => {
    markLibraryStartupRegistered(globalThis);
    for (const name of names) {
      if (previous[name]) Object.defineProperty(globalThis, name, previous[name]);
      else delete globalThis[name];
    }
    window.close();
    assert.deepEqual(errors, [], "uncaught jsdom errors during startup and DOM updates");
  });
  const { installOwnership } = await loadModules(["./client/src/ownership.ts"]);
  const store = installOwnership(globalThis, "early", [libraryStartupWatchdogFeature]);
  assert.ok(store);

  const id = "a".repeat(32);
  const attach = "b".repeat(32);
  const shell = document.createElement("awc-shell");
  shell.setAttribute("data-awc-kind", "awc-text-field");
  shell.setAttribute("data-awc-mode", "shell");
  shell.setAttribute("data-awc-id", id);
  shell.setAttribute("data-awc-attach", attach);
  shell.setAttribute("data-awc-ready", "other-status");
  document.querySelector("main").append(shell);
  const hostless = [
    ["awc-chip", "d".repeat(32), "e".repeat(32)],
    ["awc-badge", "f".repeat(32), "1".repeat(32)],
    ["awc-avatar", "2".repeat(32), "3".repeat(32)],
    ["awc-divider", "4".repeat(32), "5".repeat(32)],
    ["awc-loading-indicator", "6".repeat(32), "7".repeat(32)],
    ["awc-meter", "c".repeat(32), "d".repeat(32)],
    ["awc-progress-indicator", "8".repeat(32), "9".repeat(32)],
    ["awc-skeleton", "e".repeat(32), "f".repeat(32)],
    ["awc-status-dot", "a1".repeat(16), "b1".repeat(16)],
    ["awc-autocomplete", "a2".repeat(16), "b2".repeat(16)],
    ["awc-search", "a3".repeat(16), "b3".repeat(16)],
    ["awc-otp-field", "a4".repeat(16), "b4".repeat(16)],
  ].map(([kind, controlId, attachId]) => {
    const element = shell.cloneNode();
    element.setAttribute("data-awc-kind", kind);
    element.setAttribute("data-awc-id", controlId);
    element.setAttribute("data-awc-attach", attachId);
    document.querySelector("main").append(element);
    return { element, controlId, attachId };
  });
  await sleep(1);

  for (const { element, controlId, attachId } of hostless) {
    const notice = element.querySelector("[role=alert]");
    assert.match(notice?.textContent ?? "", /may discard unsaved input/);
    assert.deepEqual([...element.childNodes], [notice]);
    assert.throws(() => store.validateShell(controlId, attachId), /unavailable/);
  }

  const firstNotice = shell.querySelector("[role=alert]");
  assert.equal(firstNotice?.getAttribute("role"), "alert");
  assert.match(firstNotice.textContent, /may discard unsaved input/);
  assert.equal(firstNotice.querySelector("button").disabled, false);
  assert.deepEqual([...shell.childNodes], [firstNotice]);
  assert.equal(store.claimShell(id, "awc-text-field", () => {}), undefined);
  assert.throws(() => store.validateShell(id, attach), /unavailable/);

  document.querySelector("aside").append(shell);
  await Promise.resolve();
  assert.equal(shell.querySelector("[role=alert]"), firstNotice);
  assert.deepEqual(store.takeDiagnostics(), []);

  const compat = document.querySelector('meta[name="awc-compat"]');
  const validCompatibility = compat.content;
  compat.content = JSON.stringify({ library: "1.2.0", core: "1.2.0", protocol: readFixture("catalog.json").protocol - 1 });
  await loadModules(["./client/src/library-entry.ts"]);
  assert.equal(shell.querySelector("[role=alert]"), firstNotice);

  compat.content = validCompatibility;
  const product = await loadModules(["./client/src/library-entry.ts"]);
  assert.equal(shell.querySelector("[role=alert]"), null);
  assert.equal(shell.getAttribute("data-awc-ready"), "other-status");
  assert.equal(shell.childNodes.length, 0);
  for (const { element, controlId, attachId } of hostless) {
    assert.equal(element.childNodes.length, 0);
    assert.equal(element.getAttribute("data-awc-ready"), "other-status");
    assert.equal(store.validateShell(controlId, attachId), "connected");
  }

  const config = document.querySelector('meta[name="awc-config"]');
  config.content = JSON.stringify({ assetSlowMs: 1, assetFailureMs: 5000 });
  window.customElements.define("awc-text-field", class extends window.HTMLElement {});
  const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Development", verbosity: "none" });
  const connection = "c".repeat(32);
  assert.equal(product.connect(id, connection, { invokeMethodAsync: async () => null }, connected, "server", attach), "connected");
  assert.equal(shell.children.length, 1);
  assert.equal(shell.firstElementChild.localName, "awc-text-field");
  product.receive(id, connection, JSON.stringify({
    type: "snapshot", stateVersion: 2, generation: 1, revision: 0,
    presentation: { properties: { label: "Field" } },
  }));
  product.receive(id, connection, JSON.stringify({
    type: "value", stateVersion: 3, generation: 1, revision: 0, directive: "apply", value: "Waiting for Core",
  }));
  await sleep(1);
  assert.match(shell.getAttribute("data-awc-ready"), /\bslow\b/);
  assert.equal(shell.querySelector('[role="status"]').textContent, "Still loading");
  product.disconnect(id, connection);
  assert.doesNotMatch(shell.getAttribute("data-awc-ready") ?? "", /\bslow\b/);
  assert.equal(shell.querySelector('[role="status"]'), null);
  assert.equal(shell.querySelector('[role="alert"]'), null);
});

for (const invalid of [false, true]) test(`catalog watchdog late registration rearms draft and first snapshot, invalid properties=${invalid}`, async t => {
  const { catalogStartupFeature, prepareCatalogStartup, readCatalogDraft, completeCatalogStartup, createSearchLibrary } = await loadModules([
    './client/src/catalog-startup.ts', './client/src/search-library.ts',
  ]);
  const page = fixture(t);
  const id = 'a'.repeat(32), channel = 'b'.repeat(32);
  const shell = page.window.document.createElement('awc-shell');
  shell.setAttribute('data-awc-kind', 'awc-search');
  shell.setAttribute('data-awc-mode', 'shell');
  shell.setAttribute('data-awc-id', id);
  shell.setAttribute('data-awc-restore', 'server:5000');
  const host = page.window.document.createElement('awc-search');
  host.setAttribute('data-awc-catalog-pending', '');
  host.setAttribute('inert', 'awc-catalog');
  host.attachShadow({ mode: 'open' }).innerHTML = '<input part="input" type="search" aria-label="Search" value="Initial">';
  shell.append(host);
  page.window.document.body.append(shell);
  page.hosts.set(id, host);
  const input = host.shadowRoot.firstElementChild;
  input.value = 'Keep this';
  input.focus();
  input.setSelectionRange(1, 5, 'backward');
  catalogStartupFeature.install({ window: page.window });
  assert.equal(readCatalogDraft(page.window, host).text, 'Keep this');
  if (invalid) {
    host.setAttribute('data-awc-catalog-props', '{"unreviewed":true}');
    page.window.console.error = () => {};
    assert.equal(prepareCatalogStartup(page.window, host), false);
  }
  page.install();
  page.expire();
  assert.ok(shell.querySelector('[role="alert"]'));
  assert.equal(shell.hasAttribute('aria-busy'), false);
  assert.equal(prepareCatalogStartup(page.window, host), false, 'failure must clear before capture resumes');
  assert.equal(shell.querySelector('[data-awc-catalog-status]'), null);
  markLibraryStartupRegistered(page.window);
  assert.equal(prepareCatalogStartup(page.window, host), !invalid);
  if (invalid) {
    assert.equal(readCatalogDraft(page.window, host), undefined);
    assert.ok(shell.querySelector('[role="alert"]'), 'late Library registration cannot clear an invalid-property failure');
    return;
  }
  assert.equal(shell.querySelector('[role="alert"]'), null);
  assert.equal(readCatalogDraft(page.window, host).text, 'Keep this');
  assert.deepEqual([input.selectionStart, input.selectionEnd, input.selectionDirection], [1, 5, 'backward']);
  const messages = [];
  let value = 'Initial', attached = false;
  Object.defineProperty(host, 'value', { get: () => value, set(next) { value = next; input.value = next; } });
  const library = createSearchLibrary({
    scope: page.window,
    ownership: { claim() { return { host, markAttached() { attached = true; completeCatalogStartup(page.window, host); }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, _signal, apply) {
      assert.equal(prepareCatalogStartup(page.window, host), true);
      host.setAttribute('data-awc-motion-ready', '');
      apply();
    } },
  }, { tag: 'awc-search', properties: {}, falsy: {}, reserved: { classes: [], attributes: [], declarations: [] } });
  library.connect(id, channel, { async invokeMethodAsync(_method, json) { messages.push(JSON.parse(json)); return null; } },
    JSON.stringify({ type: 'connected', stateVersion: 1, environment: 'Production', verbosity: 'none' }), 'server');
  t.after(() => library.disconnect(id, channel));
  library.receive(id, channel, { type: 'snapshot', stateVersion: 2, generation: 0, revision: 0, presentation: {} });
  library.receive(id, channel, { type: 'value', stateVersion: 3, generation: 0, revision: 0, directive: 'apply', value: 'Initial' });
  for (let turn = 0; turn < 20 && !attached; turn++) await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(attached, true);
  assert.equal(input.value, 'Keep this');
  assert.deepEqual([input.selectionStart, input.selectionEnd, input.selectionDirection], [1, 5, 'backward']);
  assert.equal(shell.hasAttribute('aria-busy'), false);
  assert.equal(shell.querySelector('[data-awc-catalog-status]'), null);
  assert.deepEqual(messages.filter(m => m.type === 'edit').map(m => m.value), ['Keep this']);
  assert.equal(messages.some(m => m.type === 'command'), false);
});
