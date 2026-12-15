import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { loadModules } from "./support/bundle.mjs";

const { createTextFieldMethodDispatcher } = await loadModules(["./client/src/text-field-methods.ts"]);
const tag = "awc-text-field";
const metadata = JSON.parse(readFileSync(new URL("../../metadata/awc-components.json", import.meta.url), "utf8"));
const call = (correlationId, name, args = []) => ({ type: "methodCall", stateVersion: correlationId, correlationId, name, args });
const reply = (correlationId, status, result) => ({
  type: "methodResult", correlationId, status, ...(status === "ok" ? { result } : {}),
});

function fixture() {
  let now = 0;
  let nextTimer = 0;
  const timers = new Map();
  const clock = {
    now: () => now,
    setTimeout(run, wait) {
      const handle = ++nextTimer;
      timers.set(handle, { run, when: now + wait });
      return handle;
    },
    clearTimeout(handle) {
      timers.delete(handle);
    },
  };

  const calls = [];
  const host = { isConnected: true };
  for (const [name, value] of [
    ["setFocus", undefined], ["select", undefined], ["setCustomValidity", undefined],
    ["checkValidity", false], ["reportValidity", true],
  ]) {
    host[name] = async function (...args) {
      assert.equal(this, host);
      calls.push([name, ...args]);
      return value;
    };
  }
  const dispatcher = createTextFieldMethodDispatcher(host, 25, clock);
  return {
    dispatcher, host, calls, timers, clock,
    advance(ms, runTimers = true) {
      now += ms;
      if (!runTimers) return;
      for (const [handle, { run, when }] of timers) {
        if (when > now) continue;
        timers.delete(handle);
        run();
      }
    },
  };
}

test("the reviewed method signatures match MdTextField JsonDocs", () => {
  const textField = metadata.components.find(component => component.tag === tag);
  assert.deepEqual(textField.methods.map(method => method.signature).sort(), [
    "checkValidity() => Promise<boolean>",
    "getInputElement() => Promise<HTMLInputElement | HTMLTextAreaElement | null>",
    "getValidity() => Promise<{ valid: boolean; validationMessage: string; flags: Record<string, boolean>; }>",
    "reportValidity() => Promise<boolean>",
    "select() => Promise<void>",
    "setCustomValidity(message: string) => Promise<void>",
    "setFocus() => Promise<void>",
  ]);
});

test("waits for readiness, dispatches with the host receiver, and returns correlated typed results", async () => {
  const { dispatcher, advance, calls, timers } = fixture();
  const requests = [
    [1, "setFocus", [], null], [2, "checkValidity", [], false], [3, "setCustomValidity", [""], null],
    [4, "reportValidity", [], true], [5, "select", [], null],
  ];
  const waiting = requests.map(([id, name, args]) => dispatcher.dispatch(call(id, name, args)));
  advance(24);
  assert.deepEqual(calls, []);
  assert.equal(timers.size, 5);
  dispatcher.markReady();
  dispatcher.markReady();
  assert.deepEqual(await Promise.all(waiting), requests.map(([id, , , value]) => reply(id, "ok", value)));
  assert.deepEqual(calls, requests.map(([, name, args]) => [name, ...args]));
  assert.equal(timers.size, 0);
  assert.deepEqual(await dispatcher.dispatch(call(6, "setFocus")), reply(6, "ok", null));
  assert.equal(timers.size, 0);
});

test("the timer or an overdue ready notification permanently expires only the affected call", async () => {
  const { dispatcher, advance, calls, timers } = fixture();
  const timerExpired = dispatcher.dispatch(call(1, "setFocus"));
  advance(25);
  assert.deepEqual(await timerExpired, reply(1, "notReady"));

  const overdue = dispatcher.dispatch(call(2, "select"));
  advance(8);
  const stillEligible = dispatcher.dispatch(call(3, "checkValidity"));
  advance(17, false);
  dispatcher.markReady();
  assert.deepEqual(await overdue, reply(2, "notReady"));
  assert.deepEqual(await stillEligible, reply(3, "ok", false));
  assert.deepEqual(calls, [["checkValidity"]]);
  assert.equal(timers.size, 0);
});

test("release clears pending calls and suppresses later answers from a running Core method", async () => {
  const { dispatcher, host, advance, calls, timers, clock } = fixture();
  const waiting = dispatcher.dispatch(call(1, "setFocus"));
  dispatcher.release();
  dispatcher.markReady();
  advance(30);
  assert.equal(await waiting, undefined);
  assert.equal(await dispatcher.dispatch(call(2, "select")), undefined);
  assert.deepEqual(calls, []);
  assert.equal(timers.size, 0);

  let complete;
  host.checkValidity = () => new Promise(resolve => { complete = resolve; });
  const replacement = createTextFieldMethodDispatcher(host, 25, clock);
  replacement.markReady();
  const running = replacement.dispatch(call(1, "checkValidity"));
  assert.equal(typeof complete, "function");
  replacement.release();
  assert.equal(await running, undefined);
  complete(true);
  assert.equal(await replacement.dispatch(call(2, "select")), undefined);
});

test("does not apply the readiness timer to an already-started method, or invoke a detached host", async () => {
  const { dispatcher, host, advance, calls } = fixture();
  let complete;
  host.checkValidity = () => new Promise(resolve => { complete = resolve; });
  const waiting = dispatcher.dispatch(call(1, "checkValidity"));
  advance(24);
  dispatcher.markReady();
  advance(100);
  complete(false);
  assert.deepEqual(await waiting, reply(1, "ok", false));

  host.isConnected = false;
  assert.deepEqual(await dispatcher.dispatch(call(2, "setFocus")), reply(2, "notReady"));
  assert.deepEqual(calls, []);
});

test("rejects deferred methods, prototype names and invalid argument or result shapes", async () => {
  const { dispatcher, host, calls, timers } = fixture();
  for (const [name, args] of [
    ["getValidity", []], ["getInputElement", []], ["focus", []], ["constructor", []], ["toString", []],
    ["setFocus", [true]], ["setCustomValidity", []], ["setCustomValidity", [null]], ["setCustomValidity", ["a", "b"]],
  ]) {
    host[name] = () => { calls.push([name]); };
    assert.deepEqual(await dispatcher.dispatch(call(1, name, args)), reply(1, "error"));
  }
  assert.equal(timers.size, 0);
  dispatcher.markReady();
  host.checkValidity = async () => ({ element: host });
  host.select = async () => "unexpected void result";
  host.reportValidity = async () => { throw new Error("internal failure"); };
  host.setCustomValidity = () => { throw new Error("synchronous failure"); };
  for (const [name, args] of [
    ["checkValidity", []], ["select", []], ["reportValidity", []], ["setCustomValidity", ["message"]],
  ]) {
    assert.deepEqual(await dispatcher.dispatch(call(2, name, args)), reply(2, "error"));
  }
  assert.deepEqual(calls, []);
  assert.throws(() => createTextFieldMethodDispatcher(host, 0), RangeError);
  assert.throws(() => createTextFieldMethodDispatcher(host, 2_147_483_648), RangeError);
});

test("terminal startup failure reports each waiting call once and disarms it before returning", async () => {
  const { dispatcher, advance, calls, timers } = fixture();
  const waiting = [dispatcher.dispatch(call(1, "setFocus")), dispatcher.dispatch(call(2, "select"))];
  advance(10);
  assert.deepEqual(dispatcher.failReadiness(), [reply(1, "notReady"), reply(2, "notReady")]);
  assert.deepEqual(await Promise.all(waiting), [undefined, undefined]);
  assert.equal(timers.size, 0);
  assert.deepEqual(dispatcher.failReadiness(), []);
  dispatcher.markReady();
  advance(30);
  assert.deepEqual(await dispatcher.dispatch(call(3, "setFocus")), reply(3, "notReady"));
  assert.deepEqual(calls, []);
});

test("both waiting and active calls count toward the same capacity", async () => {
  const { dispatcher, host, calls, timers } = fixture();
  const completions = [];
  host.checkValidity = () => new Promise(resolve => completions.push(resolve));
  const waiting = Array.from({ length: 32 }, (_, i) => dispatcher.dispatch(call(i + 1, "checkValidity")));
  assert.deepEqual(await dispatcher.dispatch(call(33, "setFocus")), reply(33, "error"));
  assert.equal(timers.size, 32);
  dispatcher.markReady();
  assert.equal(timers.size, 0);
  assert.equal(completions.length, 32);
  assert.deepEqual(await dispatcher.dispatch(call(34, "setFocus")), reply(34, "error"));
  assert.deepEqual(calls, []);
  completions[0](true);
  assert.deepEqual(await waiting[0], reply(1, "ok", true));
  assert.deepEqual(await dispatcher.dispatch(call(35, "setFocus")), reply(35, "ok", null));
  dispatcher.release();
  assert.deepEqual(await Promise.all(waiting.slice(1)), Array(31).fill(undefined));
  for (const complete of completions.slice(1)) complete(false);
});
