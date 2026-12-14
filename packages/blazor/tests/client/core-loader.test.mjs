import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { loadModules, readFixture } from "./support/bundle.mjs";

const { acquireInertGuard, loadCoreDefinition, releaseCoreRegistrationGuard, readAssetFailureMs, readAssetWaits } = await loadModules([
  "./client/src/core-loader.ts",
  "./client/src/head-config.ts",
  "./client/src/inert-guard.ts",
]);
const compatibility = { library: "1.2.0", core: "1.2.0", protocol: readFixture("catalog.json").protocol };
const tag = "awc-text-field";

function page(t) {
  const { window } = new JSDOM('<meta name="awc-config">', { url: "https://example.test/app/page" });
  t.after(() => window.close());
  return window;
}

test("validates the MdHead deadline in browser-timer milliseconds", (t) => {
  const { document } = page(t);
  const meta = document.querySelector("meta");
  assert.equal(readAssetFailureMs(document), 10_000);
  for (const [content, expected] of [
    ['{"assetFailureMs":37}', 37],
    ['{"assetFailureMs":2147483647}', 2_147_483_647],
    ['{"assetFailureMs":2147483648}', 10_000],
    ['{"assetFailureMs":1.5}', 10_000],
    ['{"assetFailureMs":0}', 10_000],
    ['{"assetFailureMs":"1"}', 10_000],
    ["malformed", 10_000],
  ]) {
    meta.content = content;
    assert.equal(readAssetFailureMs(document), expected);
  }
});

test("slow starts below the effective failure ceiling", (t) => {
  const { document } = page(t);
  const meta = document.querySelector("meta");
  for (const [config, failureMs, slowMs] of [
    [{}, 10_000, 2_000],
    [{ assetSlowMs: 37 }, 10_000, 37],
    [{ assetFailureMs: 800 }, 800, 799],
    [{ assetFailureMs: 800, assetSlowMs: 900 }, 800, 799],
    [{ assetFailureMs: 1 }, 1, undefined],
    [{ assetSlowMs: 0 }, 10_000, 2_000],
    [{ assetSlowMs: 1.25 }, 10_000, 2_000],
    [{ assetSlowMs: "37" }, 10_000, 2_000],
    [{ assetSlowMs: 2_147_483_648 }, 10_000, 2_000],
  ]) {
    meta.content = JSON.stringify(config);
    assert.deepEqual(readAssetWaits(document), { failureMs, slowMs });
  }
});


test("initializer and demand share one direct-module request and reuse a registered tag", async (t) => {
  const window = page(t);
  const urls = [];
  const store = { report: () => assert.fail("expected no loader failure") };
  const importer = async (url) => {
    urls.push(url);
    return { defineCustomElement: () => window.customElements.define(tag, class extends window.HTMLElement {}) };
  };
  const first = loadCoreDefinition(window, compatibility, tag, importer, store);
  const second = loadCoreDefinition(window, compatibility, tag, () => assert.fail("already requested"), store);
  assert.equal(first, second);
  await Promise.all([first, second]);
  await loadCoreDefinition(window, compatibility, tag, () => assert.fail("already defined"), store);
  assert.deepEqual(urls, ["https://example.test/app/_content/Awc.Blazor/v/1.2.0/core/components/awc-text-field.js"]);
});

test("a failed Core import stays cached and reports once per module URL", async (t) => {
  const window = page(t);
  const reports = [];
  const store = { report: (descriptor, args) => reports.push([descriptor.id, args]) };
  const failure = new Error("network");
  const request = loadCoreDefinition(window, compatibility, tag, async () => { throw failure; }, store);
  await assert.rejects(request, failure);
  assert.equal(loadCoreDefinition(window, compatibility, tag, () => assert.fail("failure was cached"), store), request);
  assert.deepEqual(reports, [["AWC2011", [tag, "1.2.0"]]]);
});


test("preserves an existing constructor and diagnoses only its trusted Core version", async (t) => {
  const marker = Symbol.for("@awc-ui/core:definition-version:v1");
  for (const [identity, expected] of [
    ["1.2.0", []],
    ["1.1.0", [["AWC2001", ["1.1.0", "1.2.0"]]]],
    ["invalid", [["AWC2013", [tag, "1.2.0"]]]],
    [undefined, [["AWC2013", [tag, "1.2.0"]]]],
  ]) {
    const window = page(t);
    const constructor = class extends window.HTMLElement {};
    if (identity) Object.defineProperty(constructor, marker, { value: identity });
    window.customElements.define(tag, constructor);
    const reports = [];
    const store = { report: (descriptor, args) => reports.push([descriptor.id, args]) };
    const importer = () => assert.fail("pre-registered versions do not import another definition");
    const set = { ...compatibility, library: "1.3.0" };
    for (let attempt = 0; attempt < 2; attempt++) {
      const load = loadCoreDefinition(window, set, tag, importer, store);
      if (identity === "1.1.0") await assert.rejects(load, /version does not match/);
      else await load;
    }
    assert.deepEqual(reports, expected);
    assert.equal(window.customElements.get(tag), constructor);
  }
});

test("attributes no version to inherited, mutable or getter-based constructor markers", async (t) => {
  const marker = Symbol.for("@awc-ui/core:definition-version:v1");
  for (const shape of ["accessor", "inherited", "writable"]) {
    const window = page(t);
    const parent = class extends window.HTMLElement {};
    const constructor = class extends parent {};
    if (shape === "inherited") Object.defineProperty(parent, marker, { value: "1.2.0" });
    if (shape === "accessor") Object.defineProperty(constructor, marker, { get: () => assert.fail("getter ran") });
    if (shape === "writable") Object.defineProperty(constructor, marker, { value: "1.2.0", writable: true });
    window.customElements.define(tag, constructor);
    const reports = [];
    await loadCoreDefinition(window, compatibility, tag, () => assert.fail("already defined"),
      { report: descriptor => reports.push(descriptor.id) });
    assert.deepEqual(reports, ["AWC2013"], shape);
  }
});

test("an unmarked dependency registered during a bundled import is not a startup preload", async (t) => {
  const window = page(t);
  const dependency = "awc-button";
  const store = { report: () => assert.fail("no external definition to report") };
  await loadCoreDefinition(window, compatibility, tag, async () => {
    window.customElements.define(dependency, class extends window.HTMLElement {});
    window.customElements.define(tag, class extends window.HTMLElement {});
  }, store);
  await loadCoreDefinition(window, compatibility, dependency, () => assert.fail("already defined"), store);
});

test("guards only a wrapped unverified host until its first supported snapshot", async (t) => {
  const window = page(t);
  const constructor = class extends window.HTMLElement {};
  window.customElements.define(tag, constructor);
  const host = window.document.createElement(tag);
  const raw = window.document.createElement(tag);
  const alreadyInert = window.document.createElement(tag);
  alreadyInert.inert = true;
  const importer = () => assert.fail("already defined");
  const store = { report() {} };
  const load = host => loadCoreDefinition(window, compatibility, tag, importer, store, host);

  await load(host);
  assert.equal(host.inert, true);
  assert.notEqual(raw.inert, true);
  releaseCoreRegistrationGuard(window, host);
  await load(host);
  assert.equal(host.inert, false, "enhanced navigation does not re-guard an attached host");

  await load(alreadyInert);
  releaseCoreRegistrationGuard(window, alreadyInert);
  assert.equal(alreadyInert.inert, true);
});

test("releasing registration keeps an overlapping presentation hold until its own release", async t => {
  const window = page(t);
  window.customElements.define(tag, class extends window.HTMLElement {});
  const host = window.document.createElement(tag);
  const releasePresentation = acquireInertGuard(host);
  await loadCoreDefinition(window, compatibility, tag, () => assert.fail("already defined"), { report() {} }, host);
  releaseCoreRegistrationGuard(window, host);
  assert.equal(host.inert, true);
  releasePresentation();
  assert.equal(host.inert, false);
});
