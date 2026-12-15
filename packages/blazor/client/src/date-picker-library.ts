import { readCatalogDraft, hasNativeCatalogDraft } from "./catalog-startup";
import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";
import { createStringControlLibrary, type StringControlHost } from "./string-control-library";
import type { SubmitPreparation } from "./text-field-events";

interface DatePickerHost extends StringControlHost {
  commitDraft(): Promise<void>;
  setCommittedValue(value: string, preserveDraft?: boolean): Promise<void>;
  isDateDisabled?: (date: Date) => boolean;
  focusInput(): Promise<void>;
  show(): Promise<void>;
  close(): Promise<void>;
}

function fourDigitYearRequired(date: Date): boolean {
  return date.getFullYear() < 1000 || date.getFullYear() > 9999;
}

export function createDatePickerLibrary(options: LibraryOptions, kind: ReconcileKind) {
  return createStringControlLibrary<DatePickerHost>(options, kind, {
    name: "MdDatePicker",
    holdUntilRendered: true,
    tracksComposition: true,
    lifecycleDraftEvent: "mdInput",
    validityMethods: false,
    routes: [{
      name: "mdChange",
      class: "value",
      readValue(event) {
        const detail: unknown = event.detail;
        if (!detail || typeof detail !== "object" || !("value" in detail)) return undefined;
        const { value } = detail;
        return typeof value === "string" && (value === "" || /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value))
          ? value : undefined;
      },
    }],
    create(host) {
      let desired = "";
      let writing: Promise<void> = Promise.resolve();
      let flushing = false;
      let invalidFlush = false;
      let recoveredDraft = false;
      return {
        draftValue: draft => typeof draft.committedValue === "string" ? draft.committedValue : undefined,
        adoptDraft(draft) { recoveredDraft = typeof draft.committedValue !== "string"; },
        applyOptions() {
          host.isDateDisabled = fourDigitYearRequired;
        },
        writeValue(value, authoritative) {
          // Snapshots repeat the desired value. A matching delayed lifecycle ack can change it.
          if (!authoritative && value === desired) return;
          desired = value;
          if (authoritative) { invalidFlush = false; recoveredDraft = false; }
          writing = host.setCommittedValue(value, !authoritative);
          // The first write is also observed by waitForPresentation.
          void writing.catch(error => (options.console ?? globalThis.console).error(error));
        },
        onEdit(value) {
          desired = value;
          recoveredDraft = false;
        },
        nativeEditor() {
          return host.shadowRoot?.querySelector('awc-text-field[part~="field"]')?.shadowRoot?.querySelector<HTMLElement>('input,textarea') ?? undefined;
        },
        onNativeBlur(editor) {
          const field = host.shadowRoot?.querySelector('awc-text-field[part~="field"]');
          if (!recoveredDraft || !host.hasAttribute("data-awc-date-draft") || editor.getRootNode() !== field?.shadowRoot) return;
          // Rehoming/restoring a native editor can reset its browser change
          // baseline. Commit that recovered draft on the next real blur only;
          // a normal mdChange already clears the flag through onEdit.
          recoveredDraft = false;
          void host.commitDraft().catch(error => (options.console ?? globalThis.console).error(error));
        },
        prepareSubmit(): SubmitPreparation {
          if (host.matches(":disabled")) return "ready";
          if (flushing) return "unavailable";
          if (invalidFlush) {
            invalidFlush = false;
            return "invalid";
          }
          const draft = host.getAttribute("data-awc-date-draft");
          if (draft === null) return "ready";

          flushing = true;
          void host.commitDraft().then(() => {
            if (draft !== "invalid") invalidFlush = host.getAttribute("data-awc-date-draft") === "invalid";
          }).catch(error => {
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
      if (name === "focusInput") return () => host.focusInput();
      if (name === "show") return () => host.show();
      if (name === "close") return () => host.close();
    },
  });
}
