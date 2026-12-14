import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
// The lab imports these module-level exports from /awc/bridge.mjs
// (bootstrap.mjs, AwcControlBase.cs, verify-browser.mjs), so they are pinned
// against the esbuild output.
import * as bridgeModule from "../../dist/lab/bridge.mjs";

import * as libraryModule from "../../src/Awc.Blazor/wwwroot/dist/awc-bridge.js";

test("RCL exports the production channel", () => {
  assert.deepEqual(Object.keys(libraryModule).sort(), ["connect", "createRadioGroup", "disconnect", "receive", "releaseRestoreWindow"]);
});

const { createBridge, prepare, connect, update, disconnect, getDiagnostics } = bridgeModule;

function shellWindow(t) {
  const { window } = new JSDOM(`<!doctype html><div id="root">
    <awc-blazor-host data-bridge-id="control" data-kind="text" data-epoch="0"
      data-ack-sequence="0" data-consumer-class="user-old">
      <awc-text-field class="md-text-field hydrated user-old" value="initial"></awc-text-field>
    </awc-blazor-host></div>`, { url: "http://localhost/" });
  t.after(() => window.close());
  return window;
}

test("exports exactly the prototype API and keeps one bridge per scope", (t) => {
  assert.deepEqual(Object.keys(bridgeModule).sort(),
    ["connect", "createBridge", "disconnect", "getDiagnostics", "prepare", "retryPending", "update"]);
  const window = shellWindow(t);
  assert.equal(createBridge(window), createBridge(window));
});

test("module-level wrappers drive the bridge bound to globalThis.window", (t) => {
  const hadWindow = Object.hasOwn(globalThis, "window");
  const previous = globalThis.window;
  t.after(() => {
    if (hadWindow) globalThis.window = previous;
    else delete globalThis.window;
  });

  delete globalThis.window;
  assert.throws(() => getDiagnostics(), TypeError);

  globalThis.window = shellWindow(t);
  const dotnet = { invokeMethodAsync: () => new Promise(() => {}) };
  const snapshot = { epoch: 0, ackSequence: 0, value: "initial", className: "user-old", disabled: false };
  prepare();
  connect("control", dotnet, snapshot, null);
  assert.equal(update("control", snapshot), true);
  assert.equal(getDiagnostics().count, 1);
  disconnect("control");
  assert.equal(getDiagnostics().count, 0);
});
