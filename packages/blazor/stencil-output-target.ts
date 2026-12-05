/*
 * Core `docs-custom` output target for the Awc.Blazor generator (AD-3, FR-51).
 *
 * The production Core build hands Stencil's JsonDocs to this target, which
 * normalizes it into packages/blazor/metadata/awc-components.json: event flags,
 * method return types, nullability, and property-versus-attribute behavior,
 * with no version, timestamp, compiler field, or absolute path. The output is
 * canonical (fixed key order, code-unit sorting, 2-space JSON, LF, trailing
 * newline) and is written atomically, only when its bytes change.
 *
 * Stencil's config loader transpiles this module to CommonJS, so it uses Node
 * built-ins only: no import.meta, no __dirname, no top-level await, and no
 * import from @stencil/core, which does not resolve from packages/blazor.
 * Paths resolve from `config.rootDir`.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

// The JsonDocs subset this target reads, mirrored from Stencil 4.44.0
// (internal/stencil-public-docs.d.ts).
interface JsonDocsTypeReference {
  location?: string;
  path?: string;
  id: string;
}

interface JsonDocsComplexType {
  original?: string;
  resolved?: string;
  references?: Record<string, JsonDocsTypeReference>;
}

interface JsonDocsValue {
  value?: string;
  type: string;
}

interface JsonDocsProp {
  name: string;
  type?: string;
  complexType?: JsonDocsComplexType;
  mutable: boolean;
  attr?: string;
  reflectToAttr: boolean;
  docs?: string;
  default?: string;
  deprecation?: string;
  values?: JsonDocsValue[];
  optional: boolean;
  required: boolean;
  getter: boolean;
  setter: boolean;
}

interface JsonDocsEvent {
  event: string;
  detail?: string;
  bubbles: boolean;
  cancelable: boolean;
  composed: boolean;
  complexType?: JsonDocsComplexType;
  docs?: string;
  deprecation?: string;
}

interface JsonDocsMethodParameter {
  name: string;
  type?: string;
  docs?: string;
}

interface JsonDocsMethod {
  name: string;
  docs?: string;
  deprecation?: string;
  signature?: string;
  returns?: { type?: string; docs?: string };
  parameters?: JsonDocsMethodParameter[];
  complexType?: { references?: Record<string, JsonDocsTypeReference> };
}

interface JsonDocsSlot {
  name: string;
  docs?: string;
}

interface JsonDocsComponent {
  tag: string;
  filePath?: string;
  encapsulation?: string;
  docs?: string;
  deprecation?: string;
  props?: JsonDocsProp[];
  events?: JsonDocsEvent[];
  methods?: JsonDocsMethod[];
  slots?: JsonDocsSlot[];
}

interface JsonDocsTypeLibraryEntry {
  path?: string;
  declaration?: string;
  docstring?: string;
}

export interface JsonDocs {
  timestamp?: string;
  compiler?: { name?: string; version?: string; typescriptVersion?: string };
  components: JsonDocsComponent[];
  typeLibrary?: Record<string, JsonDocsTypeLibraryEntry>;
}

// The emitted schema. Keys are listed in their serialized order.
export interface MetadataReference {
  name: string;
  location: string | null;
  id: string;
}

export interface MetadataValue {
  type: string | null;
  value: string | null;
}

export interface MetadataProp {
  name: string;
  /** null means the member is property-only. */
  attribute: string | null;
  type: string | null;
  original: string | null;
  values: MetadataValue[];
  optional: boolean;
  required: boolean;
  nullable: boolean;
  /** Source text of the initializer, or null. */
  default: string | null;
  mutable: boolean;
  reflect: boolean;
  getter: boolean;
  setter: boolean;
  docs: string | null;
  deprecation: string | null;
  references: MetadataReference[];
}

export interface MetadataEvent {
  name: string;
  detail: string | null;
  original: string | null;
  bubbles: boolean;
  composed: boolean;
  cancelable: boolean;
  docs: string | null;
  deprecation: string | null;
  references: MetadataReference[];
}

export interface MetadataParameter {
  name: string;
  type: string | null;
  /** From the signature: `name?:` (Stencil's `type` drops the `| undefined`) or a rest parameter. */
  optional: boolean;
  docs: string | null;
}

export interface MetadataMethod {
  name: string;
  signature: string | null;
  /** Source order. */
  parameters: MetadataParameter[];
  returns: { type: string | null; docs: string | null };
  docs: string | null;
  deprecation: string | null;
  references: MetadataReference[];
}

export interface MetadataSlot {
  /** "" is the default slot. */
  name: string;
  docs: string | null;
}

export interface MetadataComponent {
  tag: string;
  encapsulation: string | null;
  subComponentOf: string | null;
  docs: string | null;
  deprecation: string | null;
  props: MetadataProp[];
  events: MetadataEvent[];
  methods: MetadataMethod[];
  slots: MetadataSlot[];
}

export interface MetadataType {
  declaration: string | null;
  docstring: string | null;
  path: string | null;
}

export interface ComponentMetadata {
  components: MetadataComponent[];
  types: Record<string, MetadataType>;
}

export interface NormalizeOptions {
  /** Core's Stencil rootDir; ids and paths are made relative to it. */
  rootDir: string;
  /** The working directory Stencil resolved its type ids against. */
  cwd: string;
  /** Docs-data parent of every tag (null when it has none). */
  subComponentOf: Record<string, string | null>;
  /** Docs-data file of every tag, named in errors about stale files. */
  docsDataFiles?: Record<string, string>;
  /** Reads a Core source file (absolute path), or returns undefined; defaults to the file system. */
  readSource?: (path: string) => string | undefined;
}

export interface BlazorMetadataOutputTargetOptions {
  /** Default: `resolve(config.rootDir, '../blazor/metadata/awc-components.json')`. */
  outFile?: string;
  /** Default: `resolve(config.rootDir, '../../apps/docs/src/data/components')`. */
  docsDataDir?: string;
}

const PREFIX = '@awc-ui/blazor metadata';
const REGENERATE = 'Run `pnpm generate:docs` to regenerate apps/docs/src/data/components, then rebuild Core.';

const hasOwn = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);
const byCodeUnit = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const lf = (value: string) => value.replace(/\r\n?/g, '\n');
const text = (value: unknown): string | null => (typeof value === 'string' ? lf(value) : null);
const posix = (path: string) => path.split(sep).join('/');
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function name(value: unknown, where: string): string {
  if (typeof value !== 'string') throw new TypeError(`${PREFIX}: ${where} has no name.`);
  return lf(value);
}

/** A Stencil boolean; a missing or renamed one fails instead of reading as false. */
function bool(object: any, field: string, where: string): boolean {
  const value = object?.[field];
  if (typeof value !== 'boolean') throw new TypeError(`${PREFIX}: ${where} has no boolean "${field}".`);
  return value;
}

function list<T>(value: unknown, where: string): T[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new TypeError(`${PREFIX}: ${where} must be an array.`);
  return value as T[];
}

/** Sorts by key in code-unit order and rejects duplicate keys. */
function sortUnique<T>(items: T[], key: (item: T) => string, where: string): T[] {
  const sorted = [...items].sort((a, b) => byCodeUnit(key(a), key(b)));
  for (let index = 1; index < sorted.length; index++) {
    if (key(sorted[index]) === key(sorted[index - 1])) {
      throw new Error(`${PREFIX}: duplicate ${where} "${key(sorted[index])}".`);
    }
  }
  return sorted;
}

function canonicalReferences(value: unknown, where: string): MetadataReference[] {
  const references = list<any>(value, `${where}.references`).map((reference, index) => ({
    name: name(reference?.name, `${where}.references[${index}]`),
    location: text(reference?.location),
    id: name(reference?.id, `${where}.references[${index}].id`),
  }));
  return sortUnique(references, (reference) => reference.name, `${where} reference`);
}

function canonicalValues(value: unknown, where: string): MetadataValue[] {
  return list<any>(value, `${where}.values`)
    .map((entry) => ({ type: text(entry?.type), value: text(entry?.value) }))
    .sort((a, b) => byCodeUnit(a.type ?? '', b.type ?? '') || byCodeUnit(a.value ?? '', b.value ?? ''));
}

function canonicalProp(prop: any, tag: string): MetadataProp {
  const where = `${tag} prop ${prop?.name}`;
  const values = canonicalValues(prop?.values, where);
  const optional = bool(prop, 'optional', where);
  return {
    name: name(prop?.name, `${tag} prop`),
    attribute: text(prop?.attribute),
    type: text(prop?.type),
    original: text(prop?.original),
    values,
    optional,
    required: bool(prop, 'required', where),
    nullable: optional || values.some((entry) => entry.type === 'null' || entry.type === 'undefined'),
    default: text(prop?.default),
    mutable: bool(prop, 'mutable', where),
    reflect: bool(prop, 'reflect', where),
    getter: bool(prop, 'getter', where),
    setter: bool(prop, 'setter', where),
    docs: text(prop?.docs),
    deprecation: text(prop?.deprecation),
    references: canonicalReferences(prop?.references, where),
  };
}

function canonicalEvent(event: any, tag: string): MetadataEvent {
  const where = `${tag} event ${event?.name}`;
  return {
    name: name(event?.name, `${tag} event`),
    detail: text(event?.detail),
    original: text(event?.original),
    bubbles: bool(event, 'bubbles', where),
    composed: bool(event, 'composed', where),
    cancelable: bool(event, 'cancelable', where),
    docs: text(event?.docs),
    deprecation: text(event?.deprecation),
    references: canonicalReferences(event?.references, where),
  };
}

function canonicalMethod(method: any, tag: string): MetadataMethod {
  const where = `${tag} method ${method?.name}`;
  return {
    name: name(method?.name, `${tag} method`),
    signature: text(method?.signature),
    parameters: list<any>(method?.parameters, `${where} parameters`).map((parameter, index) => ({
      name: name(parameter?.name, `${where} parameters[${index}]`),
      type: text(parameter?.type),
      optional: bool(parameter, 'optional', `${where} parameter ${parameter?.name}`),
      docs: text(parameter?.docs),
    })),
    returns: { type: text(method?.returns?.type), docs: text(method?.returns?.docs) },
    docs: text(method?.docs),
    deprecation: text(method?.deprecation),
    references: canonicalReferences(method?.references, where),
  };
}

function canonicalComponent(component: any, index: number): MetadataComponent {
  const tag = name(component?.tag, `components[${index}]`);
  return {
    tag,
    encapsulation: text(component?.encapsulation),
    subComponentOf: text(component?.subComponentOf),
    docs: text(component?.docs),
    deprecation: text(component?.deprecation),
    props: sortUnique(list<any>(component?.props, `${tag}.props`).map((prop) => canonicalProp(prop, tag)), (prop) => prop.name, `${tag} prop`),
    events: sortUnique(list<any>(component?.events, `${tag}.events`).map((event) => canonicalEvent(event, tag)), (event) => event.name, `${tag} event`),
    methods: sortUnique(list<any>(component?.methods, `${tag}.methods`).map((method) => canonicalMethod(method, tag)), (method) => method.name, `${tag} method`),
    slots: sortUnique(
      list<any>(component?.slots, `${tag}.slots`).map((slot) => ({ name: name(slot?.name, `${tag} slot`), docs: text(slot?.docs) })),
      (slot) => slot.name,
      `${tag} slot`,
    ),
  };
}

/** Projects metadata onto the schema: fixed key order, sorted arrays, LF strings. */
function canonicalMetadata(metadata: any): ComponentMetadata {
  const components = sortUnique(list<any>(metadata?.components, 'components').map(canonicalComponent), (component) => component.tag, 'component tag');
  const types: Record<string, MetadataType> = {};
  const source = metadata?.types ?? {};
  for (const id of Object.keys(source).sort(byCodeUnit)) {
    const entry = source[id];
    types[id] = { declaration: text(entry?.declaration), docstring: text(entry?.docstring), path: text(entry?.path) };
  }
  return { components, types };
}

/** Canonical bytes: fixed key order, code-unit sorting, 2-space JSON, LF, trailing newline. */
export function serializeMetadata(metadata: ComponentMetadata): string {
  return `${JSON.stringify(canonicalMetadata(metadata), null, 2)}\n`;
}

// ---------------------------------------------------------------------------
// Paths and type ids.

interface Paths {
  rootDir: string;
  cwd: string;
}

/**
 * A path relative to Core's rootDir (POSIX), or null for a dependency (a
 * `node_modules` segment below rootDir's parent chain, decided relative to
 * rootDir so a checkout beneath a `node_modules` directory stays local), or
 * undefined when it leaves rootDir.
 */
function fromRoot(absolute: string, paths: Paths): string | null | undefined {
  const path = relative(paths.rootDir, absolute);
  const segments = path.split(/[\\/]/);
  if (segments.includes('node_modules')) return null;
  if (isAbsolute(path) || segments[0] === '..') return undefined;
  return posix(path);
}

/** Resolves Stencil's cwd-relative module path (`relative(process.cwd(), path)`) against rootDir. */
function modulePath(path: string, paths: Paths, what: string): string | null {
  const local = fromRoot(resolve(paths.cwd, path), paths);
  if (local === undefined) throw new Error(`${PREFIX}: ${what} resolves outside Core's rootDir: ${posix(relative(paths.rootDir, resolve(paths.cwd, path)))}.`);
  return local;
}

function typeId(id: string, paths: Paths): string {
  const at = id.lastIndexOf('::');
  if (at < 0) throw new Error(`${PREFIX}: unrecognized type id "${id}".`);
  const location = id.slice(0, at);
  const typeName = id.slice(at + 2);
  if (location === 'global' || location === 'node_modules') return id;
  const path = modulePath(location, paths, `type id ${typeName}`);
  // Stencil emits node_modules::Name only when the dependency path starts with
  // node_modules relative to cwd; normalizing every dependency keeps ids cwd-free.
  return path === null ? `node_modules::${typeName}` : `${path}::${typeName}`;
}

const isLocalId = (id: string) => !id.startsWith('global::') && !id.startsWith('node_modules::');

function references(complexType: { references?: Record<string, JsonDocsTypeReference> } | undefined, paths: Paths) {
  const record = complexType?.references ?? {};
  return Object.keys(record).map((key) => ({
    name: key,
    location: record[key]?.location,
    id: typeId(name(record[key]?.id, `type reference ${key}`), paths),
  }));
}

// ---------------------------------------------------------------------------
// Method parameters: Stencil reports `stepUp(times?: number)` with `type:
// "number"`, so optionality comes from the signature.

/** Returns the index after the string, template, or comment at `index`, or -1 when none starts there. */
function skipTrivia(source: string, index: number): number {
  const char = source[index];
  const next = source[index + 1];
  if (char === '/' && next === '/') {
    const end = source.indexOf('\n', index);
    return end < 0 ? source.length : end;
  }
  if (char === '/' && next === '*') {
    const end = source.indexOf('*/', index + 2);
    return end < 0 ? source.length : end + 2;
  }
  if (char === '"' || char === "'" || char === '`') {
    let at = index + 1;
    while (at < source.length && source[at] !== char) at += source[at] === '\\' ? 2 : 1;
    return at + 1;
  }
  return -1;
}

const OPEN = '([{<';
const CLOSE = ')]}>';

/** Splits the parameter list that opens at `open` into its top-level segments. */
function parameterSegments(signature: string, open: number): string[] | undefined {
  const segments: string[] = [];
  let depth = 0;
  let start = open + 1;
  for (let at = open; at < signature.length; at++) {
    const skipped = skipTrivia(signature, at);
    if (skipped >= 0) {
      at = skipped - 1;
      continue;
    }
    const char = signature[at];
    if (char === '=' && signature[at + 1] === '>') {
      at++;
    } else if (OPEN.includes(char)) {
      depth++;
    } else if (CLOSE.includes(char)) {
      depth--;
      if (depth === 0) {
        const last = signature.slice(start, at).trim();
        if (last !== '' || segments.length) segments.push(last);
        return segments;
      }
    } else if (char === ',' && depth === 1) {
      segments.push(signature.slice(start, at).trim());
      start = at + 1;
    }
  }
  return undefined;
}

function parameterOptionality(method: JsonDocsMethod, where: string): boolean[] {
  const parameters = list<JsonDocsMethodParameter>(method.parameters, `${where} parameters`);
  const signature = typeof method.signature === 'string' ? method.signature : '';
  const open = signature.indexOf('(');
  const segments = open < 0 ? undefined : parameterSegments(signature, open);
  const parsed = segments?.map((segment) => /^(\.\.\.)?\s*([A-Za-z_$][\w$]*)\s*(\?)?\s*:/.exec(segment));
  if (!parsed || parsed.length !== parameters.length || parsed.some((match, index) => !match || match[2] !== parameters[index]?.name)) {
    throw new Error(`${PREFIX}: ${where} signature "${signature}" does not match its parameters (${parameters.map((parameter) => parameter?.name).join(', ')}).`);
  }
  return parsed.map((match) => Boolean(match![1] || match![3]));
}

// ---------------------------------------------------------------------------
// Type closure: Stencil's type library only holds types a member references
// directly, so the local types those declarations name are read from Core's
// source (top-level type, interface, and enum declarations, following
// relative imports and re-exports).

interface SourceModule {
  source: string;
  imports: Map<string, { module: string; name: string }>;
  reexports: Array<{ module: string; names: Map<string, string> | null }>;
}

function specifiers(list: string): Array<[original: string, local: string]> {
  return list
    .split(',')
    .map((entry) => /^(?:type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?$/.exec(entry.trim()))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => [match[1], match[2] ?? match[1]]);
}

function parseModule(source: string): SourceModule {
  const imports = new Map<string, { module: string; name: string }>();
  for (const match of source.matchAll(/\bimport\s+(?:type\s+)?(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2/g)) {
    for (const [original, local] of specifiers(match[1])) imports.set(local, { module: match[3], name: original });
  }
  const reexports: SourceModule['reexports'] = [];
  for (const match of source.matchAll(/\bexport\s+(?:type\s+)?\{([^}]*)\}\s*from\s*(['"])([^'"]+)\2/g)) {
    reexports.push({ module: match[3], names: new Map(specifiers(match[1]).map(([original, exported]) => [exported, original])) });
  }
  for (const match of source.matchAll(/\bexport\s+\*\s+from\s*(['"])([^'"]+)\1/g)) reexports.push({ module: match[2], names: null });
  return { source, imports, reexports };
}

const CONTINUES_AFTER = ['=', '|', '&', ',', '(', '<', '[', '{', ':', '?', '=>'];
const CONTINUES_BEFORE = '|&?:.=>)]},';

/** The end of a top-level declaration that starts at `start`. */
function declarationEnd(source: string, start: number, kind: string): number {
  let depth = 0;
  let last = '';
  for (let at = start; at < source.length; at++) {
    const skipped = skipTrivia(source, at);
    if (skipped >= 0) {
      if (source[at] !== '/') last = 'literal';
      at = skipped - 1;
      continue;
    }
    const char = source[at];
    if (char === '=' && source[at + 1] === '>') {
      last = '=>';
      at++;
      continue;
    }
    if (OPEN.includes(char)) depth++;
    else if (CLOSE.includes(char)) {
      depth--;
      if (kind !== 'type' && char === '}' && depth === 0) return at + 1;
    } else if (kind === 'type' && depth === 0) {
      if (char === ';') return at + 1;
      if (char === '\n' && last !== '' && !CONTINUES_AFTER.includes(last)) {
        const next = source.slice(at + 1).match(/\S/)?.[0];
        if (next === undefined || !CONTINUES_BEFORE.includes(next)) return at;
      }
    }
    if (!/\s/.test(char)) last = char;
  }
  return source.length;
}

/** TypeScript's documentation comment text: the JSDoc block before the declaration, without tags. */
function docstringBefore(source: string, start: number): string {
  const before = source.slice(0, start).replace(/\s+$/, '');
  if (!before.endsWith('*/')) return '';
  const open = before.lastIndexOf('/**');
  if (open < 0) return '';
  const lines: string[] = [];
  for (const line of before.slice(open + 3, -2).split('\n')) {
    const content = line.replace(/^\s*\*?\s?/, '').replace(/\s+$/, '');
    if (content.trimStart().startsWith('@')) break;
    lines.push(content);
  }
  return lines.join('\n').trim();
}

function findDeclaration(source: string, typeName: string): { declaration: string; docstring: string } | undefined {
  const match = new RegExp(`^(?:export[ \\t]+)?(?:declare[ \\t]+)?(type|interface|enum|const[ \\t]+enum)[ \\t]+${escapeRegExp(typeName)}(?![\\w$])`, 'm').exec(source);
  if (!match) return undefined;
  const kind = match[1].endsWith('enum') ? 'enum' : match[1];
  return { declaration: source.slice(match.index, declarationEnd(source, match.index + match[0].length, kind)), docstring: docstringBefore(source, match.index) };
}

/** Identifiers a declaration names, outside comments and string literals and not after a `.`. */
function namedIdentifiers(declaration: string): string[] {
  const found = new Set<string>();
  const identifier = /[A-Za-z_$][\w$]*/y;
  let previous = '';
  for (let at = 0; at < declaration.length; ) {
    const skipped = skipTrivia(declaration, at);
    if (skipped >= 0) {
      at = skipped;
      previous = '';
      continue;
    }
    identifier.lastIndex = at;
    const match = identifier.exec(declaration);
    if (match) {
      if (previous !== '.' || declaration.slice(Math.max(0, at - 3), at) === '...') found.add(match[0]);
      at = identifier.lastIndex;
      previous = 'identifier';
      continue;
    }
    if (!/\s/.test(declaration[at])) previous = declaration[at];
    at++;
  }
  return [...found];
}

function closeTypes(types: Map<string, MetadataType>, library: Map<string, MetadataType>, paths: Paths, read: (path: string) => string | undefined) {
  const modules = new Map<string, SourceModule | undefined>();
  const load = (file: string) => {
    if (!modules.has(file)) {
      const source = read(file);
      modules.set(file, source === undefined ? undefined : parseModule(lf(source)));
    }
    return modules.get(file);
  };
  const declarations = new Map<string, ReturnType<typeof findDeclaration>>();
  const declare = (file: string, typeName: string) => {
    const key = `${file}\0${typeName}`;
    if (!declarations.has(key)) declarations.set(key, findDeclaration((load(file) as SourceModule).source, typeName));
    return declarations.get(key);
  };
  const resolveModule = (from: string, specifier: string) => {
    if (!specifier.startsWith('.')) return undefined;
    const base = resolve(dirname(from), specifier);
    const stem = base.replace(/\.js$/, '');
    const candidates = [base, `${stem}.ts`, `${stem}.tsx`, `${stem}.d.ts`, join(base, 'index.ts'), join(base, 'index.tsx')];
    return candidates.find((candidate) => /\.tsx?$/.test(candidate) && fromRoot(candidate, paths) && load(candidate));
  };
  const findExport = (file: string, typeName: string, depth: number): { file: string; typeName: string } | undefined => {
    const module = load(file);
    if (!module) return undefined;
    if (declare(file, typeName)) return { file, typeName };
    if (depth > 8) return undefined;
    for (const reexport of module.reexports) {
      const original = reexport.names ? reexport.names.get(typeName) : typeName;
      const target = original === undefined ? undefined : resolveModule(file, reexport.module);
      const found = target && findExport(target, original as string, depth + 1);
      if (found) return found;
    }
    return undefined;
  };

  const pending = [...types.keys()].filter(isLocalId).sort(byCodeUnit);
  while (pending.length) {
    const id = pending.shift() as string;
    const file = resolve(paths.rootDir, id.slice(0, id.lastIndexOf('::')));
    const module = load(file);
    if (!module) throw new Error(`${PREFIX}: cannot read ${id.slice(0, id.lastIndexOf('::'))} to collect the local types ${id} depends on.`);
    for (const identifier of namedIdentifiers(types.get(id)?.declaration ?? '')) {
      let found: { file: string; typeName: string } | undefined;
      if (declare(file, identifier)) found = { file, typeName: identifier };
      else {
        const imported = module.imports.get(identifier);
        const target = imported && resolveModule(file, imported.module);
        found = target ? findExport(target, imported!.name, 0) : undefined;
      }
      const path = found && fromRoot(found.file, paths);
      if (!found || !path) continue;
      const dependency = `${path}::${found.typeName}`;
      if (types.has(dependency)) continue;
      const declared = declare(found.file, found.typeName) as { declaration: string; docstring: string };
      types.set(dependency, library.get(dependency) ?? { declaration: declared.declaration, docstring: declared.docstring, path });
      pending.push(dependency);
    }
  }
}

// ---------------------------------------------------------------------------

function checkSubComponentOf(tags: string[], subComponentOf: Record<string, string | null>, files: Record<string, string>) {
  const known = new Set(tags);
  const missing = tags.filter((tag) => !hasOwn(subComponentOf, tag)).sort(byCodeUnit);
  const unknown = Object.keys(subComponentOf).filter((tag) => !known.has(tag)).sort(byCodeUnit);
  const parents = Object.keys(subComponentOf)
    .filter((tag) => subComponentOf[tag] !== null && !known.has(subComponentOf[tag] as string))
    .sort(byCodeUnit)
    .map((tag) => `${tag} -> ${subComponentOf[tag]}`);
  const problems: string[] = [];
  if (missing.length) problems.push(`Tags without docs data: ${missing.join(', ')}; run \`pnpm generate:docs\`.`);
  if (unknown.length) {
    const stale = unknown.map((tag) => (hasOwn(files, tag) ? `${tag} (delete ${files[tag]})` : tag));
    problems.push(`Docs data for unknown tags: ${stale.join(', ')}; \`pnpm generate:docs\` does not remove stale files, so delete them.`);
  }
  if (parents.length) problems.push(`Unknown subComponentOf parents: ${parents.join(', ')}; fix SUB_COMPONENT_PARENT in scripts/generate-docs.mjs and run \`pnpm generate:docs\`.`);
  if (problems.length) throw new Error(`${PREFIX}: docs data is out of sync with Core. ${problems.join(' ')} Then rebuild Core.`);
}

const readSourceFile = (path: string) => {
  try {
    return statSync(path).isFile() ? readFileSync(path, 'utf8') : undefined;
  } catch {
    return undefined;
  }
};

function propertyOnlyNames(component: JsonDocsComponent, paths: Paths, readSource: NonNullable<NormalizeOptions['readSource']>) {
  const file = component.filePath && resolve(paths.rootDir, component.filePath);
  const source = file && fromRoot(file, paths) && readSource(file);
  if (!source) return new Set<string>();

  // Stencil reports the deserializer's attribute name even when @Prop explicitly disables it.
  const declarations = withoutComments(source).matchAll(/@Prop\(\s*\{([^}]*)\}\s*\)\s+(?:declare\s+|readonly\s+)*([\w$]+)[!?:]/g);
  return new Set([...declarations]
    .filter(([, decorator]) => /(?:^|,)\s*attribute:\s*null\s*(?:,|$)/.test(decorator))
    .map(([, , propName]) => propName));
}

/** Normalizes Stencil's JsonDocs into the deterministic, version-free metadata. */
export function normalizeJsonDocs(docs: JsonDocs, options: NormalizeOptions): ComponentMetadata {
  const paths = { rootDir: resolve(options.rootDir), cwd: resolve(options.cwd) };
  const subComponentOf = options.subComponentOf;
  if (!Array.isArray(docs?.components)) throw new TypeError(`${PREFIX}: JsonDocs.components must be an array.`);
  const components = docs.components;
  const tags = components.map((component, index) => name(component?.tag, `JsonDocs.components[${index}]`));
  checkSubComponentOf(tags, subComponentOf, options.docsDataFiles ?? {});
  const readSource = options.readSource ?? readSourceFile;
  const propertyOnly = new Map(components.map((component) => [component.tag, propertyOnlyNames(component, paths, readSource)]));

  const metadata = {
    components: components.map((component) => ({
      tag: component.tag,
      encapsulation: component.encapsulation,
      subComponentOf: subComponentOf[component.tag],
      docs: component.docs,
      deprecation: component.deprecation,
      props: list<JsonDocsProp>(component.props, `${component.tag}.props`).map((prop) => {
        const where = `${component.tag} prop ${prop?.name}`;
        return {
          name: prop.name,
          attribute: propertyOnly.get(component.tag)?.has(prop.name) ? null : prop.attr,
          type: prop.type,
          original: prop.complexType?.original,
          values: prop.values,
          optional: bool(prop, 'optional', where),
          required: bool(prop, 'required', where),
          default: prop.default,
          mutable: bool(prop, 'mutable', where),
          reflect: bool(prop, 'reflectToAttr', where),
          getter: bool(prop, 'getter', where),
          setter: bool(prop, 'setter', where),
          docs: prop.docs,
          deprecation: prop.deprecation,
          references: references(prop.complexType, paths),
        };
      }),
      events: list<JsonDocsEvent>(component.events, `${component.tag}.events`).map((event) => {
        const where = `${component.tag} event ${event?.event}`;
        return {
          name: event.event,
          detail: event.detail,
          original: event.complexType?.original,
          bubbles: bool(event, 'bubbles', where),
          composed: bool(event, 'composed', where),
          cancelable: bool(event, 'cancelable', where),
          docs: event.docs,
          deprecation: event.deprecation,
          references: references(event.complexType, paths),
        };
      }),
      methods: list<JsonDocsMethod>(component.methods, `${component.tag}.methods`).map((method) => {
        const optional = parameterOptionality(method, `${component.tag} method ${method?.name}`);
        return {
          name: method.name,
          signature: method.signature,
          parameters: list<JsonDocsMethodParameter>(method.parameters, '').map((parameter, index) => ({ ...parameter, optional: optional[index] })),
          returns: method.returns,
          docs: method.docs,
          deprecation: method.deprecation,
          references: references(method.complexType, paths),
        };
      }),
      slots: component.slots,
    })),
    types: {} as Record<string, MetadataType>,
  };

  const library = new Map<string, MetadataType>();
  const source = docs.typeLibrary ?? {};
  for (const rawId of Object.keys(source).sort(byCodeUnit)) {
    const id = typeId(rawId, paths);
    if (!isLocalId(id)) continue;
    const entry = source[rawId];
    const path = typeof entry?.path === 'string' ? modulePath(entry.path, paths, `type ${id} path`) : null;
    const type = { declaration: text(entry?.declaration), docstring: text(entry?.docstring), path };
    const existing = library.get(id);
    if (existing && JSON.stringify(existing) !== JSON.stringify(type)) {
      throw new Error(`${PREFIX}: type ids collide after normalization: ${id}.`);
    }
    library.set(id, type);
  }
  // `types` holds every type a member references, plus the local types their
  // declarations depend on.
  const types = new Map<string, MetadataType>();
  for (const component of metadata.components) {
    for (const member of [...component.props, ...component.events, ...component.methods]) {
      for (const reference of member.references) {
        const type = library.get(reference.id);
        if (type) types.set(reference.id, type);
      }
    }
  }
  closeTypes(types, library, paths, readSource);
  for (const [id, type] of types) metadata.types[id] = type;
  return canonicalMetadata(metadata);
}

function readDocsData(docsDataDir: string, repository: string) {
  const subComponentOf: Record<string, string | null> = {};
  const files: Record<string, string> = {};
  for (const file of readdirSync(docsDataDir).filter((entry) => entry.endsWith('.json')).sort(byCodeUnit)) {
    const data = JSON.parse(readFileSync(join(docsDataDir, file), 'utf8'));
    const tag = data?.tag;
    const parent = data?.subComponentOf ?? null;
    if (typeof tag !== 'string' || tag === '') throw new Error(`${PREFIX}: docs data ${file} has no "tag". ${REGENERATE}`);
    if (parent !== null && typeof parent !== 'string') throw new Error(`${PREFIX}: docs data ${file} has a non-string "subComponentOf". ${REGENERATE}`);
    if (hasOwn(subComponentOf, tag)) throw new Error(`${PREFIX}: two docs data files declare ${tag}. ${REGENERATE}`);
    subComponentOf[tag] = parent;
    files[tag] = posix(relative(repository, join(docsDataDir, file)));
  }
  return { subComponentOf, files };
}

// ---------------------------------------------------------------------------
// Version-free and machine-free output.

const PROSE = new Set(['docs', 'deprecation', 'docstring']);
const MACHINE_PATHS = [/(?<![\w.~-])\/(?:Users|home|private|var\/folders)\//, /(?<![A-Za-z0-9])[A-Za-z]:[\\/](?=[\w.-])/];

function withoutComments(source: string): string {
  let result = '';
  for (let at = 0; at < source.length; ) {
    const skipped = skipTrivia(source, at);
    if (skipped >= 0) {
      result += source[at] === '/' ? ' ' : source.slice(at, skipped);
      at = skipped;
    } else result += source[at++];
  }
  return result;
}

function eachString(value: unknown, visit: (value: string) => void) {
  if (typeof value === 'string') visit(value);
  else if (Array.isArray(value)) for (const item of value) eachString(item, visit);
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      visit(key);
      eachString(item, visit);
    }
  }
}

const standalone = (token: string) => new RegExp(`(?<![0-9])(?<![0-9]\\.)${escapeRegExp(token)}(?![0-9])(?!\\.[0-9])`);

/**
 * Rejects version tokens in non-prose fields (ids, paths, declarations without
 * their comments, types, defaults; WCAG numbers in docs prose pass), the build
 * timestamp anywhere, and absolute machine paths anywhere.
 */
function assertPortable(metadata: ComponentMetadata, versions: Array<[label: string, value: unknown]>, timestamp: unknown, root: string) {
  const found = new Set<string>();
  const structural = JSON.stringify(metadata, (key, value) => (PROSE.has(key) ? undefined : key === 'declaration' && typeof value === 'string' ? withoutComments(value) : value));
  for (const [label, value] of versions) {
    if (typeof value === 'string' && value !== '' && standalone(value).test(structural)) found.add(`"${value}" (${label})`);
  }
  const roots = [...new Set([root, posix(root)])].filter((form) => form.replace(/[\\/]+$/, '').length > 1).map((form) => form.replace(/[\\/]+$/, ''));
  const timestampPattern = typeof timestamp === 'string' && timestamp !== '' ? standalone(timestamp) : undefined;
  eachString(metadata, (value) => {
    if (timestampPattern?.test(value)) found.add(`"${timestamp}" (docs.timestamp)`);
    for (const form of roots) if (new RegExp(`${escapeRegExp(form)}(?![A-Za-z0-9_-])`).test(value)) found.add(`"${form}" (absolute repository root)`);
    for (const pattern of MACHINE_PATHS) {
      const match = pattern.exec(value);
      if (match) found.add(`"${match[0]}" (machine-specific absolute path)`);
    }
  });
  if (found.size) {
    throw new Error(`${PREFIX}: refusing to write metadata containing ${[...found].join(', ')}; it must be version-free and contain no absolute paths.`);
  }
}

function removeStaleTemporaries(directory: string, file: string) {
  if (!existsSync(directory)) return;
  for (const entry of readdirSync(directory)) {
    if (entry.startsWith(`${file}.`) && entry.endsWith('.tmp')) rmSync(join(directory, entry), { force: true });
  }
}

/** The Stencil `docs-custom` output target that writes the Blazor generator's metadata. */
export function blazorMetadataOutputTarget(options: BlazorMetadataOutputTargetOptions = {}) {
  // Under `stencil build --watch`, a later successful run clears the exit code
  // an earlier failed run of this target set.
  let failed = false;
  return {
    type: 'docs-custom' as const,
    strict: false,
    async generator(docs: JsonDocs, config: { rootDir?: string; logger?: { error?: (...message: unknown[]) => void } }) {
      let temporary: string | undefined;
      try {
        if (typeof config?.rootDir !== 'string') throw new TypeError(`${PREFIX}: Stencil config has no rootDir.`);
        const rootDir = resolve(config.rootDir);
        const repository = resolve(rootDir, '../..');
        const outFile = resolve(rootDir, options.outFile ?? '../blazor/metadata/awc-components.json');
        const docsData = readDocsData(resolve(rootDir, options.docsDataDir ?? '../../apps/docs/src/data/components'), repository);
        const metadata = normalizeJsonDocs(docs, { rootDir, cwd: process.cwd(), subComponentOf: docsData.subComponentOf, docsDataFiles: docsData.files });
        const serialized = serializeMetadata(metadata);
        const corePackage = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'));
        assertPortable(
          metadata,
          [
            ['Core package.json version', corePackage?.version],
            ['docs.compiler.version', docs.compiler?.version],
            ['docs.compiler.typescriptVersion', docs.compiler?.typescriptVersion],
          ],
          docs.timestamp,
          repository,
        );
        removeStaleTemporaries(dirname(outFile), basename(outFile));
        const bytes = Buffer.from(serialized, 'utf8');
        if (!(existsSync(outFile) && readFileSync(outFile).equals(bytes))) {
          mkdirSync(dirname(outFile), { recursive: true });
          temporary = `${outFile}.${process.pid}.tmp`;
          writeFileSync(temporary, bytes);
          renameSync(temporary, outFile);
          temporary = undefined;
        }
        if (failed) {
          if (process.exitCode === 1) process.exitCode = undefined;
          failed = false;
        }
      } catch (error) {
        if (temporary) rmSync(temporary, { force: true });
        // Stencil only logs docs-custom errors, stringified, so fail the build
        // explicitly and log the stack first.
        if (!process.exitCode) {
          process.exitCode = 1;
          failed = true;
        }
        const stack = error instanceof Error && error.stack ? error.stack : String(error);
        if (typeof config?.logger?.error === 'function') config.logger.error(stack);
        else console.error(stack);
        throw error;
      }
    },
  };
}
