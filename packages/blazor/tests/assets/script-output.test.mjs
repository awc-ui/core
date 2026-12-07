import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { stampName, stampText } from '../../client/build.mjs';
import { findTextHooks } from '../../scripts/test-hooks.mjs';

// AD-10 (Story 1.10): esbuild writes the Library script, version-free, into the RCL's
// wwwroot/dist; Awc.Blazor.Assets.targets maps it to _content/Awc.Blazor/v/<Version>/.
// The script names no versioned folder itself and no root-absolute path, so it resolves
// against the app's base URI wherever it is served. No .NET is involved.
const build = fileURLToPath(new URL('../../src/Awc.Blazor/wwwroot/dist/awc-bridge.js', import.meta.url));

const quote = String.raw`["'\x60]`;
const findings = [
  ['a v/<digit> path segment', new RegExp(String.raw`(?:^|[/"'\x60])v/[0-9]`, 'm')],
  ['a root-absolute static import (from "/)', new RegExp(String.raw`(?:^|[^\w$])from\s*${quote}/`, 'm')],
  ['a root-absolute side-effect import (import "/)', new RegExp(String.raw`(?:^|[^\w$.])import\s*${quote}/`, 'm')],
  ['a root-absolute dynamic import (import("/)', new RegExp(String.raw`(?:^|[^\w$.])import\s*\(\s*${quote}/`, 'm')],
  ['a root-absolute URL (new URL("/)', new RegExp(String.raw`new\s+URL\s*\(\s*${quote}/`, 'm')],
  ['a root-absolute fetch (fetch("/)', new RegExp(String.raw`(?:^|[^\w$])fetch\s*\(\s*${quote}/`, 'm')],
  ['a root-absolute worker (new Worker("/)', new RegExp(String.raw`new\s+(?:Shared)?Worker\s*\(\s*${quote}/`, 'm')],
  ['a root-absolute import.meta.resolve("/)', new RegExp(String.raw`import\.meta\.resolve\s*\(\s*${quote}/`, 'm')],
  // Any string or template literal that starts with / and a path character, such as "/_content/" or `/${base}`.
  ['a string or template literal starting with /', new RegExp(String.raw`${quote}/[\w.~%@$-]`, 'm')],
  ['a templated version folder (v/${)', /v\/\$\{/m],
];

function scan(source) {
  return findings.filter(([, pattern]) => pattern.test(source)).map(([name]) => name);
}

test('the Library script is built into the RCL wwwroot/dist', () => {
  assert.ok(existsSync(build), `missing ${build}; run pnpm --filter @awc-ui/blazor build`);
  const source = readFileSync(build, 'utf8');
  assert.match(source, /function createLibrary\(/);
});

test('the scan catches versioned folders and root-absolute specifiers', () => {
  for (const sample of [
    'import { a } from "/_content/Awc.Blazor/a.js";',
    "export * from '/x.js';",
    'import "/side-effect.js";',
    'await import("/_content/Awc.Blazor/x.js");',
    'await import ( `/x.js`);',
    'new URL("/x.js", location.href);',
    "fetch('/api');",
    'const base = "_content/Awc.Blazor/v/1.1.0/";',
    "const base = 'v/2/';",
    'const path = "/_content/Awc.Blazor/x.js";',
    "const api = '/api';",
    'const well = "/.well-known/x";',
    'const url = `/${base}/x.js`;',
    'const folder = `_content/Awc.Blazor/v/${version}/`;',
    'new Worker("/worker.js");',
    "new SharedWorker('/worker.js', { type: 'module' });",
    'import.meta.resolve("/x.js");',
  ]) {
    assert.notDeepEqual(scan(sample), [], `scan missed: ${sample}`);
  }
  for (const sample of [
    'import { a } from "./p-x.js";',
    'await import("./x.js");',
    'new URL("./x.js", import.meta.url);',
    'fetch(url);',
    'const half = v/2;',
    'const path = "dist/v2/";',
    'const separator = "/";',
    "const parts = name.split('/');",
    'const relative = `${base}/x.js`;',
    'const pair = "a/b";',
    'new Worker(new URL("./worker.js", import.meta.url));',
    'import.meta.resolve("./x.js");',
    'const pattern = /\\/v\\//;',
    'const rate = total / 2;',
  ]) {
    assert.deepEqual(scan(sample), [], `false positive: ${sample}`);
  }
});

test('the built script has no versioned path segment and no root-absolute specifier or URL', () => {
  const found = scan(readFileSync(build, 'utf8'));
  assert.deepEqual(found, [], `src/Awc.Blazor/wwwroot/dist/awc-bridge.js contains ${found.join(', ')}`);
});

// Story 1.10: client/build.mjs stamps the bundle; Awc.Blazor.Assets.targets refuses a missing or
// stale stamp, so a script built against another Core version or changed afterwards cannot ship.
test('the build stamps the bundle with its Core version, protocol, and SHA-256', () => {
  const stamp = fileURLToPath(new URL(`../../src/Awc.Blazor/wwwroot/dist/${stampName}`, import.meta.url));
  assert.ok(existsSync(stamp), `missing ${stamp}; run pnpm --filter @awc-ui/blazor build`);
  const core = JSON.parse(readFileSync(fileURLToPath(new URL('../../node_modules/@awc-ui/core/package.json', import.meta.url)), 'utf8')).version;
  const protocol = Number(/<AwcProtocolVersion>([^<]*)<\/AwcProtocolVersion>/.exec(readFileSync(fileURLToPath(new URL('../../Directory.Build.props', import.meta.url)), 'utf8'))[1]);
  const sha256 = createHash('sha256').update(readFileSync(build)).digest('hex');
  // Story 1.16: the stamp also records the stylesheet copied beside the bundle.
  const stylesheetSha256 = createHash('sha256').update(readFileSync(fileURLToPath(new URL('../../src/Awc.Blazor/wwwroot/dist/awc-blazor.css', import.meta.url)))).digest('hex');
  // Story 1.11: and the early module and the font sheet MdHead links.
  const hashOf = (file) => createHash('sha256').update(readFileSync(fileURLToPath(new URL(`../../src/Awc.Blazor/wwwroot/dist/${file}`, import.meta.url)))).digest('hex');
  const earlySha256 = hashOf('awc-early.js');
  const fontSheetSha256 = hashOf('awc-fonts.css');
  const appearanceAssetsSha256 = hashOf('awc-appearance-assets.js');
  assert.equal(readFileSync(stamp, 'utf8'), stampText({ core, protocol, sha256, stylesheetSha256, earlySha256, fontSheetSha256, appearanceAssetsSha256 }));
  // The exact form the MSBuild check parses: one line, keys in order, LF.
  assert.match(readFileSync(stamp, 'utf8'), /^\{"core":"[^"]+","protocol":[1-9][0-9]*,"sha256":"[0-9a-f]{64}","stylesheetSha256":"[0-9a-f]{64}","earlySha256":"[0-9a-f]{64}","fontSheetSha256":"[0-9a-f]{64}","appearanceAssetsSha256":"[0-9a-f]{64}"\}\n$/);
  // Without the optional hashes the stamp keeps Story 1.10's form, and each is written only when given.
  assert.equal(stampText({ core: '1.1.0', protocol: 1, sha256: 'a'.repeat(64) }), `{"core":"1.1.0","protocol":1,"sha256":"${'a'.repeat(64)}"}\n`);
  assert.equal(stampText({ core: '1.1.0', protocol: 1, sha256: 'a'.repeat(64), stylesheetSha256: 'b'.repeat(64) }), `{"core":"1.1.0","protocol":1,"sha256":"${'a'.repeat(64)}","stylesheetSha256":"${'b'.repeat(64)}"}\n`);
});


test('the initializer has no root-absolute specifier or URL', () => {
  const source = readFileSync(new URL('../../src/Awc.Blazor/wwwroot/dist/AWCUI.Blazor.lib.module.js', import.meta.url), 'utf8');
  assert.deepEqual(findings.filter(([name, pattern]) => !name.includes('path segment') && !name.includes('version folder') && pattern.test(source)), []);
});


test('the standalone appearance observer has no test switches or hardwired asset paths', () => {
  const source = readFileSync(new URL('../../src/Awc.Blazor/wwwroot/dist/awc-appearance-assets.js', import.meta.url), 'utf8');
  assert.deepEqual(scan(source), []);
  assert.deepEqual(findTextHooks(source), []);
});
