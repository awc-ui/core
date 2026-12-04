import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";
import { createNumberControlLibrary, type NumberControlHost } from "./string-control-library";

interface RatingHost extends NumberControlHost {
  max: number;
  disabled: boolean;
  readonly: boolean;
  softDisabled: boolean;
  focusRating(): Promise<void>;
}

export function createRatingLibrary(options: LibraryOptions, kind: ReconcileKind) {
  return createNumberControlLibrary<RatingHost>(options, kind, {
    name: "MdRating",
    holdUntilRendered: true,
    validityMethods: false,
    routes: [
      { name: "mdChange", class: "value", readValue: event => {
        const value = event.detail;
        return typeof value === "number" && Number.isFinite(value) ? value : undefined;
      } },
      { name: "mdHover", class: "notification", frequency: "latest" },
    ],
    create(host) {
      let expected = 0;
      return {
        applyOptions() {},
        writeValue(value) {
          expected = value ?? 0;
          if (host.value !== expected) host.value = expected;
        },
        waitForPresentation(_snapshot, signal, superseded) {
          return waitForReadoutHandoff(options.scope, signal, readAssetFailureMs(host.ownerDocument), () => {
            if (superseded()) return true;
            const items = host.shadowRoot?.querySelector('[part="items"]');
            if (!items || !host.hasAttribute("data-awc-motion-ready")) return false;
            const role = host.readonly ? "img" : "slider";
            if (items.getAttribute("role") !== role || host.value !== expected ||
                !(items.getAttribute("aria-label") ?? "").trim()) return false;
            if (role === "img") return true;
            return items.getAttribute("aria-valuenow") === String(expected) &&
              items.getAttribute("aria-valuemax") === String(host.max);
          }, [host, host.shadowRoot]);
        },
      };
    },
    method(host, name) {
      if (name === "focusRating") return () => host.focusRating();
    },
  });
}
