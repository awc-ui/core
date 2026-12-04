import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";
import { createNumberControlLibrary, type NumberControlHost } from "./string-control-library";

interface SliderHost extends NumberControlHost {
  awcManagedValue: { readonly value: number | null; readonly preservePointer?: boolean };
}

export function createSliderLibrary(options: LibraryOptions, kind: ReconcileKind) {
  return createNumberControlLibrary<SliderHost>(options, kind, {
    name: "MdSlider",
    holdUntilRendered: true,
    validityMethods: false,
    restoreRejectedValue: true,
    supersededEvents: new Set(["mdInput"]),
    routes: [
      { name: "mdInput", class: "notification", frequency: "latest" },
      { name: "mdChange", class: "value", readValue: event => {
        const value = (event.detail as { value?: unknown } | null)?.value;
        return typeof value === "number" && Number.isFinite(value) ? value : undefined;
      } },
    ],
    create(host) {
      let lastCommit: number | null = null;
      return {
        applyOptions() {},
        onEdit(value) {
          lastCommit = value;
        },
        writeValue(value, authoritative) {
          // Ordinary snapshots and outcomes leave the local pose alone. A changed
          // non-authoritative value is the matching delayed ack after a native repair.
          if (authoritative || value !== lastCommit) {
            lastCommit = value;
            host.awcManagedValue = { value, preservePointer: !authoritative };
          }
        },
        waitForPresentation(_snapshot, signal, superseded) {
          return waitForReadoutHandoff(options.scope, signal, readAssetFailureMs(host.ownerDocument), () => {
            if (superseded()) return true;
            const inputs = host.shadowRoot?.querySelectorAll<HTMLInputElement>('input[type="range"]');
            return host.hasAttribute("data-awc-motion-ready") && inputs?.length === 1 &&
              inputs[0].valueAsNumber === host.value &&
              inputs[0].getAttribute("aria-valuenow") === String(host.value);
          }, [host, host.shadowRoot]);
        },
      };
    },
    method() { return undefined; },
  });
}
