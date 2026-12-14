import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { loadModules } from "./support/bundle.mjs";

const { bindShellOverlay } = await loadModules(["./client/src/shell-overlay.ts"]);
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function fixture(t) {
  const { window } = new JSDOM(`<button id="outside">Trigger</button>
    <awc-shell data-awc-kind="awc-dialog" data-awc-mode="shell"><awc-dialog><input></awc-dialog></awc-shell>`);
  t.after(() => window.close());
  const host = window.document.querySelector("awc-dialog");
  const trigger = window.document.querySelector("button");
  const closeEvent = () => host.dispatchEvent(new window.Event("mdClose"));
  return { host, trigger, closeEvent, window };
}

test("closing before the first show settles still produces exactly one exit callback", async t => {
  const { host, trigger } = fixture(t);
  const showing = deferred();
  const exit = deferred();
  const observed = [];
  Object.assign(host, {
    open: false,
    show: () => showing.promise,
    close: async () => { showing.resolve(); },
    whenClosed: () => exit.promise,
  });
  const session = bindShellOverlay(host, {
    ceilingMs: 1000,
    onNativeClose: () => observed.push("closing"),
    onClosed: () => observed.push("closed"),
  });
  t.after(session.release);
  const pending = session.open(trigger);
  assert.equal(session.close(), true);
  assert.equal(await pending, false);
  assert.equal(await session.open(trigger), false);
  assert.deepEqual(observed, []);
  exit.resolve();
  await setImmediate();
  assert.deepEqual(observed, ["closed"]);
});

test("releasing suppresses stale callbacks and fences reuse until the Core exit completes", async t => {
  const { host, trigger, closeEvent, window } = fixture(t);
  const exit = deferred();
  const observed = [];
  let opens = 0;
  Object.assign(host, {
    open: false,
    show: async () => { opens++; host.open = true; },
    close: async () => { host.open = false; closeEvent(); },
    whenClosed: () => exit.promise,
  });
  const old = bindShellOverlay(host, {
    ceilingMs: 1000,
    allowDismiss: () => false,
    onNativeClose: () => observed.push("old closing"),
    onClosed: () => observed.push("old closed"),
  });
  assert.equal(await old.open(trigger), true);
  const vetoed = new window.Event("mdCancel", { cancelable: true });
  assert.equal(host.dispatchEvent(vetoed), false);
  old.release();

  const replacement = bindShellOverlay(host, { ceilingMs: 1000 });
  t.after(replacement.release);
  assert.equal(host.dispatchEvent(new window.Event("mdCancel", { cancelable: true })), true);
  assert.equal(await replacement.open(trigger), false);
  assert.equal(opens, 1);
  exit.resolve();
  await setImmediate();
  host.whenClosed = () => new Promise(() => {});
  assert.equal(await replacement.open(trigger), true);
  assert.equal(opens, 2);
  assert.deepEqual(observed, []);
});

test("an unacknowledged close hits the ceiling without claiming cleanup is safe", async t => {
  const { host, trigger } = fixture(t);
  const exit = deferred();
  const failure = deferred();
  let closed = 0;
  let closes = 0;
  Object.assign(host, {
    open: false,
    show: async () => { host.open = true; },
    close: async () => { closes++; host.open = false; },
    whenClosed: () => exit.promise,
  });
  const session = bindShellOverlay(host, {
    ceilingMs: 35, onFailure: failure.resolve, onClosed: () => closed++,
  });
  t.after(session.release);
  assert.equal(await session.open(trigger), true);
  assert.equal(session.close(), true);
  await failure.promise;
  assert.equal(closes, 2);
  assert.equal(closed, 0);
  assert.equal(await session.open(trigger), false);
  exit.resolve();
  await setImmediate();
  assert.equal(closed, 0);
});

test("an opening that hangs is abandoned, and a detached host never restores focus", async t => {
  const { host, trigger, window } = fixture(t);
  const opening = deferred();
  const failure = deferred();
  let closed = 0;
  Object.assign(host, {
    open: false,
    show: () => opening.promise,
    close: async () => {},
    whenClosed: async () => {},
  });
  const first = bindShellOverlay(host, {
    ceilingMs: 35, onFailure: failure.resolve, onClosed: () => closed++,
  });
  assert.equal(await first.open(trigger), false);
  await failure.promise;
  first.release();

  const exit = deferred();
  host.show = async () => { host.open = true; };
  host.whenClosed = () => exit.promise;
  const second = bindShellOverlay(host, { ceilingMs: 1000, onClosed: () => closed++ });
  assert.equal(await second.open(trigger), true);
  host.querySelector("input").focus();
  host.parentElement.remove();
  second.release();
  opening.resolve();
  exit.resolve();
  await setImmediate();
  assert.equal(closed, 0);
  assert.equal(window.document.activeElement, window.document.body);
});

test("an inert Shell cannot start a modal even when its method dispatcher is ready", async t => {
  const { host, trigger } = fixture(t);
  let opens = 0;
  Object.assign(host, {
    open: false,
    show: async () => { opens++; },
    close: async () => {},
    whenClosed: async () => {},
  });
  const session = bindShellOverlay(host, { ceilingMs: 1000 });
  t.after(session.release);
  host.parentElement.setAttribute("inert", "");
  assert.equal(await session.open(trigger), false);
  assert.equal(opens, 0);
});

test("focus returns to the recorded trigger at native completion when Core leaves focus inside", async t => {
  const { host, trigger, closeEvent } = fixture(t);
  const input = host.querySelector("input");
  const exit = deferred();
  const events = [];
  Object.assign(host, {
    open: false,
    show: async () => { host.open = true; input.focus(); },
    close: async () => { host.open = false; closeEvent(); },
    whenClosed: () => exit.promise,
  });
  const session = bindShellOverlay(host, {
    ceilingMs: 1000,
    onNativeClose: () => events.push(host.ownerDocument.activeElement),
    onClosed: () => events.push(host.ownerDocument.activeElement),
  });
  t.after(session.release);
  trigger.focus();
  assert.equal(await session.open(), true);
  assert.equal(session.close(), true);
  assert.deepEqual(events, [input]);
  exit.resolve();
  await setImmediate();
  assert.deepEqual(events, [input, trigger]);
});
