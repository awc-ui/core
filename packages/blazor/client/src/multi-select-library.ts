import { createLibraryReconciler } from "./aria-routing";
import { waitForReadoutHandoff } from "./browser-placeholder";
import { createDelivery, type DeliveryModule } from "./delivery";
import { createDiscreteEditRecovery } from "./discrete-edit-recovery";
import { persistStartupDrafts } from "./draft-storage";
import { diagnostics } from "./generated/diagnostics";
import { readAssetFailureMs } from "./head-config";
import { acquireInertGuard } from "./inert-guard";
import type { ChildEntry } from "./protocol/messages";
import type { LibraryOptions, TextFieldOwner } from "./library";
import { checkPresentation, type Presentation } from "./protocol/presentation";
import { setHostReadiness } from "./readiness";
import type { Reconciler, ReconcileKind } from "./reconcile";
import { createSelectOptions } from "./select-options";
import { clearStartupFailure, showStartupFailure } from "./startup-failure";
import { attachDiscreteSubmit } from "./submit-flush";

const tag = "awc-multi-select";
const selectionEvent = "mdChange";

interface MultiSelectHost extends HTMLElement {
  value: string[];
  virtualize: "never";
}

interface State {
  readonly presentation: Presentation;
  readonly children: readonly ChildEntry[];
}

interface Connection {
  readonly id: string;
  readonly host: MultiSelectHost;
  readonly owner: TextFieldOwner;
  readonly lifetime: AbortController;
  readonly recovery: ReturnType<typeof createDiscreteEditRecovery>;
  readonly applyOptions: ReturnType<typeof createSelectOptions>;
  available: ReadonlyMap<string, string>;
  readonly releaseGuard: () => void;
  timer?: number;
  reconciler?: Reconciler;
  snapshot?: State;
  desired?: string[];
  active: boolean;
  starting: boolean;
  stop?: () => void;
  submit?: ReturnType<typeof attachDiscreteSubmit>;
}

function selection(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(member => typeof member === "string" && member.length > 0)
    && new Set(value).size === value.length;
}

function sameSelection(a: readonly string[] | null | undefined, b: readonly string[]) {
  return a !== null && a !== undefined && a.length === b.length && b.every((member, index) => member === a[index]);
}

function projectValue({ host, available, desired }: Connection) {
  if (!desired) return;
  let index = 0;
  let equal = true;
  for (const key of desired) {
    if (!available.has(key)) continue;
    if (host.value[index++] !== key) equal = false;
  }
  if (!equal || host.value.length !== index) host.value = desired.filter(key => available.has(key));
}

export function createMultiSelectLibrary(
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
            children: message.children ?? [],
          };
          if (connection.active) applySnapshot(connection, connection.snapshot);
          else start(id, connection);
          break;
        case "value":
          if (message.directive === "ackOnly") break;
          if (!selection(message.value)) throw new TypeError("MdMultiSelect requires unique string values");
          if (!sameSelection(connection.desired, message.value)) connection.desired = [...message.value];
          if (connection.active) {
            delivery.forgetCurrentEdit(id);
            connection.recovery.clear();
            projectValue(connection);
          } else start(id, connection);
          break;
        case "outcome": {
          const edit = connection.recovery.outcome(message);
          if (edit && message.kind === "accepted" && selection(message.value) &&
            selection(edit.value) && sameSelection(connection.desired, edit.value)) {
            if (!sameSelection(connection.desired, message.value)) connection.desired = [...message.value];
            projectValue(connection);
          }
          break;
        }
        case "submitDecision":
          connection.submit?.decide(message);
          break;
      }
    },
  });

  function applySnapshot(connection: Connection, snapshot: State) {
    connection.reconciler!.applyChecked(snapshot.presentation);
    connection.available = connection.applyOptions(snapshot.children);
    projectValue(connection);
  }

  function cancelTimer(connection: Connection) {
    if (connection.timer !== undefined) scope.clearTimeout(connection.timer);
    connection.timer = undefined;
  }

  function start(id: string, connection: Connection) {
    if (connection.starting || !connection.snapshot || !connection.desired) return;
    connection.starting = true;
    cancelTimer(connection);
    void attach(id, connection).catch(() => {
      if (connections.get(id) !== connection) return;
      disconnect(id, connection.id, true);
      output.error("The first MdMultiSelect snapshot could not be applied.");
    });
  }

  async function attach(id: string, connection: Connection) {
    const { host, owner, lifetime } = connection;
    const current = () => connections.get(id) === connection;
    const sink = delivery.sink(id, tag);
    let applied: State | undefined;
    let appliedValue: string[] | undefined;
    const newer = () => applied !== connection.snapshot || appliedValue !== connection.desired;
    do {
      await core.applyFirstSnapshot(host, lifetime.signal, () => {
        if (!current()) return;
        host.virtualize = "never";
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
        projectValue(connection);
      });
      if (!current()) return;
      if (!applied || !appliedValue) throw new Error("Core did not apply the first multi-select snapshot");
      const trigger = () => host.shadowRoot?.querySelector('awc-text-field[part~="field"]')?.shadowRoot;
      await waitForReadoutHandoff(scope, lifetime.signal, readAssetFailureMs(host.ownerDocument), () =>
        !current() || newer() || (host.hasAttribute("data-awc-motion-ready") &&
          !!trigger()?.querySelector("input,textarea")), [host, host.shadowRoot, trigger()]);
      if (!current()) return;
    } while (newer());

    const onSelection = (event: Event) => {
      if (!current() || !connection.active || !host.isConnected || event.target !== host || seen.has(event)) return;
      const proposed: unknown = (event as CustomEvent<unknown>).detail;
      if (!selection(proposed) || !sameSelection(host.value, proposed)) return;
      if (proposed.some(key => !connection.available.has(key))) {
        projectValue(connection);
        return;
      }
      seen.add(event);
      if (sameSelection(connection.desired, proposed)) return;
      const snapshot = [...proposed];
      connection.desired = snapshot;
      connection.recovery.newEdit(() => sink.edit(snapshot));
    };

    const onFormReset = (event: Event) => {
      if (event.target !== host || !current() || !connection.active) return;
      if ((event as CustomEvent<{ source?: string }>).detail?.source !== "formReset") return;
      // Core restored its startup value. Repair the visible draft immediately,
      // then let the channel reconcile it to the last admitted selection.
      projectValue(connection);
      const draft = connection.desired!;
      sink.nonEdit?.({ type: "nonEdit", source: "formReset", value: draft },
        () => current() && connection.desired === draft);
    };
    host.addEventListener(selectionEvent, onSelection);
    host.addEventListener("awc-form-lifecycle", onFormReset);
    connection.stop = () => {
      host.removeEventListener(selectionEvent, onSelection);
      host.removeEventListener("awc-form-lifecycle", onFormReset);
    };
    connection.submit = attachDiscreteSubmit(scope, host, delivery, id, connection.id);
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
    connection.submit?.release();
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
      if (!owner) throw new Error("MdMultiSelect has no eligible Shell");
      try {
        delivery.module.connect(id, connectionId, endpoint, message, runtime);
      } catch (error) {
        if (!previous) owner.release();
        throw error;
      }
      const host = owner.host as MultiSelectHost;
      clearStartupFailure(host);
      const releaseGuard = acquireInertGuard(host);
      if (previous) release(previous);
      setHostReadiness(host, "capture-ready", false);
      const lifetime = new AbortController();
      const connection: Connection = {
        id: connectionId, host, owner, lifetime, releaseGuard,
        recovery: createDiscreteEditRecovery(scope, host, delivery, id, connectionId),
        applyOptions: createSelectOptions(host, () => {}),
        available: new Map(),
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
