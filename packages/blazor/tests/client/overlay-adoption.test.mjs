import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";
const { createOverlayPreviewLibrary, metadata } = await loadModules([
  "./client/src/overlay-preview-library.ts", "./client/src/generated/metadata.ts",
]);
for (const tag of ["awc-dialog", "awc-side-sheet", "awc-bottom-sheet"]) test(`${tag} adopts SSR text and action carriers without replacing or duplicating content`, async t => {
  const { window } = new JSDOM(`<awc-shell data-awc-mode="shell" data-awc-kind="${tag}"><${tag}><p data-awc-overlay-text>Original</p><button data-awc-overlay-action type="button">Continue</button><span slot="headline">Heading</span></${tag}></awc-shell>`, { url: "https://example.test/", pretendToBeVisual: true });
  t.after(() => window.close());
  const host = window.document.querySelector(tag);
  const original = [...host.children];
  host.attachShadow({ mode: "open" }).innerHTML = "<slot></slot>";
  host.show = host.close = host.whenClosed = async () => {};
  let attached = false;
  const library = createOverlayPreviewLibrary({ scope: window,
    ownership: { claim() { return { host, markAttached() { attached = true; }, release() {} }; } },
    core: { async applyFirstSnapshot(_host, _signal, apply) { host.setAttribute("data-awc-motion-ready", ""); apply(); } },
  }, { tag, ...metadata[tag] });
  const id = "a".repeat(32), connection = "b".repeat(32);
  library.connect(id, connection, { async invokeMethodAsync() { return null; } }, JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" }), "server");
  t.after(() => library.disconnect(id, connection));
  const send = (stateVersion, text, actionLabel) => library.receive(id, connection, { type: "snapshot", stateVersion, generation: 0, revision: 0, presentation: {}, children: [
    { key: "overlay-state", data: { open: false, revision: 0, blockUserClose: false, text, actionLabel } },
  ] });
  send(2, "Original", "Continue");
  await setImmediate();
  assert.equal(attached, true);
  assert.deepEqual([...host.children], original);
  send(3, "Updated", "");
  assert.deepEqual([...host.children], original);
  assert.equal(original[0].textContent, "Updated");
  assert.equal(original[1].hidden, true);
});
