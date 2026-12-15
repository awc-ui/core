import { blazorComponents, blazorDocumentationVersion } from './blazor-api-metadata.js';
import { blazorChartValue } from './blazor-chart-values.js';
import { blazorTypedComplexValue } from './blazor-typed-complex-values.js';
import { blazorCompositeValue } from './blazor-composite-values.js';
import { blazorWebExample } from './blazor-web-example.js';
import { recipeTree, recipePropertyValues } from './usage-snippets.js';
import { recipeFor } from './recipes.js';
import { chartVariants } from './chart-variants.js';

const csharpString = value => JSON.stringify(String(value)).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const attribute = value => `@(${csharpString(value)})`;
const result = (title, description, code, notes = [], status = 'supported', language = 'razor') => ({ title, description, code, notes, status, language });
const unsupported = description => result('Blazor adapter boundary', description, null, [], 'unsupported');
const entryFor = component => blazorComponents[component?.tag || component?.tagName];
const upper = name => name[0].toUpperCase() + name.slice(1);

function valueFor(entry, parameter, value) {
  const type = entry.parameters[parameter];
  if (!type) return null;
  const bare = type.replace(/\?$/, '');
  if (value === null && type.endsWith('?')) return '@null';
  if (bare === 'string') return typeof value === 'string' ? attribute(value) : null;
  if (bare === 'bool') return typeof value === 'boolean' ? String(value) : null;
  if (['int', 'long'].includes(bare)) return Number.isSafeInteger(value) && (bare !== 'int' || value >= -2147483648 && value <= 2147483647) ? String(value) : null;
  if (['double', 'float', 'decimal'].includes(bare)) return typeof value === 'number' && Number.isFinite(value) ? String(value) : null;
  const member = entry.enums[bare]?.[String(value)];
  if (member) return `${bare}.${member}`;
  if (value === false && type.endsWith('?') && entry.enums[bare]) return '@null';
  return null;
}

// Edit only the selected Razor tag in a verified example. Keep the adapter's
// typed child collection and managed state intact; never convert arbitrary HTML
// children or Core data objects to an invented Razor API.
function expressionEnd(source, start) {
  let depth = 1, index = start + 2, quote;
  while (index < source.length && depth) {
    const character = source[index++];
    if (quote) {
      if (character === '\\') index++;
      else if (character === quote) quote = undefined;
    } else if (character === '"' || character === "'") quote = character;
    else if (character === '(') depth++;
    else if (character === ')') depth--;
  }
  return index;
}
function quotedEnd(source, start) {
  const quote = source[start];
  let index = start + 1;
  while (index < source.length) {
    if (source[index] === '@' && source[index + 1] === '(') index = expressionEnd(source, index);
    else if (source[index++] === quote) break;
  }
  return index;
}
function tagAttributes(code, entry) {
  const match = new RegExp(`<${entry.name}\\b`).exec(code);
  if (!match) return null;
  let end = match.index + match[0].length;
  const spans = new Map();
  while (end < code.length && code[end] !== '>') {
    if (/\s|\//.test(code[end])) { end++; continue; }
    const start = end;
    while (end < code.length && !/[\s=>]/.test(code[end])) end++;
    const name = code.slice(start, end);
    while (/\s/.test(code[end] || '')) end++;
    if (code[end] === '=') {
      end++; while (/\s/.test(code[end] || '')) end++;
      if (code[end] === '"' || code[end] === "'") end = quotedEnd(code, end);
      else while (end < code.length && !/[\s>]/.test(code[end])) end++;
    }
    spans.set(name, { start, end });
  }
  return { spans, end };
}
function setAttributes(code, entry, attributes) {
  const found = tagAttributes(code, entry);
  if (!found) return code;
  const { spans, end } = found, changes = [], additions = [];
  for (const [name,value] of Object.entries(attributes)) {
    if (value === null || [...spans.keys()].some(key => key === `@bind-${name}` || key.startsWith(`@bind-${name}:`))) continue;
    const replacement = `${name}="${value}"`, span = spans.get(name);
    if (span) changes.push({ ...span, replacement }); else additions.push(replacement);
  }
  if (additions.length) {
    let position = end;
    if (code[position - 1] === '/') position--;
    changes.push({ start:position, end:position, replacement:` ${additions.join(' ')} ` });
  }
  for (const change of changes.sort((a,b) => b.start - a.start)) code = code.slice(0,change.start) + change.replacement + code.slice(change.end);
  return code;
}

function addCode(code, declarations, output = '') {
  if (code.includes('@code {')) return code.replace('@code {', `${output ? `${output}\n\n` : ''}@code {\n${declarations}\n`);
  return `${code}${output ? `\n\n${output}` : ''}\n\n@code {\n${declarations}\n}`;
}

const chartSlotAttrs = ['class', 'style', 'aria-hidden'];

function isChartSlotNode(node, root = false) {
  if (node.text !== undefined) return true;
  const { tag, attrs, children } = node;
  const keys = Object.keys(attrs).filter(name => !(root && name === 'slot'));
  if (tag === 'awc-progress-indicator') {
    return keys.every(name => [...chartSlotAttrs, 'variant', 'indeterminate', 'size', 'label'].includes(name)) &&
      (attrs.variant === 'linear' && attrs.size === undefined || attrs.variant === 'circular' && attrs.size === '40') &&
      Object.hasOwn(attrs, 'indeterminate') && typeof attrs.label === 'string' && !children.length;
  }
  return ['div', 'span', 'strong'].includes(tag) && keys.every(name => chartSlotAttrs.includes(name)) &&
    children.every(child => isChartSlotNode(child));
}

function authoredChartSlot(tag, html, options, children) {
  if (typeof html !== 'string' || options.text !== undefined || Object.keys(options.slots || {}).length) return null;
  const source = html.trim(), closing = `</${tag}>`;
  if (!source.endsWith(closing)) return null;
  const opening = source.match(/^<[\w-]+(?:\s+(?:[^<>"']|"[^"]*"|'[^']*')*)?>/);
  if (!opening) return null;
  const markup = source.slice(opening[0].length, -closing.length);
  const page = chartVariants.find(page => page.tag === tag && page.slot && page.slot === markup);
  if (!page) return null;
  const nodes = children.filter(node => node.tag || node.text.trim());
  const slot = nodes[0]?.attrs?.slot;
  if (slot === 'footer') return page.id === 'md-line-chart--event-payloads' ? { page, nodes } : null;
  if (!['loader', 'loading', 'empty', 'center'].includes(slot) || !nodes.every(node => node.attrs?.slot === slot && isChartSlotNode(node, true))) return null;
  return { page, nodes };
}

// Use only the elements and attributes found in the authored chart fixtures.
// Text and attributes are encoded as strings before being emitted as Razor.
function chartSlotNode(node) {
  if (node.text !== undefined) return node.text.trim() ? attribute(node.text) : '';
  const { tag, attrs, children } = node;
  const present = Object.entries(attrs).filter(([name]) => chartSlotAttrs.includes(name))
    .map(([name, value]) => ` ${name}="${attribute(value)}"`).join('');
  if (tag === 'awc-progress-indicator') {
    const circular = attrs.variant === 'circular';
    const size = circular ? ' Size="40"' : '';
    return `<MdProgressIndicator Variant="MdProgressIndicatorVariant.${circular ? 'Circular' : 'Linear'}" Indeterminate="true" Label="${attribute(attrs.label)}"${size}${present} />`;
  }
  if (!['div', 'span', 'strong'].includes(tag)) return '';
  return `<${tag}${present}>${children.map(chartSlotNode).join('')}</${tag}>`;
}

function renderChartSlot(page, nodes, values, attributes, fields, chart) {
  const slot = nodes[0]?.attrs.slot;
  const { tag } = page;
  if (slot === 'footer') {
    attributes.OnMdAxisClick = 'RecordAxisClick';
    attributes.OnMdZoom = 'RecordZoom';
    fields.push(`    private readonly System.Collections.Generic.List<(string Name, string Message)> _events = new();

    private void RecordAxisClick(MdLineChartAxisClickEventArgs args) =>
        RecordChartEvent("mdAxisClick", $"Data index {args.DataIndex}");

    private void RecordZoom(MdLineChartZoomEventArgs args) =>
        RecordChartEvent("mdZoom", args.Reset ? "Reset" : $"Indexes {args.StartIndex}–{args.EndIndex}");

    private void RecordChartEvent(string name, string message)
    {
        _events.Insert(0, (name, message));
        if (_events.Count > 4)
            _events.RemoveAt(4);
    }`);
    return chart() + `

<div role="log" aria-label="Chart events" style="${attribute(nodes[0].attrs.style)}">
    @if (_events.Count == 0)
    {
        <span style="opacity: .6;">No events yet. Click the plot background or adjust the zoom slider.</span>
    }
    @foreach (var entry in _events)
    {
        <div><strong>@entry.Name</strong> @entry.Message</div>
    }
</div>`;
  }
  const loading = slot === 'loader' || slot === 'loading';
  const empty = slot === 'empty';
  const center = slot === 'center';
  if (loading && values.loading !== true || empty && (values.loading || values.series?.length) ||
      center && (values.loading || !values.data?.length)) return chart();

  const body = nodes.map(chartSlotNode).join('\n        ');
  let style, status = '', hideDefault = '';
  if (center) {
    const top = page.id === 'md-pie-chart--semi-circle-gauge' ? 'calc(100% - 24px)'
      : String(values.legend).startsWith('bottom') ? 'calc(50% - 18px)' : '50%';
    style = `position: absolute; inset-inline: 0; top: ${top}; transform: translateY(-50%); pointer-events: none; text-align: center; color: var(--md-pie-chart-center-color, var(--md-sys-color-on-surface, #1c1b1f));`;
  } else {
    const part = loading ? 'loading' : 'empty';
    hideDefault = `\n\n<style>.chart-with-${part}-overlay > ${tag}::part(${part}) { visibility: hidden; }</style>`;
    style = `position: absolute; inset: 0; z-index: 1; display: grid; place-content: center; justify-items: center; gap: 12px; text-align: center; color: var(--md-sys-color-on-surface-variant, #49454f); background: var(--md-sys-color-surface-container-low, #f7f2fa); border-radius: 16px;`;
    if (loading) style += ' grid-template-columns: 1fr;';
    status = loading && values.loadingLabel ? ` role="status" aria-label="${attribute(values.loadingLabel)}"` : ' role="status"';
  }
  const kind = loading ? 'loading' : slot;
  return `<div class="chart-with-${kind}-overlay" style="position: relative;">
    ${chart().split('\n').join('\n    ')}
    <div${status} style="${style}">
        ${body}
    </div>
</div>${hideDefault}`;
}

/** Offline, reviewed Razor examples; scalar edits use actual public parameters. */
export function blazorUsageSnippet(component, props = {}, { slots = {}, css = {}, rules = [], text } = {}) {
  const entry = entryFor(component);
  if (!entry) return `@* ${component?.tag || 'This component'} has no public Razor wrapper in Blazor ${blazorDocumentationVersion}. Use its supported parent or the HTML example. *@`;
  const attrs = {};
  let source = entry.snippet;
  for (const [name, value] of Object.entries(props)) {
    const parameter = entry.propertyAliases?.[name] || upper(name);
    const binding = entry.bindings?.[parameter];
    if (binding) {
      const literal = valueFor({ ...entry, parameters:{ [parameter]:binding.type } }, parameter, value);
      if (literal !== null) {
        const initializer = literal === '@null' ? 'null' : binding.type.replace(/\?$/, '') === 'string' ? csharpString(value) : `${literal}${binding.type.replace(/\?$/, '') === 'decimal' ? 'm' : binding.type.replace(/\?$/, '') === 'float' ? 'f' : ''}`;
        source = source.replace(binding.declaration, () => `private ${binding.type} ${binding.field} = ${initializer};`);
      }
      continue;
    }
    if (Object.hasOwn(entry.parameters, parameter)) attrs[parameter] = valueFor(entry, parameter, value);
    else if (/^(aria-[a-z-]+|title)$/.test(name) && Object.hasOwn(entry.parameters, 'AdditionalAttributes')) attrs[name] = attribute(value);
  }
  const content = { ...(text === undefined ? {} : { '': text }), ...slots };
  for (const [slot, value] of Object.entries(content)) {
    const parameter = entry.slots[slot];
    if (parameter) attrs[parameter] = valueFor(entry, parameter, value);
  }
  const style = Object.entries(css).filter(([name, value]) => /^--[a-zA-Z0-9-]+$/.test(name) && typeof value === 'string').map(([name,value]) => `${name}: ${value};`).join(' ');
  if (style && Object.hasOwn(entry.parameters, 'AdditionalAttributes')) attrs.style = attribute(style);
  let code = setAttributes(source, entry, attrs);
  if (rules.length && Object.hasOwn(entry.parameters, 'AdditionalAttributes')) {
    code = setAttributes(code, entry, { 'data-laboratory-style': 'custom' });
    const selector = `${component.tag || component.tagName}[data-laboratory-style="custom"]`;
    const declarations = rules.map(({ part, suffix = '', descendant = '', property, value }) => `${selector}${suffix}${part ? `::part(${part})` : ''}${descendant} { ${property}: ${value}; }`).join('\n');
    // Razor interprets @ even inside style elements. Keep CSS as a C# string so
    // no user-entered CSS can terminate the Razor document or become code.
    code = addCode(code, `    private const string _appearanceCss = ${csharpString(declarations)};`, '<style>@_appearanceCss</style>');
  }
  return code;
}

/** Generate from the current configuration; catalog samples are API references only. */
export function blazorUsageExample(component, props = {}, options = {}) {
  const tag = component?.tag || component?.tagName;
  const entry = entryFor(component);
  const recipe = recipeFor(tag);
  const html = options.html ?? recipe.html;
  const tree = recipeTree(tag, html);
  const diagnostics = [];
  const issue = (path, message) => diagnostics.push({ path, message });
  const fallback = () => ({ ...blazorWebExample(component, props, { ...options, html }), mode: 'interop', diagnostics });
  if (!entry) {
    issue(tag, 'This component uses the Core component directly from Razor.');
    return fallback();
  }
  // A typed wrapper cannot safely substitute a different sample for authored
  // parents, siblings, arbitrary slot markup or interactive recipe controls.
  const roots = tree.nodes.filter(node => node.text === undefined || node.text.trim());
  if (roots.length !== 1 || roots[0] !== tree.selected) issue('content', 'The example preserves the current parent and sibling composition.');
  const chartSlot = authoredChartSlot(tag, html, options, tree.selected.children);
  const content = {};
  for (const child of chartSlot ? [] : tree.selected.children) {
    if (child.text !== undefined) content[''] = (content[''] || '') + child.text;
    else if (child.tag === 'span' && Object.keys(child.attrs).every(key => key === 'slot') && child.children.every(node => node.text !== undefined)) {
      const slot = child.attrs.slot || '';
      content[slot] = (content[slot] || '') + child.children.map(node => node.text).join('');
    } else issue('content', 'The example preserves the current child components and slot markup.');
  }
  if (options.text !== undefined) content[''] = options.text;
  Object.assign(content, options.slots || {});
  const values = { ...recipePropertyValues(component, { html, props: {} }), ...props };
  const attributes = {}, fields = [], chartChildren = new Map();
  const typeFor = parameter => entry.parameters[parameter]?.replaceAll('TValue', entry.referenceType?.match(/<([^>]+)>/)?.[1] || 'TValue');
  const encode = (parameter, value) => {
    const mapped = blazorChartValue(tag, parameter, value) || blazorTypedComplexValue(tag, parameter, value) || blazorCompositeValue(tag, parameter, value);
    if (mapped) {
      if (mapped.expression === null) for (const diagnostic of mapped.diagnostics) issue(parameter, typeof diagnostic === 'string' ? diagnostic : diagnostic.message);
      if (mapped.fields?.length) fields.push(...mapped.fields);
      if (mapped.childContent) chartChildren.set(parameter, mapped.childContent);
      return mapped.expression;
    }
    const type = typeFor(parameter);
    if (!type) return null;
    const literal = valueFor({ ...entry, parameters: { [parameter]: type } }, parameter, value);
    if (literal === null) return null;
    if (literal === '@null') return 'null';
    if (type.replace(/\?$/, '') === 'string') return csharpString(value);
    return literal + (type.replace(/\?$/, '') === 'decimal' ? 'm' : type.replace(/\?$/, '') === 'float' ? 'f' : '');
  };
  const set = (parameter, value, path) => {
    const expression = encode(parameter, value);
    if (expression === null) { issue(path, 'The public Razor parameter cannot represent this value without changing it.'); return; }
    const binding = entry.bindings?.[parameter];
    if (binding && Object.hasOwn(entry.parameters, `${parameter}Changed`)) {
      const field = `_current${parameter}`;
      fields.push(`    private ${typeFor(parameter)} ${field} = ${expression};`);
      attributes[`@bind-${parameter}`] = field;
    } else attributes[parameter] = `@(${expression})`;
  };
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined) continue;
    const parameter = entry.propertyAliases?.[name] || upper(name);
    if (Object.hasOwn(entry.parameters, parameter)) set(parameter, value, name);
    else if (/^(aria-[a-z-]+|title)$/.test(name) && Object.hasOwn(entry.parameters, 'AdditionalAttributes')) attributes[name] = attribute(value);
    else issue(name, 'This Core property is preserved through the Razor JavaScript module.');
  }
  for (const [slot, value] of Object.entries(content)) {
    if (!slot && typeof value === 'string' && !value.trim() && !Object.hasOwn(options.slots || {}, slot) && options.text === undefined) continue;
    const parameter = entry.slots[slot];
    if (parameter && typeof value === 'string') set(parameter, value, `slot:${slot}`);
    else issue(`slot:${slot}`, 'This slot is preserved as authored content.');
  }
  const declaredAttrs = new Set((component.properties || []).map(property => typeof property === 'string' ? property : property.attribute || property.name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)));
  for (const [name, value] of Object.entries(tree.selected.attrs)) {
    if (declaredAttrs.has(name)) continue;
    if (/^(class|style|id|title|dir|role|tabindex|aria-[a-z-]+|data-[a-z-]+)$/.test(name) && Object.hasOwn(entry.parameters, 'AdditionalAttributes')) attributes[name] = attribute(value ?? '');
    else issue(name, 'This authored attribute is preserved in the Core example.');
  }
  const style = Object.entries(options.css || {}).filter(([name, value]) => /^--[a-zA-Z0-9-]+$/.test(name) && typeof value === 'string').map(([name,value]) => `${name}: ${value};`).join(' ');
  if (style) {
    if (Object.hasOwn(entry.parameters, 'AdditionalAttributes')) attributes.style = attribute([tree.selected.attrs.style, style].filter(Boolean).join(' '));
    else issue('style', 'The example preserves the current custom properties.');
  }
  if (options.segmentedContext?.mode === 'set' || options.buttonGroupSelection || options.themeTokens && Object.keys(options.themeTokens).length) issue('configuration', 'The example preserves the current composition and theme configuration.');
  if (diagnostics.length) return fallback();
  const childMarkup = [...chartChildren.entries()].filter(([,markup]) => markup).map(([parameter,markup]) => {
    delete attributes[parameter];
    return markup;
  }).join('\n');
  const genericType = entry.referenceType?.match(/<([^>]+)>/)?.[1];
  if (genericType) attributes.TValue = genericType;
  let styles = '';
  if (options.rules?.length) {
    if (!Object.hasOwn(entry.parameters, 'AdditionalAttributes')) { issue('style', 'The example preserves the current part styles.'); return fallback(); }
    attributes['data-laboratory-style'] = 'custom';
    const selector = `${tag}[data-laboratory-style="custom"]`;
    const css = options.rules.map(({ part, suffix = '', descendant = '', property, value }) => `${selector}${suffix}${part ? `::part(${part})` : ''}${descendant} { ${property}: ${value}; }`).join('\n');
    fields.push(`    private const string _appearanceCss = ${csharpString(css)};`);
    styles = '\n\n<style>@_appearanceCss</style>';
  }
  const chartContent = childMarkup ? `>\n    ${childMarkup.split('\n').join('\n    ')}\n</${entry.name}>` : ' />';
  const renderChart = () => `<${entry.name}${Object.entries(attributes).map(([name,value]) => `\n    ${name}="${value}"`).join('')}${chartContent}`;
  const markup = chartSlot ? renderChartSlot(chartSlot.page, chartSlot.nodes, values, attributes, fields, renderChart) : renderChart();
  const code = `@using Awc.Blazor.Components\n@using Microsoft.AspNetCore.Components.Web\n@rendermode @(new InteractiveServerRenderMode(prerender: true))\n\n${markup}${styles}${fields.length ? `\n\n@code {\n${fields.join('\n')}\n}` : ''}`;
  return { code, mode: 'typed', diagnostics: [] };
}


/** Examples map to declared Razor callbacks, methods and content parameters. */
export function blazorApiExample(component, kind, member) {
  const entry = entryFor(component), name = member?.name || '';
  if (!entry) return unsupported(`There is no public Razor wrapper for this component in Blazor ${blazorDocumentationVersion}.`);
  if (kind === 'event') {
    const parameter = `On${upper(name)}`, type = entry.parameters[parameter];
    if (!type?.startsWith('EventCallback')) return unsupported(`The ${name} Core event is not exposed as a typed callback on ${entry.name}. Use the verified managed-state example above for this adapter.`);
    const argument = type.match(/^EventCallback<(.+)>$/)?.[1];
    const handler = `Handle${upper(name)}`;
    let code = setAttributes(entry.snippet, entry, { [parameter]: handler });
    const fields = entry.eventTypes[argument]?.fields || [];
    const field = fields.find(value => ['string','bool','int','double'].includes(value.type));
    const message = argument ? field ? `args.${field.name}.ToString()` : 'System.Text.Json.JsonSerializer.Serialize(args)' : csharpString(`${name} received`);
    code = addCode(code, `    private string _lastEvent = "Ready";\n    private void ${handler}(${argument ? `${argument} args` : ''})\n    {\n        _lastEvent = ${message};\n    }`, '<output aria-live="polite">@_lastEvent</output>');
    const notes = ['Callbacks receive the adapter’s C# event arguments, not a browser CustomEvent.'];
    if (name === 'mdClick' && Object.hasOwn(entry.parameters,'CancelClick')) notes.push('Use CancelClick to veto activation synchronously. An asynchronous C# handler cannot call browser preventDefault().');
    if (name === 'mdChange') notes.push('This callback observes a committed change. Use the wrapper’s documented binding or cancellation controls to manage state.');
    return result(`Handle ${parameter}`, `Bind the ${type} parameter on ${entry.name}.`, code, notes);
  }
  if (kind === 'slot') {
    const parameter = entry.slots[name];
    if (parameter) return result(`Set ${parameter}`, `The ${name || 'default'} slot is supplied through the ${parameter} plain-text parameter.`, setAttributes(entry.snippet, entry, { [parameter]: attribute(name ? `${name} content` : 'Your content') }), ['Strings are rendered as text; they are not arbitrary Razor child markup.']);
    if (!name && Object.hasOwn(entry.parameters,'ChildContent')) return result('Compose typed child components', `${entry.name} accepts its supported Razor children through ChildContent.`, entry.snippet, ['Keep the typed child components shown here; arbitrary HTML slot children are not equivalent to this adapter’s collection.']);
    return unsupported(`The ${name || 'default'} Core slot has no equivalent public content parameter on ${entry.name}. The usage example shows the content composition supported by this adapter.`);
  }
  if (kind === 'method') {
    const method = entry.methods[name];
    if (!method) return unsupported(`The Core method ${name} is not exposed as a public asynchronous method on ${entry.name}. Use its managed parameters and callbacks instead.`);
    const parameters = method.parameters.split(',').map(value => value.trim()).filter(value => value && !value.startsWith('CancellationToken'));
    const argumentsList = [];
    for (const parameter of parameters) {
      const type = parameter.split(' ')[0];
      const sample = type === 'string' ? csharpString(name === 'setCustomValidity' ? 'Please review this value.' : 'Example') : type === 'bool' ? 'true' : ['int','long','double','float','decimal'].includes(type) ? '1' : null;
      if (sample === null) return unsupported(`${entry.name}.${method.name} uses typed arguments (${method.parameters}). Supply the application’s typed data; the Core JSON method example is not a Razor call.`);
      argumentsList.push(sample);
    }
    const refSpan = tagAttributes(entry.snippet, entry)?.spans.get('@ref');
    const existingRef = refSpan && entry.snippet.slice(refSpan.start, refSpan.end).match(/^@ref="([A-Za-z_]\w*)"$/)?.[1];
    const reference = existingRef || '_component';
    let code = existingRef ? entry.snippet : setAttributes(entry.snippet, entry, { '@ref': reference });
    const referenceType = entry.referenceType || entry.name;
    code = addCode(code, `${existingRef ? '' : `    private ${referenceType}? ${reference};\n`}    private async System.Threading.Tasks.Task RunMethodAsync()\n    {\n        if (${reference} is not null)\n            await ${reference}.${method.name}(${argumentsList.join(', ')});\n    }`, `<button @onclick="RunMethodAsync">Run ${method.name}</button>`);
    return result(`Call ${method.name}`, `Use a typed component reference after the interactive component has mounted. Returns ${method.returnType}.`, code, ['Call this from an interactive handler, after the component reference has been assigned.']);
  }
  if (kind === 'cssPart') {
    if (!/^[a-zA-Z][\w-]*$/.test(name)) return unsupported('No valid CSS part name is available.');
    const tag = component.tag || component.tagName;
    const code = setAttributes(entry.snippet, entry, { 'class': 'custom-component' });
    return result(`Style the ${name} part`, 'Apply the component’s public shadow part selector in your application stylesheet.', `${code}\n\n<style>\n${tag}.custom-component::part(${name}) {\n    outline: 2px solid var(--md-sys-color-primary);\n    outline-offset: 2px;\n}\n</style>`, ['Use global CSS (for example app.css). Blazor scoped .razor.css requires a surrounding HTML element and ::deep for child component styles.']);
  }
  return unsupported('This Core API has no verified Razor example.');
}

export function blazorEventType(component, event) {
  const entry = entryFor(component), callback = entry?.parameters[`On${upper(event.name)}`];
  const type = callback?.match(/^EventCallback<(.+)>$/)?.[1];
  const definition = entry?.eventTypes[type];
  if (!type || !definition) return null;
  return { type, code: definition.declaration };
}
