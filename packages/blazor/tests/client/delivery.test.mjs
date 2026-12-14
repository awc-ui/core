import assert from "node:assert/strict";
import { test } from "node:test";
import { loadModules, loadProtocol, readFixture } from "./support/bundle.mjs";

// Story 1.15 (AD-6, FR-21, FR-64): the script's delivery queue over the channel
// registry. One test per script row of the spec's matrix, plus the module
// surface's own rules. The endpoints are fakes whose calls stay pending until
// a test settles them; no timers.
const { createDelivery, diagnostics, messageSize, serialize, MESSAGE_LIMIT_BYTES, RUNTIMES, UNKNOWN_TAG } = await loadProtocol();

const A = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const B = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const C = "cccccccccccccccccccccccccccccccc";

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

// Stands in for a channel's DotNetObjectReference.
function fakeDotNet() {
  const calls = [];
  return {
    calls,
    invokeMethodAsync(identifier, ...args) {
      assert.equal(identifier, "Receive");
      const pending = deferred();
      calls.push({ args, ...pending });
      return pending.promise;
    },
  };
}

// Lets every settled call run its continuations. Microtasks only.
async function flush() {
  for (let index = 0; index < 20; index++) await null;
}

const restoreRetained = (delivery, id, connection) => delivery.prepareReconnect(id, connection)?.() ?? Promise.resolve(false);
const body = (call) => JSON.parse(call.args[0]);
const sendsOf = (endpoint) => endpoint.calls.filter((call) => body(call).type !== "diagnostic");
const reportsOf = (endpoint) => endpoint.calls.map(body).filter((message) => message.type === "diagnostic");
const connected = (verbosity = "warning") => JSON.stringify({ type: "connected", stateVersion: 1, environment: "Development", verbosity });
const outcome = (stateVersion, sequence, kind = "accepted") => JSON.stringify({ type: "outcome", stateVersion, sequence, kind });
const label = (call) => {
  const message = body(call);
  return message.type === "edit" ? message.value : message.name;
};

function harness(options = {}) {
  const messages = [];
  const lines = [];
  const output = {
    error: (text) => lines.push(["error", text]),
    warn: (text) => lines.push(["warn", text]),
    info: (text) => lines.push(["info", text]),
    debug: (text) => lines.push(["debug", text]),
  };
  const delivery = createDelivery({ onMessage: (message, controlId) => messages.push({ message, controlId }), console: output, ...options });
  let next = 0;
  const connect = (controlId, runtime = "server", verbosity = "warning") => {
    const endpoint = fakeDotNet();
    const connectionId = (++next).toString(16).padStart(32, "0");
    delivery.module.connect(controlId, connectionId, endpoint, connected(verbosity), runtime);
    return { endpoint, connectionId };
  };
  return { delivery, messages, lines, connect };
}

test("abandoning transport releases the queue and explicit retry keeps the original sequence", async () => {
  const timers = new Map();
  const stopped = [];
  let timer = 0;
  const { delivery, connect, messages } = harness({
    onEditStopped: (...args) => stopped.push(args),
    transportDeadline: {
      milliseconds: 1_000,
      set(callback) { timers.set(++timer, callback); return timer; },
      clear(id) { timers.delete(id); },
    },
  });
  const first = connect(A);
  const other = connect(B);
  delivery.edit(A, "draft");
  const later = delivery.command(B, "continue", null);
  assert.equal(sendsOf(other.endpoint).length, 0);
  timers.get(1)();
  await flush();
  assert.deepEqual(stopped, [[A, first.connectionId]]);
  assert.equal(delivery.pendingEdit(A).sequence, 1);
  const continued = sendsOf(other.endpoint)[0];
  assert.equal(body(continued).name, "continue");
  continued.resolve(null);
  await later;
  first.endpoint.calls[0].resolve(outcome(99, 1));
  await flush();
  assert.ok(!messages.some(entry => entry.message.type === "outcome"));

  const retry = delivery.retryEdit(A, first.connectionId);
  const request = sendsOf(first.endpoint)[1];
  assert.deepEqual(body(request), { ...body(first.endpoint.calls[0]), intent: "retry" });
  request.resolve(outcome(100, 1));
  assert.equal(await retry, true);
  assert.equal(delivery.takeCurrentEdit(A, messages.at(-1).message).value, "draft");
  assert.equal(delivery.pendingEdit(A), undefined);
  delivery.edit(A, "new");
  assert.equal(body(sendsOf(first.endpoint).at(-1)).sequence, 2);
});

test("Coalescing: 50 Edits while the first reply is pending are 2 deliveries, never 2 in flight", async () => {
  const { delivery, connect } = harness();
  const { endpoint } = connect(A);
  for (let index = 1; index <= 50; index++) delivery.edit(A, `v${index}`);
  assert.equal(endpoint.calls.length, 1, "the first is sent at once");
  assert.deepEqual(body(endpoint.calls[0]), { type: "edit", controlId: A, bindingGeneration: 0, baseRevision: 0, sequence: 1, value: "v1" });
  await flush();
  assert.equal(endpoint.calls.length, 1, "the other 49 are held until the reply");

  endpoint.calls[0].resolve(outcome(2, 1));
  await flush();
  assert.equal(endpoint.calls.length, 2);
  assert.deepEqual(body(endpoint.calls[1]), { type: "edit", controlId: A, bindingGeneration: 0, baseRevision: 0, sequence: 50, value: "v50" });
  endpoint.calls[1].resolve(null);
  await flush();
  assert.equal(endpoint.calls.length, 2, "nothing else was held");
});

test("Coalescing: a newer Edit never crosses another control's queued command", async () => {
  const { delivery, connect } = harness();
  const a = connect(A).endpoint;
  const b = connect(B).endpoint;
  delivery.edit(B, "b1");
  delivery.edit(B, "b2"); // held
  const command = delivery.command(A, "k", null);
  delivery.edit(B, "b3"); // after A's command: may not replace b2
  await flush();
  assert.deepEqual([b.calls.map(label), a.calls.length], [["b1"], 0]);
  b.calls[0].resolve(null);
  await flush();
  assert.deepEqual([b.calls.map(label), a.calls.length], [["b1", "b2"], 0], "b2, not b3, goes next; the command waits for it");
  b.calls[1].resolve(null);
  await flush();
  assert.deepEqual([b.calls.map(label), a.calls.map(label)], [["b1", "b2"], ["k"]], "then A's command; b3 waits for it");
  a.calls[0].resolve(null);
  await flush();
  assert.deepEqual(b.calls.map(label), ["b1", "b2", "b3"]);
  assert.equal(await command, "delivered");
});

test("Slot release: the slot frees when the reply is applied, ignored as stale, or null", async () => {
  const { delivery, messages, connect } = harness();
  const { endpoint } = connect(A);
  delivery.edit(A, "a");
  delivery.edit(A, "ab");
  endpoint.calls[0].resolve(outcome(2, 1));
  await flush();
  assert.equal(messages.at(-1).message.type, "outcome", "an applied reply goes to onMessage");
  assert.equal(endpoint.calls.length, 2);

  delivery.edit(A, "abc");
  endpoint.calls[1].resolve(outcome(2, 2)); // at the gate: ignored as stale
  await flush();
  assert.equal(endpoint.calls.length, 3);

  delivery.edit(A, "abcd");
  endpoint.calls[2].resolve(null);
  await flush();
  assert.deepEqual(endpoint.calls.map(label), ["a", "ab", "abc", "abcd"]);
});

test("Flush: a command waits until the Edits of its runtime before it are sent and answered, never for another runtime", async () => {
  const { delivery, connect } = harness();
  const a = connect(A).endpoint;
  const b = connect(B).endpoint;
  const c = connect(C, "webAssembly").endpoint;
  delivery.edit(A, "a1");
  delivery.edit(A, "a2"); // held behind a1
  delivery.edit(B, "b1");
  delivery.edit(C, "c1");
  const result = delivery.command(A, "mdChange", { detail: "a2" });
  await flush();
  assert.deepEqual([a.calls.length, b.calls.length, c.calls.length], [1, 1, 1]);

  a.calls[0].resolve(null);
  await flush();
  assert.equal(label(a.calls[1]), "a2", "A's held Edit goes before the command");
  b.calls[0].resolve(null);
  await flush();
  assert.equal(a.calls.length, 2, "the command still waits for a2's reply");
  a.calls[1].resolve(null);
  await flush();
  assert.equal(a.calls.length, 3);
  assert.deepEqual(body(a.calls[2]), { type: "command", name: "mdChange", payload: { detail: "a2" } });
  assert.equal(c.calls.length, 1, "C's Edit is still in flight: neither flushed nor waited for");
  a.calls[2].resolve(null);
  assert.equal(await result, "delivered");
  assert.equal(a.calls.length + b.calls.length, 4, "the command was sent once");

  // A command on C waits only for C's runtime.
  const onC = delivery.command(C, "mdChange", { detail: "c1" });
  await flush();
  assert.equal(c.calls.length, 1);
  c.calls[0].resolve(null);
  await flush();
  assert.equal(body(c.calls[1]).type, "command");
  c.calls[1].resolve(null);
  assert.equal(await onC, "delivered");
});

test("Order: Edit, command, Edit, command go out in that order, and an Edit never replaces one across a command", async () => {
  const { delivery, connect } = harness();
  const { endpoint } = connect(A);
  delivery.edit(A, "e1");
  const k1 = delivery.command(A, "k1", null);
  delivery.edit(A, "e2");
  const k2 = delivery.command(A, "k2", null);
  for (let index = 0; index < 4; index++) {
    await flush();
    assert.equal(endpoint.calls.length, index + 1, "one send at a time");
    endpoint.calls[index].resolve(null);
  }
  await flush();
  assert.deepEqual(endpoint.calls.map(label), ["e1", "k1", "e2", "k2"]);
  assert.deepEqual(await Promise.all([k1, k2]), ["delivered", "delivered"]);

  // e1 is held behind e0, then k1 is queued: e2 cannot replace e1, but e3 replaces e2.
  const other = harness();
  const second = other.connect(A).endpoint;
  other.delivery.edit(A, "e0");
  other.delivery.edit(A, "e1");
  other.delivery.command(A, "k1", null);
  other.delivery.edit(A, "e2");
  other.delivery.edit(A, "e3");
  for (let index = 0; index < 4; index++) {
    await flush();
    second.calls[index].resolve(null);
  }
  await flush();
  assert.deepEqual(second.calls.map(label), ["e0", "e1", "k1", "e3"]);
  assert.deepEqual(second.calls.map((call) => body(call).sequence ?? "-"), [1, 2, "-", 4]);
});

test("Order: 50 rapid commands are 50 sends, each once and in order", async () => {
  const { delivery, connect } = harness();
  const { endpoint } = connect(A);
  const results = Array.from({ length: 50 }, (_, index) => delivery.notify(A, "mdValidityChange", { detail: index }));
  for (let index = 0; index < 50; index++) {
    await flush();
    assert.equal(endpoint.calls.length, index + 1);
    endpoint.calls[index].resolve(null);
  }
  assert.deepEqual(await Promise.all(results), Array(50).fill("delivered"));
  assert.deepEqual(endpoint.calls.map((call) => body(call).payload.detail), Array.from({ length: 50 }, (_, index) => index));
  assert.ok(endpoint.calls.every((call) => body(call).type === "notification"));
});

test("Oversize: on Server a message over the limit is not sent, and MessageTooLarge names the tag once per control until one fits", async () => {
  assert.equal(MESSAGE_LIMIT_BYTES, 31744);
  const { delivery, lines, connect } = harness();
  const { endpoint } = connect(A);
  const field = delivery.sink(A, "awc-text-field");
  const big = "x".repeat(MESSAGE_LIMIT_BYTES);
  const edit = { type: "edit", controlId: A, bindingGeneration: 0, baseRevision: 0, sequence: 1, value: big };
  field.edit(big);
  assert.equal(endpoint.calls.length, 1);
  assert.deepEqual(body(endpoint.calls[0]),
    { type: "diagnostic", id: diagnostics.messageTooLarge.id, args: ["edit", "awc-text-field", String(messageSize(serialize(edit))), "31744"] });
  assert.equal(lines.length, 1, "written to the console at level error");
  assert.equal(lines[0][0], "error");

  field.edit(`${big}y`);
  assert.equal(await field.command("mdChange", { detail: big }), "dropped");
  assert.equal(endpoint.calls.length, 1, "the slot stayed free, nothing oversized was sent, and nothing more was reported");

  delivery.edit(A, "small");
  assert.equal(label(endpoint.calls[1]), "small", "a fitting Edit is sent at once");
  endpoint.calls[1].resolve(null);
  await flush();
  assert.equal(await delivery.command(A, "mdChange", { detail: big }), "dropped");
  assert.deepEqual(body(endpoint.calls[2]).args.slice(0, 2), ["command", UNKNOWN_TAG], "reported again after a message fit; without a sink the tag is the Shell");
  assert.equal(endpoint.calls.length, 3);

  // Each control has its own report.
  const other = connect(B).endpoint;
  delivery.edit(B, big);
  assert.equal(body(other.calls[0]).type, "diagnostic");

  // WebAssembly has no SignalR hop, so no limit.
  const wasm = connect(C, "webAssembly").endpoint;
  delivery.edit(C, big);
  assert.deepEqual(wasm.calls.map((call) => body(call).type), ["edit"]);
});

test("Oversize: the size is the UTF-8 length of the JSON argument list, and the limit is inclusive", async () => {
  for (const json of ['{"a":"b"}', '{"a":"é\\"\\\\"}', '{"a":"\u{1F600}€"}', '{"a":"\\ud800"}']) {
    assert.equal(messageSize(json), Buffer.byteLength(JSON.stringify([json]), "utf8"), json);
  }
  const command = { type: "command", name: "k", payload: null };
  const size = messageSize(serialize(command));
  const fits = harness({ limitBytes: size });
  const atLimit = fits.connect(A).endpoint;
  const sent = fits.delivery.command(A, "k", null);
  assert.equal(atLimit.calls.length, 1);
  atLimit.calls[0].resolve(null);
  assert.equal(await sent, "delivered");

  const over = harness({ limitBytes: size - 1 });
  const rejected = over.connect(A).endpoint;
  assert.equal(await over.delivery.command(A, "k", null), "dropped");
  assert.equal(rejected.calls.length, 0, "the report itself is over this limit, so it is dropped quietly");
  assert.throws(() => createDelivery({ onMessage() {}, limitBytes: 0 }), TypeError);
});

test("Transport failure: a rejected interop call stops only its control, keeps its latest Edit, drops its commands, and reports ControlStopped", async () => {
  const { delivery, connect } = harness();
  const a = connect(A).endpoint;
  const b = connect(B).endpoint;
  delivery.edit(A, "a1");
  delivery.edit(A, "a2"); // held
  const queued = delivery.command(A, "k", null);
  delivery.edit(B, "b1"); // behind A's command
  await flush();
  assert.equal(b.calls.length, 0);

  a.calls[0].reject(new Error("circuit gone"));
  await flush();
  assert.equal(await queued, "dropped");
  assert.deepEqual(sendsOf(b).map(label), ["b1"], "A never holds back B");
  assert.deepEqual(reportsOf(b), [{ type: "diagnostic", id: diagnostics.controlStopped.id, args: [UNKNOWN_TAG, "edit"] }],
    "reported once, through a usable channel of the same runtime");
  assert.deepEqual(delivery.pendingEdit(A), { type: "edit", controlId: A, bindingGeneration: 0, baseRevision: 0, sequence: 2, value: "a2" });
  assert.equal(delivery.pendingEdit(B), undefined);

  delivery.edit(A, "a3");
  assert.equal(delivery.pendingEdit(A).value, "a3", "an Edit for a stopped control replaces the retained one");
  assert.equal(await delivery.command(A, "k2", null), "dropped");
  assert.equal(a.calls.length, 1, "a stopped control sends nothing");

  // A replacing connect starts the control clean.
  const fresh = connect(A).endpoint;
  assert.equal(delivery.pendingEdit(A), undefined);
  delivery.edit(A, "a4");
  assert.deepEqual(body(fresh.calls[0]), { type: "edit", controlId: A, bindingGeneration: 0, baseRevision: 0, sequence: 4, value: "a4" });

  // A command whose own interop call fails resolves "dropped" and stops its control.
  fresh.calls[0].resolve(null);
  sendsOf(b)[0].resolve(null);
  await flush();
  const failing = delivery.command(B, "k", null);
  delivery.edit(B, "b2");
  sendsOf(b)[1].reject(new Error("circuit gone"));
  assert.equal(await failing, "dropped");
  assert.equal(delivery.pendingEdit(B).value, "b2");
  await flush();
  assert.deepEqual(reportsOf(fresh).map((report) => report.args), [[UNKNOWN_TAG, "command"]]);
});

test("a fresh command recovers only its opted-in route without replaying abandoned actions", async () => {
  const { createRuntimeDelivery } = await loadModules(["./client/src/runtime-delivery.ts"]);
  const bind = createRuntimeDelivery(undefined);
  const delivery = bind({ onMessage() {}, canRecoverCommands: (id, connection) => id === A && connection === A });
  const unrelated = bind({ onMessage() {} });
  const endpoint = fakeDotNet();
  const sibling = fakeDotNet();
  delivery.module.connect(A, A, endpoint, connected(), "server");
  unrelated.module.connect(B, B, sibling, connected(), "server");
  const interrupted = delivery.command(A, "first", null);
  const abandoned = delivery.command(A, "queued", null);
  sendsOf(endpoint)[0].reject(new Error("circuit unavailable"));
  assert.equal(await interrupted, "dropped");
  assert.equal(await abandoned, "dropped");

  assert.equal(await delivery.notify(A, "passive", null), "dropped");
  const fresh = delivery.command(A, "fresh", null);
  assert.deepEqual(sendsOf(endpoint).map(label), ["first", "fresh"]);
  sendsOf(endpoint)[1].resolve(null);
  assert.equal(await fresh, "delivered");
  assert.deepEqual(reportsOf(sibling).map(report => report.args), [[UNKNOWN_TAG, "command"]]);

  const siblingInterrupted = unrelated.command(B, "sibling", null);
  sendsOf(sibling)[0].reject(new Error("circuit unavailable"));
  assert.equal(await siblingInterrupted, "dropped");
  assert.equal(await unrelated.command(B, "not-opted-in", null), "dropped");
  assert.deepEqual(sendsOf(sibling).map(label), ["sibling"]);
});

test("a confirmed new snapshot lets an opted-in command bypass only its abandoned older actions", async () => {
  const { createRuntimeDelivery } = await loadModules(["./client/src/runtime-delivery.ts"]);
  const bind = createRuntimeDelivery(undefined);
  const optedIn = bind({ onMessage() {}, canRecoverCommands: () => true });
  const unrelated = bind({ onMessage() {} });
  const endpoint = fakeDotNet();
  const sibling = fakeDotNet();
  optedIn.module.connect(A, A, endpoint, connected(), "server");
  unrelated.module.connect(B, B, sibling, connected(), "server");
  const lost = optedIn.command(A, "lost-reply", null);
  const stale = optedIn.command(A, "older-queued", null);
  const siblingCommand = unrelated.command(B, "sibling", null);
  assert.deepEqual(sendsOf(endpoint).map(label), ["lost-reply"]);
  assert.deepEqual(sendsOf(sibling), []);
  const snapshot = { type: "snapshot", generation: 0, revision: 0, stateVersion: 2, presentation: {} };
  assert.equal(optedIn.module.receive(A, A, snapshot), "applied");
  const next = optedIn.command(A, "fresh", null);
  assert.equal(await lost, "unknown");
  assert.equal(await stale, "dropped");
  assert.deepEqual(sendsOf(sibling).map(label), ["sibling"]);
  sendsOf(endpoint)[0].reject(new Error("Late failure"));
  sendsOf(sibling)[0].resolve(null);
  assert.equal(await siblingCommand, "delivered");
  await flush();
  assert.deepEqual(sendsOf(endpoint).map(label), ["lost-reply", "fresh"]);
  sendsOf(endpoint)[1].resolve(null);
  assert.equal(await next, "delivered");
});

test("the admitted Edit survives a missing terminal response only while it is current", async () => {
  const outstanding = [];
  const { delivery, connect } = harness({
    onEditAdmitted: (id, connectionId, isCurrent) => outstanding.push({ id, connectionId, isCurrent }),
  });
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "first");
  sendsOf(endpoint)[0].resolve(null);
  await flush();
  const [first] = outstanding;
  assert.equal(first.connectionId, connectionId);
  assert.equal(first.isCurrent(), true);
  delivery.edit(A, "newer");
  assert.equal(first.isCurrent(), false);
  sendsOf(endpoint)[1].resolve(null);
  await flush();
  assert.equal(outstanding[1].isCurrent(), true);
  delivery.module.disconnect(A, connectionId);
  assert.equal(outstanding[1].isCurrent(), false);
});

test("an ignored older outcome still starts reconciliation for its edit", async () => {
  const outstanding = [];
  const { delivery, connect } = harness({
    onEditAdmitted: (_, __, isCurrent) => outstanding.push(isCurrent),
  });
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "accepted before the presentation");
  delivery.module.receive(A, connectionId, JSON.stringify({
    type: "snapshot", stateVersion: 3, generation: 0, revision: 0, presentation: {},
  }));
  sendsOf(endpoint)[0].resolve(outcome(2, 1));
  await flush();
  assert.equal(outstanding.length, 1);
  assert.equal(outstanding[0](), true);
});

test("ordered edits preserve each action and act as barriers for other controls", async () => {
  const { delivery, connect } = harness();
  const { endpoint: text } = connect(A);
  const { endpoint: checkbox } = connect(B);
  const toggle = delivery.sink(B, "awc-checkbox");
  delivery.edit(A, "first");
  toggle.edit(1, { coalesce: false });
  toggle.edit(0, { coalesce: false });
  toggle.edit(1, { coalesce: false });
  delivery.edit(A, "last");
  assert.deepEqual(sendsOf(text).map(label), ["first"]);
  assert.equal(sendsOf(checkbox).length, 0);
  sendsOf(text)[0].resolve(outcome(2, 1));
  await flush();

  for (const [index, value] of [1, 0, 1].entries()) {
    const sent = sendsOf(checkbox);
    assert.equal(sent.length, index + 1);
    assert.equal(body(sent[index]).value, value);
    assert.equal(sendsOf(text).length, 1);
    sent[index].resolve(outcome(index + 2, index + 1));
    await flush();
  }
  assert.deepEqual(sendsOf(text).map(label), ["first", "last"]);
  sendsOf(text)[1].resolve(outcome(3, 2));
});

for (const late of ["resolve", "reject"]) {
  test(`retained reconciliation preserves a queued edit when an interrupted notification later ${late}s`, async () => {
    const { delivery, connect } = harness();
    const { endpoint, connectionId } = connect(A);
    delivery.edit(A, "Initialx");
    sendsOf(endpoint)[0].resolve(null);
    await flush();
    const notification = delivery.notify(A, "mdSearch", { detail: "Initialx" });
    const interrupted = sendsOf(endpoint)[1];
    const retry = restoreRetained(delivery, A, connectionId);
    const reconciliation = sendsOf(endpoint)[2];
    assert.deepEqual(body(reconciliation), { ...body(sendsOf(endpoint)[0]), intent: "retry" });

    delivery.edit(A, "INITIALXy");
    assert.equal(sendsOf(endpoint).length, 3, "the fresh edit waits for confirmed recovery");
    reconciliation.resolve(null);
    assert.equal(await retry, true);
    await flush();
    assert.equal(sendsOf(endpoint).length, 4, "the interrupted callback cannot block the fresh edit");
    assert.equal(await notification, "unknown", "the callback may have run and must not be replayed");
    const fresh = sendsOf(endpoint)[3];
    assert.equal(body(fresh).sequence, 2);
    assert.equal(body(fresh).value, "INITIALXy");
    assert.equal(delivery.takeCurrentEdit(A, JSON.parse(outcome(2, 1))), undefined);
    assert.equal(delivery.currentEdit(A, connectionId).value, "INITIALXy");

    interrupted[late](late === "resolve" ? null : new Error("late lost callback"));
    await flush();
    assert.equal(sendsOf(endpoint).length, 4, "a late completion neither replays the callback nor resends the edit");
    fresh.resolve(outcome(3, 2));
    await flush();
    delivery.edit(A, "next");
    assert.equal(body(sendsOf(endpoint)[4]).sequence, 3, "a late failure cannot stop the recovered control");
  });
}

test("failed retained reconciliation leaves the callback and newer draft queued", async () => {
  const { delivery, connect } = harness();
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "first");
  sendsOf(endpoint)[0].resolve(null);
  await flush();
  const notification = delivery.notify(A, "mdSearch", null);
  const retry = restoreRetained(delivery, A, connectionId);
  delivery.edit(A, "newer");
  sendsOf(endpoint)[2].reject(new Error("still disconnected"));
  await assert.rejects(retry);
  await flush();
  assert.equal(sendsOf(endpoint).length, 3);
  assert.equal(delivery.currentEdit(A, connectionId).value, "newer");
  sendsOf(endpoint)[1].resolve(null);
  assert.equal(await notification, "delivered");
  await flush();
  assert.equal(body(sendsOf(endpoint)[3]).value, "newer");
});

test("retained edit reconciliation does not retire another control's callback", async () => {
  const { delivery, connect } = harness();
  const { endpoint, connectionId } = connect(A);
  const sibling = connect(B).endpoint;
  delivery.edit(A, "first");
  sendsOf(endpoint)[0].resolve(null);
  await flush();
  const notification = delivery.notify(B, "other", null);
  const retry = restoreRetained(delivery, A, connectionId);
  sendsOf(endpoint)[1].resolve(null);
  assert.equal(await retry, true);
  delivery.edit(A, "newer");
  await flush();
  assert.equal(sendsOf(endpoint).length, 2);
  sendsOf(sibling)[0].resolve(null);
  assert.equal(await notification, "delivered");
  await flush();
  assert.equal(body(sendsOf(endpoint)[2]).value, "newer");
});

for (const late of ["resolve", "reject"]) {
  test(`confirmed retained restoration releases an accepted edit's notification before its late ${late}`, async () => {
    const { delivery, connect } = harness();
    const { endpoint, connectionId } = connect(A);
    delivery.edit(A, "accepted");
    sendsOf(endpoint)[0].resolve(outcome(2, 1));
    await flush();
    assert.equal(delivery.takeCurrentEdit(A, JSON.parse(outcome(2, 1))).value, "accepted");
    assert.equal(delivery.currentEdit(A, connectionId), undefined);
    const notification = delivery.notify(A, "mdInput", { detail: "accepted" });
    const interrupted = sendsOf(endpoint)[1];
    const queued = delivery.notify(A, "mdSearch", { detail: "accepted" });

    assert.equal(await delivery.retryEdit(A, connectionId), false, "ordinary Retry is not restoration confirmation");
    assert.equal(sendsOf(endpoint).length, 2);
    const restore = delivery.prepareReconnect(A, connectionId);
    assert.equal(await restore(), true);
    assert.equal(await restore(), false, "duplicate confirmation cannot retire the next callback");
    assert.equal(await notification, "unknown");
    assert.deepEqual(sendsOf(endpoint).map(label), ["accepted", "mdInput", "mdSearch"], "neither the accepted edit nor its callback is replayed");
    delivery.edit(A, "acceptedx");
    interrupted[late](late === "resolve" ? null : new Error("late lost callback"));
    await flush();
    assert.equal(sendsOf(endpoint).length, 3, "the newly started callback still owns its queue slot");
    sendsOf(endpoint)[2].resolve(null);
    assert.equal(await queued, "delivered");
    await flush();
    const fresh = sendsOf(endpoint)[3];
    assert.equal(body(fresh).sequence, 2);
    assert.equal(body(fresh).value, "acceptedx");
    fresh.resolve(outcome(3, 2));
    await flush();
    delivery.edit(A, "acceptedxy");
    assert.equal(body(sendsOf(endpoint)[4]).sequence, 3);
  });
}

for (const changed of ["generation", "revision"]) {
  test(`retained restoration does not retire an accepted edit's notification after ${changed} replacement`, async () => {
    const { delivery, connect } = harness();
    const { endpoint, connectionId } = connect(A);
    delivery.edit(A, "accepted");
    sendsOf(endpoint)[0].resolve(outcome(2, 1));
    await flush();
    delivery.takeCurrentEdit(A, JSON.parse(outcome(2, 1)));
    const notification = delivery.notify(A, "mdInput", null);
    const restore = delivery.prepareReconnect(A, connectionId);
    delivery.module.receive(A, connectionId, serialize({
      type: "snapshot", stateVersion: 3, generation: 0, revision: 0, [changed]: 1, presentation: {},
    }));
    assert.equal(await restore(), false);
    assert.equal(sendsOf(endpoint).length, 2);
    sendsOf(endpoint)[1].resolve(null);
    assert.equal(await notification, "delivered");
    delivery.edit(A, "new binding");
    assert.equal(body(sendsOf(endpoint)[2])[changed === "generation" ? "bindingGeneration" : "baseRevision"], 1);
  });
}

test("accepted edit restoration is scoped to the current Server connection and its own notification", async () => {
  const { delivery, connect } = harness();
  const { endpoint, connectionId } = connect(A);
  const sibling = connect(B).endpoint;
  delivery.edit(A, "accepted");
  sendsOf(endpoint)[0].resolve(outcome(2, 1));
  await flush();
  delivery.takeCurrentEdit(A, JSON.parse(outcome(2, 1)));
  const siblingNotification = delivery.notify(B, "other", null);
  assert.equal(await restoreRetained(delivery, A, connectionId), false);
  sendsOf(sibling)[0].resolve(null);
  assert.equal(await siblingNotification, "delivered");
  const ownNotification = delivery.notify(A, "mdInput", null);
  assert.equal(await restoreRetained(delivery, A, C), false);
  sendsOf(endpoint)[1].resolve(null);
  assert.equal(await ownNotification, "delivered");

  const wasm = connect(C, "webAssembly");
  delivery.edit(C, "accepted");
  sendsOf(wasm.endpoint)[0].resolve(outcome(2, 1));
  await flush();
  delivery.takeCurrentEdit(C, JSON.parse(outcome(2, 1)));
  const wasmNotification = delivery.notify(C, "mdInput", null);
  assert.equal(await restoreRetained(delivery, C, wasm.connectionId), false);
  sendsOf(wasm.endpoint)[1].resolve(null);
  assert.equal(await wasmNotification, "delivered");
});

test("accepted edit restoration leaves commands with unknown business completion alone", async () => {
  const { delivery, connect } = harness();
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "accepted");
  sendsOf(endpoint)[0].resolve(outcome(2, 1));
  await flush();
  delivery.takeCurrentEdit(A, JSON.parse(outcome(2, 1)));
  const command = delivery.command(A, "save", null);
  assert.equal(await restoreRetained(delivery, A, connectionId), false);
  sendsOf(endpoint)[1].resolve(null);
  assert.equal(await command, "delivered");
});

test("retained reconciliation cannot retire a replacement connection's notification", async () => {
  const { delivery, connect } = harness();
  const first = connect(A);
  delivery.edit(A, "pending");
  sendsOf(first.endpoint)[0].resolve(null);
  await flush();
  const interrupted = delivery.notify(A, "mdInput", null);
  const retry = restoreRetained(delivery, A, first.connectionId);
  const next = connect(A);
  assert.equal(await interrupted, "unknown");
  const replacement = delivery.notify(A, "replacement", null);
  sendsOf(first.endpoint)[2].resolve(null);
  assert.equal(await retry, false);
  sendsOf(next.endpoint)[0].resolve(null);
  assert.equal(await replacement, "delivered");
});

test("retained reconciliation cannot retire a newly started callback while its response is pending", async () => {
  const { delivery, connect } = harness();
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "pending");
  sendsOf(endpoint)[0].resolve(null);
  await flush();
  const first = delivery.notify(A, "mdInput", null);
  const retry = restoreRetained(delivery, A, connectionId);
  sendsOf(endpoint)[1].resolve(null);
  assert.equal(await first, "delivered");
  const replacement = delivery.notify(A, "new callback", null);
  sendsOf(endpoint)[2].resolve(null);
  assert.equal(await retry, true);
  delivery.edit(A, "newer");
  assert.equal(sendsOf(endpoint).length, 4);
  sendsOf(endpoint)[3].resolve(null);
  assert.equal(await replacement, "delivered");
  await flush();
  assert.equal(body(sendsOf(endpoint)[4]).value, "newer");
});

test("retry never races the live initial send of a newer edit", async () => {
  const { delivery, connect } = harness();
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "previous");
  sendsOf(endpoint)[0].resolve(null);
  await flush();

  delivery.edit(A, "current");
  const retried = delivery.retryEdit(A, connectionId);
  assert.equal(sendsOf(endpoint).length, 2);
  assert.equal(await retried, false);
  sendsOf(endpoint)[1].resolve(outcome(2, 2));
  await flush();
  assert.equal(delivery.takeCurrentEdit(A, JSON.parse(outcome(2, 2))).value, "current");
});

test("late rejection after an authoritative reset cannot stop the new revision", async () => {
  const notices = [];
  const { delivery, connect } = harness({
    onEditStopped: (...args) => notices.push(args),
    onMessage(message, id) {
      if (message.type === "value" && message.directive === "apply") delivery.forgetCurrentEdit(id);
    },
  });
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "late");
  delivery.edit(A, "queued before reset");
  delivery.module.receive(A, connectionId, serialize({
    type: "value", stateVersion: 3, generation: 0, revision: 1, value: "reset", directive: "apply",
  }));
  delivery.edit(A, "after reset");
  assert.equal(sendsOf(endpoint).length, 1);
  sendsOf(endpoint)[0].reject(new Error("the old transport closed"));
  await flush();

  assert.deepEqual(sendsOf(endpoint).map(label), ["late", "after reset"]);
  assert.deepEqual(notices, []);
  assert.equal(delivery.pendingEdit(A), undefined);
  assert.deepEqual(delivery.submitCut(A, connectionId), { after: { bindingGeneration: 0, baseRevision: 1, sequence: 3 } });
  sendsOf(endpoint)[1].resolve(outcome(4, 3));
});

test("explicit retry stays available after an earlier retry returned without a terminal result", async () => {
  const { delivery, connect } = harness();
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "draft");
  sendsOf(endpoint)[0].resolve(null);
  await flush();

  const retry = delivery.retryEdit(A, connectionId);
  const overlapping = delivery.retryEdit(A, connectionId);
  assert.equal(sendsOf(endpoint).length, 2);
  assert.equal(await overlapping, false);
  sendsOf(endpoint)[1].resolve(null);
  assert.equal(await retry, true);
  assert.equal(await restoreRetained(delivery, A, connectionId), false);

  const repeated = delivery.retryEdit(A, connectionId);
  const [, first, next] = sendsOf(endpoint);
  assert.deepEqual(body(next), body(first));
  next.resolve(outcome(2, 1));
  assert.equal(await repeated, true);
});

test("a queued edit is admitted once after the earlier transport fails", async () => {
  const { delivery, connect } = harness();
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "ambiguous");
  delivery.edit(A, "not sent");
  sendsOf(endpoint)[0].reject(new Error("connection unavailable"));
  await flush();

  const recovery = delivery.retryEdit(A, connectionId);
  const attempt = sendsOf(endpoint)[1];
  assert.equal(body(attempt).intent, undefined);
  assert.equal(body(attempt).value, "not sent");
  attempt.reject(new Error("connection unavailable"));
  await assert.rejects(recovery);

  const repeat = delivery.retryEdit(A, connectionId);
  assert.deepEqual(body(sendsOf(endpoint)[2]), { ...body(attempt), intent: "retry" });
  sendsOf(endpoint)[2].resolve(null);
  assert.equal(await repeat, true);
});

test("a late terminal result unlocks subsequent ordinary editing", async () => {
  const { delivery, connect } = harness({
    onMessage(message, id) {
      if (message.type === "outcome") delivery.takeCurrentEdit(id, message);
    },
  });
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "first");
  sendsOf(endpoint)[0].reject(new Error("connection unavailable"));
  await flush();
  assert.equal(delivery.pendingEdit(A).value, "first");

  delivery.module.receive(A, connectionId, outcome(2, 1));
  assert.equal(delivery.pendingEdit(A), undefined);
  delivery.edit(A, "next");
  assert.equal(body(sendsOf(endpoint)[1]).value, "next");
});

test("a failed notification keeps an outstanding edit whose admission already returned", async () => {
  const notices = [];
  const { delivery, connect } = harness({ onEditStopped: (...args) => notices.push(args) });
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "admitted");
  sendsOf(endpoint)[0].resolve(null);
  await flush();
  const notification = delivery.notify(A, "mdSearch", { detail: "admitted" });
  sendsOf(endpoint)[1].reject(new Error("connection unavailable"));
  assert.equal(await notification, "dropped");
  assert.equal(delivery.pendingEdit(A).value, "admitted");
  assert.deepEqual(notices, [[A, connectionId]]);
});

test("a draft entered after a notification transport failure gets a recovery action", async () => {
  const notices = [];
  const { delivery, connect } = harness({ onEditStopped: (...args) => notices.push(args) });
  const { endpoint, connectionId } = connect(A);
  const notification = delivery.notify(A, "mdSearch", { detail: "existing value" });
  sendsOf(endpoint)[0].reject(new Error("connection unavailable"));
  assert.equal(await notification, "dropped");
  assert.deepEqual(notices, []);

  delivery.edit(A, "draft");
  delivery.edit(A, "newer draft");
  assert.deepEqual(notices, [[A, connectionId]]);
  assert.equal(delivery.pendingEdit(A).value, "newer draft");
  assert.equal(sendsOf(endpoint).length, 1);
});

test("Reply not applied: a reply outside the catalog or a throwing onMessage is reported, and the control keeps working", async () => {
  let fail = false;
  const { delivery, connect } = harness({ onMessage() { if (fail) throw new Error("handler failed"); } });
  const { endpoint } = connect(A);
  const field = delivery.sink(A, "awc-text-field");
  field.edit("a1");
  field.edit("a2");
  endpoint.calls[0].resolve(outcome(2, 0)); // sequence 0 is outside the catalog
  await flush();
  assert.deepEqual(reportsOf(endpoint), [{ type: "diagnostic", id: diagnostics.replyNotApplied.id, args: ["edit", "awc-text-field"] }]);
  assert.equal(label(sendsOf(endpoint)[1]), "a2", "the slot was released");
  assert.equal(delivery.pendingEdit(A), undefined, "and the control was not stopped");

  const command = field.command("mdChange", null);
  sendsOf(endpoint)[1].resolve(null);
  await flush();
  fail = true;
  sendsOf(endpoint)[2].resolve(outcome(2, 2));
  assert.equal(await command, "delivered", ".NET ran it");
  await flush();
  assert.deepEqual(reportsOf(endpoint).map((report) => report.args), [["edit", "awc-text-field"], ["command", "awc-text-field"]]);
  fail = false;
  field.edit("a3");
  assert.equal(label(sendsOf(endpoint).at(-1)), "a3");
});

test("Disconnect: the current connection's disconnect stops only that control and keeps nothing", async () => {
  const { delivery, connect } = harness();
  const a = connect(A);
  const b = connect(B);
  delivery.edit(B, "b1");
  const onA = delivery.command(A, "k", null); // waits for B's Edit
  delivery.edit(B, "b2");
  const onB = delivery.command(B, "kb", null);
  delivery.module.disconnect(B, a.connectionId); // not B's current connection
  await flush();
  assert.equal(a.endpoint.calls.length, 0);

  delivery.module.disconnect(B, b.connectionId);
  assert.equal(await onB, "dropped");
  assert.equal(a.endpoint.calls.length, 1, "A's command no longer waits for B's released Edit");
  assert.equal(delivery.pendingEdit(B), undefined);
  delivery.edit(B, "b3");
  assert.equal(b.endpoint.calls.length, 1, "an Edit for a control that is not connected is ignored");
  assert.equal(await delivery.command(B, "k", null), "dropped");

  b.endpoint.calls[0].resolve(outcome(2, 1));
  a.endpoint.calls[0].resolve(null);
  assert.equal(await onA, "delivered");
});

test("A command in flight when its control disconnects or reconnects resolves unknown at once and holds back nothing", async () => {
  const { delivery, connect } = harness();
  const a = connect(A);
  const b = connect(B).endpoint;
  const inFlight = delivery.command(A, "k1", null);
  const later = delivery.command(B, "kb1", null);
  assert.deepEqual([a.endpoint.calls.length, b.calls.length], [1, 0]);
  delivery.module.disconnect(A, a.connectionId);
  assert.equal(await inFlight, "unknown", ".NET may have run it");
  assert.equal(b.calls.length, 1, "B's later command no longer waits");
  b.calls[0].resolve(null);
  assert.equal(await later, "delivered");

  const first = connect(A).endpoint;
  const replaced = delivery.command(A, "k2", null);
  const waiting = delivery.command(B, "kb2", null);
  assert.deepEqual([first.calls.length, b.calls.length], [1, 1]);
  const second = connect(A).endpoint;
  assert.equal(await replaced, "unknown");
  assert.equal(b.calls.length, 2, "B's command went out once the replaced one was released");
  b.calls[1].resolve(null);
  assert.equal(await waiting, "delivered");
  first.calls[0].resolve(null); // the late settle of the replaced connection changes nothing
  delivery.edit(A, "a");
  assert.equal(label(second.calls[0]), "a");
});

test("Replacing connect: the old connection's queue is dropped, and its late reply does not free the new slot", async () => {
  const { delivery, connect } = harness();
  const old = connect(A).endpoint;
  delivery.edit(A, "a1");
  delivery.edit(A, "a2");
  const queued = delivery.command(A, "k", null);
  const fresh = connect(A).endpoint;
  assert.equal(await queued, "dropped");
  delivery.edit(A, "a3");
  delivery.edit(A, "a4");
  assert.equal(fresh.calls.length, 1);
  old.calls[0].resolve(null);
  await flush();
  assert.equal(fresh.calls.length, 1, "a4 waits for a3's own reply");
  fresh.calls[0].resolve(null);
  await flush();
  assert.deepEqual(fresh.calls.map(label), ["a3", "a4"]);
  assert.equal(old.calls.length, 1);
});

for (const kind of ["edit", "command"]) {
  const send = (delivery) => kind === "edit"
    ? delivery.edit(A, "old edit")
    : delivery.command(A, "old command", null);

  test(`Synchronous disconnect during an in-flight ${kind} releases the runtime queue`, async () => {
    const { delivery, connect, messages } = harness();
    const { endpoint: sibling } = connect(B, "webAssembly");
    const stale = deferred();
    delivery.module.connect(A, C, {
      invokeMethodAsync(_method, json) {
        assert.equal(JSON.parse(json).type, kind);
        delivery.module.disconnect(A, C);
        return stale.promise;
      },
    }, connected(), "webAssembly");

    const old = send(delivery);
    const first = delivery.command(B, "sibling first", null);
    const next = delivery.command(B, "sibling next", null);
    assert.deepEqual(sibling.calls.map(label), ["sibling first"], "the sibling starts while the old reply is pending");
    if (old) assert.equal(await old, "unknown", "the disconnected command may have run");

    stale.resolve(outcome(2, 1));
    await flush();
    assert.deepEqual(sibling.calls.map(label), ["sibling first"], "the stale reply cannot release the sibling");
    assert.equal(messages.some(({ message }) => message.type === "outcome"), false);

    sibling.calls[0].resolve(null);
    assert.equal(await first, "delivered");
    assert.deepEqual(sibling.calls.map(label), ["sibling first", "sibling next"]);
    sibling.calls[1].resolve(null);
    assert.equal(await next, "delivered");
  });

  test(`Synchronous replacement during an in-flight ${kind} keeps the replacement slot current`, async () => {
    const { delivery, messages } = harness();
    const fresh = fakeDotNet();
    const stale = deferred();
    let replacementCommand;
    delivery.module.connect(A, B, {
      invokeMethodAsync(_method, json) {
        assert.equal(JSON.parse(json).type, kind);
        delivery.module.connect(A, C, fresh, connected(), "webAssembly");
        replacementCommand = delivery.command(A, "replacement command", null);
        return stale.promise;
      },
    }, connected(), "webAssembly");

    const old = send(delivery);
    assert.deepEqual(fresh.calls.map(label), ["replacement command"], "the replacement starts before the old reply");
    if (old) assert.equal(await old, "unknown", "the replaced command may have run");
    delivery.module.disconnect(A, B); // The old connection cannot disconnect its replacement.
    delivery.edit(A, "replacement edit");
    assert.deepEqual(fresh.calls.map(label), ["replacement command"]);

    stale.reject(new Error("late transport failure"));
    await flush();
    assert.deepEqual(fresh.calls.map(label), ["replacement command"], "the stale rejection cannot release the replacement");
    assert.equal(delivery.pendingEdit(A), undefined);

    fresh.calls[0].resolve(null);
    assert.equal(await replacementCommand, "delivered");
    assert.deepEqual(fresh.calls.map(label), ["replacement command", "replacement edit"]);
    const edit = body(fresh.calls[1]);
    assert.equal(edit.sequence, kind === "edit" ? 2 : 1);
    fresh.calls[1].resolve(outcome(2, edit.sequence));
    await flush();
    assert.equal(messages.at(-1).message.sequence, edit.sequence);
  });
}

test("Calls made from onMessage while connect applies connected belong to the new connection", async () => {
  let reentrant = false;
  let failing = false;
  let delivery;
  const results = [];
  delivery = createDelivery({
    onMessage(message, controlId) {
      if (message.type !== "connected" || !reentrant) return;
      delivery.edit(controlId, "early");
      results.push(delivery.command(controlId, "k", null));
      if (failing) throw new Error("handler failed");
    },
  });
  const old = fakeDotNet();
  delivery.module.connect(A, "1".repeat(32), old, connected(), "server");
  reentrant = true;
  const fresh = fakeDotNet();
  delivery.module.connect(A, "2".repeat(32), fresh, connected(), "server");
  assert.equal(old.calls.length, 0, "nothing joined the replaced connection");
  assert.deepEqual(fresh.calls.map(label), ["early"]);
  fresh.calls[0].resolve(null);
  await flush();
  assert.deepEqual(fresh.calls.map(label), ["early", "k"]);
  fresh.calls[1].resolve(null);
  assert.equal(await results[0], "delivered");

  failing = true;
  const rejected = fakeDotNet();
  assert.throws(() => delivery.module.connect(A, "3".repeat(32), rejected, connected(), "server"), /handler failed/);
  assert.equal(await results[1], "dropped", "a failed connect drops the calls made during it");
  assert.equal(rejected.calls.length, 0);
  reentrant = false;
  delivery.edit(A, "after");
  assert.equal(label(fresh.calls.at(-1)), "after", "the previous connection is current again");
});

test("A throwing console never escapes into the queue, and the item still settles", async () => {
  const thrower = () => { throw new Error("console failed"); };
  const delivery = createDelivery({ onMessage() {}, console: { error: thrower, warn: thrower, info: thrower, debug: thrower } });
  const endpoint = fakeDotNet();
  delivery.module.connect(A, "1".repeat(32), endpoint, connected(), "server");
  const big = "x".repeat(MESSAGE_LIMIT_BYTES);
  assert.equal(await delivery.command(A, "mdChange", { detail: big }), "dropped");
  assert.doesNotThrow(() => delivery.edit(A, big));
  assert.doesNotThrow(() => delivery.report(diagnostics.coreRegistrationVersionMismatch, ["1.0.0", "1.1.0"]));
  assert.deepEqual(endpoint.calls.map((call) => body(call).type), ["diagnostic", "diagnostic"], "reports still reach .NET");
});

test("Runtime partition: the keys equal interop.json, connect takes only those, and a bad key registers nothing", async () => {
  assert.deepEqual([...RUNTIMES], readFixture("interop.json").runtimes);
  const { delivery, messages } = harness();
  const endpoint = fakeDotNet();
  const connection = "1".repeat(32);
  for (const runtime of [undefined, null, "", "Server", "wasm", "webassembly", 1]) {
    assert.throws(() => delivery.module.connect(A, connection, endpoint, connected(), runtime), TypeError, String(runtime));
  }
  assert.throws(() => delivery.module.connect(A, connection, {}, connected(), "server"), TypeError);
  assert.equal(messages.length, 0);
  assert.equal(delivery.module.receive(A, connection, outcome(2, 1)), "ignored", "nothing was registered");
  delivery.edit(A, "x");
  assert.equal(await delivery.command(A, "k", null), "dropped");
  assert.equal(endpoint.calls.length, 0);

  delivery.module.connect(A, connection, endpoint, connected(), "webAssembly");
  assert.equal(delivery.module.receive(A, connection, outcome(2, 1)), "applied");
  assert.deepEqual(messages.map(({ message }) => message.type), ["connected", "outcome"]);
  assert.throws(() => delivery.edit(A, {}), TypeError, "an invalid control value is a Library bug");
  assert.throws(() => delivery.command(A, "", null), TypeError, "so is a command outside the catalog");
  assert.throws(() => delivery.sink(A, "MdTextField"), TypeError, "a sink's tag is a custom element name");
});

test("Component adapters share runtime FIFO and cannot close a sibling channel", async () => {
  const { createRuntimeDelivery } = await loadModules(["./client/src/runtime-delivery.ts"]);
  const bind = createRuntimeDelivery(undefined);
  const routes = [];
  const text = bind({ onMessage: (message, id) => routes.push(["text", message.type, id]) });
  const checkbox = bind({ onMessage: (message, id) => routes.push(["checkbox", message.type, id]) });
  const textEndpoint = fakeDotNet();
  const checkboxEndpoint = fakeDotNet();
  text.module.connect(A, A, textEndpoint, connected(), "server");
  checkbox.module.connect(B, B, checkboxEndpoint, connected(), "server");

  text.sink(A, "awc-text-field").edit("pending");
  const command = checkbox.sink(B, "awc-checkbox").command("mdChange", null);
  checkbox.module.disconnect(A, A);
  await flush();
  assert.deepEqual(textEndpoint.calls.map(label), ["pending"]);
  assert.deepEqual(checkboxEndpoint.calls, []);
  textEndpoint.calls[0].resolve(outcome(2, 1));
  await flush();
  assert.deepEqual(checkboxEndpoint.calls.map(label), ["mdChange"]);
  checkboxEndpoint.calls[0].resolve(null);
  assert.equal(await command, "delivered");
  assert.deepEqual(routes, [["text", "connected", A], ["checkbox", "connected", B], ["text", "outcome", A]]);
  text.module.disconnect(A, A);
  checkbox.module.disconnect(B, B);
});

test("a large Server edit streams the same operation and cleans the reference after a lost reply", async () => {
  const calls = [];
  const released = [];
  const id = B;
  const timers = new Map();
  let nextTimer = 0;
  const delivery = createDelivery({
    onMessage() {},
    editStreams: {
      createReference(json) { return { blob: new Blob([json]) }; },
      disposeReference(reference) { released.push(reference); },
    },
    transportDeadline: {
      milliseconds: 1_000,
      set(callback) { timers.set(++nextTimer, callback); return nextTimer; },
      clear(token) { timers.delete(token); },
    },
  });
  delivery.module.connect(A, id, {
    invokeMethodAsync(method, arg, retryIntent) {
      const pending = deferred();
      calls.push({ method, arg, retryIntent, ...pending });
      return pending.promise;
    },
  }, connected(), 'server');
  const envelope = { type: 'edit', controlId: A, bindingGeneration: 0, baseRevision: 0,
    sequence: 1, value: '' };
  const streamLimit = 256 * 1024;
  const value = 'x'.repeat(streamLimit - Buffer.byteLength(serialize(envelope)));
  delivery.edit(A, value);
  assert.equal(calls[0].method, 'ReceiveEditStream');
  assert.deepEqual(readFixture('interop.json').endpoint.ReceiveEditStream, ['jsStreamReference', 'boolean']);
  assert.equal(calls[0].retryIntent, false);
  const first = JSON.parse(await calls[0].arg.blob.text());
  assert.equal(first.value, value);
  assert.equal(first.controlId, A);
  assert.equal(first.sequence, 1);
  assert.equal(released.length, 0);
  timers.get(1)();
  await flush();
  assert.deepEqual(released, [calls[0].arg]);
  const retry = delivery.retryEdit(A, id);
  assert.equal(calls[1].method, 'ReceiveEditStream');
  assert.equal(calls[1].arg.blob.size, streamLimit);
  assert.deepEqual(JSON.parse(await calls[1].arg.blob.text()), first);
  assert.equal(calls[1].retryIntent, false);
  calls[1].resolve(outcome(2, first.sequence));
  assert.equal(await retry, true);
  calls[0].resolve(outcome(3, first.sequence));
  await flush();
  assert.deepEqual(released, [calls[0].arg, calls[1].arg]);
});

test("a text edit above the stream limit stays current without sending and a smaller edit clears the notice", async () => {
  const sizeChanges = [];
  const { delivery, connect } = harness({
    onEditSize: (...change) => sizeChanges.push(change),
    editStreams: {
      createReference() { assert.fail('an oversized edit must not allocate a stream reference'); },
      disposeReference() { assert.fail('no stream reference exists'); },
    },
  });
  const peer = connect(A);
  const text = '語'.repeat(100_000);
  delivery.edit(A, text);
  assert.equal(sendsOf(peer.endpoint).length, 0);
  assert.equal(delivery.currentEdit(A, peer.connectionId).value, text);
  assert.equal(delivery.submitCut(A, peer.connectionId).after.sequence, 1);
  delivery.edit(A, `${text}x`);
  assert.equal(reportsOf(peer.endpoint).length, 1);
  assert.deepEqual(sizeChanges, [[A, peer.connectionId, true]]);
  delivery.edit(A, 'shortened draft');
  assert.deepEqual(sizeChanges, [[A, peer.connectionId, true], [A, peer.connectionId, false]]);
  assert.equal(body(sendsOf(peer.endpoint)[0]).value, 'shortened draft');
});

test("shortening an oversized draft on a stopped connection offers recovery again", async () => {
  const stopped = [];
  const notices = [];
  const calls = [];
  const delivery = createDelivery({
    onMessage() {},
    onEditStopped: (_, connectionId) => stopped.push(connectionId),
    onEditSize: (_, __, exceeded) => notices.push(exceeded),
    editStreams: { createReference: json => new Blob([json]), disposeReference() {} },
  });
  delivery.module.connect(A, B, {
    invokeMethodAsync(method, ...args) {
      const pending = deferred();
      calls.push({ method, args, ...pending });
      return pending.promise;
    },
  }, connected(), 'server');
  delivery.edit(A, 'a'.repeat(50_000));
  calls[0].reject(new Error('Stream did not complete'));
  await flush();
  assert.deepEqual(stopped, [B]);
  delivery.edit(A, '語'.repeat(100_000));
  assert.deepEqual(notices, [true]);
  delivery.edit(A, 'Shortened draft');
  assert.deepEqual(notices, [true, false]);
  assert.deepEqual(stopped, [B, B]);
  const retry = delivery.retryEdit(A, B);
  const invocation = calls.at(-1);
  assert.equal(invocation.method, 'Receive');
  assert.equal(body(invocation).value, 'Shortened draft');
  assert.equal(body(invocation).intent, undefined);
  invocation.resolve(outcome(2, 3));
  assert.equal(await retry, true);
});


test("cancelling an in-flight restoration revokes retirement without cancelling its server call", async () => {
  const { delivery, connect, messages } = harness();
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "pending sequence 1");
  sendsOf(endpoint)[0].resolve(null);
  await flush();
  let disposition;
  const notification = delivery.notify(A, "mdInput", null).then(result => { disposition = result; return result; });
  const restore = delivery.prepareReconnect(A, connectionId);
  delivery.edit(A, "queued sequence 2");
  const recovery = restore();
  const reconciliation = sendsOf(endpoint)[2];
  assert.deepEqual(body(reconciliation), { ...body(sendsOf(endpoint)[0]), intent: "retry" });

  delivery.cancelReconnect(A, connectionId);
  delivery.cancelReconnect(A, connectionId);
  assert.equal(await restore(), false, "the consumed restoration stays one-shot after cancellation");
  assert.equal(await delivery.retryEdit(A, connectionId), false, "cancellation must not clear the active call guard");
  assert.equal(disposition, undefined);
  assert.equal(sendsOf(endpoint).length, 3);
  reconciliation.resolve(outcome(2, 1));
  assert.equal(await recovery, false);
  await flush();
  assert.equal(messages.at(-1).message.kind, "accepted", "the server outcome still belongs to the live channel");
  assert.equal(messages.at(-1).message.sequence, 1);
  assert.equal(disposition, undefined, "a cancelled recovery cannot claim the callback completed");
  assert.equal(sendsOf(endpoint).length, 3, "its late round trip cannot pump held edits");
  assert.equal(delivery.currentEdit(A, connectionId).value, "queued sequence 2");

  sendsOf(endpoint)[1].resolve(null);
  assert.equal(await notification, "delivered");
  await flush();
  assert.deepEqual(body(sendsOf(endpoint)[3]), { ...body(sendsOf(endpoint)[0]), sequence: 2, value: "queued sequence 2" });
  assert.equal(sendsOf(endpoint).length, 4, "only the real callback completion releases the queued edit, without replay");
  sendsOf(endpoint)[3].resolve(outcome(3, 2));
  await flush();
  delivery.edit(A, "sequence 3");
  assert.equal(body(sendsOf(endpoint)[4]).sequence, 3);
});

for (const target of ["replaced connection", "sibling control"]) {
  test(`cancelling a ${target} does not revoke the current restoration`, async () => {
    const { delivery, connect } = harness();
    const old = connect(A);
    const { endpoint, connectionId } = connect(A);
    const sibling = connect(B);
    delivery.edit(A, "accepted");
    sendsOf(endpoint)[0].resolve(outcome(2, 1));
    await flush();
    delivery.takeCurrentEdit(A, JSON.parse(outcome(2, 1)));
    const notification = delivery.notify(A, "mdInput", null);
    const restore = delivery.prepareReconnect(A, connectionId);
    if (target === "replaced connection") delivery.cancelReconnect(A, old.connectionId);
    else delivery.cancelReconnect(B, sibling.connectionId);
    assert.equal(await restore(), true);
    assert.equal(await notification, "unknown");
    sendsOf(endpoint)[1].resolve(null);
    await flush();
    assert.equal(sendsOf(endpoint).length, 2, "cancellation and completion must not replay calls");
  });
}

test("a new interruption invalidates the previous restoration's delayed confirmation", async () => {
  const { delivery, connect } = harness();
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "pending");
  sendsOf(endpoint)[0].resolve(null);
  await flush();
  const notification = delivery.notify(A, "mdInput", null);
  const first = delivery.prepareReconnect(A, connectionId)();
  delivery.prepareReconnect(A, connectionId);
  sendsOf(endpoint)[2].resolve(null);
  assert.equal(await first, false);
  delivery.edit(A, "newer");
  assert.equal(sendsOf(endpoint).length, 3, "the old restoration cannot resume a newly interrupted queue");
  sendsOf(endpoint)[1].resolve(null);
  assert.equal(await notification, "delivered");
  await flush();
  assert.equal(body(sendsOf(endpoint)[3]).value, "newer");
});

for (const confirmation of ["resolve", "reject"]) {
  test(`queued sequence 2 cannot bypass admitted sequence 1 when restoration ${confirmation}s`, async () => {
    const { delivery, connect } = harness();
    const { endpoint, connectionId } = connect(A);
    delivery.edit(A, "pending sequence 1");
    sendsOf(endpoint)[0].resolve(null);
    await flush();
    const original = body(sendsOf(endpoint)[0]);
    let disposition;
    const notification = delivery.notify(A, "mdInput", null).then(result => { disposition = result; return result; });
    const restore = delivery.prepareReconnect(A, connectionId);
    delivery.edit(A, "queued sequence 2");
    const recovery = restore();
    const reconciliation = sendsOf(endpoint)[2];
    assert.deepEqual(body(reconciliation), { ...original, intent: "retry" }, "restore must reconcile the captured offered edit, not send sequence 2");
    await flush();
    assert.equal(disposition, undefined, "no callback retirement before the pending edit's round trip");
    assert.equal(sendsOf(endpoint).length, 3);
    assert.equal(delivery.currentEdit(A, connectionId).value, "queued sequence 2");

    if (confirmation === "reject") {
      reconciliation.reject(new Error("reconnect confirmation failed"));
      await assert.rejects(recovery);
      assert.equal(disposition, undefined);
      assert.equal(sendsOf(endpoint).length, 3);
      sendsOf(endpoint)[1].resolve(null);
      assert.equal(await notification, "delivered");
    } else {
      reconciliation.resolve(null);
      assert.equal(await recovery, true);
      assert.equal(await notification, "unknown");
      sendsOf(endpoint)[1].reject(new Error("late notification failure"));
    }
    await flush();
    assert.deepEqual(body(sendsOf(endpoint)[3]), { ...original, sequence: 2, value: "queued sequence 2" });
    assert.equal(sendsOf(endpoint).length, 4, "neither the notification nor either edit is replayed");
    sendsOf(endpoint)[3].resolve(outcome(3, 2));
    await flush();
    delivery.edit(A, "sequence 3");
    assert.equal(body(sendsOf(endpoint)[4]).sequence, 3);
  });
}

for (const late of ["resolve", "reject", "deadline"]) for (const phase of ["during", "after"]) {
  test(`rejoining reconciles a captured edit with original ${late} ${phase} recovery without releasing a fresh invocation`, async () => {
    const timers = new Map();
    let nextTimer = 0;
    const received = [];
    let delivery;
    const fixture = harness({
      onMessage(message, id) { received.push(message); if (message.type === "outcome") delivery.takeCurrentEdit(id, message); },
      transportDeadline: {
        milliseconds: 1000,
        set(callback) { timers.set(++nextTimer, callback); return nextTimer; },
        clear(token) { timers.delete(token); },
      },
    });
    delivery = fixture.delivery;
    const { endpoint, connectionId } = fixture.connect(A);
    delivery.edit(A, "accepted sequence 1");
    const original = sendsOf(endpoint)[0];
    const notification = delivery.notify(A, "mdInput", null);
    const restore = delivery.prepareReconnect(A, connectionId);
    delivery.edit(A, "queued sequence 2");
    assert.equal(sendsOf(endpoint).length, 1, "capture alone does not release the edit or replay it");
    const recovery = restore();
    assert.equal(sendsOf(endpoint).length, 2, "confirmed rejoin must reconcile the captured in-flight operation");
    assert.deepEqual(body(sendsOf(endpoint)[1]), { ...body(original), intent: "retry" });
    assert.equal(await restore(), false);
    const settleOriginal = () => {
      if (late === "deadline") timers.get(1)();
      else original[late](late === "resolve" ? outcome(99, 1) : new Error("late original failure"));
    };
    if (phase === "during") {
      settleOriginal();
      await flush();
      assert.equal(sendsOf(endpoint).length, 2, "an old completion must wait for the recovery decision");
    }
    sendsOf(endpoint)[1].resolve(outcome(2, 1));
    assert.equal(await recovery, true);
    await flush();
    assert.equal(sendsOf(endpoint).length, 3);
    assert.equal(body(sendsOf(endpoint)[2]).name, "mdInput");
    sendsOf(endpoint)[2].resolve(null);
    assert.equal(await notification, "delivered");
    await flush();
    assert.equal(body(sendsOf(endpoint)[3]).sequence, 2);
    delivery.edit(A, "queued sequence 3");
    if (phase === "after") settleOriginal();
    await flush();
    assert.equal(sendsOf(endpoint).length, 4, "the fresh in-flight edit keeps ownership of its queue slot");
    assert.ok(!received.some(message => message.stateVersion === 99), "a retired reply cannot advance the channel's version gate");
    assert.equal(delivery.pendingEdit(A), undefined, "late failure cannot stop the recovered control");
    assert.equal(reportsOf(endpoint).length, 0);
    sendsOf(endpoint)[3].resolve(outcome(3, 2));
    await flush();
    assert.equal(body(sendsOf(endpoint)[4]).sequence, 3);
    assert.equal(body(sendsOf(endpoint)[4]).value, "queued sequence 3");
    sendsOf(endpoint)[4].resolve(outcome(4, 3));
    original.resolve(outcome(100, 1));
    await flush();
    assert.ok(!received.some(message => message.stateVersion >= 99));
  });
}

for (const invalidation of ["failed round trip", "cancelled", "new interruption", "generation", "revision"]) {
  test(`in-flight edit restoration keeps its queue ownership after ${invalidation}`, async () => {
    let delivery;
    const fixture = harness({ onMessage(message, id) {
      if (message.type === "outcome") delivery.takeCurrentEdit(id, message);
    } });
    delivery = fixture.delivery;
    const { endpoint, connectionId } = fixture.connect(A);
    delivery.edit(A, "sequence 1");
    const notification = delivery.notify(A, "mdInput", null);
    const recovery = delivery.prepareReconnect(A, connectionId)();
    assert.equal(sendsOf(endpoint).length, 2);
    if (invalidation === "cancelled") delivery.cancelReconnect(A, connectionId);
    else if (invalidation === "new interruption") delivery.prepareReconnect(A, connectionId);
    else if (invalidation === "generation" || invalidation === "revision") delivery.module.receive(A, connectionId, serialize({
      type: "snapshot", stateVersion: 2, generation: 0, revision: 0, [invalidation]: 1, presentation: {},
    }));
    if (invalidation === "failed round trip") {
      sendsOf(endpoint)[1].reject(new Error("rejoin round trip failed"));
      await assert.rejects(recovery);
    } else {
      sendsOf(endpoint)[1].resolve(outcome(3, 1));
      assert.equal(await recovery, false);
    }
    await flush();
    assert.equal(sendsOf(endpoint).length, 2, "even a terminal outcome cannot release unconfirmed recovery ownership");
    delivery.edit(A, "sequence 2");
    assert.equal(sendsOf(endpoint).length, 2);
    sendsOf(endpoint)[0].resolve(outcome(4, 1));
    await flush();
    assert.equal(body(sendsOf(endpoint)[2]).name, "mdInput", "the original invocation may still complete normally");
    sendsOf(endpoint)[2].resolve(null);
    assert.equal(await notification, "delivered");
    await flush();
    assert.equal(body(sendsOf(endpoint)[3]).sequence, 2);
  });
}

test("an interrupted edit that settled before up cannot transfer a fresh invocation's ownership", async () => {
  const { delivery, connect } = harness();
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "first");
  const restore = delivery.prepareReconnect(A, connectionId);
  sendsOf(endpoint)[0].resolve(outcome(2, 1));
  await flush();
  delivery.takeCurrentEdit(A, JSON.parse(outcome(2, 1)));
  delivery.edit(A, "fresh");
  assert.equal(await restore(), false);
  delivery.edit(A, "queued");
  assert.equal(sendsOf(endpoint).length, 2);
  sendsOf(endpoint)[1].resolve(outcome(3, 2));
  await flush();
  assert.equal(body(sendsOf(endpoint)[2]).sequence, 3);
});

test("a reconciled edit's late completion cannot retire the next sibling callback", async () => {
  const { delivery, connect } = harness();
  const { endpoint, connectionId } = connect(A);
  const sibling = connect(B).endpoint;
  delivery.edit(A, "first");
  const notification = delivery.notify(B, "other", null);
  const recovery = delivery.prepareReconnect(A, connectionId)();
  assert.equal(sendsOf(endpoint).length, 2);
  sendsOf(endpoint)[1].resolve(outcome(2, 1));
  assert.equal(await recovery, true);
  await flush();
  assert.equal(sendsOf(sibling).length, 1);
  delivery.edit(A, "fresh");
  sendsOf(endpoint)[0].resolve(outcome(99, 1));
  await flush();
  assert.equal(sendsOf(endpoint).length, 2);
  sendsOf(sibling)[0].resolve(null);
  assert.equal(await notification, "delivered");
  await flush();
  assert.equal(body(sendsOf(endpoint)[2]).sequence, 2);
});

test("a failed edit reconciliation lets the original successful call settle normally", async () => {
  const { delivery, connect, messages } = harness();
  const { endpoint, connectionId } = connect(A);
  delivery.edit(A, "first");
  delivery.edit(A, "newer");
  const recovery = delivery.prepareReconnect(A, connectionId)();
  sendsOf(endpoint)[0].resolve(outcome(2, 1));
  await flush();
  assert.equal(sendsOf(endpoint).length, 2);
  sendsOf(endpoint)[1].reject(new Error("reconciliation transport failed"));
  await assert.rejects(recovery);
  await flush();
  assert.equal(messages.at(-1).message.sequence, 1);
  assert.equal(body(sendsOf(endpoint)[2]).sequence, 2);
});

test("an in-flight edit's reconciliation cannot release a replacement connection", async () => {
  const { delivery, connect } = harness();
  const old = connect(A);
  delivery.edit(A, "old");
  const recovery = delivery.prepareReconnect(A, old.connectionId)();
  assert.equal(sendsOf(old.endpoint).length, 2);
  const fresh = connect(A);
  delivery.edit(A, "fresh");
  delivery.edit(A, "queued");
  sendsOf(old.endpoint)[1].resolve(outcome(99, 1));
  assert.equal(await recovery, false);
  sendsOf(old.endpoint)[0].resolve(outcome(100, 1));
  await flush();
  assert.equal(sendsOf(fresh.endpoint).length, 1);
  sendsOf(fresh.endpoint)[0].resolve(outcome(2, 2));
  await flush();
  assert.equal(body(sendsOf(fresh.endpoint)[1]).sequence, 3);
});
