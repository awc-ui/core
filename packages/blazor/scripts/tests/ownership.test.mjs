import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkOwnership, matches, ownerOf, parseRules } from '../check-ownership.mjs';

const owners = readFileSync(new URL('../../OWNERS.md', import.meta.url), 'utf8');
const packageRoot = fileURLToPath(new URL('../..', import.meta.url));

// A minimal table for focused cases; the AD-20 samples are replaced per test.
const table = (rows) => `## Rules\n\n| Pattern | Owner | Status |\n| --- | --- | --- |\n${rows.map(([pattern, owner]) => `| \`${pattern}\` | ${owner} | present |`).join('\n')}\n`;
const check = (rows, files, extra = {}) => checkOwnership({ markdown: table(rows), files, samples: [], checkStatus: false, ...extra });

test('the real OWNERS.md parses with valid owners and patterns', () => {
  const { rules, errors } = parseRules(owners);
  assert.deepEqual(errors, []);
  assert.ok(rules.length > 30);
});

test('the real tree passes the ownership check', () => {
  const result = spawnSync(process.execPath, ['scripts/check-ownership.mjs'], { cwd: packageRoot, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /Ownership check passed: [1-9]\d* files \(packages\/blazor: [1-9]\d*, apps\/test-blazor: [1-9]\d*\)/);
});

test('patterns follow CODEOWNERS semantics: directory, file, and a segment wildcard', () => {
  assert.ok(matches('/packages/blazor/scripts/', 'packages/blazor/scripts/a/b.mjs'));
  assert.ok(!matches('/packages/blazor/scripts/', 'packages/blazor/scripts'));
  assert.ok(matches('/packages/blazor/global.json', 'packages/blazor/global.json'));
  assert.ok(matches('/packages/blazor/Components/MdHead.*', 'packages/blazor/Components/MdHead.razor'));
  assert.ok(!matches('/packages/blazor/Components/MdHead.*', 'packages/blazor/Components/Sub/MdHead.razor'));
  assert.ok(!matches('/packages/blazor/client/', 'packages/blazor/client-other/x'));
});

test('the last matching row wins', () => {
  const { rules } = parseRules(table([['/packages/blazor/', 'c'], ['/packages/blazor/tests/', 'a'], ['/packages/blazor/tests/client/', 'b']]));
  assert.equal(ownerOf(rules, 'packages/blazor/tests/client/x.mjs').owner, 'b');
  assert.equal(ownerOf(rules, 'packages/blazor/tests/y.mjs').owner, 'a');
});

test('a subdirectory file covered only by the package root row fails and names the path and row', () => {
  const errors = check([['/packages/blazor/', 'c']], ['packages/blazor/package.json', 'packages/blazor/scripts/x.mjs']);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /packages\/blazor\/scripts\/x\.mjs/);
  assert.match(errors[0], /`\/packages\/blazor\/`/);
});

test('an invalid owner and an invalid pattern fail', () => {
  const owner = check([['/packages/blazor/', 'z']], []);
  assert.ok(owner.some(error => error.includes('invalid owner "z"')));
  for (const pattern of ['packages/blazor/', '/packages/**/x', '/packages/blazor/[ab]', '/packages//x', '/packages/blazor/!x']) {
    const errors = check([[pattern, 'c']], []);
    assert.ok(errors.some(error => error.includes('invalid pattern') && error.includes(pattern)), pattern);
  }
});

test('a file under a tree with no matching row fails', () => {
  const errors = check([['/packages/blazor/tests/', 'a']], ['apps/test-blazor/server/Program.cs']);
  assert.match(errors[0], /apps\/test-blazor\/server\/Program\.cs has no owner row/);
});

test('an AD-20 path that resolves to the wrong workstream fails on the real table', () => {
  const drifted = owners.replace('| `/packages/blazor/tests/browser/` | c |', '| `/packages/blazor/tests/browser/` | a |');
  assert.notEqual(drifted, owners);
  const errors = checkOwnership({ markdown: drifted, files: [], checkStatus: false });
  assert.ok(errors.some(error => error.includes('packages/blazor/tests/browser/laboratory.spec.mjs') && error.includes('expected c')), errors.join('\n'));
  assert.deepEqual(checkOwnership({ markdown: owners, files: [], checkStatus: false }), []);
});

test('.github/CODEOWNERS must equal OWNERS.md in order when present', () => {
  const { rules } = parseRules(owners);
  const inOrder = ['# header', '/docs/ x', ...rules.map(rule => `${rule.pattern} @team-${rule.owner}`)].join('\n');
  assert.deepEqual(checkOwnership({ markdown: owners, files: [], checkStatus: false, codeowners: inOrder }), []);

  const lines = rules.map(rule => `${rule.pattern} @team-${rule.owner}`);
  [lines[3], lines[4]] = [lines[4], lines[3]];
  const errors = checkOwnership({ markdown: owners, files: [], checkStatus: false, codeowners: lines.join('\n') });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /CODEOWNERS is out of order with OWNERS\.md/);
});

test('a CODEOWNERS file missing its trailing Blazor rows fails', () => {
  const { rules } = parseRules(owners);
  const truncated = rules.slice(0, -2).map(rule => `${rule.pattern} @team-${rule.owner}`).join('\n');
  const errors = checkOwnership({ markdown: owners, files: [], checkStatus: false, codeowners: truncated });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /out of order with OWNERS\.md/);
});

test('a later non-Blazor CODEOWNERS pattern that matches scoped files is reported', () => {
  const rows = [['/packages/blazor/', 'c'], ['/packages/blazor/tests/', 'a']];
  const files = ['packages/blazor/tests/x.cs'];
  const blazor = '/packages/blazor/ @c\n/packages/blazor/tests/ @a';
  assert.deepEqual(check(rows, files, { codeowners: blazor }), []);
  for (const later of ['*', '/packages/', '*.cs', 'tests/']) {
    const errors = check(rows, files, { codeowners: `${blazor}\n${later} @other` });
    assert.ok(errors.some(error => error.includes(`pattern ${later} comes after the Blazor rows`)), later);
  }
  assert.deepEqual(check(rows, files, { codeowners: `/docs/ @other\n${blazor}\n/docs/guide/ @other` }), []);
});

test('a malformed Rules row is an error, not silently dropped', () => {
  const markdown = `${table([['/packages/blazor/', 'c']])}| /packages/blazor/x/ | c | present |\n| \`/packages/blazor/y/\` | c |\n`;
  const errors = checkOwnership({ markdown, files: [], samples: [], checkStatus: false });
  assert.equal(errors.length, 2);
  assert.match(errors[0], /not a valid row/);
});

test('the Status column is checked: present needs a file, later needs none', () => {
  const markdown = '## Rules\n\n| Pattern | Owner | Status |\n| --- | --- | --- |\n| `/packages/blazor/` | c | present |\n| `/packages/blazor/a/` | a | present (x) |\n| `/packages/blazor/b/` | a | later |\n| `/packages/blazor/c/` | a | soon |\n';
  const errors = checkOwnership({ markdown, files: ['packages/blazor/package.json', 'packages/blazor/b/y.cs'], samples: [] });
  assert.ok(errors.some(error => error.includes('`/packages/blazor/a/` is marked present but matches no file')));
  assert.ok(errors.some(error => error.includes('`/packages/blazor/b/` is marked later but matches packages/blazor/b/y.cs')));
  assert.ok(errors.some(error => error.includes('`/packages/blazor/c/` has no status')));
});

test('a generated row (git-ignored build output) may match nothing, but not a file git lists', () => {
  const markdown = '## Rules\n\n| Pattern | Owner | Status |\n| --- | --- | --- |\n| `/packages/blazor/` | c | present |\n| `/packages/blazor/out/` | b | generated (build output) |\n';
  assert.deepEqual(checkOwnership({ markdown, files: ['packages/blazor/package.json'], samples: [] }), []);
  const errors = checkOwnership({ markdown, files: ['packages/blazor/package.json', 'packages/blazor/out/x.js'], samples: [] });
  assert.ok(errors.some(error => error.includes('`/packages/blazor/out/` is marked generated (git-ignored build output) but matches packages/blazor/out/x.js, which git does not ignore')));
  const status = checkOwnership({ markdown: markdown.replace('generated (build output)', 'built'), files: ['packages/blazor/package.json'], samples: [] });
  assert.ok(status.some(error => error.includes('must start with "present", "later", or "generated"')));
});

test('the script output folder is a generated row owned by b', () => {
  const { rules } = parseRules(owners);
  const row = rules.find(rule => rule.pattern === '/packages/blazor/src/Awc.Blazor/wwwroot/dist/');
  assert.ok(row, 'missing the wwwroot/dist row');
  assert.equal(row.owner, 'b');
  assert.match(row.status, /^generated\b/);
});
