import assert from "node:assert/strict";
import { test } from "node:test";
import { loadProtocol, readFixture } from "./support/bundle.mjs";

// Story 1.15 (AD-17, FR-64): the script's diagnostics reporter, through the
// delivery surface. The console is injected; the endpoints are fakes whose
// calls stay pending; no timers.
const {
  createDelivery, createScriptDiagnostics, diagnostics, formatDiagnostic, isDiagnosticArg,
  DIAGNOSTIC_ARG_MAX_LENGTH, DIAGNOSTIC_ARG_PATTERNS, DIAGNOSTIC_COUNT_MAX, MAX_BUFFERED,
} = await loadProtocol();

const A = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const B = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const ERROR = diagnostics.messageTooLarge;
const WARNING = diagnostics.coreRegistrationVersionMismatch;
const INFORMATION = { id: "AWC2998", level: "information", message: "AWC2998: Probe {member}.", args: [{ name: "member", kind: "member" }] };
const DEBUG = { id: "AWC2999", level: "debug", message: "AWC2999: Probe {count}.", args: [{ name: "count", kind: "count" }] };
const QUIET = { error() {}, warn() {}, info() {}, debug() {} };

function fakeDotNet({ fail = false } = {}) {
  const calls = [];
  return {
    calls,
    invokeMethodAsync(identifier, json) {
      calls.push(JSON.parse(json));
      return fail ? Promise.reject(new Error("circuit gone")) : new Promise(() => {});
    },
  };
}

async function flush() {
  for (let index = 0; index < 20; index++) await null;
}

const connected = (verbosity) => JSON.stringify({ type: "connected", stateVersion: 1, environment: "Development", verbosity });
const diagnostic = (descriptor, args, page = false) =>
  page ? { type: "diagnostic", id: descriptor.id, args, scope: "page" } : { type: "diagnostic", id: descriptor.id, args };

function harness() {
  const lines = [];
  const output = {
    error: (text) => lines.push(["error", text]),
    warn: (text) => lines.push(["warn", text]),
    info: (text) => lines.push(["info", text]),
    debug: (text) => lines.push(["debug", text]),
  };
  const delivery = createDelivery({ onMessage() {}, console: output });
  let next = 0;
  const connect = (controlId, verbosity = "warning", options) => {
    const endpoint = fakeDotNet(options);
    delivery.module.connect(controlId, (++next).toString(16).padStart(32, "0"), endpoint, connected(verbosity), "server");
    return endpoint;
  };
  return { delivery, lines, connect };
}

test("Diagnostics in S: before connect the console writes error and warning and keeps every entry; connect sends them once; then its verbosity applies", async () => {
  const { delivery, lines, connect } = harness();
  delivery.report(ERROR, ["edit", "awc-text-field", 40000, 31744], { controlId: A });
  delivery.report(WARNING, ["1.0.0", "1.1.0"]);
  delivery.report(DEBUG, [3], { controlId: A });
  delivery.report(INFORMATION, ["edit.value"]);
  assert.deepEqual(lines, [
    ["error", formatDiagnostic(ERROR, ["edit", "awc-text-field", "40000", "31744"])],
    ["warn", formatDiagnostic(WARNING, ["1.0.0", "1.1.0"])],
  ]);
  assert.match(lines[0][1], /^AWC2002: A control-channel edit message of awc-text-field was not sent: its 40000 bytes exceed the 31744-byte limit of the Blazor Server transport/);

  const endpoint = connect(A, "error");
  assert.deepEqual(endpoint.calls, [
    diagnostic(ERROR, ["edit", "awc-text-field", "40000", "31744"]),
    diagnostic(WARNING, ["1.0.0", "1.1.0"], true),
    diagnostic(DEBUG, ["3"]),
    diagnostic(INFORMATION, ["edit.value"], true),
  ], "entries reported for no control are page-level");

  delivery.report(WARNING, ["2.0.0", "2.1.0"]);
  delivery.report(DEBUG, [4], { controlId: A });
  assert.equal(lines.length, 2, "below the connected verbosity the console writes nothing");
  delivery.report(ERROR, ["command", "awc-text-field", 50000, 31744], { controlId: A });
  assert.equal(lines.length, 3);
  assert.equal(lines[2][0], "error");
  assert.equal(endpoint.calls.length, 7, "the console verbosity never filters what .NET receives");
});

test("Diagnostics in S: at most 32 entries are kept before connect; a later one is written but not kept", () => {
  assert.equal(MAX_BUFFERED, 32);
  const { delivery, lines, connect } = harness();
  for (let index = 0; index < 33; index++) delivery.report(WARNING, [`1.0.${index}`, "1.1.0"]);
  assert.equal(lines.length, 33);
  const endpoint = connect(A);
  assert.equal(endpoint.calls.length, 32);
  assert.deepEqual(endpoint.calls.at(-1).args, ["1.0.31", "1.1.0"]);
});

test("Diagnostics in S: after a connect, entries waiting for a control that never connects give way, oldest first", async () => {
  const { delivery, connect } = harness();
  delivery.report(WARNING, ["0.0.1", "1.1.0"], { controlId: B });
  delivery.report(WARNING, ["0.0.2", "1.1.0"], { controlId: B });
  connect(A, "warning", { fail: true });
  delivery.edit(A, "a"); // rejected: A stops, and its ControlStopped report waits for A
  await flush();
  // No channel can take reports now: 3 entries wait, and 29 page-level ones fill the buffer.
  for (let index = 0; index < 30; index++) delivery.report(WARNING, [`2.0.${index}`, "1.1.0"]);
  const b = connect(B);
  const sent = b.calls.map((call) => call.args[0]);
  assert.ok(!sent.includes("0.0.1"), "B's oldest waiting entry gave way to the 30th page-level one");
  assert.deepEqual([sent[0], sent.at(-1), sent.length], ["0.0.2", "2.0.29", 31]);
});

test("Diagnostics in S: verbosity none silences the console, and logged entries are not written again", () => {
  const { delivery, lines, connect } = harness();
  delivery.report(ERROR, ["edit", "md-x", 1, 1], { logged: true });
  assert.equal(lines.length, 0);
  const endpoint = connect(A, "none");
  delivery.report(ERROR, ["edit", "md-x", 2, 1], { controlId: A });
  delivery.report(WARNING, ["1.0.0", "1.1.0"]);
  assert.equal(lines.length, 0);
  assert.deepEqual(endpoint.calls.map((call) => call.args.at(-2) ?? call.args[0]), ["1", "2", "1.0.0"]);

  connect(B, "debug");
  delivery.report(DEBUG, [1]);
  assert.deepEqual(lines, [["debug", "AWC2999: Probe 1."]], "the latest connect sets the verbosity");
});

test("Diagnostics in S: a control's entries wait for its own connect; page-level ones go with the next connect, then through any connected channel", () => {
  const { delivery, connect } = harness();
  delivery.report(WARNING, ["1.0.0", "1.1.0"], { controlId: B });
  delivery.report(WARNING, ["2.0.0", "2.1.0"], { controlId: A });
  delivery.report(WARNING, ["3.0.0", "3.1.0"]);
  const a = connect(A);
  assert.deepEqual(a.calls.map((call) => [call.args[0], call.scope]), [["2.0.0", undefined], ["3.0.0", "page"]]);

  delivery.report(WARNING, ["4.0.0", "4.1.0"], { controlId: "dddddddddddddddddddddddddddddddd" });
  assert.equal(a.calls.at(-1).args[0], "4.0.0", "a control that is not connected reports through any connected channel");
  const b = connect(B);
  assert.deepEqual(b.calls.map((call) => call.args[0]), ["1.0.0"]);
  delivery.report(WARNING, ["5.0.0", "5.1.0"], { controlId: B });
  assert.equal(b.calls.at(-1).args[0], "5.0.0", "a connected control's channel carries its reports");
  assert.equal(a.calls.length, 3);
});

test("Diagnostics in S: with A stopped and B connected, reports naming A and page-level ones go through B", async () => {
  const { delivery, connect } = harness();
  const a = connect(A, "warning", { fail: true });
  const b = connect(B);
  delivery.edit(A, "a"); // rejected: A stops and reports ControlStopped through B
  await flush();
  assert.equal(delivery.pendingEdit(A).value, "a");
  const before = a.calls.length;
  delivery.report(WARNING, ["1.0.0", "1.1.0"], { controlId: A });
  delivery.report(WARNING, ["2.0.0", "2.1.0"]);
  assert.equal(a.calls.length, before, "nothing more goes through A");
  assert.deepEqual(b.calls.map((call) => [call.id, call.args[0], call.scope]), [
    [diagnostics.controlStopped.id, "awc-shell", undefined],
    [WARNING.id, "1.0.0", undefined],
    [WARNING.id, "2.0.0", "page"],
  ]);
});

test("Diagnostics in S: a rejected diagnostic send is dropped and blocks nothing", async () => {
  const { delivery, connect } = harness();
  const endpoint = connect(A, "warning", { fail: true });
  delivery.report(WARNING, ["1.0.0", "1.1.0"], { controlId: A });
  await flush();
  delivery.edit(A, "a");
  assert.equal(endpoint.calls.at(-1).type, "edit", "the control was not stopped by the failed diagnostic");
  await flush();
  assert.equal(delivery.pendingEdit(A).value, "a", "the Edit's own failure stops it");
});

test("The argument rules equal the shared fixture that .NET replays with, and each sample is judged as recorded", () => {
  const rules = readFixture("diagnostic-args.json");
  assert.equal(DIAGNOSTIC_ARG_MAX_LENGTH, rules.maxLength);
  assert.equal(DIAGNOSTIC_COUNT_MAX, rules.countMax);
  assert.deepEqual(Object.keys(DIAGNOSTIC_ARG_PATTERNS).sort(), Object.keys(rules.patterns).sort());
  for (const [kind, pattern] of Object.entries(rules.patterns)) {
    assert.equal(DIAGNOSTIC_ARG_PATTERNS[kind].source, `^${pattern}$`, kind);
    assert.equal(DIAGNOSTIC_ARG_PATTERNS[kind].flags, "", kind);
  }
  assert.ok(rules.samples.length > 30);
  for (const { kind, text, valid } of rules.samples) {
    assert.equal(isDiagnosticArg(kind, text), valid, `${kind} ${JSON.stringify(text)}`);
  }
});

test("report rejects an invalid descriptor or argument before anything is written or sent", () => {
  const { delivery, lines } = harness();
  assert.throws(() => delivery.report(WARNING, ["1.0.0"]), TypeError, "wrong arity");
  assert.throws(() => delivery.report(WARNING, ["1.0.0", ""]), TypeError, "empty argument");
  assert.throws(() => delivery.report(WARNING, ["1.0.0", "1 0"]), TypeError, "breaks the version rule");
  assert.throws(() => delivery.report(INFORMATION, ["a".repeat(65)]), TypeError, "over 64 characters");
  assert.throws(() => delivery.report(DEBUG, [-1]), TypeError, "negative count");
  assert.throws(() => delivery.report(DEBUG, [1.5]), TypeError, "fractional count");
  assert.throws(() => delivery.report(DEBUG, [2 ** 31]), TypeError, "a count over int");
  assert.throws(() => delivery.report(WARNING, [1, "1.0.0"]), TypeError, "a number for a non-count");
  assert.throws(() => delivery.report(ERROR, ["edit", "MdTextField", 1, 1]), TypeError, "a tag that is not a custom element name");
  assert.throws(() => delivery.report({ ...DEBUG, id: "AWC1001" }, [1]), TypeError, "a library id");
  assert.throws(() => delivery.report({ ...DEBUG, level: "trace" }, [1]), TypeError, "an unknown level");
  assert.throws(() => delivery.report(DEBUG, [1], { controlId: 1 }), TypeError);
  assert.equal(lines.length, 0);

  const sent = [];
  const reporter = createScriptDiagnostics({ transport: (message, controlId) => (sent.push({ message, controlId }), true), console: QUIET });
  reporter.report(DEBUG, ["7"], { controlId: A });
  assert.deepEqual(sent, [{ message: diagnostic(DEBUG, ["7"]), controlId: A }], "a count may come as its decimal string");
  assert.throws(() => reporter.connected(A, "loud"), TypeError);
  assert.throws(() => createScriptDiagnostics({}), TypeError);
  assert.equal(formatDiagnostic({ ...DEBUG, message: "{count} {count} {other}" }, ["{count}"]), "{count} {count} {other}", "one pass, unknown names kept");
});

test("The reporter needs all four console writers, and a writer that throws is ignored", () => {
  const transport = () => true;
  for (const missing of ["error", "warn", "info", "debug"]) {
    const output = { ...QUIET };
    delete output[missing];
    assert.throws(() => createScriptDiagnostics({ transport, console: output }), TypeError, missing);
  }
  const sent = [];
  const reporter = createScriptDiagnostics({
    transport: (message) => (sent.push(message), true),
    console: { ...QUIET, warn() { throw new Error("console failed"); } },
  });
  assert.doesNotThrow(() => reporter.report(WARNING, ["1.0.0", "1.1.0"]));
  assert.equal(sent.length, 1, "the report still reaches .NET");
});
