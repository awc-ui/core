import { createRequire } from "node:module";
import { bundleOptions } from "../../../packages/blazor/client/build.mjs";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(new URL("../../../packages/blazor/package.json", import.meta.url));
const { build } = require("esbuild");

export function buildTabsAdapter(outfile) {
  return build({
    ...bundleOptions,
    entryPoints: [fileURLToPath(new URL("./adapter.ts", import.meta.url))],
    outfile,
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await buildTabsAdapter(fileURLToPath(new URL("../server/wwwroot/awc/tabs/adapter.mjs", import.meta.url)));
}
