import { prepareCatalogStartup } from "./catalog-startup";
import { applyWithoutInteractionMotion, restoreInteractionMarkers } from "@awc-ui/core/interaction-motion";
import type { DeliveryModule } from "./delivery";
import { markLibraryStartupRegistered } from "./early-watchdog";
import { features } from "./features";
import { createLibrary, type LibraryOptions } from "./library";
import { createButtonGroupLibrary } from "./button-group-library";
import { createOrganizationChartLibrary } from "./organization-chart-library";
import { createButtonLibrary } from "./button-library";
import { createAppBarLibrary, createAvatarLibrary, createBadgeLibrary, createCardLibrary, createChipLibrary, createDividerLibrary, createFabLibrary, createIconButtonLibrary, createLoadingIndicatorLibrary, createMeterLibrary, createProgressIndicatorLibrary, createSkeletonLibrary, createSplitButtonLibrary, createStatusDotLibrary } from "./action-library";
import { createCheckboxLibrary } from "./checkbox-library";
import { createRadioGroupPeer, createRadioLibrary } from "./radio-library";
import { createAccordionLibrary } from "./accordion-library";
import { createListLibrary } from "./list-library";
import { createSegmentedSetLibrary } from "./segmented-set-library";
import { createDatePickerLibrary } from "./date-picker-library";
import { createTimePickerLibrary } from "./time-picker-library";
import { createColorPickerLibrary } from "./color-picker-library";
import { createTransferListLibrary } from "./transfer-list-library";
import { createAutocompleteLibrary } from "./autocomplete-library";
import { createSearchLibrary } from "./search-library";
import { createOtpFieldLibrary } from "./otp-field-library";
import { createRatingLibrary } from "./rating-library";
import { createNumberFieldLibrary } from "./number-field-library";
import { createSliderLibrary } from "./slider-library";
import { createSwitchLibrary } from "./switch-library";
import { createStepperLibrary } from "./stepper-library";
import { createTabsLibrary } from "./tabs-library";
import { createBreadcrumbsLibrary } from "./breadcrumbs-library";
import { createNavigationBarLibrary } from "./navigation-bar-library";
import { createNavigationRailLibrary } from "./navigation-rail-library";
import { createTooltipLibrary } from "./tooltip-library";
import { createTableLibrary } from "./table-library";
import { createDataChartLibrary } from "./data-chart-library";
import { createSparklineLibrary } from "./sparkline-library";
import { createSnackbarLibrary } from "./snackbar-library";
import { createMenuLibrary } from "./menu-library";
import { createFabMenuLibrary } from "./fab-menu-library";
import { createSelectLibrary } from "./select-library";
import { metadata } from "./generated/metadata";
import { readAssetWaits } from "./head-config";
import { waitForCoreSlow } from "./startup-failure";
import { loadCoreDefinition, releaseCoreRegistrationGuard } from "./core-loader";
import { installOwnership, readCompatibility, type OwnershipWindow } from "./ownership";
import { createRuntimeDelivery } from "./runtime-delivery";
import { readAbandonmentMs } from "./head-config";
import { parseRestoreWindowRelease } from "./restore-window";
import { PROTOCOL_VERSION } from "./protocol/messages";

const READINESS_RETRY_MS = 16;
type ProductLibrary = DeliveryModule & {
  createRadioGroup(host: HTMLElement): ReturnType<typeof createRadioGroupPeer>;
  validateShell(controlId: string, attachId: string): "connected" | "duplicate";
  adapter(controlId: string): DeliveryModule;
  bindRestoreRuntime(controlId: string, attachId: string, runtime: string): void;
};
interface AdditionalAdapter {
  readonly create: (options: LibraryOptions) => DeliveryModule;
  readonly dependencies: readonly string[];
}

/** Constructs one bridge over the shared Shell store and runtime delivery. */
export function createProductModule(extraAdapters: ReadonlyMap<string, AdditionalAdapter> = new Map()) {
  let library: ProductLibrary | undefined;

  // Blazor can import the product before any interactive Shell connects.
  {
    const scope = globalThis as OwnershipWindow;
    if (readCompatibility(scope)?.protocol === PROTOCOL_VERSION) {
      markLibraryStartupRegistered(scope);
    }
  }

  function compatibleOwnership(scope: OwnershipWindow) {
    const compatibility = readCompatibility(scope);
    if (!compatibility || compatibility.protocol !== PROTOCOL_VERSION) {
      throw new Error("Awc.Blazor Compatibility set is unavailable");
    }
    const store = installOwnership(scope, "initializer", features);
    if (!store) throw new Error("Awc.Blazor ownership is unavailable");
    return { compatibility, store };
  }

  function current(): ProductLibrary {
    if (library) return library;
    const scope = globalThis as OwnershipWindow & {
      Blazor?: { navigateTo(uri: string): void };
      Blob: typeof Blob;
      DotNet?: {
        createJSStreamReference(data: Blob): unknown;
        disposeJSObjectReference(reference: unknown): void;
      };
    };
    const { compatibility, store } = compatibleOwnership(scope);
    for (const tag of extraAdapters.keys()) store.registerShellKind(tag);
    const importModule = (url: string) => import(url);
    const dotNet = scope.DotNet;
    const options: LibraryOptions = {
      scope,
      console: scope.console,
      createChannelDelivery: createRuntimeDelivery(scope.console, {
        milliseconds: readAbandonmentMs(scope.document),
        set: (callback, milliseconds) => scope.setTimeout(callback, milliseconds),
        clear: timer => scope.clearTimeout(timer),
      }, dotNet && {
        createReference: json => dotNet.createJSStreamReference(new scope.Blob([json])),
        disposeReference: reference => dotNet.disposeJSObjectReference(reference),
      }),
      ownership: { claim: store.claimShell },
      core: {
        applyFirstSnapshot(host, signal, apply) {
          return new Promise<void>((resolve, reject) => {
            signal.throwIfAborted();
            if (!prepareCatalogStartup(scope, host)) {
              reject(new TypeError("Invalid catalog startup properties"));
              return;
            }
            const { failureMs, slowMs } = readAssetWaits(scope.document);
            const clearSlow = waitForCoreSlow(scope, host, slowMs);
            // Select reads the dependent custom element's change event when a
            // retained option is renamed or otherwise updated in place.
            const dependencies = host.localName === "md-select"
              ? ["md-select-option"]
              : ["md-autocomplete", "md-date-picker", "md-number-field"].includes(host.localName) ? ["md-text-field"]
              : host.localName === "md-time-picker" ? ["md-text-field", "md-button", "md-icon-button", "md-ripple"]
              : host.localName === "md-transfer-list" ? ["md-text-field", "md-chip", "md-checkbox", "md-icon-button", "md-ripple"]
              : host.localName === "md-breadcrumbs" ? ["md-breadcrumb-item", "md-ripple"]
              : host.localName === "md-navigation-bar" ? ["md-navigation-tab", "md-ripple"]
              : host.localName === "md-navigation-rail" ? ["md-navigation-rail-tab", "md-ripple"]
              : host.localName === "md-stepper" ? ["md-step", "md-button", "md-ripple"]
              : host.localName === "md-tabs" ? ["md-tab", "md-ripple"]
              : host.localName === "md-list" ? ["md-list-item", "md-ripple"]
              : host.localName === "md-organization-chart" ? ["md-avatar", "md-icon-button", "md-tooltip", "md-ripple"]
              : host.localName === "md-accordion" ? ["md-accordion-item"]
              : ["md-table", "md-table-container"].includes(host.localName)
                ? ["md-table-head", "md-table-body", "md-table-foot", "md-table-row", "md-table-cell",
                    "md-ripple", "md-checkbox", "md-icon-button", "md-table-sort-label", "md-table-expand-toggle",
                    ...(host.localName === "md-table-container" ? ["md-table", "md-select-option", "md-select",
                      "md-table-toolbar", "md-table-pagination"] : [])]
              : host.localName === "md-menu" ? ["md-ripple", "md-menu-item", "md-menu-item-group", "md-sub-menu-item"]
              : host.localName === "md-fab-menu" ? ["md-ripple", "md-fab", "md-fab-menu-item"]
              : host.localName === "md-snackbar" ? ["md-button", "md-icon-button", "md-ripple"]
              : host.localName === "md-search" ? ["md-ripple"]
              : host.localName === "md-button-group" ? ["md-button", "md-icon-button", "md-ripple"]
              : host.localName === "md-segmented-button-set" ? ["md-ripple", "md-segmented-button"]
              : ["md-chip", "md-fab", "md-icon-button", "md-split-button"].includes(host.localName) ? ["md-ripple"] : extraAdapters.get(host.localName)?.dependencies ?? [];
            let dependenciesReady = dependencies.length === 0;
            let retry: number | undefined;
            const observer = new scope.MutationObserver(offer);
            const deadline = scope.setTimeout(
              () => fail(new Error("Core host did not become ready for its first snapshot")),
              failureMs,
            );
            let settled = false;

            function cleanup() {
              settled = true;
              clearSlow();
              observer.disconnect();
              scope.clearTimeout(deadline);
              if (retry !== undefined) scope.clearTimeout(retry);
              signal.removeEventListener("abort", abort);
            }

            function fail(error: unknown) {
              if (settled) return;
              cleanup();
              reject(error);
            }

            function abort() { fail(signal.reason); }

            function offer() {
              if (settled || !dependenciesReady) return;
              if (retry !== undefined) {
                scope.clearTimeout(retry);
                retry = undefined;
              }
              try {
                // The direct build need not expose componentOnReady. Only the
                // dispatcher can confirm loaded and connected on this exact host.
                if (applyWithoutInteractionMotion(host, () => {
                  restoreInteractionMarkers(host);
                  releaseCoreRegistrationGuard(scope, host);
                  apply();
                })) {
                  cleanup();
                  resolve();
                } else {
                  retry = scope.setTimeout(offer, READINESS_RETRY_MS);
                }
              } catch (error) {
                fail(error);
              }
            }

            signal.addEventListener("abort", abort, { once: true });
            // Core's upgrade can publish hydration before the next timer task.
            // Check on that mutation as well; the dispatcher still owns readiness.
            observer.observe(host, { attributes: true, attributeFilter: ["class"], childList: true });
            const load = (tag: string) => loadCoreDefinition(scope, compatibility, tag, importModule, store,
              tag === host.localName ? host : undefined);
            void (dependenciesReady ? load(host.localName)
              : Promise.all(dependencies.map(load)).then(() => load(host.localName))).then(() => {
              dependenciesReady = true;
              offer();
            }, fail);
          });
        },
      },
    };
    const text = createLibrary(options);
    const router = {
      URL: scope.URL,
      getNavigate() {
        const blazor = scope.Blazor;
        if (typeof blazor?.navigateTo === "function") return (href: string) => blazor.navigateTo(href);
      },
    };
    const adapters = new Map<string, DeliveryModule>([
      ["md-organization-chart", createOrganizationChartLibrary(options, { tag: "md-organization-chart", ...metadata["md-organization-chart"] })],
      ["md-text-field", text],
      ["md-checkbox", createCheckboxLibrary(options)],
      ["md-radio", createRadioLibrary(options)],
      ["md-accordion", createAccordionLibrary(options, { tag: "md-accordion", ...metadata["md-accordion"] })],
      ["md-breadcrumbs", createBreadcrumbsLibrary(options, { tag: "md-breadcrumbs", ...metadata["md-breadcrumbs"] }, router)],
      ["md-navigation-bar", createNavigationBarLibrary(options, { tag: "md-navigation-bar", ...metadata["md-navigation-bar"] }, router)],
      ["md-navigation-rail", createNavigationRailLibrary(options, { tag: "md-navigation-rail", ...metadata["md-navigation-rail"] }, router)],
      ["md-stepper", createStepperLibrary(options, { tag: "md-stepper", ...metadata["md-stepper"] })],
      ["md-tabs", createTabsLibrary(options, { tag: "md-tabs", ...metadata["md-tabs"] }, async () => {
        await Promise.all(["md-tab-panels", "md-tab-panel"].map(tag =>
          loadCoreDefinition(scope, compatibility, tag, importModule, store)));
      })],
      ["md-table", createTableLibrary(options, { tag: "md-table", ...metadata["md-table"] })],
      ["md-table-container", createTableLibrary(options, { tag: "md-table-container", ...metadata["md-table-container"] })],
      ["md-area-chart", createDataChartLibrary(options, { tag: "md-area-chart", ...metadata["md-area-chart"] })],
      ["md-bar-chart", createDataChartLibrary(options, { tag: "md-bar-chart", ...metadata["md-bar-chart"] })],
      ["md-line-chart", createDataChartLibrary(options, { tag: "md-line-chart", ...metadata["md-line-chart"] })],
      ["md-pie-chart", createDataChartLibrary(options, { tag: "md-pie-chart", ...metadata["md-pie-chart"] })],
      ["md-sparkline", createSparklineLibrary(options, { tag: "md-sparkline", ...metadata["md-sparkline"] })],
      ["md-snackbar", createSnackbarLibrary(options, { tag: "md-snackbar", ...metadata["md-snackbar"] })],
      ["md-menu", createMenuLibrary(options, { tag: "md-menu", ...metadata["md-menu"] })],
      ["md-fab-menu", createFabMenuLibrary(options, { tag: "md-fab-menu", ...metadata["md-fab-menu"] })],
      ["md-tooltip", createTooltipLibrary(options, { tag: "md-tooltip", ...metadata["md-tooltip"] })],
      ["md-app-bar", createAppBarLibrary(options, { tag: "md-app-bar", ...metadata["md-app-bar"] })],
      ["md-list", createListLibrary(options, { tag: "md-list", ...metadata["md-list"] })],
      ["md-time-picker", createTimePickerLibrary(options, { tag: "md-time-picker", ...metadata["md-time-picker"] })],
      ["md-color-picker", createColorPickerLibrary(options, { tag: "md-color-picker", ...metadata["md-color-picker"] })],
      ["md-transfer-list", createTransferListLibrary(options, { tag: "md-transfer-list", ...metadata["md-transfer-list"] })],
      ["md-avatar", createAvatarLibrary(options, { tag: "md-avatar", ...metadata["md-avatar"] })],
      ["md-badge", createBadgeLibrary(options, { tag: "md-badge", ...metadata["md-badge"] })],
      ["md-card", createCardLibrary(options, { tag: "md-card", ...metadata["md-card"] })],
      ["md-chip", createChipLibrary(options, { tag: "md-chip", ...metadata["md-chip"] })],
      ["md-divider", createDividerLibrary(options, { tag: "md-divider", ...metadata["md-divider"] })],
      ["md-loading-indicator", createLoadingIndicatorLibrary(options, { tag: "md-loading-indicator", ...metadata["md-loading-indicator"] })],
      ["md-meter", createMeterLibrary(options, { tag: "md-meter", ...metadata["md-meter"] })],
      ["md-progress-indicator", createProgressIndicatorLibrary(options, { tag: "md-progress-indicator", ...metadata["md-progress-indicator"] })],
      ["md-skeleton", createSkeletonLibrary(options, { tag: "md-skeleton", ...metadata["md-skeleton"] })],
      ["md-status-dot", createStatusDotLibrary(options, { tag: "md-status-dot", ...metadata["md-status-dot"] })],
      ["md-fab", createFabLibrary(options, { tag: "md-fab", ...metadata["md-fab"] })],
      ["md-segmented-button-set", createSegmentedSetLibrary(options, { tag: "md-segmented-button-set", ...metadata["md-segmented-button-set"] })],
      ["md-autocomplete", createAutocompleteLibrary(options, { tag: "md-autocomplete", ...metadata["md-autocomplete"] })],
      ["md-search", createSearchLibrary(options, { tag: "md-search", ...metadata["md-search"] })],
      ["md-otp-field", createOtpFieldLibrary(options, { tag: "md-otp-field", ...metadata["md-otp-field"] })],
      ["md-rating", createRatingLibrary(options, { tag: "md-rating", ...metadata["md-rating"] })],
      ["md-date-picker", createDatePickerLibrary(options, { tag: "md-date-picker", ...metadata["md-date-picker"] })],
      ["md-number-field", createNumberFieldLibrary(options, { tag: "md-number-field", ...metadata["md-number-field"] })],
      ["md-slider", createSliderLibrary(options, { tag: "md-slider", ...metadata["md-slider"] })],
      ["md-switch", createSwitchLibrary(options, { tag: "md-switch", ...metadata["md-switch"] })],
      ["md-select", createSelectLibrary(options, { tag: "md-select", ...metadata["md-select"] })],
      ["md-button-group", createButtonGroupLibrary(options, { tag: "md-button-group", ...metadata["md-button-group"] })],
      ["md-button", createButtonLibrary(options, { tag: "md-button", ...metadata["md-button"] }, router)],
      ["md-icon-button", createIconButtonLibrary(options, { tag: "md-icon-button", ...metadata["md-icon-button"] }, router)],
      ["md-split-button", createSplitButtonLibrary(options, { tag: "md-split-button", ...metadata["md-split-button"] })],
    ]);
    for (const [tag, { create }] of extraAdapters) adapters.set(tag, create(options));
    library = {
      ...text,
      adapter: controlId => adapters.get(store.kind(controlId) ?? "") ?? text,
      disconnect(controlId, connectionId) {
        for (const adapter of adapters.values()) adapter.disconnect(controlId, connectionId);
      },
      createRadioGroup: host => createRadioGroupPeer(host, options),
      validateShell: store.validateShell,
      bindRestoreRuntime: store.bindRestoreRuntime,
    };
    return library;
  }

  /** Resolve the exact interactive Shell before allowing delivery to replace a channel. */
  function connect(
    controlId: string,
    connectionId: string,
    dotnet: Parameters<DeliveryModule["connect"]>[2],
    connectedJson: string,
    runtime: string,
    attachId: string,
  ): "connected" | "duplicate" {
    const module = current();
    if (module.validateShell(controlId, attachId) === "duplicate") return "duplicate";
    module.adapter(controlId).connect(controlId, connectionId, dotnet, connectedJson, runtime);
    module.bindRestoreRuntime(controlId, attachId, runtime);
    return "connected";
  }

  function receive(controlId: string, connectionId: string, payload: unknown) {
    return library?.adapter(controlId).receive(controlId, connectionId, payload) ?? "ignored";
  }

  function disconnect(controlId: string, connectionId: string): void {
    library?.disconnect(controlId, connectionId);
  }

  /** Closes prerender holds even when the renderer owns no interactive channel. */
  function releaseRestoreWindow(json: string): void {
    const { runtime, controlIds } = parseRestoreWindowRelease(json);
    const scope = globalThis as OwnershipWindow;
    compatibleOwnership(scope).store.releaseRestoreWindow(runtime, controlIds);
  }
  function createRadioGroup(host: HTMLElement) {
    return current().createRadioGroup(host);
  }

  return { connect, receive, disconnect, releaseRestoreWindow, createRadioGroup };
}
