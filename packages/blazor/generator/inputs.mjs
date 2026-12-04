// Reads the generator's only inputs (AD-3): metadata/awc-components.json and
// generator/overrides/. Schema problems (unknown key, wrong JSON type, a type
// without a reason) are tool errors without a diagnostic ID. Node built-ins only.
// Every Core-name lookup goes through a Map, so a member named like an Object
// prototype key ("constructor", "__proto__") is looked up as data.
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const METADATA_FILE = "metadata/awc-components.json";
export const OVERRIDES_DIR = "generator/overrides";
export const BINDING_FILE = `${OVERRIDES_DIR}/binding.json`;
export const HELPERS_FILE = `${OVERRIDES_DIR}/helper-components.json`;
export const COMPONENTS_DIR = `${OVERRIDES_DIR}/components`;

export const PROPERTY_CLASSES = ["bound", "consumer", "core-owned", "parent-owned", "collection", "semantic"];
export const EVENT_CLASSES = ["value", "command", "notification"];
export const FREQUENCIES = ["every", "latest"];
// Core never reads defaultPrevented on the emitted events; other policies arrive with the story that implements them.
export const CANCEL_POLICIES = ["none", "snapshot", "always"];
export const BASES = ["MdComponentBase", "MdInputBase"];
export const DISCOVERY = ["direct", "descendant"];
// C# types an override may give a property or an event detail; anything else is a schema error.
export const OVERRIDE_TYPE = /^(bool|int|long|double|string|object)(\?)?$/;
const OVERRIDE_TYPE_TEXT = "bool, int, long, double, string, or object, optionally nullable with ?";

const PASCAL = /^[A-Z][A-Za-z0-9]*$/;
const TAG = /^[a-z][a-z0-9]*(-[a-z0-9]+)+$/;
const MEMBER_LISTS = ["props", "events", "methods", "slots"];
const UNREADABLE = Symbol("unreadable");

/** Dotfiles (.DS_Store, vim swap files) and editor temp files are not inputs. */
export function isIgnoredFile(name) {
  return name.startsWith(".") || name.endsWith("~") || /^#.*#$/.test(name) || /\.(swp|swo|swx|tmp|bak|orig)$/i.test(name);
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function typeName(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

// A small schema checker: every problem is pushed as "<file>: <path>: <text>".
class Schema {
  constructor(file, errors) {
    this.file = file;
    this.errors = errors;
    this.before = errors.length;
  }

  fail(path, text) {
    this.errors.push(`${this.file}: ${path ? `${path}: ` : ""}${text}`);
  }

  get ok() {
    return this.errors.length === this.before;
  }

  object(value, path) {
    if (isPlainObject(value)) return true;
    this.fail(path, `must be an object, not ${typeName(value)}`);
    return false;
  }

  keys(value, path, allowed, required = []) {
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) this.fail(path, `unknown key "${key}" (allowed: ${allowed.join(", ")})`);
    }
    for (const key of required) {
      if (!Object.hasOwn(value, key)) this.fail(path, `missing key "${key}"`);
    }
  }

  string(value, path, { pattern, oneOf, nonEmpty = true } = {}) {
    if (typeof value !== "string") {
      this.fail(path, `must be a string, not ${typeName(value)}`);
      return false;
    }
    if (nonEmpty && value.trim() === "") {
      this.fail(path, "must be a non-empty string");
      return false;
    }
    if (oneOf && !oneOf.includes(value)) {
      this.fail(path, `must be one of ${oneOf.join(", ")}, not ${JSON.stringify(value)}`);
      return false;
    }
    if (pattern && !pattern.test(value)) {
      this.fail(path, `${JSON.stringify(value)} does not match ${pattern}`);
      return false;
    }
    return true;
  }

  // A C# type override (property `type`, event `detail`), which always needs a reason.
  csharpType(entry, key, path) {
    if (this.string(entry[key], `${path}.${key}`) && !OVERRIDE_TYPE.test(entry[key])) {
      this.fail(`${path}.${key}`, `${JSON.stringify(entry[key])} is not a supported C# type (${OVERRIDE_TYPE_TEXT})`);
    }
    if (!Object.hasOwn(entry, "reason")) this.fail(path, `"${key}" needs a "reason"`);
  }

  comment(document) {
    if (Object.hasOwn(document, "$comment") && typeof document.$comment !== "string") this.fail("$comment", "must be a string");
  }
}

function readJson(root, file, errors, missing = "is missing") {
  const full = join(root, file);
  if (!existsSync(full)) {
    errors.push(`${file}: ${missing}`);
    return undefined;
  }
  try {
    return JSON.parse(readFileSync(full, "utf8"));
  } catch (error) {
    errors.push(`${file}: cannot be read as JSON (${error.message})`);
    return undefined;
  }
}

function checkBinding(document, schema) {
  const bindings = new Map();
  if (!schema.object(document, "")) return bindings;
  schema.comment(document);
  schema.keys(document, "", ["$comment", "bindings"], ["bindings"]);
  if (!Object.hasOwn(document, "bindings") || !schema.object(document.bindings, "bindings")) return bindings;
  for (const [tag, entry] of Object.entries(document.bindings)) {
    const path = `bindings.${tag}`;
    if (!TAG.test(tag)) schema.fail(path, "the key must be a Core tag name");
    if (!schema.object(entry, path)) continue;
    schema.keys(entry, path, ["property", "event", "source"], ["property", "event", "source"]);
    for (const key of ["property", "event", "source"]) {
      if (Object.hasOwn(entry, key)) schema.string(entry[key], `${path}.${key}`);
    }
    bindings.set(tag, entry);
  }
  return bindings;
}

function checkHelpers(document, schema) {
  if (!schema.object(document, "")) return [];
  schema.comment(document);
  schema.keys(document, "", ["$comment", "components"], ["components"]);
  if (!Array.isArray(document.components)) {
    if (Object.hasOwn(document, "components")) schema.fail("components", `must be an array, not ${typeName(document.components)}`);
    return [];
  }
  document.components.forEach((entry, index) => {
    const path = `components[${index}]`;
    if (!schema.object(entry, path)) return;
    schema.keys(entry, path, ["name", "reason"], ["name", "reason"]);
    if (Object.hasOwn(entry, "name")) schema.string(entry.name, `${path}.name`, { pattern: PASCAL });
    if (Object.hasOwn(entry, "reason")) schema.string(entry.reason, `${path}.reason`);
  });
  return document.components;
}

function checkProperty(entry, path, schema) {
  if (!schema.object(entry, path)) return;
  if (Object.hasOwn(entry, "deferred")) {
    schema.keys(entry, path, ["deferred"]);
    schema.string(entry.deferred, `${path}.deferred`);
    return;
  }
  schema.keys(entry, path, ["class", "owner", "parameter", "name", "type", "reason", "default", "docs", "deferredLiterals"]);
  if (Object.hasOwn(entry, "deferredLiterals")) {
    const literalPath = `${path}.deferredLiterals`;
    if (schema.object(entry.deferredLiterals, literalPath)) {
      for (const [literal, reason] of Object.entries(entry.deferredLiterals)) {
        schema.string(literal, literalPath);
        schema.string(reason, `${literalPath}.${literal}`);
      }
    }
    if (entry.class !== "consumer" || Object.hasOwn(entry, "type")) {
      schema.fail(literalPath, "requires a generated consumer enum");
    }
  }
  if (Object.hasOwn(entry, "default") &&
      (entry.default !== null || entry.class !== "consumer" || typeof entry.type !== "string" || !entry.type.endsWith("?"))) {
    schema.fail(`${path}.default`, "only null is supported for a nullable consumer type override");
  }
  if (Object.hasOwn(entry, "docs")) schema.string(entry.docs, `${path}.docs`);
  if (Object.hasOwn(entry, "class")) schema.string(entry.class, `${path}.class`, { oneOf: PROPERTY_CLASSES });
  if (Object.hasOwn(entry, "owner")) {
    schema.string(entry.owner, `${path}.owner`);
    if (entry.class !== "semantic") schema.fail(`${path}.owner`, 'applies only to class "semantic"');
  } else if (entry.class === "semantic") {
    schema.fail(path, 'class "semantic" needs an "owner" (the workstream concern that implements it, such as "forms")');
  }
  if (Object.hasOwn(entry, "parameter")) {
    if (typeof entry.parameter !== "boolean") schema.fail(`${path}.parameter`, `must be a boolean, not ${typeName(entry.parameter)}`);
    else if (entry.class !== "semantic") schema.fail(`${path}.parameter`, 'applies only to class "semantic"');
  }
  if (Object.hasOwn(entry, "name")) {
    schema.string(entry.name, `${path}.name`, { pattern: PASCAL });
    if ((entry.class !== undefined && entry.class !== "consumer" && entry.class !== "semantic") || entry.parameter === false) {
      schema.fail(`${path}.name`, "requires a generated parameter");
    }
  }
  if (Object.hasOwn(entry, "type")) schema.csharpType(entry, "type", path);
  if (Object.hasOwn(entry, "reason")) schema.string(entry.reason, `${path}.reason`);
}

// An event is { class, frequency?, cancel?, detail?, reason?, docs?, parameter?, callback?, parameterless? } or { deferred }.
function checkEvent(entry, path, schema) {
  if (!schema.object(entry, path)) return;
  if (Object.hasOwn(entry, "deferred")) {
    schema.keys(entry, path, ["deferred"]);
    schema.string(entry.deferred, `${path}.deferred`);
    return;
  }
  schema.keys(entry, path, ["class", "frequency", "cancel", "detail", "reason", "docs", "parameter", "callback", "parameterless"]);
  if (Object.hasOwn(entry, "callback")) schema.string(entry.callback, `${path}.callback`, { pattern: PASCAL });
  if (Object.hasOwn(entry, "parameterless") && entry.parameterless !== true) {
    schema.fail(`${path}.parameterless`, 'must be "true" when present');
  }
  if (Object.hasOwn(entry, "docs")) schema.string(entry.docs, `${path}.docs`);
  if (Object.hasOwn(entry, "class")) schema.string(entry.class, `${path}.class`, { oneOf: EVENT_CLASSES });
  if (Object.hasOwn(entry, "parameter") && (entry.parameter !== false || entry.class !== "value")) {
    schema.fail(`${path}.parameter`, 'only "false" is supported for a value event');
  }
  if (Object.hasOwn(entry, "frequency")) {
    schema.string(entry.frequency, `${path}.frequency`, { oneOf: FREQUENCIES });
    if (entry.class !== undefined && entry.class !== "notification" && entry.class !== "value") {
      schema.fail(`${path}.frequency`, 'applies only to classes "notification" and "value"');
    }
  }
  if (Object.hasOwn(entry, "cancel")) schema.string(entry.cancel, `${path}.cancel`, { oneOf: CANCEL_POLICIES });
  if (Object.hasOwn(entry, "detail")) {
    if (typeof entry.detail === "string" && entry.detail.trimStart().startsWith("{")) {
      if (!Object.hasOwn(entry, "reason")) schema.fail(path, '"detail" needs a "reason"');
    } else {
      schema.csharpType(entry, "detail", path);
    }
  }
  if (Object.hasOwn(entry, "reason")) schema.string(entry.reason, `${path}.reason`);
}

// Slots: exactly one of { parameter } or { deferred }.
function checkTarget(entry, path, schema) {
  if (!schema.object(entry, path)) return;
  schema.keys(entry, path, ["parameter", "deferred"]);
  const has = ["parameter", "deferred"].filter((key) => Object.hasOwn(entry, key));
  if (has.length !== 1) {
    schema.fail(path, 'needs exactly one of "parameter" or "deferred"');
    return;
  }
  if (has[0] === "parameter") schema.string(entry.parameter, `${path}.parameter`, { pattern: PASCAL });
  else schema.string(entry.deferred, `${path}.deferred`);
}

function checkMethod(entry, path, schema) {
  if (!schema.object(entry, path)) return;
  schema.keys(entry, path, ["name", "deferred"]);
  const has = ["name", "deferred"].filter((key) => Object.hasOwn(entry, key));
  if (has.length !== 1) {
    schema.fail(path, 'needs exactly one of "name" or "deferred"');
    return;
  }
  if (has[0] === "name") schema.string(entry.name, `${path}.name`, { pattern: PASCAL });
  else schema.string(entry.deferred, `${path}.deferred`);
}

const COMPONENT_KEYS = ["$comment", "docs", "mode", "base", "typeParameter", "parent", "discovery", "collection", "immutable", "experimental", "support", "prerender", "hostAttributes", "hostDeclarations", "properties", "events", "slots", "methods"];
// A CSS property name: a custom property or a lowercase standard name (Story 1.16).
const HOST_ATTRIBUTE = /^[a-z][a-z0-9._:-]*$/;
const EXPERIMENTAL_DIAGNOSTIC = /^AWC[0-9]{4}$/;
const DECLARATION = /^(--[A-Za-z0-9_-]+|-?[a-z][a-z-]*)$/;
const SECTIONS = [
  ["properties", checkProperty],
  ["events", checkEvent],
  ["slots", checkTarget],
  ["methods", checkMethod],
];

function checkComponent(document, schema) {
  if (!schema.object(document, "")) return undefined;
  schema.comment(document);
  schema.keys(document, "", COMPONENT_KEYS, ["mode", "base"]);
  if (Object.hasOwn(document, "docs")) schema.string(document.docs, "docs");
  // The mode value itself is checked with the ownership rules (InvalidOwnershipMode).
  if (Object.hasOwn(document, "mode")) schema.string(document.mode, "mode");
  if (Object.hasOwn(document, "base")) schema.string(document.base, "base", { oneOf: BASES });
  if (Object.hasOwn(document, "typeParameter")) schema.string(document.typeParameter, "typeParameter", { oneOf: ["TValue"] });
  if (Object.hasOwn(document, "parent")) schema.string(document.parent, "parent", { pattern: TAG });
  if (Object.hasOwn(document, "discovery")) schema.string(document.discovery, "discovery", { oneOf: DISCOVERY });
  if (Object.hasOwn(document, "experimental")) schema.string(document.experimental, "experimental", { pattern: EXPERIMENTAL_DIAGNOSTIC });
  if (Object.hasOwn(document, "support")) {
    schema.string(document.support, "support", { oneOf: ["server-no-prerender", "server-prerender"] });
    if (Object.hasOwn(document, "experimental")) schema.fail("support", "cannot be combined with experimental");
  }
  if (Object.hasOwn(document, "prerender") && typeof document.prerender !== "boolean") {
    schema.fail("prerender", "must be a boolean");
  }
  if (Object.hasOwn(document, "collection") && schema.object(document.collection, "collection")) {
    const { child, dataParameter, key } = document.collection;
    schema.keys(document.collection, "collection", ["child", "dataParameter", "key"], ["child", "dataParameter", "key"]);
    schema.string(child, "collection.child", { pattern: TAG });
    schema.string(dataParameter, "collection.dataParameter", { pattern: PASCAL });
    schema.string(key, "collection.key", { pattern: PASCAL });
  }
  if (Object.hasOwn(document, "immutable")) {
    if (!Array.isArray(document.immutable)) {
      schema.fail("immutable", `must be an array, not ${typeName(document.immutable)}`);
    } else {
      const seen = new Set();
      document.immutable.forEach((name, index) => {
        if (!schema.string(name, `immutable[${index}]`)) return;
        if (seen.has(name)) schema.fail(`immutable[${index}]`, `"${name}" is listed twice`);
        seen.add(name);
      });
    }
  }
  for (const [key, pattern] of [["hostAttributes", HOST_ATTRIBUTE], ["hostDeclarations", DECLARATION]]) {
    if (!Object.hasOwn(document, key)) continue;
    if (!Array.isArray(document[key])) {
      schema.fail(key, `must be an array, not ${typeName(document[key])}`);
      continue;
    }
    const seen = new Set();
    document[key].forEach((name, index) => {
      const path = `${key}[${index}]`;
      if (!schema.string(name, path, { pattern })) return;
      if (seen.has(name)) schema.fail(path, `"${name}" is listed twice`);
      seen.add(name);
    });
  }
  const sections = {};
  for (const [section, check] of SECTIONS) {
    sections[section] = new Map();
    if (!Object.hasOwn(document, section) || !schema.object(document[section], section)) continue;
    for (const [name, entry] of Object.entries(document[section])) {
      check(entry, `${section}.${name}`, schema);
      sections[section].set(name, entry);
    }
  }
  return {
    mode: document.mode,
    base: document.base,
    docs: document.docs,
    typeParameter: document.typeParameter,
    parent: document.parent,
    discovery: document.discovery,
    collection: document.collection,
    immutable: Array.isArray(document.immutable) ? document.immutable : [],
    experimental: document.experimental,
    support: document.support,
    prerender: document.prerender !== false,
    hostAttributes: Array.isArray(document.hostAttributes) ? document.hostAttributes : [],
    hostDeclarations: Array.isArray(document.hostDeclarations) ? document.hostDeclarations : [],
    ...sections,
  };
}

function checkMetadata(document, errors) {
  const fail = (text) => errors.push(`${METADATA_FILE}: ${text}`);
  if (!isPlainObject(document) || !Array.isArray(document.components)) {
    fail('must be an object with a "components" array; regenerate it with `pnpm --filter @awc-ui/core build`');
    return undefined;
  }
  const before = errors.length;
  document.components.forEach((component, index) => {
    if (!isPlainObject(component) || typeof component.tag !== "string") {
      fail(`components[${index}] must be an object with a string "tag"`);
      return;
    }
    for (const key of MEMBER_LISTS) {
      if (!Array.isArray(component[key])) {
        fail(`${component.tag}: "${key}" must be an array`);
        continue;
      }
      component[key].forEach((member, position) => {
        if (!isPlainObject(member) || typeof member.name !== "string") fail(`${component.tag}: ${key}[${position}] must be an object with a string "name"`);
      });
    }
  });
  return errors.length === before ? document : undefined;
}

/**
 * Validates already-parsed inputs. `components` maps a file name under
 * overrides/components/ to its parsed JSON. Returns { metadata, overrides, errors };
 * a component whose file has a schema problem is left out of overrides.components,
 * and a binding table with a schema problem is null, so no binding diagnostic
 * cascades from it.
 */
export function checkInputs({ metadata, binding, helpers, components, extraFiles = [] }) {
  const errors = [];
  const checkedMetadata = metadata === undefined ? undefined : checkMetadata(metadata, errors);
  // undefined: not supplied; UNREADABLE: loadInputs already reported the read error.
  if (binding === undefined) errors.push(`${BINDING_FILE}: is missing; it is the one binding table`);
  if (helpers === undefined) errors.push(`${HELPERS_FILE}: is missing; it is the reviewed helper allowlist`);
  const hasBinding = binding !== undefined && binding !== UNREADABLE;
  const bindingSchema = new Schema(BINDING_FILE, errors);
  const bindings = hasBinding ? checkBinding(binding, bindingSchema) : new Map();
  const helperSchema = new Schema(HELPERS_FILE, errors);
  const helperList = helpers !== undefined && helpers !== UNREADABLE ? checkHelpers(helpers, helperSchema) : [];
  for (const file of extraFiles) errors.push(`${file}: is not a generator input; overrides/ holds binding.json, helper-components.json, and components/<tag>.json`);
  const kinds = new Map();
  for (const [file, document] of Object.entries(components)) {
    const path = `${COMPONENTS_DIR}/${file}`;
    const schema = new Schema(path, errors);
    if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)+\.json$/.test(file)) {
      schema.fail("", "the file name must be <tag>.json");
      continue;
    }
    const override = checkComponent(document, schema);
    if (override && schema.ok) kinds.set(file.slice(0, -".json".length), override);
  }
  return {
    metadata: checkedMetadata,
    overrides: {
      bindings: hasBinding && bindingSchema.ok ? bindings : null,
      helpers: helperSchema.ok ? helperList : [],
      components: kinds,
    },
    errors,
  };
}

/** Reads the inputs from disk under `root` (packages/blazor) and validates them. */
export function loadInputs({ root }) {
  const errors = [];
  const metadata = readJson(root, METADATA_FILE, errors, "is missing; the production Core build writes it (`pnpm --filter @awc-ui/core build`)");
  if (metadata === undefined) return { metadata: undefined, overrides: undefined, errors };
  const binding = readJson(root, BINDING_FILE, errors);
  const helpers = readJson(root, HELPERS_FILE, errors);
  const components = {};
  const extraFiles = [];
  const overrides = join(root, OVERRIDES_DIR);
  if (existsSync(overrides)) {
    for (const name of readdirSync(overrides).sort()) {
      if (isIgnoredFile(name) || name === "binding.json" || name === "helper-components.json" || name === "components") continue;
      extraFiles.push(`${OVERRIDES_DIR}/${name}`);
    }
  }
  const directory = join(root, COMPONENTS_DIR);
  if (existsSync(directory)) {
    for (const name of readdirSync(directory).sort()) {
      if (isIgnoredFile(name)) continue;
      if (lstatSync(join(directory, name)).isDirectory() || !name.endsWith(".json")) {
        extraFiles.push(`${COMPONENTS_DIR}/${name}`);
        continue;
      }
      const document = readJson(root, `${COMPONENTS_DIR}/${name}`, errors);
      if (document !== undefined) components[name] = document;
    }
  }
  // A file that failed to read is already reported; UNREADABLE keeps checkInputs from reporting it again.
  const checked = checkInputs({
    metadata,
    binding: binding === undefined ? UNREADABLE : binding,
    helpers: helpers === undefined ? UNREADABLE : helpers,
    components,
    extraFiles,
  });
  return { ...checked, errors: [...errors, ...checked.errors] };
}
