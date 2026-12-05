// Generator entry point (AD-3, FR-51). Reads only metadata/awc-components.json
// and generator/overrides/ (plus the diagnostics registry for its own messages),
// validates that every member of each emitted kind is mapped, classified, or
// deferred, and writes (or, with --check, verifies) the committed
// src/Awc.Blazor/Components/Generated/*.g.cs and client/src/generated/metadata.ts.
// Only `generate` writes; the build runs `--check`. Node built-ins only, no .NET.
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadRegistry } from "./diagnostics/registry.mjs";
import { COMMAND, GENERATED_DIRECTORY, csString, emitAll } from "./emit.mjs";
import { checkInputs, loadInputs } from "./inputs.mjs";
import { buildModel } from "./model.mjs";

const tool = (text) => ({ id: null, name: null, args: {}, detail: null, text });

/**
 * Pure core: validated inputs plus registry entries to outputs. `inputs` is the
 * result of loadInputs/checkInputs. Returns { problems, outputs, kinds }; outputs
 * is empty when problems is not.
 */
export function build({ inputs, registry }) {
  const problems = inputs.errors.map(tool);
  if (!inputs.metadata || !inputs.overrides) return { problems, outputs: [], kinds: [] };
  const model = buildModel({ metadata: inputs.metadata, overrides: inputs.overrides, registry, csString });
  problems.push(...model.problems);
  if (problems.length > 0) return { problems, outputs: [], kinds: [] };
  return { problems, outputs: emitAll(model.kinds, inputs.metadata.components), kinds: model.kinds };
}

/** In-memory variant of build for parsed inputs (tests). */
export function buildFromDocuments({ metadata, binding, helpers, components, registry }) {
  return build({ inputs: checkInputs({ metadata, binding, helpers, components }), registry });
}

/**
 * Returns { problems, stale, written, removed }. Writes nothing when problems is
 * not empty or when check is true. The generator owns every *.g.cs in
 * Components/Generated/: an unexpected one is stale, and generate removes it.
 */
export function generate({ root, check = false }) {
  // Only the messages are needed; the diagnostics --check build step runs the source scan.
  const { entries, errors } = loadRegistry({ root, scan: false });
  if (errors.length > 0) {
    return { problems: errors.map((error) => tool(`diagnostics registry: ${error}`)), stale: [], written: [], removed: [] };
  }
  const { problems, outputs } = build({ inputs: loadInputs({ root }), registry: entries });
  if (problems.length > 0) return { problems, stale: [], written: [], removed: [] };

  // An extra is any *.g.cs whose exact name is not expected, including one that differs
  // only in case (the same file on a case-insensitive filesystem), so extras are removed
  // before anything is compared or written.
  const expected = new Set(outputs.map(([path]) => path));
  const directory = join(root, GENERATED_DIRECTORY);
  const extra = existsSync(directory)
    ? readdirSync(directory).sort().filter((name) => /\.g\.cs$/i.test(name)).map((name) => `${GENERATED_DIRECTORY}/${name}`).filter((path) => !expected.has(path))
    : [];
  const differs = () => outputs.filter(([path, content]) => {
    const full = join(root, path);
    return !existsSync(full) || readFileSync(full, "utf8") !== content;
  });
  if (check) return { problems: [], stale: [...differs().map(([path]) => path), ...extra], written: [], removed: [] };
  for (const path of extra) rmSync(join(root, path));
  const changed = differs();
  for (const [path, content] of changed) {
    const full = join(root, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content, "utf8");
  }
  return { problems: [], stale: [], written: changed.map(([path]) => path), removed: extra };
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const unknown = process.argv.slice(2).filter((argument) => argument !== "--check");
  if (unknown.length > 0) {
    console.error(`generate: unknown argument(s) ${unknown.join(" ")}; the only supported argument is --check`);
    process.exit(2);
  }
  const check = process.argv.includes("--check");
  const { problems, stale, written, removed } = generate({ root, check });
  if (problems.length > 0) {
    console.error(`generate: ${problems.length} problem(s), nothing written:`);
    for (const problem of problems) console.error(`  - ${problem.text}`);
    process.exit(1);
  }
  if (stale.length > 0) {
    console.error("generate: generated files are stale (nothing written):");
    for (const path of stale) console.error(`  - ${path}`);
    console.error(`Run \`${COMMAND}\` and commit the result.`);
    process.exit(1);
  }
  if (written.length > 0) console.log(`generate: wrote ${written.join(", ")}`);
  if (removed.length > 0) console.log(`generate: removed ${removed.join(", ")}`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main();
