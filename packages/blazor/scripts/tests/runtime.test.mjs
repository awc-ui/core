import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRuntime, parseRuntimes, runEnvironment } from '../test-on-runtime.mjs';

const listing = (...lines) => lines.join('\n');
const both = (version) => [`Microsoft.AspNetCore.App ${version} [/dotnet/shared/Microsoft.AspNetCore.App]`, `Microsoft.NETCore.App ${version} [/dotnet/shared/Microsoft.NETCore.App]`];

test('parses dotnet --list-runtimes output', () => {
  const runtimes = parseRuntimes(listing(...both('10.0.15'), 'Microsoft.WindowsDesktop.App 10.0.15-rc.1 [/x]'));
  assert.deepEqual(runtimes.map(runtime => [runtime.name, runtime.major, runtime.version]), [
    ['Microsoft.AspNetCore.App', 10, '10.0.15'],
    ['Microsoft.NETCore.App', 10, '10.0.15'],
    ['Microsoft.WindowsDesktop.App', 10, '10.0.15-rc.1'],
  ]);
});

test('the highest installed major with both frameworks passes', () => {
  assert.deepEqual(checkRuntime('10', parseRuntimes(listing(...both('10.0.15')))), { ok: true, error: null });
  assert.equal(checkRuntime('11', parseRuntimes(listing(...both('10.0.15'), ...both('11.0.1')))).ok, true);
});

test('a missing major fails and lists the installed runtimes', () => {
  const result = checkRuntime('11', parseRuntimes(listing(...both('10.0.15'))));
  assert.equal(result.ok, false);
  assert.match(result.error, /Microsoft\.NETCore\.App 11\.x is not installed/);
  assert.match(result.error, /Installed runtimes: Microsoft\.AspNetCore\.App 10\.0\.15, Microsoft\.NETCore\.App 10\.0\.15/);
});

test('a major that is not the highest installed fails', () => {
  const result = checkRuntime('10', parseRuntimes(listing(...both('10.0.15'), ...both('11.0.1'))));
  assert.equal(result.ok, false);
  assert.match(result.error, /not the highest installed major/);
  assert.match(result.error, /11\.0\.1/);
});

test('one framework missing at the major fails', () => {
  const result = checkRuntime('11', parseRuntimes(listing(...both('10.0.15'), 'Microsoft.NETCore.App 11.0.1 [/x]')));
  assert.equal(result.ok, false);
  assert.match(result.error, /Microsoft\.AspNetCore\.App 11\.x is not installed/);
});

test('an invalid major fails', () => {
  assert.equal(checkRuntime('abc', []).ok, false);
});

test('the run environment names the expected major and allows a prerelease-only major', () => {
  const release = parseRuntimes(listing(...both('10.0.15')));
  assert.deepEqual(runEnvironment('10', release, { A: '1' }), { A: '1', AWC_EXPECTED_RUNTIME_MAJOR: '10' });
  const preview = parseRuntimes(listing(...both('10.0.15'), ...both('11.0.0-rc.2.26100.1')));
  assert.deepEqual(runEnvironment('11', preview), { AWC_EXPECTED_RUNTIME_MAJOR: '11', DOTNET_ROLL_FORWARD_TO_PRERELEASE: '1' });
  assert.equal(runEnvironment('10', preview).DOTNET_ROLL_FORWARD_TO_PRERELEASE, undefined);
});
