import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createLoadingIndicatorLibrary, metadata } = await loadModules([
  "./client/src/action-library.ts", "./client/src/generated/metadata.ts",
]);
const tag = "awc-loading-indicator";
const control = "a".repeat(32);
const connection = "b".repeat(32);

test("Loading indicator waits for Core semantics and applies updates to the same host", async t => {
  const { window } = new JSDOM(`<awc-shell><awc-loading-indicator class="hydrated md-loading-indicator"
    role="progressbar" aria-label="Loading" aria-live="polite"></awc-loading-indicator></awc-shell>`,
  { pretendToBeVisual: true });
  t.after(() => window.close());
  window.customElements.define(tag, class extends window.HTMLElement {});
  const host = window.document.querySelector(tag);
  let attached = false;
  const messages = [];
  const adapter = createLoadingIndicatorLibrary({
    scope: window,
    ownership: {
      claim() { return { host, markAttached() { attached = true; }, release() {} }; },
    },
    core: {
      async applyFirstSnapshot(_host, _signal, apply) { apply(); },
    },
  }, { ...metadata[tag], tag });
  adapter.connect(control, connection, {
    async invokeMethodAsync(_method, json) { messages.push(JSON.parse(json)); },
  }, JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" }), "server");
  t.after(() => adapter.disconnect(control, connection));

  const send = (version, presentation) => adapter.receive(control, connection, {
    type: "snapshot", stateVersion: version, generation: 1, revision: 0, presentation,
  });
  const first = { density: -4, label: "Loading invoices", variant: "contained" };
  const readProperties = () => Object.fromEntries(Object.keys(first).map(key => [key, host[key]]));
  send(2, {
    properties: first, class: "first md-loading-indicator--spoof",
    style: "--md-loading-indicator-size: 32px",
    attributes: {
      role: "button", "aria-label": "Spoofed", "aria-labelledby": "other", "aria-live": "off",
      "aria-valuenow": "10", label: "Spoofed", title: "Invoices",
    },
  });
  host.setAttribute("data-awc-motion-ready", "");
  await setImmediate();
  assert.deepEqual(readProperties(), first);
  assert.equal(host.getAttribute("role"), "progressbar");
  assert.equal(host.getAttribute("aria-label"), "Loading");
  assert.equal(host.getAttribute("aria-live"), "polite");
  for (const reserved of ["aria-labelledby", "aria-valuenow", "label"]) {
    assert.equal(host.hasAttribute(reserved), false);
  }
  assert.equal(host.classList.contains("md-loading-indicator--spoof"), false);
  assert.equal(host.style.getPropertyValue("--md-loading-indicator-size"), "32px");
  assert.equal(host.title, "Invoices");
  assert.equal(attached, false);

  host.setAttribute("aria-label", first.label);
  await setImmediate();
  assert.equal(attached, true);

  const update = { density: 0, label: "Refreshing invoices", variant: "uncontained" };
  host.classList.add("md-loading-indicator--contained");
  send(3, { properties: update, class: "second" });
  send(2, { properties: first, class: "stale" });
  assert.equal(window.document.querySelector(tag), host);
  assert.deepEqual(readProperties(), update);
  assert.equal(host.getAttribute("aria-label"), first.label);
  assert.deepEqual([...host.classList].sort(),
    ["hydrated", "md-loading-indicator", "md-loading-indicator--contained", "second"]);
  assert.equal(host.style.getPropertyValue("--md-loading-indicator-size"), "");
  assert.equal(host.hasAttribute("title"), false);

  host.dispatchEvent(new window.Event("click"));
  host.dispatchEvent(new window.Event("mdChange"));
  await setImmediate();
  assert.equal(messages.some(({ type }) => ["command", "event", "notification"].includes(type)), false);
});
