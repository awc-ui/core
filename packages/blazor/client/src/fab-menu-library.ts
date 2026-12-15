import { createActionLibrary } from "./action-library";
import { persistStartupDrafts } from "./draft-storage";
import { readAssetFailureMs } from "./head-config";
import { childKeyAttribute, createKeyedChildren, type KeyedChild } from "./keyed-children";
import type { LibraryOptions } from "./library";
import type { ChildEntry } from "./protocol/messages";
import type { ReconcileKind } from "./reconcile";
import { bindShellOverlay, type ShellOverlayHost } from "./shell-overlay";
import { showStartupFailure } from "./startup-failure";

const itemTag = "awc-fab-menu-item";
const managed = "data-awc-fab-menu-managed";
const instanceAttribute = "data-awc-fab-menu-instance";
const toggleRequest = "awc-fab-menu-toggle-request";
const dismissRequest = "awc-fab-menu-dismiss-request";
const itemAttributes = [childKeyAttribute, instanceAttribute, "label", "icon", "density", "disabled", "soft-disabled"];
const disabled = "[disabled],[soft-disabled],[aria-disabled=true]";
type FabMenuHost = ShellOverlayHost & { anchor: string };

function readItems(entries: readonly ChildEntry[]): KeyedChild[] {
  return entries.map(({ key, data }) => {
    const { instance, label, icon, density, disabled, softDisabled } = data;
    if (!key.trim() || typeof instance !== "string" || !/^[0-9a-f]{32}$/.test(instance) ||
        typeof label !== "string" || !label.trim() || typeof icon !== "string" ||
        typeof density !== "number" || !Number.isInteger(density) || density < -4 || density > 0 ||
        typeof disabled !== "boolean" || typeof softDisabled !== "boolean") {
      throw new TypeError("Invalid MdFabMenuItem declaration");
    }

    const attributes = new Map([
      [childKeyAttribute, key], [instanceAttribute, instance], ["label", label], ["icon", icon], ["density", String(density)],
    ]);
    if (disabled) attributes.set("disabled", "");
    if (softDisabled) attributes.set("soft-disabled", "");
    return { key, attributes };
  });
}

function updateItems(
  host: HTMLElement, apply: (items: readonly KeyedChild[]) => void, items: readonly KeyedChild[],
  CustomEvent: typeof globalThis.CustomEvent,
) {
  const root = host.getRootNode() as Document | ShadowRoot;
  const active = root.activeElement as HTMLElement | null;
  const retainFocus = active?.parentElement === host && active.localName === itemTag;
  apply(items);
  if (retainFocus && active.parentElement === host && !active.matches("[disabled]") &&
      root.activeElement === host.ownerDocument.body) {
    active.focus({ preventScroll: true });
  }
  host.dispatchEvent(new CustomEvent("awc-fab-menu-items-changed"));
}

export function createFabMenuLibrary(options: LibraryOptions, kind: ReconcileKind) {
  const { CustomEvent, queueMicrotask } = options.scope;
  interface State {
    readonly apply: ReturnType<typeof createKeyedChildren>;
    closing: boolean;
    pending?: readonly KeyedChild[];
    show?: (anchor: string) => Promise<boolean>;
    close?: (anchor: string) => boolean;
  }

  const states = new WeakMap<HTMLElement, State>();
  function stateFor(host: HTMLElement) {
    let state = states.get(host);
    if (!state) {
      state = { apply: createKeyedChildren(host, itemTag, itemAttributes, () => {}, { preserveExisting: true }), closing: false };
      states.set(host, state);
    }
    return state;
  }

  return createActionLibrary(options, kind, ({ host, sink, current, presentation }) => {
    const menu = host as unknown as FabMenuHost;
    const state = stateFor(host);
    const document = host.ownerDocument;
    const seen = new WeakSet<Event>();
    const owned = () => current() && host.isConnected;
    const anchorFor = () => document.getElementById(menu.anchor);
    const overlay = bindShellOverlay(menu, {
      ceilingMs: readAssetFailureMs(document),
      dismissEvent: dismissRequest,
      allowDismiss: () => presentation()?.attributes.get("awc-fab-menu-cancel-dismiss") !== "true",
      onClosed: () => {
        state.closing = false;
        if (state.pending) {
          updateItems(host, state.apply, state.pending, CustomEvent);
          state.pending = undefined;
        }
        void sink.command("mdClose", {});
      },
      onFailure: () => showStartupFailure(host, () => {
        persistStartupDrafts(options.scope, document);
        options.scope.history.go(0);
      }),
    });

    state.show = async id => {
      const anchor = anchorFor();
      if (!owned() || menu.anchor !== id || !anchor || anchor.matches(disabled)) return false;
      return overlay.open(anchor);
    };
    state.close = id => {
      if (!owned() || menu.anchor !== id || state.closing) return false;
      state.closing = true;
      if (overlay.close()) return true;
      state.closing = false;
      return false;
    };

    const toggle = (event: Event) => {
      if (!owned() || event.target !== host || event.defaultPrevented || state.closing) return;
      if (anchorFor()?.matches(disabled)) return;
      if (menu.open) host.dispatchEvent(new CustomEvent(dismissRequest, { cancelable: true }));
      else void state.show?.(menu.anchor);
    };
    const dismiss = (event: Event) => {
      if (event.target !== host || event.defaultPrevented) return;
      queueMicrotask(() => { if (!event.defaultPrevented) state.close?.(menu.anchor); });
    };
    const open = (event: Event) => {
      if (owned() && event.target === host) void sink.command("mdOpen", {});
    };
    const activate = (event: Event) => {
      if (!owned() || !menu.open || state.closing || seen.has(event) || !(event instanceof CustomEvent)) return;
      const origin = event.composedPath()[0];
      const item = Array.from(host.children).find(child => child === origin);
      if (!item || item.localName !== itemTag || item.matches(disabled)) return;
      const key = item.getAttribute(childKeyAttribute);
      const instance = item.getAttribute(instanceAttribute);
      if (!key || !instance) return;

      seen.add(event);
      queueMicrotask(() => {
        if (!owned() || !menu.open || state.closing || event.defaultPrevented || item.parentElement !== host ||
            item.matches(disabled) || item.getAttribute(instanceAttribute) !== instance) return;
        void sink.command("mdClick", { instance }, key);
        state.close?.(menu.anchor);
      });
    };

    host.addEventListener(toggleRequest, toggle);
    host.addEventListener(dismissRequest, dismiss);
    host.addEventListener("mdOpen", open);
    host.addEventListener("mdClick", activate);
    return () => {
      host.removeEventListener(toggleRequest, toggle);
      host.removeEventListener(dismissRequest, dismiss);
      host.removeEventListener("mdOpen", open);
      host.removeEventListener("mdClick", activate);
      overlay.release();
      states.delete(host);
    };
  }, host => Boolean(host.shadowRoot?.querySelector("slot")) &&
      Array.from(host.children).every(item => item.hasAttribute("data-awc-motion-ready")),
  entries => {
    const items = readItems(entries);
    return host => {
      const state = stateFor(host);
      if (state.closing) state.pending = items;
      else updateItems(host, state.apply, items, CustomEvent);
    };
  },
  host => {
    host.setAttribute(managed, "");
    return () => {};
  }, "afterHandoff",
  (host, name, args) => {
    if (args.length !== 1 || typeof args[0] !== "string" || (name !== "show" && name !== "close")) return;
    const anchor = args[0];
    return async () => await states.get(host)?.[name]?.(anchor) ?? false;
  });
}
