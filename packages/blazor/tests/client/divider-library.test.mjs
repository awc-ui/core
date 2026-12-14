import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createDividerLibrary, metadata } = await loadModules([
  "./client/src/action-library.ts", "./client/src/generated/metadata.ts",
]);
const tag = "awc-divider";
const control = "a".repeat(32);
const connection = "b".repeat(32);

test("Divider waits for Core handoff and reconciles each snapshot without claiming Core metadata", async t => {
  const { window } = new JSDOM('<awc-shell><awc-divider class="hydrated md-divider" role="separator" aria-orientation="horizontal" data-external="keep"></awc-divider></awc-shell>', { pretendToBeVisual: true });
  t.after(() => window.close());
  window.customElements.define(tag, class extends window.HTMLElement {});
  const host = window.document.querySelector(tag);
  let attached = false;
  const messages = [];
  const adapter = createDividerLibrary({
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
  const first = { inset: true, insetStart: false, insetEnd: true, vertical: true };
  const readProperties = () => Object.fromEntries(Object.keys(first).map(key => [key, host[key]]));
  send(2, {
    properties: first, class: "first md-divider--spoof",
    attributes: { role: "button", "aria-orientation": "bogus", vertical: "false", dir: "rtl", title: "First" },
  });
  await setImmediate();
  assert.deepEqual(readProperties(), first);
  assert.equal(host.getAttribute("role"), "separator");
  assert.equal(host.getAttribute("aria-orientation"), "horizontal");
  assert.equal(host.hasAttribute("vertical"), false);
  assert.equal(host.classList.contains("md-divider--spoof"), false);
  assert.equal(attached, false);

  host.setAttribute("aria-orientation", "vertical");
  await setImmediate();
  assert.equal(attached, false);
  host.setAttribute("data-awc-motion-ready", "");
  await setImmediate();
  assert.equal(attached, true);

  const update = { inset: false, insetStart: true, insetEnd: false, vertical: false };
  host.classList.add("external", "md-divider--inset-start");
  send(3, { properties: update, class: "second", attributes: { dir: "ltr" } });
  send(2, { properties: first, class: "stale" });
  assert.deepEqual(readProperties(), update);
  assert.deepEqual([...host.classList].sort(), ["external", "hydrated", "md-divider", "md-divider--inset-start", "second"]);
  assert.equal(host.getAttribute("dir"), "ltr");
  assert.equal(host.getAttribute("data-external"), "keep");
  assert.equal(host.hasAttribute("title"), false);

  host.dispatchEvent(new window.Event("click"));
  host.dispatchEvent(new window.Event("mdChange"));
  await setImmediate();
  assert.equal(messages.some(({ type }) => type === "command" || type === "event" || type === "notification"), false);
});
