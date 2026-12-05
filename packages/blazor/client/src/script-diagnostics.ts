// The script's diagnostics reporter (AD-17, FR-64). Not imported by bridge.ts
// yet; later stories wire it into the Library script through delivery.ts.
//
// - A report is written to the console when its level is within the console
//   verbosity: `warning` before any connect, then the `verbosity` of the
//   latest applied `connected` message (`none` writes nothing). `logged: true`
//   skips the write, so an earlier writer (Story 1.12's early module) can hand
//   its entries over without writing them twice. A console that throws is
//   ignored.
// - Independently of the console, every report reaches .NET as a `diagnostic`
//   message. One reported for no control is page-level (`scope: "page"`), so
//   .NET counts it against a separate replay budget. The transport sends it
//   through the control's channel when that is connected, otherwise through
//   another connected channel (one of the same runtime first); otherwise it is
//   buffered. A connect sends that control's buffered entries and the
//   page-level ones, once each and in order.
// - The buffer keeps at most MAX_BUFFERED entries. Before any connect a later
//   entry is written but not kept. After a connect, an entry still waiting for
//   a control that has not connected gives way, oldest first, so a control that
//   never connects cannot hold the buffer.
// - Arguments are identifiers or counts, never field values, and must pass the
//   rules .NET replays them with (protocol/fixtures/diagnostic-args.json):
//   at most 64 characters, the kind's pattern, and a count at most 2^31-1.
//   Counts are sent as decimal strings.
// - Diagnostic sends bypass the delivery queue and never block it; a rejected
//   one is dropped.
import { serialize } from "./protocol/codec";
import { VERBOSITIES, type DiagnosticMessage, type Verbosity } from "./protocol/messages";

/** The levels of the registry, most severe first. */
export const DIAGNOSTIC_LEVELS = Object.freeze(["error", "warning", "information", "debug"] as const);
export type DiagnosticLevel = (typeof DIAGNOSTIC_LEVELS)[number];

/** The most entries kept for .NET while no channel can take them. */
export const MAX_BUFFERED = 32;

/** The longest argument .NET replays. */
export const DIAGNOSTIC_ARG_MAX_LENGTH = 64;

/** The largest count .NET replays (it reports counts as int). */
export const DIAGNOSTIC_COUNT_MAX = 2_147_483_647;

/** The pattern of each argument kind, anchored to the whole text. */
export const DIAGNOSTIC_ARG_PATTERNS: Readonly<Record<string, RegExp>> = Object.freeze({
  component: /^Md[A-Z][A-Za-z0-9]*$/,
  parameter: /^[A-Za-z_][A-Za-z0-9_.]*$/,
  member: /^[A-Za-z_][A-Za-z0-9_.]*$/,
  tag: /^[a-z][a-z0-9]*(-[a-z0-9]+)+$/,
  version: /^[0-9A-Za-z][0-9A-Za-z.+-]*$/,
  count: /^(0|[1-9][0-9]{0,9})$/,
});

/** True when .NET would replay `text` as an argument of `kind`. */
export function isDiagnosticArg(kind: string, text: unknown): text is string {
  if (typeof text !== "string" || text.length === 0 || text.length > DIAGNOSTIC_ARG_MAX_LENGTH) return false;
  const pattern = Object.hasOwn(DIAGNOSTIC_ARG_PATTERNS, kind) ? DIAGNOSTIC_ARG_PATTERNS[kind] : undefined;
  if (!pattern?.test(text)) return false;
  return kind !== "count" || Number(text) <= DIAGNOSTIC_COUNT_MAX;
}

/** A script entry of client/src/generated/diagnostics.ts. */
export interface ScriptDiagnosticDescriptor {
  readonly id: string;
  readonly level: DiagnosticLevel;
  readonly message: string;
  readonly args: readonly { readonly name: string; readonly kind: string }[];
}

/** An argument: an identifier, or a count (a non-negative safe integer or its decimal string). */
export type DiagnosticArg = string | number;

export interface ReportOptions {
  /** The control the report is about; its channel carries it. Without one the report is page-level. */
  controlId?: string;
  /** True when the report was already written to the console. */
  logged?: boolean;
}

/** The console methods the reporter writes with; `console` by default. */
export interface DiagnosticConsole {
  error(message: string): void;
  warn(message: string): void;
  info(message: string): void;
  debug(message: string): void;
}

/** Sends a diagnostic to .NET, for `controlId` or page-level when undefined; false when no channel can take it. */
export type DiagnosticTransport = (message: DiagnosticMessage, controlId: string | undefined) => boolean;

export interface ScriptDiagnosticsOptions {
  transport: DiagnosticTransport;
  console?: DiagnosticConsole;
}

export interface ScriptDiagnostics {
  /** Reports one diagnostic. Throws TypeError when the descriptor or an argument is invalid. */
  report(descriptor: ScriptDiagnosticDescriptor, args: readonly DiagnosticArg[], options?: ReportOptions): void;
  /** Applies a connect of `controlId`: the console verbosity becomes `verbosity`, and its buffered entries and the page-level ones are sent. */
  connected(controlId: string, verbosity: Verbosity): void;
}

const WRITERS = { error: "error", warning: "warn", information: "info", debug: "debug" } as const;

const rank = (level: DiagnosticLevel | Verbosity): number =>
  level === "none" ? -1 : (DIAGNOSTIC_LEVELS as readonly string[]).indexOf(level);

function argText(arg: unknown, kind: string, name: string): string {
  if (typeof arg === "number" && (kind !== "count" || !Number.isSafeInteger(arg) || arg < 0)) {
    throw new TypeError(`Diagnostic argument ${name}: a number must be a count, a non-negative safe integer`);
  }
  const text = typeof arg === "number" ? String(arg) : arg;
  if (!isDiagnosticArg(kind, text)) throw new TypeError(`Diagnostic argument ${name} breaks the ${kind} rule that .NET replays it with`);
  return text;
}

/** The console text of a report: the template with each `{name}` replaced in one pass. */
export function formatDiagnostic(descriptor: ScriptDiagnosticDescriptor, args: readonly string[]): string {
  return descriptor.message.replace(/\{([A-Za-z0-9]+)\}/g, (placeholder, name: string) => {
    const index = descriptor.args.findIndex((arg) => arg.name === name);
    return index >= 0 && index < args.length ? args[index] : placeholder;
  });
}

interface Entry {
  controlId: string | undefined;
  message: DiagnosticMessage;
}

export function createScriptDiagnostics(options: ScriptDiagnosticsOptions): ScriptDiagnostics {
  const { transport, console: output = globalThis.console } = options ?? {};
  if (typeof transport !== "function") throw new TypeError("transport must be a function");
  if (Object.values(WRITERS).some((writer) => typeof output?.[writer] !== "function")) {
    throw new TypeError("console must have error, warn, info, and debug");
  }
  let threshold: Verbosity = "warning";
  let connectedOnce = false;
  const buffer: Entry[] = [];

  function keep(entry: Entry): void {
    if (buffer.length >= MAX_BUFFERED) {
      const waiting = connectedOnce ? buffer.findIndex((kept) => kept.controlId !== undefined) : -1;
      if (waiting < 0) return;
      buffer.splice(waiting, 1);
    }
    buffer.push(entry);
  }

  return {
    report(descriptor, args, reportOptions = {}) {
      if (!DIAGNOSTIC_LEVELS.includes(descriptor?.level) || typeof descriptor.message !== "string" || !Array.isArray(descriptor.args)) {
        throw new TypeError("descriptor must be a script diagnostic descriptor");
      }
      if (!Array.isArray(args) || args.length !== descriptor.args.length) {
        throw new TypeError(`${descriptor.id} takes ${descriptor.args.length} argument(s)`);
      }
      const { controlId, logged = false } = reportOptions;
      if (controlId !== undefined && typeof controlId !== "string") throw new TypeError("controlId must be a string");
      const texts = args.map((arg, index) => argText(arg, descriptor.args[index].kind, descriptor.args[index].name));
      const message: DiagnosticMessage = controlId === undefined
        ? { type: "diagnostic", id: descriptor.id, args: texts, scope: "page" }
        : { type: "diagnostic", id: descriptor.id, args: texts };
      serialize(message); // throws ProtocolError (a TypeError) for an id outside the script range

      if (!logged && rank(descriptor.level) <= rank(threshold)) {
        try {
          output[WRITERS[descriptor.level]](formatDiagnostic(descriptor, texts));
        } catch {
          // A console that throws must not take the report, or its caller, down with it.
        }
      }
      if (!transport(message, controlId)) keep({ controlId, message });
    },
    connected(controlId, verbosity) {
      if (!VERBOSITIES.includes(verbosity)) throw new TypeError("verbosity must be a catalog verbosity");
      threshold = verbosity;
      connectedOnce = true;
      const due = buffer.filter((entry) => entry.controlId === undefined || entry.controlId === controlId);
      for (const entry of due) buffer.splice(buffer.indexOf(entry), 1);
      for (const entry of due) transport(entry.message, controlId);
    },
  };
}
