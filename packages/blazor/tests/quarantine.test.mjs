import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// FR-47: replacement evidence stays in the ledger after the prototype harness retires.
const quarantine = JSON.parse(readFileSync(new URL('./quarantine.json', import.meta.url), 'utf8'));

test('every prototype binding check was replaced and the old harness was retired', () => {
  assert.deepEqual(quarantine.tests, []);
  assert.equal(quarantine.retired.length, 12, 'every original prototype check needs a replacement');
  assert.equal(existsSync(new URL('../../../apps/test-blazor/binding-tests/Program.cs', import.meta.url)), false);
});

// A retired check names the xUnit test in tests/Awc.Blazor.Tests that replaced it, as
// <namespace>.<class>.<method>; that test must exist as a [Fact] or [Theory].
test('each retired prototype check names a replacement test that exists', () => {
  const testsRoot = fileURLToPath(new URL('./Awc.Blazor.Tests/', import.meta.url));
  const sources = readdirSync(testsRoot, { recursive: true })
    .filter(path => path.endsWith('.cs') && !/(^|[\\/])(bin|obj)[\\/]/.test(path))
    .map(path => readFileSync(join(testsRoot, path), 'utf8'));
  const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  assert.ok(Array.isArray(quarantine.retired), 'quarantine.json has no retired list');
  assert.equal(new Set(quarantine.retired.map(entry => entry.name)).size, quarantine.retired.length, 'duplicate retired entries');
  for (const entry of quarantine.retired) {
    assert.equal(typeof entry.ownerStory, 'string', `${entry.name} has no owner story`);
    assert.notEqual(entry.ownerStory.trim(), '', `${entry.name} has no owner story`);
    const parts = String(entry.replacedBy ?? '').split('.');
    assert.ok(parts.length >= 3, `${entry.name} has no replacedBy <namespace>.<class>.<method>`);
    const [method, type] = [parts.pop(), parts.pop()];
    const namespace = parts.join('.');
    const declared = sources.some(source =>
      new RegExp(`^namespace\\s+${escape(namespace)}\\s*[;{]`, 'm').test(source) &&
      new RegExp(`\\bclass\\s+${escape(type)}\\b`).test(source) &&
      new RegExp(`\\[(?:Fact|Theory)\\b[^\\]]*\\]\\s*(?:\\[[^\\]]*\\]\\s*)*public\\s+(?:async\\s+)?(?:void|Task)\\s+${escape(method)}\\s*\\(`).test(source));
    assert.ok(declared, `${entry.name}: replacement test ${entry.replacedBy} was not found in tests/Awc.Blazor.Tests`);
  }
});
