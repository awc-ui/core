import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createFabLibrary, metadata } = await loadModules([
  "./client/src/action-library.ts", "./client/src/generated/metadata.ts",
]);
const tag = "awc-fab";
const control = "a".repeat(32);
const first = "b".repeat(32);
const second = "c".repeat(32);
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" });

test("FAB admits every command after attachment and resets null extended to Core's default", async t => {
  const { window } = new JSDOM('<awc-shell data-awc-kind="awc-fab" data-awc-id="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"><awc-fab></awc-fab></awc-shell>', {
    url: "https://example.test/",
  });
  t.after(() => window.close());
  window.requestAnimationFrame = () => 1;
  window.cancelAnimationFrame = () => {};
  class Fab extends window.HTMLElement {
    disabled = false;
    softDisabled = false;
    extended;
  }
  window.customElements.define(tag, Fab);
  const host = window.document.querySelector(tag);
  const waiting = [];
  const commands = [];
  let attachments = 0;
  let released = 0;
  const module = createFabLibrary({
    scope: window,
    ownership: {
      claim() { return { host, markAttached() { attachments++; }, release() { released++; } }; },
    },
    core: {
      async applyFirstSnapshot(_host, signal, apply) {
        await new Promise(resolve => waiting.push(resolve));
        if (signal.aborted) return;
        apply();
        host.setAttribute("data-awc-motion-ready", "");
        host.setAttribute("role", "button");
        host.setAttribute("aria-disabled", String(host.disabled || host.softDisabled));
      },
    },
  }, { ...metadata[tag], tag });
  const endpoint = {
    async invokeMethodAsync(_method, json) {
      const message = JSON.parse(json);
      if (message.type === "command") commands.push(message);
      return null;
    },
  };
  const connect = id => module.connect(control, id, endpoint, connected, "server");
  const send = (id, version, extended, cancelClick = false) => module.receive(control, id, {
    type: "snapshot", stateVersion: version, generation: 1, revision: 0,
    presentation: { properties: { extended }, button: { cancelClick } },
  });
  const click = () => host.dispatchEvent(new window.CustomEvent("mdClick", {
    detail: new window.MouseEvent("click"), cancelable: true,
  }));

  connect(first);
  send(first, 2, false);
  assert.equal(host.hasAttribute("inert"), true);
  click();
  connect(second);
  send(second, 2, true);
  waiting[0]();
  waiting[1]();
  await setImmediate();
  assert.equal(attachments, 1);
  assert.equal(host.hasAttribute("inert"), false);
  assert.equal(host.extended, true);
  send(second, 3, null, true);
  assert.equal(host.extended, undefined);
  assert.equal(click(), false);

  send(second, 4, false);
  assert.equal(host.extended, false);
  for (let index = 0; index < 3; index++) assert.equal(click(), true);
  await setImmediate();
  assert.deepEqual(commands.map(({ name, payload }) => [name, payload]), Array(3).fill(["mdClick", { detail: {} }]));
  host.dispatchEvent(new window.Event("mdClick"));
  await setImmediate();
  assert.equal(commands.length, 3);

  connect(first);
  module.disconnect(control, first);
  assert.equal(host.hasAttribute("inert"), true);
  assert.ok(host.parentElement.querySelector("[data-awc-startup-failure]"));
  click();
  await setImmediate();
  assert.equal(commands.length, 3);
  assert.equal(released, 1);
});
