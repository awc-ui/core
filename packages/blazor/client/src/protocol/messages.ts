// The closed AD-22 control-channel catalog, script side (AD-6, AD-22).
//
// These types are written by hand and kept identical to the C# records in
// Awc.Blazor.Internal.Protocol only by the golden fixtures in
// packages/blazor/protocol/fixtures/, which both test suites replay. Change the
// catalog only through a frozen-interface change (AD-20): edit both sides and
// the fixtures together.

/** The protocol version; equals `protocol` in `protocol/fixtures/catalog.json`. */
export const PROTOCOL_VERSION = 3;

/** Message kinds .NET sends to the script. Every one carries `stateVersion`. */
export const TO_SCRIPT_KINDS = Object.freeze(["connected", "snapshot", "value", "outcome", "submitDecision", "methodCall"] as const);

/** Message kinds the script sends to .NET. */
export const TO_DOTNET_KINDS = Object.freeze(["edit", "command", "notification", "nonEdit", "submitRequested", "submitAbandoned", "methodResult", "diagnostic"] as const);

export const VERBOSITIES = Object.freeze(["error", "warning", "information", "debug", "none"] as const);
export const VALUE_DIRECTIVES = Object.freeze(["apply", "ackOnly"] as const);
export const OUTCOME_KINDS = Object.freeze(["accepted", "rejected", "superseded", "cancelled", "disposed", "retryable"] as const);
export const SUBMIT_DECISIONS = Object.freeze(["release", "hold"] as const);
export const NON_EDIT_SOURCES = Object.freeze(["formReset", "stateRestore", "coreMethod", "structure"] as const);
export const METHOD_RESULT_STATUSES = Object.freeze(["ok", "notReady", "error"] as const);
export const DIAGNOSTIC_SCOPES = Object.freeze(["page"] as const);

export type ToScriptKind = (typeof TO_SCRIPT_KINDS)[number];
export type ToDotNetKind = (typeof TO_DOTNET_KINDS)[number];
export type Verbosity = (typeof VERBOSITIES)[number];
export type ValueDirective = (typeof VALUE_DIRECTIVES)[number];
export type OutcomeKind = (typeof OUTCOME_KINDS)[number];
export type SubmitDecision = (typeof SUBMIT_DECISIONS)[number];
export type NonEditSource = (typeof NON_EDIT_SOURCES)[number];
export type MethodResultStatus = (typeof METHOD_RESULT_STATUSES)[number];
export type DiagnosticScope = (typeof DIAGNOSTIC_SCOPES)[number];

/** Any JSON value. Numbers are finite. */
export type JsonValue = null | boolean | number | string | JsonValue[] | JsonObject;
export interface JsonObject {
  [key: string]: JsonValue;
}

/** A control value in Core's representation (AD-6). The script never converts it. */
export type WireValue = string | boolean | number | null | string[];

/** One registration-only child in a snapshot, in order (AD-4). */
export interface ChildEntry {
  key: string;
  data: JsonObject;
}

// .NET -> script. Counters are safe integers: stateVersion, sequence and
// correlationId are >= 1, generation and revision are >= 0.

export interface ConnectedMessage {
  type: "connected";
  stateVersion: number;
  /** The host environment name, for example "Development". */
  environment: string;
  verbosity: Verbosity;
}

export interface SnapshotMessage {
  type: "snapshot";
  stateVersion: number;
  generation: number;
  revision: number;
  presentation: JsonObject;
  children?: ChildEntry[];
}

interface ValueFields {
  type: "value";
  stateVersion: number;
  generation: number;
  revision: number;
  value: WireValue;
}

/** `sequence` is present exactly when `directive` is `ackOnly`. */
export type ValueMessage =
  | (ValueFields & { directive: "apply"; sequence?: never })
  | (ValueFields & { directive: "ackOnly"; sequence: number });

interface OutcomeFields {
  type: "outcome";
  stateVersion: number;
  sequence: number;
  bindingGeneration?: number;
  baseRevision?: number;
}

/** A normalized `value` is only present on an accepted outcome with edit coordinates. */
export type OutcomeMessage =
  | (OutcomeFields & { kind: "accepted"; value?: WireValue; message?: never })
  | (OutcomeFields & { kind: "rejected"; message?: string; value?: never })
  | (OutcomeFields & { kind: Exclude<OutcomeKind, "accepted" | "rejected">; message?: never; value?: never });

export interface SubmitDecisionMessage {
  type: "submitDecision";
  stateVersion: number;
  formKey: string;
  decision: SubmitDecision;
}

export interface MethodCallMessage {
  type: "methodCall";
  stateVersion: number;
  correlationId: number;
  name: string;
  args: JsonValue[];
}

// Script -> .NET.

/** The AD-6 Edit envelope. `controlId` is 32 lowercase hex digits. */
export interface EditMessage {
  type: "edit";
  controlId: string;
  bindingGeneration: number;
  baseRevision: number;
  sequence: number;
  value: WireValue;
  intent?: "retry";
}

export interface CommandMessage {
  type: "command";
  name: string;
  payload: JsonValue;
  childKey?: string;
}

export interface NotificationMessage {
  type: "notification";
  name: string;
  payload: JsonValue;
  childKey?: string;
}

interface NonEditFields {
  type: "nonEdit";
  value: WireValue;
}

/** `revision` is present exactly when `source` is `structure` (AD-7). */
export type NonEditMessage =
  | (NonEditFields & { source: "structure"; revision: number })
  | (NonEditFields & { source: Exclude<NonEditSource, "structure">; revision?: never });

export interface SubmitRequestedMessage {
  type: "submitRequested";
  formKey: string;
  /** The Control identity of the Md submitter, when there is one. */
  submitter?: string;
  /** The latest Edit issued for this submit on the receiving control channel. */
  after?: Pick<EditMessage, "bindingGeneration" | "baseRevision" | "sequence">;
}

export interface SubmitAbandonedMessage {
  type: "submitAbandoned";
  formKey: string;
}

interface MethodResultFields {
  type: "methodResult";
  correlationId: number;
}

/** `result` is present exactly when `status` is `ok`; it is `null` for a void method. */
export type MethodResultMessage =
  | (MethodResultFields & { status: "ok"; result: JsonValue })
  | (MethodResultFields & { status: Exclude<MethodResultStatus, "ok">; result?: never });

/**
 * A script diagnostic: its id and its arguments in registry order, counts as
 * decimal strings. `scope: "page"` marks one reported for no control, which
 * .NET counts against a separate replay budget (Story 1.15).
 */
export interface DiagnosticMessage {
  type: "diagnostic";
  id: string;
  args: string[];
  scope?: DiagnosticScope;
}

export type ToScriptMessage =
  | ConnectedMessage
  | SnapshotMessage
  | ValueMessage
  | OutcomeMessage
  | SubmitDecisionMessage
  | MethodCallMessage;

export type ToDotNetMessage =
  | EditMessage
  | CommandMessage
  | NotificationMessage
  | NonEditMessage
  | SubmitRequestedMessage
  | SubmitAbandonedMessage
  | MethodResultMessage
  | DiagnosticMessage;

export type ProtocolMessage = ToScriptMessage | ToDotNetMessage;

// Compile-time drift checks: each kind list names exactly the kinds of its union.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;
export type CatalogMatchesToScript = Assert<Same<ToScriptMessage["type"], ToScriptKind>>;
export type CatalogMatchesToDotNet = Assert<Same<ToDotNetMessage["type"], ToDotNetKind>>;
