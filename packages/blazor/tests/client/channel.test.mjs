import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fixturesRoot, loadModules, loadProtocol, readFixture } from "./support/bundle.mjs";

// Story 1.14 (AD-6, AD-22): the script end of the control channel. One test per
// script row of the spec's matrix, the interop surface against interop.json,
// and the crossing traces that the C# suite replays from the .NET side.
const { createChannelRegistry, createControlChannel } = await loadProtocol();
const interop = readFixture("interop.json");

const CID = "0123456789abcdef0123456789abcdef";
const OTHER = "fedcba9876543210fedcba9876543210";
const FIRST = "11111111111111111111111111111111";
const SECOND = "22222222222222222222222222222222";
const MESSAGE_FILES = readdirSync(join(fixturesRoot, "messages")).sort();
const CROSSINGS = readdirSync(join(fixturesRoot, "crossing")).sort();

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

// Stands in for the channel's DotNetObjectReference: records each call and
// leaves its reply pending until the test settles it.
function fakeDotNet() {
  const calls = [];
  return {
    calls,
    invokeMethodAsync(identifier, ...args) {
      const pending = deferred();
      calls.push({ identifier, args, ...pending });
      return pending.promise;
    },
  };
}

function recorder() {
  const messages = [];
  const onMessage = (message, controlId) => messages.push({ message, controlId });
  return { messages, onMessage };
}

const json = (message) => JSON.stringify(message);
const connected = (stateVersion = 1) => json({ type: "connected", stateVersion, environment: "Development", verbosity: "warning" });
const snapshot = (stateVersion, generation, revision, presentation = {}) =>
  json({ type: "snapshot", stateVersion, generation, revision, presentation });
const value = (stateVersion, generation, revision, extra = { directive: "apply" }) =>
  json({ type: "value", stateVersion, generation, revision, value: "v", ...extra });
const outcome = (stateVersion, sequence = 1) => json({ type: "outcome", stateVersion, sequence, kind: "accepted" });
const click = { type: "command", name: "click", payload: null };

function channelWith(options = {}) {
  const dotnet = fakeDotNet();
  const { messages, onMessage } = recorder();
  const channel = createControlChannel({ controlId: CID, dotnet, onMessage, ...options });
  return { channel, dotnet, messages };
}

// The baseline the next Edit would carry. Uses one sequence.
const baseline = (channel) => {
  const { bindingGeneration, baseRevision } = channel.createEdit("probe");
  return { bindingGeneration, baseRevision };
};

test("a non-edit repair skips a superseded browser draft and an older model revision", async () => {
  const { channel, dotnet, messages } = channelWith();
  channel.receive(value(2, 0, 0));
  const reset = { type: "nonEdit", source: "formReset", value: "browser default" };
  const overtaken = channel.send(reset, () => false);
  dotnet.calls[0].resolve(value(3, 0, 0));
  assert.equal(await overtaken, "ignored");
  assert.equal(messages.length, 1);

  const stale = channel.send(reset);
  channel.receive(value(4, 0, 1));
  dotnet.calls[1].resolve(value(5, 0, 0));
  assert.equal(await stale, "ignored");
  assert.equal(messages.length, 2);

  const becomesAuthoritative = channel.send(reset, () => false);
  dotnet.calls[2].resolve(value(6, 0, 2));
  assert.equal(await becomesAuthoritative, "applied");
  assert.deepEqual(baseline(channel), { bindingGeneration: 0, baseRevision: 2 });
});

function invalidFixtures(direction) {
  return MESSAGE_FILES.flatMap((file) => readFixture(`messages/${file}`).invalid
    .filter((entry) => entry.direction === direction && !entry.dotnetOnly)
    .map((entry) => ({ ...entry, file })));
}

test("Stale: a message at or below the last applied stateVersion is ignored, by receive or as a reply", async () => {
  const { channel, dotnet, messages } = channelWith();
  assert.equal(channel.receive(snapshot(5, 2, 3)), "applied");
  assert.equal(channel.receive(value(5, 9, 9)), "ignored");
  assert.equal(channel.receive(snapshot(4, 9, 9)), "ignored");
  assert.equal(channel.receive(outcome(1)), "ignored");
  assert.equal(messages.length, 1);
  assert.deepEqual(baseline(channel), { bindingGeneration: 2, baseRevision: 3 });

  const sent = channel.send(click);
  dotnet.calls[0].resolve(snapshot(5, 8, 8));
  assert.equal(await sent, "ignored");
  const older = channel.send(click);
  dotnet.calls[1].resolve(value(3, 8, 8));
  assert.equal(await older, "ignored");
  assert.equal(messages.length, 1);
  assert.deepEqual(baseline(channel), { bindingGeneration: 2, baseRevision: 3 });
});

test("Newer: a message above the last applied stateVersion is applied once, and snapshot and value move the baseline", async () => {
  const { channel, dotnet, messages } = channelWith();
  assert.equal(channel.receive(outcome(1)), "applied");
  assert.deepEqual(baseline(channel), { bindingGeneration: 0, baseRevision: 0 });
  assert.equal(channel.receive(snapshot(2, 1, 4)), "applied");
  assert.deepEqual(baseline(channel), { bindingGeneration: 1, baseRevision: 4 });
  assert.equal(channel.receive(value(3, 1, 5)), "applied");
  assert.deepEqual(baseline(channel), { bindingGeneration: 1, baseRevision: 5 });
  assert.equal(channel.receive(value(4, 2, 6, { directive: "ackOnly", sequence: 1 })), "applied");
  assert.deepEqual(baseline(channel), { bindingGeneration: 2, baseRevision: 6 });
  assert.equal(channel.receive(outcome(10)), "applied", "stateVersion may skip values");
  assert.deepEqual(baseline(channel), { bindingGeneration: 2, baseRevision: 6 }, "an outcome does not move the baseline");
  assert.deepEqual(messages.map(({ message }) => message.stateVersion), [1, 2, 3, 4, 10]);
  assert.ok(messages.every(({ controlId }) => controlId === CID));
  assert.equal(channel.receive(outcome(10)), "ignored", "the gate moved to 10");

  const sent = channel.send(click);
  dotnet.calls[0].resolve(snapshot(11, 3, 0, { label: "Reply" }));
  assert.equal(await sent, "applied");
  assert.equal(messages.length, 6);
  assert.deepEqual(messages.at(-1).message.presentation, { label: "Reply" });
  assert.deepEqual(baseline(channel), { bindingGeneration: 3, baseRevision: 0 });

  const quiet = channel.send(click);
  dotnet.calls[1].resolve(null);
  assert.equal(await quiet, null, "no reply");
});

test("A handler that throws leaves the message unapplied: the gate and the baseline do not move", () => {
  let fail = true;
  const seen = [];
  const channel = createControlChannel({
    controlId: CID,
    dotnet: fakeDotNet(),
    onMessage(message) {
      seen.push(message.stateVersion);
      if (fail) throw new Error("handler failed");
    },
  });
  assert.throws(() => channel.receive(snapshot(1, 4, 4)), /handler failed/);
  fail = false;
  assert.deepEqual(baseline(channel), { bindingGeneration: 0, baseRevision: 0 });
  assert.equal(channel.receive(snapshot(1, 4, 4)), "applied", "the same message applies once the handler succeeds");
  assert.deepEqual(baseline(channel), { bindingGeneration: 4, baseRevision: 4 });
  assert.deepEqual(seen, [1, 1]);
});

test("Malformed at script: every .NET-to-script invalid fixture throws TypeError and applies nothing", async () => {
  const { channel, dotnet, messages } = channelWith();
  assert.equal(channel.receive(snapshot(2, 1, 1)), "applied");
  const fixtures = invalidFixtures("toScript");
  assert.ok(fixtures.length > 50);
  for (const entry of fixtures) {
    assert.throws(() => channel.receive(entry.json), TypeError, `${entry.file}: "${entry.name}"`);
  }
  assert.equal(messages.length, 1);
  assert.deepEqual(baseline(channel), { bindingGeneration: 1, baseRevision: 1 });

  const sent = channel.send(click);
  dotnet.calls[0].resolve('{"type":"outcome","stateVersion":3,"sequence":0,"kind":"accepted"}');
  await assert.rejects(sent, TypeError);
  const notText = channel.send(click);
  dotnet.calls[1].resolve({ type: "outcome" });
  await assert.rejects(notText, TypeError);
  assert.equal(messages.length, 1);
  assert.equal(channel.receive(snapshot(3, 4, 4)), "applied", "the gate is still at 2");

  const registry = createChannelRegistry(recorder());
  assert.throws(() => registry.connect(CID, FIRST, fakeDotNet(), snapshot(1, 0, 0)), TypeError, "connect needs a connected message");
  assert.throws(() => registry.connect(CID, FIRST, fakeDotNet(), "{"), TypeError);
  assert.throws(() => registry.connect(CID.toUpperCase(), FIRST, fakeDotNet(), connected()), TypeError);
  assert.throws(() => registry.connect(CID, FIRST.slice(1), fakeDotNet(), connected()), TypeError, "a connection id is 32 lowercase hex digits");
  assert.throws(() => registry.connect(CID, FIRST, {}, connected()), TypeError);
  assert.equal(registry.receive(CID, FIRST, outcome(2)), "ignored", "a rejected connect registers nothing");

  const live = registry.connect(CID, FIRST, fakeDotNet(), connected());
  assert.throws(() => registry.connect(CID, SECOND, fakeDotNet(), value(1, 0, 0)), TypeError);
  assert.equal(registry.receive(CID, FIRST, outcome(2)), "applied", "a rejected reconnect keeps the open channel");
  assert.equal(live.lastSequence, 0);
});

test("connected is applied only through connect: through receive or as a reply it is a TypeError", async () => {
  const { channel, dotnet, messages } = channelWith();
  assert.throws(() => channel.receive(connected(1)), TypeError);
  const sent = channel.send(click);
  dotnet.calls[0].resolve(connected(2));
  await assert.rejects(sent, TypeError);
  assert.equal(messages.length, 0);

  const registry = createChannelRegistry(recorder());
  registry.connect(CID, FIRST, fakeDotNet(), connected());
  assert.throws(() => registry.receive(CID, FIRST, connected(2)), TypeError);
  assert.equal(registry.receive(CID, FIRST, outcome(2)), "applied", "the rejected connected did not move the gate");
});

test("A connect whose handler throws leaves the registry unchanged", () => {
  let fail = false;
  const seen = [];
  const registry = createChannelRegistry({
    onMessage(message) {
      seen.push(message.type);
      if (fail) throw new Error("handler failed");
    },
  });
  const first = registry.connect(CID, FIRST, fakeDotNet(), connected());
  first.createEdit("a");
  fail = true;
  assert.throws(() => registry.connect(CID, SECOND, fakeDotNet(), connected()), /handler failed/);
  fail = false;
  assert.equal(registry.receive(CID, SECOND, outcome(2)), "ignored", "the failed connection was not registered");
  assert.equal(registry.receive(CID, FIRST, outcome(2)), "applied", "the previous channel is still current and open");
  assert.equal(first.createEdit("ab").sequence, 2);

  fail = true;
  assert.throws(() => registry.connect(OTHER, FIRST, fakeDotNet(), connected()), /handler failed/);
  fail = false;
  assert.equal(registry.receive(OTHER, FIRST, outcome(2)), "ignored");
  assert.deepEqual(seen, ["connected", "connected", "outcome", "connected"]);
});

test("Edit envelope: generation and revision come from the last applied snapshot or value; the sequence never resets", () => {
  const { channel } = channelWith();
  assert.deepEqual(channel.createEdit("a"),
    { type: "edit", controlId: CID, bindingGeneration: 0, baseRevision: 0, sequence: 1, value: "a" });
  assert.equal(channel.createEdit(true).sequence, 2);
  channel.receive(snapshot(1, 3, 7));
  assert.deepEqual(channel.createEdit(null),
    { type: "edit", controlId: CID, bindingGeneration: 3, baseRevision: 7, sequence: 3, value: null });
  channel.receive(snapshot(2, 4, 0));
  assert.equal(channel.createEdit(2.5).sequence, 4, "a regeneration does not reset the sequence");

  for (const invalid of [{}, [1], ["a", null], undefined, Number.NaN, Number.POSITIVE_INFINITY, () => "a", 1n]) {
    assert.throws(() => channel.createEdit(invalid), TypeError);
  }
  assert.equal(channel.lastSequence, 4, "a rejected value uses no sequence");
  const items = ["a", "b"];
  const edit = channel.createEdit(items);
  items.push("c");
  assert.deepEqual(edit.value, ["a", "b"], "the Edit keeps its own copy of the value");
  assert.equal(createControlChannel({ controlId: CID, dotnet: fakeDotNet(), onMessage() {}, lastSequence: 41 }).createEdit("x").sequence, 42);
  for (const lastSequence of [-1, 1.5, "1", Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => createControlChannel({ controlId: CID, dotnet: fakeDotNet(), onMessage() {}, lastSequence }), TypeError);
  }
});

test("Edit envelope: user input with a lone surrogate becomes well-formed instead of being dropped", () => {
  const { channel } = channelWith();
  assert.equal(channel.createEdit("a\ud800b").value, "a�b");
  assert.deepEqual(channel.createEdit(["\udc00", "\u{1F600}"]).value, ["�", "\u{1F600}"]);
  assert.equal(channel.lastSequence, 2);
});

test("Edit envelope: the sequence guard throws RangeError at 2^53-1 and uses no sequence", () => {
  const channel = createControlChannel({ controlId: CID, dotnet: fakeDotNet(), onMessage() {}, lastSequence: Number.MAX_SAFE_INTEGER });
  assert.throws(() => channel.createEdit("a"), RangeError);
  assert.equal(channel.lastSequence, Number.MAX_SAFE_INTEGER);
});

test("Edit envelope: the sequence survives a reconnect of the same controlId, and the new gate starts at 0", async () => {
  const { messages, onMessage } = recorder();
  const registry = createChannelRegistry({ onMessage });
  const first = registry.connect(CID, FIRST, fakeDotNet(), connected());
  registry.receive(CID, FIRST, snapshot(2, 1, 1));
  assert.equal(first.createEdit("a").sequence, 1);
  assert.equal(first.createEdit("ab").sequence, 2);

  const second = registry.connect(CID, SECOND, fakeDotNet(), connected(1));
  assert.notEqual(second, first);
  assert.equal(messages.length, 3, "the new channel applies its own connected message");
  assert.deepEqual(second.createEdit("abc"),
    { type: "edit", controlId: CID, bindingGeneration: 0, baseRevision: 0, sequence: 3, value: "abc" });
  assert.equal(registry.receive(CID, SECOND, snapshot(2, 5, 5)), "applied", "the new gate started at 0");

  // The replaced channel is closed: it applies nothing and sends nothing.
  const oldDotNet = fakeDotNet();
  const orphan = createControlChannel({ controlId: OTHER, dotnet: oldDotNet, onMessage });
  orphan.close();
  assert.equal(orphan.receive(snapshot(9, 0, 0)), "ignored");
  assert.equal(await orphan.send(click), null);
  assert.equal(oldDotNet.calls.length, 0);
  assert.equal(first.receive(snapshot(9, 0, 0)), "ignored");
  assert.throws(() => first.createEdit("x"));

  registry.disconnect(CID, SECOND);
  const third = registry.connect(CID, FIRST, fakeDotNet(), connected());
  assert.equal(third.createEdit("abcd").sequence, 4, "and survives a disconnect");
});

test("Reconnect: a superseded connection can neither feed nor disconnect the current channel", () => {
  const { messages, onMessage } = recorder();
  const registry = createChannelRegistry({ onMessage });
  registry.connect(CID, FIRST, fakeDotNet(), connected());
  registry.receive(CID, FIRST, snapshot(2, 0, 0));
  registry.connect(CID, SECOND, fakeDotNet(), connected());
  assert.equal(registry.receive(CID, FIRST, value(3, 0, 1)), "ignored", "the old connection's later message");
  assert.equal(registry.receive(CID, SECOND, snapshot(2, 0, 0)), "applied", "is not counted against the new gate");
  registry.disconnect(CID, FIRST);
  assert.equal(registry.receive(CID, SECOND, outcome(3)), "applied", "and the old connection's disconnect is ignored");
  registry.disconnect(CID, SECOND);
  assert.equal(registry.receive(CID, SECOND, outcome(4)), "ignored");
  assert.deepEqual(messages.map(({ message }) => message.type), ["connected", "snapshot", "connected", "snapshot", "outcome"]);
});

test("Unknown control: receive for an id that is not connected is ignored, and a second disconnect is a no-op", () => {
  const { messages, onMessage } = recorder();
  const registry = createChannelRegistry({ onMessage });
  assert.equal(registry.receive(CID, FIRST, outcome(1)), "ignored");
  assert.equal(registry.receive(CID, FIRST, "not json"), "ignored");
  registry.disconnect(CID, FIRST);
  registry.connect(CID, FIRST, fakeDotNet(), connected());
  registry.connect(OTHER, SECOND, fakeDotNet(), connected());
  registry.disconnect(CID, FIRST);
  assert.doesNotThrow(() => registry.disconnect(CID, FIRST));
  assert.equal(registry.receive(CID, FIRST, outcome(2)), "ignored");
  assert.equal(registry.receive(OTHER, SECOND, outcome(2)), "applied", "other controls are untouched");
  assert.deepEqual(messages.map(({ controlId }) => controlId), [CID, OTHER, OTHER]);
});

test("send validates its message and calls only Receive with one JSON string, as interop.json declares", async () => {
  const { channel, dotnet } = channelWith();
  const kindOf = (argument) => {
    if (typeof argument === "string" || typeof argument === "number" || typeof argument === "boolean") return typeof argument;
    if (typeof argument?.invokeMethodAsync === "function") return "dotNetObjectReference";
    return "unsupported";
  };
  const edit = channel.createEdit("a");
  const sent = channel.send(edit);
  assert.equal(dotnet.calls.length, 1);
  const [call] = dotnet.calls;
  assert.equal(call.identifier, "Receive");
  assert.deepEqual(call.args.map(kindOf), interop.endpoint[call.identifier]);
  assert.deepEqual(JSON.parse(call.args[0]), edit);
  call.resolve(null);
  assert.equal(await sent, null);

  await assert.rejects(channel.send(JSON.parse(outcome(1))), TypeError, "a .NET-to-script message");
  await assert.rejects(channel.send({ ...edit, controlId: OTHER }), TypeError, "an Edit for another control");
  await assert.rejects(channel.send({ ...edit, sequence: 0 }), TypeError, "an invalid Edit");
  await assert.rejects(channel.send(null), TypeError);
  assert.equal(dotnet.calls.length, 1, "nothing invalid reached .NET");

  for (const options of [
    { controlId: CID.toUpperCase(), dotnet, onMessage() {} },
    { controlId: CID, dotnet: {}, onMessage() {} },
    { controlId: CID, dotnet, onMessage: null },
  ]) {
    assert.throws(() => createControlChannel(options), TypeError);
  }
});

test("send rejects an Edit whose sequence createEdit did not issue, so sequences are never reused", async () => {
  const { channel, dotnet } = channelWith();
  const edit = channel.createEdit("a");
  await assert.rejects(channel.send({ ...edit, sequence: 2 }), TypeError);
  assert.equal(dotnet.calls.length, 0);
  assert.equal(channel.createEdit("b").sequence, 2);
  const resend = channel.send(edit);
  assert.equal(dotnet.calls.length, 1, "resending an issued Edit is allowed");
  dotnet.calls[0].resolve(null);
  assert.equal(await resend, null);
});

test("Once closed, send resolves null even when the call fails or replies with something that is not text", async () => {
  const { channel, dotnet, messages } = channelWith();
  const failing = channel.send(click);
  const odd = channel.send(click);
  const late = channel.send(click);
  channel.close();
  dotnet.calls[0].reject(new Error("circuit gone"));
  dotnet.calls[1].resolve({ type: "outcome" });
  dotnet.calls[2].resolve(outcome(1));
  assert.equal(await failing, null);
  assert.equal(await odd, null);
  assert.equal(await late, null);
  assert.equal(messages.length, 0);

  const open = channelWith();
  const rejected = open.channel.send(click);
  open.dotnet.calls[0].reject(new Error("circuit gone"));
  await assert.rejects(rejected, /circuit gone/, "an open channel still reports the failure");
});

test("the delivery module provides exactly the module functions in interop.json, with their arities", async () => {
  // .NET calls createDelivery(...).module, which wraps the registry (Story 1.15).
  const { createDelivery } = await loadProtocol();
  const { module } = createDelivery(recorder());
  assert.deepEqual(Object.keys(module).sort(), Object.keys(interop.module).sort());
  for (const [name, args] of Object.entries(interop.module)) {
    assert.equal(module[name].length, args.length, `${name} takes ${args.length} arguments`);
  }
  assert.deepEqual(interop.module.connect, ["string", "string", "dotNetObjectReference", "string", "string"]);
  assert.ok(Object.values(interop.module).flat().every((kind) => ["string", "number", "boolean", "dotNetObjectReference"].includes(kind)));
});

const connectionOf = (trace, step) => step.connection ?? trace.connectionId;

test("crossing fixtures are consistent: every receive takes a message the other side sent before on the same connection", () => {
  for (const file of CROSSINGS) {
    const trace = readFixture(`crossing/${file}`);
    const { steps } = trace;
    steps.forEach((step, index) => {
      const where = `${file} step ${index + 1}`;
      assert.ok(["send", "receive", step.at === "dotnet" ? "dispose" : "disconnect"].includes(step.op), `${where}: unknown op`);
      if (step.op !== "receive") return;
      const sender = step.at === "script" ? "dotnet" : "script";
      const earlier = steps.slice(0, index).filter((other) => other.at === sender && other.op === "send" &&
        connectionOf(trace, other) === connectionOf(trace, step) && (step.at === "dotnet" || other.via === step.via));
      assert.ok(earlier.some((other) => JSON.stringify(other.message) === JSON.stringify(step.message)), `${where}: nothing sent it`);
    });
    steps.forEach((step, index) => {
      if (step.at === "dotnet" && step.via === "reply") {
        assert.deepEqual([steps[index - 1].at, steps[index - 1].op], ["dotnet", "receive"], `${file} step ${index + 1}: a reply follows the receive it answers`);
      }
    });
  }
});

for (const file of CROSSINGS) {
  test(`crossing ${file}: the script replay applies, ignores, and builds Edits as recorded`, async () => {
    const trace = readFixture(`crossing/${file}`);
    const { messages, onMessage } = recorder();
    const registry = createChannelRegistry({ onMessage });
    // One endpoint, channel, and list of sends awaiting a reply per .NET connection.
    const connections = new Map();
    const connection = (id) => {
      if (!connections.has(id)) connections.set(id, { dotnet: fakeDotNet(), channel: null, inFlight: [] });
      return connections.get(id);
    };
    for (const [index, step] of trace.steps.entries()) {
      if (step.at !== "script") continue;
      const where = `${file} step ${index + 1}`;
      const id = connectionOf(trace, step);
      const current = connection(id);
      if (step.op === "disconnect") {
        registry.disconnect(trace.controlId, id);
        continue;
      }
      if (step.op === "send") {
        const edit = current.channel.createEdit(step.message.value);
        assert.deepStrictEqual(edit, step.message, `${where}: the Edit envelope`);
        const call = current.dotnet.calls.length;
        current.inFlight.push({ result: current.channel.send(edit), call });
        assert.equal(current.dotnet.calls[call].identifier, "Receive", where);
        assert.deepStrictEqual(JSON.parse(current.dotnet.calls[call].args[0]), step.message, where);
        continue;
      }
      const before = messages.length;
      let result;
      if (step.via === "connect") {
        current.channel = registry.connect(trace.controlId, id, current.dotnet, JSON.stringify(step.message));
        result = messages.length > before ? "applied" : "ignored";
      } else if (step.via === "receive") {
        result = registry.receive(trace.controlId, id, JSON.stringify(step.message));
      } else {
        assert.equal(step.via, "reply", where);
        const pending = current.inFlight.shift();
        assert.ok(pending, `${where}: no send is waiting for this reply`);
        current.dotnet.calls[pending.call].resolve(JSON.stringify(step.message));
        result = await pending.result;
      }
      assert.equal(result, step.expect, where);
      if (step.expect === "applied") {
        assert.equal(messages.length, before + 1, where);
        assert.deepStrictEqual(messages.at(-1).message, step.message, where);
      } else {
        assert.equal(messages.length, before, where);
      }
    }
    for (const { dotnet, inFlight } of connections.values()) {
      for (const pending of inFlight) dotnet.calls[pending.call].resolve(null);
    }
  });
}

test("retired history is bounded while a returning identity still advances its Edit sequence", async () => {
  const { MAX_RETIRED_CHANNELS } = await loadModules(["./client/src/channel.ts"]);
  const registry = createChannelRegistry({ onMessage() {} });
  const makeId = index => index.toString(16).padStart(32, "0");
  for (let index = 0; index <= MAX_RETIRED_CHANNELS; index++) {
    const id = makeId(index);
    const channel = registry.connect(id, FIRST, fakeDotNet(), connected());
    const count = index === 0 ? 5 : 2;
    for (let edit = 0; edit < count; edit++) channel.createEdit("pending");
    registry.disconnect(id, FIRST);
  }

  const recent = registry.connect(makeId(MAX_RETIRED_CHANNELS - 1), SECOND, fakeDotNet(), connected());
  assert.equal(recent.createEdit("recent").sequence, 3);
  const returned = registry.connect(makeId(0), SECOND, fakeDotNet(), connected());
  assert.equal(returned.createEdit("return").sequence, 6);
  const fresh = registry.connect(OTHER, SECOND, fakeDotNet(), connected());
  assert.equal(fresh.createEdit("fresh").sequence, 6);
});
