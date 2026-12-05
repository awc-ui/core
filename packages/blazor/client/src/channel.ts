// The script end of the per-control channel (AD-6, AD-22). Messages cross
// interop as JSON. Larger Server edits may carry the same JSON in a bounded stream.
//
// - Every .NET-to-script message carries a stateVersion. A channel applies a
//   message only when its stateVersion is above the last one it applied, whether
//   it arrives through `receive` or as the reply to a `send`; anything else is
//   "ignored" and changes nothing. The gate advances only once the handler
//   returns, so a handler that throws leaves the channel as it was.
// - `connected` is applied only by the registry's `connect`; arriving any other
//   way it is a Library bug.
// - `createEdit` builds the AD-6 Edit envelope from the generation and revision
//   of the last applied snapshot or value (0 and 0 before any) and the next
//   sequence. The sequence never resets for a Control identity, including
//   across a reconnect through the registry.
// - Each .NET connect has its own connection id. The registry delivers
//   `receive` and `disconnect` only for the current connection of a control,
//   so a superseded .NET channel can neither feed nor close its replacement.
// - Input from .NET that is outside the catalog is a Library bug and throws
//   TypeError; nothing is applied.
import { checkWireValue, decodeToScriptObject, isControlId, parseToScript, serialize, toWellFormed } from "./protocol/codec";
import {
  TO_DOTNET_KINDS,
  type ConnectedMessage,
  type EditMessage,
  type ToDotNetMessage,
  type ToScriptMessage,
  type WireValue,
} from "./protocol/messages";

/** The result of offering a .NET-to-script message to a channel. */
export type ReceiveResult = "applied" | "ignored";

/** Called once for every applied message. */
export type MessageHandler = (message: ToScriptMessage, controlId: string) => void;

/** The part of Blazor's `DotNetObjectReference` the channel calls. */
export interface DotNetEndpoint {
  invokeMethodAsync<T>(methodIdentifier: string, ...args: unknown[]): Promise<T>;
}

export interface ControlChannelOptions {
  controlId: string;
  dotnet: DotNetEndpoint;
  onMessage: MessageHandler;
  /** The last Edit sequence already used by this Control identity; 0 when none. */
  lastSequence?: number;
}

export type SubmitWatermark = Pick<EditMessage, "bindingGeneration" | "baseRevision" | "sequence">;

export interface ControlChannel {
  readonly controlId: string;
  /** The last Edit sequence this channel created or inherited. */
  readonly lastSequence: number;
  /** The newest issued Edit in the current binding, even if already acknowledged. */
  readonly submitWatermark: SubmitWatermark | undefined;
  retireSubmitWatermark(cut: SubmitWatermark): void;
  /** Offers a .NET-to-script message. Throws TypeError when it is outside the catalog or is `connected`. */
  receive(payload: unknown): ReceiveResult;
  /**
   * Builds the next Edit for `value`. A lone surrogate in a string becomes
   * U+FFFD, so user input is never dropped. Throws TypeError when `value` is
   * not a control value.
   */
  createEdit(value: WireValue): EditMessage;
  /** True only while this is the newest edit and its binding coordinates remain current. */
  isCurrentEdit(edit: EditMessage): boolean;
  /**
   * Sends a script-to-.NET message through `Receive` and offers the reply, if
   * any, to the same stateVersion gate. Resolves to the reply's result, or null
   * when .NET replied with nothing or the channel is closed. An Edit must be
   * one this channel's `createEdit` issued (or a resend of an earlier one).
   */
  send(message: ToDotNetMessage, allowNonEditReply?: () => boolean,
    sendStream?: () => Promise<string | null>): Promise<ReceiveResult | null>;
  /** Stops the channel: later messages and replies are ignored and sends resolve null. */
  close(): void;
}

const RECEIVE = "Receive";

function isSequence(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function wellFormed(value: unknown): unknown {
  if (typeof value === "string") return toWellFormed(value);
  return Array.isArray(value) ? value.map((item: unknown) => (typeof item === "string" ? toWellFormed(item) : item)) : value;
}

interface OpenChannel {
  channel: ControlChannel;
  /** Applies the channel's `connected` message through the gate. */
  open(message: ConnectedMessage): ReceiveResult;
}

function openChannel(options: ControlChannelOptions): OpenChannel {
  const { controlId, dotnet, onMessage, lastSequence = 0 } = options ?? {};
  if (!isControlId(controlId)) throw new TypeError("controlId must be 32 lowercase hex digits");
  if (typeof dotnet?.invokeMethodAsync !== "function") throw new TypeError("dotnet must be a .NET object reference");
  if (typeof onMessage !== "function") throw new TypeError("onMessage must be a function");
  if (!isSequence(lastSequence)) throw new TypeError("lastSequence must be a safe integer of at least 0");

  let applied = 0;
  let generation = 0;
  let revision = 0;
  let sequence = lastSequence;
  let hasEditInBinding = false;
  let closed = false;

  function apply(message: ToScriptMessage): ReceiveResult {
    if (closed || message.stateVersion <= applied) return "ignored";
    onMessage(message, controlId);
    // Advance only after the handler returned. A newer message the handler
    // applied re-entrantly keeps its place.
    if (message.stateVersion > applied) {
      applied = message.stateVersion;
      if (message.type === "snapshot" || message.type === "value") {
        if (generation !== message.generation || revision !== message.revision) hasEditInBinding = false;
        generation = message.generation;
        revision = message.revision;
      }
    }
    return "applied";
  }

  function offer(message: ToScriptMessage): ReceiveResult {
    if (message.type === "connected") throw new TypeError("connected arrives only through connect");
    return apply(message);
  }

  const channel: ControlChannel = {
    controlId,
    get lastSequence() {
      return sequence;
    },
    get submitWatermark() {
      if (closed || !hasEditInBinding) return;
      return { bindingGeneration: generation, baseRevision: revision, sequence };
    },
    retireSubmitWatermark(cut) {
      if (cut.bindingGeneration === generation && cut.baseRevision === revision && cut.sequence === sequence) {
        hasEditInBinding = false;
      }
    },
    receive(payload) {
      if (closed) return "ignored";
      return offer(typeof payload === "string" ? parseToScript(payload) : decodeToScriptObject(payload));
    },
    createEdit(value) {
      if (closed) throw new Error("The control channel is closed");
      const checked = checkWireValue(wellFormed(value));
      if (sequence >= Number.MAX_SAFE_INTEGER) throw new RangeError("The Edit sequence is exhausted");
      sequence += 1;
      hasEditInBinding = true;
      return { type: "edit", controlId, bindingGeneration: generation, baseRevision: revision, sequence, value: checked };
    },
    isCurrentEdit(edit) {
      return !closed && edit.sequence === sequence && edit.bindingGeneration === generation && edit.baseRevision === revision;
    },
    async send(message, allowNonEditReply, sendStream) {
      if (closed) return null;
      const type: unknown = message?.type;
      if (typeof type !== "string" || !(TO_DOTNET_KINDS as readonly string[]).includes(type)) {
        throw new TypeError("send takes a script-to-.NET message");
      }
      if (message.type === "edit") {
        if (message.controlId !== controlId) throw new TypeError("edit.controlId must be the channel's controlId");
        if (message.sequence > sequence) throw new TypeError("edit.sequence was not issued by createEdit");
      }
      if (sendStream && type !== "edit") throw new TypeError("Only Edits can use a stream");
      const json = serialize(message);
      let reply: unknown;
      try {
        reply = await (sendStream ? sendStream() : dotnet.invokeMethodAsync<unknown>(RECEIVE, json));
      } catch (error) {
        if (closed) return null;
        throw error;
      }
      if (closed || reply === null || reply === undefined) return null;
      if (typeof reply !== "string") throw new TypeError("Receive must reply with a JSON string or null");
      const received = parseToScript(reply);
      if (message.type === "nonEdit" && (received.type === "value" || received.type === "snapshot")) {
        const older = received.generation < generation ||
          (received.generation === generation && received.revision < revision);
        const sameVersion = received.generation === generation && received.revision === revision;
        // A browser reset repairs only its own draft. A later Edit may have
        // already changed the editor while this same-version reply was in flight.
        if (older || (sameVersion && allowNonEditReply?.() === false)) return "ignored";
      }
      return offer(received);
    },
    close() {
      closed = true;
    },
  };

  return {
    channel,
    open(message) {
      return apply(message);
    },
  };
}

export function createControlChannel(options: ControlChannelOptions): ControlChannel {
  return openChannel(options).channel;
}

export interface ChannelRegistryOptions {
  onMessage: MessageHandler;
}

/**
 * The per-control channels of a page. .NET does not call it directly: it calls
 * `delivery.module` (client/src/delivery.ts, `protocol/fixtures/interop.json`),
 * which wraps the registry and adds the runtime key to `connect`.
 */
export interface ChannelRegistry {
  /**
   * Opens the channel for `controlId` under `connectionId` and applies its
   * `connected` message. A connect for an id that already has a channel
   * replaces it: the new gate starts at 0 and the Edit sequence continues.
   * Throws TypeError when `connectedJson` is not a valid `connected` message;
   * when it or the handler throws, the registry is unchanged.
   */
  connect(controlId: string, connectionId: string, endpoint: DotNetEndpoint, connectedJson: string): ControlChannel;
  /** Offers a message to the control's channel; "ignored" unless `connectionId` is the current connection. */
  receive(controlId: string, connectionId: string, payload: unknown): ReceiveResult;
  /** Closes the control's channel; a no-op unless `connectionId` is the current connection. */
  disconnect(controlId: string, connectionId: string): void;
}

interface Connection {
  channel: ControlChannel;
  connectionId: string;
}

export const MAX_RETIRED_CHANNELS = 128;

export function createChannelRegistry(options: ChannelRegistryOptions): ChannelRegistry {
  const { onMessage } = options ?? {};
  if (typeof onMessage !== "function") throw new TypeError("onMessage must be a function");
  const connections = new Map<string, Connection>();
  // The last sequence of each disconnected identity, so a later connect continues it.
  const retired = new Map<string, number>();
  // A compact upper bound preserves monotonicity even when an older identity
  // reconnects after its exact sequence left the bounded history.
  let retiredFloor = 0;

  function remember(controlId: string, sequence: number): void {
    if (sequence <= retiredFloor) return;
    if (retired.size === MAX_RETIRED_CHANNELS) {
      const oldest = retired.entries().next().value;
      if (oldest) {
        retired.delete(oldest[0]);
        retiredFloor = Math.max(retiredFloor, oldest[1]);
      }
    }

    if (sequence > retiredFloor) retired.set(controlId, sequence);
  }

  const current = (controlId: string, connectionId: string) => {
    const connection = connections.get(controlId);
    return connection?.connectionId === connectionId ? connection : undefined;
  };

  return {
    connect(controlId, connectionId, endpoint, connectedJson) {
      if (!isControlId(connectionId)) throw new TypeError("connectionId must be 32 lowercase hex digits");
      const message = parseToScript(connectedJson);
      if (message.type !== "connected") throw new TypeError("connect takes a connected message");
      const previous = connections.get(controlId);
      const opened = openChannel({
        controlId,
        dotnet: endpoint,
        onMessage,
        lastSequence: previous?.channel.lastSequence ?? retired.get(controlId) ?? retiredFloor,
      });
      opened.open(message);
      previous?.channel.close();
      retired.delete(controlId);
      connections.set(controlId, { channel: opened.channel, connectionId });
      return opened.channel;
    },
    receive(controlId, connectionId, payload) {
      const connection = current(controlId, connectionId);
      return connection ? connection.channel.receive(payload) : "ignored";
    },
    disconnect(controlId, connectionId) {
      const connection = current(controlId, connectionId);
      if (!connection) return;
      connection.channel.close();
      connections.delete(controlId);
      remember(controlId, connection.channel.lastSequence);
    },
  };
}
