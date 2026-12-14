import { createActionLibrary } from "./action-library";
import { persistStartupDrafts } from "./draft-storage";
import { readAssetFailureMs } from "./head-config";
import { childKeyAttribute } from "./keyed-children";
import type { LibraryOptions } from "./library";
import type { ChildEntry, JsonValue } from "./protocol/messages";
import type { ReconcileKind } from "./reconcile";
import { bindShellOverlay, type ShellOverlayHost } from "./shell-overlay";
import { showStartupFailure } from "./startup-failure";

const group = "awc-menu-item-group";
const leaf = "awc-menu-item";
const branch = "awc-sub-menu-item";
const instanceAttribute = "data-awc-menu-instance";
const managedAttribute = "data-awc-menu-managed";
const cancelClickAttribute = "data-awc-menu-cancel-click";
const dismissEvent = "awc-menu-dismiss-request";
const beforeActivation = "awc-menu-before-activate";
const allowedTags = new Set([leaf, group, branch]);
const allowedAttributes = new Set([
  "headline", "supporting-text", "trailing-text", "badge", "density", "disabled",
  "divider", "gap", "selected", "indeterminate", "keep-open", "type", "check-position",
  "label", "open-delay", "close-delay", cancelClickAttribute,
]);

interface Item {
  key: string;
  instance: string;
  tag: string;
  attributes: ReadonlyMap<string, string>;
  children: readonly Item[];
}

type MenuItemHost = HTMLElement & { selected?: boolean };

function object(value: JsonValue | undefined): value is Record<string, JsonValue> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function readItems(entries: readonly ChildEntry[]): Item[] {
  const keys = new Set<string>();
  function read({ key, data }: ChildEntry, parent?: string): Item {
    const { instance, tag, attributes, children } = data;
    if (!key.trim() || keys.has(key) || typeof instance !== "string" || !/^[0-9a-f]{32}$/.test(instance) ||
        typeof tag !== "string" || !allowedTags.has(tag) || (parent === group && tag === group) ||
        !object(attributes) || !Array.isArray(children) || (tag === leaf && children.length))
      throw new TypeError("Invalid managed menu declaration");

    keys.add(key);
    const fields = new Map<string, string>([[childKeyAttribute, key], [instanceAttribute, instance]]);
    for (const [name, value] of Object.entries(attributes)) {
      if (!allowedAttributes.has(name) || typeof value !== "string") throw new TypeError("Invalid managed menu attribute");
      fields.set(name, value);
    }
    const items = children.map(entry => {
      if (!object(entry) || typeof entry.key !== "string" || !object(entry.data))
        throw new TypeError("Invalid nested menu declaration");
      return read({ key: entry.key, data: entry.data }, tag);
    });
    return { key, instance, tag, attributes: fields, children: items };
  }
  return entries.map(item => read(item));
}

function createMenuTree() {
  const inputs = new WeakMap<Element, ReadonlyMap<string, string>>();

  function apply(host: HTMLElement, items: readonly Item[], adopt: boolean) {
    const retained = new Map<string | null, Element>();
    for (const child of host.children) {
      if (allowedTags.has(child.localName)) retained.set(child.getAttribute(childKeyAttribute), child);
    }
    let cursor = host.firstElementChild;
    for (const item of items) {
      let node = retained.get(item.key);
      if (node?.localName !== item.tag || (!adopt && node.getAttribute(instanceAttribute) !== item.instance))
        node = host.ownerDocument.createElement(item.tag);
      else retained.delete(item.key);

      // Compare to the last declared inputs. Core's checkbox/radio state is
      // allowed to change locally without a presentation snapshot reverting it.
      // Prerender and interactive declarations have different managed instances.
      // Adopt the validated keyed DOM once, then replace its server token with the
      // live token. Later same-key instance replacements still create a new node.
      const last = inputs.get(node) ?? (adopt ? new Map(
        Array.from(node.attributes)
          .filter(attribute => allowedAttributes.has(attribute.name) ||
            attribute.name === childKeyAttribute || attribute.name === instanceAttribute)
          .map(attribute => [attribute.name, attribute.value]),
      ) : undefined);
      for (const name of last?.keys() ?? []) {
        if (!item.attributes.has(name)) node.removeAttribute(name);
      }
      for (const [name, value] of item.attributes) {
        if (last?.get(name) !== value) node.setAttribute(name, value);
      }
      inputs.set(node, item.attributes);

      if (item.tag === branch) {
        let menu = node.querySelector<HTMLElement>(':scope > awc-menu[slot="submenu"]');
        if (!menu) {
          menu = host.ownerDocument.createElement("awc-menu");
          menu.slot = "submenu";
          node.append(menu);
        }
        apply(menu, item.children, adopt);
      } else if (item.tag === group) {
        apply(node as HTMLElement, item.children, adopt);
      }

      if (node !== cursor) {
        const container = host as HTMLElement & { moveBefore?: (element: Element, before: Element | null) => void };
        if (node.parentElement === host && container.moveBefore) container.moveBefore(node, cursor);
        else host.insertBefore(node, cursor);
      }
      cursor = node.nextElementSibling;
    }
    for (const node of retained.values()) node.remove();
  }
  let first = true;
  return (host: HTMLElement, items: readonly Item[]) => {
    apply(host, items, first && host.hasAttribute("data-awc-catalog-pending"));
    first = false;
  };
}

function source(event: Event, menu: HTMLElement): MenuItemHost | undefined {
  const target = event.composedPath()[0] as MenuItemHost | undefined;
  if (target?.localName !== leaf && target?.localName !== branch) return;
  if (menu.contains(target) && target.hasAttribute(childKeyAttribute)) return target;
}

export function createMenuLibrary(options: LibraryOptions, kind: ReconcileKind) {
  const states = new WeakMap<HTMLElement, {
    apply: ReturnType<typeof createMenuTree>;
    closing: boolean;
    pending?: readonly Item[];
  }>();
  function stateFor(host: HTMLElement) {
    let state = states.get(host);
    if (!state) {
      state = { apply: createMenuTree(), closing: false };
      states.set(host, state);
    }
    return state;
  }

  return createActionLibrary(options, kind, ({ host, sink, current, presentation }) => {
    const menu = host as unknown as ShellOverlayHost;
    const state = stateFor(host);
    const document = host.ownerDocument;
    const view = document.defaultView!;
    const seen = new WeakSet<Event>();
    host.setAttribute(managedAttribute, "");

    const overlay = bindShellOverlay(menu, {
      ceilingMs: readAssetFailureMs(document),
      dismissEvent,
      isConsumerInert: () => presentation()?.attributes.has("inert") === true,
      allowDismiss: () => presentation()?.attributes.get("awc-menu-cancel-dismiss") !== "true",
      onNativeClose: () => { state.closing = true; },
      onClosed: () => {
        state.closing = false;
        if (state.pending) {
          state.apply(host, state.pending);
          state.pending = undefined;
        }
        void sink.command("mdClose", {});
      },
      onFailure: () => {
        showStartupFailure(host, () => {
          persistStartupDrafts(options.scope, document);
          options.scope.history.go(0);
        });
      },
    });

    const dismiss = (event: Event) => {
      if (event.target !== host) return;
      // Let the entire synchronous DOM dispatch veto the request.
      view.queueMicrotask(() => {
        if (current() && !event.defaultPrevented && overlay.close()) state.closing = true;
      });
    };
    const open = (event: Event) => {
      if (current() && event.target === host) void sink.command("mdOpen", {});
    };
    const cancelActivation = (event: Event) => {
      const item = source(event, host);
      if (!current() || !menu.open || state.closing || item?.hasAttribute(cancelClickAttribute)) event.preventDefault();
    };
    const activation = (event: Event) => {
      if (!current() || !menu.open || state.closing || seen.has(event)) return;
      const item = source(event, host);
      const key = item?.getAttribute(childKeyAttribute);
      const instance = item?.getAttribute(instanceAttribute);
      if (!key || !instance || item?.hasAttribute("disabled")) return;
      seen.add(event);
      void sink.command("mdClick", { instance, selected: item?.selected === true }, key);
    };

    const anchorFor = () => {
      const id = presentation()?.properties.get("anchor");
      return typeof id === "string" && id ? document.getElementById(id) : null;
    };
    const onTrigger = (event: Event) => {
      if (!current() || event.defaultPrevented || state.closing) return;
      const trigger = anchorFor();
      if (!trigger || !event.composedPath().includes(trigger) ||
          trigger.matches("[disabled],[soft-disabled],[aria-disabled=true]")) return;
      if (event instanceof view.KeyboardEvent) {
        if (event.key !== "ArrowDown" || menu.open) return;
        event.preventDefault();
      } else if (!(event instanceof view.MouseEvent) || event.button !== 0 ||
                 event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }
      if (menu.open) {
        host.dispatchEvent(new view.CustomEvent(dismissEvent, { cancelable: true, detail: { reason: "trigger" } }));
      } else {
        void overlay.open(trigger);
      }
    };

    host.addEventListener(dismissEvent, dismiss);
    host.addEventListener("mdOpen", open);
    host.addEventListener(beforeActivation, cancelActivation);
    host.addEventListener("mdClick", activation);
    document.addEventListener("click", onTrigger);
    document.addEventListener("keydown", onTrigger);
    return () => {
      document.removeEventListener("click", onTrigger);
      document.removeEventListener("keydown", onTrigger);
      host.removeEventListener(dismissEvent, dismiss);
      host.removeEventListener("mdOpen", open);
      host.removeEventListener(beforeActivation, cancelActivation);
      host.removeEventListener("mdClick", activation);
      overlay.release();
      host.removeAttribute(managedAttribute);
      states.delete(host);
    };
  }, host => Boolean(host.shadowRoot?.querySelector("slot")) &&
      Array.from(host.querySelectorAll("awc-menu-item,awc-menu-item-group,awc-sub-menu-item,awc-menu")).every(node => node.shadowRoot),
  entries => {
    const items = readItems(entries);
    return host => {
      const state = stateFor(host);
      if (state.closing) {
        state.pending = items;
        return;
      }

      const document = host.ownerDocument;
      const active = document.activeElement as HTMLElement | null;
      const retainFocus = active?.hasAttribute(childKeyAttribute) && host.contains(active);
      state.apply(host, items);
      if (retainFocus && active?.isConnected && host.contains(active) && document.activeElement === document.body)
        active.focus({ preventScroll: true });
    };
  });
}
