import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { loadRegistry } from '../generator/diagnostics/registry.mjs';
import { build } from '../generator/generate.mjs';
import { loadInputs } from '../generator/inputs.mjs';
import { componentName } from '../generator/types.mjs';
import { usesOneHostedRun, verifyQualification } from './qualification-report.mjs';

const status = {
  tested: 'supported and tested',
  generated: 'generated, awaiting qualification',
  internal: 'dependent/internal',
  deferred: 'explicitly deferred',
};

const here = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(here, '..');
const read = path => JSON.parse(readFileSync(path, 'utf8'));

const pendingAdapter = 'The Razor adapter for this Core component has not been generated.';
const kinds = [['property', 'props'], ['event', 'events'], ['method', 'methods'], ['slot', 'slots']];
const baselineTags = new Set(['awc-text-field', 'awc-checkbox', 'awc-select', 'awc-select-option', 'awc-button']);
const runtimeEvidence = new Map([
  ['awc-text-field:property:value', 'md-text-field-binding.spec.mjs'],
  ['awc-checkbox:property:checked', 'awc-checkbox.spec.mjs'],
  ['awc-checkbox:property:indeterminate', 'awc-checkbox.spec.mjs'],
  ['awc-select:property:value', 'awc-select.spec.mjs'],
  ['awc-select-option:property:value', 'awc-select.spec.mjs'],
  ['awc-button:event:mdClick', 'awc-button.spec.mjs'],
]);

function manifestMembers(declaration, kind) {
  if (kind === 'property') return (declaration.members ?? []).filter(member => member.kind === 'field');
  if (kind === 'method') return (declaration.members ?? []).filter(member => member.kind === 'method');
  return declaration[kind === 'event' ? 'events' : 'slots'] ?? [];
}

function mapMember(type, core, model, classification, isTested) {
  const entry = { kind: type, name: core.name, status: classification };
  const deferral = model?.deferred.find(member => member.kind === type && member.core === core.name);
  if (deferral) {
    entry.status = deferral.reason.startsWith('Internal ') ? status.internal : status.deferred;
    entry.reason = deferral.reason;
  }
  if (type === 'property') {
    entry.type = core.type;
    entry.attribute = core.attribute;
    entry.nullable = core.nullable;
    entry.default = core.default;
    const property = model?.properties.find(property => property.core === core.name);
    if (property) {
      entry.ownership = property.class;
      entry.parameter = property.class === 'bound' ? 'Value' : property.parameter;
      if (property.deferredLiterals) entry.deferredLiterals = property.deferredLiterals;
      if (property.class === 'collection' && model.tag === 'awc-autocomplete') entry.parameter = 'Options';
      if (entry.parameter === null && property.class !== 'bound') entry.status = status.internal;
    }
  } else if (type === 'event') {
    const event = model?.eventTable.find(event => event.core === core.name && !event.deferred);
    entry.detail = core.detail;
    entry.bubbles = core.bubbles;
    entry.composed = core.composed;
    entry.cancelable = core.cancelable;
    entry.class = event?.class ?? 'deferred';
    entry.cancellationPolicy = event?.cancel ?? null;
    entry.frequency = event?.frequency
      ?? (event?.class === 'value' ? 'latest' : event?.class === 'command' ? 'every' : null);
    const callback = model?.events.find(event => event.core === core.name)?.callback;
    if (callback) entry.callback = callback;
    else if (event) entry.status = status.internal;
  } else if (type === 'method') {
    entry.parameters = core.parameters ?? [];
    entry.returns = core.returns ?? null;
    const method = model?.methods.find(method => method.core === core.name);
    if (method) entry.method = method.name;
  } else {
    const slot = model?.slots.find(slot => slot.core === core.name);
    if (slot) entry.parameter = slot.parameter;
  }

  if (entry.status === status.generated && isTested) entry.status = status.tested;
  if (entry.status === status.deferred) entry.reason ??= pendingAdapter;
  return entry;
}

export function buildCatalog({ root = packageRoot, results } = {}) {
  const inputs = loadInputs({ root });
  const registry = loadRegistry({ root, scan: false });
  const generated = build({ inputs, registry: registry.entries });
  const problems = [...registry.errors, ...generated.problems.map(problem => problem.text)];
  if (problems.length) throw new Error(problems.join('\n'));
  const matrix = read(join(root, 'qualification-matrix.json'));
  if (results) {
    const errors = verifyQualification(matrix, results);
    if (errors.length > 0) throw new Error(errors.join('\n'));
  }
  const models = new Map(generated.kinds.map(kind => [kind.tag, kind]));
  const manifest = read(join(root, '../core/custom-elements.json'));
  const declarations = new Map(manifest.modules.flatMap(module => module.declarations ?? [])
    .filter(declaration => declaration.tagName).map(declaration => [declaration.tagName, declaration]));
  const catalog = [];
  for (const component of inputs.metadata.components) {
    const model = models.get(component.tag);
    const dependent = component.tag === 'awc-ripple' || model?.mode === 'registration-only';
    const componentStatus = dependent ? status.internal : model ? status.generated : status.deferred;
    const memberStatus = model ? status.generated : componentStatus;
    const declaration = declarations.get(component.tag);
    if (!declaration) throw new Error(`Core manifest is missing ${component.tag}.`);
    declarations.delete(component.tag);
    const members = [];

    for (const [kind, list] of kinds) {
      const normalized = new Set();
      for (const core of component[list]) {
        const evidence = runtimeEvidence.get(`${component.tag}:${kind}:${core.name}`);
        const owner = model?.parent ? models.get(model.parent)?.name : model?.name;
        const isTested = Boolean(!model?.experimental && results && evidence && matrix.rows.some(row => row.component === owner &&
          row.tests?.some(test => test.startsWith(`${evidence}#`))));
        const member = mapMember(kind, core, model, memberStatus, isTested);
        if (isTested) member.evidence = evidence;
        members.push(member);
        normalized.add(core.name);
      }

      for (const member of manifestMembers(declaration, kind)) {
        if (normalized.has(member.name)) continue;
        members.push({ name: member.name, kind, status: status.internal, reason: 'Core manifest internal member.' });
      }
    }

    const componentEntry = { tag: component.tag, component: componentName(component.tag), status: componentStatus, members };
    if (componentStatus === status.deferred) componentEntry.reason = pendingAdapter;
    if (model?.experimental) componentEntry.experimentalDiagnostic = model.experimental;
    if (model?.support) componentEntry.supportProfile = model.support;
    else if (model && baselineTags.has(component.tag)) componentEntry.supportProfile = 'baseline-render-modes';
    if (model && !model.request) componentEntry.prerender = model.support === 'server-prerender';
    if (model?.parent) {
      componentEntry.parent = model.parent;
      componentEntry.discovery = model.discovery;
    }
    catalog.push(componentEntry);
  }

  if (declarations.size) throw new Error(`Normalized metadata is missing ${[...declarations.keys()].join(', ')}.`);
  return catalog;
}

export function mergeCatalogResults(batches) {
  if (batches.length === 0) return undefined;
  if (!usesOneHostedRun(batches)) throw new Error('Catalog qualification results must identify the same CI run attempt.');
  const packageNames = ['AWCUI.Blazor', 'AWCUI.Blazor.Ssr'];
  const digests = batches[0].packageDigests;
  if (batches.some(batch => packageNames.some(name => !digests?.[name] || digests[name] !== batch.packageDigests?.[name]))) {
    throw new Error('All qualification results must identify the same NuGet package pair.');
  }
  return { results: batches.flatMap(batch => batch.results), packageDigests: digests };
}

export function catalogSummary(components) {
  const wrappers = components.filter(component => component.experimentalDiagnostic || ['server-no-prerender', 'server-prerender'].includes(component.supportProfile) ||
    [status.generated, status.tested].includes(component.status));
  return [
    '# Awc.Blazor generated component surface',
    '',
    '| Component | Supported hosting profile | Experimental diagnostic | Public members with runtime evidence | Public members awaiting qualification |',
    '| --- | --- | --- | ---: | ---: |',
    ...wrappers.map(({ component, supportProfile, experimentalDiagnostic, members }) => {
      const tested = members.filter(member => member.status === status.tested).length;
      const generated = members.filter(member => member.status === status.generated).length;
      return `| \`${component}\` | ${supportProfile ?? ''} | ${experimentalDiagnostic ?? ''} | ${tested} | ${generated} |`;
    }),
    '',
    'The hosting profile states the supported API scope; it does not count as per-member qualification evidence. `baseline-render-modes` retains the documented Server/WebAssembly/Auto and prerender contract; `server-no-prerender` means Interactive Server with prerendering disabled; `server-prerender` allows Interactive Server with prerendering enabled or disabled, with the matching private SSR provider for full Core markup. See the JSON inventory for deferred members. The exhaustive qualification workflow separately requires physical accessibility and performance evidence.',
    '',
  ].join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { values } = parseArgs({ options: {
    results: { type: 'string', multiple: true, default: [] },
    markdown: { type: 'boolean', default: false },
  } });
  const results = mergeCatalogResults(values.results.map(file => read(resolve(file))));
  const components = buildCatalog({ results });
  console.log(values.markdown ? catalogSummary(components) : JSON.stringify({ components }, null, 2));
}
