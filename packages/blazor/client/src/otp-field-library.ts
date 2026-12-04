import { readCatalogDraft, hasNativeCatalogDraft } from "./catalog-startup";
import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";
import { createStringControlLibrary, type StringControlHost } from "./string-control-library";

interface OtpFieldHost extends StringControlHost {
  length: number;
  mask: boolean;
  setFocus(): Promise<void>;
}

export function createOtpFieldLibrary(options: LibraryOptions, metadata: ReconcileKind) {
  const kind = {
    ...metadata,
    reserved: {
      ...metadata.reserved,
      attributes: [...metadata.reserved.attributes, "value"],
    },
  };
  return createStringControlLibrary<OtpFieldHost>(options, kind, {
    name: "MdOtpField",
    tracksComposition: true,
    holdUntilRendered: true,
    supersededEvents: new Set(["mdChange", "mdComplete"]),
    validityMethods: false,
    submitNotification: "mdComplete",
    routes: [
      {
        name: "mdInput",
        class: "value",
        readValue: event => typeof event.detail === "string" ? event.detail : undefined,
      },
      { name: "mdComplete", class: "notification" },
      { name: "mdChange", class: "notification" },
    ],
    create(host) {
      return {
        applyOptions() {},
        // Core owns filtering, casing and length. Admit its settled value, not raw cells.
        draftValue: () => host.value,
        writeValue(value) {
          if (host.value !== value) host.value = value;
        },
        waitForPresentation(_snapshot, signal, superseded) {
          const length = Math.floor(host.length);
          const count = Number.isFinite(length) && length > 0 ? length : 1;
          return waitForReadoutHandoff(options.scope, signal, readAssetFailureMs(host.ownerDocument), () => {
            if (superseded()) return true;
            const cells = host.shadowRoot?.querySelectorAll<HTMLInputElement>('input[part="cell"]');
            if (!host.hasAttribute("data-awc-motion-ready") || cells?.length !== count) return false;
            // Core normalizes the property through its format pipeline. Read
            // that value and compare every cell, including the empty suffix.
            const type = host.mask ? "password" : "text";
            const value = host.value;
            const draft = readCatalogDraft(options.scope, host);
            if (draft?.composing && hasNativeCatalogDraft(host, draft)) return true;
            return Array.from(cells).every((cell, index) => cell.type === type && cell.value === value.charAt(index));
          }, [host, host.shadowRoot]);
        },
      };
    },
    method(host, name) {
      if (name === "setFocus") return () => host.setFocus();
    },
  });
}
