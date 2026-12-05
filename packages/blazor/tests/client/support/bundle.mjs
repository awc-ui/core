// Bundles the control-channel TypeScript for the script tests (Story 1.14).
// Nothing imports it into bridge.ts yet, so src/Awc.Blazor/wwwroot/dist/awc-bridge.js
// does not contain it. The tests bundle it with the shipped bundle's options (exported
// by client/build.mjs) into a temporary file instead, so they run against
// esbuild output, as the bridge tests do (AD-19). No shipped artifact is added.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { bundleOptions } from "../../../client/build.mjs";

export const packageRoot = fileURLToPath(new URL("../../../", import.meta.url));
export const fixturesRoot = join(packageRoot, "protocol", "fixtures");

/** Reads a fixture file by its path under protocol/fixtures/. */
export function readFixture(path) {
  return JSON.parse(readFileSync(join(fixturesRoot, path), "utf8"));
}

/** Imports codec, messages, channel, and the Story 1.15 delivery modules from one esbuild bundle. */
export async function loadProtocol() {
  const directory = mkdtempSync(join(tmpdir(), "awc-protocol-"));
  const outfile = join(directory, "protocol.mjs");
  try {
    await build({
      ...bundleOptions,
      absWorkingDir: packageRoot,
      stdin: {
        contents: [
          'export * from "./client/src/protocol/messages.ts";',
          'export * from "./client/src/protocol/codec.ts";',
          'export * from "./client/src/channel.ts";',
          'export * from "./client/src/delivery.ts";',
          'export * from "./client/src/listen.ts";',
          'export * from "./client/src/script-diagnostics.ts";',
          'export * from "./client/src/generated/diagnostics.ts";',
        ].join("\n"),
        resolveDir: packageRoot,
        sourcefile: "protocol-entry.ts",
        loader: "ts",
      },
      outfile,
    });
    return await import(pathToFileURL(outfile).href);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/**
 * Imports every export of `specifiers` (paths relative to packages/blazor, such
 * as "./client/src/reconcile.ts") from one esbuild bundle built with the shipped
 * bundle's options, as loadProtocol does (Story 1.16).
 */
export async function loadModules(specifiers) {
  const directory = mkdtempSync(join(tmpdir(), "awc-modules-"));
  const outfile = join(directory, "modules.mjs");
  try {
    await build({
      ...bundleOptions,
      absWorkingDir: packageRoot,
      stdin: {
        contents: specifiers.map((specifier) => `export * from ${JSON.stringify(specifier)};`).join("\n"),
        resolveDir: packageRoot,
        sourcefile: "modules-entry.ts",
        loader: "ts",
      },
      outfile,
    });
    return await import(pathToFileURL(outfile).href);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
