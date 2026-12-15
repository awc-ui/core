import { createActionLibrary } from "./action-library";
import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import { childKeyAttribute, createKeyedChildren, type KeyedChild } from "./keyed-children";
import type { LibraryOptions } from "./library";
import type { ChildEntry } from "./protocol/messages";
import type { ReconcileKind } from "./reconcile";

const rowTag = "awc-list-item";
const textFields = [
  "type", "headline", "overline", "supporting-text", "trailing-supporting-text", "leading-icon",
  "trailing-icon", "href", "target",
] as const;
const attributes = [childKeyAttribute, ...textFields, "disabled", "soft-disabled", "lines", "density"];

interface Row extends HTMLElement {
  disabled: boolean;
  softDisabled: boolean;
  tabbable: boolean;
  type: "text" | "button" | "link";
  focusItem(): Promise<void>;
}

interface ListHost extends HTMLElement {
  selectionMode: "none" | "single-select" | "multi-select";
  selectItem(index: number): Promise<void>;
}

function rows(host: HTMLElement): Row[] {
  return Array.from(host.children).filter(node => node.localName === rowTag) as Row[];
}

function canFocus(host: ListHost, row: Row): boolean {
  return !row.disabled && (host.selectionMode !== "none" || row.type !== "text");
}

interface RegisteredRow extends KeyedChild {
  readonly version: string;
}

function readRow({ key, data }: ChildEntry): RegisteredRow {
  const { version } = data;
  if (typeof version !== "string" || !version) throw new TypeError("Invalid MdListItem version");
  const values = new Map<string, string>([[childKeyAttribute, key]]);
  for (const name of textFields) {
    const value = data[name];
    if (typeof value !== "string") throw new TypeError("Invalid MdListItem registration");
    values.set(name, value);
  }

  if (!["text", "button", "link"].includes(values.get("type")!)) {
    throw new TypeError("Invalid MdListItem type");
  }

  for (const name of ["disabled", "soft-disabled"]) {
    if (typeof data[name] !== "boolean") throw new TypeError("Invalid MdListItem state");
    if (data[name]) values.set(name, "");
  }

  for (const [name, min, max] of [["density", -4, 0], ["lines", 1, 3]] as const) {
    const value = data[name];
    if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
      throw new TypeError("Invalid MdListItem number");
    }
    values.set(name, String(value));
  }

  return { key, attributes: values, version };
}

export function createListLibrary(options: LibraryOptions, kind: ReconcileKind) {
  const { scope } = options;
  const writers = new WeakMap<HTMLElement, ReturnType<typeof createKeyedChildren>>();
  const versions = new WeakMap<Element, string>();
  return createActionLibrary(options, kind, ({ host, sink, current }) => {
    const receive = (event: Event) => {
      if (!current() || !host.isConnected || !(event instanceof scope.CustomEvent) || event.defaultPrevented) return;
      const origin = event.composedPath()[0];
      const detail = event.detail;
      const candidate = event.type === "mdClick" ? origin : detail?.item;
      if (detail?.item !== candidate || (event.type !== "mdClick" && origin !== host)) return;

      const row = rows(host).find(child => child === candidate);
      if (!row) return;

      const key = row.getAttribute(childKeyAttribute);
      const version = versions.get(row);
      const name = event.type;
      const selected: unknown = detail?.selected;
      if (!key || !version || name === "mdSelect" && typeof selected !== "boolean") return;
      const eligible = () => !row.disabled && (name === "mdActivate" || !row.softDisabled);
      if (!eligible()) return;

      // Ancestors and later listeners can cancel a Core event during this dispatch.
      // Queue all three projections together so the native click/select order survives.
      scope.queueMicrotask(() => {
        if (!current() || !host.isConnected || event.defaultPrevented || row.parentElement !== host ||
            row.getAttribute(childKeyAttribute) !== key || versions.get(row) !== version || !eligible()) return;
        sink.command(name, { version, detail: typeof selected === "boolean" && name === "mdSelect" ? { selected } : {} }, key);
      });
    };
    const events = ["mdClick", "mdActivate", "mdSelect"];
    events.forEach(name => host.addEventListener(name, receive));
    return () => events.forEach(name => host.removeEventListener(name, receive));
  }, host => {
    const list = host as unknown as ListHost;
    const role = list.selectionMode === "none" ? "list" : "listbox";
    return host.getAttribute("role") === role && rows(host).every(row =>
      row.hasAttribute("data-awc-motion-ready") && row.getAttribute("role") === (role === "list" ? "listitem" : "option"));
  }, entries => {
    const desired = entries.map(readRow);
    return (host, signal) => {
      let apply = writers.get(host);
      if (!apply) {
        apply = createKeyedChildren(host, rowTag, attributes, () => {}, { preserveExisting: true });
        writers.set(host, apply);
      }
      const list = host as ListHost;
      const focused = rows(host).find(row => row.matches(":focus-within"));
      apply(desired);
      for (const [index, row] of rows(host).entries()) versions.set(row, desired[index].version);
      if (!focused || (canFocus(list, focused) && focused.matches(":focus-within"))) return;

      const root = host.getRootNode() as Document | ShadowRoot;
      void waitForReadoutHandoff(scope, signal, readAssetFailureMs(host.ownerDocument), () => {
        if (!host.isConnected) return true;
        const active = root.activeElement;
        if (active && active !== focused && active !== host.ownerDocument.body) return true;
        const current = rows(host);
        const next = current.includes(focused) && canFocus(list, focused)
          ? focused : current.find(row => row.tabbable && canFocus(list, row));
        if (!next) return !current.some(row => canFocus(list, row));
        if (!next.hasAttribute("data-awc-motion-ready")) return false;
        void next.focusItem().catch(() => {});
        return true;
      }, [host]).catch(() => {
        // A hidden or released list cannot take focus.
      });
    };
  }, undefined, "afterHandoff", (host, name, args) => {
    if (args.length !== 1 || typeof args[0] !== "string" ||
        (name !== "focusItem" && name !== "selectItem")) return;
    const key = args[0];
    const list = host as ListHost;
    return async () => {
      const current = rows(host);
      const index = current.findIndex(row => row.getAttribute(childKeyAttribute) === key);
      if (index < 0 || !canFocus(list, current[index])) return false;

      const row = current[index];
      if (name === "focusItem") {
        await row.focusItem();
        return row.matches(":focus-within");
      }

      if (list.selectionMode === "none" || row.softDisabled) return false;
      await list.selectItem(index);
      return true;
    };
  });
}
