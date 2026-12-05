// Version lockstep (AD-10, AD-18): Awc.Blazor's MSBuild Version equals Core's npm version.
// The local changeset command and the manual publish workflow use the same
// version writer. The release invocation also verifies the npm stamp before
// rewriting the single MSBuild <Version> element.
//   node packages/blazor/scripts/sync-version.mjs
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The rule Awc.Blazor.Assets.targets applies to Version: SemVer 2.0 without build metadata, at most 128 characters.
const semver = /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*)?$/;
const element = /<Version>[^<]*<\/Version>/g;

/** Returns `props` with its single <Version> element set to `version`; every other byte is kept. */
export function syncVersion(props, version) {
  if (typeof version !== 'string' || version.length > 128 || !semver.test(version)) {
    throw new Error(`Core's version ${JSON.stringify(version)} is not a SemVer 2.0 version without build metadata of at most 128 characters`);
  }
  const found = props.match(element) ?? [];
  if (found.length !== 1) {
    throw new Error(`Directory.Build.props must have exactly one <Version> element; it has ${found.length}`);
  }
  return props.replace(element, `<Version>${version}</Version>`);
}

/** Syncs `propsPath` to the version in `corePackagePath`; returns { version, changed }. */
export function main({ propsPath, corePackagePath, releaseVersion }) {
  const version = JSON.parse(readFileSync(corePackagePath, 'utf8')).version;
  if (releaseVersion !== undefined && releaseVersion !== version) {
    throw new Error(`RELEASE_VERSION ${JSON.stringify(releaseVersion)} does not match the stamped Core version ${JSON.stringify(version)}`);
  }
  const props = readFileSync(propsPath, 'utf8');
  const next = syncVersion(props, version);
  if (next !== props) writeFileSync(propsPath, next);
  return { version, changed: next !== props };
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  const here = fileURLToPath(new URL('.', import.meta.url));
  try {
    const { version, changed } = main({
      propsPath: resolve(here, '../Directory.Build.props'),
      corePackagePath: resolve(here, '../../core/package.json'),
      releaseVersion: process.argv.includes('--release') ? process.env.RELEASE_VERSION ?? '' : undefined,
    });
    console.log(changed ? `Awc.Blazor Version set to Core's ${version}.` : `Awc.Blazor Version already matches Core's ${version}.`);
  } catch (error) {
    console.error(`sync-version: ${error.message}`);
    process.exitCode = 1;
  }
}
