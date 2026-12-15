import assert from "node:assert/strict";
import { test } from "node:test";
import { loadModules } from "./support/bundle.mjs";

const { createChartSeriesProjection, prepareChartMethod, createMethodDispatcher, checkPresentation } = await loadModules([
  "./client/src/charts-common.ts", "./client/src/text-field-methods.ts", "./client/src/protocol/presentation.ts",
]);
const call = (name, args = []) => ({ type: "methodCall", stateVersion: 1, correlationId: 1, name, args });
const clock = {
  now: () => performance.now(),
  setTimeout,
  clearTimeout,
};

function fixture() {
  const calls = [];
  const attributes = new Map([
    ["data-awc-kind", "awc-sparkline"], ["data-awc-mode", "shell"],
    ["data-awc-id", "control"], ["data-awc-attach", "first"],
  ]);
  const shell = { localName: "awc-shell", getAttribute: name => attributes.get(name) };
  const host = {
    parentElement: shell, isConnected: true, localName: "awc-sparkline",
    shadowRoot: { querySelector: () => ({}) },
    async resize() { assert.equal(this, host); calls.push("resize"); },
    async refreshTheme() { assert.equal(this, host); calls.push("refreshTheme"); },
  };
  return {
    host, attributes, calls,
    dispatcher: createMethodDispatcher(host, 1000, clock, (name, args) => prepareChartMethod(host, name, args)),
  };
}

test("only reviewed methods with exact arity are available", async () => {
  const { dispatcher, calls } = fixture();
  for (const [name, args] of [["getInstance", []], ["constructor", []], ["resize", [1]]]) {
    assert.equal((await dispatcher.dispatch(call(name, args))).status, "error");
  }

  const pending = dispatcher.dispatch(call("resize"));
  assert.deepEqual(calls, []);
  dispatcher.markReady();
  assert.deepEqual(await pending, { type: "methodResult", correlationId: 1, status: "ok", result: null });
  assert.equal((await dispatcher.dispatch(call("refreshTheme"))).status, "ok");
  assert.deepEqual(calls, ["resize", "refreshTheme"]);
});

test("disposal, detachment, and a replaced Shell generation fence work queued before readiness", async () => {
  for (const invalidate of ["release", "detach", "replaceAttach", "replaceShell"]) {
    const { dispatcher, calls, host, attributes } = fixture();
    const pending = dispatcher.dispatch(call("resize"));
    if (invalidate === "release") dispatcher.release();
    else if (invalidate === "detach") host.isConnected = false;
    else if (invalidate === "replaceAttach") attributes.set("data-awc-attach", "replacement");
    else host.parentElement = { ...host.parentElement };
    dispatcher.markReady();

    const result = await pending;
    assert.equal(result?.status, { detach: "notReady", replaceAttach: "error", replaceShell: "error" }[invalidate]);
    assert.deepEqual(calls, []);
  }
});

test("an already-invoked method loses its reply on disposal", async () => {
  const { dispatcher, host } = fixture();
  let resolve;
  host.resize = () => new Promise(complete => { resolve = complete; });
  dispatcher.markReady();
  const result = dispatcher.dispatch(call("resize"));
  dispatcher.release();
  resolve();
  assert.equal(await result, undefined);
});

test("series projection checks exact finite values, preserves gaps, and avoids redundant or detached writes", () => {
  const project = createChartSeriesProjection();
  const presentation = data => checkPresentation({ properties: { data } }, { properties: { data: "consumer" } });
  let writes = 0;
  let points;
  const host = { isConnected: true, set data(value) { writes++; points = value; } };
  const wire = "[1.25,null,-6]";
  const decoded = project(presentation(wire));
  assert.equal(decoded.presentation.properties.has("data"), false);
  decoded.apply(host);
  project(presentation(wire)).apply(host);
  assert.deepEqual(points, [1.25, null, -6]);
  assert.equal(writes, 1);
  host.isConnected = false;
  project(presentation("[2]")).apply(host);
  assert.equal(writes, 1);
  for (const bad of ["[1e999]", '["1"]', '{"length":0}', "[true]", "[" + "null,".repeat(16_384) + "null]"]) {
    assert.throws(() => project(presentation(bad)), TypeError);
  }
});

test("data chart projections accept only the selected typed schema", () => {
  function verify(shape, name, good, bad) {
    const project = createChartSeriesProjection(shape);
    const presentation = value => checkPresentation(
      { properties: { [name]: JSON.stringify(value) } }, { properties: { [name]: "consumer" } },
    );
    const host = { isConnected: true };
    const accepted = project(presentation(good));
    assert.equal(accepted.presentation.properties.has(name), false);
    accepted.apply(host);
    assert.deepEqual(host[name], good);
    assert.throws(() => project(presentation(bad)), TypeError);
  }
  verify("category", "series", [{ label: "Sales", data: [1, null, 2] }], [{ data: [1], valueFormatter: "foreign" }]);
  verify("line", "series", [{ data: [{ x: 1.5, y: null }] }], [{ data: [{ x: "yesterday", y: 1 }] }]);
  verify("pie", "data", [{ label: "East", value: 1.5 }], [{ label: "East", value: -1 }]);
});

test("zoom validates range and does not execute after reassignment or on an unsupported chart", async () => {
  const calls = [];
  const attributes = new Map([
    ["data-awc-kind", "awc-line-chart"], ["data-awc-mode", "shell"],
    ["data-awc-id", "control"], ["data-awc-attach", "first"],
  ]);
  const shell = { localName: "awc-shell", getAttribute: name => attributes.get(name) };
  const host = {
    parentElement: shell, isConnected: true, localName: "awc-line-chart",
    shadowRoot: { querySelector: () => ({}) },
    async setZoom(start, end) { assert.equal(this, host); calls.push([start, end]); },
  };
  assert.equal(prepareChartMethod(host, "setZoom", [3, 1]), undefined);
  assert.equal(prepareChartMethod(host, "setZoom", [1.5, 3]), undefined);
  assert.equal(prepareChartMethod({ ...host, localName: "awc-pie-chart" }, "setZoom", [1, 3]), undefined);
  assert.equal(await prepareChartMethod(host, "setZoom", [1, 3])(), null);
  const stale = prepareChartMethod(host, "setZoom", [2, 4]);
  attributes.set("data-awc-attach", "second");
  await assert.rejects(stale, /owning Shell/);
  assert.deepEqual(calls, [[1, 3]]);
});

test("a retained Shell without a real canvas cannot report a successful method", async () => {
  const { dispatcher, calls, host } = fixture();
  dispatcher.markReady();
  host.shadowRoot.querySelector = () => null;
  assert.equal((await dispatcher.dispatch(call("resize"))).status, "error");
  assert.deepEqual(calls, []);

  host.shadowRoot.querySelector = () => ({});
  assert.equal((await dispatcher.dispatch(call("resize"))).status, "ok");
  assert.deepEqual(calls, ["resize"]);
});
