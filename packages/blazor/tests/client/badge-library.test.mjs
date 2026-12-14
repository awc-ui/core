import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createBadgeLibrary, metadata } = await loadModules([
  "./client/src/action-library.ts", "./client/src/generated/metadata.ts",
]);
const tag = "awc-badge";
const control = "a".repeat(32);
const connection = "b".repeat(32);

test("Badge applies versioned property snapshots and protects Core semantics without forwarding events", async t => {
  const { window } = new JSDOM('<awc-shell><awc-badge role="status" aria-label="7"></awc-badge></awc-shell>');
  t.after(() => window.close());
  window.customElements.define(tag, class extends window.HTMLElement {});
  const host = window.document.querySelector(tag);
  const messages = [];
  let attached = false;
  const adapter = createBadgeLibrary({
    scope: window,
    ownership: {
      claim() { return { host, markAttached() { attached = true; }, release() {} }; },
    },
    core: {
      async applyFirstSnapshot(_host, _signal, apply) {
        apply();
        host.setAttribute("data-awc-motion-ready", "");
      },
    },
  }, { ...metadata[tag], tag });
  adapter.connect(control, connection, {
    async invokeMethodAsync(_method, json) { messages.push(JSON.parse(json)); },
  }, JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" }), "server");

  const send = (version, properties, attributes) => adapter.receive(control, connection, {
    type: "snapshot", stateVersion: version, generation: 1, revision: 0,
    presentation: { properties, attributes },
  });
  const first = { density: 0, icon: "", max: 999, shape: "rect", value: "7", variant: "large" };
  send(2, first, { role: "button", "aria-label": "override", "aria-labelledby": "badge-name" });
  await setImmediate();
  assert.equal(attached, true);
  assert.deepEqual(Object.fromEntries(Object.keys(first).map(key => [key, host[key]])), first);
  assert.equal(host.getAttribute("role"), "status");
  assert.equal(host.getAttribute("aria-label"), "7");
  assert.equal(host.getAttribute("aria-labelledby"), "badge-name");

  const update = { density: -4, icon: "error", max: 9, shape: "circle", value: "27", variant: "small" };
  send(3, update, {});
  send(2, first, {});
  assert.deepEqual(Object.fromEntries(Object.keys(update).map(key => [key, host[key]])), update);
  assert.equal(host.hasAttribute("aria-labelledby"), false);
  for (const name of ["click", "mdClick", "mdChange"]) host.dispatchEvent(new window.Event(name));
  await setImmediate();
  assert.equal(messages.some(({ type }) => type === "command" || type === "event"), false);
  adapter.disconnect(control, connection);
});
