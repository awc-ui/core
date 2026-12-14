import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createProgressIndicatorLibrary, metadata } = await loadModules([
  "./client/src/action-library.ts", "./client/src/generated/metadata.ts",
]);
const tag = "awc-progress-indicator";
const control = "a".repeat(32);
const connection = "b".repeat(32);

test("Progress completion uses the whole snapshot and forwards Core events during handoff", async t => {
  const { window } = new JSDOM(`<awc-shell><awc-progress-indicator role="progressbar"
    aria-label="Progress"></awc-progress-indicator></awc-shell>`, { pretendToBeVisual: true });
  t.after(() => window.close());
  const completionInputs = [];
  window.customElements.define(tag, class extends window.HTMLElement {
    #complete = false;

    get complete() { return this.#complete; }

    set complete(next) {
      this.#complete = next;
      if (!next || this.indeterminate) return;
      completionInputs.push([this.variant, this.wave, this.value, this.max]);
      this.dispatchEvent(new window.CustomEvent("mdComplete", { bubbles: true, composed: true }));
    }
  });

  const host = window.document.querySelector(tag);
  const messages = [];
  let attached = false;
  const adapter = createProgressIndicatorLibrary({
    scope: window,
    ownership: {
      claim() { return { host, markAttached() { attached = true; }, release() {} }; },
    },
    core: { async applyFirstSnapshot(_host, _signal, apply) { apply(); } },
  }, { ...metadata[tag], tag });
  adapter.connect(control, connection, {
    async invokeMethodAsync(_method, json) { messages.push(JSON.parse(json)); },
  }, JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" }), "server");
  t.after(() => adapter.disconnect(control, connection));

  const send = (stateVersion, properties, attributes, className) => adapter.receive(control, connection, {
    type: "snapshot", stateVersion, generation: 1, revision: 0,
    presentation: { properties, attributes, class: className },
  });
  const commands = () => messages.filter(message => message.type === "command");
  const initial = { complete: false, variant: "linear", wave: false, indeterminate: true, value: 10, max: 100, label: "Progress" };
  send(2, initial);
  await setImmediate();
  assert.equal(attached, false);
  assert.deepEqual(commands(), []);

  const complete = { ...initial, complete: true, variant: "circular", wave: true, indeterminate: false, value: 180, max: 120 };
  send(3, complete, { role: "button", "aria-label": "Spoofed", "aria-valuemin": "1", "aria-valuemax": "1", "aria-valuenow": "1" });
  host.setAttribute("data-awc-motion-ready", "");
  await setImmediate();
  assert.equal(attached, true);
  assert.deepEqual(completionInputs, [["circular", true, 180, 120]]);
  assert.equal(commands().length, 1);
  assert.equal(commands()[0].name, "mdComplete");
  assert.deepEqual(commands()[0].payload, { detail: {} });
  assert.equal(host.getAttribute("role"), "progressbar");
  assert.equal(host.getAttribute("aria-label"), "Progress");
  for (const attr of ["aria-valuemin", "aria-valuemax", "aria-valuenow"]) {
    assert.equal(host.hasAttribute(attr), false);
  }

  send(4, complete, undefined, "parent-refreshed");
  const nested = host.attachShadow({ mode: "open" }).appendChild(window.document.createElement("div"));
  nested.dispatchEvent(new window.CustomEvent("mdComplete", { bubbles: true, composed: true }));
  host.dispatchEvent(new window.Event("mdComplete"));
  host.dispatchEvent(new window.CustomEvent("mdComplete", { detail: { invalid: true } }));
  await setImmediate();
  assert.equal(host.classList.contains("parent-refreshed"), true);
  assert.equal(completionInputs.length, 1);
  assert.equal(commands().length, 1);

  // The adapter routes every real host event, while Core owns the terminal state.
  host.dispatchEvent(new window.CustomEvent("mdComplete"));
  host.dispatchEvent(new window.CustomEvent("mdComplete"));
  await setImmediate();
  assert.equal(commands().length, 3);

  adapter.disconnect(control, connection);
  host.dispatchEvent(new window.CustomEvent("mdComplete"));
  await setImmediate();
  assert.equal(commands().length, 3);
});
