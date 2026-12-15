import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { build } from "esbuild";
import { applyWithoutInteractionMotion } from "@awc-ui/core/interaction-motion";
import { JSDOM } from "jsdom";
import { bundleOptions } from "../../client/build.mjs";
import { loadModules, packageRoot } from "./support/bundle.mjs";

const { createStatusDotLibrary, metadata } = await loadModules([
  "./client/src/action-library.ts", "./client/src/generated/metadata.ts",
]);
const tag = "awc-status-dot";
const control = "a".repeat(32);
const connection = "b".repeat(32);
const core = await build({
  ...bundleOptions,
  absWorkingDir: packageRoot,
  entryPoints: ["./node_modules/@awc-ui/core/dist/components/awc-status-dot.js"],
  format: "iife",
  write: false,
});
const initial = {
  density: -4, inline: true, label: "Available", live: false, shape: "circle", size: "small", state: "online",
};

function fixture(t) {
  const { window } = new JSDOM('<awc-shell data-awc-kind="awc-status-dot"><awc-status-dot></awc-status-dot></awc-shell>', {
    pretendToBeVisual: true, runScripts: "outside-only",
  });
  const shell = window.document.querySelector("awc-shell");
  const host = shell.querySelector(tag);
  let attached = false;
  const adapter = createStatusDotLibrary({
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
    host, shell,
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

for (const [label, live, role] of [
  ["", false, "presentation"],
  ["", true, "presentation"],
  ["Available", false, "img"],
  ["Available", true, "status"],
]) {
  test(`Status dot hands off a ${role} host with live=${live}`, async t => {
    const { host, shell, attached, send, until } = fixture(t);
    send(2, { ...initial, label, live }, {
      role: "button", "aria-label": "Spoofed", "aria-labelledby": "other", "aria-hidden": "true",
      "aria-live": "off", state: "busy", title: "Presence",
    }, "--md-status-dot-size: 11px", "presence md-status-dot--invisible");
    assert.equal(attached(), false);
    await until(attached);
    assert.equal(shell.querySelector(tag), host);
    assert.equal(host.getAttribute("role"), role);
    assert.equal(host.getAttribute("aria-label"), label || null);
    assert.equal(host.getAttribute("aria-hidden"), label ? null : "true");
    assert.equal(host.hasAttribute("aria-live"), false);
    assert.equal(host.hasAttribute("aria-labelledby"), false);
    assert.equal(host.getAttribute("density"), "-4");
    assert.equal(host.hasAttribute("inline"), true);
    assert.equal(host.getAttribute("shape"), "circle");
    assert.equal(host.getAttribute("size"), "small");
    assert.equal(host.getAttribute("state"), "online");
    assert.equal(host.title, "Presence");
    assert.equal(host.classList.contains("presence"), true);
    assert.equal(host.classList.contains("md-status-dot--invisible"), false);
    assert.equal(host.classList.contains("md-status-dot--live"), live);
    assert.equal(host.style.getPropertyValue("--md-status-dot-size"), "11px");
  });
}

test("Status dot keeps its host while switching live, decorative, and static states", async t => {
  const { host, shell, attached, send, until } = fixture(t);
  send(2, { ...initial, live: true });
  await until(attached);

  send(3, { ...initial, inline: false, label: "", live: true, shape: "rect", size: "large", state: "busy" });
  await until(() => host.getAttribute("role") === "presentation");
  assert.equal(host.hasAttribute("aria-label"), false);
  assert.equal(host.getAttribute("aria-hidden"), "true");
  assert.equal(host.hasAttribute("inline"), false);
  assert.equal(host.classList.contains("md-status-dot--circle"), false);
  assert.equal(host.classList.contains("md-status-dot--live"), true);
  assert.equal(host.classList.contains("md-status-dot--busy"), true);
  assert.equal(host.classList.contains("md-status-dot--large"), true);

  send(4, initial);
  await until(() => host.getAttribute("role") === "img");
  assert.equal(host.getAttribute("aria-label"), initial.label);
  assert.equal(host.hasAttribute("aria-hidden"), false);
  assert.equal(host.classList.contains("md-status-dot--live"), false);
  assert.equal(shell.querySelector(tag), host);
});

test("The status dot shell delegates layout, paint, and animation to Core", () => {
  const shellCss = readFileSync(new URL("../../src/Awc.Blazor/wwwroot/dist/awc-blazor.css", import.meta.url), "utf8");
  const rules = shellCss.replace(/\/\*[\s\S]*?\*\//g, "").trim();
  assert.match(rules, /^awc-shell\s*\{\s*display:\s*contents;\s*\}/);
  const dotRules = [...rules.matchAll(/([^{}]+awc-status-dot[^{}]+)\{([^{}]*)\}/g)].map(([, , declarations]) => declarations.trim());
  assert.deepEqual(dotRules, ["visibility: hidden;", "opacity: .6;"]);
});
