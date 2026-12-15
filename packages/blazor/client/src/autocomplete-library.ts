import { hasRenderedTextFieldSnapshot, waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import { eventPayload } from "./listen";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";
import { readSelectOptions } from "./select-options";
import { createStringControlLibrary, type StringControlHost } from "./string-control-library";

interface Option {
  value: string;
  label: string;
  disabled: boolean;
  icon: string | undefined;
  iconColor: string | undefined;
  supportingText: string | undefined;
}

interface AutocompleteHost extends StringControlHost {
  inputValue: string;
  open: boolean;
  options: Option[];
  multiple: boolean;
  virtualize: "never";
  disabled: boolean;
  freeSolo: boolean;
  focusInput(): Promise<void>;
  showMenu(): Promise<void>;
  closeMenu(): Promise<void>;
}

export function createAutocompleteLibrary(options: LibraryOptions, metadata: ReconcileKind) {
  const kind = {
    ...metadata,
    reserved: {
      ...metadata.reserved,
      attributes: [...metadata.reserved.attributes,
        "role", "aria-haspopup", "aria-busy", "aria-expanded", "aria-autocomplete",
        "aria-controls", "aria-activedescendant", "aria-selected", "aria-multiselectable"],
    },
  };
  return createStringControlLibrary<AutocompleteHost>(options, kind, {
    name: "MdAutocomplete",
    tracksComposition: true,
    routes: [
      { name: "mdChange", class: "value", property: "value" },
      { name: "mdInput", class: "notification", frequency: "latest" },
      { name: "mdOpen", class: "command" },
      { name: "mdClose", class: "command" },
      { name: "mdClear", class: "command" },
      { name: "mdValidityChange", class: "notification" },
    ],
    create(host, sink) {
      let appliedOptions: Option[] | undefined;
      let labels = new Map<string, string>();
      let display = "";
      let hasDraft = false;
      let displayEvent = false;

      const labelFor = (value: string) => value ? labels.get(value) ?? value : "";

      function expectDisplayEvent() {
        hasDraft = false;
        displayEvent = true;
        options.scope.queueMicrotask(() => { displayEvent = false; });
      }

      return {
        applyOptions(children = []) {
          const next = readSelectOptions(children).map(({ attributes }): Option => {
            const value = attributes.get("value") ?? "";
            return {
              value,
              label: attributes.get("label")?.trim() || value,
              disabled: attributes.has("disabled"),
              icon: attributes.get("icon"),
              iconColor: attributes.get("icon-color"),
              supportingText: attributes.get("supporting-text"),
            };
          });
          host.multiple = false;
          host.virtualize = "never";
          const currentOptions = appliedOptions;
          if (currentOptions?.length === next.length && next.every((option, index) => {
            const previous = currentOptions[index];
            return previous.value === option.value && previous.label === option.label &&
              previous.disabled === option.disabled && previous.icon === option.icon &&
              previous.iconColor === option.iconColor && previous.supportingText === option.supportingText;
          })) return;
          appliedOptions = next;
          labels = new Map();
          for (const { value, label } of next) {
            if (!labels.has(value)) labels.set(value, label);
          }
          host.options = next;
        },
        writeValue(value, authoritative) {
          if (authoritative) {
            hasDraft = false;
            // Core clears its active filter when the menu closes. Leave focus in place.
            if (host.open) host.open = false;
          }
          display = labelFor(value);
          // Core's value watcher can write inputValue while the popup is closed.
          const query = hasDraft ? host.inputValue : display;
          if (host.value !== value) host.value = value;
          if (host.inputValue !== query) host.inputValue = query;
        },
        adoptDraft(draft) {
          hasDraft = true;
          display = draft.text;
          if (!draft.composing && host.inputValue !== draft.text) host.inputValue = draft.text;
        },
        notifyDraft(draft) {
          // A retained query is input state, not a selection/open/submit command.
          sink.notify("mdInput", eventPayload(draft.text), undefined, "latest");
        },
        onEdit(value) {
          display = labelFor(value);
          // Core can emit the selected label immediately after mdChange.
          expectDisplayEvent();
        },
        onEvent(name) {
          if (name === "mdClose" && !host.freeSolo) {
            // In strict mode Core ends the query session on close.
            expectDisplayEvent();
          } else if (name === "mdInput") {
            hasDraft = !(displayEvent && host.inputValue === display);
          }
        },
        waitForPresentation(snapshot, signal, superseded) {
          const label = snapshot.properties.get("label");
          return waitForReadoutHandoff(options.scope, signal, readAssetFailureMs(host.ownerDocument), () => {
            if (superseded()) return true;
            const field = host.shadowRoot?.querySelector<HTMLElement>('awc-text-field[part~="field"]');
            const input = field?.shadowRoot?.querySelector<HTMLInputElement>("input,textarea");
            return Boolean(field && input?.localName === "input" && host.hasAttribute("data-awc-motion-ready") &&
              input.getAttribute("role") === "combobox" && input.disabled === host.disabled &&
              hasRenderedTextFieldSnapshot(field, typeof label === "string" ? label : "", display));
          }, [host, host.shadowRoot]);
        },
      };
    },
    method(host, name) {
      switch (name) {
        case "focusInput": return () => host.focusInput();
        case "showMenu": return () => host.showMenu();
        case "closeMenu": return () => host.closeMenu();
      }
    },
  });
}
