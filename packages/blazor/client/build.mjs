// AD-19: bundles the Library script to src/Awc.Blazor/wwwroot/dist/awc-bridge.js
// with esbuild. The output is version-free; Awc.Blazor.Assets.targets maps it to
// _content/Awc.Blazor/v/$(Version)/ (AD-10).
// Type checking runs first through `tsc -p client/tsconfig.json` (see the
// package's `build:script` script). No .NET is involved.
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

/** The esbuild options of the shipped bundle. The script tests bundle with the same options. */
export const bundleOptions = Object.freeze({
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  legalComments: 'none',
  logLevel: 'warning',
});

// Preserve identifiers and syntax so the package audit can inspect the exact shipped program.
const shippedOptions = { ...bundleOptions, minifyWhitespace: true };

const root = fileURLToPath(new URL('../', import.meta.url));

/** The script output folder, relative to packages/blazor. Everything in it is mapped and shipped. */
export const outputDir = 'src/Awc.Blazor/wwwroot/dist';

/** Prototype bundle for the laboratory. It sits outside the RCL's static web assets. */
export const labBridgePath = 'dist/lab/bridge.mjs';

/**
 * The stamp written next to the bundle (Story 1.10, AD-10): the Core version and protocol it
 * was built against and the bundle's SHA-256. Awc.Blazor.Assets.targets fails the .NET build
 * when it is missing or does not match, so a stale script cannot ship. It is not shipped.
 */
export const stampName = 'awc-bridge.stamp.json';

/**
 * The stamp's exact text: one line, keys in this order, LF-terminated. Story 1.16 appends
 * `stylesheetSha256`, the SHA-256 of awc-blazor.css; Story 1.11 then appends `earlySha256`
 * (awc-early.js) and `fontSheetSha256` (awc-fonts.css). Story 2.6 appends
 * `appearanceAssetsSha256` (awc-appearance-assets.js). Each is written only when given, so a
 * stamp without them keeps Story 1.10's form.
 */
export function stampText({ core, protocol, sha256, stylesheetSha256, earlySha256, fontSheetSha256, appearanceAssetsSha256 }) {
  const stamp = { core, protocol, sha256 };
  for (const [key, value] of Object.entries({ stylesheetSha256, earlySha256, fontSheetSha256, appearanceAssetsSha256 })) {
    if (value !== undefined) stamp[key] = value;
  }
  return `${JSON.stringify(stamp)}\n`;
}

function coreVersion() {
  const manifest = join(root, 'node_modules/@awc-ui/core/package.json');
  try {
    return JSON.parse(readFileSync(manifest, 'utf8')).version;
  } catch (error) {
    throw new Error(`Cannot read Core's version from ${manifest} (${error.message}). Install the workspace with: pnpm install`);
  }
}

// AwcProtocolVersion from Directory.Build.props when it is a positive integer, else null.
function protocolVersion() {
  const value = /<AwcProtocolVersion>\s*([^<]*?)\s*<\/AwcProtocolVersion>/.exec(readFileSync(join(root, 'Directory.Build.props'), 'utf8'))?.[1];
  return value !== undefined && /^[1-9][0-9]{0,9}$/.test(value) && Number(value) <= 2147483647 ? Number(value) : null;
}

function validateProtocolVersion(protocol) {
  if (protocol === null) return; // MSBuild diagnoses an absent or syntactically invalid property.
  const catalog = JSON.parse(readFileSync(join(root, 'protocol/fixtures/catalog.json'), 'utf8')).protocol;
  const script = readFileSync(join(root, 'client/src/protocol/messages.ts'), 'utf8');
  const version = /^export const PROTOCOL_VERSION = ([1-9][0-9]*);$/m.exec(script)?.[1];
  if (catalog !== protocol || Number(version) !== protocol) {
    throw new Error(`Blazor protocol mismatch. Align AwcProtocolVersion (${protocol}), catalog.json (${catalog}) and PROTOCOL_VERSION (${version ?? 'unreadable'}) before packing.`);
  }
}

// Builds only when run as `node client/build.mjs`, not when a test imports the options.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const core = coreVersion();
  const protocol = protocolVersion();
  validateProtocolVersion(protocol);
  // Empty the output folder before anything is written to it, so no leftover of an earlier
  // build is mapped and shipped. Every write to it (the bundle, the stamp, copied files) comes after.
  rmSync(join(root, outputDir), { recursive: true, force: true });
  const outfile = `${outputDir}/awc-bridge.js`;
  await build({
    ...shippedOptions,
    absWorkingDir: root,
    entryPoints: ['client/src/library-entry.ts'],
    outfile,
  });
  await build({
    ...bundleOptions,
    absWorkingDir: root,
    entryPoints: ['client/src/bridge.ts'],
    outfile: labBridgePath,
  });
  // Story 1.11: the early module MdHead links, a separate bundle with the same options.
  await build({
    ...shippedOptions,
    absWorkingDir: root,
    entryPoints: ['client/src/early.ts'],
    outfile: `${outputDir}/awc-early.js`,
  });
  const appearanceBundle = `${outputDir}/awc-appearance-assets.js`;
  await build({
    ...shippedOptions,
    absWorkingDir: root,
    entryPoints: ['client/src/appearance-entry.ts'],
    outfile: appearanceBundle,
  });
  await build({
    ...shippedOptions,
    absWorkingDir: root,
    entryPoints: ['client/src/initializer.ts'],
    outfile: `${outputDir}/AWCUI.Blazor.lib.module.js`,
  });
  // Story 1.16: the Library stylesheet (the Shell rule) ships beside the bundle, and the stamp records it.
  const stylesheet = join(root, dirname(outfile), 'awc-blazor.css');
  copyFileSync(join(root, 'client/src/awc-blazor.css'), stylesheet);
  // Story 1.11: the font sheet MdHead links ships beside it, unchanged.
  copyFileSync(join(root, 'client/src/awc-fonts.css'), join(root, dirname(outfile), 'awc-fonts.css'));
  const sha256 = createHash('sha256').update(readFileSync(join(root, outfile))).digest('hex');
  const stylesheetSha256 = createHash('sha256').update(readFileSync(stylesheet)).digest('hex');
  // Story 1.11: the stamp also ties the early module and the font sheet to this build.
  const earlySha256 = createHash('sha256').update(readFileSync(join(root, outputDir, 'awc-early.js'))).digest('hex');
  const fontSheetSha256 = createHash('sha256').update(readFileSync(join(root, outputDir, 'awc-fonts.css'))).digest('hex');
  const appearanceAssetsSha256 = createHash('sha256').update(readFileSync(join(root, appearanceBundle))).digest('hex');
  writeFileSync(join(root, outputDir, stampName), stampText({ core, protocol, sha256, stylesheetSha256, earlySha256, fontSheetSha256, appearanceAssetsSha256 }));
}
