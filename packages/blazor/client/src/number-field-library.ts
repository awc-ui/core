import { readCatalogDraft, hasNativeCatalogDraft } from "./catalog-startup";
import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";
import { createNumberControlLibrary, type NumberControlHost } from "./string-control-library";
import type { SubmitPreparation } from "./text-field-events";

interface NumberFieldHost extends NumberControlHost {
  commitDraft(): Promise<void>;
  setCommittedValue(value: number | null, preserveDraft?: boolean): Promise<void>;
  setFocus(): Promise<void>;
  select(): Promise<void>;
}

export function createNumberFieldLibrary(options: LibraryOptions, kind: ReconcileKind) {
  return createNumberControlLibrary<NumberFieldHost>(options, kind, {
    name: "MdNumberField",
    holdUntilRendered: true,
    tracksComposition: true,
    validityMethods: false,
    routes: [{
      name: "mdChange",
      class: "value",
      readValue(event) {
        const detail: unknown = event.detail;
        if (!detail || typeof detail !== "object" || !("value" in detail)) return undefined;
        const { value } = detail;
        return value === null || (typeof value === "number" && Number.isFinite(value)) ? value : undefined;
      },
    }],
    create(host) {
      let desired: number | null = null;
      let writing: Promise<void> = Promise.resolve();
      let flushing = false;
      return {
        applyOptions() {},
        draftValue: draft => typeof draft.committedValue === "number" || draft.committedValue === null
          ? draft.committedValue : undefined,
        writeValue(value, authoritative) {
          // Snapshots repeat the desired value. A matching delayed lifecycle ack can change it.
          if (!authoritative && value === desired) return;
          desired = value;
          writing = host.setCommittedValue(value, !authoritative);
          // The first write is also observed by waitForPresentation.
          void writing.catch(error => (options.console ?? globalThis.console).error(error));
        },
        onEdit(value) {
          desired = value;
        },
        prepareSubmit(): SubmitPreparation {
          if (host.matches(":disabled")) return "ready";
          if (flushing) return "unavailable";
          const draft = host.getAttribute("data-awc-number-draft");
          if (draft === null) return "ready";

          flushing = true;
          void host.commitDraft().catch(error => {
            (options.console ?? globalThis.console).error(error);
          }).finally(() => { flushing = false; });
          return draft === "invalid" ? "invalid" : "unavailable";
        },
        async waitForPresentation(_snapshot, signal, superseded) {
          await writing;
          const root = host.shadowRoot;
          return waitForReadoutHandoff(options.scope, signal, readAssetFailureMs(host.ownerDocument), () => {
            if (superseded()) return true;
            const field = root?.querySelector<HTMLElement & { value: string }>('awc-text-field[part="field"]');
            const input = field?.shadowRoot?.querySelector<HTMLInputElement>("input,textarea");
            const draft = readCatalogDraft(options.scope, host);
            return host.hasAttribute("data-awc-motion-ready") && !!input &&
              (input.value === field?.value || Boolean(draft?.composing && hasNativeCatalogDraft(host, draft)));
          }, [host, root]);
        },
      };
    },
    method(host, name) {
      if (name === "setFocus") return () => host.setFocus();
      if (name === "select") return () => host.select();
    },
  });
}
