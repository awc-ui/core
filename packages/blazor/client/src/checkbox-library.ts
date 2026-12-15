import { createDiscreteEditRecovery } from "./discrete-edit-recovery";
import { createLibraryReconciler } from "./aria-routing";
import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import { listenForDiscreteFormLifecycle } from "./form-lifecycle";
import { createDelivery, type DeliveryModule } from "./delivery";
import { persistStartupDrafts } from "./draft-storage";
import { diagnostics } from "./generated/diagnostics";
import { metadata } from "./generated/metadata";
import type { LibraryOptions, TextFieldOwner } from "./library";
import { eventPayload, listen } from "./listen";
import type { SnapshotMessage, ValueMessage } from "./protocol/messages";
import { checkPresentation, type Presentation } from "./protocol/presentation";
import { hasHostReadiness, setHostReadiness } from "./readiness";
import { type Reconciler } from "./reconcile";
import { clearStartupFailure, showStartupFailure } from "./startup-failure";
import { attachDiscreteSubmit } from "./submit-flush";

const tag = "awc-checkbox";
const kind = { tag, ...metadata[tag] };
const toggleDelivery = kind.events.mdChange.frequency === "every" ? { coalesce: false as const } : undefined;

interface CheckboxHost extends HTMLElement {
  checked: boolean;
  disabled: boolean;
  softDisabled: boolean;
  indeterminate: boolean;
}

interface Connection {
  readonly id: string;
  readonly owner: TextFieldOwner;
  readonly host: CheckboxHost;
  readonly lifetime: AbortController;
  readonly recovery: ReturnType<typeof createDiscreteEditRecovery>;
  snapshot?: SnapshotMessage;
  value?: ValueMessage & { value: boolean };
  reconciler?: Reconciler;
  stopEvents?: () => void;
  submit?: ReturnType<typeof attachDiscreteSubmit>;
  mixedRevision?: number;
  pausedForAttach: boolean;
  waiting: boolean;
  active: boolean;
}

function writeChecked(host: CheckboxHost, value: boolean): void {
  if (host.checked !== value) host.checked = value;
}

const labelIdFor = (id: string) => "awc-checkbox-label-" + id;

function applyLabel(controlId: string, host: CheckboxHost, text: string, active: boolean): void {
  const shell = host.parentElement;
  if (!shell) return;
  const labelId = labelIdFor(controlId);
  const usesDefaultLabel = host.getAttribute("aria-labelledby") === labelId;
  let label = shell.querySelector<HTMLLabelElement>(":scope > label[data-awc-checkbox-label]");
  if (!text) {
    label?.remove();
    if (usesDefaultLabel) host.removeAttribute("aria-labelledby");
    return;
  }
  if (!label) {
    label = host.ownerDocument.createElement("label");
    label.setAttribute("data-awc-checkbox-label", "");
    host.after(label);
  }
  if (label.textContent !== text) label.textContent = text;
  if (active) {
    if (!host.id) host.id = "awc-checkbox-" + controlId;
    label.id = labelId;
    if (host.hasAttribute("aria-label") && usesDefaultLabel) {
      host.removeAttribute("aria-labelledby");
    } else if (!host.hasAttribute("aria-label") && !host.hasAttribute("aria-labelledby")) {
      host.setAttribute("aria-labelledby", labelId);
    }
    if (label.htmlFor !== host.id) label.htmlFor = host.id;
  }
}

function mountReadout(host: CheckboxHost, presentation: Presentation, value: boolean): void {
  const document = host.ownerDocument;
  const density = presentation.properties.get("density");
  if (typeof density === "number" && density >= -4 && density < 0) host.setAttribute("density", String(density));
  const readout = document.createElement("span");
  readout.setAttribute("slot", "awc-browser-placeholder");
  readout.setAttribute("data-awc-browser-placeholder", tag);
  readout.setAttribute("aria-busy", "true");
  const mark = document.createElement("span");
  const state = presentation.properties.get("indeterminate") ? "mixed" : value ? "checked" : "unchecked";
  mark.setAttribute("data-awc-placeholder-mark", state);
  mark.setAttribute("role", "img");
  mark.setAttribute("aria-label", { checked: "Checked", unchecked: "Unchecked", mixed: "Mixed" }[state]);
  readout.append(mark);
  const message = presentation.properties.get("errorText") || presentation.properties.get("supportingText");
  if (typeof message === "string" && message) {
    const support = document.createElement("span");
    support.setAttribute("data-awc-placeholder-support", "");
    support.textContent = message;
    readout.append(support);
  }
  host.setAttribute("data-awc-browser-pending", "");
  host.append(readout);
}

export function createCheckboxLibrary({ scope, ownership, core, console: output = globalThis.console, createChannelDelivery = createDelivery }: LibraryOptions): DeliveryModule {
  const connections = new Map<string, Connection>();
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
        case "submitDecision":
          connection.submit?.decide(message);
          break;
        case "snapshot": {
          if (Object.hasOwn(message.presentation, "checkboxRepair")) {
            const repair = message.presentation.checkboxRepair;
            if (!connection.active || message.children !== undefined || Object.keys(message.presentation).length !== 1 ||
                !repair || typeof repair !== "object" || Array.isArray(repair) ||
                Object.keys(repair).length !== 2 ||
                typeof repair.checked !== "boolean" || typeof repair.indeterminate !== "boolean") {
              throw new TypeError("Invalid MdCheckbox draft repair");
            }
            delivery.forgetCurrentEdit(id);
            connection.recovery.clear();
            writeChecked(connection.host, repair.checked);
            if (connection.host.indeterminate !== repair.indeterminate) connection.host.indeterminate = repair.indeterminate;
            break;
          }
          const presentation = checkPresentation(message.presentation, kind);
          if (connection.active) {
            applySnapshot(id, connection, message, presentation);
            applyLabel(id, connection.host, presentation.checkboxLabel, true);
          } else {
            connection.snapshot = message;
            start(id, connection);
          }
          break;
        }
        case "value":
          if (message.directive === "ackOnly") break;
          if (typeof message.value !== "boolean") throw new TypeError("MdCheckbox requires a boolean value");
          if (connection.active) {
            delivery.forgetCurrentEdit(id);
            connection.recovery.clear();
            writeChecked(connection.host, message.value);
          } else {
            connection.value = { ...message, value: message.value };
            start(id, connection);
          }
          break;
        case "outcome": {
          const edit = connection.recovery.outcome(message);
          if (edit && message.kind === "accepted" && typeof message.value === "boolean" &&
              connection.host.checked === edit.value) {
            writeChecked(connection.host, message.value);
          }
          break;
        }
      }
    },
  });

  function applySnapshot(id: string, connection: Connection, message: SnapshotMessage, presentation: Presentation): void {
    const { host } = connection;
    if (presentation.attributes.has("aria-labelledby") &&
        host.getAttribute("aria-labelledby") === labelIdFor(id)) {
      host.removeAttribute("aria-labelledby");
    }
    connection.reconciler?.apply(message.presentation);
    if (connection.mixedRevision !== presentation.checkboxIndeterminateRevision) {
      connection.mixedRevision = presentation.checkboxIndeterminateRevision;
      const mixed = presentation.properties.get("indeterminate") === true;
      if (host.indeterminate !== mixed) host.indeterminate = mixed;
    }
  }

  function reload(host: HTMLElement): void {
    persistStartupDrafts(scope, host.ownerDocument);
    scope.history.go(0);
  }

  function start(id: string, connection: Connection): void {
    if (connection.waiting || !connection.snapshot || !connection.value) return;
    connection.waiting = true;
    void attach(id, connection).catch(() => {
      if (connections.get(id) !== connection) return;
      disconnect(id, connection.id);
      showStartupFailure(connection.host, () => reload(connection.host));
      output.error("The first MdCheckbox snapshot could not be applied.");
    });
  }

  async function attach(id: string, connection: Connection): Promise<void> {
    const { host, lifetime } = connection;
    const current = () => connections.get(id) === connection;
    const sink = delivery.sink(id, tag);
    if (hasHostReadiness(host, "mounting") && !hasHostReadiness(host, "presentation-ready") &&
        !host.hasAttribute("data-awc-browser-pending")) {
      const presentation = checkPresentation(connection.snapshot!.presentation, kind);
      mountReadout(host, presentation, connection.value!.value);
      applyLabel(id, host, presentation.checkboxLabel, false);
    }
    setHostReadiness(host, "markup-available");

    let appliedSnapshot: SnapshotMessage | undefined;
    let appliedValue: Connection["value"];
    const hasNewState = () => appliedSnapshot !== connection.snapshot || appliedValue !== connection.value;
    do {
      await core.applyFirstSnapshot(host, lifetime.signal, () => {
        if (!current()) return;
        setHostReadiness(host, "core-upgraded");
        connection.reconciler ??= createLibraryReconciler({
          scope, host, kind,
          onEvent(name, event) {
            if (connection.active && event.target === host) sink.command(name, eventPayload((event as CustomEvent).detail));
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
          applySnapshot(id, connection, appliedSnapshot, checkPresentation(appliedSnapshot.presentation, kind));
        }
        if (appliedValue !== connection.value) {
          appliedValue = connection.value!;
          writeChecked(host, appliedValue.value);
        }
      });
      if (!current()) return;
      if (!appliedSnapshot || !appliedValue) throw new Error("Core did not apply the first MdCheckbox snapshot");
      if (host.hasAttribute("data-awc-browser-pending") && !hasNewState()) {
        const { properties } = checkPresentation(appliedSnapshot.presentation, kind);
        const mixed = properties.get("indeterminate") === true;
        const checked = appliedValue.value && !mixed;
        await waitForReadoutHandoff(scope, lifetime.signal, readAssetFailureMs(host.ownerDocument),
          () => !current() || hasNewState() || (
            host.hasAttribute("data-awc-motion-ready") &&
            host.classList.contains("md-checkbox--indeterminate") === mixed &&
            host.classList.contains("md-checkbox--checked") === checked &&
            Boolean(host.shadowRoot?.querySelector('[part="target"]'))
          ));
        if (!current()) return;
      }
    } while (hasNewState());

    const release = listen(host, [
      { name: kind.binding.event, class: "command" },
      { name: "mdValidityChange", class: "notification" },
    ], {
      ...sink,
      command(_name, payload) {
        if (!current() || !connection.active || !payload || typeof payload !== "object" || Array.isArray(payload)) return;
        const { detail } = payload;
        if (!detail || typeof detail !== "object" || Array.isArray(detail) ||
            typeof detail.checked !== "boolean" || typeof detail.indeterminate !== "boolean") return;
        const mask = Number(detail.checked) + 2 * Number(detail.indeterminate);
        connection.recovery.newEdit(() => sink.edit(mask, toggleDelivery));
      },
    });
    const releaseLifecycle = listenForDiscreteFormLifecycle(host, sink, "boolean",
      () => (host.checked ? 1 : 0) + (host.indeterminate ? 2 : 0));
    connection.stopEvents = () => {
      releaseLifecycle();
      release();
    };
    connection.submit = attachDiscreteSubmit(scope, host, delivery, id, connection.id);
    connection.active = true;
    const presentation = checkPresentation(appliedSnapshot.presentation, kind);
    setHostReadiness(host, "capture-ready");
    applyLabel(id, host, presentation.checkboxLabel, true);
    if (host.hasAttribute("data-awc-browser-pending")) {
      // Core schedules a new render when its readout flag is removed. Keep capture
      // armed but defer attachment until the real checkbox role and state are present.
      setHostReadiness(host, "presentation-ready");
      host.removeAttribute("data-awc-browser-pending");
      host.querySelector(":scope > [data-awc-browser-placeholder='awc-checkbox']")?.remove();
    }
    if (hasHostReadiness(host, "presentation-ready")) {
      await waitForReadoutHandoff(scope, lifetime.signal, readAssetFailureMs(host.ownerDocument), () => {
        const tabindex = host.getAttribute("aria-hidden") === "true" ? null : host.disabled ? "-1" : "0";
        return !current() || (
          host.getAttribute("role") === "checkbox" &&
          host.getAttribute("aria-checked") === (host.indeterminate ? "mixed" : String(host.checked)) &&
          host.getAttribute("aria-disabled") === (host.disabled || host.softDisabled ? "true" : null) &&
          host.getAttribute("tabindex") === tabindex
        );
      }, [host]);
    }
    if (!current()) return;
    if (connection.pausedForAttach && !checkPresentation(connection.snapshot!.presentation, kind).attributes.has("inert")) {
      host.inert = false;
    }
    connection.pausedForAttach = false;
    connection.owner.markAttached();
  }

  function release(connection: Connection): void {
    connection.active = false;
    connection.recovery.clear();
    connection.lifetime.abort();
    connection.stopEvents?.();
    connection.submit?.release();
    connection.reconciler?.release();
  }

  function disconnect(id: string, connectionId: string): void {
    const connection = connections.get(id);
    if (connection?.id !== connectionId) return;
    connections.delete(id);
    const wasActive = connection.active;
    release(connection);
    if (connection.pausedForAttach) connection.host.inert = false;
    delivery.module.disconnect(id, connectionId);
    setHostReadiness(connection.host, "blazor-connected", false);
    setHostReadiness(connection.host, "capture-ready", false);
    connection.owner.release();
    if (wasActive && connection.host.isConnected) {
      showStartupFailure(connection.host, () => reload(connection.host));
    }
  }

  return {
    connect(id, connectionId, endpoint, message, runtime) {
      const previous = connections.get(id);
      const owner = previous?.owner ?? ownership.claim(id, tag, () => {
        const connection = connections.get(id);
        if (connection?.owner === owner && connection) disconnect(id, connection.id);
      });
      if (!owner) throw new Error("MdCheckbox has no eligible Shell");
      try {
        delivery.module.connect(id, connectionId, endpoint, message, runtime);
      } catch (error) {
        if (!previous) owner.release();
        throw error;
      }
      const host = owner.host as CheckboxHost;
      clearStartupFailure(host);
      const pausedForAttach = previous?.pausedForAttach ||
        ((previous?.active || (host.getAttribute("role") === "checkbox")) && !host.inert);
      if (pausedForAttach) host.inert = true;
      if (previous) release(previous);
      setHostReadiness(host, "capture-ready", false);
      connections.set(id, {
        id: connectionId, owner, host, lifetime: new AbortController(),
        recovery: createDiscreteEditRecovery(scope, host, delivery, id, connectionId), pausedForAttach, waiting: false, active: false,
      });
      setHostReadiness(host, "blazor-connected");
    },
    receive: delivery.module.receive,
    disconnect,
  };
}
