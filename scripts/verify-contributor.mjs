#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkEnvironment } from './check-environment.mjs';

export function verifyBuildGraph(graph) {
  const task = id => {
    const found = graph.tasks.find(item => item.taskId === id);
    assert.ok(found, `Missing build task ${id}`);
    return found;
  };
  const core = task('@awc-ui/core#build');
  assert.ok(core.outputs.includes('hydrate/**'), 'Core cache must include its hydrate SSR renderer');
  // The Blazor metadata target (AD-3) runs in Core's build: its module and
  // the docs data it reads must miss the cache, and its file must be restored.
  for (const input of ['../blazor/stencil-output-target.ts', '../../apps/docs/src/data/components/*.json']) {
    assert.ok(core.resolvedTaskDefinition?.inputs?.includes(input), `Core build inputs must include ${input}`);
  }
  assert.ok(core.outputs.includes('../../packages/blazor/metadata/awc-components.json'), 'Core cache must include the Blazor metadata output');
  const storybook = task('@awc-ui/storybook#build');
  for (const dependency of ['@awc-ui/core#build', '@awc-ui/theme#build']) {
    assert.ok(storybook.dependencies.includes(dependency), `Storybook must wait for ${dependency}`);
  }
  assert.equal(storybook.command, 'storybook build', 'Storybook must not rebuild dependency outputs');
  assert.ok(storybook.outputs.includes('storybook-static/**'), 'Cache the actual Storybook output');
  const docs = task('@awc-ui/docs#build');
  for (const dependency of ['@awc-ui/core#build', '@awc-ui/theme#build', '@awc-ui/docs#generate-data']) {
    assert.ok(docs.dependencies.includes(dependency), `Docs must wait for ${dependency}`);
  }
}

// AD-18: root `build`/`test` never invoke the .NET SDK; .NET runs only through
// @awc-ui/blazor's *:dotnet scripts. Its Node test needs Core's hydrate output.
export function verifyBuildIsolation(graph) {
  for (const item of graph.tasks) {
    assert.ok(!/\bdotnet\b/.test(item.command ?? ''), `${item.taskId} must not invoke dotnet from turbo build/test`);
  }
  const blazor = graph.tasks.find(item => item.taskId === '@awc-ui/blazor#test');
  assert.ok(blazor, 'Missing test task @awc-ui/blazor#test');
  assert.ok(blazor.dependencies?.includes('@awc-ui/core#build'), '@awc-ui/blazor#test must wait for @awc-ui/core#build');
  // Story 1.10: the Library script builds into the RCL's wwwroot/dist; a cache hit must restore it.
  const script = graph.tasks.find(item => item.taskId === '@awc-ui/blazor#build');
  assert.ok(script, 'Missing build task @awc-ui/blazor#build');
  assert.ok(script.outputs?.includes('src/Awc.Blazor/wwwroot/dist/**'), '@awc-ui/blazor#build outputs must include src/Awc.Blazor/wwwroot/dist/**');
}

function dryRun(root, args) {
  const dry = spawnSync('pnpm', ['exec', 'turbo', 'run', ...args, '--dry=json'], {
    cwd: root, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024,
  });
  if (dry.error) throw dry.error;
  if (dry.status !== 0) throw new Error(dry.stderr || dry.stdout || 'Turbo dry run failed.');
  return JSON.parse(dry.stdout);
}

function main() {
  checkEnvironment();
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const tests = spawnSync(process.execPath, ['--test', 'scripts/tests/contributor-tooling.test.mjs'], { cwd: root, stdio: 'inherit' });
  if (tests.error) throw tests.error;
  if (tests.status !== 0) throw new Error('Contributor tooling tests failed.');
  verifyBuildGraph(dryRun(root, ['build', '--filter=@awc-ui/storybook', '--filter=@awc-ui/docs']));
  verifyBuildIsolation(dryRun(root, ['build', 'test', '--filter=@awc-ui/blazor', '--filter=@awc-ui/test-blazor']));
  console.log('Contributor checks passed: supported Node, generator safety/syntax, watch routing, actual Turbo build graph, and .NET-free build/test. No build ran.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
