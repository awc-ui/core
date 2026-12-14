import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM, VirtualConsole } from "jsdom";
import { readFixture } from "./support/bundle.mjs";

const fixture = readFixture("interop.json").productModule;
const { protocol } = readFixture("catalog.json");
const productUrl = new URL("../../src/Awc.Blazor/wwwroot/dist/awc-bridge.js", import.meta.url);
const controlId = "a".repeat(32);
const connectionId = "b".repeat(32);
const nextConnection = "c".repeat(32);
const attachId = "d".repeat(32);
const otherAttachId = "e".repeat(32);
const otherControl = "f".repeat(32);
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Development", verbosity: "none" });

function setup(t) {
  const errors = [];
  const virtualConsole = new VirtualConsole().on("jsdomError", error => errors.push(error));
  const { window } = new JSDOM(`<!doctype html>
    <meta name="awc-compat" content='{"library":"1.2.0","core":"1.2.0","protocol":${protocol}}'>
    <meta name="awc-config" content='{"assetFailureMs":5000}'>`, {
    url: "https://example.test/app/", pretendToBeVisual: true, virtualConsole,
  });
  const names = [
    "document", "customElements", "Element", "HTMLElement", "HTMLInputElement", "HTMLTextAreaElement",
    "HTMLTemplateElement", "DOMException", "ShadowRoot", "MutationObserver", "requestAnimationFrame", "cancelAnimationFrame",
    "addEventListener", "removeEventListener",
  ];
  const before = names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  for (const name of names) {
    const value = name.endsWith("EventListener") ? window[name].bind(window) : window[name];
    Object.defineProperty(globalThis, name, { value, configurable: true });
  }
  t.after(() => {
    for (const [name, descriptor] of before) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
    window.close();
    assert.deepEqual(errors, [], "uncaught jsdom errors during product DOM updates");
  });

  const ready = new WeakSet();
  const writes = [];
  class TextField extends window.HTMLElement {
    constructor() {
      super();
      this.editor = window.document.createElement("input");
      this.renderedLabel = window.document.createElement("span");
      this.renderedLabel.setAttribute("part", "label");
      this.attachShadow({ mode: "open" }).append(this.renderedLabel, this.editor);
      // Stand in for the direct Stencil build's live capability. The built RCL
      // calls the real public dispatcher against this exact element.
      Object.defineProperty(this, Symbol.for("@awc-ui/core/interaction-motion/v1"), {
        value: {
          run: (host, apply) => {
            assert.equal(host, this);
            if (!ready.has(host) || !host.isConnected) return false;
            if (apply) {
              apply();
              this.setAttribute("data-awc-motion-ready", "");
            }
            return true;
          },
        },
      });
    }
    set value(text) {
      this.editor.value = text ?? "";
      writes.push(text);
    }
    get value() { return this.editor.value; }
    set label(text) { this.renderedLabel.textContent = text; }
    get label() { return this.renderedLabel.textContent; }
  }
  window.customElements.define("awc-text-field", TextField);

  function shell(id, locator, child) {
    const shell = window.document.createElement("awc-shell");
    shell.setAttribute("data-awc-id", id);
    shell.setAttribute("data-awc-attach", locator);
    shell.setAttribute("data-awc-kind", "awc-text-field");
    shell.setAttribute("data-awc-mode", "shell");
    if (child) shell.append(child);
    window.document.body.append(shell);
    return shell;
  }
  return { window, ready, writes, shell };
}

function packets(product, id, connection, text) {
  assert.equal(fixture.receive[2], "object");
  assert.throws(() => product.receive(id, connection, {
    type: "snapshot", stateVersion: 4, generation: 1, revision: 0,
    presentation: {}, unexpected: true,
  }), TypeError);
  product.receive(id, connection, {
    type: "snapshot", stateVersion: 2, generation: 1, revision: 0,
    presentation: { properties: { label: "Presentation" } },
  });
  return product.receive(id, connection, {
    type: "value", stateVersion: 3, generation: 1, revision: 0, directive: "apply", value: text,
  });
}

test("the built product honors the scalar fixture and duplicate isolation before delivery", async (t) => {
  const p = setup(t);
  const product = await import(productUrl.href);
  const { connectResult, ...members } = fixture;
  assert.deepEqual(Object.keys(product).sort(), Object.keys(members).sort());
  for (const [name, params] of Object.entries(members)) assert.equal(product[name].length, params.length, name);

  // .NET may close before the first interactive Shell connects.
  for (const malformed of [
    "{}",
    JSON.stringify({ protocol: protocol - 1, runtime: "server", controlIds: [controlId] }),
    JSON.stringify({ protocol, runtime: "auto", controlIds: [controlId] }),
    JSON.stringify({ protocol, runtime: "server", controlIds: [controlId, "bad"] }),
  ]) assert.throws(() => product.releaseRestoreWindow(malformed), TypeError);
  assert.equal(product.releaseRestoreWindow(JSON.stringify({
    protocol, runtime: "server", controlIds: [otherControl],
  })), undefined);

  const controlIds = Array.from({ length: 512 }, (_, index) => index.toString(16).padStart(32, "0"));
  const json = JSON.stringify({ protocol, runtime: "webAssembly", controlIds });
  assert.equal(product.releaseRestoreWindow(json), undefined);
  const tooMany = JSON.stringify({ protocol, runtime: "server", controlIds: [...controlIds, "a".repeat(32)] });
  assert.throws(() => product.releaseRestoreWindow(tooMany), TypeError);
  assert.throws(() => product.releaseRestoreWindow(json + " "), TypeError);
  assert.throws(() => product.releaseRestoreWindow(JSON.stringify({
    protocol, runtime: "webAssembly", controlIds: [controlIds[0], controlIds[0]],
  })), TypeError);

  const host = p.window.document.createElement("awc-text-field");
  const owner = p.shell(controlId, attachId, host);
  const other = p.shell(controlId, otherAttachId);
  const messages = [];
  const endpoint = {
    invokeMethodAsync: async (method, json) => {
      assert.equal(method, "Receive");
      messages.push(JSON.parse(json));
      return null;
    },
  };
  const original = product.connect(controlId, connectionId, endpoint, connected, "server", attachId);
  assert.equal(original, "connected");
  assert.throws(() => product.connect(controlId, nextConnection, endpoint, connected, "server", "0".repeat(32)), /unavailable/);
  const duplicate = product.connect(controlId, nextConnection, endpoint, connected, "server", otherAttachId);
  assert.equal(duplicate, "duplicate");
  assert.deepEqual([original, duplicate], connectResult);
  assert.equal(other.children.length, 0);
  assert.equal(product.receive(controlId, nextConnection, "{}"), "ignored");
  product.disconnect(controlId, nextConnection);
  assert.equal(packets(product, controlId, connectionId, "baseline"), "applied");
  assert.equal(owner.firstElementChild, host);
  await setImmediate();
  assert.deepEqual(p.writes, []);
  assert.ok(owner.getAttribute("data-awc-ready").split(/\s+/).includes("blazor-connected"));
  assert.ok(!owner.getAttribute("data-awc-ready").split(/\s+/).includes("attached"));

  p.ready.add(host);
  await tickUntil(() => owner.getAttribute("data-awc-ready")?.split(/\s+/).includes("attached"));
  assert.deepEqual(p.writes, ["baseline"]);
  host.dispatchEvent(new p.window.Event("mdInput"));
  assert.deepEqual(messages, [
    { type: "edit", controlId, bindingGeneration: 1, baseRevision: 0, sequence: 1, value: "baseline" },
  ]);

  // Simulate .NET's retry with a fresh control identity and the same Shell locator.
  other.setAttribute("data-awc-id", otherControl);
  assert.equal(product.connect(otherControl, nextConnection, endpoint, connected, "server", otherAttachId), "connected");
  assert.equal(other.children.length, 1);
  const mounted = other.firstElementChild;
  p.ready.add(mounted);
  assert.equal(packets(product, otherControl, nextConnection, "mounted"), "applied");
  await tickUntil(() => other.getAttribute("data-awc-ready")?.split(/\s+/).includes("attached"));
  assert.equal(mounted.value, "mounted");
  assert.equal(host.value, "baseline");
  product.disconnect(otherControl, nextConnection);
  product.disconnect(controlId, connectionId);
});

async function tickUntil(predicate) {
  for (let attempt = 0; attempt < 25; attempt++) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail("the host did not finish its first snapshot");
}
