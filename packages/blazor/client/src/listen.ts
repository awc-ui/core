// Core event listeners (FR-21). Not imported by bridge.ts yet; later stories
// wire it into the Library script.
//
// `listen` adds one listener per route on the Core element itself, so an event
// the element dispatches reaches it whatever its `bubbles` and `composed`
// flags: a non-bubbling event, or an uncomposed one that never leaves a shadow
// root, still fires on its target. Only events whose target is the element are
// forwarded, so a nested Core element's bubbling event never fires an
// ancestor's routes (as the prototype bridge did).
//
// A value route sends an Edit from the element's property or an explicit
// reader for a native event payload. A command or notification route sends `payload: {detail}`,
// with the detail made JSON-safe the way JSON.stringify would carry it: an
// undefined detail is null, a non-finite number is null, a Date is its ISO
// string, a lone surrogate becomes U+FFFD, an Event (a MouseEvent, say) is {},
// functions, symbols, bigints and objects that are not plain (class instances,
// elements, maps) are dropped from objects and null in arrays, and nesting
// beyond the catalog's depth is dropped. An event that still cannot be
// forwarded is reported as EventNotForwarded instead of throwing in the
// listener. The routes come from the caller until the generator's metadata
// table exists (Story 1.7). Nothing here depends on the render mode.
import { diagnostics } from "./generated/diagnostics";
import { MAX_DEPTH, toWellFormed } from "./protocol/codec";
import type { JsonObject, JsonValue, NonEditMessage, WireValue } from "./protocol/messages";
import type { DiagnosticArg, ScriptDiagnosticDescriptor } from "./script-diagnostics";

/** The AD-6 event classes a route can have. */
export const ROUTE_CLASSES = Object.freeze(["value", "command", "notification"] as const);
export type RouteClass = (typeof ROUTE_CLASSES)[number];

/** One Core event: its name, its class, and for a value event the bound property it reads. */
export interface EventRoute {
  name: string;
  class: RouteClass;
  property?: string;
  readValue?(event: CustomEvent<unknown>): WireValue | undefined;
  frequency?: "latest";
}

/** Where one control's events go: normally `delivery.sink(controlId, tag)`. */
export interface EventSink {
  /** The Core tag reports name. */
  readonly tag: string;
  edit(value: WireValue, options?: { coalesce: false }): void;
  /** Queues a browser draft repair through the same ordered control channel. */
  nonEdit?(message: NonEditMessage, allowReply: () => boolean): void;
  command(name: string, payload: JsonValue, childKey?: string): unknown;
  notify(name: string, payload: JsonValue, childKey?: string, frequency?: "latest"): unknown;
  report(descriptor: ScriptDiagnosticDescriptor, args: readonly DiagnosticArg[]): void;
}

const tagOf = (value: unknown) => Object.prototype.toString.call(value);

// The detail as JSON.stringify would carry it, or undefined to drop it. The
// message is level 1 and its payload level 2, so the detail starts at 3.
function jsonSafe(value: unknown, level: number): JsonValue | undefined {
  if (value === null) return null;
  switch (typeof value) {
    case "string":
      return toWellFormed(value);
    case "number":
      return Number.isFinite(value) ? value : null;
    case "boolean":
      return value;
    case "object":
      break;
    default:
      return undefined;
  }
  if (level > MAX_DEPTH) return undefined;
  if (Array.isArray(value)) return value.map((item: unknown) => jsonSafe(item, level + 1) ?? null);
  const kind = tagOf(value);
  if (kind === "[object Date]") {
    const time = (value as Date).getTime();
    return Number.isFinite(time) ? (value as Date).toISOString() : null;
  }
  if (kind.endsWith("Event]")) return {};
  const prototype: unknown = Object.getPrototypeOf(value);
  // A plain object of any realm: its prototype is null or a realm's Object.prototype.
  if (prototype !== null && Object.getPrototypeOf(prototype) !== null) return undefined;
  const result: JsonObject = {};
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const item = jsonSafe(record[key], level + 1);
    if (item !== undefined) Object.defineProperty(result, toWellFormed(key), { value: item, enumerable: true, writable: true, configurable: true });
  }
  return result;
}

/** The payload a command or notification route sends for `detail`. */
export function eventPayload(detail: unknown): JsonObject {
  return { detail: jsonSafe(detail, 3) ?? null };
}

/**
 * Listens to `routes` on `element` and forwards each event it is the target of
 * to `sink`, with `childKey` on the commands and notifications of a
 * registration-only child. Returns a disposer that removes every listener;
 * calling it again does nothing. Throws TypeError when an argument is invalid,
 * including a child key with a value route (a child has no bound value).
 */
export function listen(element: EventTarget, routes: readonly EventRoute[], sink: EventSink, childKey?: string): () => void {
  if (typeof element?.addEventListener !== "function") throw new TypeError("element must be an event target");
  if (!Array.isArray(routes)) throw new TypeError("routes must be an array");
  if (typeof sink?.edit !== "function" || typeof sink.command !== "function" || typeof sink.notify !== "function" ||
    typeof sink.report !== "function" || typeof sink.tag !== "string") {
    throw new TypeError("sink must have tag, edit, command, notify, and report");
  }
  if (childKey !== undefined && (typeof childKey !== "string" || childKey.length === 0)) {
    throw new TypeError("childKey must be a non-empty string");
  }

  const source = element as unknown as Record<string, unknown>;
  const listeners = routes.map((route): [string, (event: Event) => void] => {
    const { name, property, readValue } = route ?? {};
    if (typeof name !== "string" || name.length === 0) throw new TypeError("a route needs an event name");
    let forward: (event: Event) => void;
    switch (route.class) {
      case "value":
        if (childKey !== undefined) throw new TypeError(`value route ${name} cannot have a child key: a child has no bound value`);
        if (typeof readValue === "function") {
          forward = event => {
            const value = readValue(event as CustomEvent<unknown>);
            if (value !== undefined) sink.edit(value);
          };
        } else {
          if (typeof property !== "string" || property.length === 0) throw new TypeError(`value route ${name} needs a property`);
          forward = () => sink.edit(source[property] as WireValue);
        }
        break;
      case "command":
      case "notification": {
        forward = (event) => {
          const payload = eventPayload((event as CustomEvent<unknown>).detail);
          if (route.class === "command") sink.command(name, payload, childKey);
          else sink.notify(name, payload, childKey, route.frequency);
        };
        break;
      }
      default:
        throw new TypeError(`route ${name} has an unknown class`);
    }
    return [name, (event) => {
      if (event.composedPath()[0] !== element) return;
      try {
        forward(event);
      } catch {
        try {
          sink.report(diagnostics.eventNotForwarded, [name, sink.tag]);
        } catch {
          // Nothing is left to report through; the listener must not throw.
        }
      }
    }];
  });

  for (const [name, listener] of listeners) element.addEventListener(name, listener);
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    for (const [name, listener] of listeners) element.removeEventListener(name, listener);
  };
}
