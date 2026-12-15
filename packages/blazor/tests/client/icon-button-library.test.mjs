import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createIconButtonLibrary, metadata } = await loadModules([
  "./client/src/action-library.ts", "./client/src/generated/metadata.ts",
]);
const tag = "awc-icon-button";
const control = "a".repeat(32);
const first = "b".repeat(32);
const second = "c".repeat(32);
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" });

test("Icon Button waits for its own command before routing and abandons navigation on replacement", async t => {
  const { window } = new JSDOM(
    `<awc-shell data-awc-kind="${tag}" data-awc-id="${control}"><${tag}></${tag}></awc-shell>`,
    { url: "https://example.test/portal/" },
  );
  t.after(() => window.close());
  const host = window.document.querySelector(tag);
  const routes = [];
  const commands = [];
  const releases = [];
  const module = createIconButtonLibrary({
    scope: window,
    ownership: {
      claim() { return { host, markAttached() {}, release() {} }; },
    },
    core: {
      async applyFirstSnapshot(_host, _signal, apply) {
        apply();
        host.setAttribute("data-awc-motion-ready", "");
        host.setAttribute("role", "button");
        host.setAttribute("aria-disabled", "false");
      },
    },
  }, { ...metadata[tag], tag }, { URL: window.URL, getNavigate: () => route => routes.push(route) });
  const endpoint = {
    async invokeMethodAsync(_method, json) {
      const message = JSON.parse(json);
      if (message.type !== "command") return null;
      commands.push(message.payload.detail.selected);
      return new Promise(resolve => releases.push(resolve));
    },
  };
  window.customElements.define(tag, class extends window.HTMLElement {
    disabled = false;
    softDisabled = false;
  });
  const connect = id => module.connect(control, id, endpoint, connected, "server");
  const send = (id, version, button) => module.receive(control, id, {
    type: "snapshot", stateVersion: version, generation: 1, revision: 0, presentation: { button },
  });

  function activate(selected) {
    let notify;
    let overridden;
    const before = new window.CustomEvent("awc-icon-button-activate", {
      cancelable: true,
      detail: {
        originalEvent: new window.MouseEvent("click"),
        href: "/portal/destination",
        target: "_self",
        onActivated(callback, handlesNavigation) { notify = callback; overridden = handlesNavigation; },
      },
    });
    if (!host.dispatchEvent(before)) return "cancelled";
    const command = new window.CustomEvent("mdClick", { detail: { selected }, cancelable: true });
    notify?.(selected);
    host.dispatchEvent(command);
    host.dispatchEvent(command);
    return overridden ? "routed" : "native";
  }

  connect(first);
  send(first, 2, {});
  await setImmediate();
  assert.equal(activate(true), "routed");
  assert.deepEqual(routes, []);
  assert.deepEqual(commands, [true]);

  connect(second);
  send(second, 2, { cancelClick: true });
  await setImmediate();
  releases[0](null);
  await setImmediate();
  assert.deepEqual(routes, []);
  assert.equal(activate(false), "cancelled");
  assert.deepEqual(commands, [true]);

  send(second, 3, { disableEnhancedNavigation: true });
  assert.equal(activate(false), "native");
  releases[1](null);
  await setImmediate();
  assert.deepEqual(routes, []);

  send(second, 4, {});
  assert.equal(activate(true), "routed");
  assert.deepEqual(routes, []);
  releases[2](null);
  await setImmediate();
  assert.deepEqual(commands, [true, false, true]);
  assert.deepEqual(routes, ["https://example.test/portal/destination"]);
  assert.equal(activate(false), "routed");
  host.parentElement.remove();
  releases[3](null);
  await setImmediate();
  assert.deepEqual(routes, ["https://example.test/portal/destination"]);
  module.disconnect(control, second);
});
