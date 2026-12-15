// Validates the emitted kinds against the metadata (every member mapped,
// classified, or deferred) and builds the model the emitters read. Problems are
// generator diagnostics, cited by name and formatted from the registry entry
// (loadRegistry), or tool errors without an ID. Node built-ins only.
import { readFileSync } from "node:fs";
import { componentName, eventStem, hostClass, initializer, mapEventDetail, mapPropertyType, overrideType, parseLiteral, pascal, wireType } from "./types.mjs";

const zoomCharts = new Set(["awc-area-chart", "awc-bar-chart", "awc-line-chart"]);
const chartData = {
  "awc-sparkline": ["data", "MdChartDataPoint[]", "double?", "WriteSeries"],
  "awc-area-chart": ["series", "MdChartSeries[]", "global::Awc.Blazor.Components.MdChartSeries", "WriteCategorySeries"],
  "awc-bar-chart": ["series", "MdChartSeries[]", "global::Awc.Blazor.Components.MdChartSeries", "WriteCategorySeries"],
  "awc-line-chart": ["series", "MdChartXYSeries[]", "global::Awc.Blazor.Components.MdLineChartSeries", "WriteLineSeries"],
  "awc-pie-chart": ["data", "MdPieDatum[]", "global::Awc.Blazor.Components.MdPieDatum", "WritePieData"],
};

function chartDataType(tag, prop) {
  const shape = Object.hasOwn(chartData, tag) ? chartData[tag] : undefined;
  if (!shape || prop.name !== shape[0] || prop.attribute !== null) return;
  const categoryAlias = shape[1] === "MdChartSeries[]" &&
    prop.original === "MdChartSeriesData[]" && prop.type === "MdChartSeries[]";
  if (prop.original !== shape[1] && !categoryAlias) return;
  return { kind: "chart-series", nullable: false, csharp: `global::System.Collections.Generic.IReadOnlyList<${shape[2]}>`,
    writer: shape[3] };
}

export const DIAGNOSTIC_NAMES = [
  "UnmappedMember",
  "MissingOwnershipClass",
  "IncompleteEventClass",
  "UnknownOverrideMember",
  "InvalidOwnershipMode",
  "NameCollision",
  "BindingMismatch",
];

// Part of the generator (not an input): base members and hand-written types a
// generated name must not take. ReservedNamesTests keeps it true by reflection.
const reserved = JSON.parse(readFileSync(new URL("./reserved-names.json", import.meta.url), "utf8"));
export const INHERITED_MEMBERS = {
  MdComponentBase: new Set(reserved.inheritedMembers.MdComponentBase),
  MdInputBase: new Set(reserved.inheritedMembers.MdInputBase),
  AwcPrerenderRequest: new Set(reserved.inheritedMembers.AwcPrerenderRequest),
};
export const HAND_WRITTEN_TYPES = new Set(reserved.handWrittenTypes);
// Members the generator declares besides parameters.
export const UNMATCHED_PARAMETER = "AdditionalAttributes";
export const IMMUTABLE_FIELD = "ImmutableParameterNames";
export const LITERAL_METHOD = "ToCoreLiteral";
// Story 1.9 (AD-12): each kind's prerender request record, {Name}PrerenderRequest, derives from
// REQUEST_BASE; its bound member is named like InputBase's Value parameter, and an MdInputBase
// kind declares PRERENDER_VALUE_METHOD for its hand-written partial.
export const REQUEST_BASE = "AwcPrerenderRequest";
export const REQUEST_SUFFIX = "PrerenderRequest";
export const BOUND_MEMBER = "Value";
export const PRERENDER_VALUE_METHOD = "PrerenderValue";
export const PRESENTATION_PROPERTIES_METHOD = "WritePresentationProperties";
export const PRESENTATION_SLOTS_METHOD = "WritePresentationSlots";
// The C# type of every slot parameter and of its prerender request member.
export const SLOT_TYPE = "string?";

// The bound member's initializer when Core's default is not a literal: none for a nullable or
// value type, `default!` for a non-nullable reference type (the builder always assigns it).
function boundDefault(mapped) {
  return mapped.nullable || ["bool", "int", "long", "double", "enum"].includes(mapped.kind) ? null : "default!";
}

// AD-5 (Story 1.16): the names the Library script never writes on a kind's Core
// element. Classes follow Core's own rule, reserved() in
// packages/core/ssr/classes-internal.mjs. Attributes are every metadata prop
// attribute in metadata order, then Core-owned host attributes from the override,
// Stencil's hydration annotations, `slot`, the
// Library's data-awc-* namespace, and inline handlers. Declarations are the
// inline declarations Core writes on its host, hand-listed in the override
// (hostDeclarations). A trailing * marks a prefix.
function reservedNames(component, override) {
  const attributes = [];
  for (const prop of component.props) {
    const name = typeof prop.attribute === "string" ? prop.attribute.toLowerCase() : "";
    if (name !== "" && !attributes.includes(name)) attributes.push(name);
  }
  for (const name of [...override.hostAttributes, "s-id", "c-id", "slot", "data-awc-*", "on*"]) if (!attributes.includes(name)) attributes.push(name);
  return { classes: ["hydrated", hostClass(component.tag), `${hostClass(component.tag)}--*`, "sc-awc-*"], attributes, declarations: [...override.hostDeclarations] };
}

// The bracketed remedy of UnmappedMember names only what each kind of member accepts.
const REMEDY = {
  property: "give it a type with a reason, a class without a parameter (core-owned, parent-owned, or collection), or defer it",
  event: "give it a detail type with a reason, or defer it",
  slot: "give it a parameter, or defer it",
  method: "defer it; generated methods arrive in Story 4.2",
};

function format(template, args) {
  return template.replace(/\{([^{}]+)\}/g, (match, name) => (Object.hasOwn(args, name) ? String(args[name]) : match));
}

class Problems {
  constructor(registry) {
    this.list = [];
    this.byName = new Map(registry.filter((entry) => entry.unit === "generator").map((entry) => [entry.name, entry]));
    for (const name of DIAGNOSTIC_NAMES) {
      if (!this.byName.has(name)) this.tool(`diagnostics.json has no generator diagnostic named ${name}; add it, then run generate:diagnostics`);
    }
  }

  report(name, args, detail) {
    const entry = this.byName.get(name);
    if (!entry) return;
    const text = `${entry.id}: ${format(entry.message, args)}${detail ? ` [${detail}]` : ""}`;
    this.list.push({ id: entry.id, name, args, detail, text });
  }

  tool(text) {
    this.list.push({ id: null, name: null, args: {}, detail: null, text });
  }
}

function memberLabel(tag, name) {
  return `${tag}.${name === "" ? "(default slot)" : name}`;
}

function deprecationOf(member) {
  return typeof member.deprecation === "string" ? member.deprecation : null;
}

function checkMode(component, override, context) {
  const { problems, byTag } = context;
  const { tag } = component;
  const report = (detail) => problems.report("InvalidOwnershipMode", { tag }, detail);
  const modes = ["shell", "registration-only", "razor"];
  if (!modes.includes(override.mode)) report(`unknown mode "${override.mode}"; use one of ${modes.join(", ")}`);
  else if (override.mode === "razor") report("razor is not assigned until the re-qualification spike passes");
  if (override.discovery === "direct" && override.mode !== "registration-only") report("discovery direct requires mode registration-only");
  if (override.mode === "shell" && (override.parent !== undefined || override.discovery !== undefined)) {
    report("a shell kind declares no parent or discovery");
  }
  if (override.mode === "registration-only" && !override.parent) report("registration-only requires a parent");
  if (override.parent !== undefined) {
    const subComponentOf = component.subComponentOf ?? null;
    if (override.parent === tag) report("a kind cannot be its own parent");
    else if (!byTag.has(override.parent)) problems.report("UnknownOverrideMember", { member: override.parent }, `the parent of ${tag}`);
    else if (override.parent !== subComponentOf) report(`parent ${override.parent} is not the metadata subComponentOf (${subComponentOf ?? "none"})`);
  }
  if (override.mode === "registration-only" && (override.base !== "MdComponentBase" || override.immutable.length > 0)) {
    report("registration-only kinds have no binding or immutable parameters");
  }
}

function buildKind(component, override, context) {
  const { problems, bindings } = context;
  const { tag } = component;
  const name = componentName(tag);
  const report = (diagnostic, args, detail) => problems.report(diagnostic, args, detail);
  const member = (core) => memberLabel(tag, core);
  const unmapped = (kind, core, why) => report("UnmappedMember", { member: member(core) }, `${why}; ${REMEDY[kind]}`);

  checkMode(component, override, context);
  if (!override.prerender && override.mode !== "shell") {
    const parent = override.parent && context.componentOverrides.get(override.parent);
    if (override.mode !== "registration-only" || (parent?.mode !== "shell" && parent?.mode !== "registration-only")) {
      problems.tool(`${tag}: disabling prerender requires a Shell-hosted component or its registration-only child`);
    }
  }

  let collection = null;
  if (override.collection) {
    const { child, dataParameter, key } = override.collection;
    const childOverride = context.componentOverrides.get(child);
    const dataType = `${componentName(child)}Data`;
    if (override.mode !== "shell" || childOverride?.mode !== "registration-only" ||
        childOverride.parent !== tag || childOverride.discovery !== "direct") {
      problems.tool(`${tag}: collection.child must be a direct registration-only child of the shell`);
    } else if (!HAND_WRITTEN_TYPES.has(dataType)) {
      problems.tool(`${tag}: collection needs the declared ${dataType} data type`);
    } else {
      collection = { child, dataParameter, key, dataType };
    }
  }

  // Stale override entries.
  const known = {
    properties: new Set(component.props.map((prop) => prop.name)),
    events: new Set(component.events.map((event) => event.name)),
    slots: new Set(component.slots.map((slot) => slot.name)),
    methods: new Set(component.methods.map((method) => method.name)),
  };
  for (const section of Object.keys(known)) {
    for (const key of override[section].keys()) {
      if (!known[section].has(key)) report("UnknownOverrideMember", { member: member(key) }, `${section} entry`);
    }
  }
  for (const core of override.immutable) {
    if (!known.properties.has(core)) report("UnknownOverrideMember", { member: member(core) }, "immutable entry");
  }

  // Properties (AD-24 classes) in metadata order.
  const properties = [];
  const enums = [];
  const deferred = [];
  const bound = [];
  for (const prop of component.props) {
    const entry = override.properties.get(prop.name);
    const label = member(prop.name);
    if (entry && Object.hasOwn(entry, "deferred")) {
      deferred.push({ kind: "property", core: prop.name, reason: entry.deferred });
      continue;
    }
    let propertyClass = entry?.class;
    if (!propertyClass) {
      if (prop.mutable === true) {
        report("MissingOwnershipClass", { member: label });
        continue;
      }
      propertyClass = "consumer";
    }
    const parameter = propertyClass === "consumer" || (propertyClass === "semantic" && entry?.parameter !== false);
    if (propertyClass === "bound") bound.push(prop.name);
    if (!parameter && propertyClass !== "bound") {
      properties.push({ core: prop.name, class: propertyClass, parameter: null });
      continue;
    }
    const enumName = `${name}${pascal(prop.name)}`;
    // The JS-only Intl object is serialized through a dedicated MdMeter scalar writer.
    const mapped = tag === "awc-meter" && prop.name === "formatOptions" &&
      prop.original === "Intl.NumberFormatOptions" && prop.attribute === null && prop.nullable
      ? { kind: "meter-format-options", nullable: true, csharp: "global::Awc.Blazor.Components.MdMeterFormatOptions?" }
      : chartDataType(tag, prop) ?? (entry?.type ? overrideType(entry.type) : mapPropertyType(prop, enumName));
    if (mapped.error) {
      unmapped("property", prop.name, mapped.error);
      continue;
    }
    if (entry?.deferredLiterals) {
      const literals = Object.keys(entry.deferredLiterals);
      if (mapped.kind !== "enum" || literals.some(literal => !mapped.members.some(member => member.literal === literal))) {
        unmapped("property", prop.name, "deferredLiterals must name existing Core enum literals");
        continue;
      }
      mapped.members = mapped.members.filter(member => !Object.hasOwn(entry.deferredLiterals, member.literal));
      if (mapped.members.length === 0) {
        unmapped("property", prop.name, "defer the property when all enum literals are deferred");
        continue;
      }
    }
    // A bound enum is the component's TValue, so its enum is emitted too.
    if (mapped.kind === "enum") enums.push({ name: enumName, core: prop.name, members: mapped.members, falsy: mapped.falsy });
    if (propertyClass === "bound") {
      // The prerender request's bound member defaults to Core's literal default, like a parameter.
      // CreatePrerenderRequest always assigns it, so a non-literal default (such as
      // awc-multi-select's this.unsetValue) is left to C#: no initializer, or `default!` for a
      // non-nullable reference type. A literal that does not fit the type is still unmapped.
      const nonLiteral = ["none", "other"].includes(parseLiteral(prop.default).kind);
      const boundInit = nonLiteral ? { value: boundDefault(mapped) } : initializer(prop.default, mapped, context.csString);
      if (boundInit.error) unmapped("property", prop.name, boundInit.error);
      properties.push({
        core: prop.name,
        class: propertyClass,
        parameter: null,
        mapped,
        initializer: boundInit.value ?? null,
        deprecation: deprecationOf(prop),
      });
      continue;
    }
    const init = mapped.kind === "chart-series" && prop.default === "[]" ? { value: "[]" } : initializer(entry && Object.hasOwn(entry, "default") ? entry.default : prop.default, mapped, context.csString);
    if (init.error) {
      unmapped("property", prop.name, init.error);
      continue;
    }
    properties.push({
      core: prop.name,
      class: propertyClass,
      parameter: entry?.name ?? pascal(prop.name),
      mapped,
      initializer: init.value,
      docs: entry?.docs ?? prop.docs,
      deferredLiterals: entry?.deferredLiterals,
      deprecation: deprecationOf(prop),
    });
  }
  for (const core of override.immutable) {
    const property = properties.find((each) => each.core === core);
    if ((property && !property.parameter) || deferred.some((each) => each.kind === "property" && each.core === core)) {
      problems.tool(`${tag}: immutable entry "${core}" has no generated parameter, so it cannot be immutable`);
    }
  }

  // Events in metadata order. `table` keeps deferred events for the metadata table.
  const events = [];
  const eventTable = [];
  for (const event of component.events) {
    const entry = override.events.get(event.name);
    const label = member(event.name);
    if (entry && Object.hasOwn(entry, "deferred")) {
      deferred.push({ kind: "event", core: event.name, reason: entry.deferred });
      eventTable.push({ core: event.name, deferred: true });
      continue;
    }
    const missing = [];
    if (!entry?.class) missing.push("class");
    if (entry?.class === "notification" && !entry.frequency) missing.push("frequency");
    if (event.cancelable === true && !entry?.cancel) missing.push("cancel");
    if (missing.length > 0) report("IncompleteEventClass", { member: label }, `missing ${missing.join(", ")}`);
    const route = {
      core: event.name,
      class: entry?.class,
      frequency: entry?.frequency,
      cancel: entry?.cancel ?? "none",
      bubbles: event.bubbles === true,
      composed: event.composed === true,
    };
    if (entry?.parameter === false) {
      if (missing.length === 0) eventTable.push(route);
      continue;
    }
    const payload = !entry?.detail || entry.detail.trimStart().startsWith("{")
      ? mapEventDetail(entry?.detail ?? event.detail)
      : { members: [{ name: "Value", core: null, csharp: entry.detail }] };
    if (payload.error) unmapped("event", event.name, payload.error);
    if (missing.length > 0 || payload.error) continue;
    if (entry.parameterless && (event.detail !== "void" || payload.members.length > 0)) {
      problems.tool(`${tag}: events.${event.name}: a parameterless callback requires a void Core event`);
      continue;
    }
    const modelled = {
      ...route,
      callback: entry.callback ?? `On${pascal(event.name)}`,
      args: entry.parameterless ? null : `${name}${eventStem(event.name)}EventArgs`,
      members: payload.members,
      docs: entry.docs ?? event.docs,
      deprecation: deprecationOf(event),
    };
    events.push(modelled);
    eventTable.push(modelled);
  }

  // Slots and methods: every one needs { parameter } or { deferred }.
  const slots = [];
  for (const slot of component.slots) {
    const entry = override.slots.get(slot.name);
    if (!entry) unmapped("slot", slot.name, "slot without an override");
    else if (Object.hasOwn(entry, "deferred")) deferred.push({ kind: "slot", core: slot.name, reason: entry.deferred });
    else slots.push({ core: slot.name, parameter: entry.parameter, docs: slot.docs, deprecation: deprecationOf(slot) });
  }
  const presentation = (Object.hasOwn(chartData, tag) || ["awc-organization-chart", "awc-dialog", "awc-side-sheet", "awc-bottom-sheet", "awc-sparkline", "awc-snackbar", "awc-table", "awc-table-container", "awc-tooltip", "awc-menu", "awc-fab-menu", "awc-navigation-bar", "awc-navigation-rail", "awc-breadcrumbs", "awc-stepper", "awc-tabs", "awc-app-bar", "awc-list", "awc-card", "awc-toolbar", "awc-accordion", "awc-time-picker", "awc-color-picker", "awc-transfer-list", "awc-radio", "awc-text-field", "awc-checkbox", "awc-chip", "awc-avatar", "awc-badge", "awc-divider", "awc-loading-indicator", "awc-meter", "awc-progress-indicator", "awc-skeleton", "awc-status-dot", "awc-autocomplete", "awc-date-picker", "awc-search", "awc-otp-field", "awc-number-field", "awc-slider", "awc-rating", "awc-switch", "awc-select", "awc-multi-select", "awc-button", "awc-fab", "awc-icon-button", "awc-split-button", "awc-button-group", "awc-segmented-button-set"].includes(tag)) ? {
    properties: properties.filter((property) => property.parameter !== null &&
      (property.class === "consumer" || property.class === "semantic")),
    slots,
  } : null;
  for (const property of presentation?.properties ?? []) {
    if (["object", "string[]"].includes(property.mapped.kind)) unmapped("property", property.core, "the interactive projection needs a supported property writer");
  }
  const methods = [];
  for (const method of component.methods) {
    const entry = override.methods.get(method.name);
    if (!entry) {
      unmapped("method", method.name, "method without an override");
      continue;
    }
    if (Object.hasOwn(entry, "deferred")) {
      deferred.push({ kind: "method", core: method.name, reason: entry.deferred });
      continue;
    }
    if (!Object.hasOwn(chartData, tag) && !["awc-sparkline", "awc-tooltip", "awc-fab-menu", "awc-time-picker", "awc-radio", "awc-text-field", "awc-select", "awc-autocomplete", "awc-date-picker", "awc-search", "awc-otp-field", "awc-rating", "awc-number-field"].includes(tag)) {
      problems.tool(`${tag}: methods.${method.name}: the component has no method transport; defer it`);
      continue;
    }
    const result = { "Promise<void>": "void", "Promise<boolean>": "bool" }[method.returns?.type];
    const args = method.parameters ?? [];
    const acceptsMessage = args.length === 1 && args[0].name === "message" &&
      args[0].type === "string" && !args[0].optional;
    const acceptsZoomRange = zoomCharts.has(tag) && method.name === "setZoom" && args.length === 2 &&
      args.every((arg, index) => arg.name === ["startIndex", "endIndex"][index] &&
        arg.type === "number" && !arg.optional);
    if (!result || (args.length > 0 && ((!acceptsMessage && !acceptsZoomRange) || result !== "void"))) {
      unmapped("method", method.name, "the method transport requires a supported result type and validated arguments");
      continue;
    }
    methods.push({ core: method.name, name: entry.name, result, acceptsMessage, acceptsZoomRange,
      docs: method.docs, deprecation: deprecationOf(method) });
  }

  // Binding (one table, AD-3), base, and value events: an MdInputBase kind has exactly
  // one bound property and one value event, both from its binding.json entry; any
  // other kind has neither and no binding.json entry.
  let binding = null;
  let valueType = null;
  const mismatch = (detail) => report("BindingMismatch", { tag }, detail);
  const valueEvents = eventTable.filter((event) => event.class === "value").map((event) => event.core);
  if (bindings === null) {
    // binding.json is missing or has a schema problem, already reported; nothing to compare against.
  } else if (override.base === "MdInputBase" || tag === "awc-tabs") {
    const table = bindings.get(tag);
    if (!table) {
      mismatch("no generator/overrides/binding.json entry");
    } else if (bound.length !== 1) {
      mismatch(bound.length === 0 ? `no bound property; binding.json names ${table.property}` : `bound properties ${bound.join(", ")}`);
    } else if (bound[0] !== table.property) {
      mismatch(`bound property ${bound[0]} is not the binding.json property ${table.property}`);
    } else {
      const event = override.events.get(table.event);
      if (known.events.has(table.event) && event?.class && event.class !== "value") {
        mismatch(`binding event ${table.event} has class ${event.class}, not value`);
      } else if (known.events.has(table.event) && event && Object.hasOwn(event, "deferred")) {
        mismatch(`binding event ${table.event} is deferred`);
      }
      const property = properties.find((each) => each.core === table.property);
      if (property?.mapped) {
        const wire = wireType(property.mapped);
        if (!wire) mismatch(`bound property ${table.property} has no wire type`);
        else {
          binding = { property: table.property, event: table.event, wire };
          // The array model uses a non-nullable type argument; Core's request can still start at null.
          valueType = wire === "string-array" ? "string[]" : property.mapped.csharp;
        }
      }
    }
    if (valueEvents.length > 1) mismatch(`value-class events ${valueEvents.join(", ")}; an MdInputBase kind has exactly one`);
  } else {
    if (bindings.has(tag)) mismatch(`binding.json has an entry, but the base is ${override.base}`);
    if (bound.length > 0) mismatch(`bound property ${bound.join(", ")} on an ${override.base} kind`);
    if (valueEvents.length > 0) mismatch(`value-class events ${valueEvents.join(", ")} on an ${override.base} kind`);
  }

  if (override.typeParameter && (override.base !== "MdInputBase" || !["string", "number"].includes(binding?.wire))) {
    mismatch("a generic value type requires an MdInputBase kind with a string or number wire value");
  }

  // Names (AD-3, AD-4): slot parameters never equal a Core property name; no two
  // generated members share a name; nothing hides a base member.
  const inherited = INHERITED_MEMBERS[override.base];
  const corePascal = new Set(component.props.map((prop) => pascal(prop.name)));
  const taken = new Map([[IMMUTABLE_FIELD, "the immutable parameter list"]]);
  if (override.base === "MdComponentBase" && override.mode !== "registration-only") {
    taken.set(UNMATCHED_PARAMETER, "the CaptureUnmatchedValues parameter");
  }
  if (override.mode === "registration-only") taken.set("Key", "the registration key");
  if (["awc-select", "awc-multi-select"].includes(tag)) taken.set("ChildContent", "the Razor option registrations");
  if (tag === "awc-accordion") taken.set("ChildContent", "the Razor accordion item registrations");
  if (tag === "awc-stepper") taken.set("ChildContent", "the Razor step registrations");
  if (tag === "awc-segmented-button-set") taken.set("ChildContent", "the Razor segment registrations");
  if (tag === "awc-segmented-button") taken.set("AriaLabel", "the wrapper's accessible name");
  if (enums.length > 0) taken.set(LITERAL_METHOD, "the enum literal mapping");
  for (const [memberName, source] of Object.entries(reserved.partialMembers?.[name] ?? {})) taken.set(memberName, source);
  if (override.prerender && override.base === "MdInputBase") taken.set(PRERENDER_VALUE_METHOD, "the prerender value hook");
  if (presentation) {
    taken.set(PRESENTATION_PROPERTIES_METHOD, "the generated presentation property projection");
    taken.set(PRESENTATION_SLOTS_METHOD, "the generated presentation slot projection");
  }
  // Names already reported here are not reported again for the prerender request.
  const collided = new Set();
  const collide = (memberName, detail) => {
    collided.add(memberName);
    report("NameCollision", { component: name, parameter: memberName }, detail);
  };
  const claim = (memberName, source) => {
    if (inherited.has(memberName)) collide(memberName, `${source} hides a member of ${override.base}`);
    else if (memberName === name) collide(memberName, `${source} has the component's own name`);
    else if (taken.has(memberName)) collide(memberName, `${source} and ${taken.get(memberName)}`);
    else taken.set(memberName, source);
  };
  if (collection) claim(collection.dataParameter, "the typed child collection");
  for (const property of properties) if (property.parameter) claim(property.parameter, `property ${property.core}`);
  for (const slot of slots) {
    if (corePascal.has(slot.parameter)) collide(slot.parameter, `slot ${slot.core} equals a Core property name`);
    else claim(slot.parameter, `slot ${slot.core}`);
  }
  for (const event of events) claim(event.callback, `event ${event.core}`);
  for (const method of methods) claim(method.name, `method ${method.core}`);
  for (const enumType of enums) {
    const seen = new Set();
    for (const value of enumType.members) {
      if (seen.has(value.name)) report("NameCollision", { component: enumType.name, parameter: value.name }, `two literals of ${enumType.core}`);
      seen.add(value.name);
    }
  }
  for (const event of events) {
    const seen = new Set();
    for (const value of event.members) {
      if (seen.has(value.name)) report("NameCollision", { component: event.args, parameter: value.name }, `two members of the ${event.core} detail`);
      seen.add(value.name);
    }
  }

  // The prerender request record (Story 1.9, AD-12): the bound value, then each Core-member
  // parameter, then each slot parameter, in metadata order, each with its parameter's name,
  // type, default, and deprecation. Events and classes without a parameter are left out. A
  // member must not hide an AwcPrerenderRequest member or take the record's own name.
  const request = override.prerender ? { name: `${name}${REQUEST_SUFFIX}`, members: [] } : null;
  if (request) {
    for (const property of properties) {
      if (property.class !== "bound") continue;
      request.members.push({ name: BOUND_MEMBER, bound: true, source: `the bound property ${property.core}`, csharp: property.mapped.csharp, initializer: property.initializer, deprecation: property.deprecation });
    }
    for (const property of properties) {
      if (!property.parameter) continue;
      request.members.push({ name: property.parameter, bound: false, source: `property ${property.core}`, csharp: property.mapped.csharp, initializer: property.initializer, deprecation: property.deprecation });
    }
    for (const slot of slots) {
      request.members.push({ name: slot.parameter, bound: false, slot: slot.core, source: `slot ${slot.core}`, csharp: SLOT_TYPE, initializer: null, deprecation: slot.deprecation });
    }
    if (tag === "awc-tab") {
      request.members.push({ name: "PanelText", bound: false, source: "the wrapper's plain text panel", csharp: "string", initializer: context.csString(""), deprecation: null });
    }
    if (tag === "awc-checkbox") {
      request.members.push({ name: "Label", bound: false, source: "the wrapper label", csharp: "string?", initializer: null });
      if (taken.has("Label")) report("NameCollision", { component: name, parameter: "Label" },
        "conflicts with the checkbox wrapper label");
    }
    for (const member of request.members) {
      if (collided.has(member.name)) continue;
      const collision = (detail) => report("NameCollision", { component: request.name, parameter: member.name }, detail);
      if (INHERITED_MEMBERS[REQUEST_BASE].has(member.name)) collision(`${member.source} hides a member of ${REQUEST_BASE}`);
      else if (member.name === request.name) collision(`${member.source} has the prerender request's own name`);
    }
  }

  const immutable = override.immutable
    .map((core) => properties.find((each) => each.core === core))
    .filter((property) => property?.parameter)
    .map((property) => property.parameter);

  return {
    tag,
    name,
    mode: override.mode,
    parent: override.parent,
    discovery: override.discovery,
    ...(collection ? { collection } : {}),
    base: override.base,
    typeParameter: override.typeParameter,
    experimental: override.experimental,
    support: override.support,
    methods,
    valueType,
    binding,
    properties,
    enums,
    events,
    eventTable,
    slots,
    deferred,
    immutable,
    request,
    presentation,
    reserved: reservedNames(component, override),
    docs: override.docs ?? component.docs,
    deprecation: deprecationOf(component),
  };
}

/**
 * Validates and models every emitted kind: only tags with a file under
 * overrides/components/, in metadata order. Kinds that are not emitted are not
 * validated. Returns { problems, kinds }; kinds is empty when problems is not.
 */
export function buildModel({ metadata, overrides, registry, csString }) {
  const problems = new Problems(registry);
  const byTag = new Map(metadata.components.map((component) => [component.tag, component]));

  // The binding table is validated against the metadata in full (null: missing or a schema problem).
  for (const [tag, entry] of overrides.bindings ?? []) {
    const component = byTag.get(tag);
    if (!component) {
      problems.report("UnknownOverrideMember", { member: tag }, "binding.json entry");
      continue;
    }
    if (!component.props.some((prop) => prop.name === entry.property)) {
      problems.report("UnknownOverrideMember", { member: memberLabel(tag, entry.property) }, "binding.json property");
    }
    if (!component.events.some((event) => event.name === entry.event)) {
      problems.report("UnknownOverrideMember", { member: memberLabel(tag, entry.event) }, "binding.json event");
    }
  }
  for (const tag of overrides.components.keys()) {
    if (!byTag.has(tag)) problems.report("UnknownOverrideMember", { member: tag }, `generator/overrides/components/${tag}.json`);
  }

  const context = { problems, bindings: overrides.bindings, componentOverrides: overrides.components, byTag, csString };
  const kinds = metadata.components
    .filter((component) => overrides.components.has(component.tag))
    .map((component) => buildKind(component, overrides.components.get(component.tag), context));

  // Generated type names are unique across every emitted kind and never a hand-written type's.
  // The prerender request records (Awc.Blazor.Prerendering) share the check, so each generated
  // type, and each generated file, has a name of its own. Names are keyed in lowercase, so two that
  // differ only in case (one file on a case-insensitive file system) collide too.
  const types = new Map();
  for (const kind of kinds) {
    const owned = [kind.name, ...kind.enums.map((each) => each.name), ...kind.events.map((each) => each.args).filter(Boolean), kind.request?.name].filter(Boolean);
    for (const type of owned) {
      if (HAND_WRITTEN_TYPES.has(type)) problems.report("NameCollision", { component: kind.name, parameter: type }, "type name is a hand-written type in Awc.Blazor.Components");
      else if (types.has(type.toLowerCase())) problems.report("NameCollision", { component: kind.name, parameter: type }, `type name also generated for ${types.get(type.toLowerCase())}`);
      else types.set(type.toLowerCase(), kind.tag);
    }
  }
  for (const helper of overrides.helpers) {
    if (types.has(helper.name.toLowerCase())) problems.tool(`generator/overrides/helper-components.json: ${helper.name} is a generated component, not a helper`);
  }

  return { problems: problems.list, kinds: problems.list.length > 0 ? [] : kinds };
}
