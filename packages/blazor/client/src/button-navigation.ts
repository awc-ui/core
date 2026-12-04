interface NavigationClick {
  readonly button: number;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly defaultPrevented: boolean;
}

/** Returns an absolute URL only when an ordinary same-tab activation falls within Blazor's base path. */
export function enhancedButtonHref(
  href: string,
  target: string,
  baseUri: string,
  click: NavigationClick,
  URLConstructor: typeof URL,
): string | undefined {
  if (!href || href.startsWith("#") || (target && target.toLowerCase() !== "_self") ||
      click.defaultPrevented || click.button !== 0 || click.altKey || click.ctrlKey || click.metaKey || click.shiftKey) return;

  try {
    const base = new URLConstructor(baseUri);
    const destination = new URLConstructor(href, base);
    if ((destination.protocol !== "http:" && destination.protocol !== "https:") ||
        destination.username || destination.password || destination.origin !== base.origin) return;
    const prefix = base.pathname.endsWith("/") ? base.pathname : base.pathname + "/";
    if (destination.pathname === prefix.slice(0, -1) || destination.pathname.startsWith(prefix)) {
      return destination.href;
    }
  } catch {
    // Core owns native sanitization and all other URL shapes.
  }
}

/** Reads the current URL for same-page fragments and active navigation links. */
export function currentNavigationPage(document: Document): string {
  return document.URL;
}

/** Honors the nearest Blazor opt-out around a managed navigation host. */
export function hasNativeNavigation(container: Element): boolean {
  const marker = "data-enhance-nav";
  return container.closest("[data-enhance-nav]")?.getAttribute(marker) === "false";
}
