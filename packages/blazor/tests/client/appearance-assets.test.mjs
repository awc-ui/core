import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { observeAppearanceAssets } = await loadModules(["./client/src/appearance-assets.ts"]);
// Build the Library independently, as the shipped entry points are.
const { acquireInertGuard, clearStartupFailure, createReconciler, metadata, showStartupFailure } = await loadModules([
  "./client/src/inert-guard.ts", "./client/src/startup-failure.ts", "./client/src/reconcile.ts", "./client/src/generated/metadata.ts",
]);

function fixture(t) {
  const { window } = new JSDOM(`<!doctype html>
    <meta name="awc-config" content='{"assetSlowMs":20,"assetFailureMs":100}'>
    <meta name="awc-strings" content='{"appearanceSlow":"Loading appearance","appearanceDegraded":"Limited appearance"}'>
    <link rel="stylesheet" href="tokens.css" data-awc-head-asset="tokens">
    <link rel="stylesheet" href="awc-fonts.css" data-awc-head-asset="icon-font-rules"
      data-awc-font-src="fonts/material-symbols-outlined.woff2">
    <link rel="stylesheet" href="consumer.css">
    <awc-shell data-awc-id="one" data-awc-kind="awc-text-field"><awc-text-field>Initial</awc-text-field></awc-shell>
    <awc-shell data-awc-id="two" data-awc-kind="awc-text-field" data-awc-ready="attached">
      <awc-text-field>Bound</awc-text-field>
    </awc-shell>
    <awc-shell data-awc-id="empty" data-awc-kind="awc-text-field"></awc-shell>`, {
    url: "https://example.test/_content/Awc.Blazor/v/1.1.0/",
  });
  const { document } = window;
  // JSDOM does not reflect this boolean attribute.
  Object.defineProperty(window.HTMLElement.prototype, "inert", {
    get() { return this.hasAttribute("inert"); },
    set(value) { if (value) this.setAttribute("inert", ""); else this.removeAttribute("inert"); },
  });
  const [tokens, fontRules, consumer] = document.querySelectorAll("link");
  const [early, attached, empty] = document.querySelectorAll("awc-shell");
  Object.defineProperty(fontRules, "sheet", { configurable: true, value: {} });
  const timers = new Map();
  let id = 0;
  window.setTimeout = (callback, delay) => { timers.set(++id, { callback, delay }); return id; };
  window.clearTimeout = key => timers.delete(key);
  const fonts = new window.EventTarget();
  const faces = new Set();
  fonts[Symbol.iterator] = faces[Symbol.iterator].bind(faces);
  fonts.has = faces.has.bind(faces);
  fonts.add = faces.add.bind(faces);
  fonts.delete = faces.delete.bind(faces);
  fonts.status = "loaded";
  Object.defineProperty(document, "fonts", { value: fonts });
  const stop = observeAppearanceAssets(window);
  t.after(() => { stop(); window.close(); });
  return {
    window, document, tokens, fontRules, consumer, early, attached, empty, fonts, stop,
    pendingWaits: () => [...timers.values()].map(timer => timer.delay),
    advance(delay) {
      for (const [key, timer] of [...timers]) {
        if (timer.delay > delay || !timers.delete(key)) continue;
        timer.callback();
      }
    },
    load(sheet) {
      Object.defineProperty(sheet, "sheet", { configurable: true, value: {} });
      sheet.dispatchEvent(new window.Event("load"));
    },
    notice: () => document.querySelector("[data-awc-appearance]"),
  };
}

test("a stylesheet slow frame guards uncaptured input and restores media on late success", async (t) => {
  const page = fixture(t);
  page.tokens.media = "screen";
  assert.equal(page.notice(), null);
  page.advance(20);
  assert.equal(page.tokens.media, "not all");
  assert.equal(page.consumer.media, "");
  assert.equal(page.notice()?.textContent, "Loading appearanceRetry");
  assert.equal(page.notice()?.getAttribute("data-awc-appearance"), "slow");
  assert.equal(page.early.firstElementChild.inert, true);
  assert.ok(!page.attached.firstElementChild.inert);
  assert.equal(page.empty.childNodes.length, 0);

  page.early.setAttribute("data-awc-ready", "capture-ready");
  await Promise.resolve();
  assert.equal(page.early.firstElementChild.inert, false);
  page.load(page.tokens);
  assert.equal(page.tokens.media, "screen");
  assert.equal(page.notice(), null);
  assert.equal(page.early.getAttribute("data-awc-ready"), "capture-ready");
  assert.equal(page.attached.getAttribute("data-awc-ready"), "attached");
});

test("a stylesheet error retries the same DOM link and never changes existing startup failure", async (t) => {
  const page = fixture(t);
  const href = page.tokens.href;
  const host = page.early.firstElementChild;
  page.early.setAttribute("data-awc-ready", "failed");
  host.inert = true;
  page.tokens.dispatchEvent(new page.window.Event("error"));
  assert.equal(page.notice()?.getAttribute("data-awc-appearance"), "degraded");
  assert.equal(page.notice().parentElement, page.attached);
  page.notice().querySelector("button").click();
  await Promise.resolve();
  assert.equal(page.tokens.href, href);
  assert.equal(page.document.querySelector("[data-awc-head-asset=tokens]"), page.tokens);
  page.load(page.tokens);
  assert.equal(page.notice(), null);
  assert.equal(host.inert, true);
  assert.equal(page.early.getAttribute("data-awc-ready"), "failed");
});

test("unused fonts remain dormant and demanded fonts use native status without forcing a load", async (t) => {
  const page = fixture(t);
  page.load(page.tokens);
  let resolved;
  const nativeLoaded = new Promise(resolve => { resolved = resolve; });
  const face = {
    family: '"Material Symbols Outlined"', status: "unloaded", loaded: nativeLoaded,
    load() { assert.fail("an observer must never start the optional font request"); },
  };
  page.fonts.add(face);
  page.fonts.dispatchEvent(new page.window.Event("loadingdone"));
  page.advance(100);
  assert.equal(page.notice(), null);
  face.status = "loading";
  page.fonts.status = "loading";
  page.fonts.dispatchEvent(new page.window.Event("loading"));
  page.advance(20);
  assert.equal(page.notice()?.getAttribute("data-awc-appearance"), "slow");
  assert.ok(!page.early.firstElementChild.inert);
  face.status = "loaded";
  resolved(face);
  await Promise.resolve();
  assert.equal(page.notice(), null);
});

test("control changes do not rescan style assets, but base and stylesheet changes do", async (t) => {
  const page = fixture(t);
  page.load(page.tokens);
  const query = page.document.querySelectorAll.bind(page.document);
  let scans = 0;
  page.document.querySelectorAll = selector => {
    if (selector === 'link[rel~="stylesheet"][data-awc-head-asset]') scans++;
    return query(selector);
  };

  page.early.setAttribute("data-awc-ready", "capture-ready");
  page.early.firstElementChild.textContent = "Edited";
  page.consumer.href = "custom.css";
  await Promise.resolve();
  assert.equal(scans, 0);

  const base = page.document.createElement("base");
  base.href = "https://example.test/another/";
  page.document.head.prepend(base);
  await Promise.resolve();
  assert.equal(scans, 1);
  assert.equal(page.tokens.href, base.href + "tokens.css");
  page.tokens.removeAttribute("data-awc-head-asset");
  await Promise.resolve();
  assert.equal(scans, 2);

  const wrapper = page.document.createElement("div");
  wrapper.innerHTML = '<link rel="stylesheet" href="replace.css" data-awc-head-asset="tokens">';
  page.document.body.append(wrapper);
  await Promise.resolve();
  assert.equal(scans, 3);
  wrapper.remove();
  await Promise.resolve();
  assert.equal(scans, 4);
});

test("appearance guard release preserves consumer inertness declared during fallback", async (t) => {
  const page = fixture(t);
  const host = page.early.firstElementChild;
  page.advance(20);
  assert.equal(host.inert, true);

  const reconciler = createReconciler({
    scope: page.window, host, kind: { tag: "awc-text-field", ...metadata["awc-text-field"] },
    onEvent() {}, onDiagnostic() {},
  });
  t.after(() => reconciler.release());
  reconciler.apply({ attributes: { inert: "" } });

  page.early.setAttribute("data-awc-ready", "capture-ready");
  await Promise.resolve();
  page.load(page.tokens);
  assert.equal(host.inert, true);
  reconciler.apply({ attributes: { inert: "" } });
  assert.equal(host.inert, true);
  reconciler.apply({});
  assert.equal(host.inert, false);
});

test("appearance, startup failure and a replacement guard release independently", (t) => {
  const page = fixture(t);
  const host = page.early.firstElementChild;
  page.advance(20);
  showStartupFailure(host, () => {});
  page.stop();
  assert.equal(host.inert, true, "startup failure still owns a guard after appearance teardown");

  const release = acquireInertGuard(host);
  clearStartupFailure(host);
  assert.equal(host.inert, true, "the replacement guard survives clearing startup failure");
  release();
  release();
  assert.equal(host.inert, false);
});

test("appearance keeps its guard when startup failure clears during fallback", async (t) => {
  const page = fixture(t);
  const host = page.early.firstElementChild;
  showStartupFailure(host, () => {});
  page.advance(20);
  clearStartupFailure(host);
  assert.equal(host.inert, true);
  await Promise.resolve();
  page.load(page.tokens);
  assert.equal(host.inert, false);
});

test("a same-URL edit only rearms waits when the loaded sheet was dropped", async (t) => {
  const page = fixture(t);
  const { tokens } = page;
  const href = tokens.getAttribute("href");
  page.load(tokens);
  tokens.removeAttribute("href");
  tokens.setAttribute("href", href);
  await Promise.resolve();
  assert.deepEqual(page.pendingWaits(), []);

  Object.defineProperty(tokens, "sheet", { configurable: true, value: null });
  tokens.setAttribute("href", href);
  await Promise.resolve();
  assert.deepEqual(page.pendingWaits(), [], "an unchanged href is not evidence of a restart");

  tokens.removeAttribute("href");
  tokens.setAttribute("href", href);
  await Promise.resolve();
  assert.deepEqual(page.pendingWaits(), [20, 100]);
  page.advance(20);
  assert.equal(page.notice()?.getAttribute("data-awc-appearance"), "slow");
  page.advance(100);
  assert.equal(page.notice()?.getAttribute("data-awc-appearance"), "degraded");
  page.load(tokens);
  assert.equal(page.notice(), null);
  assert.equal(tokens.getAttribute("media"), null);
});
