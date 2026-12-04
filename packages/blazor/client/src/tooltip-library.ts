import { createActionLibrary } from "./action-library";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";

interface TooltipHost extends HTMLElement {
  show(): Promise<void>;
  hide(): Promise<void>;
}

export function createTooltipLibrary(options: LibraryOptions, kind: ReconcileKind) {
  return createActionLibrary(options, kind, ({ host, sink, current }) => {
    const forward = (event: Event) => {
      if (current() && host.isConnected && event.target === host &&
          event instanceof options.scope.CustomEvent && event.detail == null) {
        sink.command(event.type, null);
      }
    };
    host.addEventListener("mdOpen", forward);
    host.addEventListener("mdClose", forward);
    return () => {
      host.removeEventListener("mdOpen", forward);
      host.removeEventListener("mdClose", forward);
    };
  }, host => host.shadowRoot?.querySelector('[part="popup"]')?.getAttribute("role") === "tooltip",
  undefined, undefined, "afterHandoff", (host, name, args) => {
    if (args.length || (name !== "show" && name !== "hide")) return;
    return async () => {
      const result = await (host as TooltipHost)[name]();
      if (result !== undefined) throw new TypeError("Invalid Core Tooltip method result");
      return null;
    };
  });
}
