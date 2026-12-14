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
            const dependencies = host.localName === "awc-select"
              ? ["awc-select-option"]
              : ["awc-autocomplete", "awc-date-picker", "awc-number-field"].includes(host.localName) ? ["awc-text-field"]
              : host.localName === "awc-time-picker" ? ["awc-text-field", "awc-button", "awc-icon-button", "awc-ripple"]
              : host.localName === "awc-transfer-list" ? ["awc-text-field", "awc-chip", "awc-checkbox", "awc-icon-button", "awc-ripple"]
              : host.localName === "awc-breadcrumbs" ? ["awc-breadcrumb-item", "awc-ripple"]
              : host.localName === "awc-navigation-bar" ? ["awc-navigation-tab", "awc-ripple"]
              : host.localName === "awc-navigation-rail" ? ["awc-navigation-rail-tab", "awc-ripple"]
              : host.localName === "awc-stepper" ? ["awc-step", "awc-button", "awc-ripple"]
              : host.localName === "awc-tabs" ? ["awc-tab", "awc-ripple"]
              : host.localName === "awc-list" ? ["awc-list-item", "awc-ripple"]
              : host.localName === "awc-organization-chart" ? ["awc-avatar", "awc-icon-button", "awc-tooltip", "awc-ripple"]
              : host.localName === "awc-accordion" ? ["awc-accordion-item"]
              : ["awc-table", "awc-table-container"].includes(host.localName)
                ? ["awc-table-head", "awc-table-body", "awc-table-foot", "awc-table-row", "awc-table-cell",
                    "awc-ripple", "awc-checkbox", "awc-icon-button", "awc-table-sort-label", "awc-table-expand-toggle",
                    ...(host.localName === "awc-table-container" ? ["awc-table", "awc-select-option", "awc-select",
                      "awc-table-toolbar", "awc-table-pagination"] : [])]
              : host.localName === "awc-menu" ? ["awc-ripple", "awc-menu-item", "awc-menu-item-group", "awc-sub-menu-item"]
              : host.localName === "awc-fab-menu" ? ["awc-ripple", "awc-fab", "awc-fab-menu-item"]
              : host.localName === "awc-snackbar" ? ["awc-button", "awc-icon-button", "awc-ripple"]
              : host.localName === "awc-search" ? ["awc-ripple"]
              : host.localName === "awc-button-group" ? ["awc-button", "awc-icon-button", "awc-ripple"]
              : host.localName === "awc-segmented-button-set" ? ["awc-ripple", "awc-segmented-button"]
              : ["awc-chip", "awc-fab", "awc-icon-button", "awc-split-button"].includes(host.localName) ? ["awc-ripple"] : extraAdapters.get(host.localName)?.dependencies ?? [];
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
      ["awc-organization-chart", createOrganizationChartLibrary(options, { tag: "awc-organization-chart", ...metadata["awc-organization-chart"] })],
      ["awc-text-field", text],
      ["awc-checkbox", createCheckboxLibrary(options)],
      ["awc-radio", createRadioLibrary(options)],
      ["awc-accordion", createAccordionLibrary(options, { tag: "awc-accordion", ...metadata["awc-accordion"] })],
      ["awc-breadcrumbs", createBreadcrumbsLibrary(options, { tag: "awc-breadcrumbs", ...metadata["awc-breadcrumbs"] }, router)],
      ["awc-navigation-bar", createNavigationBarLibrary(options, { tag: "awc-navigation-bar", ...metadata["awc-navigation-bar"] }, router)],
      ["awc-navigation-rail", createNavigationRailLibrary(options, { tag: "awc-navigation-rail", ...metadata["awc-navigation-rail"] }, router)],
      ["awc-stepper", createStepperLibrary(options, { tag: "awc-stepper", ...metadata["awc-stepper"] })],
      ["awc-tabs", createTabsLibrary(options, { tag: "awc-tabs", ...metadata["awc-tabs"] }, async () => {
        await Promise.all(["awc-tab-panels", "awc-tab-panel"].map(tag =>
          loadCoreDefinition(scope, compatibility, tag, importModule, store)));
      })],
      ["awc-table", createTableLibrary(options, { tag: "awc-table", ...metadata["awc-table"] })],
      ["awc-table-container", createTableLibrary(options, { tag: "awc-table-container", ...metadata["awc-table-container"] })],
      ["awc-area-chart", createDataChartLibrary(options, { tag: "awc-area-chart", ...metadata["awc-area-chart"] })],
      ["awc-bar-chart", createDataChartLibrary(options, { tag: "awc-bar-chart", ...metadata["awc-bar-chart"] })],
      ["awc-line-chart", createDataChartLibrary(options, { tag: "awc-line-chart", ...metadata["awc-line-chart"] })],
      ["awc-pie-chart", createDataChartLibrary(options, { tag: "awc-pie-chart", ...metadata["awc-pie-chart"] })],
      ["awc-sparkline", createSparklineLibrary(options, { tag: "awc-sparkline", ...metadata["awc-sparkline"] })],
      ["awc-snackbar", createSnackbarLibrary(options, { tag: "awc-snackbar", ...metadata["awc-snackbar"] })],
      ["awc-menu", createMenuLibrary(options, { tag: "awc-menu", ...metadata["awc-menu"] })],
      ["awc-fab-menu", createFabMenuLibrary(options, { tag: "awc-fab-menu", ...metadata["awc-fab-menu"] })],
      ["awc-tooltip", createTooltipLibrary(options, { tag: "awc-tooltip", ...metadata["awc-tooltip"] })],
      ["awc-app-bar", createAppBarLibrary(options, { tag: "awc-app-bar", ...metadata["awc-app-bar"] })],
      ["awc-list", createListLibrary(options, { tag: "awc-list", ...metadata["awc-list"] })],
      ["awc-time-picker", createTimePickerLibrary(options, { tag: "awc-time-picker", ...metadata["awc-time-picker"] })],
      ["awc-color-picker", createColorPickerLibrary(options, { tag: "awc-color-picker", ...metadata["awc-color-picker"] })],
      ["awc-transfer-list", createTransferListLibrary(options, { tag: "awc-transfer-list", ...metadata["awc-transfer-list"] })],
      ["awc-avatar", createAvatarLibrary(options, { tag: "awc-avatar", ...metadata["awc-avatar"] })],
      ["awc-badge", createBadgeLibrary(options, { tag: "awc-badge", ...metadata["awc-badge"] })],
      ["awc-card", createCardLibrary(options, { tag: "awc-card", ...metadata["awc-card"] })],
      ["awc-chip", createChipLibrary(options, { tag: "awc-chip", ...metadata["awc-chip"] })],
      ["awc-divider", createDividerLibrary(options, { tag: "awc-divider", ...metadata["awc-divider"] })],
      ["awc-loading-indicator", createLoadingIndicatorLibrary(options, { tag: "awc-loading-indicator", ...metadata["awc-loading-indicator"] })],
      ["awc-meter", createMeterLibrary(options, { tag: "awc-meter", ...metadata["awc-meter"] })],
      ["awc-progress-indicator", createProgressIndicatorLibrary(options, { tag: "awc-progress-indicator", ...metadata["awc-progress-indicator"] })],
      ["awc-skeleton", createSkeletonLibrary(options, { tag: "awc-skeleton", ...metadata["awc-skeleton"] })],
      ["awc-status-dot", createStatusDotLibrary(options, { tag: "awc-status-dot", ...metadata["awc-status-dot"] })],
      ["awc-fab", createFabLibrary(options, { tag: "awc-fab", ...metadata["awc-fab"] })],
      ["awc-segmented-button-set", createSegmentedSetLibrary(options, { tag: "awc-segmented-button-set", ...metadata["awc-segmented-button-set"] })],
      ["awc-autocomplete", createAutocompleteLibrary(options, { tag: "awc-autocomplete", ...metadata["awc-autocomplete"] })],
      ["awc-search", createSearchLibrary(options, { tag: "awc-search", ...metadata["awc-search"] })],
      ["awc-otp-field", createOtpFieldLibrary(options, { tag: "awc-otp-field", ...metadata["awc-otp-field"] })],
      ["awc-rating", createRatingLibrary(options, { tag: "awc-rating", ...metadata["awc-rating"] })],
      ["awc-date-picker", createDatePickerLibrary(options, { tag: "awc-date-picker", ...metadata["awc-date-picker"] })],
      ["awc-number-field", createNumberFieldLibrary(options, { tag: "awc-number-field", ...metadata["awc-number-field"] })],
      ["awc-slider", createSliderLibrary(options, { tag: "awc-slider", ...metadata["awc-slider"] })],
      ["awc-switch", createSwitchLibrary(options, { tag: "awc-switch", ...metadata["awc-switch"] })],
      ["awc-select", createSelectLibrary(options, { tag: "awc-select", ...metadata["awc-select"] })],
      ["awc-button-group", createButtonGroupLibrary(options, { tag: "awc-button-group", ...metadata["awc-button-group"] })],
      ["awc-button", createButtonLibrary(options, { tag: "awc-button", ...metadata["awc-button"] }, router)],
      ["awc-icon-button", createIconButtonLibrary(options, { tag: "awc-icon-button", ...metadata["awc-icon-button"] }, router)],
      ["awc-split-button", createSplitButtonLibrary(options, { tag: "awc-split-button", ...metadata["awc-split-button"] })],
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
