import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { main, syncVersion } from '../sync-version.mjs';

const props = readFileSync(new URL('../../Directory.Build.props', import.meta.url), 'utf8');

test('rewrites only the <Version> element of the real Directory.Build.props', () => {
  const next = syncVersion(props, '2.3.4-rc.1');
  assert.match(next, /<Version>2\.3\.4-rc\.1<\/Version>/);
  // Every other byte is kept: undoing the one change gives the original back.
  const current = /<Version>([^<]*)<\/Version>/.exec(props)[1];
  assert.equal(next.replace('<Version>2.3.4-rc.1</Version>', `<Version>${current}</Version>`), props);
  assert.equal(next.length - props.length, '2.3.4-rc.1'.length - current.length);
  assert.equal(syncVersion(props, current), props);
});

test('leaves look-alike elements alone and needs exactly one <Version>', () => {
  const sample = '<Project>\n  <PropertyGroup>\n    <VersionPrefix>0.1.0</VersionPrefix>\n    <Version>1.0.0</Version>\n    <AwcProtocolVersion>1</AwcProtocolVersion>\n  </PropertyGroup>\n</Project>\n';
  assert.equal(syncVersion(sample, '1.2.0'), sample.replace('<Version>1.0.0</Version>', '<Version>1.2.0</Version>'));
  assert.throws(() => syncVersion('<Project />', '1.2.0'), /exactly one <Version> element; it has 0/);
  assert.throws(() => syncVersion('<Version>1</Version><Version>2</Version>', '1.2.0'), /it has 2/);
});

test('rejects a Core version the .NET build would reject', () => {
  for (const version of ['', '1.2', '1.2.0+sha', 'v1.2.0', '1.2.0-', '1.0.0-' + 'a'.repeat(123), undefined, '1.2.0</Version><X>']) {
    assert.throws(() => syncVersion(props, version), /not a SemVer 2\.0 version/, String(version));
  }
});

test('main writes Core\'s version only when it differs', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'awc-sync-version-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const propsPath = join(root, 'Directory.Build.props');
  const corePackagePath = join(root, 'package.json');
  writeFileSync(propsPath, props);
  writeFileSync(corePackagePath, JSON.stringify({ name: '@awc-ui/core', version: '9.8.7' }));

  assert.deepEqual(main({ propsPath, corePackagePath }), { version: '9.8.7', changed: true });
  assert.equal(readFileSync(propsPath, 'utf8'), syncVersion(props, '9.8.7'));
  const written = statSync(propsPath).mtimeMs;
  assert.deepEqual(main({ propsPath, corePackagePath }), { version: '9.8.7', changed: false });
  assert.equal(statSync(propsPath).mtimeMs, written);
});

test('release stamping refuses a different or missing Core release version before mutating props', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'awc-release-version-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const propsPath = join(root, 'Directory.Build.props');
  const corePackagePath = join(root, 'package.json');
  writeFileSync(propsPath, props);
  writeFileSync(corePackagePath, JSON.stringify({ name: '@awc-ui/core', version: '9.8.7-rc.1' }));

  const paths = { propsPath, corePackagePath };
  assert.throws(() => main({ ...paths, releaseVersion: '9.8.7-rc.2' }), /does not match the stamped Core version/);
  assert.throws(() => main({ ...paths, releaseVersion: '' }), /does not match the stamped Core version/);
  assert.equal(readFileSync(propsPath, 'utf8'), props);
  assert.deepEqual(main({ ...paths, releaseVersion: '9.8.7-rc.1' }), { version: '9.8.7-rc.1', changed: true });
  assert.equal(readFileSync(propsPath, 'utf8'), syncVersion(props, '9.8.7-rc.1'));
});
