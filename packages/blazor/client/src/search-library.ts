import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import { eventPayload } from "./listen";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";
import { createStringControlLibrary, type StringControlHost } from "./string-control-library";

interface SearchHost extends StringControlHost {
  layout: "docked" | "full-screen";
  trigger?: "bar" | "icon";
  triggerFor: string;
  triggerElement?: HTMLElement;
  voiceSearch: boolean;
  inputAriaLabel: string;
  placeholder: string;
  focusInput(): Promise<void>;
  show(): Promise<void>;
  close(): Promise<void>;
  toggle(): Promise<void>;
  whenClosed(): Promise<void>;
}

export function createSearchLibrary(options: LibraryOptions, metadata: ReconcileKind) {
  const kind = {
    ...metadata,
    reserved: {
      ...metadata.reserved,
      attributes: [...metadata.reserved.attributes, "layout", "trigger", "trigger-for", "voice-search", "value"],
    },
  };
  return createStringControlLibrary<SearchHost>(options, kind, {
    name: "MdSearch",
    formAssociated: false,
    tracksComposition: true,
    supersededEvents: new Set(["mdSearch", "mdSubmit", "mdChange"]),
    holdUntilRendered: true,
    routes: [
      {
        name: "mdInput",
        class: "value",
        readValue(event) {
          const detail = event.detail as { value?: unknown } | null | undefined;
          const value = detail?.value;
          return typeof value === "string" ? value : (event.currentTarget as SearchHost).value;
        },
      },
      { name: "mdSearch", class: "notification" },
      { name: "mdSubmit", class: "command" },
      { name: "mdChange", class: "command" },
    ],
    create(host, sink) {
      let expected = "";
      let recoveredQuery: string | undefined;
      return {
        applyOptions() {},
        draftValue: draft => draft.text,
        notifyDraft() {
          recoveredQuery = expected.trim();
          sink.notify("mdSearch", eventPayload({ value: recoveredQuery }));
        },
        onEdit() { recoveredQuery = undefined; },
        onEvent(name, payload) {
          if (name !== "mdSearch" || recoveredQuery === undefined) return;
          const detail = payload && typeof payload === "object" && !Array.isArray(payload) ? payload.detail : undefined;
          if (detail && typeof detail === "object" && !Array.isArray(detail) && detail.value === recoveredQuery) {
            // Core may still have the same query queued in its debounce timer.
            // The recovered edit already admitted that notification.
            return false;
          }
        },
        adoptDraft(draft) { expected = draft.text.replace(/[\r\n]/g, ""); },
        writeValue(value, authoritative) {
          if (authoritative) recoveredQuery = undefined;
          if (host.layout !== "docked") host.layout = "docked";
          if (host.trigger !== "bar") host.trigger = "bar";
          if (host.triggerFor) host.triggerFor = "";
          if (host.triggerElement) host.triggerElement = undefined;
          if (host.voiceSearch) host.voiceSearch = false;
          if (host.value !== value) host.value = value;
          // Native search inputs strip line breaks from assigned values.
          expected = value.replace(/[\r\n]/g, "");
        },
        waitForPresentation(_snapshot, signal, superseded) {
          return waitForReadoutHandoff(options.scope, signal, readAssetFailureMs(host.ownerDocument), () => {
            if (superseded()) return true;
            const input = host.shadowRoot?.querySelector<HTMLInputElement>('input[part="input"]');
            const label = host.inputAriaLabel || host.placeholder || "Search";
            return host.hasAttribute("data-awc-motion-ready") && input?.type === "search" &&
              input.value === expected && input.getAttribute("aria-label") === label;
          }, [host, host.shadowRoot]);
        },
      };
    },
    method(host, name) {
      switch (name) {
        case "focusInput": return () => host.focusInput();
        case "show": return () => host.show();
        case "close": return () => host.close();
        case "toggle": return () => host.toggle();
        case "whenClosed": return () => host.whenClosed();
      }
    },
  });
}
