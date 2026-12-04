import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { emitCSharp, emitTypeScript } from "../../generator/diagnostics/emit.mjs";
import { generateDiagnostics } from "../../generator/diagnostics/generate.mjs";
import { GENERATED_FILES, loadRegistry } from "../../generator/diagnostics/registry.mjs";

const realRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const LIBRARY = {
  id: "AWC1001", name: "ImmutableParameterChanged", unit: "library", area: "Components", level: "warning",
  developmentThrows: true, message: "{component}.{parameter} cannot change.",
  args: [{ name: "component", kind: "component" }, { name: "parameter", kind: "parameter" }],
  description: "An immutable parameter changed.",
};
const SCRIPT = {
  id: "AWC2001", name: "CoreRegistrationVersionMismatch", unit: "script", area: "Compatibility", level: "warning",
  developmentThrows: false, message: "Version {registeredVersion} is not {expectedVersion}.",
  args: [{ name: "registeredVersion", kind: "version" }, { name: "expectedVersion", kind: "version" }],
  description: "Mismatch.",
};

function fixture(t, entries = [LIBRARY, SCRIPT], files = {}) {
  const root = mkdtempSync(join(tmpdir(), "awc-diagnostics-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, "diagnostics.json"), JSON.stringify({ diagnostics: entries }));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const errorsOf = (root) => loadRegistry({ root }).errors.join("\n");

test("generate writes both files and a second run changes no byte", (t) => {
  const root = fixture(t);
  const first = generateDiagnostics({ root });
  assert.deepEqual(first.errors, []);
  assert.deepEqual(first.written.sort(), Object.values(GENERATED_FILES).sort());
  const before = Object.values(GENERATED_FILES).map((path) => readFileSync(join(root, path), "utf8"));
  const second = generateDiagnostics({ root });
  assert.deepEqual(second.written, []);
  assert.deepEqual(Object.values(GENERATED_FILES).map((path) => readFileSync(join(root, path), "utf8")), before);
  assert.deepEqual(generateDiagnostics({ root, check: true }), { errors: [], stale: [], written: [] });
});

test("output is deterministic: sorted by id, LF only, no timestamps", () => {
  const forward = loadRegistry({ root: realRoot }).entries;
  const shuffled = [...forward].reverse();
  assert.equal(emitCSharp(forward), emitCSharp(shuffled));
  assert.equal(emitTypeScript(forward), emitTypeScript(shuffled));
  for (const text of [emitCSharp(forward), emitTypeScript(forward)]) {
    assert.ok(!text.includes("\r"));
    assert.ok(text.includes("pnpm --filter @awc-ui/blazor generate:diagnostics"));
    assert.ok(!/\b20\d\d-\d\d-\d\d\b/.test(text));
  }
});

test("check on stale output names each stale file and the command, writing nothing", (t) => {
  const root = fixture(t);
  generateDiagnostics({ root });
  writeFileSync(join(root, GENERATED_FILES.typescript), "// hand edit\n");
  const entries = [LIBRARY, SCRIPT, { ...LIBRARY, id: "AWC1002", name: "Other" }];
  writeFileSync(join(root, "diagnostics.json"), JSON.stringify({ diagnostics: entries }));
  const result = generateDiagnostics({ root, check: true });
  assert.deepEqual(result.stale.sort(), Object.values(GENERATED_FILES).sort());
  assert.equal(readFileSync(join(root, GENERATED_FILES.typescript), "utf8"), "// hand edit\n");
});

test("CLI --check fails on stale output and passes when current", (t) => {
  const root = fixture(t);
  // The CLI resolves its own package root, so copy the generator into the fixture.
  cpSync(join(realRoot, "generator/diagnostics"), join(root, "generator/diagnostics"), { recursive: true });
  const run = (...args) => spawnSync(process.execPath, [join(root, "generator/diagnostics/generate.mjs"), ...args], { encoding: "utf8" });
  const stale = run("--check");
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /AwcDiagnostics\.g\.cs/);
  assert.match(stale.stderr, /diagnostics\.ts/);
  assert.match(stale.stderr, /pnpm --filter @awc-ui\/blazor generate:diagnostics/);
  assert.equal(run().status, 0);
  assert.equal(run("--check").status, 0);
});

test("duplicate id or name fails naming the value and both entries", (t) => {
  const id = errorsOf(fixture(t, [LIBRARY, { ...LIBRARY, name: "Other" }]));
  assert.match(id, /duplicate id "AWC1001".*diagnostics\[0\].*diagnostics\[1\]/);
  const name = errorsOf(fixture(t, [LIBRARY, { ...LIBRARY, id: "AWC1002" }]));
  assert.match(name, /duplicate name "ImmutableParameterChanged".*diagnostics\[0\].*diagnostics\[1\]/);
});

test("out-of-range ids fail naming the entry and the required range", (t) => {
  for (const id of ["AWC5001", "AWC0001", "AWC12345"]) {
    assert.match(errorsOf(fixture(t, [{ ...LIBRARY, id }])), new RegExp(`${id}.*"id"`));
  }
  assert.match(errorsOf(fixture(t, [{ ...LIBRARY, id: "AWC2005" }])), /AWC2005.*unit "library".*AWC1000-AWC1999/);
});

test("a raw id from another unit fails naming file, id, and both units", (t) => {
  const root = fixture(t, [LIBRARY, SCRIPT], { "client/src/a.ts": "// see AWC1001\n" });
  assert.match(errorsOf(root), /client\/src\/a\.ts.*AWC1001.*"library".*"script"/);
});

test("an unregistered id in a scanned source fails", (t) => {
  const root = fixture(t, [LIBRARY, SCRIPT], { "src/Awc.Blazor/X.cs": "// AWC1999\n" });
  assert.match(errorsOf(root), /src\/Awc\.Blazor\/X\.cs.*AWC1999.*not in diagnostics\.json/);
});

test("own-unit ids, bin/obj, generated files, tests, and generator/diagnostics are not flagged", (t) => {
  const root = fixture(t, [LIBRARY, SCRIPT], {
    "src/Awc.Blazor/X.cs": "// AWC1001\n",
    "client/src/a.ts": "// AWC2001\n",
    "src/Awc.Blazor/obj/Y.cs": "// AWC9999\n",
    "src/Awc.Blazor/Diagnostics/Generated/AwcDiagnostics.g.cs": "// AWC2001\n",
    "tests/client/z.mjs": "// AWC1001 AWC9999\n",
    "generator/diagnostics/note.mjs": "// AWC1001\n",
  });
  assert.equal(errorsOf(root), "");
});

test("value leaks are rejected: undeclared placeholder, stray brace, unused arg, bad kind, unknown key", (t) => {
  assert.match(errorsOf(fixture(t, [{ ...LIBRARY, message: "{component}.{parameter} {value}" }])), /AWC1001.*"message".*undeclared placeholder \{value\}/);
  assert.match(errorsOf(fixture(t, [{ ...LIBRARY, message: "{component}.{parameter} {" }])), /AWC1001.*"message".*stray brace/);
  assert.match(errorsOf(fixture(t, [{ ...LIBRARY, message: "{component} only" }])), /AWC1001.*"message".*does not use declared arg "parameter"/);
  assert.match(errorsOf(fixture(t, [{ ...LIBRARY, args: [{ name: "component", kind: "value" }, LIBRARY.args[1]] }])), /AWC1001.*"args".*kind "value".*not allowed/);
  assert.match(errorsOf(fixture(t, [{ ...LIBRARY, extra: 1 }])), /AWC1001.*"extra".*unknown key/);
});

test("the real registry loads clean and committed outputs equal a fresh emission", () => {
  const { entries, errors } = loadRegistry({ root: realRoot });
  assert.deepEqual(errors, []);
  assert.ok(entries.some((entry) => entry.id === "AWC1001") && entries.some((entry) => entry.id === "AWC2001"));
  assert.equal(readFileSync(join(realRoot, GENERATED_FILES.csharp), "utf8"), emitCSharp(entries));
  assert.equal(readFileSync(join(realRoot, GENERATED_FILES.typescript), "utf8"), emitTypeScript(entries));
  assert.deepEqual(generateDiagnostics({ root: realRoot, check: true }), { errors: [], stale: [], written: [] });
});

const OUTPUTS = Object.values(GENERATED_FILES);
const readOutputs = (root) => OUTPUTS.map((path) => readFileSync(join(root, path), "utf8"));
function withGenerator(root) {
  cpSync(join(realRoot, "generator/diagnostics"), join(root, "generator/diagnostics"), { recursive: true });
  return (...args) => spawnSync(process.execPath, [join(root, "generator/diagnostics/generate.mjs"), ...args], { encoding: "utf8" });
}

test("the build script's check segment fails on stale output and writes nothing", (t) => {
  const build = JSON.parse(readFileSync(join(realRoot, "package.json"), "utf8")).scripts.build;
  const segment = build.split("&&")[0].trim();
  assert.match(segment, /generate\.mjs --check$/);
  const root = fixture(t);
  withGenerator(root)();
  writeFileSync(join(root, "diagnostics.json"), JSON.stringify({ diagnostics: [LIBRARY, SCRIPT, { ...LIBRARY, id: "AWC1002", name: "Other" }] }));
  const before = readOutputs(root);
  const result = spawnSync("sh", ["-c", segment], { cwd: root, encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.deepEqual(readOutputs(root), before);
});

test("a hand-edited generated file alone is stale and check writes neither file", (t) => {
  const root = fixture(t);
  generateDiagnostics({ root });
  writeFileSync(join(root, GENERATED_FILES.csharp), "// hand edit\n");
  const tsBefore = readFileSync(join(root, GENERATED_FILES.typescript), "utf8");
  assert.deepEqual(generateDiagnostics({ root, check: true }).stale, [GENERATED_FILES.csharp]);
  assert.equal(readFileSync(join(root, GENERATED_FILES.csharp), "utf8"), "// hand edit\n");
  assert.equal(readFileSync(join(root, GENERATED_FILES.typescript), "utf8"), tsBefore);
});

test("an invalid registry writes nothing, in the API and the CLI", (t) => {
  const root = fixture(t);
  const run = withGenerator(root);
  assert.equal(run().status, 0);
  const before = readOutputs(root);
  writeFileSync(join(root, "diagnostics.json"), JSON.stringify({ diagnostics: [LIBRARY, { ...LIBRARY, name: "Other" }] }));
  const result = generateDiagnostics({ root });
  assert.ok(result.errors.length > 0);
  assert.deepEqual(result.written, []);
  assert.deepEqual(readOutputs(root), before);
  const cli = run();
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /duplicate id "AWC1001"/);
  assert.deepEqual(readOutputs(root), before);
});

test("the CLI rejects unknown arguments with exit 2", (t) => {
  const root = fixture(t);
  const result = withGenerator(root)("--chek");
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--chek/);
  assert.throws(() => readFileSync(join(root, GENERATED_FILES.csharp)));
});

test("nested sources are scanned for cross-unit and unregistered ids", (t) => {
  assert.match(errorsOf(fixture(t, [LIBRARY, SCRIPT], { "client/src/deep/er/a.ts": "AWC1001" })), /client\/src\/deep\/er\/a\.ts.*AWC1001/);
  assert.match(errorsOf(fixture(t, [LIBRARY, SCRIPT], { "src/Awc.Blazor/Components/X.cs": "AWC1999" })), /src\/Awc\.Blazor\/Components\/X\.cs.*AWC1999/);
});

test("every scan root and extension detects a foreign id; tests and other extensions do not", (t) => {
  const cases = {
    "src/Awc.Blazor.Ssr/A.cs": true, "src/Awc.Blazor.Ssr/node/a.mjs": true,
    "generator/other.mjs": true, "src/Awc.Blazor/Components/A.razor": true,
    "src/Awc.Blazor/Components/A.txt": false, "client/src/a.js": false,
  };
  for (const [path, detected] of Object.entries(cases)) {
    const errors = errorsOf(fixture(t, [LIBRARY, SCRIPT], { [path]: "// AWC3001 AWC1001 AWC2001" }));
    assert.equal(errors.includes(path), detected, path);
  }
});

test("four units: ts holds only script, c# keeps script private, ssr and generator are not emitted", (t) => {
  const ssr = { ...LIBRARY, id: "AWC3001", name: "SsrThing", unit: "ssr", developmentThrows: false };
  const gen = { ...LIBRARY, id: "AWC4001", name: "GenThing", unit: "generator", developmentThrows: false };
  const root = fixture(t, [LIBRARY, SCRIPT, ssr, gen]);
  assert.deepEqual(generateDiagnostics({ root }).errors, []);
  const [cs, ts] = readOutputs(root);
  assert.ok(ts.includes("AWC2001") && !/AWC1001|AWC3001|AWC4001/.test(ts));
  assert.ok(!/AWC3001|AWC4001|SsrThing|GenThing/.test(cs));
  assert.match(cs, /private static readonly AwcDiagnosticDescriptor CoreRegistrationVersionMismatch/);
  assert.ok(!cs.includes('const string CoreRegistrationVersionMismatch'));
  assert.ok(!cs.includes("static void CoreRegistrationVersionMismatch"));
  assert.match(cs, /"AWC2001" => CoreRegistrationVersionMismatch/);
  assert.ok(!cs.includes('"AWC1001" =>'));
});

test("emitter golden output: count, keyword arg, no args, escaping", () => {
  const entries = [
    { ...LIBRARY, id: "AWC1010", name: "Counted", message: "{count} of {object}", args: [{ name: "count", kind: "count" }, { name: "object", kind: "member" }], description: "Has <b> & stuff\u0085next" },
    { ...LIBRARY, id: "AWC1011", name: "Bare", message: 'Say "hi" \\ caf\u00e9', args: [], developmentThrows: false },
  ];
  const cs = emitCSharp(entries);
  assert.ok(cs.includes("internal static void Counted(this IAwcDiagnostics diagnostics, int count, string @object) =>"));
  assert.ok(cs.includes("diagnostics.Report(AwcDiagnosticDescriptors.Counted, count, @object);"));
  assert.ok(cs.includes("/// <summary>Has &lt;b&gt; &amp; stuff next</summary>"));
  assert.ok(cs.includes("internal static void Bare(this IAwcDiagnostics diagnostics) =>"));
  assert.ok(cs.includes("diagnostics.Report(AwcDiagnosticDescriptors.Bare);"));
  assert.ok(cs.includes('"AWC1011: Say \\"hi\\" \\\\ caf\\u00e9", [], false)'));
  assert.ok(cs.includes('[new("count", "count"), new("object", "member")]'));
  assert.ok(!/[^\x00-\x7f]/.test(cs));
});

test("reserved names, unit ranges, developmentThrows, pre-prefixed messages, bad arg names", (t) => {
  for (const name of ["Find", "LogLevel", "AwcDiagnosticIds", "AwcDiagnosticDescriptors", "AwcDiagnosticsExtensions", "AwcDiagnosticDescriptor", "AwcDiagnosticArg", "Equals", "ReferenceEquals", "ToString", "GetHashCode", "GetType"]) {
    assert.match(errorsOf(fixture(t, [{ ...LIBRARY, name }])), new RegExp(`AWC1001.*"name".*${name}.*reserved`), name);
  }
  assert.match(errorsOf(fixture(t, [{ ...LIBRARY, message: "{diagnostics} {parameter}", args: [{ name: "diagnostics", kind: "member" }, LIBRARY.args[1]] }])), /AWC1001.*"args".*"diagnostics".*reserved/);
  for (const id of ["AWC5001", "AWC0001"]) {
    assert.match(errorsOf(fixture(t, [{ ...LIBRARY, id }])), /unit "library" requires, AWC1000-AWC1999/);
  }
  assert.match(errorsOf(fixture(t, [{ ...SCRIPT, developmentThrows: true }])), /AWC2001.*"developmentThrows".*library/);
  assert.match(errorsOf(fixture(t, [{ ...LIBRARY, message: "AWC1001: {component}.{parameter}" }])), /AWC1001.*"message".*must not start with its ID/);
  const bad = errorsOf(fixture(t, [{ ...LIBRARY, message: "{Bad}", args: [{ name: "Bad", kind: "member" }] }]));
  assert.match(bad, /"args".*invalid name/);
  assert.ok(!/undeclared placeholder/.test(bad));
});

test("ids of invalid entries are not also reported as unregistered", (t) => {
  const errors = errorsOf(fixture(t, [{ ...LIBRARY, name: "lower" }], { "src/Awc.Blazor/X.cs": "// AWC1001" }));
  assert.match(errors, /"name".*PascalCase/);
  assert.ok(!/not in diagnostics\.json/.test(errors));
});

test("a broken symlink in a scanned tree does not throw", (t) => {
  const root = fixture(t, [LIBRARY, SCRIPT], { "client/src/a.ts": "// ok" });
  symlinkSync(join(root, "missing"), join(root, "client/src/.#lock.ts"));
  assert.equal(errorsOf(root), "");
});

for (const kind of ["type", "memberPath"]) {
  test(`${kind} is library-only`, t => {
    const entry = { ...LIBRARY, message: "{identifier}", args: [{ name: "identifier", kind }] };
    assert.equal(errorsOf(fixture(t, [entry])), "");
    for (const [unit, id] of [["script", "AWC2999"], ["ssr", "AWC3999"], ["generator", "AWC4999"]]) {
      assert.match(errorsOf(fixture(t, [{ ...entry, unit, id, developmentThrows: false }])), /valid only for unit "library"/);
    }
  });
}
