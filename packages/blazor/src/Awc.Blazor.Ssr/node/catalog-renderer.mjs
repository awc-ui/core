import { projectChildren } from './catalog-children.mjs';
import { assertCatalogRenderWork, projectDataProperty } from './catalog-data.mjs';
import metadata from './catalog-metadata.generated.json' with { type: 'json' };

// Fixed adapter policy, applied only after consumer properties pass the closed schema.
const fixedProperties = {
  'awc-search': { layout: 'docked', trigger: 'bar', triggerFor: '', voiceSearch: false },
  'awc-multi-select': { virtualize: 'never' },
};

// Reviewed readable presentations: keep their data/semantics in the accessibility
// tree while the client capture guard blocks commands until attachment.
const readableFamilies = new Set([
  'awc-avatar', 'awc-badge', 'awc-divider', 'awc-loading-indicator', 'awc-meter', 'awc-progress-indicator',
  'awc-skeleton', 'awc-status-dot', 'awc-area-chart', 'awc-bar-chart', 'awc-line-chart', 'awc-pie-chart',
  'awc-sparkline', 'awc-organization-chart', 'awc-table', 'awc-table-container',
]);

const own = (value, key) => Object.hasOwn(value, key);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const fail = () => { throw new TypeError('Invalid catalog prerender snapshot'); };
const reserved = (entries, name) => entries.some(entry => entry.endsWith('*') ? name.startsWith(entry.slice(0, -1)) : name === entry);
export function object(value, allowed) {
  if (!record(value) || Object.keys(value).some(key => !allowed.includes(key))) fail();
  return value;
}

// The existing worker frame cap remains authoritative. This preflight also bounds
// traversal and DOM creation, including calls made without the framed worker.
function bounded(value, depth = 1, budget = { nodes: 0, bytes: 0 }) {
  if (depth > 32 || ++budget.nodes > 8192) fail();
  if (typeof value === 'string') {
    if (value.length > 8192 || !value.isWellFormed() || value.includes('\0')) fail();
    budget.bytes += Buffer.byteLength(value);
  } else if (typeof value === 'number') {
    if (!Number.isFinite(value)) fail();
  } else if (value !== null && typeof value === 'object') {
    if (Array.isArray(value) && value.length > 1024) fail();
    for (const [key, child] of Object.entries(value)) {
      if (['__proto__', 'prototype', 'constructor'].includes(key)) fail();
      budget.bytes += Buffer.byteLength(key);
      bounded(child, depth + 1, budget);
    }
  } else if (value !== null && typeof value !== 'boolean') fail();
  if (budget.bytes > 48 * 1024) fail();
}

export function propertyValue(definition, value) {
  if (value === null) return definition.nullable;
  return definition.values.some(candidate => {
    if (candidate.value === null && /^(?:".*"|true|false|-?[0-9]+(?:\.[0-9]+)?)$/.test(candidate.type)) return value === JSON.parse(candidate.type);
    if (candidate.type === 'string & {}') return typeof value === 'string';
    if (candidate.type === 'string[]') return Array.isArray(value) && value.every(item => typeof item === 'string');
    if (candidate.type === 'number[]') return Array.isArray(value) && value.every(item => typeof item === 'number' && Number.isFinite(item));
    if (!['string', 'number', 'boolean'].includes(candidate.type) || typeof value !== candidate.type) return false;
    return candidate.value === null || value === (candidate.type === 'number' ? Number(candidate.value) : candidate.type === 'boolean' ? candidate.value === 'true' : candidate.value);
  });
}

export function element(tag, props = {}, attributes = {}, children = [], text = '') {
  if (!own(metadata, tag)) fail();
  for (const [name, value] of Object.entries(props)) {
    const definition = metadata[tag].properties[name];
    if (!definition || !propertyValue(definition, value)) fail();
  }
  return { tag, props, attributes, children, text };
}
export function carrier(tag, attributes, text) { return { tag, props: {}, attributes, children: [], text }; }
export function requireCondition(condition) { if (!condition) fail(); }

// RadioPreviewSession deliberately uses its own presentation/registration shape.
// Normalize that reviewed shape into the same Core property path; instance tokens
// are only checked here and never serialized as Core state.
function radioSnapshot(snapshot) {
  const presentation = object(snapshot.presentation, ['name', 'selected']);
  if (typeof presentation.name !== 'string' || (presentation.selected !== null && (typeof presentation.selected !== 'string' || !presentation.selected.trim())) ||
      snapshot.value !== null || !Array.isArray(snapshot.children) || snapshot.children.length !== 1) fail();
  const child = object(snapshot.children[0], ['key', 'data']);
  if (typeof child.key !== 'string' || !child.key.trim()) fail();
  const data = object(child.data, ['instance', 'name', 'value', 'density', 'required', 'disabled', 'softDisabled', 'valueMissingLabel', 'attributes']);
  // Generated member presentation includes Name; the owning group supplies the effective name.
  if (own(data, 'name') && typeof data.name !== 'string') fail();
  if (typeof data.instance !== 'string' || !/^[a-f0-9]{32}$/.test(data.instance) || !record(data.attributes)) fail();
  const attributes = {};
  let classes = '', style = '';
  for (const [name, value] of Object.entries(data.attributes)) {
    if (!/^(?:id|class|style|title|dir|lang|hidden|inert|aria-(?:label|labelledby|describedby|errormessage)|data-(?!awc-)[a-z0-9_.:-]+)$/.test(name) || typeof value !== 'string') fail();
    if (name === 'class') classes = value;
    else if (name === 'style') style = value;
    else attributes[name] = value;
  }
  const properties = { name: presentation.name };
  for (const name of ['value', 'density', 'required', 'disabled', 'softDisabled', 'valueMissingLabel']) properties[name] = data[name];
  return { key: child.key, snapshot: { presentation: { properties, attributes, class: classes, style }, value: presentation.selected === child.key, children: [] } };
}

export function validateCatalogRequest(request) {
  try {
    bounded(request);
    if (Buffer.byteLength(JSON.stringify(request)) > 64 * 1024) fail();
    object(request, ['kind', 'props']);
    if (request.kind !== 'catalog') fail();
    const { tag } = object(request.props, ['tag', 'snapshot', 'loadingText']);
    if (own(request.props, 'loadingText') && typeof request.props.loadingText !== 'string') fail();
    let { snapshot } = request.props;
    if (typeof tag !== 'string' || !own(metadata, tag) || metadata[tag].mode !== 'shell') fail();
    object(snapshot, ['presentation', 'value', 'children']);
    const radio = tag === 'awc-radio' && record(snapshot.presentation) && own(snapshot.presentation, 'name') ? radioSnapshot(snapshot) : null;
    if (radio) snapshot = radio.snapshot;
    if (!own(snapshot, 'value') || !Array.isArray(snapshot.children)) fail();
    const presentation = object(snapshot.presentation ?? {}, ['class', 'style', 'attributes', 'properties', 'events', 'slots', 'notifyInput', 'updateOn', 'checkboxLabel', 'checkboxIndeterminateRevision', 'button', 'navigation']);
    let navigation;
    if (own(presentation, 'navigation')) {
      if (tag !== 'awc-navigation-bar') fail();
      const context = object(presentation.navigation, ['currentUri', 'baseUri']);
      if (typeof context.currentUri !== 'string' || typeof context.baseUri !== 'string') fail();
      const page = new URL(context.currentUri), base = new URL(context.baseUri);
      if ([page, base].some(url => !['http:', 'https:'].includes(url.protocol) || url.username || url.password)) fail();
      navigation = { page, base };
    }
    const kind = metadata[tag];
    const props = {};
    for (const [name, value] of Object.entries(object(presentation.properties ?? {}, Object.keys(kind.properties)))) {
      const definition = kind.properties[name];
      if (!['consumer', 'semantic'].includes(definition.class)) fail();
      // These optional flags are deliberately reset to undefined by the live adapter.
      if (value === null && (tag === 'awc-chip' && ['selected', 'removable', 'selectable'].includes(name) || tag === 'awc-fab' && name === 'extended')) continue;
      const next = value === null && own(kind.falsy, name) ? kind.falsy[name] : value;
      const projected = projectDataProperty(tag, name, next);
      if (!projected && !propertyValue(definition, next)) fail();
      if (!projected || projected.value !== undefined) props[name] = projected ? projected.value : next;
    }
    Object.assign(props, fixedProperties[tag]);
    if (kind.binding) {
      const { property, wire } = kind.binding;
      const value = snapshot.value;
      const nullableNumber = ['awc-rating', 'awc-slider'].includes(tag) && value === null;
      if (!(nullableNumber || (wire === 'string-array' ? Array.isArray(value) && value.every(item => typeof item === 'string') : typeof value === wire || value === null && kind.properties[property]?.nullable))) fail();
      if (tag === 'awc-slider') props.awcManagedValue = { value, preservePointer: false };
      else props[property] = tag === 'awc-rating' ? value ?? 0 : value;
    } else if (snapshot.value !== null) fail();
    const attributes = {};
    const seen = new Set();
    if (!record(presentation.attributes ?? {})) fail();
    for (const [raw, value] of Object.entries(presentation.attributes ?? {})) {
      const name = raw.toLowerCase();
      if (typeof value !== 'string' || seen.has(name) || ['class', 'style'].includes(name)) fail();
      seen.add(name);
      if (/^[a-z_:][-a-z0-9_.:]*$/.test(name) && !reserved(kind.reserved.attributes, name)) attributes[name] = value;
    }
    if (presentation.class != null) {
      if (typeof presentation.class !== 'string') fail();
      attributes.class = presentation.class.split(/[\t\n\f\r ]+/).filter(name => name && !reserved(kind.reserved.classes, name)).join(' ');
    }
    if (presentation.style != null && typeof presentation.style !== 'string') fail();
    if (presentation.events != null && (!Array.isArray(presentation.events) || new Set(presentation.events).size !== presentation.events.length || presentation.events.some(name => typeof name !== 'string' || !/^[a-z]+$/.test(name) || name.startsWith('on')))) fail();
    if (presentation.notifyInput != null && typeof presentation.notifyInput !== 'boolean') fail();
    if (presentation.updateOn != null && !['input', 'change'].includes(presentation.updateOn)) fail();
    if (presentation.button != null) {
      if (!['awc-button', 'awc-card', 'awc-fab', 'awc-icon-button', 'awc-split-button'].includes(tag)) fail();
      object(presentation.button, ['cancelClick', 'disableEnhancedNavigation']);
      if (Object.values(presentation.button).some(value => typeof value !== 'boolean')) fail();
      if (presentation.button.disableEnhancedNavigation) attributes['data-enhance-nav'] = 'false';
    }
    const children = [];
    for (const [slot, text] of Object.entries(object(presentation.slots ?? {}, Object.keys(kind.slots)))) {
      if (typeof text !== 'string') fail();
      children.push(carrier('span', { ...(tag === 'awc-card' ? { 'data-awc-card-content': '' } : tag === 'awc-button' ? { 'data-awc-button-text': '' } : { 'data-awc-slot': slot }), ...(slot ? { slot } : {}), ...(/-icon$/.test(slot) ? { class: 'material-symbols-outlined', 'aria-hidden': 'true' } : {}) }, text));
    }
    if (radio) attributes['data-awc-child-key'] = radio.key;
    const tree = element(tag, {}, attributes, children);
    tree.props = props;
    projectChildren(tree, snapshot.children, { element, carrier, object, check: requireCondition, metadata, navigation });
    tree.attributes['data-awc-catalog-pending'] = '';
    if (readableFamilies.has(tag)) tree.attributes['data-awc-catalog-readable'] = '';
    else if (!own(tree.attributes, 'inert')) tree.attributes.inert = 'awc-catalog';
    // Managed requests supply Strings.Slow. Legacy private callers may omit it;
    // the client fills any existing empty notice from the same configured strings.
    (tree.siblings ??= []).push(carrier('span', { 'data-awc-catalog-status': '', role: 'status' }, request.props.loadingText ?? ''));
    function checkProps(node) { bounded(node.props); node.children.forEach(checkProps); }
    [tree, ...(tree.siblings ?? [])].forEach(checkProps);
    tree.style = presentation.style ?? '';
    assertCatalogRenderWork(tree);
    return tree;
  } catch { return null; }
}

export async function renderCatalog(renderToString, encodeSsrAttributes, escapeSsrAttribute, tree) {
  assertCatalogRenderWork(tree);
  const escape = value => escapeSsrAttribute(value).replace(/\r/g, '&#13;');
  function markup(node) {
    const declared = Object.fromEntries(Object.entries(metadata[node.tag]?.properties ?? {}).map(([name, value]) => [name, value.attribute]));
    if (node.tag === 'awc-search') Object.assign(declared, { layout: 'layout', trigger: 'trigger', triggerFor: 'trigger-for', voiceSearch: 'voice-search' });
    // Core's navigation parent reads this flag by presence before child upgrade.
    // Keep false in the property carrier, but omit the false presence attribute.
    const encodedProps = node.tag === 'awc-navigation-tab'
      ? Object.fromEntries(Object.entries(node.props).filter(([name, value]) => name !== 'softDisabled' || value !== false)) : node.props;
    const encoded = encodeSsrAttributes(node.tag, encodedProps, declared);
    const attributes = { ...node.attributes };
    if (metadata[node.tag]) attributes['data-awc-catalog-props'] = JSON.stringify(node.props);
    const attrs = Object.entries(attributes).map(([name, value]) => ` ${name}="${escape(value)}"`).join('');
    return `<${node.tag}${encoded.attributes.replace(/\r/g, '&#13;')}${attrs}>${escape(node.text)}${node.children.map(markup).join('')}</${node.tag}>`;
  }
  function initialize(host, node) {
    if (!host || host.localName !== node.tag) fail();
    for (const [name, value] of Object.entries(node.props)) host[name] = value;
    if (node.style) {
      const parser = host.ownerDocument.createElement('div');
      parser.style.cssText = node.style;
      // Stencil's server CSSOM exposes cssText/getPropertyValue, but no item().
      const names = typeof parser.style.item === 'function'
        ? Array.from({ length: parser.style.length }, (_, index) => parser.style.item(index))
        : parser.style.cssText.split(';').map(rule => rule.slice(0, rule.indexOf(':')).trim()).filter(Boolean);
      for (const name of names) {
        if (!reserved(metadata[node.tag].reserved.declarations, name)) host.style.setProperty(name, parser.style.getPropertyValue(name),
          typeof parser.style.getPropertyPriority === 'function' ? parser.style.getPropertyPriority(name) : '');
      }
    }
    node.children.forEach((child, index) => initialize(host.children[index], child));
  }
  const roots = [tree, ...(tree.siblings ?? [])];
  const result = await renderToString(roots.map(markup).join(''), {
    fullDocument: false, serializeShadowRoot: 'declarative-shadow-dom', clientHydrateAnnotations: true,
    removeHtmlComments: false, removeUnusedStyles: false,
    beforeHydrate(document) {
      const hosts = Array.from(document.body.children);
      roots.forEach((root, index) => initialize(hosts[index], root));
    },
  });
  if (result.diagnostics.some(item => item.level === 'error') || !result.html?.includes('shadowrootmode="open"')) throw new Error('Core catalog server rendering failed');
  // HTML newline normalization must not change opaque child keys on adoption.
  return { html: result.html.replace(/<[^>]+>/g, tag => tag.replace(/\r/g, '&#13;')) };
}
