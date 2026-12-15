import { createActionLibrary } from "./action-library";
import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import { currentNavigationPage, enhancedButtonHref, hasNativeNavigation } from "./button-navigation";
import { childKeyAttribute, createKeyedChildren, type KeyedChild } from "./keyed-children";
import type { LibraryOptions } from "./library";
import type { ChildEntry } from "./protocol/messages";
import type { ReconcileKind } from "./reconcile";

const itemTag = "awc-breadcrumb-item";
const nativeNavigation = "data-enhance-nav";
const textAttributes = ["href", "target", "rel", "icon"] as const;
const itemAttributes = [childKeyAttribute, ...textAttributes, "disabled", "density", nativeNavigation];

function readCrumb({ key, data }: ChildEntry): KeyedChild {
  const { label, disabled, disableEnhancedNavigation, density } = data;
  if (typeof label !== "string" || typeof disabled !== "boolean" ||
      typeof disableEnhancedNavigation !== "boolean" || typeof density !== "number" ||
      !Number.isSafeInteger(density)) throw new TypeError("Invalid breadcrumb item.");

  const attributes = new Map<string, string>([[childKeyAttribute, key], ["density", String(density)]]);
  for (const name of textAttributes) {
    const value = data[name];
    if (typeof value !== "string") throw new TypeError("Invalid breadcrumb link attribute.");
    if (value) attributes.set(name, value);
  }
  if (disabled) attributes.set("disabled", "");
  if (disableEnhancedNavigation) attributes.set(nativeNavigation, "false");
  return { key, attributes, text: label };
}

function isSamePageFragment(route: string, page: string): boolean {
  return route.includes("#") && route.split("#", 1)[0] === page.split("#", 1)[0];
}

interface BreadcrumbRouter {
  readonly URL: typeof URL;
  getNavigate(): ((href: string) => void) | undefined;
}

export function createBreadcrumbsLibrary(options: LibraryOptions, kind: ReconcileKind, router: BreadcrumbRouter) {
  const writers = new WeakMap<HTMLElement, ReturnType<typeof createKeyedChildren>>();
  const { CustomEvent, MouseEvent } = options.scope;
  type CrumbFocus = { row: Element; index: number; documentFocus: Element | null };
  const focusRepairs = new WeakMap<HTMLElement, CrumbFocus>();

  function focusCrumb(host: HTMLElement, focus: CrumbFocus, signal: AbortSignal) {
    const document = host.ownerDocument;
    const root = host.getRootNode() as Document | ShadowRoot;
    const restoreIfNeeded = () => {
      if (signal.aborted || focusRepairs.get(host) !== focus || !host.isConnected) return true;
      const active = root.activeElement;
      const outside = document.activeElement;
      if ((active && active !== focus.row && active !== document.body) ||
          (outside && outside !== document.body && outside !== focus.documentFocus)) return true;

      const links = Array.from(host.children)
        .filter(row => row.localName === itemTag && !row.matches("[disabled], [current], [collapsed]"))
        .map(row => ({ row, link: row.shadowRoot?.querySelector<HTMLAnchorElement>('a[part="link"]') }))
        .filter(item => item.link);
      const candidate = links.find(item => item.row === focus.row) ?? links[Math.min(focus.index, links.length - 1)];
      const target = candidate?.link ?? host.shadowRoot?.querySelector<HTMLElement>('[part="overflow-button"]');
      if (!target || target.tabIndex < 0) return false;
      target.focus({ preventScroll: true });
      return target.matches(":focus");
    };
    void waitForReadoutHandoff(options.scope, signal, readAssetFailureMs(document), restoreIfNeeded, [host]).catch(() => {
      // A detached trail or one with no remaining link need not restore focus.
    }).finally(() => {
      if (focusRepairs.get(host) === focus) focusRepairs.delete(host);
    });
  }

  return createActionLibrary(options, kind, ({ host, sink, current }) => {
    let navigationIntent = 0;
    const select = (event: Event) => {
      if (!(event instanceof CustomEvent) || event.defaultPrevented || !current() || !host.isConnected) return;
      const origin = event.composedPath()[0];
      const row = Array.from(host.children).find(child => child === origin && child.localName === itemTag);
      const click = event.detail?.originalEvent;
      if (!row || row.matches("[disabled], [current], [collapsed]") ||
          !(click instanceof MouseEvent) || click.defaultPrevented) return;

      const key = row.getAttribute(childKeyAttribute);
      const anchor = row.shadowRoot?.querySelector<HTMLAnchorElement>('a[part="link"]');
      if (!anchor || !click.composedPath().includes(anchor)) return;
      const href = anchor?.getAttribute("href");
      if (!key || !anchor || !href) return;

      const containerOptOut = hasNativeNavigation(host);
      const optedOut = row.getAttribute(nativeNavigation) === "false" || containerOptOut;
      const route = enhancedButtonHref(href, anchor.target, host.ownerDocument.baseURI, click, router.URL);
      if (containerOptOut && route) click.stopPropagation();
      const navigate = event.cancelable && !optedOut && !anchor.hasAttribute("download") &&
        !anchor.relList.contains("external") ? router.getNavigate() : undefined;
      const page = currentNavigationPage(host.ownerDocument);
      const enhanced = navigate && route && !isSamePageFragment(route, page);
      const request = ++navigationIntent;
      if (enhanced) event.preventDefault();
      const command = sink.command("mdSelect", { detail: {} }, key);
      if (navigate && route && enhanced) {
        void Promise.resolve(command).then(result => {
          if (result === "delivered" && current() && host.isConnected && request === navigationIntent &&
              row.parentElement === host && row.getAttribute(childKeyAttribute) === key &&
              currentNavigationPage(host.ownerDocument) === page && anchor.getAttribute("href") === href) {
            navigate(route);
          }
        }).catch(() => {
          if (current()) (options.console ?? globalThis.console).error("MdBreadcrumbs enhanced navigation failed.");
        });
      }
    };
    const expand = (event: Event) => {
      if (!(event instanceof CustomEvent) || event.composedPath()[0] !== host ||
          event.defaultPrevented || !current() || !host.isConnected) return;
      const { expanded, itemCount } = event.detail ?? {};
      if (typeof expanded === "boolean" && Number.isSafeInteger(itemCount) && itemCount >= 0) {
        sink.command("mdExpand", { detail: { expanded, itemCount } });
      }
    };
    host.addEventListener("mdSelect", select);
    host.addEventListener("mdExpand", expand);
    return () => {
      host.removeEventListener("mdSelect", select);
      host.removeEventListener("mdExpand", expand);
    };
  }, host => {
    const items = Array.from(host.children).filter(node => node.localName === itemTag);
    return host.getAttribute("role") === "navigation" &&
      items.every(node => node.getAttribute("role") === "listitem") &&
      (!items.length || Boolean(items.at(-1)?.shadowRoot?.querySelector('[aria-current="page"]')));
  }, entries => {
    const crumbs = entries.map(readCrumb);
    return (host, signal) => {
      const currentChildren = Array.from(host.children);
      const index = currentChildren.findIndex(row => row.localName === itemTag && row.matches(":focus-within"));
      const focus = index >= 0
        ? { row: currentChildren[index], index, documentFocus: host.ownerDocument.activeElement }
        : undefined;
      let write = writers.get(host);
      if (!write) {
        write = createKeyedChildren(host, itemTag, itemAttributes, () => {}, { preserveExisting: true });
        writers.set(host, write);
      }
      write(crumbs);
      if (focus) {
        focusRepairs.set(host, focus);
        options.scope.requestAnimationFrame(() => { if (!signal.aborted) focusCrumb(host, focus, signal); });
      }
    };
  });
}
