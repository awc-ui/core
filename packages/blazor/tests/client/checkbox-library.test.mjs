import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createCheckboxLibrary } = await loadModules(["./client/src/checkbox-library.ts"]);
const id = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const channel = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

async function settle() {
  for (let index = 0; index < 20; index++) await null;
}

async function connected(t, respond = () => null, browserPending = false) {
  const { window } = new JSDOM(`<main><span id="external">Outside label</span><awc-shell data-awc-kind="awc-checkbox"><awc-checkbox></awc-checkbox><label data-awc-checkbox-label>Accept terms</label></awc-shell></main>`);
  t.after(() => window.close());
  class Checkbox extends window.HTMLElement {
    checked = false;
    indeterminate = false;
  }
  window.customElements.define("awc-checkbox", Checkbox);
  const host = window.document.querySelector("awc-checkbox");
  const shell = host.parentElement;
  const calls = [];
  let attachments = 0;
  if (browserPending) {
    window.requestAnimationFrame = () => 1;
    window.cancelAnimationFrame = () => {};
    shell.setAttribute("data-awc-ready", "mounting");
    host.setAttribute("data-awc-browser-pending", "");
    host.setAttribute("data-awc-motion-ready", "");
    host.classList.add("md-checkbox--indeterminate");
    host.attachShadow({ mode: "open" }).innerHTML = '<span part="target"></span>';
  }
  const module = createCheckboxLibrary({
    scope: window,
    ownership: {
      claim() { return { host, markAttached() { attachments++; }, release() {} }; },
    },
    core: { async applyFirstSnapshot(_host, _signal, apply) { apply(); } },
  });
  const connect = (connection) => module.connect(id, connection, {
    invokeMethodAsync(_method, raw) {
      const message = JSON.parse(raw);
      calls.push(message);
      return Promise.resolve(respond(message));
    },
  }, JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "warning" }), "server");

  connect(channel);
  let version = 1;
  const send = (message) => module.receive(id, channel, JSON.stringify({ ...message, stateVersion: ++version }));
  const snapshot = (revision, extra = {}) => send({
    type: "snapshot", generation: 0, revision,
    presentation: {
      checkboxLabel: "Accept terms",
      checkboxIndeterminateRevision: revision,
      properties: { indeterminate: true },
      ...extra,
    },
  });
  snapshot(0);
  send({ type: "value", generation: 0, revision: 0, value: false, directive: "apply" });
  await settle();
  return { window, module, host, shell, snapshot, calls, send, connect, get attachments() { return attachments; } };
}

test("a newer authoritative mixed revision reasserts the value, while a rerender leaves the draft", async t => {
  const { host, snapshot } = await connected(t);
  assert.equal(host.indeterminate, true);
  // This is the transient mixed change Core produces on a user activation.
  host.indeterminate = false;
  snapshot(0, { class: "rerender" });
  assert.equal(host.indeterminate, false);
  snapshot(1);
  assert.equal(host.indeterminate, true);
});

test("a later consumer aria-labelledby displaces the owned label and removing it restores the fallback", async t => {
  const { host, shell, snapshot } = await connected(t);
  const label = shell.querySelector("label");
  assert.equal(label.htmlFor, host.id);
  assert.equal(host.getAttribute("aria-labelledby"), label.id);
  snapshot(0, { attributes: { "aria-labelledby": "external" } });
  assert.equal(host.getAttribute("aria-labelledby"), "external");
  snapshot(0, { attributes: {} });
  assert.equal(host.getAttribute("aria-labelledby"), label.id);
});

test("disconnect revokes readiness, releases listeners and makes an attached host visibly inert", async t => {
  const { window, module, host, shell, calls } = await connected(t);
  assert.match(shell.getAttribute("data-awc-ready"), /\bcapture-ready\b/);
  module.disconnect(id, channel);
  assert.equal(host.inert, true);
  assert.doesNotMatch(shell.getAttribute("data-awc-ready"), /\bcapture-ready\b/);
  assert.ok(shell.querySelector("[data-awc-startup-failure]"));
  host.dispatchEvent(new window.CustomEvent("mdChange", { detail: { checked: true, indeterminate: false } }));
  await settle();
  assert.deepEqual(calls, []);
});

test("a same-revision checkbox repair cannot replace a later user toggle", async t => {
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  const { window, host, calls } = await connected(t, message => message.type === "nonEdit" ? pending : null);
  host.indeterminate = false;
  host.dispatchEvent(new window.CustomEvent("awc-form-lifecycle", {
    detail: { source: "formReset", value: false },
  }));
  assert.deepEqual(calls[0], { type: "nonEdit", source: "formReset", value: false });
  host.checked = true;
  host.dispatchEvent(new window.CustomEvent("mdChange", { detail: { checked: true, indeterminate: false } }));
  finish(JSON.stringify({ type: "snapshot", stateVersion: 8, generation: 0, revision: 0,
    presentation: { checkboxRepair: { checked: false, indeterminate: true } } }));
  await settle();
  assert.equal(host.checked, true);
  assert.equal(host.indeterminate, false);
  assert.deepEqual(calls.map(call => call.type), ["nonEdit", "edit"]);
});


test("each Checkbox event queues one ordered checked/mixed Edit while the first response is held", async t => {
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  const { window, host, calls } = await connected(t, () => calls.length === 1 ? pending : null);
  for (const [checked, indeterminate] of [[true, false], [false, false], [true, true]]) {
    host.dispatchEvent(new window.CustomEvent("mdChange", { detail: { checked, indeterminate } }));
  }
  assert.deepEqual(calls.map(call => call.value), [1]);
  finish(null);
  await settle();
  assert.deepEqual(calls.map(({ type, sequence, value }) => [type, sequence, value]), [
    ["edit", 1, 1], ["edit", 2, 0], ["edit", 3, 3],
  ]);
});

test("a replacement Checkbox waits for its own keyboard semantics without restoring the readout", async t => {
  const fixture = await connected(t, undefined, true);
  const { window, module, host, shell, connect, calls } = fixture;
  assert.equal(host.hasAttribute("data-awc-browser-pending"), false);
  assert.equal(fixture.attachments, 0);
  const replacement = "cccccccccccccccccccccccccccccccc";
  host.removeAttribute("data-awc-motion-ready");
  connect(replacement);
  assert.equal(host.inert, true);
  assert.doesNotMatch(shell.getAttribute("data-awc-ready"), /\bcapture-ready\b/);
  assert.match(shell.getAttribute("data-awc-ready"), /\bpresentation-ready\b/);

  function send(stateVersion, message) {
    module.receive(id, replacement, JSON.stringify({ ...message, stateVersion }));
  }
  send(2, { type: "snapshot", generation: 0, revision: 0, presentation: {
    checkboxLabel: "Accept terms", checkboxIndeterminateRevision: 0,
    properties: { disabled: true, indeterminate: false },
  } });
  send(3, { type: "value", generation: 0, revision: 0, value: false, directive: "apply" });
  await settle();
  assert.equal(host.hasAttribute("data-awc-browser-pending"), false);
  host.setAttribute("role", "checkbox");
  host.setAttribute("aria-checked", "false");
  host.setAttribute("tabindex", "0");
  await settle();
  assert.equal(fixture.attachments, 0);
  assert.equal(host.inert, true);
  host.setAttribute("aria-disabled", "true");
  host.setAttribute("tabindex", "-1");
  await settle();
  assert.equal(fixture.attachments, 1);
  assert.equal(host.inert, false);
  host.dispatchEvent(new window.CustomEvent("mdChange", { detail: { checked: true, indeterminate: false } }));
  assert.deepEqual(calls.filter(call => call.type === "edit").map(call => call.value), [1]);
  module.disconnect(id, replacement);
});
