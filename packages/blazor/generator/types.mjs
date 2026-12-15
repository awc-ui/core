// Type mapping rules (AD-3): Core metadata types to C# types, metadata default
// literals to C# initializers, and event details to EventArgs members.
// Every function returns { error } instead of throwing for an unmapped input.

const COMPONENTS_NAMESPACE = "global::Awc.Blazor.Components";
const DETAIL_PRIMITIVES = { string: "string", boolean: "bool", number: "double" };
const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;
const VALUE_KINDS = new Set(["bool", "int", "long", "double"]);

/** md-text-field -> MdTextField; mdInput -> MdInput; auto-grow -> AutoGrow. */
export function pascal(name) {
  return name
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join("");
}

/**
 * awc-text-field -> MdTextField. Core tags use the awc- prefix; the Blazor
 * component names keep their published Md* spelling.
 */
export function componentName(tag) {
  return pascal(tag.replace(/^awc-/, "md-"));
}

/** awc-text-field -> md-text-field: Core's internal host class keeps the md- spelling. */
export function hostClass(tag) {
  if (tag === "awc-organization-chart") return "md-org-chart";
  if (tag === "awc-tooltip") return "md-tooltip-wrapper";
  return tag.replace(/^awc-/, "md-");
}

/** mdInput -> Input; an event without the md prefix keeps its whole name. */
export function eventStem(name) {
  return /^md[A-Z]/.test(name) ? name.slice(2) : pascal(name);
}

export function isIdentifier(name) {
  return /^[A-Z][A-Za-z0-9]*$/.test(name);
}

// Top-level members of a TypeScript union, ignoring | inside brackets and strings.
export function unionMembers(text) {
  const members = [];
  let depth = 0;
  let quote = null;
  let current = "";
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quote) {
      current += char;
      if (char === "\\") current += text[++index] ?? "";
      else if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"' || char === "`") quote = char;
    else if ("([{<".includes(char)) depth++;
    else if (")]}".includes(char) || (char === ">" && text[index - 1] !== "=")) depth--;
    else if (char === "|" && depth === 0) {
      members.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  members.push(current.trim());
  return members.filter(Boolean);
}

/**
 * Maps a metadata property to a C# type. Reads `values`, plus `original` to tell
 * the literal `false` from `boolean`. Returns { kind, nullable, csharp, ... } or { error }.
 * kind: bool | string | string[] | double | int | enum.
 */
export function mapPropertyType(prop, enumName) {
  const values = Array.isArray(prop.values) ? prop.values : [];
  const concrete = values.filter((value) => value.type !== "undefined" && value.type !== "null");
  const nullable = prop.nullable === true || concrete.length !== values.length;
  const typed = (kind, extra = {}) => {
    const base = kind === "enum" ? `${COMPONENTS_NAMESPACE}.${enumName}` : kind;
    const isNullable = extra.nullable ?? nullable;
    return { kind, nullable: isNullable, csharp: isNullable ? `${base}?` : base, ...extra };
  };
  const outside = { error: `type \`${prop.type}\` is outside the mapping rules` };
  if (concrete.length === 0) return outside;
  const plain = (type) => concrete.length === 1 && concrete[0].type === type && concrete[0].value === null;
  if (plain("boolean")) return typed("bool");
  if (plain("string")) return typed("string");
  if (plain("string[]")) return typed("string[]");
  if (plain("number")) return typed("double");

  if (concrete.every((value) => value.type === "number" && value.value !== null)) {
    const literals = concrete.map((value) => Number(value.value));
    if (!literals.every((number) => Number.isInteger(number) && number >= INT32_MIN && number <= INT32_MAX)) return outside;
    return typed("int", { literals: [...literals].sort((a, b) => b - a) });
  }

  const literals = [];
  const falsy = [];
  const original = unionMembers(typeof prop.original === "string" ? prop.original : "");
  for (const value of concrete) {
    if (value.type === "string" && typeof value.value === "string" && value.value !== "") {
      literals.push(value.value);
    } else if (value.type === '""' || (value.type === "string" && value.value === "")) {
      falsy.push("");
    } else if (value.type === "boolean" && (value.value === null || value.value === "false")) {
      // values flatten `false` to boolean; only original tells them apart.
      const literalFalse = value.value === "false" ||
        (original.includes("false") && !original.includes("boolean") && !original.includes("true"));
      if (!literalFalse) return { error: `type \`${prop.type}\` mixes boolean with literals` };
      falsy.push(false);
    } else {
      return outside;
    }
  }
  if (literals.length === 0 || falsy.length > 1) return outside;
  const members = literals.map((literal) => ({ name: pascal(literal), literal }));
  const invalid = members.find((member) => !isIdentifier(member.name));
  if (invalid) return { error: `literal \`${invalid.literal}\` is not a C# identifier` };
  return typed("enum", {
    nullable: nullable || falsy.length === 1,
    name: enumName,
    members,
    falsy: falsy.length === 1 ? falsy[0] : undefined,
  });
}

/** An override type such as `int?`; validated by the schema. */
export function overrideType(text) {
  const match = /^(bool|int|long|double|string|object)(\?)?$/.exec(text);
  return { kind: match[1], nullable: match[2] === "?", csharp: text, override: true };
}

/** Parses a metadata `default` (JS-literal text). kind: none | bool | number | string | other. */
export function parseLiteral(text) {
  if (text === null || text === undefined) return { kind: "none" };
  const source = String(text).trim();
  if (source === "undefined" || source === "null") return { kind: "none" };
  if (source === "true" || source === "false") return { kind: "bool", value: source === "true" };
  if (/^-?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/.test(source)) return { kind: "number", value: Number(source) };
  const quoted = /^(['"])((?:\\['"\\]|(?!\1)[^\\\n])*)\1$/.exec(source);
  if (quoted) return { kind: "string", value: quoted[2].replace(/\\(['"\\])/g, "$1") };
  return { kind: "other" };
}

/**
 * The C# initializer for a mapped type from the metadata default, so C# defaults
 * equal Core's. Returns { value } (null when the C# default already matches) or { error }.
 * A nullable value type's C# default is null, so a Core `false` or `0` is still emitted.
 */
export function initializer(defaultText, mapped, csString) {
  const literal = parseLiteral(defaultText);
  const fail = (why) => ({ error: `default \`${defaultText}\` ${why}` });
  // Only an override type (which carries a reason) may leave a non-literal default to C#'s default.
  const overridden = mapped.override === true && (mapped.nullable || VALUE_KINDS.has(mapped.kind));
  if (literal.kind === "other") return overridden ? { value: null } : fail("is not a literal; override the type (nullable) with a reason, or defer it");
  if (literal.kind === "none") {
    return mapped.nullable || overridden ? { value: null } : { error: "no literal default for a non-nullable type; override the type as nullable with a reason" };
  }
  const unlessDefault = (text, isDefault) => ({ value: isDefault && !mapped.nullable ? null : text });
  switch (mapped.kind) {
    case "bool":
      if (literal.kind !== "bool") return fail("does not fit bool");
      return unlessDefault(literal.value ? "true" : "false", !literal.value);
    case "string":
      if (literal.kind !== "string") return fail("does not fit string");
      return { value: csString(literal.value) };
    case "int":
      if (literal.kind !== "number" || !Number.isInteger(literal.value) || literal.value < INT32_MIN || literal.value > INT32_MAX) {
        return fail("does not fit int (a whole number in the Int32 range)");
      }
      if (mapped.literals && !mapped.literals.includes(literal.value)) return fail(`is not one of the literals ${mapped.literals.join(", ")}`);
      return unlessDefault(String(literal.value), literal.value === 0);
    case "long":
      if (literal.kind !== "number" || !Number.isSafeInteger(literal.value)) return fail("does not fit long (a whole number JavaScript represents exactly)");
      return unlessDefault(String(literal.value), literal.value === 0);
    case "double":
      if (literal.kind !== "number" || !Number.isFinite(literal.value)) return fail("does not fit double (a finite number)");
      return unlessDefault(String(literal.value), literal.value === 0);
    case "enum": {
      if (literal.kind === "string") {
        const member = mapped.members.find((each) => each.literal === literal.value);
        if (member) return { value: `${COMPONENTS_NAMESPACE}.${mapped.name}.${member.name}` };
        if (literal.value === "" && mapped.falsy === "") return { value: null };
      }
      if (literal.kind === "bool" && literal.value === false && mapped.falsy === false) return { value: null };
      return fail(`is not a literal of ${mapped.name}`);
    }
    default:
      return fail(`cannot initialize ${mapped.csharp}`);
  }
}

// Members of an object-literal detail, split at top-level ; or ,.
function objectMembers(body) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (const char of body) {
    if ("([{<".includes(char)) depth++;
    else if (")]}>".includes(char)) depth--;
    if ((char === ";" || char === ",") && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  parts.push(current.trim());
  return parts.filter(Boolean);
}

/**
 * Maps an event detail to EventArgs members. A primitive becomes Value, void gives
 * no members, object-literal members become PascalCase properties, and
 * Primitive array members map to arrays, and Record<string,T> becomes
 * IReadOnlyDictionary<string,T>. Returns { members } or { error }.
 */
export function mapEventDetail(detail) {
  const text = typeof detail === "string" ? detail.trim() : "";
  const outside = { error: `detail \`${text}\` is outside the payload subset` };
  if (text === "void") return { members: [] };
  if (DETAIL_PRIMITIVES[text]) return { members: [{ name: "Value", core: null, csharp: DETAIL_PRIMITIVES[text] }] };
  if (text === "string[]") return { members: [{ name: "Value", core: null, csharp: "string[]" }] };
  if (!text.startsWith("{") || !text.endsWith("}")) return outside;
  const members = [];
  for (const part of objectMembers(text.slice(1, -1))) {
    const match = /^([A-Za-z_$][A-Za-z0-9_$]*)\s*:\s*(.+)$/.exec(part);
    if (!match) return outside;
    const [, core, type] = match;
    const array = /^(string|boolean|number)\s*\[\s*\]$/.exec(type.trim());
    const record = /^Record<\s*string\s*,\s*(string|boolean|number)\s*>$/.exec(type.trim());
    let csharp;
    if (DETAIL_PRIMITIVES[type.trim()]) csharp = DETAIL_PRIMITIVES[type.trim()];
    else if (/^number\s*\|\s*null$/.test(type.trim())) csharp = "double?";
    else if (array) csharp = `${DETAIL_PRIMITIVES[array[1]]}[]`;
    else if (record) csharp = `global::System.Collections.Generic.IReadOnlyDictionary<string, ${DETAIL_PRIMITIVES[record[1]]}>`;
    else return outside;
    const name = pascal(core.replace(/^\$/, ""));
    if (!isIdentifier(name)) return outside;
    members.push({ name, core, csharp });
  }
  return { members };
}

/** The JSON wire type of a bound property, from its mapped kind. */
export function wireType(mapped) {
  switch (mapped.kind) {
    case "bool":
      return "boolean";
    case "int":
    case "long":
    case "double":
      return "number";
    case "string":
    case "enum":
      return "string";
    case "string[]":
      return "string-array";
    default:
      return null;
  }
}
