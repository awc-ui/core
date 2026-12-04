import { readCatalogDraft, restoreCatalogDraft, forgetCatalogDraft, hasNativeCatalogDraft, capturesCatalogDraft, restoreCatalogDraftSelection } from "./catalog-startup";
import type { TextFieldDraft } from "./draft-capture";
import { createDiscreteEditRecovery } from "./discrete-edit-recovery";
import type { SubmitWatermark } from "./channel";
import { createLibraryReconciler } from "./aria-routing";
import { createDelivery, type DeliveryModule } from "./delivery";
import { persistStartupDrafts } from "./draft-storage";
import { diagnostics } from "./generated/diagnostics";
import { readAssetFailureMs } from "./head-config";
import { listenForDiscreteFormLifecycle } from "./form-lifecycle";
import { acquireInertGuard } from "./inert-guard";
import type { LibraryOptions, TextFieldOwner } from "./library";
import { eventPayload, listen, type EventRoute, type EventSink } from "./listen";
import type { JsonValue, SnapshotMessage, ValueMessage, WireValue } from "./protocol/messages";
import { checkPresentation, type Presentation } from "./protocol/presentation";
import { hasHostReadiness, setHostReadiness } from "./readiness";
import { type Reconciler, type ReconcileKind } from "./reconcile";
import { clearStartupFailure, showStartupFailure } from "./startup-failure";
import { attachDiscreteSubmit } from "./submit-flush";
import { createMethodDispatcher, type TextFieldMethodDispatcher } from "./text-field-methods";
import type { SubmitPreparation } from "./text-field-events";

const preview = "data-awc-browser-pending";

type LifecycleValue = string | number | boolean | null;
type SupportedValue = LifecycleValue | string[];

export interface StringControlHost extends HTMLElement {
  value: string;
}

export interface NumberControlHost extends HTMLElement {
  value: number | null;
}

interface FormControlHost extends HTMLElement {
  checkValidity(): Promise<boolean>;
  reportValidity(): Promise<boolean>;
  setCustomValidity(message: string): Promise<void>;
}

interface BoundControl<Value> {
  applyOptions(children: SnapshotMessage["children"]): void;
  writeValue(value: Value, authoritative: boolean): void;
  /** A query/raw formatted draft need not be a committed protocol value. */
  draftValue?(draft: TextFieldDraft): Value | undefined;
  adoptDraft?(draft: TextFieldDraft): void;
  notifyDraft?(draft: TextFieldDraft): void;
  onEdit?(value: Value): void;
  nativeEditor?(): HTMLElement | undefined;
  onNativeBlur?(editor: HTMLElement): void;
  /** Returning false suppresses a duplicate notification, never a command. */
  onEvent?(name: string, payload?: JsonValue): boolean | void;
  prepareSubmit?(): SubmitPreparation;
  mountReadout?(snapshot: SnapshotMessage, properties: Presentation["properties"], value: Value): void;
  waitForPresentation(snapshot: Presentation, signal: AbortSignal, superseded: () => boolean): Promise<void> | undefined;
  waitForInteraction?(signal: AbortSignal, detached: () => boolean): Promise<void> | undefined;
}

interface BoundControlAdapter<Host extends HTMLElement, Value> {
  readonly name: string;
  readonly routes: readonly EventRoute[];
  readonly formAssociated?: boolean;
  readonly validityMethods?: boolean;
  readonly holdUntilRendered?: boolean;
  readonly tracksComposition?: boolean;
  readonly lifecycleDraftEvent?: string;
  readonly restoreRejectedValue?: boolean;
  readonly submitNotification?: string;
  readonly supersededEvents?: ReadonlySet<string>;
  create(host: Host, sink: EventSink): BoundControl<Value>;
  method(host: Host, name: string): (() => Promise<void>) | undefined;
}

interface Connection<Host extends HTMLElement, Value> {
  readonly id: string;
  readonly host: Host;
  readonly owner: TextFieldOwner;
  readonly lifetime: AbortController;
  readonly recovery: ReturnType<typeof createDiscreteEditRecovery>;
  readonly methods: TextFieldMethodDispatcher;
  submit?: ReturnType<typeof attachDiscreteSubmit>;
  readonly control: BoundControl<Value>;
  snapshot?: SnapshotMessage;
  value?: ValueMessage & { value: Value };
  reconciler?: Reconciler;
  stopEvents?: () => void;
  completion?: { delivered: boolean };
  binding?: { generation: number; revision: number };
  repairedEdit?: SubmitWatermark;
  readonly releaseHold?: () => void;
  desired: Value;
  committed: Value;
  composing: boolean;
  pausedForAttach: boolean;
  waiting: boolean;
  active: boolean;
}

export function createStringControlLibrary<Host extends StringControlHost>(
  options: LibraryOptions,
  kind: ReconcileKind,
  adapter: BoundControlAdapter<Host, string>,
): DeliveryModule {
  return createBoundControlLibrary(options, kind, adapter, host => host.value, "", "string",
    (value): value is string => typeof value === "string");
}

export function createNumberControlLibrary<Host extends NumberControlHost>(
  options: LibraryOptions,
  kind: ReconcileKind,
  adapter: BoundControlAdapter<Host, number | null>,
): DeliveryModule {
  return createBoundControlLibrary(options, kind, adapter, host => host.value, null, "number",
    (value): value is number | null => value === null || (typeof value === "number" && Number.isFinite(value)));
}

export function createBooleanControlLibrary<Host extends HTMLElement>(
  options: LibraryOptions,
  kind: ReconcileKind,
  readDraft: (host: Host) => boolean,
  adapter: BoundControlAdapter<Host, boolean>,
): DeliveryModule {
  return createBoundControlLibrary(options, kind, adapter, readDraft, false, "boolean",
    (value): value is boolean => typeof value === "boolean");
}

export function createStringArrayControlLibrary<Host extends HTMLElement>(
  options: LibraryOptions,
  kind: ReconcileKind,
  adapter: BoundControlAdapter<Host, string[]>,
): DeliveryModule {
  return createBoundControlLibrary(options, kind, adapter, undefined, [], "string-array",
    (value): value is string[] => Array.isArray(value) && value.every(item => typeof item === "string"));
}

function createBoundControlLibrary<Host extends HTMLElement, Value extends SupportedValue>(
  options: LibraryOptions,
  kind: ReconcileKind,
  adapter: BoundControlAdapter<Host, Value>,
  readDraft: ((host: Host) => LifecycleValue) | undefined,
  baseline: Value,
  wireType: "string" | "number" | "boolean" | "string-array",
  accepts: (value: WireValue | undefined) => value is Value,
): DeliveryModule {
  const { tag } = kind;
  const { scope, ownership, core, console: output = globalThis.console, createChannelDelivery = createDelivery } = options;
  const connections = new Map<string, Connection<Host, Value>>();
  const formAssociated = adapter.formAssociated !== false;
  const valueEvent = adapter.routes.find(route => route.class === "value")?.name;
  const delivery = createChannelDelivery({
    console: output,
    onEditStopped(id, connectionId) {
      const connection = connections.get(id);
      if (connection?.id === connectionId) connection.recovery.offerRetry();
    },
    onEditAdmitted(id, connectionId, isCurrent) {
      const connection = connections.get(id);
      if (connection?.id === connectionId) connection.recovery.waitForOutcome(isCurrent);
    },
    onEditSize(id, connectionId, exceeded) {
      const connection = connections.get(id);
      if (connection?.id === connectionId) connection.recovery.editSize(exceeded);
    },
    onMessage(message, id) {
      const connection = connections.get(id);
      if (!connection) return;
      const previous = connection.binding;
      if (message.type === "snapshot" || message.type === "value") {
        connection.binding = { generation: message.generation, revision: message.revision };
        if (previous?.generation !== message.generation || previous?.revision !== message.revision) {
          connection.repairedEdit = undefined;
        }
      }
      switch (message.type) {
        case "submitDecision":
          connection.submit?.decide(message);
          break;
        case "snapshot":
          checkPresentation(message.presentation, kind);
          if (connection.active) {
            applySnapshot(connection, message);
            connection.control.writeValue(connection.desired, false);
          } else {
            connection.snapshot = message;
            start(id, connection);
          }
          break;
        case "value":
          if (message.directive === "ackOnly") {
            if (accepts(message.value)) connection.committed = message.value;
            if (connection.repairedEdit?.sequence === message.sequence && accepts(message.value)) {
              connection.repairedEdit = undefined;
              connection.desired = message.value;
              connection.control.writeValue(connection.desired, false);
            }
            break;
          }
          if (!accepts(message.value)) throw new TypeError(`Invalid ${adapter.name} bound value`);
          if (connection.active) {
            if ((wireType === "number" || wireType === "boolean" || adapter.lifecycleDraftEvent) && previous?.generation === message.generation && previous.revision === message.revision) {
              // A native lifecycle repair replaces the visible draft without
              // advancing the revision. Keep a possible later model acknowledgement.
              const cut = delivery.submitCut(id, connection.id)?.after;
              if (cut) {
                connection.repairedEdit = cut;
                delivery.retireSubmitWatermark(id, connection.id, cut);
              }
            }
            delivery.forgetCurrentEdit(id, adapter.supersededEvents);
            connection.completion = undefined;
            connection.recovery.clear();
            connection.desired = message.value;
            connection.committed = message.value;
            connection.control.writeValue(connection.desired, true);
          } else {
            connection.value = { ...message, value: message.value };
            start(id, connection);
          }
          break;
        case "outcome": {
          const edit = connection.recovery.outcome(message);
          if (edit && message.kind === "accepted" && accepts(edit.value)) {
            connection.committed = accepts(message.value) ? message.value : edit.value;
            if (connection.desired === edit.value && accepts(message.value)) {
              connection.desired = connection.committed;
              connection.control.writeValue(connection.desired, false);
            }
          } else if (edit && message.kind === "rejected" && adapter.restoreRejectedValue) {
            if (wireType === "string-array") {
              // Restore the committed target and retire the rejected move before a later submit.
              delivery.retireSubmitWatermark(id, connection.id, edit);
            }
            connection.desired = connection.committed;
            connection.control.writeValue(connection.desired, false);
          }
          break;
        }
        case "methodCall":
          void connection.methods.dispatch(message).then(result => {
            if (result && connections.get(id) === connection) return delivery.sendMethodResult(id, connection.id, result);
          }).catch(() => {});
          break;
      }
    },
  });

  function applySnapshot(connection: Connection<Host, Value>, message: SnapshotMessage): void {
    connection.control.applyOptions(message.children);
    connection.reconciler?.apply(message.presentation);
  }

  function reload(host: HTMLElement): void {
    persistStartupDrafts(scope, host.ownerDocument);
    scope.history.go(0);
  }

  function start(id: string, connection: Connection<Host, Value>): void {
    if (connection.waiting || !connection.snapshot || !connection.value) return;
    connection.waiting = true;
    void attach(id, connection).catch(() => {
      if (connections.get(id) !== connection) return;
      for (const reply of connection.methods.failReadiness()) {
        void delivery.sendMethodResult(id, connection.id, reply).catch(() => {});
      }
      disconnect(id, connection.id);
      showStartupFailure(connection.host, () => reload(connection.host));
      output.error(`The first ${adapter.name} snapshot could not be applied.`);
    });
  }

  async function attach(id: string, connection: Connection<Host, Value>): Promise<void> {
    const { host, lifetime } = connection;
    const current = () => connections.get(id) === connection;
    const sink = delivery.sink(id, tag);
    if (hasHostReadiness(host, "mounting") && !hasHostReadiness(host, "presentation-ready")) {
      const snapshot = connection.snapshot!;
      const properties = checkPresentation(snapshot.presentation, kind).properties;
      connection.control.mountReadout?.(snapshot, properties, connection.value!.value);
    }
    setHostReadiness(host, "markup-available");

    let draft: TextFieldDraft | undefined;
    function startupDraft() {
      const value = connection.value;
      if (value && (value.generation !== 0 || value.revision !== 0)) {
        forgetCatalogDraft(scope, host);
        return;
      }
      return readCatalogDraft(scope, host);
    }
    let appliedSnapshot: SnapshotMessage | undefined;
    let appliedValue: Connection<Host, Value>["value"];
    const newerState = () => appliedSnapshot !== connection.snapshot || appliedValue !== connection.value || startupDraft() !== draft;
    do {
      await core.applyFirstSnapshot(host, lifetime.signal, () => {
        if (!current()) return;
        setHostReadiness(host, "core-upgraded");
        connection.reconciler ??= createLibraryReconciler({
          scope, host, kind,
          onEvent(name, event) {
            if (connection.active && current() && event.composedPath()[0] === host) {
              sink.command(name, eventPayload((event as CustomEvent).detail));
            }
          },
          onDiagnostic(id, args) {
            const descriptor = id === diagnostics.consumerMetadataIgnored.id
              ? diagnostics.consumerMetadataIgnored
              : diagnostics.eventNotForwarded;
            sink.report(descriptor, args);
          },
        });
        if (appliedSnapshot !== connection.snapshot) {
          appliedSnapshot = connection.snapshot!;
          applySnapshot(connection, appliedSnapshot);
        }
        draft = startupDraft();
        if (draft) restoreCatalogDraft(host, draft, true);
        const authoritative = appliedValue !== connection.value;
        if (authoritative) {
          appliedValue = connection.value!;
          connection.desired = appliedValue.value;
          connection.committed = appliedValue.value;
        }
        const nativeValue = draft && connection.control.draftValue?.(draft);
        if (nativeValue !== undefined) connection.desired = nativeValue;
        if (!draft?.composing || !hasNativeCatalogDraft(host, draft)) {
          connection.control.writeValue(connection.desired, authoritative && !draft);
        }
        if (draft) {
          connection.control.adoptDraft?.(draft);
          restoreCatalogDraft(host, draft, true);
        }
      });
      if (!current()) return;
      if (!appliedSnapshot || !appliedValue) throw new Error(`Core did not apply the first ${adapter.name} snapshot`);
      if (!newerState()) {
        const ready = connection.control.waitForPresentation(
          checkPresentation(appliedSnapshot.presentation, kind), lifetime.signal,
          () => !current() || newerState(),
        );
        if (ready) await ready;
        if (!current()) return;
      }
    } while (newerState());

    const release = listen(host, adapter.routes, {
      ...sink,
      edit(value) {
        if (!current() || !connection.active || !accepts(value)) return;
        connection.desired = value;
        connection.repairedEdit = undefined;
        connection.completion = undefined;
        connection.control.onEdit?.(value);
        connection.recovery.newEdit(() => sink.edit(value));
      },
      command(name, payload, childKey) {
        connection.control.onEvent?.(name);
        return sink.command(name, payload, childKey);
      },
      notify(name, payload, childKey, frequency) {
        if (connection.control.onEvent?.(name, payload) === false) return;
        if (name !== adapter.submitNotification) return sink.notify(name, payload, childKey, frequency);
        const completion = { delivered: false };
        connection.completion = completion;
        const pending = delivery.notify(id, name, payload, childKey);
        void pending.then(result => { completion.delivered = result === "delivered"; }, () => {});
        return pending;
      },
    });
    const releaseLifecycle = formAssociated && readDraft && wireType !== "string-array"
      ? listenForDiscreteFormLifecycle(host, sink, wireType, () => readDraft(host), valueEvent,
        adapter.lifecycleDraftEvent ?? (wireType === "number" ? "mdInput" : undefined))
      : undefined;
    const nativeBlur = (event: Event) => {
      const source = event.composedPath()[0] as HTMLElement | undefined;
      if (!current() || !connection.active || connection.composing || !event.isTrusted || !host.isConnected ||
          (source?.localName !== "input" && source?.localName !== "textarea")) return;
      connection.control.onNativeBlur?.(source);
    };
    // A blur to a sibling inside the same shadow host is retargeted away
    // before it reaches that host. Observe the actual native editor directly.
    const blurTarget = connection.control.onNativeBlur ? connection.control.nativeEditor?.() : undefined;
    blurTarget?.addEventListener("blur", nativeBlur);
    connection.stopEvents = () => {
      blurTarget?.removeEventListener("blur", nativeBlur);
      releaseLifecycle?.();
      release();
    };
    connection.active = true;
    // Admit settled values and query notifications only. Partial number/date drafts
    // wait for the normal commit path; commands are never replayed.
    const nativeValue = draft && connection.control.draftValue?.(draft);
    if (nativeValue !== undefined && !connection.composing && nativeValue !== connection.committed) {
      connection.desired = nativeValue;
      connection.recovery.newEdit(() => sink.edit(nativeValue));
    }
    if (draft && !connection.composing) connection.control.notifyDraft?.(draft);
    connection.submit = attachDiscreteSubmit(scope, host, delivery, id, connection.id,
      () => {
        if (connection.composing) return "composing";
        if (connection.completion?.delivered === false) return "unavailable";
        return connection.control.prepareSubmit?.() ?? "ready";
      });
    setHostReadiness(host, "capture-ready");
    if (adapter.holdUntilRendered || host.hasAttribute(preview)) setHostReadiness(host, "presentation-ready");
    if (host.hasAttribute(preview)) {
      host.removeAttribute(preview);
      host.querySelector(`:scope > [data-awc-browser-placeholder="${tag}"]`)?.remove();
    }
    const interaction = connection.control.waitForInteraction?.(lifetime.signal, () => !current());
    if (interaction) await interaction;
    if (!current()) return;
    if (connection.pausedForAttach && !checkPresentation(connection.snapshot!.presentation, kind).attributes.has("inert")) {
      host.inert = false;
    }
    connection.pausedForAttach = false;
    connection.releaseHold?.();
    connection.owner.markAttached();
    if (draft && current()) restoreCatalogDraftSelection(host, draft);
    if (current()) connection.methods.markReady();
  }

  function release(connection: Connection<Host, Value>): void {
    connection.active = false;
    connection.recovery.clear();
    connection.methods.release();
    connection.lifetime.abort();
    connection.stopEvents?.();
    connection.submit?.release();
    connection.reconciler?.release();
    connection.releaseHold?.();
  }

  function disconnect(id: string, connectionId: string): void {
    const connection = connections.get(id);
    if (connection?.id !== connectionId) return;
    const active = connection.active;
    connections.delete(id);
    release(connection);
    if (connection.pausedForAttach) connection.host.inert = false;
    delivery.module.disconnect(id, connectionId);
    setHostReadiness(connection.host, "blazor-connected", false);
    setHostReadiness(connection.host, "capture-ready", false);
    connection.owner.release();
    if (active && connection.host.isConnected) showStartupFailure(connection.host, () => reload(connection.host));
  }

  function methods(host: Host): TextFieldMethodDispatcher {
    const asVoid = async (result: Promise<void>) => {
      if (await result !== undefined) throw new TypeError(`Invalid ${adapter.name} method result`);
      return null;
    };
    return createMethodDispatcher(host, readAssetFailureMs(host.ownerDocument), {
      now: () => scope.performance.now(),
      setTimeout: (callback, delay) => scope.setTimeout(callback, delay),
      clearTimeout: handle => scope.clearTimeout(handle),
    }, (name, args) => {
      if (adapter.validityMethods ?? formAssociated) {
        const formHost = host as Host & FormControlHost;
        if (name === "setCustomValidity" && args.length === 1 && typeof args[0] === "string") {
          const message = args[0];
          return () => asVoid(formHost.setCustomValidity(message));
        }
        if (args.length === 0) {
          if (name === "checkValidity") return () => formHost.checkValidity();
          if (name === "reportValidity") return () => formHost.reportValidity();
        }
      }
      if (args.length !== 0) return;
      const invoke = adapter.method(host, name);
      if (invoke) return () => asVoid(invoke());
    });
  }

  return {
    connect(id, connectionId, endpoint, message, runtime) {
      const previous = connections.get(id);
      const owner = previous?.owner ?? ownership.claim(id, tag, () => {
        const connection = connections.get(id);
        if (connection?.owner === owner && connection) disconnect(id, connection.id);
      });
      if (!owner) throw new Error(`${adapter.name} has no eligible Shell`);
      try {
        delivery.module.connect(id, connectionId, endpoint, message, runtime);
      } catch (error) {
        if (!previous) owner.release();
        throw error;
      }
      const host = owner.host as Host;
      clearStartupFailure(host);
      const nativeDraft = readCatalogDraft(scope, host);
      const capturing = capturesCatalogDraft(host);
      const releaseHold = adapter.holdUntilRendered && !nativeDraft && !capturing ? acquireInertGuard(host) : undefined;
      const pausedForAttach = !nativeDraft && !capturing && !releaseHold && (previous?.pausedForAttach ||
        ((previous?.active || (host.hasAttribute("data-awc-motion-ready") && !host.hasAttribute(preview))) && !host.inert));
      if (pausedForAttach) host.inert = true;
      if (previous) release(previous);
      setHostReadiness(host, "capture-ready", false);
      const sink = delivery.sink(id, tag);
      const connection: Connection<Host, Value> = {
        id: connectionId, owner, host, lifetime: new AbortController(),
        recovery: createDiscreteEditRecovery(scope, host, delivery, id, connectionId), methods: methods(host),
        control: adapter.create(host, sink), desired: baseline, committed: baseline, composing: nativeDraft?.composing ?? previous?.composing ?? false,
        pausedForAttach, releaseHold, waiting: false, active: false,
      };
      if (adapter.tracksComposition) {
        // Observe through the asynchronous first snapshot and reconnect, not only
        // after attachment. Disposal must remove this connection's listeners.
        const start = () => { connection.composing = true; };
        const end = () => { connection.composing = false; };
        host.addEventListener("compositionstart", start, true);
        host.addEventListener("compositionend", end, true);
        connection.lifetime.signal.addEventListener("abort", () => {
          host.removeEventListener("compositionstart", start, true);
          host.removeEventListener("compositionend", end, true);
        }, { once: true });
      }
      connections.set(id, connection);
      setHostReadiness(host, "blazor-connected");
    },
    receive: delivery.module.receive,
    disconnect,
  };
}
