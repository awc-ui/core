import type { ChildEntry, JsonValue } from "./protocol/messages";
import { createLibraryReconciler } from "./aria-routing";
import { enhancedButtonHref } from "./button-navigation";
import { waitForReadoutHandoff } from "./browser-placeholder";
import { createDelivery, type DeliveryModule } from "./delivery";
import { persistStartupDrafts } from "./draft-storage";
import { diagnostics } from "./generated/diagnostics";
import { readAssetFailureMs } from "./head-config";
import { acquireInertGuard } from "./inert-guard";
import type { LibraryOptions, TextFieldOwner } from "./library";
import type { EventSink } from "./listen";
import { readMeterFormatOptions, type MeterFormatOptions } from "./meter-format-options";
import { checkPresentation, type Presentation } from "./protocol/presentation";
import { setHostReadiness } from "./readiness";
import { type Reconciler, type ReconcileKind } from "./reconcile";
import { clearStartupFailure, showStartupFailure } from "./startup-failure";
import { createMethodDispatcher, type PrepareMethod, type TextFieldMethodDispatcher } from "./text-field-methods";

interface ActionHost extends HTMLElement {
  disabled: boolean;
  interactive?: boolean;
  softDisabled: boolean;
  extended?: boolean;
  label?: string;
  announce?: boolean;
  live?: boolean;
  ariaLabelProp?: string;
  formatOptions?: Intl.NumberFormatOptions;
  src?: string;
  removable?: boolean;
  selectable?: boolean;
  selected?: boolean;
  headline?: string;
  subtitle?: string;
  leadingIcon?: string;
  leadingIconLabel?: string;
  variant?: string;
  vertical?: boolean;
}

interface Connection {
  readonly id: string;
  readonly owner: TextFieldOwner;
  readonly host: ActionHost;
  readonly lifetime: AbortController;
  readonly releaseGuard: () => void;
  readonly methods?: TextFieldMethodDispatcher;
  firstSnapshotTimer?: number;
  appBarFontWait?: AbortController;
  latest?: ActionSnapshot;
  appliedPresentation?: Presentation;
  appliedMeterFormat?: string | null;
  reconciler?: Reconciler;
  removeEvents?: () => void;
  removeStartupGuard?: () => void;
  attaching: boolean;
}

interface ActionSnapshot {
  readonly presentation: Presentation;
  readonly meterFormat?: MeterFormatOptions;
  readonly applyProjection?: (host: HTMLElement) => void;
  readonly applyChildren?: (host: HTMLElement, signal: AbortSignal) => void | (() => void);
}

interface ActionEvents {
  readonly host: ActionHost;
  readonly sink: EventSink;
  readonly current: () => boolean;
  readonly presentation: () => Presentation | undefined;
}

interface IconButtonRouter {
  readonly URL: typeof URL;
  getNavigate(): ((href: string) => void) | undefined;
}

interface IconButtonActivation {
  readonly originalEvent: MouseEvent;
  readonly href: string;
  readonly target: string;
  onActivated(callback: (selected: boolean) => void, handlesNavigation: boolean): void;
}

export function createAvatarLibrary(options: LibraryOptions, kind: ReconcileKind): DeliveryModule {
  return createActionLibrary(options, kind, ({ host, sink, current, presentation }) => {
    const forward = (event: Event) => {
      if (!current() || !host.isConnected || event.composedPath()[0] !== host ||
          !(event instanceof options.scope.CustomEvent)) return;
      const src = event.detail?.src;
      if (typeof src === "string" && src !== "" && src === host.src && src === presentation()?.properties.get("src")) {
        void sink.notify(event.type, { detail: { src } });
      }
    };
    host.addEventListener("mdLoad", forward);
    host.addEventListener("mdError", forward);
    return () => {
      host.removeEventListener("mdLoad", forward);
      host.removeEventListener("mdError", forward);
    };
  }, host => host.hasAttribute("role"), undefined, undefined, "beforeSnapshot");
}

export function createBadgeLibrary(options: LibraryOptions, kind: ReconcileKind): DeliveryModule {
  return createActionLibrary(options, kind, () => () => {},
    host => host.getAttribute("role") === "status");
}

const cardContent = "data-awc-card-content";

function applyCardContent(host: HTMLElement, text: string | undefined): void {
  let content = Array.from(host.children).find(child => child.hasAttribute(cardContent));
  if (text === undefined) {
    content?.remove();
    return;
  }
  if (!content) {
    content = host.ownerDocument.createElement("span");
    content.setAttribute(cardContent, "");
    host.append(content);
  }
  if (content.textContent !== text) content.textContent = text;
}

export function createCardLibrary(options: LibraryOptions, kind: ReconcileKind): DeliveryModule {
  return createActionLibrary(options, kind, ({ host, sink, current, presentation }) => {
    const click = (event: Event) => {
      if (!current() || event.composedPath()[0] !== host || event.defaultPrevented ||
          !host.interactive || host.disabled || host.softDisabled ||
          !(event instanceof options.scope.CustomEvent) || !(event.detail instanceof options.scope.MouseEvent)) return;
      if (presentation()?.button.cancelClick) {
        event.preventDefault();
        return;
      }
      sink.command("mdClick", { detail: {} });
    };
    host.addEventListener("mdClick", click);
    return () => host.removeEventListener("mdClick", click);
  }, host => host.shadowRoot?.querySelector("slot:not([name])") != null &&
    (host.getAttribute("role") === "button") === Boolean(host.interactive));
}

export function createDividerLibrary(options: LibraryOptions, kind: ReconcileKind): DeliveryModule {
  return createActionLibrary(options, kind, () => () => {},
    host => host.getAttribute("role") === "separator" &&
      host.getAttribute("aria-orientation") === (host.vertical ? "vertical" : "horizontal"));
}

export function createLoadingIndicatorLibrary(options: LibraryOptions, kind: ReconcileKind): DeliveryModule {
  return createActionLibrary(options, kind, () => () => {},
    host => host.getAttribute("role") === "progressbar" &&
      host.getAttribute("aria-label") === host.label &&
      host.getAttribute("aria-live") === "polite");
}

export function createSkeletonLibrary(options: LibraryOptions, kind: ReconcileKind): DeliveryModule {
  return createActionLibrary(options, kind, () => () => {}, host => host.announce === false
    ? host.getAttribute("aria-hidden") === "true" &&
      ["role", "aria-busy", "aria-live"].every(name => !host.hasAttribute(name))
    : host.getAttribute("role") === "status" &&
      typeof host.ariaLabelProp === "string" &&
      host.getAttribute("aria-label") === host.ariaLabelProp &&
      host.getAttribute("aria-busy") === "true" &&
      host.getAttribute("aria-live") === "polite" &&
      !host.hasAttribute("aria-hidden"));
}

export function createStatusDotLibrary(options: LibraryOptions, kind: ReconcileKind): DeliveryModule {
  return createActionLibrary(options, kind, () => () => {}, host => {
    const label = host.label ?? "";
    if (!label.trim()) {
      return host.getAttribute("role") === "presentation" &&
        host.getAttribute("aria-hidden") === "true" && !host.hasAttribute("aria-label");
    }
    // Core uses the status role's implicit polite live region.
    return host.getAttribute("role") === (host.live ? "status" : "img") &&
      host.getAttribute("aria-label") === label && !host.hasAttribute("aria-hidden");
  });
}

// An icon-only leading action needs a painted glyph before it can take focus.
function appBarIconFontLoaded(document: Document): boolean {
  return Array.from(document.fonts).some(face =>
    face.status === "loaded" && face.family.replace(/^(['"])(.*)\1$/, "$2") === "Material Symbols Outlined");
}

export function createAppBarLibrary(options: LibraryOptions, kind: ReconcileKind): DeliveryModule {
  return createActionLibrary(options, kind, ({ host, sink, current }) => {
    const activate = (event: Event) => {
      if (current() && host.isConnected && event.composedPath()[0] === host &&
          event instanceof options.scope.CustomEvent && event.detail instanceof options.scope.MouseEvent) {
        sink.command("mdLeadingClick", { detail: {} });
      }
    };
    host.addEventListener("mdLeadingClick", activate);
    return () => host.removeEventListener("mdLeadingClick", activate);
  }, host => {
    const root = host.shadowRoot;
    const inline = host.variant === "small";
    const body = root?.querySelector(inline ? '[part="row"]' : '[part="expanded"]');
    const title = body?.querySelector(inline ? '[part="title"]' : '[part="expanded-headline"]');
    const subtitle = body?.querySelector('[part="subtitle"]');
    if (!body || host.getAttribute("role") !== "banner" ||
        !host.classList.contains(`md-app-bar--${host.variant}`) ||
        (title?.textContent ?? "") !== (host.headline ?? "") ||
        (subtitle?.textContent ?? "") !== (host.subtitle ?? "")) return false;

    const leading = root?.querySelector('[part="leading-icon"]');
    if (!host.leadingIcon) return !leading;
    return leading?.hasAttribute("data-awc-motion-ready") === true &&
      leading.getAttribute("role") === "button" && leading.getAttribute("tabindex") === "0" &&
      leading.getAttribute("aria-label") === host.leadingIconLabel && appBarIconFontLoaded(host.ownerDocument);
  });
}

export function createMeterLibrary(options: LibraryOptions, kind: ReconcileKind): DeliveryModule {
  return createActionLibrary(options, kind, () => () => {},
    host => host.getAttribute("role") === "meter" &&
      host.getAttribute("aria-label") === host.label &&
      ["aria-valuemin", "aria-valuemax", "aria-valuenow", "aria-valuetext"].every(name => host.hasAttribute(name)));
}

export function createProgressIndicatorLibrary(options: LibraryOptions, kind: ReconcileKind): DeliveryModule {
  return createActionLibrary(options, kind, ({ host, sink, current }) => {
    const complete = (event: Event) => {
      if (current() && host.isConnected && event.composedPath()[0] === host &&
          event instanceof options.scope.CustomEvent && event.detail == null) {
        sink.command("mdComplete", { detail: {} });
      }
    };
    host.addEventListener("mdComplete", complete);
    return () => host.removeEventListener("mdComplete", complete);
  }, host => host.getAttribute("role") === "progressbar" &&
    host.getAttribute("aria-label") === host.label, undefined, undefined, "beforeSnapshot");
}

export function createFabLibrary(options: LibraryOptions, kind: ReconcileKind): DeliveryModule {
  return createActionLibrary(options, kind, ({ host, sink, current, presentation }) => {
    const click = (event: Event) => {
      if (!current() || event.target !== host || event.defaultPrevented || host.disabled || host.softDisabled) return;
      const MouseEvent = options.scope.MouseEvent;
      if (!MouseEvent || !((event as CustomEvent<unknown>).detail instanceof MouseEvent)) {
        sink.report(diagnostics.eventNotForwarded, ["mdClick", kind.tag]);
        return;
      }
      if (presentation()?.button.cancelClick) {
        event.preventDefault();
        return;
      }
      sink.command("mdClick", { detail: {} });
    };
    host.addEventListener("mdClick", click);
    return () => host.removeEventListener("mdClick", click);
  });
}

function guardChipRemoval(host: ActionHost): () => void {
  const prevent = (event: Event) => {
    if (event.composedPath()[0] === host) event.preventDefault();
  };
  host.addEventListener("mdRemove", prevent, true);
  return () => host.removeEventListener("mdRemove", prevent, true);
}

export function createChipLibrary(options: LibraryOptions, kind: ReconcileKind): DeliveryModule {
  return createActionLibrary(options, kind, ({ host, sink, current, presentation }) => {
    const { CustomEvent } = options.scope;
    const canForward = () => current() && host.isConnected && !host.disabled && !host.softDisabled;

    const remove = (event: Event) => {
      if (event.composedPath()[0] !== host) return;
      const wasPrevented = event.defaultPrevented;
      // Core checks this synchronously, even if transport cannot deliver the command.
      event.preventDefault();
      if (!wasPrevented && event.cancelable && canForward() && event instanceof CustomEvent && event.detail == null) {
        sink.command("mdRemove", { detail: {} });
      }
    };
    const select = (event: Event) => {
      if (event.composedPath()[0] !== host || !(event instanceof CustomEvent)) return;
      const proposed = event.detail?.selected;
      if (typeof proposed !== "boolean") return;
      const authored = presentation()?.properties.get("selected");
      // Core toggles before emitting. Restore the committed state before any
      // interop so repeated activations propose from the displayed value.
      if (typeof authored === "boolean" && host.selected !== authored) host.selected = authored;
      if (!event.defaultPrevented && canForward()) {
        sink.command("mdSelect", { detail: { selected: proposed } });
      }
    };
    const click = (event: Event) => {
      if (event.composedPath()[0] === host && !event.defaultPrevented && canForward() &&
          event instanceof CustomEvent && event.detail == null) {
        sink.command("mdClick", { detail: {} });
      }
    };

    host.addEventListener("mdRemove", remove, true);
    host.addEventListener("mdSelect", select, true);
    host.addEventListener("mdClick", click);
    return () => {
      host.removeEventListener("mdRemove", remove, true);
      host.removeEventListener("mdSelect", select, true);
      host.removeEventListener("mdClick", click);
    };
  }, host => {
    const removable = host.removable ?? host.variant === "input";
    return host.getAttribute("role") === (removable ? "group" : "button") &&
      Boolean(host.shadowRoot?.querySelector('button[part="remove"]')) === removable &&
      (host.shadowRoot?.querySelector('[part="label"]')?.textContent ?? "") === (host.label ?? "") &&
      (host.getAttribute("aria-disabled") === "true") === (host.disabled || host.softDisabled);
  }, undefined, guardChipRemoval);
}

export function createIconButtonLibrary(
  options: LibraryOptions,
  kind: ReconcileKind,
  router: IconButtonRouter,
): DeliveryModule {
  const activationName = "awc-icon-button-activate";
  return createActionLibrary(options, kind, ({ host, sink, current, presentation }) => {
    const capture = (event: Event) => {
      if (event.target !== host || event.defaultPrevented) return;
      const settings = presentation()?.button;
      if (!current() || !settings || settings.cancelClick) {
        event.preventDefault();
        return;
      }
      const detail = (event as CustomEvent<IconButtonActivation>).detail;
      if (!detail || !(detail.originalEvent instanceof options.scope.MouseEvent) ||
          typeof detail.href !== "string" || typeof detail.target !== "string" ||
          typeof detail.onActivated !== "function") return;
      const navigate = settings.disableEnhancedNavigation ? undefined : router.getNavigate();
      const route = navigate && enhancedButtonHref(
        detail.href, detail.target, host.ownerDocument.baseURI, detail.originalEvent, router.URL,
      );
      detail.onActivated(selected => {
        if (!current()) return;
        const command = sink.command("mdClick", { detail: { selected } });
        if (navigate && route) {
          void Promise.resolve(command).then(result => {
            if (result === "delivered" && current() && host.isConnected) navigate(route);
          }).catch(() => {
            if (current()) (options.console ?? globalThis.console).error("MdIconButton enhanced navigation failed.");
          });
        }
      }, Boolean(route));
    };
    host.addEventListener(activationName, capture);
    return () => host.removeEventListener(activationName, capture);
  });
}

export function createSplitButtonLibrary(options: LibraryOptions, kind: ReconcileKind): DeliveryModule {
  const activationName = "awc-split-button-activate";
  return createActionLibrary(options, kind, ({ host, sink, current, presentation }) => {
    const capture = (event: Event) => {
      if (event.target !== host || event.defaultPrevented) return;
      if (!current() || host.disabled || host.softDisabled || presentation()?.button.cancelClick) {
        event.preventDefault();
        return;
      }
      const detail = (event as CustomEvent<{
        part: "leading" | "trailing";
        onActivated(callback: (checked?: boolean) => void): void;
      }>).detail;
      if (!detail || typeof detail.onActivated !== "function") return;
      if (detail.part === "leading") {
        detail.onActivated(() => {
          if (current()) sink.command("mdLeadingClick", { detail: {} });
        });
      } else if (detail.part === "trailing") {
        detail.onActivated(checked => {
          if (current() && typeof checked === "boolean") {
            sink.command("mdTrailingClick", { detail: { checked } });
          }
        });
      }
    };
    host.addEventListener(activationName, capture);
    return () => host.removeEventListener(activationName, capture);
  }, host => ["leading", "trailing"].every(part => {
    const button = host.shadowRoot?.querySelector<HTMLButtonElement>('button[part="' + part + '"]');
    return button?.disabled === host.disabled &&
      (button.getAttribute("aria-disabled") === "true") === (host.disabled || host.softDisabled);
  }));
}

export function createActionLibrary(
  options: LibraryOptions,
  kind: ReconcileKind,
  bindEvents: (events: ActionEvents) => () => void,
  rendered: (host: ActionHost) => boolean = host => host.getAttribute("role") === "button" &&
    host.getAttribute("aria-disabled") === String(host.disabled || host.softDisabled),
  children?: (entries: readonly ChildEntry[]) => ActionSnapshot["applyChildren"],
  guardDuringAttach?: (host: ActionHost) => () => void,
  eventTiming: "beforeSnapshot" | "afterHandoff" = "afterHandoff",
  prepareMethod?: (host: HTMLElement, name: string, args: readonly JsonValue[]) => ReturnType<PrepareMethod>,
  projectPresentation?: (presentation: Presentation) => {
    presentation: Presentation;
    apply(host: HTMLElement): void;
  },
): DeliveryModule {
  const { tag } = kind;
  const { scope, ownership, core, console: output = globalThis.console, createChannelDelivery = createDelivery } = options;
  const connections = new Map<string, Connection>();
  const delivery = createChannelDelivery({
    console: output,
    canRecoverCommands: () => tag === "awc-app-bar",
    onMessage(message, controlId) {
      const connection = connections.get(controlId);
      if (!connection) return;
      if (message.type === "methodCall") {
        void connection.methods?.dispatch(message).then(result => {
          if (result && connections.get(controlId) === connection) {
            return delivery.sendMethodResult(controlId, connection.id, result);
          }
        }).catch(() => {});
        return;
      }
      if (message.type !== "snapshot") return;
      let presentation = checkPresentation(message.presentation, kind);
      if (tag === "awc-progress-indicator") {
        // Core's completion watcher reads the other inputs during the setter.
        const complete = presentation.properties.get("complete");
        if (complete !== undefined) {
          const properties = new Map(presentation.properties);
          properties.delete("complete");
          properties.set("complete", complete);
          presentation = { ...presentation, properties };
        }
      }
      let meterFormat: MeterFormatOptions | undefined;
      if (tag === "awc-meter") {
        const properties = new Map(presentation.properties);
        meterFormat = readMeterFormatOptions(properties.get("formatOptions"));
        properties.delete("formatOptions");
        presentation = { ...presentation, properties };
      }
      const projection = projectPresentation?.(presentation);
      connection.latest = {
        presentation: projection?.presentation ?? presentation,
        applyProjection: projection?.apply,
        meterFormat,
        applyChildren: children?.(message.children ?? []),
      };
      cancelFirstSnapshotTimer(connection);
      if (connection.removeEvents && !connection.attaching) {
        apply(connection, connection.latest);
      } else if (!connection.attaching) {
        connection.attaching = true;
        void attach(controlId, connection).catch(() => {
          if (connections.get(controlId) !== connection) return;
          failMethods(controlId, connection);
          disconnect(controlId, connection.id);
          output.error("The first " + tag + " snapshot could not be applied.");
        });
      }
    },
  });

  function apply(connection: Connection, snapshot: ActionSnapshot): void {
    // Mount children first; their lifecycle work sees the reconciled snapshot.
    const afterApply = snapshot.applyChildren?.(connection.host, connection.lifetime.signal);
    applyPresentation(connection, snapshot);
    afterApply?.();
  }

  function applyPresentation(connection: Connection, { presentation, meterFormat, applyProjection }: ActionSnapshot): void {
    if (tag === "awc-card") applyCardContent(connection.host, presentation.slots.get(""));
    // Core can emit synchronously during property writes, before handoff completes.
    connection.appliedPresentation = presentation;
    // Core uses undefined to derive these booleans from other properties.
    const optionalFlags = tag === "awc-chip" ? ["removable", "selectable"] as const
      : tag === "awc-fab" ? ["extended"] as const : [];
    const resets = optionalFlags.filter(name => presentation.properties.get(name) === null);
    const localSelection = tag === "awc-chip" && presentation.properties.get("selected") === null;
    if (!resets.length && !localSelection) {
      connection.reconciler!.applyChecked(presentation);
      applyProjection?.(connection.host);
      if (tag === "awc-app-bar" && !connection.attaching) updateAppBarFont(connection);

      if (tag === "awc-skeleton" && connection.host.announce) {
        const label = presentation.properties.get("ariaLabelProp");
        // When Core removes aria-label in decorative mode, Stencil clears its
        // backing property. The reconciler may still have the same wire label.
        if (typeof label === "string" && connection.host.ariaLabelProp !== label) {
          connection.host.ariaLabelProp = label;
        }
      }
      if (meterFormat && connection.appliedMeterFormat !== meterFormat.wire) {
        connection.host.formatOptions = meterFormat.value;
        connection.appliedMeterFormat = meterFormat.wire;
      }
      return;
    }
    const properties = new Map(presentation.properties);
    for (const name of resets) properties.delete(name);
    if (localSelection) properties.delete("selected");
    connection.reconciler!.applyChecked({ ...presentation, properties });
    for (const name of resets) {
      if (connection.host[name] !== undefined) connection.host[name] = undefined;
    }
  }

  function updateAppBarFont(connection: Connection): void {
    const { host } = connection;
    const pending = "data-awc-app-bar-icon-pending";
    if (!host.leadingIcon || appBarIconFontLoaded(host.ownerDocument)) {
      connection.appBarFontWait?.abort();
      connection.appBarFontWait = undefined;
      host.removeAttribute(pending);
      return;
    }
    if (connection.appBarFontWait) return;

    const wait = new AbortController();
    connection.appBarFontWait = wait;
    host.setAttribute(pending, "");
    void waitForReadoutHandoff(scope, wait.signal, readAssetFailureMs(host.ownerDocument), () =>
      appBarIconFontLoaded(host.ownerDocument)).then(() => {
      if (!wait.signal.aborted) host.removeAttribute(pending);
    }, () => {
      if (!wait.signal.aborted) fail(host);
    }).finally(() => {
      if (connection.appBarFontWait === wait) connection.appBarFontWait = undefined;
    });
  }

  async function attach(controlId: string, connection: Connection): Promise<void> {
    const { host, owner, lifetime } = connection;
    const current = () => connections.get(controlId) === connection;
    const sink = delivery.sink(controlId, tag);
    const bind = () => bindEvents({ host, sink, current, presentation: () => connection.appliedPresentation });
    let applied: ActionSnapshot | undefined;
    do {
      await core.applyFirstSnapshot(host, lifetime.signal, () => {
        if (!current()) return;
        setHostReadiness(host, "core-upgraded");
        connection.reconciler ??= createLibraryReconciler({
          scope,
          host,
          kind,
          onEvent() {},
          onDiagnostic(id, args) {
            sink.report(id === diagnostics.consumerMetadataIgnored.id
              ? diagnostics.consumerMetadataIgnored : diagnostics.eventNotForwarded, args);
          },
        });
        if (eventTiming === "beforeSnapshot") connection.removeEvents ??= bind();
        applied = connection.latest!;
        apply(connection, applied);
      });
      if (!current()) return;
      if (!applied) throw new Error("Core did not apply the first " + tag + " snapshot");
      await waitForReadoutHandoff(scope, lifetime.signal, readAssetFailureMs(host.ownerDocument), () =>
        !current() || applied !== connection.latest ||
        (host.hasAttribute("data-awc-motion-ready") && rendered(host)), [host, host.shadowRoot]);
      if (!current()) return;
    } while (applied !== connection.latest);

    connection.removeEvents ??= bind();
    connection.attaching = false;
    connection.removeStartupGuard?.();
    connection.removeStartupGuard = undefined;
    setHostReadiness(host, "capture-ready");
    connection.releaseGuard();
    owner.markAttached();
    if (current()) connection.methods?.markReady();
  }

  function fail(host: ActionHost): void {
    showStartupFailure(host, () => {
      persistStartupDrafts(scope, host.ownerDocument);
      scope.history.go(0);
    });
  }

  function cancelFirstSnapshotTimer(connection: Connection): void {
    if (connection.firstSnapshotTimer !== undefined) {
      scope.clearTimeout(connection.firstSnapshotTimer);
      connection.firstSnapshotTimer = undefined;
    }
  }

  function failMethods(controlId: string, connection: Connection): void {
    for (const reply of connection.methods?.failReadiness() ?? []) {
      void delivery.sendMethodResult(controlId, connection.id, reply).catch(() => {});
    }
  }

  function release(connection: Connection): void {
    cancelFirstSnapshotTimer(connection);
    connection.methods?.release();
    connection.lifetime.abort();
    connection.appBarFontWait?.abort();
    if (tag === "awc-app-bar") connection.host.removeAttribute("data-awc-app-bar-icon-pending");
    connection.removeEvents?.();
    connection.removeStartupGuard?.();
    connection.reconciler?.release();
    connection.releaseGuard();
  }

  function disconnect(controlId: string, connectionId: string): void {
    const connection = connections.get(controlId);
    if (connection?.id !== connectionId) return;
    connections.delete(controlId);
    const shell = connection.host.parentElement;
    if (shell?.getAttribute("data-awc-id") === controlId && shell.isConnected) fail(connection.host);
    release(connection);
    delivery.module.disconnect(controlId, connectionId);
    setHostReadiness(connection.host, "blazor-connected", false);
    setHostReadiness(connection.host, "capture-ready", false);
    connection.owner.release();
  }

  return {
    connect(controlId, connectionId, endpoint, message, runtime) {
      const previous = connections.get(controlId);
      const owner = previous?.owner ?? ownership.claim(controlId, tag, () => {
        const connection = connections.get(controlId);
        if (connection?.owner === owner && connection) disconnect(controlId, connection.id);
      });
      if (!owner) throw new Error(tag + " has no eligible Shell");
      const host = owner.host as ActionHost;
      const removeStartupGuard = guardDuringAttach?.(host);
      try {
        delivery.module.connect(controlId, connectionId, endpoint, message, runtime);
      } catch (error) {
        removeStartupGuard?.();
        if (!previous) owner.release();
        throw error;
      }
      const releaseGuard = acquireInertGuard(host);
      clearStartupFailure(host);
      if (previous) release(previous);
      setHostReadiness(host, "capture-ready", false);
      const connection: Connection = {
        id: connectionId,
        owner,
        host,
        lifetime: new AbortController(),
        releaseGuard,
        methods: prepareMethod && createMethodDispatcher(host, readAssetFailureMs(host.ownerDocument), {
          now: () => scope.performance.now(),
          setTimeout: (callback, delay) => scope.setTimeout(callback, delay),
          clearTimeout: handle => scope.clearTimeout(handle),
        }, (name, args) => prepareMethod(host, name, args)),
        removeStartupGuard,
        attaching: false,
      };
      connections.set(controlId, connection);
      connection.firstSnapshotTimer = scope.setTimeout(() => {
        if (connections.get(controlId) !== connection) return;
        failMethods(controlId, connection);
        disconnect(controlId, connectionId);
        output.error(tag + " did not receive its first snapshot.");
      }, readAssetFailureMs(host.ownerDocument));
      setHostReadiness(host, "blazor-connected");
    },
    receive: delivery.module.receive,
    disconnect,
  };
}
