// Validates diagnostics.json and writes (or, with --check, verifies) the committed
// C# and TypeScript constants. Only the generate script writes; the build checks.
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { emitCSharp, emitTypeScript } from "./emit.mjs";
import { GENERATED_FILES, loadRegistry } from "./registry.mjs";

const COMMAND = "pnpm --filter @awc-ui/blazor generate:diagnostics";

// Returns { errors, stale, written }. Writes nothing when errors is not empty.
export function generateDiagnostics({ root, check = false }) {
  const { entries, errors } = loadRegistry({ root });
  if (errors.length > 0) return { errors, stale: [], written: [] };
  const outputs = [
    [GENERATED_FILES.csharp, emitCSharp(entries)],
    [GENERATED_FILES.typescript, emitTypeScript(entries)],
  ];
  const changed = outputs.filter(([path, content]) => {
    const full = join(root, path);
    return !existsSync(full) || readFileSync(full, "utf8") !== content;
  });
  if (check) {
    return { errors: [], stale: changed.map(([path]) => path), written: [] };
  }
  for (const [path, content] of changed) {
    const full = join(root, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content, "utf8");
  }
  return { errors: [], stale: [], written: changed.map(([path]) => path) };
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const unknown = process.argv.slice(2).filter((argument) => argument !== "--check");
  if (unknown.length > 0) {
    console.error(`diagnostics: unknown argument(s) ${unknown.join(" ")}; the only supported argument is --check`);
    process.exit(2);
  }
  const check = process.argv.includes("--check");
  const { errors, stale, written } = generateDiagnostics({ root, check });
  if (errors.length > 0) {
    console.error(`diagnostics: ${errors.length} problem(s), nothing written:`);
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }
  if (stale.length > 0) {
    console.error("diagnostics: generated files are stale (nothing written):");
    for (const path of stale) console.error(`  - ${path}`);
    console.error(`Run \`${COMMAND}\` and commit the result.`);
    process.exit(1);
  }
  if (written.length > 0) console.log(`diagnostics: wrote ${written.join(", ")}`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main();
