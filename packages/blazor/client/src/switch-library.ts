import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";
import { createBooleanControlLibrary } from "./string-control-library";

interface SwitchHost extends HTMLElement {
  selected: boolean;
}

export function createSwitchLibrary(options: LibraryOptions, kind: ReconcileKind) {
  return createBooleanControlLibrary<SwitchHost>(options, kind, host => host.selected, {
    name: "MdSwitch",
    holdUntilRendered: true,
    validityMethods: false,
    routes: [{ name: "mdChange", class: "value", readValue(event) {
      const detail = event.detail as { selected?: unknown } | null;
      return typeof detail?.selected === "boolean" ? detail.selected : undefined;
    } }],
    create(host) {
      let expected: boolean;
      return {
        applyOptions() {},
        writeValue(value) {
          expected = value;
          if (host.selected !== value) host.selected = value;
        },
        waitForPresentation(_snapshot, signal, superseded) {
          return waitForReadoutHandoff(options.scope, signal, readAssetFailureMs(host.ownerDocument), () =>
            superseded() || (host.hasAttribute("data-awc-motion-ready") &&
              host.getAttribute("role") === "switch" && host.selected === expected &&
              host.getAttribute("aria-checked") === String(expected)), [host]);
        },
      };
    },
    method() { return undefined; },
  });
}
