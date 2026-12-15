import { createActionLibrary } from "./action-library";
import { currentNavigationPage, enhancedButtonHref } from "./button-navigation";
import { childKeyAttribute, createKeyedChildren, type KeyedChild } from "./keyed-children";
import type { LibraryOptions } from "./library";
import type { ChildEntry } from "./protocol/messages";
import type { ReconcileKind } from "./reconcile";

const tag = "awc-navigation-tab";
const instanceAttribute = "data-awc-navigation-instance";
const optOutAttribute = "data-awc-navigation-native";
const stringAttributes = {
  label: "label", icon: "icon", activeIcon: "active-icon", badgeValue: "badge-value",
  href: "href", target: "target",
} as const;
const flagAttributes = { badge: "badge", disabled: "disabled", softDisabled: "soft-disabled", disableEnhancedNavigation: optOutAttribute } as const;
const managedAttributes = [
  ...Object.values(stringAttributes), ...Object.values(flagAttributes), childKeyAttribute, instanceAttribute,
  "id", "badge-max", "density", "label-behavior", "data-enhance-nav",
];

interface NavigationHost extends HTMLElement {
  select(index: number): Promise<void>;
}

interface Router {
  readonly URL: typeof URL;
  getNavigate(): ((href: string) => void) | undefined;
}

function readChildren(entries: readonly ChildEntry[]): KeyedChild[] {
  return entries.map(({ key, data }) => {
    const { instance, id, density, badgeMax, labelBehavior } = data;
    if (typeof instance !== "string" || !/^[0-9a-f]{32}$/.test(instance) ||
        (id !== null && typeof id !== "string") ||
        typeof density !== "number" || !Number.isInteger(density) || density < -4 || density > 0 ||
        typeof badgeMax !== "number" || !Number.isInteger(badgeMax) || badgeMax < 0 ||
        (labelBehavior !== null && labelBehavior !== "always" && labelBehavior !== "selected" && labelBehavior !== "none"))
      throw new TypeError("Invalid MdNavigationTab presentation");

    const attributes = new Map([
      [childKeyAttribute, key], [instanceAttribute, instance], ["badge-max", String(badgeMax)], ["density", String(density)],
    ]);
    if (id) attributes.set("id", id);
    if (labelBehavior) attributes.set("label-behavior", labelBehavior);
    for (const [property, attribute] of Object.entries(stringAttributes)) {
      const value = data[property];
      if (typeof value !== "string") throw new TypeError("Expected navigation tab text");
      if (value) attributes.set(attribute, value);
    }
    for (const [property, attribute] of Object.entries(flagAttributes)) {
      const value = data[property];
      if (typeof value !== "boolean") throw new TypeError("Expected navigation tab flag");
      if (value) attributes.set(attribute, "");
    }
    if (data.disableEnhancedNavigation) attributes.set("data-enhance-nav", "false");
    return { key, attributes };
  });
}

function resolveUrl(raw: string, base: string, URLConstructor: typeof URL): URL | undefined {
  try {
    const url = new URLConstructor(raw, base);
    if (["http:", "https:", "mailto:", "tel:", "sms:", "ftp:"].includes(url.protocol)) return url;
  } catch {
    // Match only URLs the browser can resolve.
  }
}

function exactPath(path: string): string {
  return path.replace(/\/+$/, "") || "/";
}

function tabsOf(host: HTMLElement): HTMLElement[] {
  return Array.from(host.children).filter((tab): tab is HTMLElement => tab.localName === tag);
}

function anchorOf(tab: HTMLElement): HTMLAnchorElement | null | undefined {
  return tab.shadowRoot?.querySelector<HTMLAnchorElement>('[part="anchor"]');
}

/** Null denotes an href-less bar. Linked bars can have no matching route (-1). */
export function navigationRouteIndex(host: HTMLElement, URLConstructor: typeof URL,
  priorActive?: HTMLElement | null): number | null {
  const { baseURI } = host.ownerDocument;
  const page = resolveUrl(currentNavigationPage(host.ownerDocument), baseURI, URLConstructor);
  const { search: pageQuery, hash: pageFragment } = page ?? {};
  const tabs = tabsOf(host);
  let linked = false;
  let score = -1;
  let index = -1;
  for (const [position, tab] of tabs.entries()) {
    const raw = tab.getAttribute("href")?.trim();
    if (!raw) continue;
    const url = resolveUrl(raw, baseURI, URLConstructor);
    if (!url) continue;
    linked = true;
    const { search: query, hash: fragment } = url;
    if (!page || tab.matches("[disabled], [soft-disabled]") ||
        url.username || url.password || url.origin !== page.origin ||
        exactPath(url.pathname) !== exactPath(page.pathname) ||
        (query && query !== pageQuery) || (fragment && fragment !== pageFragment)) continue;

    const specificity = Number(Boolean(query)) + Number(Boolean(fragment));
    const preferred = priorActive === undefined ? tab.matches("[active]") : tab === priorActive;
    if (specificity > score || (specificity === score && preferred)) {
      index = position;
      score = specificity;
    }
  }
  return linked ? index : null;
}

function directTab(host: HTMLElement, event: Event): HTMLElement | undefined {
  return event.composedPath().find((node): node is HTMLElement =>
    (node as Element | null)?.parentElement === host && (node as Element).localName === tag);
}

interface FocusedTab {
  readonly tab: HTMLElement;
  readonly index: number;
}

function restoreTabFocus(host: HTMLElement, { tab, index }: FocusedTab) {
  const root = host.getRootNode() as Document | ShadowRoot;
  const active = root.activeElement ?? host.ownerDocument.activeElement;
  if (active && active !== tab && active !== host.ownerDocument.body) return;

  const canFocus = (candidate: HTMLElement) => !candidate.matches("[disabled]");
  const retained = tab.parentElement === host && canFocus(tab);
  if (retained && tab.matches(":focus-within")) return;

  const tabs = tabsOf(host);
  const target = retained ? tab : tabs.slice(index).find(canFocus) ?? tabs.slice(0, index).reverse().find(canFocus);
  if (target) (anchorOf(target) ?? target).focus({ preventScroll: true });
}

export function createNavigationBarLibrary(options: LibraryOptions, kind: ReconcileKind, router: Router) {
  const states = new WeakMap<HTMLElement, {
    applyChildren: ReturnType<typeof createKeyedChildren>;
    revision: number;
    projecting: boolean;
  }>();

  function stateFor(host: HTMLElement) {
    let state = states.get(host);
    if (!state) {
      state = { applyChildren: createKeyedChildren(host, tag, managedAttributes, () => {}, { preserveExisting: true }),
        revision: 0, projecting: false };
      states.set(host, state);
    }
    return state;
  }

  function projectRoute(host: NavigationHost, valid: () => boolean, {
    focus, priorActive,
  }: { focus?: FocusedTab; priorActive?: HTMLElement | null } = {}) {
    const state = stateFor(host);
    const revision = ++state.revision;
    state.projecting = true;
    options.scope.queueMicrotask(() => {
      if (!valid() || !host.isConnected || revision !== state.revision) return;
      const index = navigationRouteIndex(host, router.URL, priorActive);
      const selection = index === null ? Promise.resolve() : host.select(index);
      void selection.then(() => {
        if (focus && valid() && host.isConnected && revision === state.revision) restoreTabFocus(host, focus);
      }).catch(() => {
        if (valid()) options.console?.warn("Navigation bar route could not be applied.");
      }).finally(() => {
        if (revision === state.revision) state.projecting = false;
      });
    });
  }

  return createActionLibrary(options, kind, ({ host, sink, current, presentation }) => {
    const routeChanged = () => projectRoute(host as unknown as NavigationHost, current);
    const activations = new WeakMap<HTMLElement, Promise<unknown>>();
    let intent = 0;
    const click = (event: Event) => {
      if (!current() || !(event instanceof options.scope.MouseEvent)) return;
      const tab = directTab(host, event);
      const anchor = tab && anchorOf(tab);
      if (!tab || !anchor || !event.composedPath().includes(anchor)) return;

      const navigationAttribute = "data-enhance-nav";
      const optedOut = presentation()?.button.disableEnhancedNavigation || tab.hasAttribute(optOutAttribute) ||
        host.closest("[data-enhance-nav]")?.getAttribute(navigationAttribute) === "false";
      const activation = activations.get(tab);
      activations.delete(tab);
      const raw = anchor.getAttribute("href") ?? "";
      const href = enhancedButtonHref(raw, anchor.target, host.ownerDocument.baseURI, event, router.URL);
      if (!href || anchor.hasAttribute("download")) return;
      if (optedOut) {
        // Keep the anchor default and keep the ordinary click out of Blazor's
        // document router. Modified, external, and targeted clicks stay native.
        event.stopPropagation();
        return;
      }
      const navigate = router.getNavigate();
      if (!navigate) return;

      event.preventDefault();
      const request = ++intent;
      const instance = tab.getAttribute(instanceAttribute);
      // Deliver the existing Core commands before the router can retire this bar.
      void (activation ?? Promise.resolve("delivered")).then(result => {
        if (result === "delivered" && current() && request === intent && tab.parentElement === host &&
            tab.getAttribute(instanceAttribute) === instance && anchor.getAttribute("href") === raw) navigate(href);
      }).catch(() => {
        if (current()) options.console?.error("MdNavigationBar enhanced navigation failed.");
      });
    };
    const activate = (event: Event) => {
      if (!current()) return;
      const tab = directTab(host, event);
      if (!tab) return;
      const tabs = tabsOf(host);
      const index = tabs.indexOf(tab);
      const anchor = anchorOf(tab);
      if (anchor && (anchor.hasAttribute("download") || (anchor.target && anchor.target.toLowerCase() !== "_self"))) {
        // Core still sees the activation. Keep its temporary selection and the
        // repair out of the managed change callback for this document.
        const priorActive = tabs.find(item => item.matches("[active]")) ?? null;
        projectRoute(host as unknown as NavigationHost, current, { priorActive });
      }
      const key = tab.getAttribute(childKeyAttribute);
      const instance = tab.getAttribute(instanceAttribute);
      if (key && instance && index >= 0)
        activations.set(tab, Promise.resolve(sink.command("mdTabClick", { instance, detail: { index } }, key)));
    };
    const changed = (event: Event) => {
      if (!current() || event.target !== host || stateFor(host).projecting) return;
      const detail = (event as CustomEvent<{ index?: unknown; previousIndex?: unknown }>).detail;
      if (typeof detail?.index !== "number" || typeof detail.previousIndex !== "number") return;

      const change = Promise.resolve(sink.command("mdChange", { detail: { index: detail.index, previousIndex: detail.previousIndex } }));
      const tab = tabsOf(host)[detail.index];
      const pending = tab && activations.get(tab);
      if (tab && pending)
        activations.set(tab, Promise.all([pending, change]).then(results => results.every(result => result === "delivered") ? "delivered" : undefined));
    };
    host.addEventListener("click", click);
    host.addEventListener("mdTabClick", activate, true);
    host.addEventListener("mdChange", changed);
    options.scope.addEventListener("popstate", routeChanged);
    options.scope.addEventListener("hashchange", routeChanged);
    return () => {
      host.removeEventListener("click", click);
      host.removeEventListener("mdTabClick", activate, true);
      host.removeEventListener("mdChange", changed);
      options.scope.removeEventListener("popstate", routeChanged);
      options.scope.removeEventListener("hashchange", routeChanged);
      states.delete(host);
    };
  }, host => Boolean(host.shadowRoot?.querySelector("slot")) &&
    Array.from(host.children).every(child => child.hasAttribute("data-awc-motion-ready")),
  entries => {
    const children = readChildren(entries);
    return (host, signal) => {
      const state = stateFor(host);
      state.projecting = true;
      const active = (host.getRootNode() as Document | ShadowRoot).activeElement;
      const tabs = tabsOf(host);
      const index = tabs.findIndex(tab => tab === active);
      const focus = index >= 0 ? { tab: tabs[index], index } : undefined;
      const control = host.parentElement?.getAttribute("data-awc-id") ?? "";
      state.applyChildren(children.map(child => {
        if (child.attributes.has("id")) return child;
        const attributes = new Map(child.attributes);
        attributes.set("id", "awc-nav-" + control + "-" + encodeURIComponent(child.key));
        return { key: child.key, attributes };
      }));
      projectRoute(host as NavigationHost, () => !signal.aborted, { focus });
    };
  });
}
