import { createLibraryReconciler } from "./aria-routing";
import { waitForReadoutHandoff } from "./browser-placeholder";
import { createDelivery, type DeliveryModule } from "./delivery";
import { createDiscreteEditRecovery } from "./discrete-edit-recovery";
import { persistStartupDrafts } from "./draft-storage";
import { diagnostics } from "./generated/diagnostics";
import { readAssetFailureMs } from "./head-config";
import { acquireInertGuard } from "./inert-guard";
import { childKeyAttribute, createKeyedChildren } from "./keyed-children";
import type { LibraryOptions, TextFieldOwner } from "./library";
import type { SnapshotMessage, ValueMessage } from "./protocol/messages";
import { checkPresentation, type Presentation } from "./protocol/presentation";
import { setHostReadiness } from "./readiness";
import type { Reconciler, ReconcileKind } from "./reconcile";
import { clearStartupFailure, showStartupFailure } from "./startup-failure";

const tag = "awc-tabs";
const childTag = "awc-tab";
const panelContainer = "data-awc-tab-panels";
const nativePanelRoot = "awc-tab-panels";
const tabAttributes = [childKeyAttribute, "id", "label", "icon", "disabled", "inline-icon", "density", "controls"];
const panelAttributes = [childKeyAttribute, "id", "role", "aria-labelledby", "tabindex"];

interface TabsHost extends HTMLElement { activeTabIndex: number }
interface Member {
  readonly key: string;
  readonly label: string;
  readonly icon: string;
  readonly panelText: string;
  readonly disabled: boolean;
  readonly inlineIcon: boolean;
  readonly density: number;
}
interface Frame {
  readonly snapshot: SnapshotMessage;
  readonly presentation: Presentation;
  readonly members: readonly Member[];
  readonly panelSizing: "stable" | "active" | undefined;
}
interface Connection {
  readonly id: string;
  readonly host: TabsHost;
  readonly owner: TextFieldOwner;
  readonly lifetime: AbortController;
  readonly recovery: ReturnType<typeof createDiscreteEditRecovery>;
  readonly releaseGuard: () => void;
  readonly tabChildren: ReturnType<typeof createKeyedChildren>;
  panelAssetsReady?: boolean;
  panelRoot?: HTMLElement;
  panelChildren?: ReturnType<typeof createKeyedChildren>;
  reconciler?: Reconciler;
  frame?: Frame;
  value?: ValueMessage & { value: number };
  appliedFrame?: Frame;
  appliedValue?: ValueMessage;
  active: boolean;
  updating: boolean;
  editEpoch: number;
  focus?: HTMLElement;
  timer?: number;
}

function readFrame(snapshot: SnapshotMessage, kind: ReconcileKind): Frame {
  const members: Member[] = [];
  const keys = new Set<string>();
  const entries = snapshot.children ?? [];
  const panelSizing = entries[0]?.data.panelSizing;
  if (panelSizing !== undefined && panelSizing !== "stable" && panelSizing !== "active") {
    throw new TypeError("Invalid MdTabPanels sizing");
  }
  for (const { key, data } of entries) {
    const { label, icon, panelText, disabled, inlineIcon, density } = data;
    if (data.panelSizing !== panelSizing || !key.trim() || keys.has(key) || typeof label !== "string" || !label.trim() || typeof icon !== "string" ||
        typeof panelText !== "string" || typeof disabled !== "boolean" || typeof inlineIcon !== "boolean" ||
        typeof density !== "number" || !Number.isInteger(density) || density < -4 || density > 0) {
      throw new TypeError("Invalid MdTab registration");
    }
    keys.add(key);
    members.push({ key, label, icon, panelText, disabled, inlineIcon, density });
  }
  return { snapshot, members, panelSizing, presentation: checkPresentation(snapshot.presentation, kind) };
}

function tabs(host: HTMLElement): HTMLElement[] {
  return Array.from(host.children).filter((child): child is HTMLElement => child.localName === childTag);
}

function matchesCoordinate(frame: Frame, value: ValueMessage) {
  return frame.snapshot.generation === value.generation && frame.snapshot.revision === value.revision;
}

function syncPanels(connection: Connection, index: number) {
  if (!connection.panelRoot) return;
  const native = connection.panelRoot.localName === nativePanelRoot;
  const panels = connection.panelRoot.children;
  for (let position = 0; position < panels.length; position++) {
    const panel = panels[position] as HTMLElement;
    if (native) {
      // Adopted SSR may carry an authored tab stop that Core leaves unchanged
      // when the selected index is unchanged. Project the actual selection.
      panel.tabIndex = position === index ? 0 : -1;
    } else {
      panel.hidden = position !== index;
      panel.inert = panel.hidden;
    }
  }
}

function applyMembers(controlId: string, connection: Connection, frame: Frame) {
  const { host } = connection;
  const native = frame.panelSizing !== undefined ||
    (!frame.members.length && connection.panelRoot?.localName === nativePanelRoot);
  const rootTag = native ? nativePanelRoot : "div";
  if (connection.panelRoot?.localName !== rootTag) {
    const shell = host.parentElement!;
    const existing = Array.from(shell.children).find(child => child.hasAttribute(panelContainer));
    const retained = existing?.localName === rootTag ? existing as HTMLElement : undefined;
    const root = retained ?? host.ownerDocument.createElement(rootTag);
    if (!retained) {
      existing?.remove();
      root.setAttribute(panelContainer, "");
      host.after(root);
    }
    connection.panelRoot = root;
    connection.panelChildren = createKeyedChildren(root, native ? "awc-tab-panel" : "div",
      native ? [childKeyAttribute, "id"] : panelAttributes, () => {}, { preserveExisting: true });
  }
  if (frame.panelSizing) {
    const root = connection.panelRoot as HTMLElement & { sizing: "active" | "stable" };
    if (root.sizing !== frame.panelSizing) root.sizing = frame.panelSizing;
  }

  const before = tabs(host);
  const members = frame.members.map(member => {
    const key = encodeURIComponent(member.key);
    const id = `awc-tab-${controlId}-${key}`;
    const panelId = `awc-tab-panel-${controlId}-${key}`;
    const attributes = new Map([
      [childKeyAttribute, member.key], ["id", id], ["label", member.label], ["icon", member.icon],
      ["density", String(member.density)], ["controls", panelId],
    ]);
    if (member.disabled) attributes.set("disabled", "");
    if (member.inlineIcon) attributes.set("inline-icon", "");
    return { key: member.key, attributes, panel: new Map([
      [childKeyAttribute, member.key], ["id", panelId], ["role", "tabpanel"],
      ["aria-labelledby", id], ["tabindex", "0"],
    ]) };
  });
  connection.tabChildren(members);
  connection.panelChildren!(members.map(({ key, panel }) => ({ key, attributes: panel })));
  for (const [index, panel] of Array.from(connection.panelRoot.children).entries()) {
    const text = frame.members[index].panelText;
    if (panel.textContent !== text) panel.textContent = text;
  }
  const after = tabs(host);
  return before.length !== after.length || after.some((tab, index) => tab !== before[index]);
}

function rememberFocus(connection: Connection) {
  const { host, panelRoot } = connection;
  const focused = host.ownerDocument.activeElement as HTMLElement | null;
  if (focused && (focused.parentElement === host || focused.parentElement === panelRoot)) connection.focus = focused;
}

function beginPanelHandoff(connection: Connection): (() => void) | undefined {
  if (!connection.frame?.panelSizing && connection.panelRoot?.localName !== nativePanelRoot) return;
  const shell = connection.host.parentElement;
  if (!shell) return;
  rememberFocus(connection);
  const release = acquireInertGuard(shell);
  const signal = connection.lifetime.signal;
  const finish = () => {
    signal.removeEventListener("abort", finish);
    release();
  };
  signal.addEventListener("abort", finish, { once: true });
  return finish;
}

function nativePanelsReady(connection: Connection, frame: Frame): boolean {
  const { host, panelRoot } = connection;
  if (panelRoot?.localName !== nativePanelRoot || host.nextElementSibling !== panelRoot ||
      !panelRoot.hasAttribute("data-awc-motion-ready")) return false;

  const members = tabs(host);
  if (members.length !== frame.members.length || panelRoot.children.length !== members.length) return false;
  return frame.members.every(({ key }, index) => {
    const tab = members[index];
    const panel = panelRoot.children[index];
    const active = index === host.activeTabIndex;
    return tab.getAttribute(childKeyAttribute) === key && panel.localName === "awc-tab-panel" &&
      panel.getAttribute(childKeyAttribute) === key && panel.getAttribute("role") === "tabpanel" &&
      panel.hasAttribute("data-awc-motion-ready") && tab.id !== "" && panel.id !== "" &&
      tab.getAttribute("aria-controls") === panel.id && panel.getAttribute("aria-labelledby") === tab.id &&
      panel.hasAttribute("active") === active && panel.hasAttribute("inert") !== active &&
      panel.getAttribute("tabindex") === (active ? "0" : "-1");
  });
}

function restoreFocus(connection: Connection) {
  const original = connection.focus;
  connection.focus = undefined;
  if (!original) return;
  const { host } = connection;
  const current = host.ownerDocument.activeElement;
  if (current && current !== original && current.localName !== "body" && current.localName !== "html") return;
  const retainedTab = original.parentElement === host && !original.hasAttribute("disabled") &&
    original.getAttribute("aria-disabled") !== "true";
  const retainedPanel = original.parentElement === connection.panelRoot && !original.hidden && !original.inert;
  const target = retainedTab || retainedPanel ? original : tabs(host)[host.activeTabIndex];
  if (target && current !== target) target.focus({ preventScroll: true });
}

export function createTabsLibrary(
  options: LibraryOptions, kind: ReconcileKind, loadPanelAssets?: () => Promise<void>,
): DeliveryModule {
  const { scope, core, ownership, console: output = globalThis.console, createChannelDelivery = createDelivery } = options;
  const connections = new Map<string, Connection>();
  const delivery = createChannelDelivery({
    console: output,
    onEditStopped(id, connectionId) {
      const connection = connections.get(id);
      if (connection?.id === connectionId) connection.recovery.offerRetry();
    },
    onEditAdmitted(id, connectionId, current) {
      const connection = connections.get(id);
      if (connection?.id === connectionId) connection.recovery.waitForOutcome(current);
    },
    onMessage(message, id) {
      const connection = connections.get(id);
      if (!connection) return;
      if (message.type === "snapshot") connection.frame = readFrame(message, kind);
      else if (message.type === "value" && message.directive === "apply") {
        if (typeof message.value !== "number" || !Number.isInteger(message.value) || message.value < -1) {
          throw new TypeError("Invalid MdTabs active index");
        }
        connection.value = { ...message, value: message.value };
        delivery.forgetCurrentEdit(id);
        connection.recovery.clear();
      } else if (message.type === "outcome") {
        connection.recovery.outcome(message);
        return;
      } else return;
      start(id, connection);
    },
  });

  function start(id: string, connection: Connection) {
    if (connection.updating || !connection.frame || !connection.value || !matchesCoordinate(connection.frame, connection.value)) return;
    connection.updating = true;
    const finishPanelHandoff = beginPanelHandoff(connection);
    void update(id, connection, finishPanelHandoff).catch(() => {
      finishPanelHandoff?.();
      if (connections.get(id) !== connection) return;
      disconnect(id, connection.id, true);
      output.error("The MdTabs snapshot could not be applied.");
    }).finally(() => {
      finishPanelHandoff?.();
      connection.updating = false;
      if (connections.get(id) === connection &&
          (connection.frame !== connection.appliedFrame || connection.value !== connection.appliedValue)) start(id, connection);
    });
  }

  async function update(id: string, connection: Connection, finishPanelHandoff?: () => void) {
    const { host, owner, lifetime } = connection;
    const current = () => connections.get(id) === connection;
    const sink = delivery.sink(id, tag);
    const frame = connection.frame!;
    const value = connection.value!;
    const obsolete = () => !current() || connection.frame !== frame || connection.value !== value;
    if (frame.panelSizing && !connection.panelAssetsReady) {
      if (!loadPanelAssets) throw new Error("Core panel modules are unavailable");
      let loaded = false;
      let failed = false;
      let failure: unknown;
      void loadPanelAssets().then(() => { loaded = true; }, reason => {
        failed = true;
        failure = reason;
      });
      await waitForReadoutHandoff(scope, lifetime.signal, readAssetFailureMs(host.ownerDocument), () => {
        if (obsolete()) return true;
        if (failed) throw failure ?? new Error("Core panel modules are unavailable");
        return loaded;
      });
      if (obsolete()) return;
      connection.panelAssetsReady = true;
    }
    const freshValue = value !== connection.appliedValue;
    let changed = false;
    const apply = () => {
      if (!current()) return;
      setHostReadiness(host, "core-upgraded");
      connection.reconciler ??= createLibraryReconciler({
        host, kind, scope, onEvent() {},
        onDiagnostic(id, args) {
          sink.report(id === diagnostics.consumerMetadataIgnored.id
            ? diagnostics.consumerMetadataIgnored : diagnostics.eventNotForwarded, args);
        },
      });
      if (connection.appliedFrame !== frame) {
        if (!finishPanelHandoff) rememberFocus(connection);
        connection.reconciler.applyChecked(frame.presentation);
        changed = applyMembers(id, connection, frame);
      }
    };
    if (connection.active) apply();
    else await core.applyFirstSnapshot(host, lifetime.signal, apply);
    // Core's slotchange reconciliation runs after direct children are moved.
    if (changed) await new Promise<void>(resolve => scope.setTimeout(resolve, 0));
    if (!current()) return;
    connection.appliedFrame = frame;
    if (connection.frame !== frame || connection.value !== value) return;
    if (freshValue) host.activeTabIndex = value.value;
    connection.appliedValue = value;
    syncPanels(connection, host.activeTabIndex);
    const nativePanels = connection.panelRoot?.localName === nativePanelRoot;
    if (!connection.active || nativePanels) {
      await waitForReadoutHandoff(scope, lifetime.signal, readAssetFailureMs(host.ownerDocument), () =>
        obsolete() ||
        (host.hasAttribute("data-awc-motion-ready") && tabs(host).every(tab => tab.getAttribute("role") === "tab") &&
          (!nativePanels || nativePanelsReady(connection, frame))),
      connection.panelRoot ? [host, connection.panelRoot] : [host]);
      if (obsolete()) return;
    }
    finishPanelHandoff?.();
    if (!connection.active) {
      const onSelection = (event: Event) => {
        const detail = (event as CustomEvent<{ index?: unknown }>).detail;
        const index = detail?.index;
        if (!current() || connection.updating || event.target !== host || typeof index !== "number" ||
            !Number.isInteger(index) || index !== host.activeTabIndex || index < 0) return;
        syncPanels(connection, index);
        connection.editEpoch++;
        connection.recovery.newEdit(() => sink.edit(index));
      };
      const onRestore = (event: PageTransitionEvent) => {
        if (!event.persisted || !current()) return;
        const applied = connection.appliedValue;
        const epoch = connection.editEpoch;
        delivery.forgetCurrentEdit(id);
        connection.recovery.clear();
        sink.nonEdit?.({ type: "nonEdit", source: "stateRestore", value: host.activeTabIndex },
          () => current() && connection.appliedValue === applied && connection.editEpoch === epoch);
      };
      host.addEventListener("mdTabChange", onSelection);
      scope.addEventListener("pageshow", onRestore);
      lifetime.signal.addEventListener("abort", () => {
        host.removeEventListener("mdTabChange", onSelection);
        scope.removeEventListener("pageshow", onRestore);
      }, { once: true });
      connection.active = true;
      scope.clearTimeout(connection.timer);
      setHostReadiness(host, "capture-ready");
      connection.releaseGuard();
      owner.markAttached();
    }
    restoreFocus(connection);
    if (freshValue) sink.nonEdit?.({ type: "nonEdit", source: "structure", revision: value.revision, value: host.activeTabIndex },
      () => current() && connection.appliedValue === value);
  }

  function release(connection: Connection) {
    connection.active = false;
    scope.clearTimeout(connection.timer);
    connection.lifetime.abort();
    connection.recovery.clear();
    connection.reconciler?.release();
    connection.releaseGuard();
  }

  function disconnect(id: string, connectionId: string, failed = false) {
    const connection = connections.get(id);
    if (connection?.id !== connectionId) return;
    connections.delete(id);
    const notice = (connection.active || failed) && connection.host.isConnected;
    if (failed && (connection.frame?.panelSizing || connection.panelRoot?.localName === nativePanelRoot)) {
      connection.panelRoot?.remove();
    }
    release(connection);
    delivery.module.disconnect(id, connectionId);
    setHostReadiness(connection.host, "blazor-connected", false);
    setHostReadiness(connection.host, "capture-ready", false);
    connection.owner.release();
    if (notice) showStartupFailure(connection.host, () => {
      persistStartupDrafts(scope, connection.host.ownerDocument);
      scope.history.go(0);
    });
  }

  return {
    connect(id, connectionId, endpoint, message, runtime) {
      const previous = connections.get(id);
      const owner = previous?.owner ?? ownership.claim(id, tag, () => {
        const connection = connections.get(id);
        if (connection?.owner === owner && connection) disconnect(id, connection.id);
      });
      if (!owner) throw new Error("MdTabs has no eligible Shell");
      try { delivery.module.connect(id, connectionId, endpoint, message, runtime); }
      catch (error) {
        if (!previous) owner.release();
        throw error;
      }
      const host = owner.host as TabsHost;
      clearStartupFailure(host);
      const releaseGuard = acquireInertGuard(host);
      if (previous) release(previous);
      const connection: Connection = {
        id: connectionId, host, owner, lifetime: new AbortController(), releaseGuard,
        recovery: createDiscreteEditRecovery(scope, host, delivery, id, connectionId),
        tabChildren: createKeyedChildren(host, childTag, tabAttributes,
          () => delivery.sink(id, tag).report(diagnostics.prerenderedOptionsReplaced, [tag]), { preserveExisting: true }),
        active: false, updating: false, editEpoch: 0,
      };
      connections.set(id, connection);
      connection.timer = scope.setTimeout(() => disconnect(id, connectionId, true), readAssetFailureMs(host.ownerDocument));
      setHostReadiness(host, "blazor-connected");
    },
    receive: delivery.module.receive,
    disconnect,
  };
}
