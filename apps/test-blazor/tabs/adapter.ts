import { createProductModule } from "../../../packages/blazor/client/src/product-library";
import { createDelivery, type DeliveryModule } from "../../../packages/blazor/client/src/delivery";
import { childKeyAttribute, createKeyedChildren } from "../../../packages/blazor/client/src/keyed-children";
import { diagnostics } from "../../../packages/blazor/client/src/generated/diagnostics";
import type { LibraryOptions, TextFieldOwner } from "../../../packages/blazor/client/src/library";
import type { SnapshotMessage } from "../../../packages/blazor/client/src/protocol/messages";
import { createReconciler, type Reconciler } from "../../../packages/blazor/client/src/reconcile";
import { setHostReadiness } from "../../../packages/blazor/client/src/readiness";
import { metadata } from "./Generated/metadata";

const tag = "awc-tabs";
const childTag = "awc-tab";
// The lab transports the index in TakeSnapshot().presentation and handles
// mdTabChange itself. The production binding uses a separate value channel.
const kind = { tag, ...metadata[tag], properties: { ...metadata[tag].properties, activeTabIndex: "consumer" as const } };

interface TabsHost extends HTMLElement { activeTabIndex: number }
interface Connection {
  id: string;
  owner: TextFieldOwner;
  host: TabsHost;
  lifetime: AbortController;
  snapshot?: SnapshotMessage;
  reconciler?: Reconciler;
  applyChildren: ReturnType<typeof createKeyedChildren>;
  starting?: boolean;
}

function tabNodes(host: HTMLElement): Element[] {
  return Array.from(host.children).filter(child => child.localName === childTag);
}

function createTabsLibrary({ scope, core, ownership, console: output,
  createChannelDelivery = createDelivery }: LibraryOptions): DeliveryModule {
  const connections = new Map<string, Connection>();
  const delivery = createChannelDelivery({
    console: output,
    onMessage(message, id) {
      const connection = connections.get(id);
      if (!connection || message.type !== "snapshot") return;
      connection.snapshot = message;
      if (connection.reconciler) apply(id, connection, message);
      else if (!connection.starting) start(id, connection);
    },
  });

  function apply(id: string, connection: Connection, snapshot: SnapshotMessage) {
    const { host } = connection;
    const before = tabNodes(host);
    const active = before.find(child => child.getAttribute("aria-selected") === "true");
    const oldIndex = active ? before.indexOf(active) : -1;
    const children = (snapshot.children ?? []).map(({ key, data }) => {
      if (typeof data.label !== "string" || typeof data.disabled !== "boolean") {
        throw new TypeError("Invalid registered tab data");
      }
      const attributes = new Map([[childKeyAttribute, key], ["label", data.label]]);
      if (data.disabled) attributes.set("disabled", "");
      return { key, attributes };
    });
    connection.applyChildren(children);
    connection.reconciler!.apply(snapshot.presentation);

    const newIndex = active ? tabNodes(host).indexOf(active) : -1;
    if (!active || oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return;

    // Core's slotchange listener updates its internal list and active index.
    // In WASM an immediate .NET reply can run before that listener and select
    // the same numeric index in the old list. Report only the settled state.
    const slot = host.shadowRoot?.querySelector("slot");
    slot?.addEventListener("slotchange", () => {
      if (connection.snapshot !== snapshot || connections.get(id) !== connection) return;
      if (active.getAttribute("aria-selected") !== "true" || host.activeTabIndex !== newIndex) return;
      delivery.sink(id, tag).nonEdit?.({ type: "nonEdit", source: "structure",
        revision: snapshot.revision, value: host.activeTabIndex }, () => true);
    }, { once: true, signal: connection.lifetime.signal });
  }

  function start(id: string, connection: Connection) {
    connection.starting = true;
    const { host, lifetime } = connection;
    const sink = delivery.sink(id, tag);
    void core.applyFirstSnapshot(host, lifetime.signal, () => {
      if (connections.get(id) !== connection) return;
      connection.reconciler = createReconciler({
        host, kind, scope,
        onEvent: () => {},
        onDiagnostic: (id, args) => { output?.warn([id, ...args].join(" ")); },
      });
      apply(id, connection, connection.snapshot!);
      host.addEventListener("mdTabChange", event => {
        if (event.target !== host) return;
        const detail = (event as CustomEvent<{ index: number; previousIndex: number }>).detail;
        if (Number.isInteger(detail?.index) && Number.isInteger(detail.previousIndex)) {
          void sink.command("mdTabChange", { index: detail.index, previousIndex: detail.previousIndex });
        }
      }, { signal: lifetime.signal });
      host.inert = false;
      connection.owner.markAttached();
    }).catch(error => {
      if (connections.get(id) !== connection) return;
      disconnect(id, connection.id);
      output?.error(error);
    });
  }

  function disconnect(id: string, connectionId: string): void {
    const connection = connections.get(id);
    if (!connection || connection.id !== connectionId) return;
    connections.delete(id);
    connection.lifetime.abort();
    connection.reconciler?.release();
    connection.owner.release();
    delivery.module.disconnect(id, connectionId);
  }

  return {
    connect(id, connectionId, endpoint, message, runtime) {
      const previous = connections.get(id);
      if (previous) disconnect(id, previous.id);
      const owner = ownership.claim(id, tag, () => disconnect(id, connectionId));
      if (!owner) throw new Error("The Tabs fixture has no eligible Shell");
      const host = owner.host as TabsHost;
      const sink = delivery.sink(id, tag);
      try {
        delivery.module.connect(id, connectionId, endpoint, message, runtime);
      } catch (error) {
        owner.release();
        throw error;
      }

      host.inert = true;
      const applyChildren = createKeyedChildren(host, childTag, [childKeyAttribute, "label", "disabled"],
        () => sink.report(diagnostics.prerenderedOptionsReplaced, [tag]));
      connections.set(id, { id: connectionId, owner, host, applyChildren, lifetime: new AbortController() });
      setHostReadiness(host, "blazor-connected");
    },
    receive: delivery.module.receive,
    disconnect,
  };
}

export const { connect, receive, disconnect } = createProductModule(new Map([[tag, { create: createTabsLibrary, dependencies: [childTag] }]]));
