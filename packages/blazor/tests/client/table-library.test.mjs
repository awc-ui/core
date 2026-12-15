import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { createTableLibrary, metadata } = await loadModules([
  "./client/src/table-library.ts", "./client/src/generated/metadata.ts",
]);

test("Table creates ordered awc-table sections and updates their keyed rows in place", async t => {
  const { window } = new JSDOM("<awc-shell><awc-table></awc-table></awc-shell>", { pretendToBeVisual: true });
  t.after(() => window.close());
  const host = window.document.querySelector("awc-table");
  const surface = window.document.createElement("div");
  surface.setAttribute("role", "table");
  host.attachShadow({ mode: "open" }).append(surface);
  for (const [part, role] of [["head", "rowgroup"], ["body", "rowgroup"], ["foot", "rowgroup"], ["row", "row"], ["cell", "cell"]]) {
    window.customElements.define("awc-table-" + part, class extends window.HTMLElement {
      connectedCallback() { this.setAttribute("role", role); }
    });
  }
  let attached = false;
  const library = createTableLibrary({
    scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, _signal, apply) {
      host.setAttribute("data-awc-motion-ready", "");
      apply();
    } },
  }, { tag: "awc-table", ...metadata["awc-table"] });
  const control = "a".repeat(32);
  const channel = "b".repeat(32);
  library.connect(control, channel, { async invokeMethodAsync() { return null; } },
    JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" }), "server");
  t.after(() => library.disconnect(control, channel));
  const section = (key, text) => ({ key, data: { rows: [{
    key: "row", highlight: false,
    cells: [{ key: "cell", text, align: "start", rowHeader: false, numeric: false, ellipsis: false }],
  }] } });
  const snapshot = (stateVersion, children) => library.receive(control, channel, {
    type: "snapshot", stateVersion, generation: 1, revision: stateVersion - 1, children, presentation: {},
  });

  snapshot(2, [section("body", "Initial")]);
  await setImmediate();
  const body = host.firstElementChild;
  assert.equal(body.localName, "awc-table-body");
  assert.equal(attached, true);
  const row = body.firstElementChild;
  assert.equal(row.textContent, "Initial");

  snapshot(3, [section("foot", "Total"), section("body", "Updated"), section("head", "Name")]);
  await setImmediate();
  assert.deepEqual([...host.children].map(node => node.localName), ["awc-table-head", "awc-table-body", "awc-table-foot"]);
  assert.deepEqual([...host.children].map(node => node.textContent), ["Name", "Updated", "Total"]);
  assert.equal(host.children[1], body);
  assert.equal(body.firstElementChild, row);
});
