import { createActionLibrary } from "./action-library";
import type { ButtonNavigation } from "./button-library";
import { enhancedButtonHref, hasNativeNavigation } from "./button-navigation";
import { childKeyAttribute, createKeyedChildren } from "./keyed-children";
import type { LibraryOptions } from "./library";
import type { ChildEntry } from "./protocol/messages";
import type { ReconcileKind } from "./reconcile";

const tag = "awc-navigation-rail-tab";
const tabText = { label: "label", icon: "icon", href: "href", target: "target", badgeValue: "badge-value" } as const;
const attributes = [childKeyAttribute, "value", ...Object.values(tabText), "density", "disabled", "badge"];
type Rail = HTMLElement & { activeIndex: number };

function readTabs(entries: readonly ChildEntry[]) {
  return entries.map(({ key, data }) => {
    const { density, badge, disabled, disableEnhancedNavigation, active } = data;
    if (typeof density !== "number" || !Number.isInteger(density) ||
        typeof badge !== "boolean" || typeof disabled !== "boolean" ||
        typeof disableEnhancedNavigation !== "boolean" || typeof active !== "boolean") {
      throw new TypeError("Invalid MdNavigationRailTab state");
    }
    const attributes = new Map<string, string>([[childKeyAttribute, key], ["value", key], ["density", String(density)]]);
    for (const [property, name] of Object.entries(tabText)) {
      const value = data[property];
      if (typeof value !== "string") throw new TypeError("Invalid MdNavigationRailTab text");
      // An empty attribute keeps Stencil's string props empty on later updates.
      attributes.set(name, value);
    }
    if (badge) attributes.set("badge", "");
    if (disabled) attributes.set("disabled", "");
    return { key, attributes, disabled, link: Boolean(data.href), disableEnhancedNavigation, active };
  });
}

function updateActive(host: Rail, index: number) {
  if (host.activeIndex !== index) host.activeIndex = index;
}

export function createNavigationRailLibrary(options: LibraryOptions, kind: ReconcileKind, router: ButtonNavigation) {
  const { scope } = options;
  const states = new WeakMap<HTMLElement, {
    apply: ReturnType<typeof createKeyedChildren>;
    tabs: ReturnType<typeof readTabs>;
    activeIndex: number;
  }>();
  const seen = new WeakSet<Event>();

  return createActionLibrary(options, kind, ({ host, sink, current }) => {
    const rail = host as typeof host & Rail;
    const onTabChange = (event: Event) => {
      if (!current() || !rail.isConnected || event.target !== rail || seen.has(event) ||
          !(event instanceof scope.CustomEvent)) return;
      const { index, value } = event.detail ?? {};
      if (!Number.isInteger(index) || index !== rail.activeIndex) return;
      const tab = states.get(rail)?.tabs[index];
      if (!tab || tab.disabled || tab.key !== value) return;
      seen.add(event);
      sink.command("mdTabChange", { detail: { index } }, tab.key);
      if (tab.link) {
        // A keyboard or pointer activation can open another context or be
        // cancelled. The route snapshot owns persistent link selection.
        scope.queueMicrotask(() => {
          const state = states.get(rail);
          if (current() && state?.tabs[index] === tab && rail.activeIndex === index) {
            updateActive(rail, state.activeIndex);
          }
        });
      }
    };
    const onClick = (event: Event) => {
      if (!current() || !rail.isConnected || !(event instanceof scope.MouseEvent) || event.defaultPrevented) return;
      const path = event.composedPath();
      const element = Array.from(rail.children).find(child => path.includes(child));
      const key = element?.getAttribute(childKeyAttribute);
      const tab = states.get(rail)?.tabs.find(candidate => candidate.key === key);
      if (!tab || tab.disabled) return;
      const anchor = element?.shadowRoot?.querySelector<HTMLAnchorElement>('a[part~="anchor"]');
      if (!anchor || !path.includes(anchor)) return;
      const url = enhancedButtonHref(anchor.getAttribute("href") ?? "", anchor.target,
        rail.ownerDocument.baseURI, event, router.URL);
      if (!url) return;
      if (tab.disableEnhancedNavigation || hasNativeNavigation(rail)) {
        // Blazor also listens on the document. Bypass that listener while
        // allowing the anchor's own default action.
        event.stopPropagation();
        return;
      }
      const navigate = router.getNavigate();
      if (navigate) {
        event.preventDefault();
        navigate(url);
      }
    };
    rail.addEventListener("mdTabChange", onTabChange);
    rail.addEventListener("click", onClick);
    return () => {
      rail.removeEventListener("mdTabChange", onTabChange);
      rail.removeEventListener("click", onClick);
    };
  }, host => Boolean(host.shadowRoot?.querySelector("slot:not([name])")) &&
    Array.from(host.children).every(child => child.hasAttribute("data-awc-motion-ready")),
  entries => {
    const tabs = readTabs(entries);
    const activeIndex = tabs.findIndex(tab => tab.active && !tab.disabled);
    return host => {
      const focused = Array.from(host.children).find(child => child.matches(":focus-within"));
      const apply = states.get(host)?.apply ??
        createKeyedChildren(host, tag, attributes, () => {}, { preserveExisting: true });
      states.set(host, { apply, tabs, activeIndex });
      apply(tabs);
      updateActive(host as Rail, activeIndex);
      if (focused && focused.parentElement === host && !focused.matches(":focus-within") &&
          !focused.matches("[disabled]")) {
        (focused as HTMLElement).focus({ preventScroll: true });
      }
    };
  });
}
