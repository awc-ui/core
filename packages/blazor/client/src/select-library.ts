import { hasRenderedTextFieldSnapshot, mountFieldReadout, waitForReadoutHandoff } from "./browser-placeholder";
import { diagnostics } from "./generated/diagnostics";
import { readAssetFailureMs } from "./head-config";
import type { LibraryOptions } from "./library";
import { hasHostReadiness } from "./readiness";
import type { ReconcileKind } from "./reconcile";
import { createSelectOptions } from "./select-options";
import { createStringControlLibrary, type StringControlHost } from "./string-control-library";

interface SelectHost extends StringControlHost {
  disabled: boolean;
  focusTrigger(): Promise<void>;
  show(): Promise<void>;
  close(): Promise<void>;
}

export function createSelectLibrary(options: LibraryOptions, kind: ReconcileKind) {
  return createStringControlLibrary<SelectHost>(options, kind, {
    name: "MdSelect",
    routes: [
      { name: "mdChange", class: "value", property: "value" },
      { name: "mdOpen", class: "command" },
      { name: "mdClose", class: "command" },
      { name: "mdValidityChange", class: "notification" },
    ],
    create(host, sink) {
      const preview = "data-awc-browser-pending";
      const applyOptions = createSelectOptions(host, () =>
        sink.report(diagnostics.prerenderedOptionsReplaced, [kind.tag]));
      const field = () => host.shadowRoot?.querySelector<HTMLElement>("awc-text-field");
      let labels: ReadonlyMap<string, string> = new Map();
      let desired = "";
      return {
        applyOptions(children) {
          labels = applyOptions(children);
        },
        writeValue(value) {
          desired = value;
          // A temporarily missing option must not submit or change the model.
          const visible = labels.has(value) ? value : "";
          if (host.value !== visible) host.value = visible;
        },
        mountReadout(snapshot, properties, value) {
          const label = snapshot.children?.find(child => child.data.value === value)?.data.label;
          mountFieldReadout(host, properties, typeof label === "string" ? label.trim() : "", "awc-select");
        },
        waitForPresentation(snapshot, signal, superseded) {
          if (!host.hasAttribute(preview)) return;
          const label = snapshot.properties.get("label");
          return waitForReadoutHandoff(options.scope, signal, readAssetFailureMs(host.ownerDocument), () => {
            const trigger = field();
            return superseded() || (host.hasAttribute("data-awc-motion-ready") && Boolean(trigger &&
              hasRenderedTextFieldSnapshot(trigger, typeof label === "string" ? label : "", labels.get(desired) ?? "")));
          });
        },
        waitForInteraction(signal, detached) {
          if (!hasHostReadiness(host, "presentation-ready")) return;
          const root = () => host.shadowRoot?.querySelector('awc-text-field[part~="field"]')?.shadowRoot;
          return waitForReadoutHandoff(options.scope, signal, readAssetFailureMs(host.ownerDocument),
            () => detached() || (host.getAttribute("aria-haspopup") === "listbox" &&
              root()?.querySelector<HTMLInputElement | HTMLTextAreaElement>("input,textarea")?.disabled === host.disabled),
            [host, host.shadowRoot, root()]);
        },
      };
    },
    method(host, name) {
      switch (name) {
        case "focusTrigger": return () => host.focusTrigger();
        case "show": return () => host.show();
        case "close": return () => host.close();
      }
    },
  });
}
