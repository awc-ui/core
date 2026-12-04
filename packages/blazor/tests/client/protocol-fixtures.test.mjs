import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fixturesRoot, loadProtocol, readFixture } from "./support/bundle.mjs";

// Story 1.14 (AD-6, AD-22): the script side replays the golden fixtures that
// the C# suite (ProtocolFixtureTests) replays too. They are the only thing that
// keeps the TypeScript codec and the C# records identical.
const protocol = await loadProtocol();
const { parseToScript, parseToDotNet, serialize } = protocol;
const catalog = readFixture("catalog.json");
const parsers = { toScript: parseToScript, toDotNet: parseToDotNet };

// Each script enum list, and the kind and member that carry it on the wire.
const ENUMS = {
  verbosity: { values: protocol.VERBOSITIES, kind: "connected", member: "verbosity" },
  valueDirective: { values: protocol.VALUE_DIRECTIVES, kind: "value", member: "directive" },
  outcomeKind: { values: protocol.OUTCOME_KINDS, kind: "outcome", member: "kind" },
  submitDecision: { values: protocol.SUBMIT_DECISIONS, kind: "submitDecision", member: "decision" },
  nonEditSource: { values: protocol.NON_EDIT_SOURCES, kind: "nonEdit", member: "source" },
  methodResultStatus: { values: protocol.METHOD_RESULT_STATUSES, kind: "methodResult", member: "status" },
  diagnosticScope: { values: protocol.DIAGNOSTIC_SCOPES, kind: "diagnostic", member: "scope" },
};

function sameList(actual, expected, label) {
  const missing = expected.filter((item) => !actual.includes(item));
  const extra = actual.filter((item) => !expected.includes(item));
  assert.deepEqual([...actual], [...expected],
    `${label} differ from catalog.json (missing: ${missing.join(", ") || "none"}; extra: ${extra.join(", ") || "none"})`);
}

const kinds = [
  ...catalog.toScript.map((kind) => ({ kind, direction: "toScript" })),
  ...catalog.toDotNet.map((kind) => ({ kind, direction: "toDotNet" })),
];

// Every fixture file under messages/, with each entry's effective direction.
function fixtureFiles() {
  return readdirSync(join(fixturesRoot, "messages")).sort().map((file) => {
    const document = readFixture(`messages/${file}`);
    const valid = document.valid.map((entry) => ({ ...entry, direction: entry.direction ?? document.direction }));
    return { file, document, valid, invalid: document.invalid };
  });
}

test("the protocol version, kind lists, and enum values equal catalog.json", () => {
  assert.equal(protocol.PROTOCOL_VERSION, catalog.protocol, "PROTOCOL_VERSION differs from catalog.json");
  sameList(protocol.TO_SCRIPT_KINDS, catalog.toScript, ".NET-to-script kinds");
  sameList(protocol.TO_DOTNET_KINDS, catalog.toDotNet, "script-to-.NET kinds");
  sameList(Object.keys(ENUMS), Object.keys(catalog.enums), "enum names");
  for (const [name, { values }] of Object.entries(ENUMS)) sameList(values, catalog.enums[name], `values of enum ${name}`);
});

test("every catalog kind has a fixture file with valid messages of that kind, and no file names another kind", () => {
  for (const { kind, direction } of kinds) {
    assert.ok(existsSync(join(fixturesRoot, "messages", `${kind}.json`)), `kind ${kind} has no fixture file messages/${kind}.json`);
    const document = readFixture(`messages/${kind}.json`);
    assert.equal(document.type, kind, `messages/${kind}.json declares type ${document.type}`);
    assert.equal(document.direction, direction, `kind ${kind} is in the wrong direction`);
    assert.ok(document.valid.length > 0, `kind ${kind} has no valid fixture`);
    for (const entry of document.valid) assert.equal(entry.message.type, kind, `kind ${kind}: valid "${entry.name}" has another type`);
    assert.ok(document.invalid.length > 0, `kind ${kind} has no invalid fixture`);
  }
  const expected = new Set([...kinds.map(({ kind }) => `${kind}.json`), "envelope.json"]);
  for (const file of readdirSync(join(fixturesRoot, "messages"))) {
    assert.ok(expected.has(file), `messages/${file} names no catalog kind`);
  }
});

test("every valid fixture parses and re-serializes to structurally equal JSON", () => {
  const failures = [];
  let count = 0;
  for (const { file, valid } of fixtureFiles()) {
    for (const entry of valid) {
      count++;
      const expected = entry.canonical ?? entry.message;
      try {
        const parsed = parsers[entry.direction](JSON.stringify(entry.message));
        assert.deepStrictEqual(parsed, expected);
        assert.deepStrictEqual(JSON.parse(serialize(parsed)), expected);
      } catch (error) {
        failures.push(`${file}: "${entry.name}": ${error.message.split("\n")[0]}`);
      }
    }
  }
  assert.ok(count > 0);
  assert.deepEqual(failures, []);
});

test("every invalid fixture is rejected with a TypeError naming the expected member, by the parser and by serialize", () => {
  const failures = [];
  let count = 0;
  const rejection = (action) => {
    try {
      action();
    } catch (error) {
      return error;
    }
    return null;
  };
  for (const { file, invalid } of fixtureFiles()) {
    for (const entry of invalid) {
      const where = `${file}: "${entry.name}"`;
      if (typeof entry.member !== "string" || !(entry.direction in parsers)) {
        failures.push(`${where}: needs a direction and an expected member`);
        continue;
      }
      // A duplicate member name is invisible after JSON.parse; .NET checks those entries.
      if (entry.dotnetOnly) continue;
      count++;
      const parsed = rejection(() => parsers[entry.direction](entry.json));
      if (!(parsed instanceof TypeError) || parsed.member !== entry.member) {
        failures.push(`${where}: parser ${parsed ? `named ${parsed.member}` : "accepted it"}, expected ${entry.member}`);
        continue;
      }
      let message;
      try { message = JSON.parse(entry.json); } catch { continue; }
      // serialize picks the direction from `type`, so it can only check kinds of the entry's own direction.
      const kinds = entry.direction === "toScript" ? catalog.toScript : catalog.toDotNet;
      if (message !== null && typeof message === "object" && kinds.includes(message.type)) {
        const serialized = rejection(() => serialize(message));
        if (!(serialized instanceof TypeError) || serialized.member !== entry.member) {
          failures.push(`${where}: serialize ${serialized ? `named ${serialized.member}` : "accepted it"}, expected ${entry.member}`);
        }
      }
    }
  }
  assert.ok(count > 0);
  assert.deepEqual(failures, []);
});

test("nesting beyond the limit fails with a TypeError, never a RangeError", () => {
  const { MAX_DEPTH, ProtocolError } = protocol;
  assert.equal(MAX_DEPTH, 32);
  const deep = "[".repeat(100000) + "]".repeat(100000);
  assert.throws(() => parseToScript(deep), (error) => error instanceof ProtocolError && error.member === "depth");
  let nested = {};
  for (let level = 0; level < 100000; level++) nested = { a: nested };
  const command = (payload) => ({ type: "command", name: "click", payload });
  assert.throws(() => serialize(command(nested)), (error) => error instanceof TypeError && error.member === "depth");
  const cycle = {};
  cycle.self = cycle;
  assert.throws(() => serialize(command(cycle)), (error) => error instanceof TypeError && error.member === "depth");
});

test("toWellFormed replaces only lone surrogates", () => {
  const { toWellFormed } = protocol;
  assert.equal(toWellFormed("a\u{1F600}b"), "a\u{1F600}b");
  assert.equal(toWellFormed("a\ud800b\udc00\ud800"), "a\ufffdb\ufffd\ufffd");
  assert.equal(toWellFormed("\udc00\ud800\udc00"), "\ufffd\u{10000}");
  assert.equal(toWellFormed(""), "");
});

test("every enum value has a valid fixture", () => {
  const files = new Map(fixtureFiles().map((entry) => [entry.document.type, entry]));
  for (const [name, { values, kind, member }] of Object.entries(ENUMS)) {
    const seen = new Set(files.get(kind).valid.map((entry) => entry.message[member]));
    const missing = values.filter((value) => !seen.has(value));
    assert.deepEqual(missing, [], `enum ${name} has values without a valid ${kind} fixture`);
  }
});

test("member order is never significant: a valid fixture in each direction puts type last", () => {
  for (const direction of ["toScript", "toDotNet"]) {
    const typeLast = fixtureFiles().flatMap(({ valid }) => valid)
      .filter((entry) => entry.direction === direction && Object.keys(entry.message).at(-1) === "type");
    assert.ok(typeLast.length > 0, `no ${direction} fixture puts type last`);
  }
});

test("a counter reads by its numeric value, as JSON.parse and the .NET converter both do", () => {
  assert.deepStrictEqual(
    parseToScript('{"type":"outcome","stateVersion":1.0,"sequence":1e0,"kind":"accepted"}'),
    { type: "outcome", stateVersion: 1, sequence: 1, kind: "accepted" });
  assert.deepStrictEqual(
    parseToDotNet('{"type":"edit","controlId":"0123456789abcdef0123456789abcdef","bindingGeneration":-0,"baseRevision":0,"sequence":10e-1,"value":"a"}').sequence,
    1);
});

test("serialize rejects what JSON cannot carry and drops undefined object members", () => {
  const command = (payload) => ({ type: "command", name: "click", payload });
  const cycle = {};
  cycle.self = cycle;
  for (const payload of [() => 1, Number.NaN, Number.POSITIVE_INFINITY, [undefined], cycle, new Date(0), 1n, "\ud800", { ["\udc00"]: 1 }]) {
    assert.throws(() => serialize(command(payload)), TypeError);
  }
  assert.throws(() => serialize(command(undefined)), TypeError);
  assert.throws(() => serialize({ type: "patch" }), TypeError);
  assert.throws(() => serialize(null), TypeError);
  assert.equal(serialize(command({ a: undefined, b: 1 })), '{"type":"command","name":"click","payload":{"b":1}}');
  assert.equal(serialize({ type: "outcome", stateVersion: 2, sequence: 1, kind: "accepted", message: undefined }),
    '{"type":"outcome","stateVersion":2,"sequence":1,"kind":"accepted"}');
});
