// Story 1.6: the committed metadata/awc-components.json, which only the
// production Core build writes (never hand-edit it), against Core's other
// committed sources of truth.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadTarget } from './load-target.mjs';

const repository = fileURLToPath(new URL('../../../../', import.meta.url));
const readText = (path) => readFileSync(join(repository, path), 'utf8');
const readJson = (path) => JSON.parse(readText(path));

const metadataPath = 'packages/blazor/metadata/awc-components.json';
const bytes = readText(metadataPath);
const metadata = JSON.parse(bytes);
const manifest = readJson('packages/core/custom-elements.json');
const declarations = manifest.modules.flatMap((module) => module.declarations ?? []).filter((declaration) => declaration.tagName);
const components = new Map(metadata.components.map((component) => [component.tag, component]));

// Stencil's JsonDocs excludes members tagged @internal, so the metadata does
// too. These are the only manifest members the metadata may lack.
const groupValue = '@internal: the value awc-button-group reports for this button in its selection';
const internal = [
  { tag: 'awc-button', kind: 'prop', name: 'connectedLeft', reason: '@internal: set by awc-button-group when the left side joins a neighbor' },
  { tag: 'awc-button', kind: 'prop', name: 'connectedRight', reason: '@internal: set by awc-button-group when the right side joins a neighbor' },
  { tag: 'awc-button', kind: 'prop', name: 'groupTabindex', reason: '@internal: roving-tabindex override set by awc-button-group' },
  { tag: 'awc-button', kind: 'prop', name: 'value', reason: groupValue },
  { tag: 'awc-color-picker', kind: 'prop', name: 'awcManagedValue', reason: '@internal: property-only authoritative managed picker handoff' },
  { tag: 'awc-icon-button', kind: 'prop', name: 'connectedLeft', reason: '@internal: set by awc-button-group when the left side joins a neighbor' },
  { tag: 'awc-icon-button', kind: 'prop', name: 'connectedRight', reason: '@internal: set by awc-button-group when the right side joins a neighbor' },
  { tag: 'awc-icon-button', kind: 'prop', name: 'groupTabindex', reason: '@internal: roving-tabindex override set by awc-button-group' },
  { tag: 'awc-icon-button', kind: 'prop', name: 'value', reason: groupValue },
  { tag: 'awc-segmented-button', kind: 'prop', name: 'groupTabindex', reason: '@internal: roving-tabindex override set by awc-segmented-button-set' },
  { tag: 'awc-table-body', kind: 'prop', name: 'presentational', reason: '@internal: stamped by the parent awc-table in frozen-header mode' },
  { tag: 'awc-table-foot', kind: 'prop', name: 'presentational', reason: '@internal: stamped by the parent awc-table in frozen-header mode' },
];
const internalKey = (entry) => `${entry.tag} ${entry.kind} ${entry.name}`;

function manifestMembers(declaration) {
  const members = declaration.members ?? [];
  return {
    prop: members.filter((member) => member.kind === 'field').map((member) => member.name),
    method: members.filter((member) => member.kind === 'method').map((member) => member.name),
    event: (declaration.events ?? []).map((event) => event.name),
    slot: (declaration.slots ?? []).map((slot) => slot.name),
  };
}

function metadataMembers(component) {
  return {
    prop: component.props.map((prop) => prop.name),
    method: component.methods.map((method) => method.name),
    event: component.events.map((event) => event.name),
    slot: component.slots.map((slot) => slot.name),
  };
}

test('the metadata covers exactly the manifest elements', () => {
  assert.deepEqual(metadata.components.map((component) => component.tag), declarations.map((declaration) => declaration.tagName).sort());
});

test('subComponentOf equals the docs data', () => {
  const dir = 'apps/docs/src/data/components';
  const docs = new Map(readdirSync(join(repository, dir))
    .filter((file) => file.endsWith('.json'))
    .map((file) => readJson(`${dir}/${file}`))
    .map((data) => [data.tag, data.subComponentOf ?? null]));
  assert.deepEqual([...docs.keys()].sort(), metadata.components.map((component) => component.tag));
  for (const component of metadata.components) {
    assert.equal(component.subComponentOf, docs.get(component.tag), component.tag);
    if (component.subComponentOf !== null) assert.ok(components.has(component.subComponentOf), `${component.tag} parent is a known tag`);
  }
});

test('every manifest prop, event, method, and slot is present, except the @internal list', () => {
  const absent = [];
  const normalizedOnly = [];
  for (const declaration of declarations) {
    const component = components.get(declaration.tagName);
    const ours = metadataMembers(component);
    const theirs = manifestMembers(declaration);
    for (const kind of Object.keys(theirs)) {
      for (const name of theirs[kind]) if (!ours[kind].includes(name)) absent.push(`${declaration.tagName} ${kind} ${name}`);
      for (const name of ours[kind]) if (!theirs[kind].includes(name)) normalizedOnly.push(`${declaration.tagName} ${kind} ${name}`);
    }
  }
  for (const entry of internal) assert.match(entry.reason, /^@internal: \S/, internalKey(entry));
  assert.deepEqual(absent.sort(), internal.map(internalKey).sort());
  // Stencil discovers the reserved readout slot from Core's JSX. The public
  // manifest excludes it, and the Blazor generator must keep it internal.
  const reservedSlotHosts = ['awc-button', 'awc-checkbox', 'awc-select', 'awc-text-field'];
  assert.deepEqual(normalizedOnly.sort(), [
    'awc-breadcrumbs slot awc-breadcrumbs-trailing',
    ...reservedSlotHosts.map(tag => tag + ' slot awc-browser-placeholder'),
  ]);
  for (const tag of reservedSlotHosts) {
    const overridePath = `packages/blazor/generator/overrides/components/${tag}.json`;
    if (!existsSync(join(repository, overridePath))) continue;
    const override = readJson(overridePath);
    assert.match(override.slots['awc-browser-placeholder'].deferred, /^Internal /);
  }
});

test('property-versus-attribute behavior matches the manifest attributes', () => {
  for (const declaration of declarations) {
    const attributes = new Map((declaration.attributes ?? []).map((attribute) => [attribute.fieldName, attribute.name]));
    for (const prop of components.get(declaration.tagName).props) {
      const expected = attributes.has(prop.name) ? attributes.get(prop.name) : null;
      assert.equal(prop.attribute, expected, `${declaration.tagName}.${prop.name}`);
    }
  }
});

test('events, methods, and props carry the fields the generator reads', () => {
  for (const component of metadata.components) {
    for (const event of component.events) {
      for (const field of ['bubbles', 'composed', 'cancelable']) assert.equal(typeof event[field], 'boolean', `${component.tag} ${event.name}.${field}`);
      assert.equal(typeof event.detail, 'string', `${component.tag} ${event.name}.detail`);
    }
    for (const method of component.methods) {
      assert.equal(typeof method.signature, 'string', `${component.tag} ${method.name}.signature`);
      assert.equal(typeof method.returns.type, 'string', `${component.tag} ${method.name}.returns.type`);
      for (const parameter of method.parameters) {
        assert.equal(parameter.optional, new RegExp(`[(,]\\s*(?:\\.\\.\\.${parameter.name}|${parameter.name}\\?)\\s*:`).test(method.signature), `${component.tag} ${method.name}(${parameter.name}).optional`);
      }
    }
    for (const prop of component.props) {
      assert.equal(typeof prop.type, 'string', `${component.tag}.${prop.name}.type`);
      assert.equal(prop.nullable, prop.optional || prop.values.some((value) => value.type === 'null' || value.type === 'undefined'), `${component.tag}.${prop.name}.nullable`);
    }
  }
  const stepUp = components.get('awc-number-field').methods.find((method) => method.name === 'stepUp');
  assert.deepEqual(stepUp.parameters.map((parameter) => [parameter.name, parameter.type, parameter.optional]), [['times', 'number', true]]);
  for (const component of metadata.components) {
    for (const member of [...component.props, ...component.events, ...component.methods]) {
      for (const reference of member.references) {
        if (/^(global|node_modules)::/.test(reference.id)) continue;
        assert.ok(metadata.types[reference.id], `${component.tag} ${member.name} references a listed type ${reference.id}`);
      }
    }
  }
});

test('every local type a listed declaration names is itself listed', () => {
  // Every top-level type, interface, and enum declared in Core's source.
  const core = join(repository, 'packages/core');
  const declared = new Map();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.tsx?$/.test(entry.name) && entry.name !== 'components.d.ts') {
        const file = relative(core, path).split(sep).join('/');
        for (const match of readFileSync(path, 'utf8').matchAll(/^(?:export[ \t]+)?(?:declare[ \t]+)?(?:type|interface|enum|const[ \t]+enum)[ \t]+([A-Za-z_$][\w$]*)/gm)) {
          declared.set(match[1], [...(declared.get(match[1]) ?? []), file]);
        }
      }
    }
  };
  walk(join(core, 'src'));
  const code = (declaration) => declaration
    .replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' ')
    .replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, "''");
  const missing = [];
  for (const [id, type] of Object.entries(metadata.types)) {
    for (const name of new Set(code(type.declaration).match(/(?<![\w$.])[A-Z][\w$]*/g) ?? [])) {
      const files = declared.get(name);
      if (files && !files.some((file) => metadata.types[`${file}::${name}`])) missing.push(`${id} names ${name} (${files.join(', ')})`);
    }
  }
  assert.deepEqual(missing, []);
});

test('no Core or Stencil version token outside prose and no absolute path appears', () => {
  const stencil = join(repository, 'packages/core/node_modules/@stencil/core');
  const typescript = /\bvar typescriptVersion = "([^"]+)"/.exec(readFileSync(join(stencil, 'compiler/stencil.js'), 'utf8'))?.[1];
  const tokens = {
    'Core version': readJson('packages/core/package.json').version,
    'Stencil version': JSON.parse(readFileSync(join(stencil, 'package.json'), 'utf8')).version,
    'Stencil TypeScript version': typescript,
  };
  // Docs prose may cite WCAG numbers that equal a version; the target checks
  // only non-prose fields for versions (see stencil-output-target.ts).
  const structural = JSON.stringify(metadata, (key, value) => (['docs', 'deprecation', 'docstring'].includes(key) ? undefined : value));
  for (const [label, token] of Object.entries(tokens)) {
    assert.match(token ?? '', /^\d+\.\d+\.\d+/, `${label} is known`);
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.doesNotMatch(structural, new RegExp(`(?<![0-9])(?<![0-9]\\.)${escaped}(?![0-9])(?!\\.[0-9])`), `${label} ${token}`);
  }
  const root = repository.replace(/[\\/]+$/, '');
  assert.ok(root.length > 1);
  for (const form of new Set([root, JSON.stringify(root).slice(1, -1)])) assert.equal(bytes.includes(form), false, `the repository root (${form})`);
  for (const [id, type] of Object.entries(metadata.types)) {
    assert.match(id, /^src\/[^:]+::\w+$/, id);
    assert.equal(type.path, id.slice(0, id.indexOf('::')), `${id} path`);
  }
});

test('the committed bytes are canonical', () => {
  const { serializeMetadata } = loadTarget();
  assert.equal(bytes, serializeMetadata(JSON.parse(bytes)));
  assert.equal(bytes.includes('\r'), false);
});
