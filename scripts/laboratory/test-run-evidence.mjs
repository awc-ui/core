import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, readdir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';

export const MAX_TEST_REPORT_BYTES = 256 * 1024 * 1024;
const reportNames = ['test-results.json', 'results.json', 'lcov.info', 'coverage-final.json', 'coverage-summary.json'];
const sha = value => createHash('sha256').update(value).digest('hex');
const digest = files => sha(JSON.stringify(Object.entries(files).sort(([a], [b]) => a.localeCompare(b))));
const relativePath = value => typeof value === 'string' && value.length < 4096 && !value.includes('\\') && !value.includes('\0') && !path.isAbsolute(value) && value.split('/').every(part => part && part !== '.' && part !== '..');
const hashPattern = /^[a-f0-9]{64}$/;
const within = (root, file) => file.startsWith(root + path.sep);

export function evidenceDirectory(directory) {
  if (!relativePath(directory)) return null;
  const match = /^(packages\/core\/coverage-(spec|e2e)|apps\/storybook\/coverage-stories|apps\/test-(react|vue|svelte|angular)\/coverage-native)(?:\/scopes\/(all|awc-[a-z0-9]+(?:-[a-z0-9]+)*))?$/.exec(directory);
  if (!match) return null;
  return { category: match[2] === 'spec' ? 'unit' : match[2] === 'e2e' || match[3] === 'angular' ? 'e2e' : 'component',
    framework: match[2] ? 'jest' : match[3] ? 'playwright' : 'vitest' };
}

function inputPaths(category, framework) {
  const common = ['package.json', 'tsconfig.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'patches',
    'packages/core/package.json', 'packages/core/tsconfig.json', 'packages/core/src', 'packages/core/test',
    'packages/tokens/package.json', 'packages/tokens/src', 'packages/theme/package.json', 'packages/theme/tsconfig.json', 'packages/theme/src',
    'scripts/laboratory/test-run-evidence.mjs', 'scripts/laboratory/coverage.mjs'];
  if (category === 'unit') return [...common, 'packages/core/jest.coverage.config.cjs'];
  if (framework === 'vitest') return [...common, 'apps/storybook/package.json', 'apps/storybook/tsconfig.json',
    'apps/storybook/src', 'apps/storybook/.storybook', 'apps/storybook/scripts', 'apps/storybook/vitest.config.mts', 'apps/storybook/vitest.laboratory.config.mts'];
  if (framework === 'playwright') return [...common, ...['react', 'vue', 'svelte', 'angular'].flatMap(name => [
    `apps/test-${name}/package.json`, `apps/test-${name}/src`, `apps/test-${name}/e2e`, `apps/test-${name}/playwright`, `apps/test-${name}/playwright-ct.config.ts`,
    `apps/test-${name}/playwright.config.ts`, `apps/test-${name}/tsconfig.json`, `apps/test-${name}/vite.config.ts`,
    `packages/${name}/src`, `packages/${name}/package.json`,
  ])];
  return [...common, 'packages/core/stencil.config.ts', 'packages/core/stencil.config.coverage.ts'];
}

async function containedFile(root, relative, max = 64 * 1024 * 1024) {
  if (!relativePath(relative)) return null;
  const absolute = await realpath(path.join(root, relative)).catch(() => null);
  if (!absolute || !within(root, absolute)) return null;
  const info = await stat(absolute);
  if (!info.isFile() || info.size > max) return null;
  return { bytes: await readFile(absolute), size: info.size, modifiedAt: info.mtimeMs };
}

async function reportSignature(root, relative) {
  if (!relativePath(relative) || !reportNames.includes(path.posix.basename(relative))) return null;
  const absolute = await realpath(path.join(root, relative)).catch(() => null);
  if (!absolute || !within(root, absolute)) return null;
  const info = await stat(absolute);
  if (!info.isFile()) return null;
  const tooLarge = () => new Error(`Test report exceeds the ${MAX_TEST_REPORT_BYTES}-byte collection limit: ${relative}`);
  if (info.size > MAX_TEST_REPORT_BYTES) throw tooLarge();
  const hash = createHash('sha256');
  let size = 0;
  for await (const chunk of createReadStream(absolute)) {
    size += chunk.length;
    if (size > MAX_TEST_REPORT_BYTES) throw tooLarge();
    hash.update(chunk);
  }
  if (size !== info.size) throw new Error(`Test report changed while hashing: ${relative}`);
  return { sha256: hash.digest('hex'), size, modifiedAt: info.mtimeMs };
}

async function sourceSnapshot(root, category, framework) {
  const files = {};
  async function visit(relative) {
    const absolute = path.join(root, relative);
    const resolved = await realpath(absolute).catch(() => null);
    if (!resolved) return;
    if (!within(root, resolved)) throw new Error(`Test input escapes repository: ${relative}`);
    const info = await stat(resolved);
    if (info.isDirectory()) {
      for (const entry of await readdir(resolved, { withFileTypes: true })) {
        if (['node_modules', '.git', 'coverage', '.cache'].includes(entry.name)) continue;
        if (entry.isSymbolicLink()) throw new Error(`Test input is a symbolic link: ${relative}/${entry.name}`);
        await visit(`${relative}/${entry.name}`);
      }
    } else if (info.isFile()) {
      if (info.size > 64 * 1024 * 1024 || Object.keys(files).length > 30000) throw new Error('Test input snapshot exceeds safety limits.');
      files[relative] = sha(await readFile(resolved));
    }
  }
  for (const relative of inputPaths(category, framework)) await visit(relative);
  return { digest: digest(files), files };
}

function buildDirectory(directory) {
  return evidenceDirectory(directory)?.category === 'e2e' && directory.startsWith('packages/core/coverage-e2e');
}

export async function readTestRunEvidence(root, directory) {
  try {
    root = await realpath(root);
    const expected = evidenceDirectory(directory);
    if (!expected) return null;
    const manifest = await containedFile(root, `${directory}/run-evidence.json`, 8 * 1024 * 1024);
    if (!manifest) return null;
    const value = JSON.parse(manifest.bytes.toString('utf8'));
    if (value.schemaVersion !== 1 || value.directory !== directory || value.category !== expected.category || value.framework !== expected.framework
      || !/^[a-f0-9-]{36}$/.test(value.runId || '') || !['running', 'completed'].includes(value.status)
      || !Number.isFinite(Date.parse(value.startedAt)) || value.status === 'completed' && (!Number.isFinite(Date.parse(value.completedAt)) || Date.parse(value.completedAt) < Date.parse(value.startedAt))
      || !Array.isArray(value.testFiles) || value.testFiles.some(file => !relativePath(file)) || !Array.isArray(value.tags)
      || value.tags.some(tag => typeof tag !== 'string' || !/^awc-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tag))
      || typeof value.label !== 'string' || typeof value.command !== 'string' || !Array.isArray(value.errors) || value.errors.some(error => typeof error !== 'string')
      || value.status === 'completed' && (!Number.isSafeInteger(value.exitCode) || value.exitCode < 0 || value.exitCode > 255 || typeof value.source?.stableDuringRun !== 'boolean')
      || !value.source?.files || Array.isArray(value.source.files) || Object.keys(value.source.files).length > 30000
      || Object.entries(value.source.files).some(([file, hash]) => !relativePath(file) || !hashPattern.test(hash))
      || value.source.digest !== digest(value.source.files) || !value.artifacts || Array.isArray(value.artifacts)) return null;
    const validArtifacts = [];
    if (value.status === 'completed') for (const [name, artifact] of Object.entries(value.artifacts)) {
      if (!reportNames.includes(name) || !hashPattern.test(artifact?.sha256) || !Number.isSafeInteger(artifact.size) || artifact.size < 0) continue;
      const file = await reportSignature(root, `${directory}/${name}`).catch(() => null);
      if (file && file.size === artifact.size && file.sha256 === artifact.sha256) validArtifacts.push(name);
    }
    const current = await sourceSnapshot(root, value.category, value.framework);
    const changedFiles = [...new Set([...Object.keys(current.files), ...Object.keys(value.source.files)])]
      .filter(file => current.files[file] !== value.source.files[file]).sort();
    let build = value.build;
    if (Object.hasOwn(value, 'build')) {
      const claimed = build && typeof build === 'object' && !Array.isArray(build) ? build : {};
      const buildRoot = typeof claimed.manifestPath === 'string' && claimed.manifestPath.endsWith('/build-evidence.json')
        ? claimed.manifestPath.slice(0, -'/build-evidence.json'.length) : null;
      const valid = claimed.verified === true && /^[a-f0-9-]{36}$/.test(claimed.buildId || '')
        && hashPattern.test(claimed.sourceDigest) && hashPattern.test(claimed.runtimeDigest)
        && buildDirectory(buildRoot) && ['www/build', 'components'].some(name => claimed.runtimeDirectory === `${buildRoot}/${name}`);
      // Compare the captured digest, not the latest mutable build directory:
      // a later compilation may replace that directory without changing inputs.
      const buildInputs = valid ? value.category === 'e2e' && value.framework === 'jest' ? current : await sourceSnapshot(root, 'e2e', 'jest') : null;
      build = { ...claimed, inputsMatchCurrent: !!buildInputs && buildInputs.digest === claimed.sourceDigest };
    }
    return { ...value, ...(Object.hasOwn(value, 'build') ? { build } : {}), validArtifacts,
      source: { ...value.source, matchesCurrent: value.source.stableDuringRun === true && changedFiles.length === 0
        && (!Object.hasOwn(value, 'build') || build.inputsMatchCurrent), changedFiles } };
  } catch { return null; }
}
