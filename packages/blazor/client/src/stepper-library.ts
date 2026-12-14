import { createLibraryReconciler } from "./aria-routing";
import { waitForReadoutHandoff } from "./browser-placeholder";
import { createDelivery, type DeliveryModule } from "./delivery";
import { createDiscreteEditRecovery } from "./discrete-edit-recovery";
import { persistStartupDrafts } from "./draft-storage";
import { diagnostics } from "./generated/diagnostics";
import { readAssetFailureMs } from "./head-config";
import { acquireInertGuard } from "./inert-guard";
import type { LibraryOptions, TextFieldOwner } from "./library";
import { checkPresentation, type Presentation } from "./protocol/presentation";
import { setHostReadiness } from "./readiness";
import type { Reconciler, ReconcileKind } from "./reconcile";
import { createStepperSteps, restoreStepperPanelFocus, readSteps, stepsRendered, stepAt, type StepRegistration } from "./stepper-steps";
import { clearStartupFailure, showStartupFailure } from "./startup-failure";

const tag = "awc-stepper";
const changeEvent = "mdStepChange";
const completeEvent = "mdComplete";

interface StepperHost extends HTMLElement {
  activeKey: string | null;
  active: number;
}

interface State {
  readonly presentation: Presentation;
  readonly members: readonly StepRegistration[];
}

interface Connection {
  readonly id: string;
  readonly host: StepperHost;
  readonly owner: TextFieldOwner;
  readonly lifetime: AbortController;
  readonly recovery: ReturnType<typeof createDiscreteEditRecovery>;
  readonly applyMembers: ReturnType<typeof createStepperSteps>;
  readonly releaseGuard: () => void;
  timer?: number;
  reconciler?: Reconciler;
  snapshot?: State;
  desired?: string;
  active: boolean;
  starting: boolean;
  stop?: () => void;
}

function writeValue(host: StepperHost, key: string) {
  if (host.activeKey !== key) host.activeKey = key;
}

export function createStepperLibrary(
  options: LibraryOptions, kind: ReconcileKind,
): DeliveryModule {
  const { scope, ownership, core, console: output = globalThis.console, createChannelDelivery = createDelivery } = options;
  const connections = new Map<string, Connection>();
  const seen = new WeakSet<Event>();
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
      switch (message.type) {
        case "snapshot":
          connection.snapshot = {
            presentation: checkPresentation(message.presentation, kind),
            members: readSteps(message.children ?? []),
          };
          if (connection.active) applySnapshot(connection, connection.snapshot);
          else start(id, connection);
          break;
        case "value":
          if (message.directive === "ackOnly") break;
          if (typeof message.value !== "string") throw new TypeError("MdStepper requires a string key");
          connection.desired = message.value;
          if (connection.active) {
            delivery.forgetCurrentEdit(id);
            connection.recovery.clear();
            const desired = connection.desired;
            if (connection.host.activeKey !== desired) {
              restoreStepperPanelFocus(scope, connection.host, connection.lifetime.signal,
                () => writeValue(connection.host, desired),
                () => connections.get(id) === connection && connection.desired === desired);
            }
          } else start(id, connection);
          break;
        case "outcome": {
          const edit = connection.recovery.outcome(message);
          if (edit && message.kind === "accepted" && typeof message.value === "string" &&
            connection.desired === edit.value) {
            connection.desired = message.value;
            writeValue(connection.host, connection.desired);
          }
          break;
        }
      }
    },
  });

  function applySnapshot(connection: Connection, snapshot: State) {
    connection.reconciler!.applyChecked(snapshot.presentation);
    connection.applyMembers(snapshot.members);
  }

  function cancelTimer(connection: Connection) {
    if (connection.timer !== undefined) scope.clearTimeout(connection.timer);
    connection.timer = undefined;
  }

  function start(id: string, connection: Connection) {
    if (connection.starting || !connection.snapshot || connection.desired === undefined) return;
    connection.starting = true;
    cancelTimer(connection);
    void attach(id, connection).catch(() => {
      if (connections.get(id) !== connection) return;
      disconnect(id, connection.id, true);
      output.error("The first MdStepper snapshot could not be applied.");
    });
  }

  async function attach(id: string, connection: Connection) {
    const { host, owner, lifetime } = connection;
    const current = () => connections.get(id) === connection;
    const sink = delivery.sink(id, tag);
    let applied: State | undefined;
    let appliedValue: string | undefined;
    const newer = () => applied !== connection.snapshot || appliedValue !== connection.desired;
    do {
      await core.applyFirstSnapshot(host, lifetime.signal, () => {
        if (!current()) return;
        setHostReadiness(host, "core-upgraded");
        connection.reconciler ??= createLibraryReconciler({
          scope, host, kind,
          onEvent() {},
          onDiagnostic(id, args) {
            sink.report(id === diagnostics.consumerMetadataIgnored.id
              ? diagnostics.consumerMetadataIgnored : diagnostics.eventNotForwarded, args);
          },
        });
        if (applied !== connection.snapshot) {
          applied = connection.snapshot!;
          applySnapshot(connection, applied);
        }
        appliedValue = connection.desired!;
        writeValue(host, appliedValue);
      });
      if (!current()) return;
      if (!applied || appliedValue === undefined) throw new Error("Core did not apply the first stepper snapshot");
      await waitForReadoutHandoff(scope, lifetime.signal, readAssetFailureMs(host.ownerDocument), () =>
        !current() || newer() || (host.hasAttribute("data-awc-motion-ready") &&
          stepsRendered(host)),
      [host, host.shadowRoot]);
      if (!current()) return;
    } while (newer());

    const isCurrentEvent = (event: Event) => current() && connection.active &&
      host.isConnected && event.composedPath()[0] === host && !seen.has(event);

    const onChange = (event: Event) => {
      if (!isCurrentEvent(event)) return;
      const detail: unknown = (event as CustomEvent<unknown>).detail;
      if (!detail || typeof detail !== "object" || !("index" in detail) || !("previous" in detail) ||
          typeof detail.index !== "number" || typeof detail.previous !== "number" ||
          !Number.isSafeInteger(detail.index) || !Number.isSafeInteger(detail.previous)) return;
      const key = stepAt(host, detail.index)?.value;
      if (!key || host.active !== detail.index || host.activeKey !== key) return;
      const previousKey = stepAt(host, detail.previous)?.value ?? "";
      seen.add(event);
      connection.desired = key;
      connection.recovery.newEdit(() => sink.edit(key));
      void sink.command(changeEvent, { detail: { key, previousKey } });
    };
    const onComplete = (event: Event) => {
      if (!isCurrentEvent(event)) return;
      seen.add(event);
      void sink.command(completeEvent, {});
    };

    host.addEventListener(changeEvent, onChange);
    host.addEventListener(completeEvent, onComplete);
    connection.stop = () => {
      host.removeEventListener(changeEvent, onChange);
      host.removeEventListener(completeEvent, onComplete);
    };
    connection.active = true;
    setHostReadiness(host, "capture-ready");
    connection.releaseGuard();
    owner.markAttached();
  }

  function release(connection: Connection) {
    connection.active = false;
    cancelTimer(connection);
    connection.lifetime.abort();
    connection.recovery.clear();
    connection.stop?.();
    connection.reconciler?.release();
    connection.releaseGuard();
  }

  function disconnect(id: string, connectionId: string, forceNotice = false) {
    const connection = connections.get(id);
    if (connection?.id !== connectionId) return;
    connections.delete(id);
    const notice = (connection.active || forceNotice) && connection.host.isConnected;
    release(connection);
    delivery.module.disconnect(id, connectionId);
    setHostReadiness(connection.host, "blazor-connected", false);
    setHostReadiness(connection.host, "capture-ready", false);
    connection.owner.release();
    if (notice) {
      showStartupFailure(connection.host, () => {
        persistStartupDrafts(scope, connection.host.ownerDocument);
        scope.history.go(0);
      });
    }
  }

  return {
    connect(id, connectionId, endpoint, message, runtime) {
      const previous = connections.get(id);
      const owner = previous?.owner ?? ownership.claim(id, tag, () => {
        const connection = connections.get(id);
        if (connection?.owner === owner && connection) disconnect(id, connection.id);
      });
      if (!owner) throw new Error("MdStepper has no eligible Shell");
      try {
        delivery.module.connect(id, connectionId, endpoint, message, runtime);
      } catch (error) {
        if (!previous) owner.release();
        throw error;
      }
      const host = owner.host as StepperHost;
      clearStartupFailure(host);
      const releaseGuard = acquireInertGuard(host);
      if (previous) release(previous);
      setHostReadiness(host, "capture-ready", false);
      const lifetime = new AbortController();
      const connection: Connection = {
        id: connectionId, host, owner, lifetime, releaseGuard,
        recovery: createDiscreteEditRecovery(scope, host, delivery, id, connectionId),
        applyMembers: createStepperSteps(host, options.scope, lifetime.signal),
        active: false, starting: false,
      };
      connections.set(id, connection);
      connection.timer = scope.setTimeout(() => {
        if (connections.get(id) === connection) disconnect(id, connectionId, true);
      }, readAssetFailureMs(host.ownerDocument));
      setHostReadiness(host, "blazor-connected");
    },
    receive: delivery.module.receive,
    disconnect,
  };
}
