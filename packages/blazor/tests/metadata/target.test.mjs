// Story 1.6: the Core docs-custom output target (stencil-output-target.ts),
// loaded the way Stencil's config loader loads it.
import assert from 'node:assert/strict';
import fs, {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { fixtureSources, fixtureSubComponentOf, fixtureVersions, jsonDocsFixture } from './fixtures/json-docs.mjs';
import { loadTarget, targetSource, transpileTarget } from './load-target.mjs';

const target = loadTarget();
const golden = readFileSync(new URL('./fixtures/expected-metadata.json', import.meta.url), 'utf8');
const fixtureRoot = '/fixture-repo/packages/core';
const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function normalizeOptions({ rootDir = fixtureRoot, cwd = rootDir, subComponentOf = fixtureSubComponentOf } = {}) {
  const sources = fixtureSources({ rootDir });
  return { rootDir, cwd, subComponentOf, readSource: (path) => sources[path] };
}

function normalizeFixture({ docs, ...options } = {}) {
  const resolved = normalizeOptions(options);
  return target.serializeMetadata(target.normalizeJsonDocs(docs ?? jsonDocsFixture(resolved), resolved));
}

const component = (docs, tag) => docs.components.find((item) => item.tag === tag);

test('explicitly property-only props override the attribute reported by Stencil', () => {
  const options = normalizeOptions();
  const docs = jsonDocsFixture(options);
  const widget = component(docs, 'md-widget');
  widget.filePath = 'src/components/md-widget/md-widget.tsx';
  const documentedAttribute = widget.props.find(prop => typeof prop.attr === 'string');
  const targetPath = join(options.rootDir, widget.filePath);
  const source = `class Widget {
    @Prop({ mutable: true, attribute: null })
    ${documentedAttribute.name}: string[] | null = null;
    @AttrDeserialize('${documentedAttribute.name}')
    restoreValue() { return this.${documentedAttribute.name}; }
  }`;
  const result = target.normalizeJsonDocs(docs, {
    ...options,
    readSource: path => path === targetPath ? source : options.readSource(path),
  });
  const normalized = component(result, 'md-widget');
  assert.equal(normalized.props.find(prop => prop.name === documentedAttribute.name).attribute, null);
});

function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function shuffle(items, next) {
  for (let index = items.length - 1; index > 0; index--) {
    const other = Math.floor(next() * (index + 1));
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}

/** Shuffles every array and every object's keys, except method parameters (source order is meaningful). */
function deepShuffle(value, next, key) {
  if (Array.isArray(value)) {
    const items = value.map((item) => deepShuffle(item, next));
    return key === 'parameters' ? items : shuffle(items, next);
  }
  if (value && typeof value === 'object') {
    const result = {};
    for (const name of shuffle(Object.keys(value), next)) result[name] = deepShuffle(value[name], next, name);
    return result;
  }
  return value;
}

test('the module transpiles to CommonJS without import.meta, __dirname, top-level await, or @stencil/core', () => {
  const { diagnostics } = transpileTarget();
  assert.deepEqual(diagnostics, []);
  const code = ts.transpileModule(readFileSync(targetSource, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017, esModuleInterop: true, removeComments: true },
  }).outputText;
  assert.doesNotMatch(code, /import\.meta|__dirname|@stencil\/core/);
  const requires = [...code.matchAll(/require\("([^"]+)"\)/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(requires)].sort(), ['node:fs', 'node:path']);
  const source = ts.createSourceFile(targetSource, readFileSync(targetSource, 'utf8'), ts.ScriptTarget.Latest);
  const topLevelAwait = source.statements.some((statement) => {
    let found = false;
    const visit = (node) => {
      if (found || ts.isFunctionLike(node)) return;
      if (ts.isAwaitExpression(node) || (ts.isForOfStatement(node) && node.awaitModifier)) found = true;
      else ts.forEachChild(node, visit);
    };
    visit(statement);
    return found;
  });
  assert.equal(topLevelAwait, false);
});

test('blazorMetadataOutputTarget returns a docs-custom target', () => {
  const output = target.blazorMetadataOutputTarget();
  assert.equal(output.type, 'docs-custom');
  assert.equal(output.strict, false);
  assert.equal(typeof output.generator, 'function');
});

test('the fixture normalizes to the golden file', () => {
  assert.equal(normalizeFixture(), golden);
});

test('the golden file has the schema keys in order and none of the excluded fields', () => {
  const metadata = JSON.parse(golden);
  assert.deepEqual(Object.keys(metadata), ['components', 'types']);
  const keys = {
    component: ['tag', 'encapsulation', 'subComponentOf', 'docs', 'deprecation', 'props', 'events', 'methods', 'slots'],
    prop: ['name', 'attribute', 'type', 'original', 'values', 'optional', 'required', 'nullable', 'default', 'mutable', 'reflect', 'getter', 'setter', 'docs', 'deprecation', 'references'],
    event: ['name', 'detail', 'original', 'bubbles', 'composed', 'cancelable', 'docs', 'deprecation', 'references'],
    method: ['name', 'signature', 'parameters', 'returns', 'docs', 'deprecation', 'references'],
    parameter: ['name', 'type', 'optional', 'docs'],
    slot: ['name', 'docs'],
    type: ['declaration', 'docstring', 'path'],
  };
  for (const item of metadata.components) {
    assert.deepEqual(Object.keys(item), keys.component);
    for (const prop of item.props) assert.deepEqual(Object.keys(prop), keys.prop);
    for (const event of item.events) assert.deepEqual(Object.keys(event), keys.event);
    for (const method of item.methods) {
      assert.deepEqual(Object.keys(method), keys.method);
      assert.deepEqual(Object.keys(method.returns), ['type', 'docs']);
      for (const parameter of method.parameters) assert.deepEqual(Object.keys(parameter), keys.parameter);
    }
    for (const slot of item.slots) assert.deepEqual(Object.keys(slot), keys.slot);
  }
  for (const type of Object.values(metadata.types)) assert.deepEqual(Object.keys(type), keys.type);
  assert.doesNotMatch(golden, /\/fixture-repo|4\.44\.0|5\.8\.3|2026-11-26T09:41:07|\r/);
  assert.ok(golden.endsWith('}\n'));

  const widget = component(metadata, 'md-widget');
  const props = Object.fromEntries(widget.props.map((prop) => [prop.name, prop]));
  assert.equal(props.options.attribute, null, 'property-only members have a null attribute');
  assert.equal(props.label.nullable, true, 'optional is nullable');
  assert.equal(props.value.nullable, true, 'a null union member is nullable');
  assert.equal(props.checked.nullable, false);
  assert.equal(props.checked.docs, 'Whether the widget\nis checked (a lone CR).', 'a lone CR becomes LF');
  assert.equal(props.placement.deprecation, '', 'a bare @deprecated is an empty string, not null');
  assert.deepEqual(props.placement.references, [{ name: 'Placement', location: 'import', id: 'node_modules::Placement' }]);
  const methods = Object.fromEntries(widget.methods.map((method) => [method.name, method]));
  assert.deepEqual(methods.select.parameters.map((parameter) => [parameter.name, parameter.optional]), [['value', false], ['emit', true]], 'parameters keep source order');
  assert.deepEqual(methods.select.returns, { type: 'Promise<boolean>', docs: 'Whether the value changed.' });
  assert.deepEqual(methods.stepUp.parameters, [{ name: 'times', type: 'number', optional: true, docs: '' }], 'optional from the signature, not the type');
  const change = widget.events.find((event) => event.name === 'mdChange');
  assert.deepEqual([change.bubbles, change.composed, change.cancelable], [true, false, true]);
  assert.deepEqual(Object.keys(metadata.types), [
    'src/components/md-widget/md-widget.tsx::WidgetChangeDetail',
    'src/components/md-widget/md-widget.tsx::WidgetChangeSource',
    'src/components/md-widget/md-widget.tsx::WidgetInputDetail',
    'src/utils/widget-types.ts::WidgetOption',
    'src/utils/widget-types.ts::WidgetSourceKind',
    'src/utils/widget-types.ts::WidgetVariant',
  ], 'referenced types and their local dependencies; never dependencies, classes, globals, or unreferenced types');
  assert.deepEqual(metadata.types['src/components/md-widget/md-widget.tsx::WidgetChangeSource'], {
    declaration: "export type WidgetChangeSource =\n  | 'pointer'\n  | WidgetSourceKind",
    docstring: 'How the value changed.',
    path: 'src/components/md-widget/md-widget.tsx',
  });
  assert.deepEqual(metadata.types['src/utils/widget-types.ts::WidgetSourceKind'], {
    declaration: "export enum WidgetSourceKind {\n  Keyboard = 'keyboard',\n  Script = 'script',\n}",
    docstring: 'Non-pointer change sources.',
    path: 'src/utils/widget-types.ts',
  });
});

test('a listed type whose source cannot be read fails', () => {
  const options = normalizeOptions();
  assert.throws(
    () => target.normalizeJsonDocs(jsonDocsFixture(options), { ...options, readSource: () => undefined }),
    /cannot read src\/[^ ]+ to collect the local types/,
  );
});

test('shuffled input produces identical bytes', () => {
  const docs = jsonDocsFixture(normalizeOptions());
  for (let seed = 1; seed <= 12; seed++) {
    const next = random(seed);
    const shuffled = deepShuffle(docs, next);
    assert.notEqual(JSON.stringify(shuffled), JSON.stringify(docs), `seed ${seed} shuffles something`);
    const subComponentOf = deepShuffle(fixtureSubComponentOf, next);
    assert.equal(normalizeFixture({ docs: shuffled, subComponentOf }), golden, `seed ${seed}`);
  }
});

test('a different working directory produces identical bytes', () => {
  const cwds = [fixtureRoot, '/fixture-repo', '/fixture-repo/apps/docs', '/somewhere/else/entirely'];
  const ids = new Set(cwds.map((cwd) => Object.keys(jsonDocsFixture({ rootDir: fixtureRoot, cwd }).typeLibrary).sort().join()));
  assert.equal(ids.size, cwds.length, 'the raw type ids differ by cwd');
  for (const cwd of cwds) assert.equal(normalizeFixture({ cwd }), golden, cwd);
});

test('a checkout beneath a node_modules directory keeps its types local', () => {
  const rootDir = '/ci/node_modules/checkout/packages/core';
  assert.equal(normalizeFixture({ rootDir }), golden);
});

test('a type id outside rootDir fails; node_modules ids pass through', () => {
  const options = normalizeOptions();
  const docs = jsonDocsFixture(options);
  component(docs, 'md-widget').props.find((prop) => prop.name === 'label').complexType.references = {
    Elsewhere: { location: 'import', path: '../../../elsewhere', id: '../../../elsewhere/types.ts::Elsewhere' },
  };
  assert.throws(() => target.normalizeJsonDocs(docs, options), /type id Elsewhere resolves outside Core's rootDir: \.\.\/\.\.\/\.\.\/elsewhere\/types\.ts/);
  component(docs, 'md-widget').props.find((prop) => prop.name === 'label').complexType.references = {
    Dependency: { location: 'import', path: 'dep', id: 'node_modules::Dependency' },
  };
  assert.doesNotThrow(() => target.normalizeJsonDocs(docs, options));
});

test('a type id without "::" fails', () => {
  const options = normalizeOptions();
  const docs = jsonDocsFixture(options);
  component(docs, 'md-widget').events[0].complexType.references.WidgetInputDetail.id = 'src/components/md-widget/md-widget.tsx';
  assert.throws(() => target.normalizeJsonDocs(docs, options), /unrecognized type id "src\/components\/md-widget\/md-widget\.tsx"/);
});

test('type ids that collide after normalization fail', () => {
  const options = normalizeOptions();
  const docs = jsonDocsFixture(options);
  docs.typeLibrary['./src/utils/widget-types.ts::WidgetOption'] = { declaration: 'export type WidgetOption = string;', docstring: '', path: './src/utils/widget-types.ts' };
  assert.throws(() => target.normalizeJsonDocs(docs, options), /type ids collide after normalization: src\/utils\/widget-types\.ts::WidgetOption/);
});

test('a missing Stencil boolean fails and names the component and member', () => {
  const cases = [
    ['props', 'variant', ['mutable', 'reflectToAttr', 'getter', 'setter', 'optional', 'required'], 'prop'],
    ['events', 'mdChange', ['bubbles', 'composed', 'cancelable'], 'event'],
  ];
  for (const [list, member, fields, kind] of cases) {
    for (const field of fields) {
      const options = normalizeOptions();
      const docs = jsonDocsFixture(options);
      delete component(docs, 'md-widget')[list].find((item) => (item.name ?? item.event) === member)[field];
      assert.throws(() => target.normalizeJsonDocs(docs, options), new RegExp(`md-widget ${kind} ${member} has no boolean "${field}"`), field);
    }
  }
});

test('a signature that does not match the parameters fails', () => {
  const options = normalizeOptions();
  const docs = jsonDocsFixture(options);
  component(docs, 'md-widget').methods.find((method) => method.name === 'stepUp').signature = 'stepUp(count?: number) => Promise<void>';
  assert.throws(() => target.normalizeJsonDocs(docs, options), /md-widget method stepUp signature "stepUp\(count\?: number\) => Promise<void>" does not match its parameters \(times\)/);
});

test('duplicate prop, event, method, slot, reference, and component names fail', () => {
  for (const [list, label] of [['props', 'prop'], ['events', 'event'], ['methods', 'method'], ['slots', 'slot']]) {
    const options = normalizeOptions();
    const docs = jsonDocsFixture(options);
    const items = component(docs, 'md-widget')[list];
    items.push(structuredClone(items[0]));
    assert.throws(() => target.normalizeJsonDocs(docs, options), new RegExp(`duplicate md-widget ${label} "`), label);
  }
  const metadata = JSON.parse(golden);
  const variant = component(metadata, 'md-widget').props.find((prop) => prop.name === 'variant');
  variant.references.push(structuredClone(variant.references[0]));
  assert.throws(() => target.serializeMetadata(metadata), /duplicate md-widget prop variant reference "WidgetVariant"/);
  const twice = JSON.parse(golden);
  twice.components.push(structuredClone(twice.components[0]));
  assert.throws(() => target.serializeMetadata(twice), /duplicate component tag "md-plain"/);
});

test('serializeMetadata is canonical for parsed and reordered metadata', () => {
  assert.equal(target.serializeMetadata(JSON.parse(golden)), golden);
  assert.equal(target.serializeMetadata(deepShuffle(JSON.parse(golden), random(7))), golden);
});

// ---------------------------------------------------------------------------
// The generator, as Stencil calls it.

function workspace(t, version = '1.4.1') {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'awc-blazor-metadata-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const rootDir = join(root, 'packages/core');
  const docsData = join(root, 'apps/docs/src/data/components');
  mkdirSync(rootDir, { recursive: true });
  mkdirSync(docsData, { recursive: true });
  // 1.4.1 sits inside the fixture's "SC 1.4.11" without being a standalone token.
  writeFileSync(join(rootDir, 'package.json'), `${JSON.stringify({ name: '@awc-ui/core', version }, null, 2)}\n`);
  for (const [path, source] of Object.entries(fixtureSources({ rootDir }))) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, source);
  }
  const writeDocsData = (slug, data) => writeFileSync(join(docsData, `${slug}.json`), JSON.stringify(data, null, 2));
  writeDocsData('widget', { tag: 'md-widget', title: 'Widget', slug: 'widget', subComponentOf: null, props: [] });
  writeDocsData('widget-item', { tag: 'md-widget-item', title: 'Widget item', slug: 'widget-item', subComponentOf: 'md-widget' });
  writeDocsData('plain', { tag: 'md-plain', title: 'Plain', slug: 'plain', subComponentOf: null });
  const metadataDir = join(root, 'packages/blazor/metadata');
  const outFile = join(metadataDir, 'awc-components.json');
  const docs = (cwd = process.cwd()) => jsonDocsFixture({ rootDir, cwd });
  const widget = (docsInput) => component(docsInput, 'md-widget');
  const logged = [];
  const config = { rootDir, logger: { error: (message) => logged.push(message) } };
  const generate = (docsInput = docs(), output = target.blazorMetadataOutputTarget()) => output.generator(docsInput, config);
  return { root, rootDir, docsData, metadataDir, outFile, docs, widget, generate, writeDocsData, logged, config };
}

async function withExitCode(run) {
  const saved = process.exitCode;
  process.exitCode = undefined;
  try {
    await run();
    return process.exitCode;
  } finally {
    process.exitCode = saved;
  }
}

test('the generator writes the golden bytes to the default path, atomically', async (t) => {
  const space = workspace(t);
  const exitCode = await withExitCode(() => space.generate());
  assert.equal(exitCode, undefined);
  assert.equal(readFileSync(space.outFile, 'utf8'), golden);
  assert.deepEqual(readdirSync(space.metadataDir), ['awc-components.json'], 'no temporary file is left');
});

test('a run from another working directory writes identical bytes', async (t) => {
  const space = workspace(t);
  await space.generate();
  utimesSync(space.outFile, new Date('2000-01-01T00:00:00Z'), new Date('2000-01-01T00:00:00Z'));
  const before = statSync(space.outFile).mtimeMs;
  const original = process.cwd();
  try {
    process.chdir(space.root);
    await space.generate(space.docs(space.root));
  } finally {
    process.chdir(original);
  }
  assert.equal(readFileSync(space.outFile, 'utf8'), golden);
  assert.equal(statSync(space.outFile).mtimeMs, before, 'identical bytes are not rewritten');
});

test('an unchanged rerun keeps the mtime; a changed one rewrites the file', async (t) => {
  const space = workspace(t);
  await space.generate();
  const old = new Date('2000-01-01T00:00:00Z');
  utimesSync(space.outFile, old, old);
  await space.generate();
  assert.equal(statSync(space.outFile).mtimeMs, old.getTime());
  assert.equal(readFileSync(space.outFile, 'utf8'), golden);

  const changed = space.docs();
  space.widget(changed).docs = 'Changed docs.';
  await space.generate(changed);
  assert.ok(statSync(space.outFile).mtimeMs > old.getTime());
  assert.match(readFileSync(space.outFile, 'utf8'), /"docs": "Changed docs\."/);
  assert.deepEqual(readdirSync(space.metadataDir), ['awc-components.json']);
});

test('stale temporary files from an interrupted run are removed', async (t) => {
  const space = workspace(t);
  await space.generate();
  for (const stale of ['awc-components.json.4242.tmp', 'awc-components.json.7.tmp']) writeFileSync(join(space.metadataDir, stale), '{');
  writeFileSync(join(space.metadataDir, 'unrelated.tmp'), 'kept');
  await space.generate();
  assert.deepEqual(readdirSync(space.metadataDir).sort(), ['awc-components.json', 'unrelated.tmp']);
});

async function assertFails(space, message, docsInput, config) {
  const exitCode = await withExitCode(() => assert.rejects(config ? target.blazorMetadataOutputTarget().generator(docsInput, config) : space.generate(docsInput), message));
  assert.equal(exitCode, 1, 'process.exitCode is set, because Stencil only logs docs-custom errors');
  assert.equal(existsSync(space.outFile), false, 'no file is written');
  if (existsSync(space.metadataDir)) assert.deepEqual(readdirSync(space.metadataDir), [], 'no partial file is left');
}

test('a failed rename leaves no file and sets the exit code', async (t) => {
  const space = workspace(t);
  t.mock.method(fs, 'renameSync', () => {
    throw Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' });
  });
  await assertFails(space, /EPERM/);
  assert.ok(existsSync(space.metadataDir), 'the write reached the rename');
});

test('a failure logs its stack, and a later successful watch rebuild clears the exit code', async (t) => {
  const space = workspace(t);
  const output = target.blazorMetadataOutputTarget();
  const broken = space.docs();
  broken.components = 'not-an-array';
  const saved = process.exitCode;
  process.exitCode = undefined;
  try {
    await assert.rejects(space.generate(broken, output), /JsonDocs\.components must be an array/);
    assert.equal(process.exitCode, 1);
    assert.match(space.logged.join('\n'), /TypeError: @awc-ui\/blazor metadata: JsonDocs\.components must be an array\.\n\s+at /);
    await space.generate(space.docs(), output);
    assert.equal(process.exitCode, undefined);
    assert.equal(readFileSync(space.outFile, 'utf8'), golden);
  } finally {
    process.exitCode = saved;
  }
});

test('a config with no rootDir fails', async (t) => {
  const space = workspace(t);
  await assertFails(space, /Stencil config has no rootDir/, space.docs(), { logger: { error() {} } });
});

test('a tag without docs data fails and names the tag and pnpm generate:docs', async (t) => {
  const space = workspace(t);
  rmSync(join(space.docsData, 'plain.json'));
  await assertFails(space, /Tags without docs data: md-plain; run `pnpm generate:docs`/);
});

test('an unknown docs-data tag fails and names the stale file to delete', async (t) => {
  const space = workspace(t);
  space.writeDocsData('ghost', { tag: 'md-ghost', subComponentOf: null });
  await assertFails(space, /Docs data for unknown tags: md-ghost \(delete apps\/docs\/src\/data\/components\/ghost\.json\); `pnpm generate:docs` does not remove stale files/);
});

test('an unknown subComponentOf parent fails and names it', async (t) => {
  const space = workspace(t);
  space.writeDocsData('widget-item', { tag: 'md-widget-item', subComponentOf: 'md-gone' });
  await assertFails(space, /Unknown subComponentOf parents: md-widget-item -> md-gone\b.*pnpm generate:docs/);
});

test('malformed docs data fails: no tag, a non-string parent, or two files for one tag', async (t) => {
  const space = workspace(t);
  space.writeDocsData('nameless', { title: 'No tag' });
  await assertFails(space, /docs data nameless\.json has no "tag"\. Run `pnpm generate:docs`/);
  rmSync(join(space.docsData, 'nameless.json'));
  space.writeDocsData('plain', { tag: 'md-plain', subComponentOf: ['md-widget'] });
  await assertFails(space, /docs data plain\.json has a non-string "subComponentOf"/);
  space.writeDocsData('plain', { tag: 'md-plain', subComponentOf: null });
  space.writeDocsData('plain-copy', { tag: 'md-plain', subComponentOf: null });
  await assertFails(space, /two docs data files declare md-plain/);
});

for (const [label, token] of [
  ['Core package.json version', '1.4.1'],
  ['docs.compiler.version', fixtureVersions.compiler.version],
  ['docs.compiler.typescriptVersion', fixtureVersions.compiler.typescriptVersion],
]) {
  test(`a ${label} token in a non-prose field fails and is named`, async (t) => {
    const space = workspace(t);
    const docs = space.docs();
    space.widget(docs).props.find((prop) => prop.name === 'variant').default = `'${token}'`;
    await assertFails(space, new RegExp(`"${escape(token)}" \\(${escape(label)}\\)`), docs);
  });
}

test('version numbers in docs prose pass, including a Core version equal to a WCAG number', async (t) => {
  const space = workspace(t, '1.4.11');
  const docs = space.docs();
  space.widget(docs).props.find((prop) => prop.name === 'variant').docs = `Built with Stencil ${fixtureVersions.compiler.version} and TypeScript ${fixtureVersions.compiler.typescriptVersion}.`;
  space.widget(docs).methods.find((method) => method.name === 'clear').deprecation = 'Removed after 1.4.11.';
  await space.generate(docs);
  assert.match(readFileSync(space.outFile, 'utf8'), /SC 1\.4\.11/);
});

test('the build timestamp fails anywhere, prose included', async (t) => {
  const space = workspace(t);
  const docs = space.docs();
  space.widget(docs).docs = `Generated ${fixtureVersions.timestamp}.`;
  await assertFails(space, new RegExp(`"${fixtureVersions.timestamp}" \\(docs\\.timestamp\\)`), docs);
});

test('the absolute repository root fails, followed by a separator, a space, a period, or nothing', async (t) => {
  for (const suffix of ['/packages/core/src/x.tsx', ' is the checkout', '.', '']) {
    const space = workspace(t);
    const docs = space.docs();
    space.widget(docs).events[0].docs = `See ${space.root}${suffix}`;
    await assertFails(space, /\(absolute repository root\)/, docs);
  }
});

test('machine-specific absolute paths fail anywhere', async (t) => {
  for (const path of ['/Users/someone/project', '/home/runner/work', '/private/tmp/build', '/var/folders/x9/T/build', 'C:\\work\\core', 'D:/work/core']) {
    const space = workspace(t);
    const docs = space.docs();
    space.widget(docs).props.find((prop) => prop.name === 'label').docs = `Built in ${path}.`;
    await assertFails(space, /\(machine-specific absolute path\)/, docs);
  }
});

test('any other generator exception leaves no file and sets the exit code', async (t) => {
  const space = workspace(t);
  await assertFails(space, /JsonDocs\.components must be an array/, { ...space.docs(), components: 'not-an-array' });
  writeFileSync(join(space.docsData, 'broken.json'), '{ "tag": ');
  await assertFails(space, SyntaxError);
});

test('a failing run leaves an existing file untouched', async (t) => {
  const space = workspace(t);
  await space.generate();
  const old = new Date('2000-01-01T00:00:00Z');
  utimesSync(space.outFile, old, old);
  const docs = space.docs();
  space.widget(docs).docs = `Generated ${fixtureVersions.timestamp}`;
  const exitCode = await withExitCode(() => assert.rejects(space.generate(docs), /docs\.timestamp/));
  assert.equal(exitCode, 1);
  assert.equal(readFileSync(space.outFile, 'utf8'), golden);
  assert.equal(statSync(space.outFile).mtimeMs, old.getTime());
  assert.deepEqual(readdirSync(space.metadataDir), ['awc-components.json']);
});
