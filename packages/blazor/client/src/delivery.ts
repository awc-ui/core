// The delivery layer over the channel registry (AD-6, FR-21, FR-64).
// .NET calls `module` through the signatures in protocol/fixtures/interop.json.
//
// Queue rules, one FIFO per .NET runtime (the runtime key is `connect`'s last
// argument; a page has at most one runtime of each):
// - `edit` builds the Edit when the user acts, so its envelope comes from the
//   last applied snapshot or value. A control has at most one Edit in flight;
//   a newer Edit replaces the control's held (not yet sent) Edit, unless a
//   command, notification or ordered checkbox toggle was queued after that held Edit.
//   The script never decides an outcome (AD-1): it sends an Edit even when
//   supersession looks certain.
// - A control's slot is released when the Edit's send settles: the reply was
//   applied, ignored as stale, or null.
// - A command, notification or ordered Edit goes out once, in order, when every earlier item
//   of its runtime has been sent and no Edit of that runtime is in flight, so
//   the Edits before it are answered first. Later items wait until its send
//   settles. A latest notification replaces an adjacent pending notification
//   of the same route, preserving its order relative to other messages.
// - Server sends that fit the invocation limit use Receive. Larger edits may
//   use a bounded Blob stream containing the same JSON. A message beyond its
//   limit leaves the queue without a wire invocation. WebAssembly stays inline.
// - Only a rejected interop call stops a control: it keeps its latest Edit
//   (`pendingEdit`, for Story 3.12), its other queued items are dropped, its
//   commands resolve "dropped", ControlStopped is reported, and it never holds
//   back another control. A reply that cannot be applied (outside the catalog,
//   or its handler threw) is reported as ReplyNotApplied; the message counts as
//   delivered and the control keeps working. A disconnect of the current
//   connection stops the control and keeps nothing; a replacing `connect`
//   starts it clean. A command or notification still in flight then resolves
//   "unknown", because .NET may have run it. Nothing is resent.
// - Calls made from `onMessage` while `connect` applies `connected` belong to
//   the new connection; they are queued once it is open.
// - Diagnostic sends bypass the queue (script-diagnostics.ts). A failure to
//   report never escapes into the queue or its caller.
import { createChannelRegistry, type ControlChannel, type DotNetEndpoint, type MessageHandler, type ReceiveResult, type SubmitWatermark } from "./channel";
import { diagnostics } from "./generated/diagnostics";
import type { EventSink } from "./listen";
import { parseToScript, serialize, toWellFormed } from "./protocol/codec";
import type { CommandMessage, DiagnosticMessage, EditMessage, JsonValue, MethodResultMessage, NonEditMessage, NotificationMessage, OutcomeMessage, SubmitAbandonedMessage, SubmitRequestedMessage, ToDotNetMessage, WireValue } from "./protocol/messages";
import {
  createScriptDiagnostics,
  isDiagnosticArg,
  type DiagnosticArg,
  type DiagnosticConsole,
  type ReportOptions,
  type ScriptDiagnosticDescriptor,
} from "./script-diagnostics";

/** The .NET runtimes a page can host, one of each at most; equals `runtimes` in interop.json. */
export const RUNTIMES = Object.freeze(["server", "webAssembly"] as const);
export type Runtime = (typeof RUNTIMES)[number];

/**
 * The largest message sent on the Server runtime: SignalR's default 32 768-byte
 * receive limit less 1 024 for the invocation envelope around the arguments.
 */
export const MESSAGE_LIMIT_BYTES = 32_768 - 1_024;
/** Matches JsControlChannel's ceiling, measured on the UTF-8 JSON stream. */
export const EDIT_STREAM_LIMIT_BYTES = 256 * 1024;

export interface EditStreamInterop {
  createReference(json: string): unknown;
  disposeReference(reference: unknown): void;
}

/** The tag reported for a control whose Core tag is not known: its Shell. */
export const UNKNOWN_TAG = "awc-shell";

/**
 * The result of a command or notification: "delivered" when its send settled,
 * "dropped" when it was never sent or its interop call was rejected, and
 * "unknown" when its control disconnected or reconnected while it was in
 * flight, so .NET may or may not have run it.
 */
export type DeliveryResult = "delivered" | "dropped" | "unknown";

/**
 * The bytes a message takes on the Server transport: the UTF-8 length of the
 * `Receive` argument list as JSON. Blazor Server's MessagePack protocol carries
 * it as one length-prefixed string; MESSAGE_LIMIT_BYTES leaves room for the
 * rest of the invocation.
 */
export function messageSize(json: string): number {
  return utf8Size(JSON.stringify([json]));
}

function utf8Size(text: string): number {
  let bytes = 0;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && index + 1 < text.length) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index++;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/** The module functions .NET calls, with the arities of interop.json. */
export interface DeliveryModule {
  /** Connects `controlId` through the registry under `runtime`'s queue. Throws TypeError for an unknown runtime key. */
  connect(controlId: string, connectionId: string, endpoint: DotNetEndpoint, connectedJson: string, runtime: string): void;
  receive(controlId: string, connectionId: string, payload: unknown): ReceiveResult;
  disconnect(controlId: string, connectionId: string): void;
}

export interface DeliveryOptions {
  onMessage: MessageHandler;
  onEditStopped?(controlId: string, connectionId: string): void;
  /** A new action may probe a failed command channel without replaying the old action. */
  canRecoverCommands?(controlId: string, connectionId: string): boolean;
  onEditSize?(controlId: string, connectionId: string, exceeded: boolean): void;
  editStreams?: EditStreamInterop;
  /** The endpoint returned without a terminal result for the current Edit. */
  onEditAdmitted?(controlId: string, connectionId: string, isCurrent: () => boolean): void;
  console?: DiagnosticConsole;
  /** The Server size limit; MESSAGE_LIMIT_BYTES by default. */
  limitBytes?: number;
  /** Browser adapter clock for a logical transport deadline. */
  transportDeadline?: {
    milliseconds: number;
    set(callback: () => void, milliseconds: number): number;
    clear(timer: number): void;
  };
}

export interface SubmitCut {
  readonly after?: SubmitWatermark;
}

export interface Delivery {
  readonly module: DeliveryModule;
  /** Queues an Edit for `value`; ignored for a control that is not connected. Throws TypeError for a value that is not a control value. */
  edit(controlId: string, value: WireValue): void;
  command(controlId: string, name: string, payload: JsonValue, childKey?: string): Promise<DeliveryResult>;
  notify(controlId: string, name: string, payload: JsonValue, childKey?: string): Promise<DeliveryResult>;
  report(descriptor: ScriptDiagnosticDescriptor, args: readonly DiagnosticArg[], options?: ReportOptions): void;
  /** Captures the last Edit offered on this connection, including a coalesced Edit still waiting in the queue. */
  submitCut(controlId: string, connectionId: string): SubmitCut | undefined;
  /** Start or abandon a submit attempt outside the Edit FIFO. */
  requestSubmit(controlId: string, connectionId: string, message: SubmitRequestedMessage | SubmitAbandonedMessage): Promise<void>;
  /** A method reply completes only the connection that requested it. */
  sendMethodResult(controlId: string, connectionId: string, message: MethodResultMessage): Promise<void>;
  /** A stopped control's retained Edit, for Story 3.12; undefined otherwise. */
  pendingEdit(controlId: string): EditMessage | undefined;
  /** The live unacknowledged edit on this connection, if any. */
  currentEdit(controlId: string, connectionId: string): EditMessage | undefined;
  /** Captures interrupted Server ownership; the one-shot callback runs only after confirmed restoration. */
  prepareReconnect(controlId: string, connectionId: string): (() => Promise<boolean>) | undefined;
  /** Revokes recovery permission without cancelling any in-flight call. */
  cancelReconnect(controlId: string, connectionId: string): void;
  /** Offers an explicit retry of the existing operation, with no new Edit sequence. */
  retryEdit(controlId: string, connectionId: string, offeredOnly?: boolean): Promise<boolean>;
  hasCurrentEdit(controlId: string, outcome: OutcomeMessage): boolean;
  isReconcilingEdit(controlId: string, outcome: OutcomeMessage): boolean;
  /** Returns the terminal outcome's matching, still-current draft at most once. */
  takeCurrentEdit(controlId: string, outcome: OutcomeMessage): EditMessage | undefined;
  forgetCurrentEdit(controlId: string, supersededEvents?: ReadonlySet<string>): void;
  retireSubmitWatermark(controlId: string, connectionId: string, cut: SubmitWatermark): void;
  /** The sink `listen` forwards one control's events to; its reports name `tag`. Throws TypeError for an invalid tag. */
  sink(controlId: string, tag: string): EventSink;
}

interface EditInvocation {
  readonly edit: EditMessage;
  /** Keep an old completion behind the retained-circuit reconciliation round trip. */
  reconciliation?: Promise<void>;
}

interface Control {
  readonly controlId: string;
  readonly connectionId: string;
  readonly queue: Queue;
  readonly transport: DotNetEndpoint;
  snapshotStateVersion: number;
  readonly sendStream?: (body: StreamedEditBody) => Promise<string | null>;
  /** Undefined while `connect` applies `connected`; calls made then wait in `early`. */
  channel: ControlChannel | undefined;
  early: Early[] | undefined;
  /** The Edit in flight, by identity, so a late settle of a released one changes nothing. */
  inFlight: EditMessage | undefined;
  inFlightCall?: EditInvocation;
  invalidatedInFlight?: EditMessage;
  /** Stopped by a rejected interop call; then `retained` is its latest Edit. */
  stopped: boolean;
  retained: EditMessage | undefined;
  latest: EditMessage | undefined;
  offered?: EditMessage;
  streamed?: EditMessage;
  recovering?: EditMessage;
  retryInFlight?: EditMessage;
  reconnectAttempt?: object;
  /** MessageTooLarge was reported and no message of the control has fit since. */
  tooLarge: boolean;
  oversizedEdit: boolean;
}

interface EditItem {
  kind: "edit";
  control: Control;
  message: EditMessage;
  tag: string;
  ordered: boolean;
}

interface EventItem {
  kind: "event";
  editWatermark?: SubmitWatermark;
  control: Control;
  snapshotStateVersion: number;
  message: CommandMessage | NotificationMessage | NonEditMessage;
  allowReply?: () => boolean;
  tag: string;
  resolve(result: DeliveryResult): void;
}

type Item = EditItem | EventItem;

interface StreamedEditBody {
  readonly json: string;
  readonly retryIntent: boolean;
}

type EditBody = "inline" | StreamedEditBody;

/** A call made while its control was connecting: run once it is open, or dropped if the connect fails. */
interface Early {
  run(): void;
  drop(): void;
}

interface Queue {
  readonly runtime: Runtime;
  items: Item[];
  /** The command or notification in flight; nothing later goes out until it settles. */
  event: EventItem | undefined;
  /** A combined value and command waits and releases like a command. */
  orderedEdit?: Control;
  /** The controls of this runtime with an Edit in flight. */
  editing: Set<Control>;
  pumping: boolean;
  again: boolean;
}

/** A rejected interop call, as opposed to a reply that could not be applied. */
class TransportFailure extends Error {
  constructor(readonly reason: unknown) {
    super("The .NET endpoint call failed");
    this.name = "TransportFailure";
  }
}

// Marks the endpoint's own rejections, so the queue can tell them from errors
// that applying the reply raised.
function transportOf(endpoint: DotNetEndpoint, deadline: DeliveryOptions["transportDeadline"]): DotNetEndpoint {
  return {
    invokeMethodAsync<T>(identifier: string, ...args: unknown[]): Promise<T> {
      let pending: Promise<T>;
      try {
        pending = endpoint.invokeMethodAsync<T>(identifier, ...args);
      } catch (error) {
        return Promise.reject(new TransportFailure(error));
      }
      const sent = Promise.resolve(pending).catch((error: unknown) => {
        throw new TransportFailure(error);
      });
      if (!deadline) return sent;
      return new Promise<T>((resolve, reject) => {
        const timer = deadline.set(() => {
          // The peer may still commit. Only an explicit, reconciled retry is safe.
          reject(new TransportFailure(new Error("The .NET endpoint did not respond before the deadline")));
        }, deadline.milliseconds);
        sent.then(value => {
          deadline.clear(timer);
          resolve(value);
        }, error => {
          deadline.clear(timer);
          reject(error);
        });
      });
    },
  };
}

function isRuntime(value: unknown): value is Runtime {
  return typeof value === "string" && (RUNTIMES as readonly string[]).includes(value);
}

export function createDelivery(options: DeliveryOptions): Delivery {
  const { onMessage, onEditStopped, onEditAdmitted, onEditSize, editStreams, console: output,
    limitBytes = MESSAGE_LIMIT_BYTES, transportDeadline } = options ?? {};
  if (typeof onMessage !== "function") throw new TypeError("onMessage must be a function");
  if (!Number.isSafeInteger(limitBytes) || limitBytes < 1) throw new TypeError("limitBytes must be a positive safe integer");

  const controls = new Map<string, Control>();
  const registry = createChannelRegistry({
    onMessage(message, controlId) {
      const control = controls.get(controlId);
      if (control && message.type === "snapshot") control.snapshotStateVersion = message.stateVersion;
      onMessage(message, controlId);
    },
  });
  const queues = new Map<Runtime, Queue>();

  const queueOf = (runtime: Runtime): Queue => {
    let queue = queues.get(runtime);
    if (!queue) {
      queue = { runtime, items: [], event: undefined, editing: new Set(), pumping: false, again: false };
      queues.set(runtime, queue);
    }
    return queue;
  };

  const usable = (control: Control | undefined) => (control?.channel && !control.stopped ? control : undefined);

  // The control's channel; otherwise a usable one of its runtime, then any.
  function sendDiagnostic(message: DiagnosticMessage, controlId: string | undefined): boolean {
    const named = controlId === undefined ? undefined : controls.get(controlId);
    let target = usable(named);
    for (const control of controls.values()) {
      if (target) break;
      if (named && control.queue === named.queue) target = usable(control);
    }
    for (const control of controls.values()) {
      if (target) break;
      target = usable(control);
    }
    if (!target?.channel) return false;
    // An oversized diagnostic is dropped quietly: reporting it would be a diagnostic too.
    if (target.queue.runtime !== "server" || messageSize(serialize(message)) <= limitBytes) {
      target.channel.send(message).catch(() => undefined);
    }
    return true;
  }

  const reporter = createScriptDiagnostics({ transport: sendDiagnostic, ...(output === undefined ? {} : { console: output }) });

  // The queue's own reports never throw into it.
  function safeReport(descriptor: ScriptDiagnosticDescriptor, args: readonly DiagnosticArg[], controlId: string): void {
    try {
      reporter.report(descriptor, args, { controlId });
    } catch {
      // Nothing is left to report through.
    }
  }

  function reportOversized(control: Control, type: string, tag: string, size: number, limit: number): void {
    if (control.tooLarge) return;
    control.tooLarge = true;
    safeReport(diagnostics.messageTooLarge, [type, tag, size, limit], control.controlId);
  }

  function fits(item: EventItem): boolean {
    const { control, message } = item;
    if (control.queue.runtime !== "server") return true;
    const size = messageSize(serialize(message));
    if (size > limitBytes) {
      reportOversized(control, message.type, item.tag, size, limitBytes);
      return false;
    }
    control.tooLarge = false;
    return true;
  }

  function prepareEdit(control: Control, message: EditMessage, tag: string, retransmit = false): EditBody | undefined {
    if (control.queue.runtime !== "server") return "inline";
    const json = serialize(message);
    const size = messageSize(json);
    let body: EditBody | undefined;
    let rejectedSize = size;
    let limit = limitBytes;
    if (size <= limitBytes) {
      body = "inline";
    } else if (control.sendStream) {
      const { intent, ...original } = message;
      const streamJson = intent === undefined ? json : serialize(original);
      limit = EDIT_STREAM_LIMIT_BYTES;
      rejectedSize = utf8Size(streamJson);
      if (rejectedSize <= limit) {
        body = { json: streamJson, retryIntent: intent === "retry" && !retransmit };
      }
    }
    if (body) control.tooLarge = false;
    else reportOversized(control, "edit", tag, rejectedSize, limit);
    const exceeded = body === undefined;
    if (control.latest?.sequence === message.sequence && control.channel?.isCurrentEdit(message) &&
        control.oversizedEdit !== exceeded) {
      control.oversizedEdit = exceeded;
      try { onEditSize?.(control.controlId, control.connectionId, exceeded); }
      catch { safeReport(diagnostics.replyNotApplied, ["edit", tag], control.controlId); }
    }
    return body;
  }

  function sendPreparedEdit(channel: ControlChannel, control: Control, message: EditMessage, body: EditBody, invocation?: EditInvocation) {
    const sendStream = control.sendStream;
    if (!invocation) return channel.send(message, undefined, body !== "inline" && sendStream ? () => sendStream(body) : undefined);
    return channel.send(message, undefined, async () => {
      let reply: string | null;
      try {
        reply = await (body !== "inline" && sendStream ? sendStream(body)
          : control.transport.invokeMethodAsync<string | null>("Receive", serialize(message)));
      } catch (error) {
        while (invocation.reconciliation) await invocation.reconciliation;
        if (control.inFlightCall !== invocation) return null;
        throw error;
      }
      while (invocation.reconciliation) await invocation.reconciliation;
      // A reconciled invocation cannot feed an old payload into the version gate.
      return control.inFlightCall === invocation ? reply : null;
    });
  }

  function pump(queue: Queue): void {
    if (queue.pumping) {
      queue.again = true;
      return;
    }
    queue.pumping = true;
    try {
      do {
        queue.again = false;
        step(queue);
      } while (queue.again);
    } finally {
      queue.pumping = false;
    }
  }

  function step(queue: Queue): void {
    let index = 0;
    while (index < queue.items.length && !queue.event && !queue.orderedEdit) {
      const item = queue.items[index];
      if (item.kind === "edit") {
        if (item.ordered && (index > 0 || queue.editing.size > 0)) return;
        if (item.control.inFlight) {
          index++;
          continue;
        }
        queue.items.splice(index, 1);
        sendEdit(queue, item);
        continue;
      }
      // A command or notification: every earlier item sent, and no Edit in flight.
      if (index > 0 || queue.editing.size > 0) return;
      queue.items.splice(0, 1);
      sendEvent(queue, item);
    }
  }

  function sendEdit(queue: Queue, item: EditItem): void {
    const { control, message } = item;
    const channel = control.channel;
    if (!channel) return;
    const token = message;
    const invocation: EditInvocation = { edit: message };
    let sent: Promise<ReceiveResult | null>;
    try {
      const body = prepareEdit(control, message, item.tag);
      if (body === undefined) return;
      // Interop can synchronously remove or replace this control.
      control.inFlight = token;
      control.inFlightCall = invocation;
      control.invalidatedInFlight = undefined;
      queue.editing.add(control);
      if (item.ordered) queue.orderedEdit = control;
      control.offered = message;
      control.streamed = body === "inline" ? undefined : message;
      sent = sendPreparedEdit(channel, control, message, body, invocation);
    } catch {
      if (control.inFlight === token) release(queue, control);
      return;
    }
    sent.then(
      () => {
        if (control.inFlightCall !== invocation) return;
        const isCurrent = () => controls.get(control.controlId) === control && !control.stopped &&
          control.latest === message && channel.isCurrentEdit(message);
        try {
          if (onEditAdmitted && isCurrent()) {
            onEditAdmitted(control.controlId, control.connectionId, isCurrent);
          }
        } catch {
          safeReport(diagnostics.replyNotApplied, ["edit", item.tag], control.controlId);
        } finally {
          release(queue, control);
        }
      },
      (error: unknown) => {
        if (control.inFlightCall !== invocation) return;
        if (control.invalidatedInFlight === token) {
          release(queue, control);
        } else if (error instanceof TransportFailure) {
          stop(control, message, item.tag);
        } else {
          safeReport(diagnostics.replyNotApplied, ["edit", item.tag], control.controlId);
          release(queue, control);
        }
      },
    );
  }

  function release(queue: Queue, control: Control): void {
    control.inFlight = undefined;
    control.inFlightCall = undefined;
    control.invalidatedInFlight = undefined;
    queue.editing.delete(control);
    if (queue.orderedEdit === control) queue.orderedEdit = undefined;
    pump(queue);
  }

  function sendEvent(queue: Queue, item: EventItem): void {
    const { control, message } = item;
    const channel = control.channel;
    let sent: Promise<ReceiveResult | null>;
    try {
      if (!channel || !fits(item)) {
        item.resolve("dropped");
        return;
      }
      queue.event = item;
      item.editWatermark = channel.submitWatermark;
      sent = channel.send(message, item.allowReply);
    } catch {
      if (queue.event === item) queue.event = undefined;
      item.resolve("dropped");
      return;
    }
    sent.then(
      () => {
        if (queue.event !== item) return;
        queue.event = undefined;
        item.resolve("delivered");
        pump(queue);
      },
      (error: unknown) => {
        if (queue.event !== item) return;
        queue.event = undefined;
        if (error instanceof TransportFailure) {
          item.resolve("dropped");
          stop(control, undefined, item.tag, message.type);
        } else {
          item.resolve("delivered");
          safeReport(diagnostics.replyNotApplied, [message.type, item.tag], control.controlId);
          pump(queue);
        }
      },
    );
  }

  // Removes the control from its queue: its queued events resolve "dropped",
  // one in flight resolves `inFlight`, and its newest Edit (the failed one or a
  // later held one) is returned.
  function detach(control: Control, failed: EditMessage | undefined, inFlight: DeliveryResult): EditMessage | undefined {
    const queue = control.queue;
    let latest = failed;
    queue.items = queue.items.filter((item) => {
      if (item.control !== control) return true;
      if (item.kind === "edit") latest = item.message;
      else item.resolve("dropped");
      return false;
    });
    if (queue.event?.control === control) {
      const event = queue.event;
      queue.event = undefined;
      event.resolve(inFlight);
    }
    control.inFlight = undefined;
    control.inFlightCall = undefined;
    queue.editing.delete(control);
    if (queue.orderedEdit === control) queue.orderedEdit = undefined;
    return latest;
  }

  // An interop call was rejected: only this control stops.
  function stop(control: Control, failed: EditMessage | undefined, tag: string, messageType: string = "edit"): void {
    const detached = detach(control, failed, "dropped");
    control.retained = control.latest ?? detached;
    control.stopped = true;
    safeReport(diagnostics.controlStopped, [tag, messageType], control.controlId);
    if (control.retained) reportStoppedEdit(control, messageType, tag);
    pump(control.queue);
  }

  function reportStoppedEdit(control: Control, messageType: string, tag: string): void {
    try {
      onEditStopped?.(control.controlId, control.connectionId);
    } catch {
      safeReport(diagnostics.replyNotApplied, [messageType, tag], control.controlId);
    }
  }

  function discard(control: Control): void {
    detach(control, undefined, "unknown");
    control.retained = undefined;
    pump(control.queue);
  }

  async function retryEditMessage(control: Control, channel: ControlChannel, edit: EditMessage, reconcileInFlight = false): Promise<boolean> {
    // An edit held behind a failed request has no journal entry to reconcile.
    // Admit it only on the same still-current connection and binding.
    const request: EditMessage = reconcileInFlight || control.offered === edit ? { ...edit, intent: "retry" } : edit;
    const retransmit = control.stopped && control.streamed === edit;
    const body = prepareEdit(control, request, UNKNOWN_TAG, retransmit);
    if (body === undefined) return false;
    control.recovering = edit;
    control.retryInFlight = edit;
    control.offered = edit;
    control.streamed = body === "inline" ? undefined : edit;
    try {
      await sendPreparedEdit(channel, control, request, body);
    } catch (error) {
      if (control.recovering === edit) control.recovering = undefined;
      throw error;
    } finally {
      if (control.retryInFlight === edit) control.retryInFlight = undefined;
    }
    return controls.get(control.controlId) === control;
  }

  function matchingEdit(control: Control | undefined, outcome: OutcomeMessage): EditMessage | undefined {
    const edit = control?.latest;
    if (!edit || !control?.channel?.isCurrentEdit(edit) || edit.sequence !== outcome.sequence ||
        (outcome.bindingGeneration !== undefined &&
          (edit.bindingGeneration !== outcome.bindingGeneration || edit.baseRevision !== outcome.baseRevision))) return;
    return edit;
  }

  function queueEdit(controlId: string, value: WireValue, tag: string, ordered = false): void {
    const control = controls.get(controlId);
    if (!control) return;
    if (!control.channel) {
      control.early?.push({ run: () => queueEdit(controlId, value, tag, ordered), drop: () => undefined });
      return;
    }
    const message = control.channel.createEdit(value);
    control.latest = message;
    if (control.stopped) {
      // A notification or command may have stopped the control before it had
      // a draft. Show the recovery action as soon as there is input to retain.
      const needsNotice = !control.retained || control.oversizedEdit;
      control.retained = message;
      if (prepareEdit(control, message, tag) !== undefined && needsNotice) {
        reportStoppedEdit(control, "edit", tag);
      }
      return;
    }
    const queue = control.queue;
    let held = -1;
    for (let index = ordered ? -1 : queue.items.length - 1; index >= 0; index--) {
      const item = queue.items[index];
      if (item.kind === "event" || item.ordered) break;
      if (item.control === control) {
        held = index;
        break;
      }
    }
    if (held >= 0) Object.assign(queue.items[held], { message, tag });
    else queue.items.push({ kind: "edit", control, message, tag, ordered });
    pump(queue);
  }

  function queueEvent(
    type: "command" | "notification",
    controlId: string,
    name: string,
    payload: JsonValue,
    childKey: string | undefined,
    tag: string,
    frequency?: "latest",
  ): Promise<DeliveryResult> {
    const message: CommandMessage | NotificationMessage = childKey === undefined
      ? { type, name, payload }
      : { type, name, payload, childKey };
    return queueMessage(controlId, message, tag, undefined, frequency);
  }

  function queueMessage(
    controlId: string, message: EventItem["message"], tag: string, allowReply?: () => boolean, frequency?: "latest",
  ): Promise<DeliveryResult> {
    serialize(message); // throws ProtocolError (a TypeError) for a message outside the catalog
    const control = controls.get(controlId);
    if (!control) return Promise.resolve("dropped");
    const recover = message.type === "command" && !control.retained &&
      options.canRecoverCommands?.(controlId, control.connectionId);
    if (control.stopped) {
      if (!recover) return Promise.resolve("dropped");
      control.stopped = false;
    } else if (recover) {
      const { queue, snapshotStateVersion } = control;
      const interrupted = queue.event;
      // A newer managed snapshot can reach the browser after the earlier
      // invocation lost its response. A fresh action may resume the queue,
      // but never replays the invocation or other actions admitted before it.
      if (interrupted?.control === control && interrupted.snapshotStateVersion < snapshotStateVersion) {
        queue.event = undefined;
        interrupted.resolve("unknown");
        for (let index = queue.items.length - 1; index >= 0; index--) {
          const stale = queue.items[index];
          if (stale.kind !== "event" || stale.control !== control || stale.snapshotStateVersion >= snapshotStateVersion) continue;
          queue.items.splice(index, 1);
          stale.resolve("dropped");
        }
      }
    }
    return new Promise<DeliveryResult>((resolve) => {
      let settled = false;
      const once = (result: DeliveryResult) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };
      const item: EventItem = {
        kind: "event", control, message, tag, snapshotStateVersion: control.snapshotStateVersion,
        resolve: once, ...(allowReply && { allowReply }),
      };
      const enqueue = () => {
        if (controls.get(controlId) !== control || control.stopped) {
          once("dropped");
          return;
        }
        const pending = control.queue.items;
        const previous = pending[pending.length - 1];
        if (frequency === "latest" && message.type === "notification" &&
            previous?.kind === "event" && previous.control === control &&
            previous.message.type === "notification" && previous.message.name === message.name &&
            previous.message.childKey === message.childKey) {
          previous.resolve("dropped");
          pending[pending.length - 1] = item;
        } else {
          pending.push(item);
        }
        pump(control.queue);
      };
      if (control.channel) enqueue();
      else control.early?.push({ run: enqueue, drop: () => once("dropped") });
    });
  }

  const module: DeliveryModule = {
    connect(controlId, connectionId, endpoint, connectedJson, runtime) {
      if (!isRuntime(runtime)) throw new TypeError(`runtime must be one of ${RUNTIMES.join(", ")}`);
      if (typeof endpoint?.invokeMethodAsync !== "function") throw new TypeError("endpoint must be a .NET object reference");
      const previous = controls.get(controlId);
      const transport = transportOf(endpoint, transportDeadline);
      const sendStream = runtime === "server" && editStreams ? async (body: StreamedEditBody): Promise<string | null> => {
        let reference: unknown;
        try {
          reference = editStreams.createReference(body.json);
          return await transport.invokeMethodAsync<string | null>("ReceiveEditStream", reference, body.retryIntent);
        } catch (error) {
          throw error instanceof TransportFailure ? error : new TransportFailure(error);
        } finally {
          // The deadline may expire after admission. Retire the local stream
          // reference while leaving retry to reconcile the original Edit.
          if (reference !== undefined) {
            try { editStreams.disposeReference(reference); } catch { /* The runtime may have released it. */ }
          }
        }
      } : undefined;
      const control: Control = {
        controlId,
        connectionId,
        queue: queueOf(runtime),
        transport,
        snapshotStateVersion: 0,
        ...(sendStream && { sendStream }),
        channel: undefined,
        early: [],
        inFlight: undefined,
        stopped: false,
        retained: undefined,
        latest: undefined,
        tooLarge: false,
        oversizedEdit: false,
      };
      // Current before `connected` is applied, so onMessage's calls reach the new connection.
      controls.set(controlId, control);
      let channel: ControlChannel;
      try {
        channel = registry.connect(controlId, connectionId, transport, connectedJson);
      } catch (error) {
        if (previous) controls.set(controlId, previous);
        else controls.delete(controlId);
        const dropped = control.early ?? [];
        control.early = undefined;
        for (const call of dropped) call.drop();
        throw error;
      }
      const early = control.early ?? [];
      control.channel = channel;
      control.early = undefined;
      if (previous) discard(previous);
      const message = parseToScript(connectedJson);
      if (message.type === "connected") {
        try {
          reporter.connected(controlId, message.verbosity);
        } catch {
          // The verbosity was validated by the registry; nothing else can fail here.
        }
      }
      for (const call of early) call.run();
    },
    receive(controlId, connectionId, payload) {
      return registry.receive(controlId, connectionId, payload);
    },
    disconnect(controlId, connectionId) {
      registry.disconnect(controlId, connectionId);
      const control = controls.get(controlId);
      if (control?.connectionId !== connectionId || !control.channel) return;
      controls.delete(controlId);
      discard(control);
    },
  };

  const delivery: Delivery = {
    module,
    edit(controlId, value) {
      queueEdit(controlId, value, UNKNOWN_TAG);
    },
    command(controlId, name, payload, childKey) {
      return queueEvent("command", controlId, name, payload, childKey, UNKNOWN_TAG);
    },
    notify(controlId, name, payload, childKey) {
      return queueEvent("notification", controlId, name, payload, childKey, UNKNOWN_TAG);
    },
    report(descriptor, args, reportOptions) {
      reporter.report(descriptor, args, reportOptions);
    },
    submitCut(controlId, connectionId) {
      const control = controls.get(controlId);
      if (!control?.channel || control.stopped || control.connectionId !== connectionId) return;
      const after = control.channel.submitWatermark;
      return after ? { after } : {};
    },
    async requestSubmit(controlId, connectionId, message) {
      const control = controls.get(controlId);
      if (!control?.channel || control.connectionId !== connectionId) return;
      if (control.stopped && message.type === "submitRequested") return;
      if (control.queue.runtime === "server" && messageSize(serialize(message)) > limitBytes) return;
      await control.channel.send(message);
    },
    async sendMethodResult(controlId, connectionId, message) {
      const control = controls.get(controlId);
      if (control?.connectionId === connectionId) await control.channel?.send(message);
    },
    pendingEdit(controlId) {
      const control = controls.get(controlId);
      return control?.stopped ? control.retained : undefined;
    },
    currentEdit(controlId, connectionId) {
      const control = controls.get(controlId);
      const edit = control?.latest;
      if (control?.connectionId === connectionId && edit && control.channel?.isCurrentEdit(edit)) return edit;
    },
    prepareReconnect(controlId, connectionId) {
      const control = controls.get(controlId);
      const channel = control?.channel;
      if (!control || !channel || control.connectionId !== connectionId || control.queue.runtime !== "server") return;
      const interrupted = control.queue.event;
      const invocation = control.inFlightCall;
      const offered = control.offered;
      const watermark = channel.submitWatermark;
      const attempt = control.reconnectAttempt = {};
      let restored = false;
      const sameBinding = (cut: SubmitWatermark | undefined) => {
        const current = channel.submitWatermark;
        return !!cut && !!current && cut.bindingGeneration === current.bindingGeneration && cut.baseRevision === current.baseRevision;
      };
      const isCurrent = () => controls.get(controlId) === control && control.channel === channel &&
        control.reconnectAttempt === attempt && sameBinding(watermark);
      const retire = () => {
        if (!isCurrent() || interrupted?.control !== control || control.queue.event !== interrupted ||
            !sameBinding(interrupted.editWatermark)) return false;
        control.queue.event = undefined;
        interrupted.resolve("unknown");
        pump(control.queue);
        return true;
      };
      return async () => {
        if (restored) return false;
        restored = true;
        if (!isCurrent()) return false;
        if (control.retryInFlight) return false;
        if (control.inFlight) {
          if (!invocation || control.inFlightCall !== invocation || !sameBinding(invocation.edit)) return false;
          let finish!: () => void;
          const reconciliation = new Promise<void>(resolve => { finish = resolve; });
          invocation.reconciliation = reconciliation;
          try {
            const recovered = await retryEditMessage(control, channel, invocation.edit, true);
            if (!recovered || !isCurrent() || control.inFlightCall !== invocation) return false;
            release(control.queue, control);
            return true;
          } finally {
            if (invocation.reconciliation === reconciliation) invocation.reconciliation = undefined;
            finish();
          }
        }
        // Only a terminal/absent offered edit can skip reconciliation. A newer
        // queued draft does not settle the operation captured at interruption.
        if (!offered || !control.offered) {
          return interrupted?.message.type === "notification" && retire();
        }
        if (control.offered !== offered || control.recovering === offered || !sameBinding(offered)) return false;
        const recovered = await retryEditMessage(control, channel, offered);
        // Pending edits still require a successful reconciliation round trip.
        // A callback started since interruption must retain its own queue slot.
        if (recovered) retire();
        return recovered && isCurrent();
      };
    },
    cancelReconnect(controlId, connectionId) {
      const control = controls.get(controlId);
      if (control?.connectionId === connectionId && control.queue.runtime === "server") {
        control.reconnectAttempt = undefined;
      }
    },
    async retryEdit(controlId, connectionId, offeredOnly = false) {
      const control = controls.get(controlId);
      const channel = control?.channel;
      const edit = control?.latest;
      if (!control || !channel || control.connectionId !== connectionId || !edit || !channel.isCurrentEdit(edit) ||
          control.inFlight || control.retryInFlight) return false;
      if (offeredOnly && (control.queue.runtime !== "server" || control.offered !== edit || control.recovering === edit)) return false;
      return retryEditMessage(control, channel, edit);
    },
    hasCurrentEdit(controlId, outcome) {
      return matchingEdit(controls.get(controlId), outcome) !== undefined;
    },
    isReconcilingEdit(controlId, outcome) {
      const control = controls.get(controlId);
      const edit = matchingEdit(control, outcome);
      return !!edit && control?.recovering === edit;
    },
    takeCurrentEdit(controlId, outcome) {
      const control = controls.get(controlId);
      const edit = matchingEdit(control, outcome);
      if (!control || !edit) return;
      control.latest = undefined;
      control.offered = undefined;
      const recovered = control.recovering === edit;
      if (control.retained === edit || recovered) {
        control.recovering = undefined;
        control.retained = undefined;
        control.stopped = false;
      }
      if (recovered && control.inFlight === edit && !control.inFlightCall?.reconciliation) release(control.queue, control);
      return edit;
    },
    retireSubmitWatermark(controlId, connectionId, cut) {
      const control = controls.get(controlId);
      if (control?.connectionId === connectionId) control.channel?.retireSubmitWatermark(cut);
    },
    forgetCurrentEdit(controlId, supersededEvents) {
      const control = controls.get(controlId);
      if (!control) return;
      // An old invocation may still be settling, but it no longer owns failure recovery for this binding.
      control.invalidatedInFlight = control.inFlight;
      control.queue.items = control.queue.items.filter(item => {
        if (item.control !== control) return true;
        if (item.kind === "edit") return false;
        const { message } = item;
        if ((message.type === "command" || message.type === "notification") && supersededEvents?.has(message.name)) {
          item.resolve("dropped");
          return false;
        }
        return true;
      });
      control.latest = undefined;
      control.oversizedEdit = false;
      control.offered = undefined;
      control.streamed = undefined;
      control.recovering = undefined;
      control.retained = undefined;
      control.stopped = false;
    },
    sink(controlId, tag) {
      if (typeof controlId !== "string") throw new TypeError("controlId must be a string");
      if (!isDiagnosticArg("tag", tag)) throw new TypeError("tag must be a custom element name");
      return {
        tag,
        edit: (value, options) => queueEdit(controlId, value, tag, options?.coalesce === false),
        nonEdit: (message, allowReply) => {
          const value = typeof message.value === "string" ? toWellFormed(message.value) : message.value;
          void queueMessage(controlId, { ...message, value }, tag, allowReply);
        },
        command: (name, payload, childKey) => queueEvent("command", controlId, name, payload, childKey, tag),
        notify: (name, payload, childKey, frequency) => queueEvent("notification", controlId, name, payload, childKey, tag, frequency),
        report: (descriptor, args) => reporter.report(descriptor, args, { controlId }),
      };
    },
  };
  return delivery;
}
