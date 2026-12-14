import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { build } from "esbuild";
import { applyWithoutInteractionMotion } from "@awc-ui/core/interaction-motion";
import { JSDOM } from "jsdom";
import { bundleOptions } from "../../client/build.mjs";
import { loadModules, packageRoot } from "./support/bundle.mjs";

const { createSkeletonLibrary, metadata } = await loadModules([
  "./client/src/action-library.ts", "./client/src/generated/metadata.ts",
]);
const tag = "awc-skeleton";
const control = "a".repeat(32);
const connection = "b".repeat(32);
const core = await build({
  ...bundleOptions,
  absWorkingDir: packageRoot,
  entryPoints: ["./node_modules/@awc-ui/core/dist/components/awc-skeleton.js"],
  format: "iife",
  write: false,
});
const initial = {
  animation: "pulse", announce: true, ariaLabelProp: "Loading article", density: -4,
  fullHeight: true, fullWidth: true, height: "4rem", lines: 3, variant: "text", width: "60ch",
};

function fixture(t, reduced = false) {
  const { window } = new JSDOM('<awc-shell data-awc-kind="awc-skeleton"><awc-skeleton></awc-skeleton></awc-shell>', {
    pretendToBeVisual: true, runScripts: "outside-only",
  });
  const shell = window.document.querySelector("awc-shell");
  const host = shell.querySelector(tag);
  const preference = new window.EventTarget();
  preference.matches = reduced;
  window.matchMedia = () => preference;
  let attached = false;
  const adapter = createSkeletonLibrary({
    scope: window,
    ownership: {
      claim() { return { host, markAttached() { attached = true; }, release() {} }; },
    },
    core: {
      async applyFirstSnapshot(_host, signal, apply) {
        while (!applyWithoutInteractionMotion(host, apply)) {
          signal.throwIfAborted();
          await nextFrame();
        }
      },
    },
  }, { ...metadata[tag], tag });
  adapter.connect(control, connection, { async invokeMethodAsync() {} },
    JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" }), "server");
  t.after(() => {
    adapter.disconnect(control, connection);
    window.close();
  });
  window.eval(core.outputFiles[0].text);

  function nextFrame() {
    return new Promise(resolve => window.requestAnimationFrame(resolve));
  }

  return {
    host, shell, preference,
    async until(condition) {
      for (let frame = 0; frame < 20 && !condition(); frame++) await nextFrame();
      assert.ok(condition(), "Core did not render the expected state");
    },
    attached: () => attached,
    send(stateVersion, properties, attributes, style, className) {
      adapter.receive(control, connection, {
        type: "snapshot", stateVersion, generation: 1, revision: 0,
        presentation: { properties, attributes, style, class: className },
      });
    },
  };
}

test("Skeleton attaches with Core status and restores the name when announcement is re-enabled", async t => {
  const { host, shell, attached, send, until } = fixture(t);
  send(2, initial, {
    role: "button", "aria-label": "Spoofed", "aria-labelledby": "other", "aria-hidden": "true",
    "aria-busy": "false", "aria-live": "off", lines: "101", title: "Article",
  }, "--_w: 1px; --_h: 2px; --md-skeleton-radius: 12px", "article md-skeleton--circular");
  assert.equal(attached(), false);
  await until(attached);
  assert.equal(host.getAttribute("role"), "status");
  assert.equal(host.getAttribute("aria-busy"), "true");
  assert.equal(host.getAttribute("aria-live"), "polite");
  assert.equal(host.getAttribute("aria-label"), initial.ariaLabelProp);
  assert.equal(host.hasAttribute("aria-hidden"), false);
  assert.equal(host.hasAttribute("aria-labelledby"), false);
  assert.equal(host.title, "Article");
  assert.equal(host.classList.contains("article"), true);
  assert.equal(host.classList.contains("md-skeleton--circular"), false);
  assert.equal(host.style.getPropertyValue("--_w"), "60ch");
  assert.equal(host.style.getPropertyValue("--_h"), "4rem");
  assert.equal(host.style.getPropertyValue("--md-skeleton-radius"), "12px");
  assert.equal(host.shadowRoot.querySelectorAll('[part~="line"]').length, 3);
  assert.equal(host.shadowRoot.querySelectorAll('[part~="line-last"]').length, 1);
  assert.equal(host.classList.contains("md-skeleton--anim-pulse"), true);

  const decorative = { ...initial, announce: false, variant: "rounded", animation: "wave" };
  send(3, decorative);
  await until(() => host.getAttribute("aria-hidden") === "true");
  assert.equal(host.getAttribute("role"), null);
  assert.equal(host.getAttribute("aria-busy"), null);
  assert.equal(host.getAttribute("aria-live"), null);
  assert.equal(host.ariaLabelProp, null, "Stencil clears the backing property when Core removes aria-label");
  assert.ok(host.shadowRoot.querySelector('[part="shape"]'));
  assert.equal(host.classList.contains("md-skeleton--anim-wave"), true);
  assert.equal(host.style.getPropertyValue("--md-skeleton-radius"), "");

  send(4, { ...decorative, announce: true });
  await until(() => host.getAttribute("role") === "status");
  assert.equal(host.getAttribute("aria-label"), initial.ariaLabelProp);
  assert.equal(host.hasAttribute("aria-hidden"), false);
  assert.equal(shell.querySelector(tag), host);
});

test("Skeleton can first attach while decorative and delegates reduced-motion changes to Core", async t => {
  const { host, preference, attached, send, until } = fixture(t, true);
  send(2, { ...initial, announce: false, animation: "wave" });
  await until(attached);
  assert.equal(host.getAttribute("aria-hidden"), "true");
  assert.equal(host.getAttribute("role"), null);
  assert.equal(host.classList.contains("md-skeleton--anim-none"), true);
  preference.matches = false;
  preference.dispatchEvent(new host.ownerDocument.defaultView.Event("change"));
  await until(() => host.classList.contains("md-skeleton--anim-wave"));
});

test("The shell stylesheet blocks the host entrance while Core owns pulse, wave and reduced motion", () => {
  const shellCss = readFileSync(new URL("../../src/Awc.Blazor/wwwroot/dist/awc-blazor.css", import.meta.url), "utf8");
  const coreCss = readFileSync(new URL("../../../core/src/components/awc-skeleton/awc-skeleton.css", import.meta.url), "utf8");
  assert.match(shellCss, /awc-shell\[data-awc-kind="awc-skeleton"\] > awc-skeleton\s*\{\s*animation-name: none;\s*\}/);
  assert.match(coreCss, /:host\(:is\(\.md-skeleton--anim-pulse, \.md-skeleton--anim-wave\):not\(\.md-skeleton--prerendered, \.md-skeleton--anim-none\)\)\s*\{\s*animation: md-skeleton-bloom/);
  assert.match(coreCss, /\.md-skeleton__line\s*\{\s*animation: md-skeleton-pulse[^;]+infinite;/);
  assert.match(coreCss, /\.md-skeleton__line::after\s*\{[^}]*animation: md-skeleton-wave[^;]+infinite;/);
  assert.match(coreCss, /@media \(prefers-reduced-motion: reduce\)\s*\{\s*:host\(:not\(\[data-awc-motion-ready\]\)\)/);
});
