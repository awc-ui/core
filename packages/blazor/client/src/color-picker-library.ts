import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";
import { createStringControlLibrary, type StringControlHost } from "./string-control-library";

interface ColorPickerHost extends StringControlHost {
  awcManagedValue: { readonly value: string };
}

const hex = /^#[0-9A-F]{6}(?:[0-9A-F]{2})?$/;

export function createColorPickerLibrary(options: LibraryOptions, metadata: ReconcileKind) {
  const kind = {
    ...metadata,
    reserved: {
      ...metadata.reserved,
      attributes: [...metadata.reserved.attributes, "awc-managed-value"],
    },
  };
  return createStringControlLibrary<ColorPickerHost>(options, kind, {
    name: "MdColorPicker",
    formAssociated: false,
    holdUntilRendered: true,
    restoreRejectedValue: true,
    routes: [{
      name: "mdChange",
      class: "value",
      readValue(event) {
        const value = (event.detail as { value?: unknown } | null)?.value;
        if (typeof value !== "string" || !hex.test(value)) return;
        return value.length === 9 && value.endsWith("FF") ? value.slice(0, 7) : value;
      },
    }],
    create(host) {
      let lastCommit: string | undefined;
      return {
        applyOptions() {},
        onEdit(value) { lastCommit = value; },
        writeValue(value, authoritative) {
          // A presentation refresh or equal acknowledgement must leave the
          // browser's active drag/editor alone. An Apply always cancels it.
          if (authoritative || value !== lastCommit) {
            lastCommit = value;
            host.awcManagedValue = { value };
          }
        },
        waitForPresentation(_snapshot, signal, superseded) {
          return waitForReadoutHandoff(options.scope, signal, readAssetFailureMs(host.ownerDocument), () => {
            if (superseded()) return true;
            const preview = host.shadowRoot?.querySelector('[part="preview"]');
            return host.hasAttribute("data-awc-motion-ready") &&
              preview?.getAttribute("aria-label")?.endsWith(` ${host.value}`) === true;
          }, [host, host.shadowRoot]);
        },
      };
    },
    method() { return undefined; },
  });
}
