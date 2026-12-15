import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";
import { createStringControlLibrary, type StringControlHost } from "./string-control-library";

interface TimePickerHost extends StringControlHost {
  awcManagedValue: { readonly value: string };
  format: "12h" | "24h";
  amLabel: string;
  pmLabel: string;
  show(): Promise<void>;
  hide(): Promise<void>;
}

export function createTimePickerLibrary(options: LibraryOptions, kind: ReconcileKind) {
  return createStringControlLibrary<TimePickerHost>(options, kind, {
    name: "MdTimePicker",
    holdUntilRendered: true,
    validityMethods: false,
    restoreRejectedValue: true,
    lifecycleDraftEvent: "mdOpen",
    routes: [{
      name: "mdChange",
      class: "value",
      readValue(event) {
        const value = (event.detail as { value?: unknown } | null)?.value;
        if (typeof value !== "string") return;
        if (value === "" || (value.length === 5 && /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value))) return value;
      },
    }],
    create(host) {
      let expected = "";
      return {
        applyOptions() {},
        writeValue(value, authoritative) {
          expected = value;
          if (authoritative) host.awcManagedValue = { value };
          else if (host.value !== value) host.value = value;
        },
        waitForPresentation(_snapshot, signal, superseded) {
          return waitForReadoutHandoff(options.scope, signal, readAssetFailureMs(host.ownerDocument), () => {
            if (superseded()) return true;
            const trigger = host.shadowRoot?.querySelector("awc-text-field");
            if (!trigger?.hasAttribute("data-awc-motion-ready") || !host.hasAttribute("data-awc-motion-ready")) return false;
            const input = trigger.shadowRoot?.querySelector<HTMLInputElement>('input[part="input"]');
            let display = expected;
            if (expected && host.format === "12h") {
              const hours = Number(expected.slice(0, 2));
              const period = hours < 12 ? host.amLabel : host.pmLabel;
              display = `${hours % 12 || 12}:${expected.slice(3)} ${period}`;
            }
            return input?.value === display;
          }, [host, host.shadowRoot]);
        },
      };
    },
    method(host, name) {
      if (name === "show") return () => host.show();
      if (name === "hide") return () => host.hide();
    },
  });
}
