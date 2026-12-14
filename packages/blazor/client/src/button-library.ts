import { createLibraryReconciler } from "./aria-routing";
import { waitForReadoutHandoff } from "./browser-placeholder";
import { enhancedButtonHref } from "./button-navigation";
import { createDelivery, type DeliveryModule } from "./delivery";
import { persistStartupDrafts } from "./draft-storage";
import { diagnostics } from "./generated/diagnostics";
import { readAssetFailureMs } from "./head-config";
import { acquireInertGuard } from "./inert-guard";
import type { LibraryOptions, TextFieldOwner } from "./library";
import { eventPayload, listen, type EventSink } from "./listen";
import { checkPresentation, PresentationError, type Presentation } from "./protocol/presentation";
import { hasHostReadiness, setHostReadiness } from "./readiness";
import { type Reconciler, type ReconcileKind } from "./reconcile";
import { clearStartupFailure, showStartupFailure } from "./startup-failure";

const tag = "awc-button";
const pending = "data-awc-browser-pending";
const prepared = "data-awc-button-prepared";
const readoutSelector = ':scope > [data-awc-browser-placeholder="awc-button"]';
const textSelector = ":scope > [data-awc-button-text]";

export interface ButtonNavigation {
  getNavigate(): ((href: string) => void) | undefined;
  readonly URL: typeof URL;
}

interface CoreClickDetail {
  value: string;
  toggle: boolean;
  selected: boolean;
  href: string;
  target: string;
  originalEvent?: MouseEvent;
}

interface ButtonHost extends HTMLElement {
  disabled: boolean;
  softDisabled: boolean;
  loading: boolean;
  href: string;
  roleOverride: string;
  groupTabindex: number | null;
}

interface ButtonConnection {
  readonly id: string;
  readonly host: ButtonHost;
  readonly owner: TextFieldOwner;
  readonly lifetime: AbortController;
  pendingPresentation?: Presentation;
  presentation?: Presentation;
  reconciler?: Reconciler;
  stopEvents?: () => void;
  releaseGuard?: () => void;
  waiting: boolean;
  active: boolean;
}

function writeText(host: HTMLElement, text: string): void {
  let label = host.querySelector(textSelector);
  if (!text) {
    label?.remove();
    return;
  }
  if (!label) {
    label = host.ownerDocument.createElement("span");
    label.setAttribute("data-awc-button-text", "");
    host.append(label);
  }
  if (label.textContent !== text) label.textContent = text;
}

function mountReadout(host: HTMLElement, presentation: Presentation): void {
  for (const name of ["variant", "density", "size"]) {
    const value = presentation.properties.get(name);
    if (typeof value === "string" || typeof value === "number") host.setAttribute(name, String(value));
  }
  host.toggleAttribute("full-width", presentation.properties.get("fullWidth") === true);

  const existing = host.querySelector(readoutSelector);
  const readout = existing ?? host.ownerDocument.createElement("span");
  readout.replaceChildren();
  readout.setAttribute("slot", "awc-browser-placeholder");
  readout.setAttribute("data-awc-browser-placeholder", tag);
  readout.setAttribute("aria-busy", "true");
  function appendIcon(property: string): void {
    if (!presentation.properties.get(property)) return;
    const icon = host.ownerDocument.createElement("span");
    icon.setAttribute("data-awc-placeholder-icon", "");
    icon.setAttribute("aria-hidden", "true");
    readout.append(icon);
  }
  appendIcon("icon");
  const text = host.ownerDocument.createElement("span");
  text.textContent = presentation.slots.get("") ?? "";
  readout.append(text);
  appendIcon("trailingIcon");
  host.setAttribute(pending, "");
  if (!existing) host.append(readout);
}

export function createButtonLibrary(
  options: LibraryOptions,
  kind: ReconcileKind,
  router: ButtonNavigation,
): DeliveryModule {
  const { scope, ownership, core, console: output = globalThis.console, createChannelDelivery = createDelivery } = options;
  const connections = new Map<string, ButtonConnection>();
  const delivery = createChannelDelivery({
    console: output,
    onMessage(message, id) {
      const connection = connections.get(id);
      if (!connection || message.type !== "snapshot") return;
      const presentation = checkPresentation(message.presentation, kind);
      for (const name of ["href", "target"]) {
        const value = presentation.properties.get(name);
        if (value != null && typeof value !== "string") {
          throw new PresentationError("presentation.properties." + name, "must be a string or null");
        }
      }
      if (connection.active) {
        apply(connection, presentation);
      } else {
        connection.pendingPresentation = presentation;
        start(id, connection);
      }
    },
  });

  function apply(connection: ButtonConnection, presentation: Presentation): void {
    connection.reconciler?.applyChecked(presentation);
    writeText(connection.host, presentation.slots.get("") ?? "");
    connection.presentation = presentation;
  }

  function reload(host: HTMLElement): void {
    persistStartupDrafts(scope, host.ownerDocument);
    scope.history.go(0);
  }

  function start(id: string, connection: ButtonConnection): void {
    if (connection.waiting || !connection.pendingPresentation) return;
    connection.waiting = true;
    void attach(id, connection).catch(() => {
      if (connections.get(id) !== connection) return;
      disconnect(id, connection.id);
      showStartupFailure(connection.host, () => reload(connection.host));
      output.error("The first MdButton snapshot could not be applied.");
    });
  }

  function handleClick(event: Event, connection: ButtonConnection, sink: EventSink, current: () => boolean): void {
    if (event.target !== connection.host || event.defaultPrevented || !current() || !connection.active) return;
    const presentation = connection.presentation;
    if (!presentation || presentation.button.cancelClick) {
      event.preventDefault();
      return;
    }

    const detail = (event as CustomEvent<CoreClickDetail>).detail;
    if (!detail || typeof detail.value !== "string" || typeof detail.toggle !== "boolean" ||
        typeof detail.selected !== "boolean" || typeof detail.href !== "string" || typeof detail.target !== "string") {
      sink.report(diagnostics.eventNotForwarded, ["mdClick", tag]);
      return;
    }

    // The DOM event belongs to Core and can contain non-serializable browser objects.
    const { value, toggle, selected, href, target, originalEvent } = detail;
    const anchor = connection.host.shadowRoot?.querySelector('[part="anchor"]');
    const navigate = presentation.button.disableEnhancedNavigation ? undefined : router.getNavigate();
    const route = navigate && originalEvent && !anchor?.hasAttribute("download")
      ? enhancedButtonHref(href, target, connection.host.ownerDocument.baseURI, originalEvent, router.URL)
      : undefined;
    if (route) originalEvent?.preventDefault();

    const command = sink.command("mdClick", eventPayload({ value, toggle, selected, href, target }));
    if (navigate && route) {
      void Promise.resolve(command).then(result => {
        if (result === "delivered" && current()) navigate(route);
      }).catch(() => {
        if (current()) output.error("MdButton enhanced navigation failed.");
      });
    }
  }

  async function attach(id: string, connection: ButtonConnection): Promise<void> {
    const { host, lifetime } = connection;
    const current = () => connections.get(id) === connection;
    const sink = delivery.sink(id, tag);
    if (hasHostReadiness(host, "mounting") && !hasHostReadiness(host, "presentation-ready")) {
      mountReadout(host, connection.pendingPresentation!);
    }
    setHostReadiness(host, "markup-available");

    let applied: Presentation | undefined;
    do {
      await core.applyFirstSnapshot(host, lifetime.signal, () => {
        if (!current()) return;
        setHostReadiness(host, "core-upgraded");
        connection.reconciler ??= createLibraryReconciler({
          scope, host, kind,
          onEvent(name, event) {
            if (connection.active && !connection.releaseGuard && current() && event.target === host) {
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
        if (applied !== connection.pendingPresentation) {
          applied = connection.pendingPresentation!;
          apply(connection, applied);
          if (host.hasAttribute(pending) && !host.hasAttribute(prepared)) host.setAttribute(prepared, "");
        }
      });
      if (!current()) return;
      if (!applied) throw new Error("Core did not apply the first MdButton snapshot");
      if (host.hasAttribute(pending)) {
        await waitForReadoutHandoff(scope, lifetime.signal, readAssetFailureMs(host.ownerDocument),
          () => !current() || applied !== connection.pendingPresentation ||
            (host.hasAttribute("data-awc-motion-ready") && Boolean(host.shadowRoot?.querySelector('[part="label"]'))));
        if (!current()) return;
      }
    } while (applied !== connection.pendingPresentation);
    connection.pendingPresentation = undefined;

    connection.active = true;
    if (host.hasAttribute(pending)) {
      connection.releaseGuard ??= acquireInertGuard(host);
      setHostReadiness(host, "presentation-ready");
      host.removeAttribute(pending);
      host.removeAttribute(prepared);
      host.querySelector(readoutSelector)?.remove();
    }
    if (hasHostReadiness(host, "presentation-ready")) {
      await waitForReadoutHandoff(scope, lifetime.signal, readAssetFailureMs(host.ownerDocument), () => {
        if (!current()) return true;
        const disabled = host.disabled || host.softDisabled || host.loading;
        if (host.getAttribute("aria-disabled") !== String(disabled)) return false;
        const anchor = host.shadowRoot?.querySelector('[part="anchor"]');
        const groupTabindex = String(host.groupTabindex ?? 0);
        if (anchor) {
          return !disabled && typeof host.href === "string" && anchor.getAttribute("href") === host.href.trim() &&
            anchor.getAttribute("tabindex") === groupTabindex && !host.hasAttribute("tabindex");
        }
        return host.getAttribute("role") === (host.roleOverride || "button") &&
          host.getAttribute("tabindex") === (host.disabled ? "-1" : groupTabindex);
      }, [host, host.shadowRoot]);
    }
    if (!current()) return;
    const click = (event: Event) => handleClick(event, connection, sink, current);
    host.addEventListener("mdClick", click);
    const unlisten = listen(host, [{ name: "mdChange", class: "notification" }], sink);
    connection.stopEvents = () => {
      host.removeEventListener("mdClick", click);
      unlisten();
    };
    setHostReadiness(host, "capture-ready");
    connection.releaseGuard?.();
    connection.releaseGuard = undefined;
    connection.owner.markAttached();
  }

  function release(connection: ButtonConnection): void {
    connection.active = false;
    connection.lifetime.abort();
    connection.host.removeAttribute(prepared);
    connection.stopEvents?.();
    connection.reconciler?.release();
    connection.releaseGuard?.();
    connection.releaseGuard = undefined;
  }

  function disconnect(id: string, connectionId: string): void {
    const connection = connections.get(id);
    if (connection?.id !== connectionId) return;
    const active = connection.active;
    const releaseGuard = connection.releaseGuard;
    connection.releaseGuard = undefined;
    connections.delete(id);
    release(connection);
    delivery.module.disconnect(id, connectionId);
    setHostReadiness(connection.host, "blazor-connected", false);
    setHostReadiness(connection.host, "capture-ready", false);
    connection.owner.release();
    if (active && connection.host.isConnected) showStartupFailure(connection.host, () => reload(connection.host));
    releaseGuard?.();
  }

  return {
    connect(id, connectionId, endpoint, message, runtime) {
      const previous = connections.get(id);
      const owner = previous?.owner ?? ownership.claim(id, tag, () => {
        const connection = connections.get(id);
        if (connection?.owner === owner && connection) disconnect(id, connection.id);
      });
      if (!owner) throw new Error("MdButton has no eligible Shell");
      try {
        delivery.module.connect(id, connectionId, endpoint, message, runtime);
      } catch (error) {
        if (!previous) owner.release();
        throw error;
      }
      const host = owner.host as ButtonHost;
      const interactiveMarkup = !host.hasAttribute(pending) && host.shadowRoot?.querySelector('[part="label"]');
      const releaseGuard = previous?.releaseGuard ??
        (previous?.active || interactiveMarkup ? acquireInertGuard(host) : undefined);
      clearStartupFailure(host);
      if (previous) {
        previous.releaseGuard = undefined;
        release(previous);
      }
      setHostReadiness(host, "capture-ready", false);
      connections.set(id, {
        id: connectionId, owner, host, lifetime: new AbortController(), releaseGuard, waiting: false, active: false,
      });
      setHostReadiness(host, "blazor-connected");
    },
    receive: delivery.module.receive,
    disconnect,
  };
}
