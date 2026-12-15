import { appendUnresolvedNotice, appendUnsavedNotice } from "./edit-notice";
import { createLibraryReconciler } from "./aria-routing";
import { persistStartupDrafts, persistUnacknowledgedText, prepareUnacknowledgedText, recoverStartupDraft, type DraftStorageScope, type RecoveredTextFieldDraft } from "./draft-storage";
import { hasRenderedTextFieldSnapshot, mountTextFieldPlaceholder, waitForReadoutHandoff, revealTextField, type TextFieldFrameScope } from "./browser-placeholder";
import { hasNativeTextFieldDraft, restoreTextFieldDraftSelection, textFieldDraftCapture, type TextFieldDraft } from "./draft-capture";
import { readAbandonmentMs, readAssetFailureMs } from "./head-config";
import { setHostReadiness } from "./readiness";
import { clearStartupFailure, readStrings, showStartupFailure } from "./startup-failure";
import { createDelivery, type DeliveryModule, type DeliveryOptions } from "./delivery";
import { CIRCUIT_CONNECTION_EVENT } from "./reconnection";
import { diagnostics } from "./generated/diagnostics";
import { metadata } from "./generated/metadata";
import { eventPayload } from "./listen";
import { isControlId } from "./protocol/codec";
import { applyTextFieldSlots } from "./text-field-slots";
import { createTextFieldMethodDispatcher, type TextFieldMethodDispatcher } from "./text-field-methods";
import { submitFlush, type SubmitParticipant } from "./submit-flush";
import { checkPresentation, type Presentation } from "./protocol/presentation";
import { type Reconciler, type ReconcileScope } from "./reconcile";
import { listenToTextField, type TextFieldEvents, type TextFieldEventScope, type TextFieldHost } from "./text-field-events";

const tag = "awc-text-field";
const kind = { tag, ...metadata[tag] };
/** A lease on the ownership store's host. It survives a move of the same host. */
export interface TextFieldOwner {
  readonly host: HTMLElement;
  /** Marks the baseline as applied. Called before normal event forwarding starts, including on reconnect. */
  markAttached(): void;
  /** Releases this lease and unsubscribes its removal callback. Safe after removal. */
  release(): void;
}

export interface LibraryOwnership {
  /**
   * Claims the existing Shell's host, adopting or creating it in the store.
   * Returns undefined when no eligible Shell exists. Calls onRemoved after
   * the claim returns, on invalidation or permanent removal.
   */
  claim(controlId: string, kindTag: string, onRemoved: () => void): TextFieldOwner | undefined;
}

export interface FirstSnapshotCore {
  /** Waits for the live host and calls apply synchronously under Core motion suppression. */
  applyFirstSnapshot(host: HTMLElement, signal: AbortSignal, apply: () => void): Promise<void>;
}

export interface LibraryOptions extends Pick<DeliveryOptions, "console"> {
  scope: ReconcileScope & TextFieldEventScope & TextFieldFrameScope & DraftStorageScope & Pick<Window, "history" | "performance" | "addEventListener" | "removeEventListener" | "queueMicrotask">
    & Pick<typeof globalThis, "MouseEvent" | "CustomEvent">
    & { document: Pick<Document, "addEventListener" | "removeEventListener">; AbortController?: typeof AbortController };
  ownership: LibraryOwnership;
  core: FirstSnapshotCore;
  createChannelDelivery?: typeof createDelivery;
}

interface FirstSnapshot {
  presentation?: { checked: Presentation; stateVersion: number };
  value?: { text: string | null; stateVersion: number; generation: number; revision: number };
  waiting: boolean;
  readonly lifetime: AbortController;
}

interface Connection {
  readonly id: string;
  readonly owner: TextFieldOwner;
  readonly methods: TextFieldMethodDispatcher;
  first?: FirstSnapshot;
  recovered?: RecoveredTextFieldDraft;
  recoveryNotice?: HTMLElement;
  committedText?: string;
  draftOnRemoval?: { text: string; save(committed: string): void };
  reconciler?: Reconciler;
  events?: TextFieldEvents;
  submit?: SubmitParticipant;
  releaseSubmit?: () => void;
  retryButton?: HTMLButtonElement;
  oversizedNotice?: HTMLElement;
  unresolvedNotice?: HTMLElement;
  unresolvedDraft?: string;
  retryTimer?: number;
  outcomeTimer?: number;
  restoreCircuit?: () => Promise<boolean>;
}

function writeValue(host: TextFieldHost, text: string | null): void {
  // Core renders and normalizes null as empty. Avoid invoking its setter when the draft already matches.
  if (host[kind.binding.property] !== (text ?? "")) host[kind.binding.property] = text;
}

/** Composes the current AD-22 module contract. The shipped entry point supplies the adapters. */
export function createLibrary({ scope, ownership, core, console: output = globalThis.console, createChannelDelivery = createDelivery }: LibraryOptions): DeliveryModule {
  // Only live channel/DOM bindings belong here. The ownership store holds Shells and hosts.
  const connections = new Map<string, Connection>();
  const submits = submitFlush(scope);

  const delivery = createChannelDelivery({
    console: output,
    onEditAdmitted(controlId, connectionId, isCurrent) {
      const connection = connections.get(controlId);
      if (connection?.id !== connectionId || connection.retryButton) return;
      clearOutcomeWait(connection);
      connection.outcomeTimer = scope.setTimeout(() => {
        connection.outcomeTimer = undefined;
        if (isCurrent()) offerRetry(controlId, connection);
      }, readAbandonmentMs(connection.owner.host.ownerDocument));
    },
    onEditSize(controlId, connectionId, exceeded) {
      const connection = connections.get(controlId);
      if (connection?.id !== connectionId) return;
      if (!exceeded) {
        clearEditSizeNotice(connection);
        return;
      }
      clearRetry(connection);
      const { host } = connection.owner;
      const notice = host.ownerDocument.createElement("div");
      notice.setAttribute("data-awc-edit-too-large", "");
      notice.setAttribute("role", "alert");
      notice.textContent = readStrings(host.ownerDocument).editTooLarge;
      host.after(notice);
      connection.oversizedNotice = notice;
    },
    onEditStopped(controlId, connectionId) {
      const connection = connections.get(controlId);
      if (connection?.id === connectionId) offerRetry(controlId, connection);
    },
    onMessage(message, controlId) {
      const connection = connections.get(controlId);
      if (!connection) return;
      const first = connection.first;
      switch (message.type) {
        case "submitDecision":
          if (connection.submit) submits?.decide(connection.submit, message);
          break;
        case "methodCall":
          void connection.methods.dispatch(message).then(result => {
            if (result && connections.get(controlId) === connection) {
              return delivery.sendMethodResult(controlId, connection.id, result);
            }
          }).catch(() => {
            // The caller's transport guard settles a result lost during teardown.
          });
          break;
        case "snapshot": {
          const checked = checkPresentation(message.presentation, kind);
          if (first) {
            first.presentation = { checked, stateVersion: message.stateVersion };
            startFirstSnapshot(controlId, connection, first);
          } else {
            connection.reconciler?.applyChecked(checked);
            applyTextFieldSlots(connection.owner.host, checked.slots);
            connection.events?.updateTiming(checked.updateOn, checked.notifyInput);
          }
          break;
        }
        case "outcome": {
          if ((message.kind === "retryable" || message.kind === "cancelled") &&
              message.bindingGeneration !== undefined && delivery.hasCurrentEdit(controlId, message)) {
            offerRetry(controlId, connection);
          }
          if (message.kind === "accepted" || message.kind === "superseded" || message.kind === "rejected" || message.kind === "disposed") {
            const unresolved = message.kind === "superseded" && delivery.isReconcilingEdit(controlId, message);
            const edit = delivery.takeCurrentEdit(controlId, message);
            const saved = connection.recovered;
            const pendingRenderBaseline = saved?.requiresConfirmation && saved.draft.text === edit?.value
              ? connection.committedText
              : undefined;
            if (edit) {
              clearRetry(connection);
              if (unresolved && typeof edit.value === "string") showUnresolvedEdit(connection, edit.value);
            }
            if (message.bindingGeneration === undefined || edit) {
              clearRecoveredDraft(connection);
            }
            if (edit && message.kind === "accepted") {
              const accepted = message.value === undefined ? edit.value : message.value;
              if (accepted === null || typeof accepted === "string") connection.committedText = accepted ?? "";
            }
            if (edit && message.kind === "accepted" &&
                (message.value === null || typeof message.value === "string")) {
              const host = connection.owner.host as TextFieldHost;
              if (connection.events?.hasLiveDraft(edit.value, pendingRenderBaseline)) {
                writeValue(host, message.value);
                connection.events.acceptAuthoritativeValue();
              }
            }
          }
          break;
        }
        case "value":
          if (message.directive === "ackOnly") {
            const edit = delivery.currentEdit(controlId, connection.id);
            if (edit?.sequence === message.sequence && edit.bindingGeneration === message.generation &&
                edit.baseRevision === message.revision) connection.draftOnRemoval = undefined;
            clearRecoveredDraft(connection);
            break;
          }
          if (message.value !== null && typeof message.value !== "string") {
            throw new TypeError("MdTextField requires a string or null value");
          }
          if (first) {
            first.value = { text: message.value, stateVersion: message.stateVersion,
              generation: message.generation, revision: message.revision };
            startFirstSnapshot(controlId, connection, first);
          } else {
            clearRecoveredDraft(connection);
            connection.committedText = message.value ?? "";
            connection.draftOnRemoval = undefined;
            delivery.forgetCurrentEdit(controlId);
            clearRetry(connection);
            writeValue(connection.owner.host as TextFieldHost, message.value);
            connection.events?.acceptAuthoritativeValue();
          }
          break;
      }
    },
  });

  function clearRecoveredDraft(connection: Connection): void {
    connection.recovered?.discard();
    connection.recovered = undefined;
    connection.recoveryNotice?.remove();
    connection.recoveryNotice = undefined;
  }

  function rememberUnacknowledged(event: PageTransitionEvent): void {
    if (event.persisted) return;
    for (const [controlId, connection] of connections) {
      const edit = delivery.currentEdit(controlId, connection.id);
      const text = edit?.value ?? connection.unresolvedDraft;
      if (typeof text !== "string" || connection.committedText === undefined ||
          !connection.events?.hasLiveDraft(text)) continue;
      persistUnacknowledgedText(scope, connection.owner.host, text, connection.committedText);
    }
  }

  function reconcileRetainedCircuit(event: Event): void {
    if (event.target !== event.currentTarget) return;
    const state = (event as CustomEvent<{ state?: string }>).detail?.state;
    for (const [controlId, connection] of connections) {
      if (state === "down") {
        connection.restoreCircuit = delivery.prepareReconnect(controlId, connection.id);
        continue;
      }
      if (state === "cancelled") {
        connection.restoreCircuit = undefined;
        delivery.cancelReconnect(controlId, connection.id);
      }
      if (state !== "up") continue;
      const restore = connection.restoreCircuit;
      connection.restoreCircuit = undefined;
      if (!restore) continue;
      void restore().catch(() => {
        if (connections.get(controlId) === connection && delivery.currentEdit(controlId, connection.id)) {
          offerRetry(controlId, connection);
        }
      });
    }
  }

  function clearOutcomeWait(connection: Connection): void {
    if (connection.outcomeTimer !== undefined) scope.clearTimeout(connection.outcomeTimer);
    connection.outcomeTimer = undefined;
  }

  function clearEditSizeNotice(connection: Connection): void {
    connection.oversizedNotice?.remove();
    connection.oversizedNotice = undefined;
  }

  function clearRetry(connection: Connection): void {
    clearEditSizeNotice(connection);
    clearOutcomeWait(connection);
    connection.retryButton?.parentElement?.remove();
    connection.retryButton = undefined;
    connection.unresolvedNotice?.remove();
    connection.unresolvedNotice = undefined;
    connection.unresolvedDraft = undefined;
    if (connection.retryTimer !== undefined) scope.clearTimeout(connection.retryTimer);
    connection.retryTimer = undefined;
  }

  function showUnresolvedEdit(connection: Connection, draft: string): void {
    const { host } = connection.owner;
    connection.unresolvedNotice = appendUnresolvedNotice(host);
    connection.unresolvedDraft = draft;
  }

  function offerRetry(controlId: string, connection: Connection): void {
    clearOutcomeWait(connection);
    if (connection.retryButton) {
      connection.retryButton.disabled = false;
      if (connection.retryTimer !== undefined) scope.clearTimeout(connection.retryTimer);
      connection.retryTimer = undefined;
      return;
    }

    const { host } = connection.owner;
    const document = host.ownerDocument;
    const button = appendUnsavedNotice(host);
    button.addEventListener("click", () => {
      if (connections.get(controlId) !== connection) return;
      button.disabled = true;
      connection.retryTimer = scope.setTimeout(() => {
        connection.retryTimer = undefined;
        if (connection.retryButton === button) button.disabled = false;
      }, readAbandonmentMs(document));
      void delivery.retryEdit(controlId, connection.id).then(sent => {
        if (!sent && connections.get(controlId) === connection && connection.retryButton === button) {
          clearRetry(connection);
        }
      }, () => {
        if (connections.get(controlId) === connection && connection.retryButton === button) {
          offerRetry(controlId, connection);
        }
      });
    });
    connection.retryButton = button;
  }

  function startFirstSnapshot(controlId: string, connection: Connection, first: FirstSnapshot): void {
    if (first.waiting || first.presentation === undefined || first.value === undefined) return;
    first.waiting = true;
    void applyFirstSnapshot(controlId, connection, first).catch(() => {
      if (connections.get(controlId) !== connection) return;
      const host = connection.owner.host;
      for (const reply of connection.methods.failReadiness()) {
        void delivery.sendMethodResult(controlId, connection.id, reply).catch(() => {});
      }
      disconnect(controlId, connection.id);
      try {
        if (!connections.has(controlId)) {
          showStartupFailure(host, () => {
            persistStartupDrafts(scope, host.ownerDocument);
            scope.history.go(0);
          });
        }
        output.error("The first MdTextField snapshot could not be applied.");
      } catch { /* Failure rendering and diagnostics must not create an unhandled rejection. */ }
    });
  }

  async function applyFirstSnapshot(controlId: string, connection: Connection, first: FirstSnapshot): Promise<void> {
    const host = connection.owner.host as TextFieldHost;
    const current = () => connections.get(controlId) === connection;
    const fresh = host.parentElement?.getAttribute("data-awc-ready")?.split(/\s+/).includes("mounting");
    if (fresh && first.presentation && first.value) {
      mountTextFieldPlaceholder(host, first.presentation.checked.properties, first.value.text);
    }
    setHostReadiness(host, "markup-available");

    const transport = delivery.sink(controlId, tag);
    const sink: typeof transport = {
      ...transport,
      edit(value) {
        connection.draftOnRemoval = undefined;
        if (typeof value === "string") {
          const save = prepareUnacknowledgedText(scope, host, value);
          if (save) connection.draftOnRemoval = { text: value, save };
        }
        transport.edit(value);
      },
      nonEdit(message, allowReply) {
        connection.draftOnRemoval = undefined;
        transport.nonEdit?.(message, allowReply);
      },
    };
    let presentationVersion = 0;
    let valueVersion = 0;
    let marked = false;
    const preview = host.hasAttribute("data-awc-browser-pending");
    const capture = textFieldDraftCapture(scope);
    if (!fresh && !preview) capture?.seed(host);
    let draft: TextFieldDraft | undefined;
    let restoreDraftRange = false;
    // Generation and revision zero are the activation baseline. A replacement
    // binding or newer app write supersedes an edit made during prerender.
    let recoveryChecked = false;
    let recovered: RecoveredTextFieldDraft | undefined;
    function readDraft(): TextFieldDraft | undefined {
      const value = first.value;
      if (!value) return;
      if (!recoveryChecked) {
        recoveryChecked = true;
        recovered = recoverStartupDraft(scope, host, value.text ?? "");
      }
      if (value.generation !== 0 || value.revision !== 0) return;
      return capture?.read(host) ?? (recovered?.requiresConfirmation ? undefined : recovered?.draft);
    }
    const pending = () => {
      const newerDraft = readDraft();
      return first.presentation?.stateVersion !== presentationVersion ||
        first.value?.stateVersion !== valueVersion ||
        newerDraft?.text !== draft?.text || newerDraft?.composing !== draft?.composing;
    };
    do {
      let applied = false;
      await core.applyFirstSnapshot(host, first.lifetime.signal, () => {
        if (!current()) return;
        const { presentation, value } = first;
        if (!presentation || !value) return;
        applied = true;
        setHostReadiness(host, "core-upgraded");
        const reconciler = connection.reconciler ??= createLibraryReconciler({
          scope,
          host,
          kind,
          onEvent(name, event) {
            if (!connection.first && current() && event.target === host) {
              sink.command(name, eventPayload((event as CustomEvent<unknown>).detail));
            }
          },
          onDiagnostic(id, args) {
            const descriptor = id === diagnostics.consumerMetadataIgnored.id
              ? diagnostics.consumerMetadataIgnored
              : diagnostics.eventNotForwarded;
            sink.report(descriptor, args);
          },
        });
        if (presentation.stateVersion !== presentationVersion) {
          reconciler.applyChecked(presentation.checked);
          applyTextFieldSlots(host, presentation.checked.slots);
          presentationVersion = presentation.stateVersion;
        }
        if (current()) {
          const nextDraft = readDraft();
          if (value.stateVersion !== valueVersion || nextDraft?.text !== draft?.text) {
            const nativeAlreadyHasDraft = nextDraft && hasNativeTextFieldDraft(host, nextDraft);
            restoreDraftRange = Boolean(nextDraft && !nativeAlreadyHasDraft);
            // Writing the Core value while its native editor owns an active
            // composition would cancel that composition unnecessarily.
            if (!nextDraft?.composing || !nativeAlreadyHasDraft) writeValue(host, nextDraft?.text ?? value.text);
            valueVersion = value.stateVersion;
          }
          draft = nextDraft;
        }
      });
      if (!current()) return;
      if (!applied) throw new Error("Core did not apply the first MdTextField snapshot");
      // A message can arrive after the synchronous callback but before this
      // continuation. Keep listeners off and drain it through Core again.
      if (pending() || marked) continue;
      const selection = draft;
      if (preview || selection) {
        const label = first.presentation?.checked.properties.get("label");
        const value = selection?.text ?? first.value?.text ?? null;
        await waitForReadoutHandoff(scope, first.lifetime.signal, readAssetFailureMs(host.ownerDocument),
          () => !current() || pending() || ((!fresh || host.hasAttribute("data-awc-motion-ready")) &&
            hasRenderedTextFieldSnapshot(host, typeof label === "string" ? label : "", value)));
        if (!current()) return;
        if (pending()) continue;
      }
      if (preview) {
        const options = draft ? { lastCommitted: first.value?.text ?? null, composing: draft.composing } : undefined;
        connection.events = listenToTextField(scope, host, sink, first.presentation?.checked.updateOn ?? "input",
          first.presentation?.checked.notifyInput, options);
        setHostReadiness(host, "capture-ready");
        revealTextField(host);
      }
      connection.owner.markAttached();
      marked = true;
      if (!current()) return;
      if (selection) restoreTextFieldDraftSelection(host, selection, restoreDraftRange);
    } while (pending());

    const timing = first.presentation?.checked.updateOn ?? "input";
    const notifyInput = first.presentation?.checked.notifyInput ?? false;
    const options = draft ? { lastCommitted: first.value?.text ?? null, composing: draft.composing } : undefined;
    connection.events ??= listenToTextField(scope, host, sink, timing, notifyInput, options);
    connection.events.updateTiming(timing, notifyInput);
    setHostReadiness(host, "capture-ready");
    connection.first = undefined;
    capture?.forget(host);
    connection.committedText = first.value?.text ?? "";
    if (recovered?.requiresConfirmation && !draft && first.value?.generation === 0 && first.value.revision === 0) {
      const saved = recovered;
      connection.recovered = saved;
      const button = appendUnsavedNotice(host, "data-awc-draft-recovery");
      connection.recoveryNotice = button.parentElement ?? undefined;
      button.addEventListener("click", () => {
        if (!current()) return;
        connection.recoveryNotice?.remove();
        connection.recoveryNotice = undefined;
        writeValue(host, saved.draft.text);
        sink.edit(saved.draft.text);
        connection.events?.acceptAuthoritativeValue();
      }, { once: true });
    } else if (recovered && draft && !draft.composing && recovered.draft.text === draft.text && draft.text !== connection.committedText) {
      connection.recovered = recovered;
    } else {
      recovered?.discard();
    }
    if (draft && !draft.composing && timing === "input" && draft.text !== (first.value?.text ?? "")) {
      sink.edit(draft.text);
      connection.events.acceptAuthoritativeValue();
    }
    connection.methods.markReady();
    if (submits) {
      const events = connection.events;
      const participant: SubmitParticipant = {
        prepare: () => events.prepareForSubmit(),
        cut: () => delivery.submitCut(controlId, connection.id),
        request: message => delivery.requestSubmit(controlId, connection.id, message),
        clearDraft() { clearRecoveredDraft(connection); },
      };
      connection.submit = participant;
      connection.releaseSubmit = submits.register(host, participant);
    }
  }

  function releaseView(connection: Connection): void {
    connection.releaseSubmit?.();
    clearRetry(connection);
    connection.recoveryNotice?.remove();
    connection.methods.release();
    connection.events?.release();
    connection.reconciler?.release();
    connection.first?.lifetime.abort();
  }

  function disconnect(controlId: string, connectionId: string): void {
    const connection = connections.get(controlId);
    if (connection?.id !== connectionId) return;
    connections.delete(controlId);
    if (connections.size === 0) {
      scope.removeEventListener("pagehide", rememberUnacknowledged);
      scope.document.removeEventListener(CIRCUIT_CONNECTION_EVENT, reconcileRetainedCircuit, true);
    }
    releaseView(connection);
    delivery.module.disconnect(controlId, connectionId);
    setHostReadiness(connection.owner.host, "blazor-connected", false);
    connection.owner.release();
  }

  return {
    connect(controlId, connectionId, endpoint, connectedJson, runtime) {
      if (!isControlId(controlId)) throw new TypeError("controlId must be 32 lowercase hex digits");
      const previous = connections.get(controlId);
      const owner = previous?.owner ?? ownership.claim(controlId, tag, () => {
        const current = connections.get(controlId);
        if (!current || current.owner !== owner) return;
        try {
          const pending = current.draftOnRemoval;
          const edit = delivery.currentEdit(controlId, current.id);
          const text = edit?.value ?? current.unresolvedDraft;
          if (pending && pending.text === text && current.committedText !== undefined &&
              current.events?.hasLiveDraft(text)) pending.save(current.committedText);
        } finally {
          disconnect(controlId, current.id);
        }
      });
      if (!owner) throw new Error("MdTextField has no eligible Shell");
      try {
        delivery.module.connect(controlId, connectionId, endpoint, connectedJson, runtime);
      } catch (error) {
        if (!previous) owner.release();
        throw error;
      }
      const methods = createTextFieldMethodDispatcher(owner.host, readAssetFailureMs(owner.host.ownerDocument), {
        now: () => scope.performance.now(),
        setTimeout: (callback, delay) => scope.setTimeout(callback, delay),
        clearTimeout: handle => scope.clearTimeout(handle),
      });
      if (connections.size === 0) {
        scope.addEventListener("pagehide", rememberUnacknowledged);
        scope.document.addEventListener(CIRCUIT_CONNECTION_EVENT, reconcileRetainedCircuit, true);
      }
      connections.set(controlId, { id: connectionId, owner, methods, first: { waiting: false, lifetime: new AbortController() } });
      clearStartupFailure(owner.host);
      setHostReadiness(owner.host, "blazor-connected");
      if (previous) releaseView(previous);
    },
    receive: delivery.module.receive,
    disconnect,
  };
}
