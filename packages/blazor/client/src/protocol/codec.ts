// Strict codec for the AD-22 catalog, script side. The rules mirror
// ProtocolValidator in Awc.Blazor.Internal.Protocol; the shared fixtures in
// protocol/fixtures/ keep the two identical, down to the member each rejection
// names.
//
// - The catalog is closed: an unknown `type`, an unknown member, or a missing
//   member is rejected. Member order is never significant.
// - An optional member is absent, never null; a parser reads null as absent.
//   JSON-valued members (presentation, payload, args, result, child data) and
//   control values keep JSON null distinct from absent.
// - Counters are safe integers. Text members are non-empty.
// - Every string, object member name included, is well-formed UTF-16.
// - A message nests at most MAX_DEPTH arrays and objects, the message object
//   being level 1.
// - Duplicate member names are invalid. .NET rejects them; the script does not
//   detect them, because JSON.parse keeps the last one and the script parses
//   only .NET's output, which never repeats a name.
// - A rejection is a ProtocolError (a TypeError) whose `member` names where it
//   failed: "json", "depth", "message", "type", "<kind>.<member>", or
//   "<kind>.*" for an unknown member. It never carries a value.
import {
  DIAGNOSTIC_SCOPES,
  METHOD_RESULT_STATUSES,
  NON_EDIT_SOURCES,
  OUTCOME_KINDS,
  SUBMIT_DECISIONS,
  TO_DOTNET_KINDS,
  TO_SCRIPT_KINDS,
  VALUE_DIRECTIVES,
  VERBOSITIES,
  type ChildEntry,
  type EditMessage,
  type JsonObject,
  type JsonValue,
  type ProtocolMessage,
  type SnapshotMessage,
  type SubmitRequestedMessage,
  type ToDotNetKind,
  type ToDotNetMessage,
  type ToScriptKind,
  type ToScriptMessage,
  type WireValue,
} from "./messages";

/** The deepest a message may nest arrays and objects; the message object is level 1. */
export const MAX_DEPTH = 32;

const CONTROL_ID = /^[0-9a-f]{32}$/;
const SCRIPT_DIAGNOSTIC_ID = /^AWC2[0-9]{3}$/;

/** A message outside the catalog. `member` names where it failed, never a value. */
export class ProtocolError extends TypeError {
  readonly member: string;

  constructor(member: string, problem: string) {
    super(`Invalid control-channel message: ${member} ${problem}`);
    this.name = "ProtocolError";
    this.member = member;
  }
}

function fail(member: string, problem: string): never {
  throw new ProtocolError(member, problem);
}

function isOneOf<T extends string>(value: string, values: readonly T[]): value is T {
  return (values as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

const isHigh = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLow = (code: number) => code >= 0xdc00 && code <= 0xdfff;

/** True when `text` has no lone surrogate. */
function isWellFormed(text: string): boolean {
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (isHigh(code)) {
      if (!isLow(text.charCodeAt(index + 1))) return false;
      index++;
    } else if (isLow(code)) {
      return false;
    }
  }
  return true;
}

/**
 * Replaces each lone surrogate with U+FFFD, as String.prototype.toWellFormed
 * does (ES2024, so not in this build's ES2022 library).
 */
export function toWellFormed(text: string): string {
  if (isWellFormed(text)) return text;
  let result = "";
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (isHigh(code) && isLow(text.charCodeAt(index + 1))) {
      result += text[index] + text[index + 1];
      index++;
    } else {
      result += isHigh(code) || isLow(code) ? "�" : text[index];
    }
  }
  return result;
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && isWellFormed(value);
}

/** True for a Control identity: a GUID in "N" format, 32 lowercase hex digits (AD-8). */
export function isControlId(value: unknown): value is string {
  return typeof value === "string" && CONTROL_ID.test(value);
}

// True when no array or object nests deeper than MAX_DEPTH, `value` being at
// `level`. Runs before anything else reads the value, so the walks below are
// bounded and a cycle fails here instead of overflowing the stack.
function withinDepth(value: unknown, level: number): boolean {
  if (typeof value !== "object" || value === null) return true;
  if (level > MAX_DEPTH) return false;
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index++) {
      if (!withinDepth(value[index], level + 1)) return false;
    }
    return true;
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!withinDepth(record[key], level + 1)) return false;
  }
  return true;
}

// Any JSON value with finite numbers and well-formed strings. An object member
// whose value is undefined is absent, as in JSON.stringify; anything else that
// JSON cannot carry is rejected.
function isJsonValue(value: unknown): value is JsonValue {
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "string") return isWellFormed(value);
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index++) {
      if (!isJsonValue(value[index])) return false;
    }
    return true;
  }
  if (!isRecord(value)) return false;
  for (const key of Object.keys(value)) {
    if (value[key] !== undefined && (!isWellFormed(key) || !isJsonValue(value[key]))) return false;
  }
  return true;
}

function isWireValue(value: unknown): value is WireValue {
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "string") return isWellFormed(value);
  if (typeof value === "number") return Number.isFinite(value);
  if (!Array.isArray(value)) return false;
  for (let index = 0; index < value.length; index++) {
    const item: unknown = value[index];
    if (typeof item !== "string" || !isWellFormed(item)) return false;
  }
  return true;
}

/** Returns `value` (an array is copied) when it is a control value; throws TypeError otherwise. */
export function checkWireValue(value: unknown): WireValue {
  if (!isWireValue(value)) {
    throw new TypeError("Invalid control value: expected a well-formed string, boolean, finite number, null, or array of strings");
  }
  return Array.isArray(value) ? [...value] : value;
}

// Reads the members of one object and remembers which it read, so that `end`
// can reject every member the kind does not declare.
class Members {
  private readonly used: Set<string>;

  constructor(private readonly kind: string, private readonly source: Record<string, unknown>, known: string[] = ["type"]) {
    this.used = new Set(known);
  }

  private take(name: string, nullIsAbsent: boolean): unknown {
    this.used.add(name);
    const value = Object.hasOwn(this.source, name) ? this.source[name] : undefined;
    return nullIsAbsent && value === null ? undefined : value;
  }

  private problem(name: string, text: string): never {
    return fail(`${this.kind}.${name}`, text);
  }

  private present(name: string, nullIsAbsent: boolean): unknown {
    const value = this.take(name, nullIsAbsent);
    return value === undefined ? this.problem(name, "is missing") : value;
  }

  private checkCounter(name: string, value: unknown, minimum: number): number {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum) {
      this.problem(name, `must be a safe integer of at least ${minimum}`);
    }
    return value === 0 ? 0 : value; // normalizes -0
  }

  counter(name: string, minimum: number): number {
    return this.checkCounter(name, this.present(name, true), minimum);
  }

  optionalCounter(name: string, minimum: number): number | undefined {
    const value = this.take(name, true);
    return value === undefined ? undefined : this.checkCounter(name, value, minimum);
  }

  text(name: string): string {
    const value = this.present(name, true);
    return isText(value) ? value : this.problem(name, "must be a non-empty, well-formed string");
  }

  optionalText(name: string): string | undefined {
    const value = this.take(name, true);
    if (value === undefined) return undefined;
    return isText(value) ? value : this.problem(name, "must be a non-empty, well-formed string");
  }

  controlId(name: string): string {
    const value = this.present(name, true);
    return isControlId(value) ? value : this.problem(name, "must be 32 lowercase hex digits");
  }

  optionalControlId(name: string): string | undefined {
    const value = this.take(name, true);
    if (value === undefined) return undefined;
    return isControlId(value) ? value : this.problem(name, "must be 32 lowercase hex digits");
  }

  choice<T extends string>(name: string, values: readonly T[]): T {
    const value = this.present(name, true);
    return typeof value === "string" && isOneOf(value, values)
      ? value
      : this.problem(name, `must be one of ${values.join(", ")}`);
  }

  optionalChoice<T extends string>(name: string, values: readonly T[]): T | undefined {
    const value = this.take(name, true);
    if (value === undefined) return undefined;
    return typeof value === "string" && isOneOf(value, values)
      ? value
      : this.problem(name, `must be one of ${values.join(", ")}`);
  }

  json(name: string): JsonValue {
    const value = this.present(name, false);
    return isJsonValue(value) ? value : this.problem(name, "must be a JSON value");
  }

  object(name: string): JsonObject {
    const value = this.present(name, false);
    return isRecord(value) && isJsonValue(value) ? (value as JsonObject) : this.problem(name, "must be a JSON object");
  }

  optionalObject(name: string): Members | undefined {
    const value = this.take(name, true);
    if (value === undefined) return;
    if (!isRecord(value)) return this.problem(name, "must be a JSON object");
    return new Members(`${this.kind}.${name}`, value, []);
  }

  array(name: string): JsonValue[] {
    const value = this.present(name, false);
    return Array.isArray(value) && isJsonValue(value) ? value : this.problem(name, "must be a JSON array");
  }

  wireValue(name: string): WireValue {
    const value = this.present(name, false);
    return isWireValue(value)
      ? value
      : this.problem(name, "must be a well-formed string, boolean, finite number, null, or array of strings");
  }

  optionalWireValue(name: string): WireValue | undefined {
    const value = this.take(name, false);
    return value === undefined || isWireValue(value)
      ? value
      : this.problem(name, "must be a well-formed string, boolean, finite number, null, or array of strings");
  }

  texts(name: string): string[] {
    const value = this.present(name, true);
    if (!Array.isArray(value)) this.problem(name, "must be an array of non-empty strings");
    for (let index = 0; index < value.length; index++) {
      if (!isText(value[index])) this.problem(name, "must be an array of non-empty strings");
    }
    return value as string[];
  }

  children(name: string): ChildEntry[] | undefined {
    const value = this.take(name, true);
    if (value === undefined) return undefined;
    if (!Array.isArray(value)) this.problem(name, "must be an array");
    const keys = new Set<string>();
    const children: ChildEntry[] = [];
    for (let index = 0; index < value.length; index++) {
      const item: unknown = value[index];
      if (!isRecord(item)) this.problem(`${name}[${index}]`, "must be an object");
      const child = new Members(`${this.kind}.${name}[${index}]`, item, []);
      const key = child.text("key");
      if (keys.has(key)) this.problem(name, "has a duplicate child key");
      keys.add(key);
      children.push(child.end({ key, data: child.object("data") }));
    }
    return children;
  }

  /** Rejects the member unless it is absent; null reads as absent. */
  forbid(name: string, reason: string): void {
    if (this.take(name, true) !== undefined) this.problem(name, reason);
  }

  /** Rejects a JSON-valued member unless it is absent; null is a present value. */
  forbidJson(name: string, reason: string): void {
    if (this.take(name, false) !== undefined) this.problem(name, reason);
  }

  end<T>(message: T): T {
    for (const key of Object.keys(this.source)) {
      if (!this.used.has(key) && this.source[key] !== undefined) fail(`${this.kind}.*`, "is an unknown member");
    }
    return message;
  }
}

function unreachable(kind: never): never {
  return fail("type", `has no validator for kind ${String(kind)}`);
}

function decodeToScript(kind: ToScriptKind, m: Members): ToScriptMessage {
  const stateVersion = m.counter("stateVersion", 1);
  switch (kind) {
    case "connected":
      return m.end({
        type: "connected",
        stateVersion,
        environment: m.text("environment"),
        verbosity: m.choice("verbosity", VERBOSITIES),
      });
    case "snapshot": {
      const message: SnapshotMessage = {
        type: "snapshot",
        stateVersion,
        generation: m.counter("generation", 0),
        revision: m.counter("revision", 0),
        presentation: m.object("presentation"),
      };
      const children = m.children("children");
      if (children !== undefined) message.children = children;
      return m.end(message);
    }
    case "value": {
      const generation = m.counter("generation", 0);
      const revision = m.counter("revision", 0);
      const value = m.wireValue("value");
      const directive = m.choice("directive", VALUE_DIRECTIVES);
      if (directive === "ackOnly") {
        return m.end({ type: "value", stateVersion, generation, revision, value, directive, sequence: m.counter("sequence", 1) });
      }
      m.forbid("sequence", "is allowed only with directive ackOnly");
      return m.end({ type: "value", stateVersion, generation, revision, value, directive });
    }
    case "outcome": {
      const sequence = m.counter("sequence", 1);
      const outcome = m.choice("kind", OUTCOME_KINDS);
      const message = outcome === "rejected" ? m.optionalText("message") : undefined;
      if (outcome !== "rejected") m.forbid("message", "is allowed only with kind rejected");
      const bindingGeneration = m.optionalCounter("bindingGeneration", 0);
      const baseRevision = m.optionalCounter("baseRevision", 0);
      if ((bindingGeneration === undefined) !== (baseRevision === undefined)) {
        fail(`outcome.${bindingGeneration === undefined ? "bindingGeneration" : "baseRevision"}`,
          "is required with the other edit coordinate");
      }

      const fields = { type: "outcome" as const, stateVersion, sequence,
        ...(bindingGeneration === undefined ? {} : { bindingGeneration, baseRevision }) };
      if (outcome === "accepted" && bindingGeneration !== undefined) {
        const value = m.optionalWireValue("value");
        return m.end(value === undefined ? { ...fields, kind: outcome } : { ...fields, kind: outcome, value });
      }
      m.forbidJson("value", "is allowed only with an accepted contract outcome");
      if (outcome === "rejected") {
        return m.end(message === undefined ? { ...fields, kind: outcome } : { ...fields, kind: outcome, message });
      }
      return m.end({ ...fields, kind: outcome });
    }
    case "submitDecision":
      return m.end({
        type: "submitDecision",
        stateVersion,
        formKey: m.text("formKey"),
        decision: m.choice("decision", SUBMIT_DECISIONS),
      });
    case "methodCall":
      return m.end({
        type: "methodCall",
        stateVersion,
        correlationId: m.counter("correlationId", 1),
        name: m.text("name"),
        args: m.array("args"),
      });
    default:
      return unreachable(kind);
  }
}

function decodeToDotNet(kind: ToDotNetKind, m: Members): ToDotNetMessage {
  switch (kind) {
    case "edit": {
      const message: EditMessage = {
        type: "edit",
        controlId: m.controlId("controlId"),
        bindingGeneration: m.counter("bindingGeneration", 0),
        baseRevision: m.counter("baseRevision", 0),
        sequence: m.counter("sequence", 1),
        value: m.wireValue("value"),
      };
      const intent = m.optionalChoice("intent", ["retry"] as const);
      if (intent !== undefined) message.intent = intent;
      return m.end(message);
    }
    case "command":
    case "notification": {
      const name = m.text("name");
      const payload = m.json("payload");
      const childKey = m.optionalText("childKey");
      return m.end(childKey === undefined ? { type: kind, name, payload } : { type: kind, name, payload, childKey });
    }
    case "nonEdit": {
      const source = m.choice("source", NON_EDIT_SOURCES);
      const value = m.wireValue("value");
      if (source === "structure") return m.end({ type: "nonEdit", source, value, revision: m.counter("revision", 0) });
      m.forbid("revision", "is allowed only with source structure");
      return m.end({ type: "nonEdit", source, value });
    }
    case "submitRequested": {
      const message: SubmitRequestedMessage = { type: "submitRequested", formKey: m.text("formKey") };
      const submitter = m.optionalControlId("submitter");
      if (submitter !== undefined) message.submitter = submitter;
      const after = m.optionalObject("after");
      if (after) {
        message.after = after.end({
          bindingGeneration: after.counter("bindingGeneration", 0),
          baseRevision: after.counter("baseRevision", 0),
          sequence: after.counter("sequence", 1),
        });
      }
      return m.end(message);
    }
    case "submitAbandoned":
      return m.end({ type: "submitAbandoned", formKey: m.text("formKey") });
    case "methodResult": {
      const correlationId = m.counter("correlationId", 1);
      const status = m.choice("status", METHOD_RESULT_STATUSES);
      if (status === "ok") return m.end({ type: "methodResult", correlationId, status, result: m.json("result") });
      m.forbidJson("result", "is allowed only with status ok");
      return m.end({ type: "methodResult", correlationId, status });
    }
    case "diagnostic": {
      const id = m.text("id");
      if (!SCRIPT_DIAGNOSTIC_ID.test(id)) fail("diagnostic.id", "must be a script diagnostic id");
      const args = m.texts("args");
      const scope = m.optionalChoice("scope", DIAGNOSTIC_SCOPES);
      return m.end(scope === undefined ? { type: "diagnostic", id, args } : { type: "diagnostic", id, args, scope });
    }
    default:
      return unreachable(kind);
  }
}

function decode(direction: "toScript", input: unknown): ToScriptMessage;
function decode(direction: "toDotNet", input: unknown): ToDotNetMessage;
function decode(direction: "toScript" | "toDotNet", input: unknown): ProtocolMessage {
  if (!withinDepth(input, 1)) fail("depth", `nests deeper than ${MAX_DEPTH} levels`);
  if (!isRecord(input)) fail("message", "must be a JSON object");
  const type = Object.hasOwn(input, "type") ? input.type : undefined;
  if (direction === "toScript") {
    if (typeof type !== "string" || !isOneOf(type, TO_SCRIPT_KINDS)) fail("type", "must name a .NET-to-script message kind");
    return decodeToScript(type, new Members(type, input));
  }
  if (typeof type !== "string" || !isOneOf(type, TO_DOTNET_KINDS)) fail("type", "must name a script-to-.NET message kind");
  return decodeToDotNet(type, new Members(type, input));
}

function parseJson(json: unknown): unknown {
  if (typeof json !== "string") fail("json", "must be JSON text");
  try {
    return JSON.parse(json);
  } catch {
    return fail("json", "is not valid JSON text");
  }
}

/** Parses a .NET-to-script message. Throws ProtocolError (a TypeError) on anything outside the catalog. */
export function parseToScript(json: string): ToScriptMessage {
  return decode("toScript", parseJson(json));
}

/** Validates a .NET-to-script message already decoded by Blazor interop. */
export function decodeToScriptObject(input: unknown): ToScriptMessage {
  return decode("toScript", input);
}

/** Parses a script-to-.NET message. Throws ProtocolError (a TypeError) on anything outside the catalog. */
export function parseToDotNet(json: string): ToDotNetMessage {
  return decode("toDotNet", parseJson(json));
}

/** Validates `message` against its kind and returns its JSON. Throws ProtocolError (a TypeError) when it is invalid. */
export function serialize(message: ProtocolMessage): string {
  const type: unknown = isRecord(message) ? message.type : undefined;
  const decoded = typeof type === "string" && isOneOf(type, TO_SCRIPT_KINDS)
    ? decode("toScript", message)
    : decode("toDotNet", message);
  return JSON.stringify(decoded);
}
