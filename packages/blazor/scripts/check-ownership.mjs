// Ownership check (AD-20): every path under packages/blazor and apps/test-blazor
// has exactly one owning workstream. OWNERS.md is the CODEOWNERS source until
// the workstreams have GitHub handles or teams (Story 1.1 decision), so this
// validates its Rules table, resolves every tracked or untracked file against
// it (the last matching row wins, as in CODEOWNERS), and, when
// .github/CODEOWNERS exists, requires its Blazor patterns to equal OWNERS.md's
// in the same order. Only the pattern subset OWNERS.md uses is supported.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const workstreams = ['a', 'b', 'c'];
const rootPattern = '/packages/blazor/';
const scopes = ['packages/blazor/', 'apps/test-blazor/'];

// Sample paths for each AD-20 bullet and the workstream that must own them.
export const ad20Samples = [
  // (a) .NET binding/forms/lifecycle
  ['packages/blazor/src/Awc.Blazor/Binding/BindingCore.cs', 'a'],
  ['packages/blazor/src/Awc.Blazor/Forms/FormBinder.cs', 'a'],
  ['packages/blazor/src/Awc.Blazor/Interop/ControlChannel.cs', 'a'],
  ['packages/blazor/src/Awc.Blazor/Diagnostics/AwcDiagnostic.cs', 'a'],
  ['packages/blazor/src/Awc.Blazor/Internal/Protocol/Message.cs', 'a'],
  ['packages/blazor/src/Awc.Blazor/Components/MdTextField.cs', 'a'],
  ['packages/blazor/src/Awc.Blazor.Testing/TestSeam.cs', 'a'],
  ['packages/blazor/tests/Awc.Blazor.Tests/BindingTests.cs', 'a'],
  ['packages/blazor/protocol/fixtures/value-delivery.json', 'a'],
  // (b) JS startup/hydration/recovery
  ['packages/blazor/client/src/bridge.ts', 'b'],
  ['packages/blazor/client/src/shell.ts', 'b'],
  ['packages/blazor/src/Awc.Blazor/Components/MdHead.razor', 'b'],
  ['packages/blazor/src/Awc.Blazor/wwwroot/awc-shell.css', 'b'],
  ['packages/blazor/src/Awc.Blazor.Testing/wwwroot/test-module.js', 'b'],
  ['packages/blazor/tests/client/bridge.test.mjs', 'b'],
  // (c) SSR/packaging/generator/CI
  ['packages/blazor/src/Awc.Blazor.Ssr/Renderer.cs', 'c'],
  ['packages/blazor/generator/generate.mjs', 'c'],
  ['packages/blazor/stencil-output-target.ts', 'c'],
  ['packages/blazor/metadata/components.json', 'c'],
  ['packages/blazor/src/Awc.Blazor/Components/Generated/MdTextField.g.cs', 'c'],
  ['packages/blazor/client/src/generated/metadata.ts', 'c'],
  ['packages/blazor/diagnostics.json', 'c'],
  ['packages/blazor/global.json', 'c'],
  ['packages/blazor/Directory.Build.props', 'c'],
  ['packages/blazor/tests/browser/laboratory.spec.mjs', 'c'],
  ['packages/blazor/qualification-matrix.json', 'c'],
  ['packages/blazor/consumer/App.csproj', 'c'],
  ['apps/test-blazor/server/Program.cs', 'c'],
  ['.github/workflows/blazor-package.yml', 'c'],
  ['.github/workflows/publish.yml', 'c'],
];

const rowPattern = /^\|\s*`([^`]+)`\s*\|\s*([^|]*?)\s*\|\s*(.*?)\s*\|\s*$/;

export function parseRules(markdown) {
  const errors = [];
  const rules = [];
  const start = markdown.search(/^## Rules\s*$/m);
  if (start < 0) return { rules, errors: ['OWNERS.md has no "## Rules" section'] };
  const rest = markdown.slice(start).split('\n').slice(1);
  const end = rest.findIndex(line => /^## /.test(line));
  const section = end < 0 ? rest : rest.slice(0, end);
  const seen = new Set();
  section.forEach((line, index) => {
    const match = rowPattern.exec(line);
    const table = line.trim().startsWith('|');
    const structural = /^\|\s*Pattern\s*\|/.test(line.trim()) || /^\|[\s|:-]+\|?\s*$/.test(line.trim());
    if (!match && table && !structural) {
      errors.push(`OWNERS.md rules line ${index + 1} is not a valid row (expected \`| \`pattern\` | owner | status |\`): ${line.trim()}`);
      return;
    }
    if (!match || match[1] === 'Pattern') return;
    const [, pattern, owner, status] = match;
    const row = `OWNERS.md rules row ${rules.length + 1} (\`${pattern}\`)`;
    if (!workstreams.includes(owner)) errors.push(`${row}: invalid owner "${owner}", expected one of ${workstreams.join(', ')}`);
    const problem = patternProblem(pattern);
    if (problem) errors.push(`${row}: invalid pattern, ${problem}`);
    if (seen.has(pattern)) errors.push(`${row}: duplicate pattern`);
    seen.add(pattern);
    rules.push({ pattern, owner, status, line: index });
  });
  if (rules.length === 0) errors.push('OWNERS.md rules table has no rows');
  return { rules, errors };
}

function patternProblem(pattern) {
  if (!pattern.startsWith('/')) return 'it must start with /';
  if (/[^A-Za-z0-9._\-/*]/.test(pattern)) return 'it uses characters outside the supported subset (letters, digits, . _ - / *)';
  if (pattern.includes('//')) return 'it contains an empty segment';
  if (pattern.includes('**')) return 'it uses ** (only * within one segment is supported)';
  if (pattern === '/') return 'it matches everything';
  return null;
}

function toRegExp(pattern) {
  const directory = pattern.endsWith('/');
  const body = pattern.replace(/\/$/, '').split('/').map(segment =>
    segment.split('*').map(part => part.replace(/[.+?^${}()|[\]\\-]/g, '\\$&')).join('[^/]*')).join('/');
  return new RegExp(directory ? `^${body}/.+$` : `^${body}(?:/.+)?$`);
}

// `path` is repository-relative without a leading slash.
export function matches(pattern, path) {
  return toRegExp(pattern).test(`/${path}`);
}

export function ownerOf(rules, path) {
  const rows = rules.filter(rule => matches(rule.pattern, path));
  return { owner: rows.length ? rows[rows.length - 1].owner : null, rows };
}

export function blazorPatterns(patterns, known = new Set()) {
  return patterns.filter(pattern => known.has(pattern) || pattern.startsWith('/packages/blazor') ||
    pattern.startsWith('/apps/test-blazor') || pattern.startsWith('/.github/workflows/blazor'));
}

export function parseCodeowners(text) {
  return text.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#')).map(line => line.split(/\s+/)[0]);
}

/**
 * @param {{ markdown: string, files: string[], codeowners?: string | null, samples?: [string, string][] }} input
 */
export function checkOwnership({ markdown, files, codeowners = null, samples = ad20Samples, checkStatus = true }) {
  const { rules, errors } = parseRules(markdown);
  if (errors.length > 0) return errors;

  for (const [path, expected] of samples) {
    const { owner, rows } = ownerOf(rules, path);
    if (owner !== expected) {
      errors.push(`AD-20 path ${path} resolves to workstream ${owner ?? 'none'} (rows: ${describe(rows)}), expected ${expected}`);
    }
  }

  if (checkStatus) {
    for (const rule of rules) {
      const kind = /^(present|later|generated)\b/i.exec(rule.status)?.[1]?.toLowerCase();
      const matched = files.filter(file => matches(rule.pattern, file));
      const first = () => `${matched[0]}${matched.length > 1 ? ` and ${matched.length - 1} more` : ''}`;
      if (!kind) errors.push(`row \`${rule.pattern}\` has no status; it must start with "present", "later", or "generated"`);
      else if (kind === 'present' && matched.length === 0) errors.push(`row \`${rule.pattern}\` is marked present but matches no file`);
      else if (kind === 'later' && matched.length > 0) errors.push(`row \`${rule.pattern}\` is marked later but matches ${first()}`);
      // Git-ignored build output may or may not exist, and git lists none of it; a listed file is not ignored.
      else if (kind === 'generated' && matched.length > 0) errors.push(`row \`${rule.pattern}\` is marked generated (git-ignored build output) but matches ${first()}, which git does not ignore`);
    }
  }

  for (const file of files) {
    if (!scopes.some(scope => file.startsWith(scope))) continue;
    const { owner, rows } = ownerOf(rules, file);
    if (!owner) errors.push(`${file} has no owner row`);
    else if (file.startsWith('packages/blazor/') && file.slice('packages/blazor/'.length).includes('/') &&
      rows.length === 1 && rows[0].pattern === rootPattern) {
      errors.push(`${file} is a subdirectory file covered only by row \`${rootPattern}\`; add a row for its directory to OWNERS.md`);
    }
  }

  if (codeowners !== null) {
    const expected = rules.map(rule => rule.pattern);
    const all = parseCodeowners(codeowners);
    const actual = blazorPatterns(all, new Set(expected));
    if (actual.length !== expected.length || actual.some((pattern, index) => pattern !== expected[index])) {
      const index = expected.findIndex((pattern, i) => actual[i] !== pattern);
      const at = index < 0 ? Math.min(expected.length, actual.length) : index;
      errors.push(`.github/CODEOWNERS is out of order with OWNERS.md: row ${at + 1} expects ${expected[at] ?? '(none)'}, found ${actual[at] ?? '(none)'}`);
    }
    // A later pattern for other paths still wins over the Blazor rows if it matches their files.
    const blazor = new Set(actual);
    const first = all.findIndex(pattern => blazor.has(pattern));
    if (first >= 0) {
      const scoped = files.filter(file => scopes.some(scope => file.startsWith(scope)));
      for (const pattern of all.slice(first).filter(each => !blazor.has(each))) {
        const hit = scoped.filter(file => codeownersMatches(pattern, file));
        if (hit.length > 0) errors.push(`.github/CODEOWNERS pattern ${pattern} comes after the Blazor rows and matches ${hit[0]}${hit.length > 1 ? ` and ${hit.length - 1} more` : ''}, overriding them`);
      }
    }
  }
  return errors;
}

// Any CODEOWNERS pattern: anchored with a leading /, otherwise floating.
export function codeownersMatches(pattern, path) {
  if (pattern === '*') return true;
  if (pattern.startsWith('/')) return matches(pattern, path);
  const directory = pattern.endsWith('/');
  const body = pattern.replace(/\/$/, '').split('/').map(segment =>
    segment.split('*').map(part => part.replace(/[.+?^${}()|[\]\\-]/g, '\\$&')).join('[^/]*')).join('/');
  return new RegExp(directory ? `(?:^|/)${body}/.+$` : `(?:^|/)${body}(?:/.+)?$`).test(path);
}

function describe(rows) {
  return rows.length ? rows.map(row => `\`${row.pattern}\` ${row.owner}`).join(', ') : 'none';
}

function trackedFiles(root) {
  const result = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'packages/blazor', 'apps/test-blazor', '.github/workflows'], {
    cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) throw new Error(`git ls-files failed: ${result.stderr}`);
  return result.stdout.split('\0').filter(Boolean).filter(file => existsSync(resolve(root, file)));
}

function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const root = resolve(here, '../../..');
  const markdown = readFileSync(resolve(here, '../OWNERS.md'), 'utf8');
  const codeownersPath = resolve(root, '.github/CODEOWNERS');
  const codeowners = existsSync(codeownersPath) ? readFileSync(codeownersPath, 'utf8') : null;
  const files = trackedFiles(root);
  const errors = checkOwnership({ markdown, files, codeowners });
  if (errors.length > 0) {
    console.error(`Ownership check failed (${errors.length}):`);
    for (const error of errors) console.error(`  - ${error}`);
    return 1;
  }
  const count = (scope) => files.filter(file => file.startsWith(scope)).length;
  console.log(`Ownership check passed: ${files.length} files (packages/blazor: ${count('packages/blazor/')}, apps/test-blazor: ${count('apps/test-blazor/')}), ${parseRules(markdown).rules.length} rules${codeowners === null ? ', no CODEOWNERS file' : ', CODEOWNERS in order'}.`);
  return 0;
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    process.exitCode = main();
  } catch (error) {
    console.error(`Ownership check failed: ${error.message}`);
    process.exitCode = 1;
  }
}
