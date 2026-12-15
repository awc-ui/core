// Pure, deterministic emitters for the generated C# surface and the script
// metadata table: metadata order, LF endings, no timestamps or versions.
import { IMMUTABLE_FIELD, LITERAL_METHOD, PRESENTATION_PROPERTIES_METHOD, PRESENTATION_SLOTS_METHOD, PRERENDER_VALUE_METHOD, REQUEST_BASE, SLOT_TYPE, UNMATCHED_PARAMETER } from "./model.mjs";

export const COMMAND = "pnpm --filter @awc-ui/blazor generate";
export const GENERATED_DIRECTORY = "src/Awc.Blazor/Components/Generated";
export const METADATA_TABLE = "client/src/generated/metadata.ts";

const NAMESPACE = "Awc.Blazor.Components";
const QUALIFIED = `global::${NAMESPACE}`;
const PARAMETER = "[global::Microsoft.AspNetCore.Components.Parameter]";
// Story 1.9 (AD-12): the prerender request records and their base live outside the markup namespace.
const PRERENDERING_NAMESPACE = "Awc.Blazor.Prerendering";
const PRERENDERING = `global::${PRERENDERING_NAMESPACE}`;

export function csString(value) {
  let out = '"';
  for (const char of value) {
    const code = char.codePointAt(0);
    if (char === "\\") out += "\\\\";
    else if (char === '"') out += '\\"';
    else if (char === "\n") out += "\\n";
    else if (char === "\r") out += "\\r";
    else if (char === "\t") out += "\\t";
    else if (code < 0x20 || code > 0x7e) {
      out += code > 0xffff ? `\\U${code.toString(16).padStart(8, "0")}` : `\\u${code.toString(16).padStart(4, "0")}`;
    } else out += char;
  }
  return `${out}"`;
}

function xml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// One line of Markdown as XML doc text: escaped, with `code` as <c>code</c>.
function inline(line) {
  return line.split(/(`[^`]+`)/).map((part) => (/^`[^`]+`$/.test(part) ? `<c>${xml(part.slice(1, -1))}</c>` : xml(part))).join("");
}

// Doc text as blocks: complete <!-- ... --> comments and rule lines dropped,
// C# line terminators (U+0085, U+2028, U+2029) replaced, paragraphs split at blank
// lines, and "- item" lines (with indented continuations) grouped into lists.
// Comment removal is doc formatting, not HTML sanitization: inline() XML-escapes
// all remaining text, including malformed comments and fragments joined here.
function docBlocks(docs, { firstParagraph = false } = {}) {
  const text = (typeof docs === "string" ? docs : "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0085\u2028\u2029]/g, " ");
  const blocks = [];
  let paragraph = null;
  let list = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line === "" || /^-{3,}$/.test(line)) {
      paragraph = null;
      list = null;
      continue;
    }
    const item = /^[-*+]\s+(.*)$/.exec(line);
    if (item) {
      if (!list) blocks.push((list = { type: "list", items: [] }));
      paragraph = null;
      list.items.push([item[1]]);
      continue;
    }
    if (list && /^\s/.test(raw)) {
      list.items[list.items.length - 1].push(line);
      continue;
    }
    list = null;
    if (!paragraph) blocks.push((paragraph = { type: "para", lines: [] }));
    paragraph.lines.push(line);
  }
  return firstParagraph ? blocks.slice(0, 1) : blocks;
}

function summary(indent, blocks) {
  const prefix = `${indent}///`;
  if (blocks.length === 1 && blocks[0].type === "para") {
    const lines = blocks[0].lines.map(inline);
    if (lines.length === 1) return [`${prefix} <summary>${lines[0]}</summary>`];
    return [`${prefix} <summary>`, ...lines.map((line) => `${prefix} ${line}`), `${prefix} </summary>`];
  }
  const out = [`${prefix} <summary>`];
  for (const block of blocks) {
    if (block.type === "para") {
      const lines = block.lines.map(inline);
      lines[0] = `<para>${lines[0]}`;
      lines[lines.length - 1] = `${lines[lines.length - 1]}</para>`;
      out.push(...lines.map((line) => `${prefix} ${line}`));
    } else {
      out.push(`${prefix} <list type="bullet">`);
      for (const item of block.items) out.push(`${prefix} <item><description>${item.map(inline).join(" ")}</description></item>`);
      out.push(`${prefix} </list>`);
    }
  }
  out.push(`${prefix} </summary>`);
  return out;
}

const para = (line) => ({ type: "para", lines: [line] });

function docsOr(docs, fallback, notes = [], options) {
  const blocks = docBlocks(docs, options);
  return [...(blocks.length > 0 ? blocks : [para(fallback)]), ...notes.map(para)];
}

// A Core deprecation as the [Obsolete] message: whitespace collapsed, "" for none.
function obsoleteMessage(deprecation) {
  return deprecation.replace(/\s+/g, " ").trim();
}

function obsolete(indent, deprecation) {
  if (deprecation === null || deprecation === undefined) return [];
  const message = obsoleteMessage(deprecation);
  return [message === "" ? `${indent}[global::System.Obsolete]` : `${indent}[global::System.Obsolete(${csString(message)})]`];
}

function falsyText(falsy) {
  return falsy === false ? "false" : "''";
}

function propertyNotes(property) {
  const { mapped } = property;
  if (mapped.kind === "int" && mapped.literals) return [`Core accepts ${mapped.literals.join(", ")}.`];
  if (mapped.kind === "enum" && mapped.falsy !== undefined) return [`null stands for Core's \`${falsyText(mapped.falsy)}\`.`];
  return [];
}

function baseClause(kind) {
  if (kind.mode === "registration-only") return "global::Microsoft.AspNetCore.Components.ComponentBase";
  if (kind.base === "MdInputBase") return `${QUALIFIED}.MdInputBase<${kind.typeParameter ?? kind.valueType}>`;
  return `${QUALIFIED}.MdComponentBase`;
}

function immutableMembers(kind) {
  const members = [[
    `    private static readonly string[] ${IMMUTABLE_FIELD} = [${kind.immutable.map(csString).join(", ")}];`,
    "",
    `    internal override global::System.Collections.Generic.IReadOnlyList<string> ImmutableParameters => ${IMMUTABLE_FIELD};`,
  ]];
  if (kind.immutable.length > 0) {
    const deprecated = kind.properties.some((property) => kind.immutable.includes(property.parameter) && property.deprecation !== null);
    members.push([
      ...(deprecated ? ["#pragma warning disable CS0618 // a deprecated parameter can still be immutable"] : []),
      "    internal override object? ImmutableParameterValue(string name) => name switch",
      "    {",
      ...kind.immutable.map((parameter) => `        ${csString(parameter)} => ${parameter},`),
      "        _ => throw new global::System.ArgumentOutOfRangeException(nameof(name), name, null),",
      "    };",
      ...(deprecated ? ["#pragma warning restore CS0618"] : []),
    ]);
  }
  return members;
}

// The compiler warning for using a member that obsolete() marks: CS0618 with a message, CS0612 without.
function obsoleteWarning(deprecation) {
  return obsoleteMessage(deprecation) === "" ? "CS0612" : "CS0618";
}

// Typed property names and slot keys come from the same catalog entries as the TS
// metadata. Semantic fields without a generated parameter are supplied by Forms.
function presentationMembers(kind) {
  if (!kind.presentation) return [];
  const writer = "global::System.Text.Json.Utf8JsonWriter";
  const primitiveWriters = { bool: "WriteBoolean", string: "WriteString", int: "WriteNumber", long: "WriteNumber", double: "WriteNumber" };
  const formError = kind.base === "MdInputBase";
  const properties = kind.presentation.properties.flatMap(({ core, parameter, mapped, deprecation }) => {
    const key = csString(core);
    let statement;
    if (formError && (core === "error" || core === "errorText")) {
      statement = `        json.${primitiveWriters[mapped.kind]}(${key}, ${core});`;
    } else if (mapped.kind === "chart-series") {
      statement = `        json.WriteString(${key}, global::Awc.Blazor.Internal.Components.ChartDataWire.${mapped.writer}(${parameter}));`;
    } else if (mapped.kind === "meter-format-options") {
      statement = `        json.WriteString(${key}, ${parameter}?.ToWireValue());`;
    } else if (mapped.kind === "enum") {
      statement = `        WriteLiteral(json, ${key}, ToCoreLiteral(${parameter}));`;
    } else if (mapped.nullable && mapped.kind !== "string") {
      statement = [
        `        if (${parameter} is { } value${parameter}) json.${primitiveWriters[mapped.kind]}(${key}, value${parameter});`,
        `        else json.WriteNull(${key});`,
      ];
    } else {
      statement = `        json.${primitiveWriters[mapped.kind]}(${key}, ${parameter});`;
    }

    const statements = Array.isArray(statement) ? statement : [statement];
    if (deprecation === null || deprecation === undefined) return statements;
    const warning = obsoleteWarning(deprecation);
    return [`#pragma warning disable ${warning}`, ...statements, `#pragma warning restore ${warning}`];
  });
  const { slots } = kind.presentation;
  const slotWarnings = [...new Set(slots
    .filter(({ deprecation }) => deprecation !== null && deprecation !== undefined)
    .map(({ deprecation }) => obsoleteWarning(deprecation)))];
  return [[
    `    private void ${PRESENTATION_PROPERTIES_METHOD}(${writer} json${formError ? ", bool error, string errorText" : ""})`,
    "    {",
    ...properties,
    "    }",
  ], [
    `    private void ${PRESENTATION_SLOTS_METHOD}(${writer} json)`,
    "    {",
    ...(slots.length === 0 ? [] : [
      ...slotWarnings.map((warning) => `#pragma warning disable ${warning}`),
      `        if (${slots.map((slot) => `${slot.parameter} is null`).join(" && ")}) return;`,
      '        json.WriteStartObject("slots");',
      ...slots.map(({ core, parameter }) =>
        `        if (${parameter} is { } text${parameter}) json.WriteString(${csString(core)}, text${parameter});`),
      "        json.WriteEndObject();",
      ...slotWarnings.map((warning) => `#pragma warning restore ${warning}`),
    ]),
    "    }",
  ]];
}

// The builder of the kind's prerender request: one assignment per record member, in record
// order; a deprecated member's copy is wrapped in a pragma for its obsolete warning. An
// MdInputBase kind's bound value comes from the hand-written PrerenderValue().
function prerenderMembers(kind) {
  const members = [];
  if (kind.base === "MdInputBase") {
    members.push([
      "    // The bound value as the prerender request carries it; implemented by the hand-written partial.",
      `    private partial ${kind.valueType} ${PRERENDER_VALUE_METHOD}();`,
    ]);
  }
  const assignments = kind.request.members.flatMap((member) => {
    const line = `        ${member.name} = ${member.bound ? `${PRERENDER_VALUE_METHOD}()` : member.name},`;
    if (member.deprecation === null || member.deprecation === undefined) return [line];
    const warning = obsoleteWarning(member.deprecation);
    return [`#pragma warning disable ${warning} // a deprecated parameter is still prerendered`, line, `#pragma warning restore ${warning}`];
  });
  if (kind.tag === "awc-tabs") {
    members.push([`    private partial global::System.Collections.Generic.IReadOnlyList<${PRERENDERING}.AwcPrerenderChild> PrerenderTabs();`]);
  }
  if (kind.tag === "awc-select") {
    members.push([
      `    private partial global::System.Collections.Generic.IReadOnlyList<${PRERENDERING}.AwcPrerenderChild> PrerenderOptions();`,
    ]);
  }
  members.push([
    `    internal ${kind.mode === "registration-only" ? "" : "override "}${PRERENDERING}.${REQUEST_BASE} CreatePrerenderRequest() => new ${PRERENDERING}.${kind.request.name}`,
    "    {",
    ...assignments,
    ...(kind.tag === "awc-select" ? ["        Children = PrerenderOptions(),"] : []),
    ...(kind.tag === "awc-tabs" ? ["        Children = PrerenderTabs(),"] : []),
    "    };",
  ]);
  return members;
}

function literalMembers(enumType) {
  const type = `${QUALIFIED}.${enumType.name}`;
  const members = [[
    `    // The Core literal of each ${enumType.name} member; never ToString().`,
    `    internal static string ${LITERAL_METHOD}(${type} value) => value switch`,
    "    {",
    ...enumType.members.map((member) => `        ${type}.${member.name} => ${csString(member.literal)},`),
    "        _ => throw new global::System.ArgumentOutOfRangeException(nameof(value)),",
    "    };",
  ]];
  if (enumType.falsy !== undefined) {
    members.push([
      `    // The Core value of a nullable ${enumType.name}: a member's literal, or Core's \`${falsyText(enumType.falsy)}\` for null.`,
      `    internal static object ${LITERAL_METHOD}(${type}? value) => value is { } member ? ${LITERAL_METHOD}(member) : ${enumType.falsy === false ? "false" : '""'};`,
    ]);
  }
  return members;
}

function methodMembers(method) {
  const args = method.acceptsMessage ? "string message, " : "";
  const task = method.result === "bool" ? "global::System.Threading.Tasks.Task<bool>" : "global::System.Threading.Tasks.Task";
  const invoke = method.result === "bool" ? "CallBooleanMethodAsync" : "CallVoidMethodAsync";
  const name = csString(method.core);
  const members = [
    ...summary("    ", docsOr(method.docs, `Invokes the Core method \`${method.core}\` when the interactive control is ready.`, [], { firstParagraph: true })),
    ...(method.acceptsMessage ? ['    /// <param name="message">The custom validation message.</param>'] : []),
    ...(method.acceptsZoomRange ? [
      '    /// <param name="startIndex">The first absolute point index.</param>',
      '    /// <param name="endIndex">The last absolute point index.</param>',
    ] : []),
    '    /// <param name="cancellationToken">Cancels waiting for the result.</param>',
    `    /// <exception cref="${QUALIFIED}.AwcMethodNotReadyException">The browser's readiness deadline elapsed.</exception>`,
    ...obsolete("    ", method.deprecation),
  ];
  if (method.acceptsMessage) {
    return [...members,
      `    public ${task} ${method.name}(${args}global::System.Threading.CancellationToken cancellationToken = default)`,
      "    {",
      "        global::System.ArgumentNullException.ThrowIfNull(message);",
      `        return ${invoke}(${name}, MethodArguments(message), cancellationToken);`,
      "    }",
    ];
  }
  if (method.acceptsZoomRange) {
    return [...members,
      `    public ${task} ${method.name}(int startIndex, int endIndex, global::System.Threading.CancellationToken cancellationToken = default) =>`,
      `        ${invoke}(${name}, global::Awc.Blazor.Internal.Components.ChartDataWire.ZoomArguments(startIndex, endIndex), cancellationToken);`,
    ];
  }
  const arg = method.result === "void" ? ", NoMethodArgs" : "";
  return [...members,
    `    public ${task} ${method.name}(global::System.Threading.CancellationToken cancellationToken = default) =>`,
    `        ${invoke}(${name}${arg}, cancellationToken);`,
  ];
}

// A supported declaration does not expand the hosting or Core member contract.
function supportRemarks(kind, { includeDeferrals = false } = {}) {
  if (!["server-no-prerender", "server-prerender"].includes(kind.support)) return [];
  return [
    "/// <remarks>",
    kind.support === "server-prerender"
      ? "/// <para>Supported in Interactive Server with prerendering enabled or disabled, using the currently implemented typed members. Full Core prerendering requires the matching Awc.Blazor.Ssr provider. Other hosting modes remain outside this component's supported profile.</para>"
      : "/// <para>Supported in Interactive Server with prerendering disabled, using the currently implemented typed members. Other hosting modes and prerendering are outside this component's supported profile.</para>",
    ...(includeDeferrals && kind.deferred.length > 0 ? [
      "/// <para>The following Core members remain deferred:</para>",
      '/// <list type="bullet">',
      ...kind.deferred.map(member => `/// <item><description>${xml(member.kind)} <c>${xml(member.core)}</c>: ${inline(member.reason.replace(/\r\n|[\r\n\u0085\u2028\u2029]/g, " "))}</description></item>`),
      "/// </list>",
    ] : []),
    "/// </remarks>",
  ];
}

export function emitComponent(kind) {
  const lines = [
    `// <auto-generated> Do not edit. Regenerate with \`${COMMAND}\`. </auto-generated>`,
    "#nullable enable",
    `namespace ${NAMESPACE};`,
    "",
    ...summary("", docsOr(kind.docs, `The \`${kind.tag}\` Core component.`, [], { firstParagraph: true })),
    ...supportRemarks(kind, { includeDeferrals: true }),
    ...(kind.typeParameter ? [`/// <typeparam name="${kind.typeParameter}">The model's bound value type.</typeparam>`] : []),
    ...obsolete("", kind.deprecation),
    ...(kind.experimental ? [`[global::System.Diagnostics.CodeAnalysis.Experimental(${csString(kind.experimental)})]`] : []),
    `public sealed partial class ${kind.name}${kind.typeParameter ? `<${kind.typeParameter}>` : ""} : ${baseClause(kind)}`,
    "{",
  ];
  const members = [];
  if (kind.base === "MdComponentBase" && kind.mode !== "registration-only") {
    members.push([
      ...summary("    ", [para("Attributes that match no parameter, forwarded to the Core element.")]),
      `    [global::Microsoft.AspNetCore.Components.Parameter(CaptureUnmatchedValues = true)] public global::System.Collections.Generic.IReadOnlyDictionary<string, object>? ${UNMATCHED_PARAMETER} { get; set; }`,
    ]);
  }
  for (const property of kind.properties) {
    if (!property.parameter) continue;
    const init = property.initializer === null ? "" : ` = ${property.initializer};`;
    members.push([
      ...summary("    ", docsOr(property.docs, `Maps the Core property \`${property.core}\` of \`${kind.tag}\`.`, propertyNotes(property))),
      ...obsolete("    ", property.deprecation),
      `    ${PARAMETER} public ${property.mapped.csharp} ${property.parameter} { get; set; }${init}`,
    ]);
  }
  if (kind.collection) {
    const { dataType, dataParameter, key } = kind.collection;
    members.push([
      ...summary("    ", [para(`The keyed children in display order. Assign a unique \`${key}\` to each item. Use this collection to reorder retained children.`)]),
      `    ${PARAMETER} public global::System.Collections.Generic.IReadOnlyList<${QUALIFIED}.${dataType}>? ${dataParameter} { get; set; }`,
    ]);
  }
  for (const slot of kind.slots) {
    members.push([
      ...summary("    ", docsOr(slot.docs, `Text content for the \`${slot.core}\` slot of \`${kind.tag}\`.`)),
      ...obsolete("    ", slot.deprecation),
      `    ${PARAMETER} public ${SLOT_TYPE} ${slot.parameter} { get; set; }`,
    ]);
  }
  for (const event of kind.events) {
    const typeArgument = event.args ? `<${QUALIFIED}.${event.args}>` : "";
    members.push([
      ...summary("    ", docsOr(event.docs, `Raised for the Core event \`${event.core}\` of \`${kind.tag}\`.`)),
      ...obsolete("    ", event.deprecation),
      `    ${PARAMETER} public global::Microsoft.AspNetCore.Components.EventCallback${typeArgument} ${event.callback} { get; set; }`,
    ]);
  }
  if (kind.mode !== "registration-only") members.push(...immutableMembers(kind));
  members.push(...kind.methods.map(methodMembers));
  if (kind.request) members.push(...prerenderMembers(kind));
  else if (kind.mode === "shell") members.push([`    internal override string InteractiveOnlyTag => ${csString(kind.tag)};`]);
  members.push(...presentationMembers(kind));
  for (const enumType of kind.enums) members.push(...literalMembers(enumType));
  lines.push(members.map((member) => member.join("\n")).join("\n\n"), "}");

  for (const enumType of kind.enums) {
    lines.push(
      "",
      ...summary("", [para(`The values Core accepts for the property \`${enumType.core}\` of \`${kind.tag}\`.`)]),
      ...supportRemarks(kind),
      `public enum ${enumType.name}`,
      "{",
      enumType.members.map((member) => [...summary("    ", [para(`The Core literal \`${member.literal}\`.`)]), `    ${member.name},`].join("\n")).join("\n\n"),
      "}",
    );
  }
  for (const event of kind.events) {
    if (!event.args) continue;
    lines.push("", ...summary("", [para(`The detail of the Core event \`${event.core}\` of \`${kind.tag}\`.`)]), ...supportRemarks(kind), `public sealed class ${event.args} : global::System.EventArgs`, "{");
    if (event.members.length > 0) {
      lines.push(event.members.map((member) => [
        ...summary("    ", [para(member.core === null ? `The \`${event.core}\` event detail.` : `The \`${member.core}\` member of the \`${event.core}\` event detail.`)]),
        `    public required ${member.csharp} ${member.name} { get; init; }`,
      ].join("\n")).join("\n\n"));
    }
    lines.push("}");
  }
  lines.push("");
  return lines.join("\n");
}

// A record member's summary line, citing the component parameter it copies with a cref.
function requestMemberDoc(kind, member) {
  const type = kind.typeParameter ? `${kind.name}{${kind.typeParameter}}` : kind.name;
  const cref = `<see cref="${QUALIFIED}.${type}.${member.name}"/>`;
  let text;
  if (member.bound) text = `The bound <c>Value</c> as ${inline(`\`${kind.name}\``)} shows it.`;
  else if (member.slot === undefined) text = `The ${cref} parameter.`;
  else text = `The ${cref} parameter: the ${member.slot === "" ? "default slot" : inline(`\`${member.slot}\` slot`)}.`;
  return `    /// <summary>${text}</summary>`;
}

/** The kind's prerender request record (Story 1.9, AD-12) in the Awc.Blazor.Prerendering namespace. */
export function emitPrerenderRequest(kind) {
  const members = [[
    ...summary("    ", [para(`The Core tag, \`${kind.tag}\`.`)]),
    `    public override string Tag => ${csString(kind.tag)};`,
  ]];
  for (const member of kind.request.members) {
    const init = member.initializer === null || member.initializer === undefined ? "" : ` = ${member.initializer};`;
    members.push([
      requestMemberDoc(kind, member),
      ...obsolete("    ", member.deprecation),
      `    public ${member.csharp} ${member.name} { get; init; }${init}`,
    ]);
  }
  return [
    `// <auto-generated> Do not edit. Regenerate with \`${COMMAND}\`. </auto-generated>`,
    "#nullable enable",
    `namespace ${PRERENDERING_NAMESPACE};`,
    "",
    ...summary("", [para(`The prerender request of \`${kind.name}\` (\`${kind.tag}\`): its values when its prerender pass calls the port.`)]),
    ...supportRemarks(kind),
    `public sealed record ${kind.request.name} : ${PRERENDERING}.${REQUEST_BASE}`,
    "{",
    members.map((member) => member.join("\n")).join("\n\n"),
    "}",
    "",
  ].join("\n");
}

function key(name) {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name) ? name : JSON.stringify(name);
}

export function emitMetadataTable(kinds) {
  const lines = [
    `// Do not edit. Generated from metadata/awc-components.json and generator/overrides/; regenerate with \`${COMMAND}\`.`,
    "// Data only: per tag, the ownership mode, the binding, each property's ownership class, the Core value null stands",
    "// for on each enum property that has one, each event's class (or deferred), each slot's parameter, and the class,",
    "// attribute, and inline declaration names the Library script never writes on the Core element (a trailing * marks a prefix).",
    `export const coreComponentTags = ${JSON.stringify(kinds.map(kind => kind.tag))} as const;`,
    "export const metadata = {",
  ];
  for (const kind of kinds) {
    lines.push(`  ${key(kind.tag)}: {`);
    lines.push(`    mode: ${JSON.stringify(kind.mode)},`);
    if (kind.parent) lines.push(`    parent: ${JSON.stringify(kind.parent)},`);
    if (kind.discovery) lines.push(`    discovery: ${JSON.stringify(kind.discovery)},`);
    if (kind.experimental) lines.push("    experimental: true,");
    lines.push(kind.binding
      ? `    binding: { property: ${JSON.stringify(kind.binding.property)}, event: ${JSON.stringify(kind.binding.event)}, wire: ${JSON.stringify(kind.binding.wire)} },`
      : "    binding: null,");
    lines.push("    properties: {");
    for (const property of kind.properties) lines.push(`      ${key(property.core)}: ${JSON.stringify(property.class)},`);
    lines.push("    },", "    falsy: {");
    for (const enumType of kind.enums) {
      if (enumType.falsy !== undefined) lines.push(`      ${key(enumType.core)}: ${JSON.stringify(enumType.falsy)},`);
    }
    lines.push("    },", "    events: {");
    for (const event of kind.eventTable) {
      if (event.deferred) {
        lines.push(`      ${key(event.core)}: { deferred: true },`);
        continue;
      }
      const fields = [`class: ${JSON.stringify(event.class)}`];
      if (event.frequency) fields.push(`frequency: ${JSON.stringify(event.frequency)}`);
      fields.push(`bubbles: ${event.bubbles}`, `composed: ${event.composed}`, `cancel: ${JSON.stringify(event.cancel)}`);
      lines.push(`      ${key(event.core)}: { ${fields.join(", ")} },`);
    }
    lines.push("    },", "    slots: {");
    for (const slot of kind.slots) lines.push(`      ${key(slot.core)}: ${JSON.stringify(slot.parameter)},`);
    lines.push("    },", "    reserved: {");
    lines.push(`      classes: [${kind.reserved.classes.map((name) => JSON.stringify(name)).join(", ")}],`);
    lines.push(`      attributes: [${kind.reserved.attributes.map((name) => JSON.stringify(name)).join(", ")}],`);
    lines.push(`      declarations: [${kind.reserved.declarations.map((name) => JSON.stringify(name)).join(", ")}],`);
    lines.push("    },", "  },");
  }
  lines.push("} as const;", "");
  return lines.join("\n");
}

/** Every generated file as [path relative to packages/blazor, content], in metadata order. */
export const SSR_METADATA_TABLE = "src/Awc.Blazor.Ssr/node/catalog-metadata.generated.json";

/** Server and browser projections share the same audited Core property inventory. */
export function emitSsrMetadata(kinds, components) {
  const source = new Map(components.map(component => [component.tag, component]));
  const result = {};
  for (const kind of kinds) {
    const props = new Map(source.get(kind.tag).props.map(prop => [prop.name, prop]));
    result[kind.tag] = {
      mode: kind.mode,
      ...(kind.parent ? { parent: kind.parent } : {}),
      binding: kind.binding ? { property: kind.binding.property, wire: kind.binding.wire } : null,
      properties: Object.fromEntries(kind.properties.map(property => {
        const prop = props.get(property.core);
        const enumeration = kind.enums.find(item => item.core === property.core);
        // The mapped model excludes deferred literals and distinguishes literal
        // false from the wider boolean metadata emitted by Stencil.
        const values = enumeration ? [
          ...enumeration.members.map(member => ({ type: "string", value: member.literal })),
          ...(enumeration.falsy === undefined ? [] : [{
            type: typeof enumeration.falsy, value: String(enumeration.falsy),
          }]),
        ] : prop.values;
        return [property.core, { class: property.class, attribute: prop.attribute,
          type: prop.type, nullable: prop.nullable, values }];
      })),
      falsy: Object.fromEntries(kind.enums.filter(item => item.falsy !== undefined).map(item => [item.core, item.falsy])),
      slots: Object.fromEntries(kind.slots.map(slot => [slot.core, slot.parameter])),
      reserved: kind.reserved,
    };
  }
  return JSON.stringify(result, null, 2) + "\n";
}

export function emitAll(kinds, components) {
  return [
    ...kinds.flatMap((kind) => [
      [`${GENERATED_DIRECTORY}/${kind.name}.g.cs`, emitComponent(kind)],
      ...(kind.request ? [[`${GENERATED_DIRECTORY}/${kind.request.name}.g.cs`, emitPrerenderRequest(kind)]] : []),
    ]),
    [METADATA_TABLE, emitMetadataTable(kinds)],
    [SSR_METADATA_TABLE, emitSsrMetadata(kinds, components)],
  ];
}
