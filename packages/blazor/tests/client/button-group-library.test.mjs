import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createButtonGroupLibrary, metadata } = await loadModules([
  "./client/src/button-group-library.ts", "./client/src/generated/metadata.ts",
]);
const tag = "awc-button-group";
const control = "a".repeat(32);
const connection = "b".repeat(32);
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" });
const keyOf = member => member.getAttribute("data-awc-child-key");

test("ButtonGroup keeps direct keyed members and forwards each committed selection once", async t => {
  const { window } = new JSDOM('<awc-shell><awc-button-group></awc-button-group></awc-shell>', {
    url: "https://example.test/",
    pretendToBeVisual: true,
  });
  t.after(() => window.close());
  for (const name of ["awc-button", "awc-icon-button"]) {
    window.customElements.define(name, class extends window.HTMLElement {
      get selected() { return this.hasAttribute("selected"); }
      set selected(value) { this.toggleAttribute("selected", value); }
      connectedCallback() {
        this.setAttribute("data-awc-motion-ready", "");
        this.setAttribute("tabindex", "0");
      }
    });
  }
  window.customElements.define(tag, class extends window.HTMLElement {});
  const host = window.document.querySelector(tag);
  host.attachShadow({ mode: "open" }).append(window.document.createElement("slot"));
  const commands = [];
  let attachments = 0;
  const adapter = createButtonGroupLibrary({
    scope: window,
    ownership: { claim() { return { host, markAttached() { attachments++; }, release() {} }; } },
    core: {
      async applyFirstSnapshot(_host, _signal, apply) {
        apply();
        host.setAttribute("data-awc-motion-ready", "");
      },
    },
  }, { ...metadata[tag], tag });
  adapter.connect(control, connection, {
    async invokeMethodAsync(_method, json) {
      const message = JSON.parse(json);
      if (message.type === "command") commands.push(message.payload.detail);
      return null;
    },
  }, connected, "server");

  const item = (key, changed = {}) => ({ key, data: {
    label: key, icon: null, iconOnly: false, disabled: false, initiallySelected: false, ...changed,
  } });
  const send = (stateVersion, children) => adapter.receive(control, connection, {
    type: "snapshot", stateVersion, generation: 1, revision: 0, presentation: {}, children,
  });

  send(2, [item("one", { initiallySelected: true }), item("two", { icon: "star", iconOnly: true })]);
  await setImmediate();
  assert.equal(attachments, 1);
  const [one, two] = host.children;
  assert.equal(two.getAttribute("aria-label"), "two");
  assert.equal(one.selected, true);
  one.selected = false;
  two.selected = true;
  two.focus();

  assert.throws(() => send(3, [item("invalid", { iconOnly: true })]), TypeError);
  assert.throws(() => send(3, [item("invalid", { label: "\u0085" })]), TypeError);
  assert.deepEqual([...host.children], [one, two]);
  send(3, [item("two", { icon: "star", iconOnly: true }), item("one", { initiallySelected: true, label: "Renamed\uFEFF" })]);
  assert.deepEqual([...host.children], [two, one]);
  assert.deepEqual([...host.shadowRoot.querySelector("slot").assignedElements()].map(keyOf), ["two", "one"]);
  await new Promise(resolve => window.requestAnimationFrame(resolve));
  assert.equal(window.document.activeElement, two);
  assert.equal(two.selected, true);
  assert.equal(one.selected, false);
  assert.equal(one.textContent, "Renamed\uFEFF");

  // The disabled property's DOM reflection and Core's roving update can lag
  // both snapshots. The focus request must follow the eventual active member.
  send(4, [item("one"), item("three")]);
  const three = host.lastElementChild;
  send(5, [item("one", { disabled: true }), item("three")]);
  assert.equal(window.document.activeElement, window.document.body);
  one.setAttribute("tabindex", "-1");
  three.groupTabindex = 0;
  three.setAttribute("tabindex", "0");
  await setImmediate();
  assert.equal(window.document.activeElement, three);

  const detail = { values: ["two"], added: ["two"], removed: ["one"] };
  host.dispatchEvent(new window.CustomEvent("mdSelectionChange", { detail }));
  const committed = new window.CustomEvent("awc-button-group-selection", { detail });
  host.dispatchEvent(committed);
  host.dispatchEvent(committed);
  await setImmediate();
  assert.deepEqual(commands, [detail]);

  host.parentElement.remove();
  host.dispatchEvent(new window.CustomEvent("awc-button-group-selection", { detail }));
  await setImmediate();
  assert.deepEqual(commands, [detail]);
  adapter.disconnect(control, connection);
});
