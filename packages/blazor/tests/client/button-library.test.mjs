import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createButtonLibrary, metadata } = await loadModules([
  "./client/src/button-library.ts", "./client/src/generated/metadata.ts",
]);
const tag = "awc-button";
const control = "a".repeat(32);
const first = "b".repeat(32);
const second = "c".repeat(32);
const pending = "data-awc-browser-pending";
const prepared = "data-awc-button-prepared";
const readout = "[data-awc-browser-placeholder]";
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" });
const endpoint = { async invokeMethodAsync() { return null; } };

async function settle() {
  for (let index = 0; index < 20; index++) await null;
}

function fixture(t) {
  const { window } = new JSDOM('<awc-shell data-awc-kind="awc-button" data-awc-ready="mounting"><awc-button></awc-button></awc-shell>', {
    url: "https://example.test/",
  });
  t.after(() => window.close());
  window.requestAnimationFrame = () => 1;
  window.cancelAnimationFrame = () => {};
  class Button extends window.HTMLElement {
    href = "";
    target = "";
    disabled = false;
    softDisabled = false;
    loading = false;
    groupTabindex = null;
    get inert() { return this.hasAttribute("inert"); }
    set inert(value) { this.toggleAttribute("inert", value); }
  }
  window.customElements.define(tag, Button);
  const host = window.document.querySelector(tag);
  const shell = host.parentElement;
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = '<a part="anchor"><span part="label"></span></a>';
  const anchor = shadow.firstElementChild;
  const waits = [];
  let attachments = 0;
  const module = createButtonLibrary({
    scope: window,
    ownership: {
      claim() { return { host, markAttached() { attachments++; }, release() {} }; },
    },
    core: {
      async applyFirstSnapshot(_host, signal, apply) {
        await new Promise(resolve => waits.push(resolve));
        if (signal.aborted) return;
        apply();
        host.setAttribute("data-awc-motion-ready", "");
      },
    },
    console: { error() {}, warn() {}, info() {}, debug() {} },
  }, { ...metadata[tag], tag }, { URL: window.URL, getNavigate() {} });

  return {
    host, shell, anchor, module, waits,
    connect(connection) { module.connect(control, connection, endpoint, connected, "server"); },
    disconnect(connection) { module.disconnect(control, connection); },
    send(connection, text, href, stateVersion = 2) {
      return module.receive(control, connection, {
        type: "snapshot", stateVersion, generation: 1, revision: 0,
        presentation: { slots: { "": text }, properties: { href } },
      });
    },
    finishCore() {
      anchor.setAttribute("href", host.href);
      anchor.setAttribute("tabindex", "0");
      host.setAttribute("aria-disabled", "false");
    },
    get attachments() { return attachments; },
  };
}

test("a replacement connection updates the existing pending readout and rejects invalid href before accepting the same version", async t => {
  const page = fixture(t);
  page.connect(first);
  assert.throws(() => page.send(first, "Malformed", ["/invalid"]), TypeError);
  assert.equal(page.host.querySelector(readout), null);
  assert.equal(page.send(first, "First", "/old"), "applied");
  const originalReadout = page.host.querySelector(readout);
  assert.equal(originalReadout.textContent, "First");
  page.connect(second);
  assert.equal(page.send(second, "Second", "/next"), "applied");
  assert.deepEqual([...page.host.querySelectorAll(readout)], [originalReadout]);
  assert.equal(originalReadout.textContent, "Second");

  page.waits[0]();
  page.waits[1]();
  await settle();
  page.finishCore();
  await settle();
  assert.equal(page.attachments, 1);
  assert.equal(page.host.querySelector(readout), null);
  assert.equal(page.host.hasAttribute(prepared), false);
  assert.equal(page.anchor.getAttribute("href"), "/next");
  assert.throws(() => page.send(second, "Malformed", ["/invalid"], 3), TypeError);
  assert.equal(page.host.href, "/next");
  assert.equal(page.send(second, "Corrected", "/new", 3), "applied");
  assert.equal(page.host.href, "/new");
  page.disconnect(second);
});

test("reconnect holds an exposed old anchor inert until the replacement finishes rendering", async t => {
  const page = fixture(t);
  page.connect(first);
  page.send(first, "First", "/old");
  page.waits[0]();
  await settle();
  assert.equal(page.host.hasAttribute(pending), false);
  assert.equal(page.attachments, 0);
  page.host.removeAttribute("data-awc-motion-ready");
  page.disconnect(first);
  page.connect(second);

  assert.equal(page.host.inert, true);
  assert.equal(page.host.href, "/old");
  page.send(second, "Second", "/next");
  page.waits[1]();
  await settle();
  assert.equal(page.host.inert, true);
  page.finishCore();
  await settle();
  assert.equal(page.host.inert, false);
  assert.equal(page.attachments, 1);
  assert.equal(page.anchor.getAttribute("href"), "/next");
  page.disconnect(second);
});
