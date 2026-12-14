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
import { createAccordionItems, readAccordionItems, accordionItemsRendered, accordionItemAt, type AccordionItem } from "./accordion-items";
import { clearStartupFailure, showStartupFailure } from "./startup-failure";

const tag = "awc-accordion";
const toggleEvent = "mdToggle";

interface AccordionHost extends HTMLElement {
  value: string[] | null;
}

interface State {
  readonly presentation: Presentation;
  readonly members: readonly AccordionItem[];
}

interface Connection {
  readonly id: string;
  readonly host: AccordionHost;
  readonly owner: TextFieldOwner;
  readonly lifetime: AbortController;
  readonly recovery: ReturnType<typeof createDiscreteEditRecovery>;
  readonly applyMembers: ReturnType<typeof createAccordionItems>;
  readonly releaseGuard: () => void;
  timer?: number;
  reconciler?: Reconciler;
  snapshot?: State;
  desired?: string[];
  active: boolean;
  starting: boolean;
  stop?: () => void;
}

function selection(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(member => typeof member === "string" && member.length > 0)
    && new Set(value).size === value.length;
}

function sameSelection(a: readonly string[] | null | undefined, b: readonly string[]) {
  return a !== null && a !== undefined && a.length === b.length && b.every((member, index) => member === a[index]);
}

function writeValue(host: AccordionHost, value: string[]) {
  if (!sameSelection(host.value, value)) host.value = [...value];
}

export function createAccordionLibrary(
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
            members: readAccordionItems(message.children ?? []),
          };
          if (connection.active) applySnapshot(connection, connection.snapshot);
          else start(id, connection);
          break;
        case "value":
          if (message.directive === "ackOnly") break;
          if (!selection(message.value)) throw new TypeError("MdAccordion requires unique string values");
          connection.desired = [...message.value];
          if (connection.active) {
            delivery.forgetCurrentEdit(id);
            connection.recovery.clear();
            writeValue(connection.host, connection.desired);
          } else start(id, connection);
          break;
        case "outcome": {
          const edit = connection.recovery.outcome(message);
          if (edit && message.kind === "accepted" && selection(message.value) &&
            Array.isArray(edit.value) && sameSelection(connection.desired, edit.value.slice(1))) {
            connection.desired = [...message.value];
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
    if (connection.starting || !connection.snapshot || !connection.desired) return;
    connection.starting = true;
    cancelTimer(connection);
    void attach(id, connection).catch(() => {
      if (connections.get(id) !== connection) return;
      disconnect(id, connection.id, true);
      output.error("The first MdAccordion snapshot could not be applied.");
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
      if (!applied || !appliedValue) throw new Error("Core did not apply the first accordion snapshot");
      await waitForReadoutHandoff(scope, lifetime.signal, readAssetFailureMs(host.ownerDocument), () =>
        !current() || newer() || (host.hasAttribute("data-awc-motion-ready") &&
          accordionItemsRendered(host)),
      [host, host.shadowRoot]);
      if (!current()) return;
    } while (newer());

    const onToggle = (event: Event) => {
      if (!current() || !connection.active || !host.isConnected || event.composedPath()[0] !== host || seen.has(event)) return;
      const detail: unknown = (event as CustomEvent<unknown>).detail;
      if (!detail || typeof detail !== "object" || !("index" in detail) || !("expanded" in detail) ||
          typeof detail.index !== "number" || !Number.isSafeInteger(detail.index) || typeof detail.expanded !== "boolean" ||
          !selection(host.value)) return;
      const key = accordionItemAt(host, detail.index)?.value;
      const expandedKeys = [...host.value];
      if (!key || expandedKeys.includes(key) !== detail.expanded) return;
      seen.add(event);
      connection.desired = expandedKeys;
      // Keep the triggering key and resulting selection on one streamable, ordered Edit.
      connection.recovery.newEdit(() => sink.edit([key, ...expandedKeys], { coalesce: false }));
    };

    host.addEventListener(toggleEvent, onToggle);
    connection.stop = () => host.removeEventListener(toggleEvent, onToggle);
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
      if (!owner) throw new Error("MdAccordion has no eligible Shell");
      try {
        delivery.module.connect(id, connectionId, endpoint, message, runtime);
      } catch (error) {
        if (!previous) owner.release();
        throw error;
      }
      const host = owner.host as AccordionHost;
      clearStartupFailure(host);
      const releaseGuard = acquireInertGuard(host);
      if (previous) release(previous);
      setHostReadiness(host, "capture-ready", false);
      const lifetime = new AbortController();
      const connection: Connection = {
        id: connectionId, host, owner, lifetime, releaseGuard,
        recovery: createDiscreteEditRecovery(scope, host, delivery, id, connectionId),
        applyMembers: createAccordionItems(host, options.scope, lifetime.signal),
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
