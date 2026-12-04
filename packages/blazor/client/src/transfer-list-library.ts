import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";
import { createStringArrayControlLibrary } from "./string-control-library";

interface TransferListHost extends HTMLElement {
  value: string[];
}

export function createTransferListLibrary(options: LibraryOptions, kind: ReconcileKind) {
  return createStringArrayControlLibrary<TransferListHost>(options, kind, {
    name: "MdTransferList",
    formAssociated: false,
    holdUntilRendered: true,
    restoreRejectedValue: true,
    routes: [{
      name: "mdChange",
      class: "value",
      readValue(event) {
        const value = event.detail;
        return Array.isArray(value) && value.every(key => typeof key === "string") ? [...value] : undefined;
      },
    }],
    create(host) {
      return {
        applyOptions() {},
        writeValue(value) {
          if (host.value.length !== value.length || value.some((key, index) => host.value[index] !== key)) {
            host.value = [...value];
          }
        },
        waitForPresentation(_snapshot, signal, superseded) {
          return waitForReadoutHandoff(options.scope, signal, readAssetFailureMs(host.ownerDocument), () =>
            superseded() || (host.hasAttribute("data-awc-motion-ready") &&
              host.getAttribute("role") === "group" &&
              !!host.shadowRoot?.querySelector('[part="controls"]')), [host, host.shadowRoot]);
        },
      };
    },
    method() { return undefined; },
  });
}
