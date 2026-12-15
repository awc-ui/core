import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { supportsNode } from '../check-environment.mjs';
import { createComponent, componentFiles } from '../create-component.mjs';
import { classifyChange } from '../dev-docs.mjs';
import { verifyBuildGraph, verifyBuildIsolation } from '../verify-contributor.mjs';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const withRoot = fn => {
  const root = mkdtempSync(join(tmpdir(), 'awc-scaffold-'));
  try { return fn(root); } finally { rmSync(root, { recursive: true, force: true }); }
};

test('contributor Node boundary matches supported dependency engines', () => {
  for (const version of ['18.20.0', '20.19.0', '22.12.0', '23.0.0', 'invalid']) assert.equal(supportsNode(version), false, version);
  for (const version of ['22.13.0', '22.99.0', '24.0.0', '25.0.0', 'v22.13.0']) assert.equal(supportsNode(version), true, version);
});

test('generator rejects invalid names and path traversal', () => {
  for (const tag of ['button', '../awc-button', 'awc-../button', 'awc-', 'awc-Button', 'awc-foo/bar', 'awc-foo--bar', 'md-button']) {
    assert.throws(() => componentFiles(tag), /lowercase custom-element/);
  }
});

test('dry run is read-only; creation emits all six parseable files', () => withRoot(root => {
  const names = createComponent('awc-test-action', { root, dryRun: true });
  assert.equal(names.length, 6);
  // The tag is awc-*; the Core class and story keep the Md* spelling.
  assert.ok(names.includes('packages/core/src/components/awc-test-action/awc-test-action.tsx'));
  assert.ok(names.includes('apps/storybook/src/stories/MdTestAction.stories.ts'));
  assert.equal(existsSync(join(root, 'packages')), false);
  assert.deepEqual(createComponent('awc-test-action', { root }), names);
  for (const name of names) {
    const source = readFileSync(join(root, name), 'utf8');
    assert.ok(source.length > 0);
    if (/\.tsx?$/.test(name)) {
      const result = ts.transpileModule(source, {
        fileName: name, reportDiagnostics: true,
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.Preserve, experimentalDecorators: true },
      });
      assert.deepEqual(result.diagnostics.filter(item => item.category === ts.DiagnosticCategory.Error), [], name);
    }
  }
}));

test('a collision on the last file prevents partial creation and preserves content', () => withRoot(root => {
  const story = join(root, 'apps/storybook/src/stories/MdTestAction.stories.ts');
  mkdirSync(dirname(story), { recursive: true });
  writeFileSync(story, 'existing user story');
  assert.throws(() => createComponent('awc-test-action', { root }), /Refusing to overwrite/);
  assert.equal(existsSync(join(root, 'packages')), false);
  assert.equal(readFileSync(story, 'utf8'), 'existing user story');
}));

test('action scaffold delegates semantics to a disabled-aware native button', () => {
  const text = componentFiles('awc-test-action').get('packages/core/src/components/awc-test-action/awc-test-action.tsx');
  assert.match(text, /tag: 'awc-test-action'[\s\S]*export class MdTestAction\b/);
  const source = ts.createSourceFile('component.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const buttons = [];
  const visit = node => {
    if (ts.isJsxOpeningElement(node) && node.tagName.getText(source) === 'button') buttons.push(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.equal(buttons.length, 1, 'Use one native button for built-in Enter/Space and focus behavior');
  const attributes = new Map(buttons[0].attributes.properties.filter(ts.isJsxAttribute).map(node => [node.name.getText(source), node.initializer?.getText(source)]));
  assert.equal(attributes.get('type'), '"button"', 'The scaffold must not unexpectedly submit a surrounding form');
  assert.equal(attributes.get('disabled'), '{this.disabled}');
  assert.equal(attributes.get('onClick'), '{this.handleClick}');
});

test('docs watcher includes editable inputs and excludes generated output to prevent loops', () => {
  assert.equal(classifyChange('packages/core/src/components/awc-card/awc-card.tsx'), 'core');
  assert.equal(classifyChange('packages/core/src/components/awc-card/readme.md'), 'core');
  assert.equal(classifyChange('packages/theme/src/index.ts'), 'theme');
  assert.equal(classifyChange('apps/storybook/src/stories/MdCard.stories.ts'), 'docs');
  assert.equal(classifyChange('scripts/generate-docs.mjs'), 'core');
  assert.equal(classifyChange('packages\\core\\src\\utils\\form.ts'), 'core');
  for (const output of ['packages/core/dist/components/awc-card.js', 'packages/theme/dist/index.mjs', 'apps/docs/src/content/docs/components/card.mdx', 'scripts/tests/contributor-tooling.test.mjs']) {
    assert.equal(classifyChange(output), null, output);
  }
});

test('graph verification rejects lost SSR output and missing theme prerequisites', () => {
  const graph = { tasks: [
    {
      taskId: '@awc-ui/core#build',
      outputs: ['../../packages/blazor/metadata/awc-components.json', 'dist/**', 'hydrate/**'],
      resolvedTaskDefinition: { inputs: ['../../apps/docs/src/data/components/*.json', '../blazor/stencil-output-target.ts'] },
    },
    { taskId: '@awc-ui/storybook#build', command: 'storybook build', outputs: ['storybook-static/**'], dependencies: ['@awc-ui/core#build', '@awc-ui/theme#build'] },
    { taskId: '@awc-ui/docs#build', dependencies: ['@awc-ui/core#build', '@awc-ui/theme#build', '@awc-ui/docs#generate-data'] },
  ] };
  assert.doesNotThrow(() => verifyBuildGraph(graph));
  const noHydrate = structuredClone(graph);
  noHydrate.tasks[0].outputs = ['dist/**'];
  assert.throws(() => verifyBuildGraph(noHydrate), /hydrate/);
  for (const input of graph.tasks[0].resolvedTaskDefinition.inputs) {
    const noInput = structuredClone(graph);
    noInput.tasks[0].resolvedTaskDefinition.inputs = noInput.tasks[0].resolvedTaskDefinition.inputs.filter(item => item !== input);
    assert.throws(() => verifyBuildGraph(noInput), new RegExp(`inputs must include ${input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  }
  const noMetadata = structuredClone(graph);
  noMetadata.tasks[0].outputs = ['dist/**', 'hydrate/**'];
  assert.throws(() => verifyBuildGraph(noMetadata), /Blazor metadata output/);
  const noTheme = structuredClone(graph);
  noTheme.tasks[2].dependencies = ['@awc-ui/core#build', '@awc-ui/docs#generate-data'];
  assert.throws(() => verifyBuildGraph(noTheme), /theme/);
  const duplicate = structuredClone(graph);
  duplicate.tasks[1].command = 'pnpm --filter @awc-ui/core build && storybook build';
  assert.throws(() => verifyBuildGraph(duplicate), /must not rebuild/);
});

test('isolation verification rejects dotnet in turbo tasks and a Blazor test without Core', () => {
  const graph = { tasks: [
    { taskId: '@awc-ui/core#build', command: 'stencil build', dependencies: ['@awc-ui/tokens#build'] },
    { taskId: '@awc-ui/blazor#build', command: '<NONEXISTENT>', dependencies: ['@awc-ui/core#build'], outputs: ['src/Awc.Blazor/wwwroot/dist/**'] },
    { taskId: '@awc-ui/blazor#test', command: 'node --test tests/ssr/*.test.mjs tests/quarantine.test.mjs', dependencies: ['@awc-ui/core#build'] },
  ] };
  assert.doesNotThrow(() => verifyBuildIsolation(graph));
  const dotnetTest = structuredClone(graph);
  dotnetTest.tasks[2].command = 'node --test tests/ssr/*.test.mjs && dotnet test --solution Awc.Blazor.slnx';
  assert.throws(() => verifyBuildIsolation(dotnetTest), /must not invoke dotnet/);
  const dotnetBuild = structuredClone(graph);
  dotnetBuild.tasks[1].command = 'dotnet build Awc.Blazor.slnx';
  assert.throws(() => verifyBuildIsolation(dotnetBuild), /must not invoke dotnet/);
  const noCore = structuredClone(graph);
  noCore.tasks[2].dependencies = [];
  assert.throws(() => verifyBuildIsolation(noCore), /core#build/);
  const noTest = structuredClone(graph);
  noTest.tasks.pop();
  assert.throws(() => verifyBuildIsolation(noTest), /Missing test task/);
  const staleOutputs = structuredClone(graph);
  staleOutputs.tasks[1].outputs = ['dist/**'];
  assert.throws(() => verifyBuildIsolation(staleOutputs), /outputs must include src\/Awc\.Blazor\/wwwroot\/dist/);
  const noOutputs = structuredClone(graph);
  delete noOutputs.tasks[1].outputs;
  assert.throws(() => verifyBuildIsolation(noOutputs), /outputs must include/);
  const noBuild = structuredClone(graph);
  noBuild.tasks.splice(1, 1);
  assert.throws(() => verifyBuildIsolation(noBuild), /Missing build task @awc-ui\/blazor#build/);
});
