// Loads and validates packages/blazor/diagnostics.json (AD-17, FR-64, NFR-8).
// Node built-ins only. Exported for the Story 1.7 generator.
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const UNITS = {
  library: { digit: "1", range: "AWC1000-AWC1999" },
  script: { digit: "2", range: "AWC2000-AWC2999" },
  ssr: { digit: "3", range: "AWC3000-AWC3999" },
  generator: { digit: "4", range: "AWC4000-AWC4999" },
};
export const LEVELS = ["error", "warning", "information", "debug"];
// Closed list: there is deliberately no kind that can carry a field value.
export const ARG_KINDS = ["component", "parameter", "member", "tag", "version", "count", "type", "memberPath"];

export const GENERATED_FILES = {
  csharp: "src/Awc.Blazor/Diagnostics/Generated/AwcDiagnostics.g.cs",
  typescript: "client/src/generated/diagnostics.ts",
};

const SCAN_ROOTS = {
  library: { dir: "src/Awc.Blazor", extensions: [".cs", ".razor"] },
  ssr: { dir: "src/Awc.Blazor.Ssr", extensions: [".cs", ".mjs"] },
  script: { dir: "client/src", extensions: [".ts"] },
  generator: { dir: "generator", extensions: [".mjs"] },
};
const SKIPPED_DIRECTORIES = new Set(["bin", "obj", "node_modules"]);

const PASCAL = /^[A-Z][A-Za-z0-9]*$/;
const CAMEL = /^[a-z][A-Za-z0-9]*$/;
const ENTRY_KEYS = ["id", "name", "unit", "area", "level", "developmentThrows", "message", "args", "description"];
// Names that would collide with generated C# declarations or object members.
const RESERVED_NAMES = new Set(["Find", "LogLevel", "AwcDiagnosticIds", "AwcDiagnosticDescriptors", "AwcDiagnosticsExtensions", "AwcDiagnosticDescriptor", "AwcDiagnosticArg", "IAwcDiagnostics", "Equals", "ReferenceEquals", "ToString", "GetHashCode", "GetType", "MemberwiseClone", "Finalize"]);
const RESERVED_ARG_NAMES = new Set(["diagnostics"]);
const CSHARP_KEYWORDS = new Set(("abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while").split(" "));

export function isCSharpKeyword(name) {
  return CSHARP_KEYWORDS.has(name);
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function describeEntry(entry, index) {
  return isPlainObject(entry) && typeof entry.id === "string" ? `diagnostics[${index}] (${entry.id})` : `diagnostics[${index}]`;
}

function validateEntry(entry, index, errors) {
  const where = describeEntry(entry, index);
  const fail = (field, text) => errors.push(`${where}: field "${field}" ${text}`);
  if (!isPlainObject(entry)) {
    errors.push(`${where}: must be an object`);
    return false;
  }
  const before = errors.length;
  for (const key of Object.keys(entry)) {
    if (!ENTRY_KEYS.includes(key)) fail(key, `is an unknown key (allowed: ${ENTRY_KEYS.join(", ")})`);
  }
  for (const key of ENTRY_KEYS) {
    if (!(key in entry)) fail(key, "is missing");
  }
  const unitOk = typeof entry.unit === "string" && Object.hasOwn(UNITS, entry.unit);
  if ("unit" in entry && !unitOk) fail("unit", `must be one of ${Object.keys(UNITS).join(", ")}`);
  if ("id" in entry) {
    if (typeof entry.id !== "string" || !/^AWC[0-9]{4}$/.test(entry.id)) {
      fail("id", "must be AWC followed by exactly four digits, in an AD-17 range (AWC1xxx library, AWC2xxx script, AWC3xxx ssr, AWC4xxx generator)");
    } else if (unitOk && entry.id[3] !== UNITS[entry.unit].digit) {
      fail("id", `is outside the range unit "${entry.unit}" requires, ${UNITS[entry.unit].range} (AD-17)`);
    } else if (!unitOk && !"1234".includes(entry.id[3])) {
      fail("id", "is outside every AD-17 range (AWC1000-AWC4999)");
    }
  }
  if ("name" in entry && (typeof entry.name !== "string" || !PASCAL.test(entry.name))) fail("name", "must be PascalCase");
  else if (RESERVED_NAMES.has(entry.name)) fail("name", `"${entry.name}" is reserved (it collides with generated C# declarations)`);
  if ("area" in entry && (typeof entry.area !== "string" || !PASCAL.test(entry.area))) fail("area", "must be PascalCase");
  if ("level" in entry && !LEVELS.includes(entry.level)) fail("level", `must be one of ${LEVELS.join(", ")}`);
  if ("developmentThrows" in entry && typeof entry.developmentThrows !== "boolean") fail("developmentThrows", "must be a boolean");
  else if (entry.developmentThrows === true && entry.unit !== "library") fail("developmentThrows", "may be true only for unit \"library\"");
  if ("description" in entry && (typeof entry.description !== "string" || entry.description.trim() === "")) fail("description", "must be a non-empty string");
  if ("message" in entry && (typeof entry.message !== "string" || entry.message.trim() === "")) fail("message", "must be a non-empty string");
  const declared = [];
  const rejectedNames = new Set();
  if ("args" in entry) {
    if (!Array.isArray(entry.args)) {
      fail("args", "must be an array of { name, kind }");
    } else {
      entry.args.forEach((arg, argIndex) => {
        if (!isPlainObject(arg) || Object.keys(arg).some((key) => key !== "name" && key !== "kind")) {
          fail("args", `item ${argIndex} must be an object with exactly "name" and "kind"`);
          return;
        }
        if (typeof arg.name !== "string" || !CAMEL.test(arg.name)) {
          fail("args", `item ${argIndex} has an invalid name (must be camelCase)`);
          if (typeof arg.name === "string") rejectedNames.add(arg.name);
          return;
        }
        if (RESERVED_ARG_NAMES.has(arg.name)) {
          fail("args", `arg "${arg.name}" is reserved (it collides with a generated parameter)`);
          rejectedNames.add(arg.name);
        }
        if (!ARG_KINDS.includes(arg.kind)) {
          fail("args", `arg "${arg.name}" has kind ${JSON.stringify(arg.kind)}, which is not allowed; allowed kinds: ${ARG_KINDS.join(", ")} (no kind may carry a field value)`);
        }
        if (["type", "memberPath"].includes(arg.kind) && entry.unit !== "library") {
          fail("args", `arg "${arg.name}" kind "${arg.kind}" is valid only for unit "library"`);
        }
        if (declared.includes(arg.name)) fail("args", `arg "${arg.name}" is declared twice`);
        declared.push(arg.name);
      });
    }
  }
  if (typeof entry.message === "string" && Array.isArray(entry.args)) {
    const used = new Set();
    const rest = entry.message.replace(/\{([^{}]*)\}/g, (_, name) => {
      if (declared.includes(name)) used.add(name);
      else if (!rejectedNames.has(name)) fail("message", `uses undeclared placeholder {${name}}`);
      return "";
    });
    if (/^AWC[0-9]{4}:/.test(entry.message)) fail("message", "must not start with its ID; the generator adds the \"AWCnnnn: \" prefix");
    if (/[{}]/.test(rest)) fail("message", "contains a stray brace");
    for (const name of declared) {
      if (!used.has(name)) fail("message", `does not use declared arg "${name}"`);
    }
  }
  return errors.length === before;
}

function* walk(directory, skip) {
  for (const name of readdirSync(directory).sort()) {
    const full = join(directory, name);
    const info = lstatSync(full);
    if (info.isSymbolicLink()) continue;
    if (info.isDirectory()) {
      if (SKIPPED_DIRECTORIES.has(name) || skip(full)) continue;
      yield* walk(full, skip);
    } else {
      yield full;
    }
  }
}

function scanSources(root, byId, skipIds, errors) {
  const excluded = new Set(Object.values(GENERATED_FILES).map((path) => join(root, path)));
  const diagnosticsDirectory = join(root, "generator", "diagnostics");
  for (const [unit, scan] of Object.entries(SCAN_ROOTS)) {
    const base = join(root, scan.dir);
    if (!existsSync(base)) continue;
    for (const file of walk(base, (directory) => directory === diagnosticsDirectory)) {
      if (excluded.has(file) || !scan.extensions.some((extension) => file.endsWith(extension))) continue;
      const text = readFileSync(file, "utf8");
      const seen = new Set();
      for (const match of text.matchAll(/(?<![A-Za-z0-9])AWC[0-9]{4}(?![0-9])/g)) {
        const id = match[0];
        if (seen.has(id) || skipIds.has(id)) continue;
        seen.add(id);
        const shown = relative(root, file).split(sep).join("/");
        const entry = byId.get(id);
        if (!entry) {
          errors.push(`${shown}: ${id} is not in diagnostics.json (scanned as unit "${unit}")`);
        } else if (entry.unit !== unit) {
          errors.push(`${shown}: ${id} is registered to unit "${entry.unit}" but appears in a "${unit}" source; cite another unit's diagnostic by name, never by ID`);
        }
      }
    }
  }
}

// Returns { entries, errors }. entries is sorted by id and is empty when errors is not.
// scan: false skips the source scan (the component generator only reads its own messages;
// the diagnostics --check build step still runs the scan).
export function loadRegistry({ root, scan = true }) {
  const errors = [];
  const path = join(root, "diagnostics.json");
  let document;
  try {
    document = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    return { entries: [], errors: [`diagnostics.json: cannot be read as JSON (${error.message})`] };
  }
  if (!isPlainObject(document)) return { entries: [], errors: ["diagnostics.json: top level must be an object"] };
  for (const key of Object.keys(document)) {
    if (key !== "$comment" && key !== "diagnostics") errors.push(`diagnostics.json: unknown top-level key "${key}"`);
  }
  if ("$comment" in document && typeof document.$comment !== "string") errors.push('diagnostics.json: "$comment" must be a string');
  if (!Array.isArray(document.diagnostics)) {
    errors.push('diagnostics.json: "diagnostics" must be an array');
    return { entries: [], errors };
  }
  const entries = [];
  document.diagnostics.forEach((entry, index) => {
    if (validateEntry(entry, index, errors)) entries.push({ ...entry, args: entry.args.map((arg) => ({ ...arg })), index });
  });
  for (const field of ["id", "name"]) {
    const first = new Map();
    for (const entry of entries) {
      const value = entry[field];
      if (first.has(value)) {
        errors.push(`duplicate ${field} "${value}": ${describeEntry(first.get(value), first.get(value).index)} and ${describeEntry(entry, entry.index)}`);
      } else {
        first.set(value, entry);
      }
    }
  }
  if (scan) {
    const skipIds = new Set(document.diagnostics.filter((entry) => isPlainObject(entry) && typeof entry.id === "string" && !entries.some((valid) => valid.index === document.diagnostics.indexOf(entry))).map((entry) => entry.id));
    scanSources(root, new Map(entries.map((entry) => [entry.id, entry])), skipIds, errors);
  }
  if (errors.length > 0) return { entries: [], errors };
  const sorted = entries.map(({ index, ...entry }) => entry).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { entries: sorted, errors };
}
