import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { applyWithoutInteractionMotion } from "@awc-ui/core/interaction-motion";
import { JSDOM } from "jsdom";
import { bundleOptions } from "../../client/build.mjs";
import { loadModules, packageRoot } from "./support/bundle.mjs";

const { createMeterLibrary, metadata, readMeterFormatOptions } = await loadModules([
  "./client/src/action-library.ts", "./client/src/generated/metadata.ts", "./client/src/meter-format-options.ts",
]);
const tag = "awc-meter";
const control = "a".repeat(32);
const connection = "b".repeat(32);
const core = await build({
  ...bundleOptions,
  absWorkingDir: packageRoot,
  entryPoints: ["./node_modules/@awc-ui/core/dist/components/awc-meter.js"],
  format: "iife",
  write: false,
});

const base = {
  color: "brand", density: -3, formatOptions: null, label: "Storage used", locale: "en-US",
  max: 10, min: 2, showLabel: true, showValue: true, size: 64, thickness: 5,
  value: 18, valueText: "", variant: "circular",
};

async function fixture(t) {
  const { window } = new JSDOM('<awc-shell><awc-meter></awc-meter></awc-shell>', {
    pretendToBeVisual: true, runScripts: "outside-only",
  });
  const shell = window.document.querySelector("awc-shell");
  const host = shell.querySelector(tag);
  const messages = [];
  let attached = false;
  const adapter = createMeterLibrary({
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
  adapter.connect(control, connection, {
    async invokeMethodAsync(_method, json) { messages.push(JSON.parse(json)); },
  }, JSON.stringify({ type: "connected", stateVersion: 1, environment: "Production", verbosity: "none" }), "server");
  t.after(() => {
    adapter.disconnect(control, connection);
    window.close();
  });
  window.eval(core.outputFiles[0].text);

  function nextFrame() {
    return new Promise(resolve => window.requestAnimationFrame(resolve));
  }

  return {
    host, shell, messages, nextFrame, window, attached: () => attached,
    send(stateVersion, properties, attributes, style) {
      return adapter.receive(control, connection, {
        type: "snapshot", stateVersion, generation: 1, revision: 0,
        presentation: { properties, attributes, style },
      });
    },
  };
}

test("MdMeter projects typed formatting and leaves range, geometry and text to Core", async t => {
  const { host, shell, messages, nextFrame, window, attached, send } = await fixture(t);
  const gigabytes = { style: "unit", unit: "gigabyte", maximumFractionDigits: 1, useGrouping: false };
  const formatted = new Intl.NumberFormat("en-US", gigabytes).format(10);
  const text = () => host.getAttribute("aria-valuetext");
  const bounds = () => ["min", "max", "now"].map(suffix => host.getAttribute("aria-value" + suffix));
  const readout = () => host.shadowRoot.querySelector('[part="value"]').textContent;
  const spoofed = {
    role: "slider", "aria-label": "spoofed", "aria-labelledby": "wrong", "aria-valuemin": "0",
    "aria-valuemax": "999", "aria-valuenow": "999", "aria-valuetext": "spoofed", title: "Capacity",
  };

  send(2, { ...base, formatOptions: JSON.stringify(gigabytes) }, spoofed,
    "--_c-main: red; --md-meter-indicator-color: blue");
  assert.equal(attached(), false);
  for (let frame = 0; frame < 20 && !attached(); frame++) await nextFrame();
  assert.equal(attached(), true, host.outerHTML);
  assert.equal(host.getAttribute("role"), "meter");
  assert.equal(host.getAttribute("aria-label"), base.label);
  assert.equal(host.getAttribute("aria-labelledby"), null);
  assert.equal(host.title, "Capacity");
  assert.match(host.style.getPropertyValue("--_c-main"), /--md-sys-color-brand/);
  assert.equal(host.style.getPropertyValue("--md-meter-indicator-color"), "blue");
  assert.deepEqual(bounds(), ["2", "10", "10"]);
  assert.equal(text(), formatted);
  assert.equal(readout(), formatted);
  assert.equal(host.color, "brand");
  assert.equal(host.density, -3);
  assert.equal(host.shadowRoot.querySelector("svg").getAttribute("viewBox"), "0 0 64 64");

  const firstOptions = host.formatOptions;
  send(3, { ...base, formatOptions: JSON.stringify(gigabytes), valueText: "10 of 10 GB" });
  await nextFrame();
  assert.equal(host.formatOptions, firstOptions);
  assert.equal(text(), "10 of 10 GB");
  assert.equal(readout(), text());

  // A null resets to Core's percent. An empty object formats the clamped number.
  send(4, { ...base, formatOptions: "{}" });
  await nextFrame();
  assert.equal(text(), "10");

  send(5, { ...base, value: -50, variant: "linear" });
  await nextFrame();
  assert.equal(host.formatOptions, undefined);
  assert.deepEqual(bounds(), ["2", "10", "2"]);
  assert.equal(text(), "0%");
  assert.equal(readout(), text());
  assert.equal(host.shadowRoot.querySelector("svg"), null);

  for (const [version, max] of [[6, 2], [7, -5]]) {
    send(version, { ...base, max, variant: "linear" });
    await nextFrame();
    assert.deepEqual(bounds(), ["2", "2", "2"]);
    assert.equal(text(), "0%");
    assert.equal(host.shadowRoot.querySelector('[part="indicator"]').style.getPropertyValue("--_fill-pct"), "0%");
  }
  assert.equal(shell.querySelector(tag), host);

  host.dispatchEvent(new window.Event("click"));
  host.dispatchEvent(new window.Event("mdChange"));
  assert.equal(messages.some(({ type }) => ["command", "event", "notification"].includes(type)), false);
});

test("MdMeter rejects malformed options before applying any part of the snapshot", async t => {
  const { host, attached, nextFrame, send } = await fixture(t);
  send(2, base);
  for (let frame = 0; frame < 20 && !attached(); frame++) await nextFrame();
  assert.equal(attached(), true, host.outerHTML);

  for (const formatOptions of [
    { style: "unit" }, ["unit"], "invalid", "null", "[]", '{"unknown":1}',
    '{"__proto__":"invalid"}', '{"style":{"unit":"gigabyte"}}', '{"style":null}',
    '{"maximumFractionDigits":1.5}', '{"maximumFractionDigits":1e999}', '{"useGrouping":[]}',
  ]) {
    assert.throws(() => send(3, { ...base, value: 0, formatOptions }), /Invalid presentation/);
    assert.equal(host.value, base.value);
  }

  // Core accepts the valid retry at the same state version and handles invalid Intl combinations.
  send(3, { ...base, value: 4, formatOptions: '{"style":"unit"}' });
  await nextFrame();
  assert.equal(host.value, 4);
  assert.equal(host.getAttribute("aria-valuetext"), "4");
});

test("MdMeter reads all 21 option names and grouping modes with their scalar types intact", () => {
  const options = {
    localeMatcher: "lookup", numberingSystem: "latn", style: "unit", currency: "USD",
    currencyDisplay: "code", currencySign: "accounting", unit: "gigabyte", unitDisplay: "narrow",
    minimumIntegerDigits: 2, minimumFractionDigits: 0, maximumFractionDigits: 1,
    minimumSignificantDigits: 3, maximumSignificantDigits: 4,
    roundingPriority: "morePrecision", roundingIncrement: 5, roundingMode: "halfEven",
    trailingZeroDisplay: "stripIfInteger", notation: "compact", compactDisplay: "long",
    useGrouping: "min2", signDisplay: "exceptZero",
  };
  const wire = JSON.stringify(options);
  assert.deepEqual(readMeterFormatOptions(wire), { wire, value: options });

  for (const useGrouping of ["auto", "always", "min2", false, true]) {
    const value = { useGrouping };
    assert.deepEqual(readMeterFormatOptions(JSON.stringify(value)).value, value);
  }
  assert.deepEqual(readMeterFormatOptions(null), { wire: null, value: undefined });
  assert.deepEqual(readMeterFormatOptions("{}"), { wire: "{}", value: {} });
});
