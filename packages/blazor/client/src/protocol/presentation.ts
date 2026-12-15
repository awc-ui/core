// The `presentation` of a control snapshot, script side (AD-5, AD-22; Story 1.16).
//
// A presentation is the complete consumer metadata of one control, not a
// delta: every snapshot carries all of it, and the reconciler
// (client/src/reconcile.ts) writes only what changed since the last snapshot
// it applied. Metadata members default to empty; scalar binding options default
// when omitted.
//
// - `class`: the consumer class tokens, one string.
// - `style`: CSS declarations, one string.
// - `attributes`: attribute name to string. Names are compared and kept in
//   ASCII lowercase, as an HTML element stores them; `class` and `style` are
//   members of their own and never attributes.
// - `properties`: Core property name to control value (WireValue), for the
//   kind's `consumer` and `semantic` properties only (AD-24); a `bound`
//   property goes through value delivery instead.
// - `events`: the DOM event names forwarded from the Core host (lowercase ASCII
//   letters, never starting with `on`, which names a handler attribute).
//
// - `slots`: generated slot name to plain text, for consumer content.
// - `notifyInput`: whether to send Core input notifications, false by default.
// - `updateOn`: text binding timing, either "input" or "change". If omitted,
//   it defaults to "input".
//
// MEMBERS below is the single closed member table: an unknown member is
// rejected. Later stories add their members to it. protocol/fixtures/presentation.json holds
// the valid and invalid presentations both suites replay.
//
// A rejection is a PresentationError (a TypeError) whose `member` names where
// it failed: "presentation", "presentation.*" for an unknown member, or
// "presentation.<member>". It never carries a value or a consumer name.
import { checkWireValue } from "./codec";
import type { WireValue } from "./messages";

/** The Core property classes a presentation may set (AD-24). */
export const PRESENTATION_PROPERTY_CLASSES = Object.freeze(["consumer", "semantic"] as const);

/** A forwarded event name: lowercase ASCII letters only. */
const EVENT_NAME = /^[a-z]+$/;

/** A presentation outside the schema, which only a Library bug produces. `member` names where it failed. */
export class PresentationError extends TypeError {
  readonly member: string;

  constructor(member: string, problem: string) {
    super(`Invalid presentation: ${member} ${problem}`);
    this.name = "PresentationError";
    this.member = member;
  }
}

export type TextFieldUpdateOn = "input" | "change";

/** A checked presentation: every member present, with defaults applied. */
export interface ButtonPresentation {
  readonly cancelClick: boolean;
  readonly disableEnhancedNavigation: boolean;
}

export interface Presentation {
  readonly class: string;
  readonly style: string;
  readonly attributes: ReadonlyMap<string, string>;
  readonly properties: ReadonlyMap<string, WireValue>;
  readonly events: readonly string[];
  readonly slots: ReadonlyMap<string, string>;
  readonly notifyInput: boolean;
  readonly updateOn: TextFieldUpdateOn;
  readonly checkboxLabel: string;
  readonly button: ButtonPresentation;
  readonly checkboxIndeterminateRevision: number;
}

export type PresentationMember = keyof Presentation;

/** What a presentation is checked against: the kind's generated property classes. */
export interface PresentationKind {
  readonly tag?: string;
  readonly properties: { readonly [name: string]: string };
  readonly slots?: { readonly [name: string]: string };
}

function fail(member: string, problem: string): never {
  throw new PresentationError(member, problem);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function asciiLowercase(text: string): string {
  return text.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());
}

function text(member: string, value: unknown): string {
  return typeof value === "string" ? value : fail(member, "must be a string");
}

function attributes(value: unknown): Map<string, string> {
  const member = "presentation.attributes";
  if (!isRecord(value)) fail(member, "must be an object of attribute names to strings");
  const result = new Map<string, string>();
  for (const name of Object.keys(value)) {
    const item = value[name];
    if (item === undefined) continue;
    const lower = asciiLowercase(name);
    if (lower === "class" || lower === "style") fail(member, "must not carry class or style; they are members of their own");
    if (typeof item !== "string") fail(member, "must map each name to a string");
    if (result.has(lower)) fail(member, "names one attribute twice, ignoring ASCII case");
    result.set(lower, item);
  }
  return result;
}

function properties(value: unknown, kind: PresentationKind): Map<string, WireValue> {
  const member = "presentation.properties";
  if (!isRecord(value)) fail(member, "must be an object of Core property names to values");
  const classes: readonly string[] = PRESENTATION_PROPERTY_CLASSES;
  const result = new Map<string, WireValue>();
  for (const name of Object.keys(value)) {
    const item = value[name];
    if (item === undefined) continue;
    const propertyClass = Object.hasOwn(kind.properties, name) ? kind.properties[name] : undefined;
    if (propertyClass === undefined || !classes.includes(propertyClass)) {
      fail(member, "must name only consumer or semantic properties of the kind");
    }
    let wire: WireValue;
    try {
      wire = checkWireValue(item);
    } catch {
      return fail(member, "must map each property to a control value");
    }
    result.set(name, wire);
  }
  return result;
}

function slots(value: unknown, kind: PresentationKind): Map<string, string> {
  const member = "presentation.slots";
  if (!isRecord(value)) fail(member, "must be an object of slot names to strings");
  const result = new Map<string, string>();
  for (const [name, content] of Object.entries(value)) {
    if (!kind.slots || !Object.hasOwn(kind.slots, name)) fail(member, "must name only generated slots of the kind");
    if (typeof content !== "string") fail(member, "must map each slot name to a string");
    result.set(name, content);
  }
  return result;
}

function events(value: unknown): string[] {
  const member = "presentation.events";
  if (!Array.isArray(value)) fail(member, "must be an array of DOM event names");
  const seen = new Set<string>();
  for (let index = 0; index < value.length; index++) {
    const name: unknown = value[index];
    if (typeof name !== "string" || !EVENT_NAME.test(name)) fail(member, "must name each event in lowercase ASCII letters");
    if (name.startsWith("on")) fail(member, "must name events, not handler attributes");
    if (seen.has(name)) fail(member, "names one event twice");
    seen.add(name);
  }
  return [...seen];
}

type Readers = { readonly [M in PresentationMember]: (value: unknown, kind: PresentationKind) => Presentation[M] };

// The single closed member table. A reader gets a value that is neither absent
// nor null and returns the member's checked form.
const DEFAULT_BUTTON = Object.freeze({ cancelClick: false, disableEnhancedNavigation: false });

function button(value: unknown, kind: PresentationKind): ButtonPresentation {
  const member = "presentation.button";
  if (!["awc-button", "awc-card", "awc-fab", "awc-icon-button", "awc-split-button"].includes(kind.tag ?? "") || !isRecord(value)) {
    fail(member, "must describe button activation");
  }
  const result = { cancelClick: false, disableEnhancedNavigation: false };
  for (const [key, flag] of Object.entries(value)) {
    if ((key !== "cancelClick" && (key !== "disableEnhancedNavigation" || (kind.tag !== "awc-button" && kind.tag !== "awc-icon-button"))) ||
        typeof flag !== "boolean") {
      fail(member, "must contain only supported boolean activation flags");
    }

    result[key] = flag;
  }

  return result;
}

const MEMBERS: Readers = {
  class: (value) => text("presentation.class", value),
  style: (value) => text("presentation.style", value),
  attributes: (value) => attributes(value),
  properties: (value, kind) => properties(value, kind),
  events: (value) => events(value),
  slots: (value, kind) => slots(value, kind),
  button,
  checkboxIndeterminateRevision: (value, kind) => kind.tag === "awc-checkbox" &&
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : fail("presentation.checkboxIndeterminateRevision", "must be a non-negative safe integer on awc-checkbox"),
  checkboxLabel: (value, kind) => kind.tag === "awc-checkbox"
    ? text("presentation.checkboxLabel", value)
    : fail("presentation.checkboxLabel", "belongs to awc-checkbox only"),
  notifyInput: (value) => typeof value === "boolean"
    ? value
    : fail("presentation.notifyInput", "must be a boolean"),
  updateOn: (value) => value === "input" || value === "change"
    ? value
    : fail("presentation.updateOn", "must be input or change"),
};

const EMPTY: { readonly [M in PresentationMember]: () => Presentation[M] } = {
  class: () => "",
  style: () => "",
  attributes: () => new Map(),
  properties: () => new Map(),
  events: () => [],
  slots: () => new Map(),
  button: () => DEFAULT_BUTTON,
  notifyInput: () => false,
  checkboxLabel: () => "",
  checkboxIndeterminateRevision: () => 0,
  updateOn: () => "input",
};

/** The members of a presentation, in table order. */
export const PRESENTATION_MEMBERS = Object.freeze(Object.keys(MEMBERS) as PresentationMember[]);

/**
 * Checks a snapshot's `presentation` against the schema and `kind`, and returns
 * it with every member present. Throws PresentationError (a TypeError) for
 * anything outside the schema, before anything reads it further.
 */
export function checkPresentation(value: unknown, kind: PresentationKind): Presentation {
  if (!isRecord(value)) fail("presentation", "must be a JSON object");
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(MEMBERS, key) && value[key] !== undefined) fail("presentation.*", "is an unknown member");
  }
  const read = <M extends PresentationMember>(member: M): Presentation[M] => {
    const item = Object.hasOwn(value, member) ? value[member] : undefined;
    const scalar = member === "updateOn" || member === "notifyInput" || member === "checkboxIndeterminateRevision";
    return item === undefined || (item === null && !scalar) ? EMPTY[member]() : MEMBERS[member](item, kind);
  };
  return {
    class: read("class"),
    style: read("style"),
    attributes: read("attributes"),
    properties: read("properties"),
    events: read("events"),
    slots: read("slots"),
    button: read("button"),
    notifyInput: read("notifyInput"),
    checkboxLabel: read("checkboxLabel"),
    checkboxIndeterminateRevision: read("checkboxIndeterminateRevision"),
    updateOn: read("updateOn"),
  };
}
