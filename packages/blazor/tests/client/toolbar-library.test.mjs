import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createToolbarLibrary, metadata } = await loadModules([
  "./client/src/toolbar-library.ts", "./client/src/generated/metadata.ts",
]);
const tag = "awc-toolbar";
const control = "a".repeat(32);
const connection = "b".repeat(32);
const connected = JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" });
const item = (key, iconOnly = false) => ({ key, data: {
  label: key, icon: iconOnly ? "star" : null, iconOnly, disabled: false, initiallySelected: false, slot: "",
} });

for (const moveFocus of [false, true]) {
  test(moveFocus
    ? "Toolbar cancels pending recovery after the user focuses another control"
    : "Toolbar awaits the latest keyed replacement's Core readout before focusing",
  async t => {
    const { window } = new JSDOM('<awc-shell><awc-toolbar></awc-toolbar></awc-shell><input>', {
      url: "https://example.test/",
      pretendToBeVisual: true,
    });
    t.after(() => window.close());
    for (const name of ["awc-button", "awc-icon-button", tag]) {
      window.customElements.define(name, class extends window.HTMLElement {});
    }
    const document = window.document;
    const host = document.querySelector(tag);
    const outside = document.querySelector("input");
    host.containerSemantics = "toolbar";
    host.attachShadow({ mode: "open" }).append(document.createElement("slot"));
    let attachments = 0;
    const adapter = createToolbarLibrary({
      scope: window,
      ownership: { claim() { return { host, markAttached() { attachments++; }, release() {} }; } },
      core: {
        async applyFirstSnapshot(_host, _signal, apply) {
          apply();
          host.setAttribute("data-awc-motion-ready", "");
        },
      },
    }, { ...metadata[tag], tag });
    adapter.connect(control, connection, { async invokeMethodAsync() { return null; } }, connected, "server");
    t.after(() => adapter.disconnect(control, connection));

    const send = (stateVersion, iconOnly) => adapter.receive(control, connection, {
      type: "snapshot", stateVersion, generation: 1, revision: 0, presentation: {},
      children: [item("first"), item("middle", iconOnly)],
    });
    const render = (member, tabIndex) => {
      member.setAttribute("role", "button");
      member.tabIndex = tabIndex;
      member.setAttribute("data-awc-motion-ready", "");
    };

    send(2, false);
    await setImmediate();
    const [first, original] = host.children;
    first.groupTabindex = 0;
    render(first, 0);
    render(original, -1);
    await setImmediate();
    assert.equal(attachments, 1);
    original.focus();
    assert.equal(document.activeElement, original);

    send(3, true);
    await setImmediate();
    const icon = host.lastElementChild;
    assert.equal(icon.localName, "awc-icon-button");
    assert.equal(document.activeElement, document.body);

    if (moveFocus) {
      outside.focus();
      assert.equal(document.activeElement, outside);
      outside.blur();
      assert.equal(document.activeElement, document.body);
      render(icon, -1);
      await setImmediate();
      assert.equal(document.activeElement, document.body);
    } else {
      send(4, false);
      const replacement = host.lastElementChild;
      assert.notEqual(replacement, original);
      assert.equal(replacement.localName, "awc-button");
      render(icon, -1);
      replacement.setAttribute("role", "button");
      replacement.tabIndex = -1;
      await setImmediate();
      assert.equal(document.activeElement, document.body);

      render(replacement, -1);
      await setImmediate();
      assert.equal(document.activeElement, replacement);
    }
  });
}
