// The single writer of consumer metadata on a Core host (AD-5; FR-28, FR-29,
// FR-60; Story 1.16). Not imported by bridge.ts: Story 1.17 wires it to the
// control channel and makes it the Library script's only writer.
//
// One reconciler per control applies each snapshot's complete `presentation`
// (protocol/presentation.ts) to the Core element the Shell hosts, and writes
// only what changed since the last snapshot it applied:
//
// - Class tokens are owned per token. At the first apply the host's
//   non-reserved tokens are the baseline; after that the reconciler owns only
//   the baseline tokens the consumer keeps and the tokens it added itself, and
//   loses a token another writer removed. A token another writer placed is
//   never owned, so it is never removed.
// - An attribute or inline declaration is written only while the host holds no
//   value or the reconciler's last value, and removed only while that is still
//   true. On the first apply a host value equal to the snapshot's is adopted.
//   A shorthand whose value holds var() is written and owned under the
//   shorthand's name, since its longhands have no value of their own.
// - `consumer` and `semantic` Core properties (AD-24) are assigned only when
//   they changed (on the first apply: when they differ from the element), and
//   only once the tag is defined. A value Core changed itself is not
//   re-asserted, and an absent property is not written. A null enum value is
//   written as the value Core stands for it (the kind's `falsy` table).
// - Each forwarded event gets one passive listener on the host, so a handler
//   can never cancel Core behavior (Enter-to-submit, for example).
//
// A class, attribute, or declaration name the kind's generated `reserved` table
// lists is never written, adopted, or removed. A skipped class token,
// declaration, or attribute is reported as ConsumerMetadataIgnored, with its
// reason (reserved, invalid, or held), once per control per member and name.
//
// One live reconciler at a time owns a host. Its ownership record (owned
// tokens, attributes, and declarations, and their last applied values) outlives
// release(), and the next reconciler created for that host resumes from it.
//
// Writes go to the host only, through classList.add/remove, set/removeAttribute,
// style.setProperty/removeProperty, property assignment, and passive listeners.
// The reconciler never replaces the host's className or its whole inline
// style, never writes the Shell, and never creates, moves, or removes a node.
// It reads browser globals only through `scope`, so the shipped script can
// bundle it.
import { diagnostics } from "./generated/diagnostics";
import { readConsumerInert, writeConsumerInert } from "./inert-guard";
import type { WireValue } from "./protocol/messages";
import { checkPresentation, PresentationError, type PresentationKind, type Presentation } from "./protocol/presentation";

/** The browser globals the reconciler uses: a window, or a test window. */
export interface ReconcileScope {
  readonly customElements: Pick<CustomElementRegistry, "get" | "whenDefined">;
  readonly document: Pick<Document, "createElement">;
}

/** A generated metadata table entry (client/src/generated/metadata.ts) plus its tag. */
export interface ReconcileKind extends PresentationKind {
  readonly tag: string;
  /** The Core value null stands for, per enum property. */
  readonly falsy: { readonly [name: string]: string | boolean };
  readonly reserved: {
    readonly classes: readonly string[];
    readonly attributes: readonly string[];
    readonly declarations: readonly string[];
  };
}

export interface ReconcilerOptions {
  scope: ReconcileScope;
  /** The Core element the Shell hosts; its tag must be the kind's. */
  host: HTMLElement;
  kind: ReconcileKind;
  /** Called once per occurrence of a forwarded event, from a passive host listener. */
  onEvent(name: string, event: Event): void;
  /** Called with a script diagnostic id and its arguments. */
  onDiagnostic(id: string, args: readonly string[]): void;
  /** Routes selected consumer IDREFs through the interactive Core surface. */
  aria?: {
    routes(name: string): boolean;
    apply(attributes: ReadonlyMap<string, string>): void;
    release(): void;
  };
}

export interface Reconciler {
  /**
   * Applies one snapshot's presentation. Throws PresentationError (a TypeError)
   * before any write when it is malformed. When a Core property setter throws,
   * the other writes and the bookkeeping still happen, and the first setter
   * error is rethrown at the end.
   */
  apply(presentation: unknown): void;
  /** Applies a presentation already checked against this kind at the message boundary. */
  applyChecked(presentation: Presentation): void;
  /** Removes the listeners; a later apply writes nothing. The host's ownership record is kept. */
  release(): void;
}

/** The members ConsumerMetadataIgnored names, in report order, and its reasons. */
type Ignored = "class" | "style" | "attribute";
type Reason = "reserved" | "invalid" | "held";
const IGNORED: readonly Ignored[] = ["class", "style", "attribute"];
type Found = Record<Ignored, Map<string, Reason>>;

interface Declaration {
  readonly value: string;
  readonly priority: string;
}

/** What a host's reconcilers own on it; it outlives release(). */
interface Ownership {
  live: boolean;
  /** True once a first apply happened, so a later reconciler follows the non-first rules. */
  started: boolean;
  styleText: string;
  ownedClasses: Set<string>;
  appliedClasses: Set<string>;
  appliedAttributes: Map<string, string>;
  readonly ownedAttributes: Map<string, string>;
  appliedDeclarations: Map<string, Declaration>;
  readonly ownedDeclarations: Map<string, Declaration>;
}

const ASCII_WHITESPACE = /[\t\n\f\r ]+/;
// An attribute name every engine's setAttribute accepts. Presentation names are
// already ASCII lowercase; anything else (non-ASCII included) is not written.
const ATTRIBUTE_NAME = /^[a-z_:][-a-z0-9_.:]*$/;
const PASSIVE: AddEventListenerOptions = Object.freeze({ passive: true });
const hosts = new WeakMap<object, Ownership>();

/** True when `name` equals an entry of `list`, or starts with an entry that ends in `*`. */
function isReserved(list: readonly string[], name: string): boolean {
  for (const entry of list) {
    if (entry.endsWith("*") ? name.startsWith(entry.slice(0, -1)) : name === entry) return true;
  }
  return false;
}

/** The component name of a tag, as diagnostics carry it: awc-text-field is MdTextField. */
function componentName(tag: string): string {
  return tag.replace(/^awc-/, "md-").split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("");
}

function sameValue(current: unknown, value: WireValue): boolean {
  if (!Array.isArray(value)) return current === value;
  return Array.isArray(current) && current.length === value.length && value.every((item, index) => current[index] === item);
}

function sameDeclaration(a: Declaration | undefined, b: Declaration): boolean {
  return a !== undefined && a.value === b.value && a.priority === b.priority;
}

/** Records a skipped name once per snapshot, with its first reason. */
function note(found: Map<string, Reason>, name: string, reason: Reason) {
  if (!found.has(name)) found.set(name, reason);
}

export function createReconciler(options: ReconcilerOptions): Reconciler {
  const { scope, host, kind, onEvent, onDiagnostic, aria } = options;
  if (typeof scope?.customElements?.get !== "function" || typeof scope.customElements.whenDefined !== "function" ||
      typeof scope.document?.createElement !== "function") {
    throw new TypeError("scope must provide customElements and document");
  }
  if (typeof kind?.tag !== "string" || typeof kind.properties !== "object" || kind.properties === null ||
      typeof kind.falsy !== "object" || kind.falsy === null || !Array.isArray(kind.reserved?.classes) ||
      !Array.isArray(kind.reserved?.attributes) || !Array.isArray(kind.reserved?.declarations)) {
    throw new TypeError("kind must be a generated metadata entry with its tag");
  }
  if (typeof onEvent !== "function" || typeof onDiagnostic !== "function") {
    throw new TypeError("onEvent and onDiagnostic must be functions");
  }
  if (typeof host?.getAttribute !== "function" || !host.classList || !host.style || host.localName !== kind.tag) {
    throw new PresentationError("host", "must be a Core element of the kind's tag");
  }
  let record = hosts.get(host);
  if (record?.live) throw new TypeError("another reconciler is live on this host; release it first");
  if (record === undefined) {
    record = {
      live: false, started: false, styleText: "",
      ownedClasses: new Set(), appliedClasses: new Set(),
      appliedAttributes: new Map(), ownedAttributes: new Map(),
      appliedDeclarations: new Map(), ownedDeclarations: new Map(),
    };
    hosts.set(host, record);
  }
  record.live = true;
  const own = record;

  const component = componentName(kind.tag);
  const element = host as unknown as Record<string, unknown>;
  let released = false;
  // Properties: null until written to a defined element once.
  let appliedProperties: Map<string, WireValue> | null = null;
  let latestProperties: ReadonlyMap<string, WireValue> = new Map();
  let propertiesPending = false;
  let awaitingDefinition = false;
  const listeners = new Map<string, EventListener>();
  // "member:name" keys already reported, for the life of this reconciler.
  const reported = new Set<string>();
  // A detached element whose inline style parses declarations. It is never
  // connected, so nothing it holds is rendered or loaded. Its style is set
  // through the CSSOM, which a page's Content Security Policy permits, unlike a
  // style attribute.
  let parser: HTMLElement | null = null;

  // A diagnostic never escapes: the caller's handler may throw.
  function diagnose(id: string, args: readonly string[]) {
    try {
      onDiagnostic(id, args);
    } catch {
      // Nothing is left to report through.
    }
  }

  function parse(text: string, found: Found): Map<string, Declaration> {
    const result = new Map<string, Declaration>();
    if (text.trim() === "") return result;
    parser ??= scope.document.createElement("div");
    const style = parser.style;
    style.cssText = text;
    for (let index = 0; index < style.length; index++) {
      const longhand = style.item(index);
      let name = longhand;
      if (style.getPropertyValue(longhand) === "") {
        if (longhand.startsWith("--")) continue;
        // A shorthand whose value holds var() leaves each longhand without a value:
        // the declaration is the longest hyphen prefix that has one.
        name = "";
        for (let end = longhand.lastIndexOf("-"); end > 0; end = longhand.lastIndexOf("-", end - 1)) {
          const prefix = longhand.slice(0, end);
          if (style.getPropertyValue(prefix) !== "") {
            name = prefix;
            break;
          }
        }
        if (name === "") {
          note(found.style, longhand, "invalid");
          continue;
        }
      }
      if (!result.has(name)) result.set(name, { value: style.getPropertyValue(name), priority: style.getPropertyPriority(name) });
    }
    style.cssText = "";
    return result;
  }

  function hostDeclaration(name: string): Declaration {
    return { value: host.style.getPropertyValue(name), priority: host.style.getPropertyPriority(name) };
  }

  function applyClasses(next: Presentation, found: Found) {
    const classList = host.classList;
    const wanted = new Set<string>();
    for (const token of next.class.split(ASCII_WHITESPACE)) {
      if (token === "") continue;
      if (isReserved(kind.reserved.classes, token)) note(found.class, token, "reserved");
      else wanted.add(token);
    }
    // The tokens owned now: the first apply's baseline, or the owned tokens still on the host.
    const owned = own.started
      ? new Set([...own.ownedClasses].filter((token) => classList.contains(token)))
      : new Set([...classList].filter((token) => !isReserved(kind.reserved.classes, token)));
    const applied = own.started ? own.appliedClasses : owned;
    // One token per call, and only when it changes the token set: a DOMTokenList
    // write rewrites the attribute even when the token is already there.
    for (const token of owned) {
      if (!wanted.has(token) && classList.contains(token)) classList.remove(token);
    }
    const nextOwned = new Set([...owned].filter((token) => wanted.has(token)));
    for (const token of wanted) {
      // An unchanged token is not written again; a token another writer placed is not owned.
      if (applied.has(token) || classList.contains(token)) continue;
      classList.add(token);
      nextOwned.add(token);
    }
    own.ownedClasses = nextOwned;
    own.appliedClasses = wanted;
  }

  function applyDeclarations(next: Presentation, found: Found) {
    if (own.started && next.style === own.styleText) return;
    const wanted = new Map<string, Declaration>();
    for (const [name, declaration] of parse(next.style, found)) {
      if (isReserved(kind.reserved.declarations, name)) note(found.style, name, "reserved");
      else wanted.set(name, declaration);
    }
    const owned = own.ownedDeclarations;
    for (const [name, mine] of owned) {
      if (wanted.has(name)) continue;
      const current = hostDeclaration(name);
      if (sameDeclaration(mine, current)) host.style.removeProperty(name);
      else if (current.value !== "") note(found.style, name, "held");
      owned.delete(name);
    }
    for (const [name, declaration] of wanted) {
      if (sameDeclaration(own.appliedDeclarations.get(name), declaration)) continue;
      const current = hostDeclaration(name);
      if (current.value === "" || sameDeclaration(owned.get(name), current)) {
        if (!sameDeclaration(current, declaration)) host.style.setProperty(name, declaration.value, declaration.priority);
        // What the host now holds is the reconciler's last value.
        owned.set(name, hostDeclaration(name));
      } else if (sameDeclaration(current, declaration) && !own.started) {
        owned.set(name, current);
      } else if (sameDeclaration(current, declaration)) {
        owned.delete(name);
      } else {
        owned.delete(name);
        note(found.style, name, "held");
      }
    }
    own.appliedDeclarations = wanted;
    own.styleText = next.style;
  }

  function applyAttributes(next: Presentation, found: Found) {
    const wanted = new Map<string, string>();
    for (const [name, value] of next.attributes) {
      if (!ATTRIBUTE_NAME.test(name)) note(found.attribute, name, "invalid");
      else if (isReserved(kind.reserved.attributes, name)) note(found.attribute, name, "reserved");
      else if (aria?.routes(name)) continue;
      else wanted.set(name, value);
    }
    const owned = own.ownedAttributes;
    for (const [name, mine] of owned) {
      if (wanted.has(name)) continue;
      const current = name === "inert" ? readConsumerInert(host) : host.getAttribute(name);
      if (current === mine) {
        if (name === "inert") writeConsumerInert(host, null);
        else host.removeAttribute(name);
      } else if (current !== null) note(found.attribute, name, "held");
      owned.delete(name);
    }
    for (const [name, value] of wanted) {
      if (own.appliedAttributes.get(name) === value) continue;
      const current = name === "inert" ? readConsumerInert(host) : host.getAttribute(name);
      if (current === null || current === owned.get(name)) {
        if (current !== value) {
          if (name === "inert") writeConsumerInert(host, value);
          else host.setAttribute(name, value);
        }
        owned.set(name, value);
      } else if (current === value && !own.started) {
        owned.set(name, value);
      } else if (current === value) {
        owned.delete(name);
      } else {
        owned.delete(name);
        note(found.attribute, name, "held");
      }
    }
    own.appliedAttributes = wanted;
  }

  /** The value Core receives: null for an enum property is the value Core stands for it. */
  function coreValue(name: string, value: WireValue): WireValue {
    return value === null && Object.hasOwn(kind.falsy, name) ? kind.falsy[name] : value;
  }

  // Writes every changed property; a throwing setter does not stop the others.
  // Returns the first setter error.
  function writeProperties(next: ReadonlyMap<string, WireValue>): { error: unknown } | null {
    propertiesPending = false;
    let failure: { error: unknown } | null = null;
    const written = new Map<string, WireValue>();
    for (const [name, wire] of next) {
      const value = coreValue(name, wire);
      written.set(name, value);
      const changed = appliedProperties === null
        ? !sameValue(element[name], value)
        : !appliedProperties.has(name) || !sameValue(appliedProperties.get(name), value);
      if (!changed) continue;
      try {
        element[name] = Array.isArray(value) ? [...value] : value;
      } catch (error) {
        failure ??= { error };
      }
    }
    appliedProperties = written;
    return failure;
  }

  function applyProperties(next: ReadonlyMap<string, WireValue>): { error: unknown } | null {
    latestProperties = next;
    if (scope.customElements.get(kind.tag) !== undefined) return writeProperties(next);
    // Before Core defines the tag, a property would shadow its accessor; the
    // latest snapshot's properties are written once the tag is defined.
    propertiesPending = true;
    if (awaitingDefinition) return null;
    awaitingDefinition = true;
    scope.customElements.whenDefined(kind.tag).then(() => {
      awaitingDefinition = false;
      if (released || !propertiesPending) return;
      const failure = writeProperties(latestProperties);
      // No caller is left to receive it: rethrown, the platform reports it as an unhandled rejection.
      if (failure) throw failure.error;
    }, () => {
      awaitingDefinition = false;
    });
    return null;
  }

  function applyEvents(names: readonly string[]) {
    const wanted = new Set(names);
    for (const [name, listener] of listeners) {
      if (wanted.has(name)) continue;
      host.removeEventListener(name, listener, PASSIVE);
      listeners.delete(name);
    }
    for (const name of names) {
      if (listeners.has(name)) continue;
      const listener: EventListener = (event) => {
        if (released) return;
        try {
          onEvent(name, event);
        } catch {
          // As listen.ts does: a throwing handler is reported and never reaches Core's dispatch.
          diagnose(diagnostics.eventNotForwarded.id, [name, kind.tag]);
        }
      };
      host.addEventListener(name, listener, PASSIVE);
      listeners.set(name, listener);
    }
  }

  // One report per member whose skipped names include one not reported before, with that name's reason.
  function report(found: Found) {
    for (const member of IGNORED) {
      let reason: Reason | null = null;
      for (const [name, why] of found[member]) {
        const key = `${member}:${name}`;
        if (reported.has(key)) continue;
        reported.add(key);
        reason ??= why;
      }
      if (reason !== null) diagnose(diagnostics.consumerMetadataIgnored.id, [component, member, reason]);
    }
  }

  function applyChecked(next: Presentation): void {
    if (released) return;
    const found: Found = { class: new Map(), style: new Map(), attribute: new Map() };
    applyClasses(next, found);
    applyDeclarations(next, found);
    applyAttributes(next, found);
    own.started = true;
    const failure = applyProperties(next.properties);
    aria?.apply(next.attributes);
    applyEvents(next.events);
    report(found);
    if (failure) throw failure.error;
  }

  return {
    apply(presentation) {
      if (!released) applyChecked(checkPresentation(presentation, kind));
    },
    applyChecked,
    release() {
      if (released) return;
      released = true;
      own.live = false;
      for (const [name, listener] of listeners) host.removeEventListener(name, listener, PASSIVE);
      listeners.clear();
      aria?.release();
    },
  };
}
