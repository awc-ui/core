import { readAssetWaits } from "./head-config";
import { acquireInertGuard } from "./inert-guard";

type AppearanceWindow = Window & typeof globalThis;
type Phase = "pending" | "slow" | "degraded" | "loaded";
type Cancel = () => void;

const linkSelector = 'link[rel~="stylesheet"][data-awc-head-asset]';
const kinds = new Set(["tokens", "icon-font-rules", "pre-upgrade", "library"]);
const fontFamily = "Material Symbols Outlined";
const defaults = {
  appearanceSlow: "Still loading styles or icons",
  appearanceDegraded: "Some styles or icons could not load",
  retry: "Retry",
};

function readStrings(document: Document): typeof defaults {
  const content = document.querySelector('meta[name="awc-strings"]')?.getAttribute("content");
  if (!content || content.length > 4096) return defaults;
  try {
    const values = JSON.parse(content) as Record<string, unknown> | null;
    function text(key: keyof typeof defaults) {
      const value = values?.[key];
      return typeof value === "string" && value.trim() ? value : defaults[key];
    }
    return { appearanceSlow: text("appearanceSlow"), appearanceDegraded: text("appearanceDegraded"), retry: text("retry") };
  } catch {
    return defaults;
  }
}

function ready(shell: Element): string[] {
  return (shell.getAttribute("data-awc-ready") ?? "").split(/\s+/);
}

interface Stylesheet {
  link: HTMLLinkElement;
  kind: string;
  href: string;
  phase: Phase;
  media?: { original: string | null };
  cancel: Cancel;
  detach: Cancel;
}

interface FontWait {
  face: FontFace;
  phase: Phase;
  cancel: Cancel;
}

/** Observes managed head assets independently of the interactive channel. */
export function observeAppearanceAssets(scope: AppearanceWindow): Cancel {
  const { document } = scope;
  const sheets = new Map<HTMLLinkElement, Stylesheet>();
  const guarded = new Map<HTMLElement, { shell: HTMLElement; release: Cancel }>();
  const fonts = document.fonts;
  const strings = readStrings(document);
  let notice: HTMLElement | undefined;
  let font: FontWait | undefined;
  let fontSource: Stylesheet | undefined;
  let retryFace: FontFace | undefined;
  let retryNumber = 0;
  let disposed = false;
  let poll: number | undefined;
  let pollUntil = 0;
  let assetBase = document.baseURI;

  function bounded(slow: () => void, fail: () => void): Cancel {
    const { slowMs, failureMs } = readAssetWaits(document);
    const threshold = slowMs === undefined ? undefined : scope.setTimeout(slow, slowMs);
    const deadline = scope.setTimeout(fail, failureMs);
    return () => {
      if (threshold !== undefined) scope.clearTimeout(threshold);
      scope.clearTimeout(deadline);
    };
  }

  function fallbackMedia(sheet: Stylesheet): void {
    if (sheet.media || sheet.link.media === "not all") return;
    sheet.media = { original: sheet.link.getAttribute("media") };
    sheet.link.media = "not all";
  }

  function restoreMedia(sheet: Stylesheet): void {
    const media = sheet.media;
    sheet.media = undefined;
    if (!media || sheet.link.media !== "not all") return;
    if (media.original === null) sheet.link.removeAttribute("media");
    else sheet.link.media = media.original;
  }

  function addStylesheet(link: HTMLLinkElement, kind: string): void {
    const sheet: Stylesheet = {
      link, kind, href: link.href, phase: link.sheet ? "loaded" : "pending",
      cancel: () => {}, detach: () => {},
    };
    function finish(phase: "loaded" | "degraded") {
      if (link.href !== sheet.href) return;
      sheet.cancel();
      sheet.phase = phase;
      if (phase === "loaded") restoreMedia(sheet);
      render();
    }
    const load = () => finish("loaded");
    const error = () => finish("degraded");
    sheets.set(link, sheet);
    link.addEventListener("load", load);
    link.addEventListener("error", error);
    sheet.detach = () => {
      sheet.cancel();
      link.removeEventListener("load", load);
      link.removeEventListener("error", error);
    };
    if (sheet.phase === "pending") {
      sheet.cancel = bounded(() => {
        if (link.sheet) return load();
        sheet.phase = "slow";
        updateInputGuards(true);
        fallbackMedia(sheet);
        render();
      }, () => {
        if (link.sheet) return load();
        updateInputGuards(true);
        fallbackMedia(sheet);
        error();
      });
    }
  }

  function retryStylesheet(sheet: Stylesheet): void {
    const { link, kind } = sheet;
    const href = link.getAttribute("href");
    if (!href || !link.isConnected) return;
    sheet.detach();
    restoreMedia(sheet);
    link.removeAttribute("href");
    link.setAttribute("href", href);
    addStylesheet(link, kind);
    // A user retry loads alongside the current fallback frame.
    const retry = sheets.get(link);
    if (retry?.phase === "pending") fallbackMedia(retry);
  }

  function setFont(face: FontFace, retry = false): void {
    font?.cancel();
    const phase = face.status === "error" ? "degraded" : "pending";
    const state: FontWait = { face, phase, cancel: () => {} };
    font = state;
    function finish(result: "loaded" | "degraded") {
      if (disposed || font !== state) return;
      state.cancel();
      state.phase = result;
      if (result === "loaded" && retry) {
        if (retryFace) fonts.delete(retryFace);
        fonts.add(face);
        retryFace = face;
      }
      render();
    }
    if (phase === "pending") {
      state.cancel = bounded(() => {
        state.phase = "slow";
        render();
      }, () => {
        state.phase = "degraded";
        render();
      });
      void (retry ? face.load() : face.loaded).then(() => finish("loaded"), () => finish("degraded"));
    }
  }

  function syncFont(): void {
    if (!fonts || !fontSource) return;
    if (!font || (font.face !== retryFace && !fonts.has(font.face) && !retries.has(font.face))) {
      font?.cancel();
      font = undefined;
      for (const face of fonts) {
        if (face.family.replace(/^(['"])(.*)\1$/, "$2") !== fontFamily) continue;
        if (face.status === "loading" || face.status === "error") {
          setFont(face);
          break;
        }
      }
    }
    if (!font && fonts.status === "loading" && poll === undefined && scope.performance.now() < pollUntil) {
      poll = scope.setTimeout(() => {
        poll = undefined;
        syncFont();
        render();
      }, 80);
    }
  }

  const retries = new WeakSet<FontFace>();
  function retryFont(): void {
    const link = fontSource?.link;
    const url = link?.getAttribute("data-awc-font-src");
    if (!link || !url || fontSource?.phase !== "loaded" || !scope.FontFace || font?.phase !== "degraded") return;
    try {
      const rules = new scope.URL(link.href);
      const asset = new scope.URL(url, document.baseURI);
      const directory = rules.pathname.slice(0, rules.pathname.lastIndexOf("/") + 1);
      if (!/^https?:$/.test(asset.protocol) || asset.origin !== rules.origin ||
          asset.origin !== new scope.URL(document.baseURI).origin ||
          !asset.pathname.startsWith(directory + "fonts/") ||
          !/^material-symbols-outlined(?:\.[a-z0-9]+)?\.woff2$/i.test(asset.pathname.slice(directory.length + 6))) return;
      asset.searchParams.set("awc-font-retry", String(++retryNumber));
      const face = new scope.FontFace(fontFamily, "url(" + JSON.stringify(asset.href) + ') format("woff2")', {
        style: "normal", weight: "100 700", display: "swap",
      });
      retries.add(face);
      setFont(face, true);
    } catch {
      // The browser's existing fallback remains usable.
    }
  }

  function retry(): void {
    for (const sheet of sheets.values()) if (sheet.phase === "degraded") retryStylesheet(sheet);
    retryFont();
    render();
  }

  function hostedShells(): { shell: HTMLElement; host: HTMLElement }[] {
    const result: { shell: HTMLElement; host: HTMLElement }[] = [];
    for (const shell of document.querySelectorAll<HTMLElement>("awc-shell[data-awc-id][data-awc-kind]")) {
      const kind = shell.getAttribute("data-awc-kind");
      const host = Array.from(shell.children).find(child => child.localName === kind);
      if (host instanceof scope.HTMLElement) result.push({ shell, host });
    }
    return result;
  }

  function updateInputGuards(fallback: boolean, entries: ReturnType<typeof hostedShells> = hostedShells()): void {
    if (fallback) {
      for (const { shell, host } of entries) {
        const flags = ready(shell);
        // A pending readout has no exposed native editor. All other early
        // editors must be captured or attached before CSS can expose them.
        if (guarded.has(host) || host.hasAttribute("data-awc-browser-pending") ||
            flags.includes("capture-ready") || flags.includes("attached")) continue;
        guarded.set(host, { shell, release: acquireInertGuard(host) });
      }
    }
    for (const [host, guard] of guarded) {
      const shell = host.parentElement?.localName === "awc-shell" ? host.parentElement : guard.shell;
      const flags = ready(shell);
      if (host.isConnected && fallback && !flags.includes("capture-ready") && !flags.includes("attached") &&
          !host.hasAttribute("data-awc-browser-pending")) continue;
      guard.release();
      guarded.delete(host);
    }
  }

  function render(): void {
    if (disposed) return;
    let fallback = false;
    let degraded = font?.phase === "degraded";
    let slow = font?.phase === "slow";
    for (const sheet of sheets.values()) {
      if (sheet.phase === "degraded") degraded = fallback = true;
      if (sheet.media) fallback = true;
      if (sheet.phase === "slow") slow = true;
    }
    const phase = degraded ? "degraded" : slow ? "slow" : undefined;
    if (!fallback && !guarded.size && !phase && !notice) return;
    const entries = hostedShells();
    updateInputGuards(fallback, entries);
    const shell = entries.find(entry => !ready(entry.shell).includes("failed"))?.shell ?? entries[0]?.shell;
    if (!phase || !shell) {
      notice?.remove();
      notice = undefined;
      return;
    }
    if (!notice) {
      notice = document.createElement("div");
      const message = document.createElement("span");
      message.setAttribute("role", "status");
      const action = document.createElement("button");
      action.type = "button";
      action.textContent = strings.retry;
      action.addEventListener("click", retry);
      notice.append(message, action);
    }
    if (notice.parentElement !== shell) shell.append(notice);
    if (notice.getAttribute("data-awc-appearance") === phase) return;
    notice.setAttribute("data-awc-appearance", phase);
    const [message, action] = notice.children;
    message.textContent = phase === "slow" ? strings.appearanceSlow : strings.appearanceDegraded;
    (action as HTMLButtonElement).hidden = phase === "slow";
  }

  function restartedStylesheet(sheet: Stylesheet, records: readonly MutationRecord[]): boolean {
    const { link } = sheet;
    // A same-URL edit only loses its loaded state if the browser dropped the
    // old sheet. Ordinary attribute updates and cached reloads keep their state.
    if (sheet.phase !== "loaded" || link.sheet || link.disabled) return false;
    return records.some(record => {
      if (record.type === "attributes") {
        const name = record.attributeName;
        return record.target === link && (name === "href" || name === "rel") &&
          record.oldValue !== link.getAttribute(name);
      }
      for (const node of record.addedNodes) if (node.contains(link)) return true;
      return false;
    });
  }

  function reconcile(records: readonly MutationRecord[] = []): void {
    assetBase = document.baseURI;
    for (const sheet of sheets.values()) {
      if (sheet.link.isConnected && sheet.link.href === sheet.href &&
          sheet.link.getAttribute("data-awc-head-asset") === sheet.kind && sheet.link.matches(linkSelector) &&
          !restartedStylesheet(sheet, records)) continue;
      sheet.detach();
      restoreMedia(sheet);
      sheets.delete(sheet.link);
    }
    for (const link of document.querySelectorAll<HTMLLinkElement>(linkSelector)) {
      const kind = link.getAttribute("data-awc-head-asset");
      if (kind && kinds.has(kind) && link.getAttribute("href") && !sheets.has(link)) addStylesheet(link, kind);
    }
    const source = Array.from(sheets.values()).find(sheet => sheet.kind === "icon-font-rules");
    if (source !== fontSource) {
      font?.cancel();
      font = undefined;
      if (retryFace) fonts.delete(retryFace);
      retryFace = undefined;
      fontSource = source;
    }
    syncFont();
    render();
  }

  function fontsChanged(): void {
    pollUntil = scope.performance.now() + readAssetWaits(document).failureMs;
    syncFont();
    render();
  }

  const assetSelector = "base, link[data-awc-head-asset]";
  function includesAsset(node: Node): boolean {
    return node instanceof scope.Element &&
      (node.matches(assetSelector) || node.querySelector(assetSelector) !== null);
  }

  function affectsAssets(record: MutationRecord): boolean {
    if (record.type === "attributes") {
      const { target } = record;
      return target instanceof scope.HTMLBaseElement || (target instanceof scope.HTMLLinkElement &&
        (sheets.has(target) || target.hasAttribute("data-awc-head-asset")));
    }
    for (const node of record.addedNodes) if (includesAsset(node)) return true;
    for (const node of record.removedNodes) if (includesAsset(node)) return true;
    return false;
  }

  const observer = new scope.MutationObserver(records => {
    if (document.baseURI !== assetBase || records.some(affectsAssets)) reconcile(records);
    // Control mounts and readiness changes can move a notice or release an
    // input guard, without changing the configured stylesheets or font.
    else render();
  });
  observer.observe(document, {
    childList: true, subtree: true, attributes: true, attributeOldValue: true,
    attributeFilter: ["href", "rel", "data-awc-head-asset", "data-awc-font-src", "data-awc-ready", "data-awc-browser-pending"],
  });
  fonts?.addEventListener("loading", fontsChanged);
  fonts?.addEventListener("loadingdone", fontsChanged);
  fonts?.addEventListener("loadingerror", fontsChanged);
  reconcile();
  fontsChanged();

  return () => {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    fonts?.removeEventListener("loading", fontsChanged);
    fonts?.removeEventListener("loadingdone", fontsChanged);
    fonts?.removeEventListener("loadingerror", fontsChanged);
    if (poll !== undefined) scope.clearTimeout(poll);
    font?.cancel();
    if (retryFace) fonts.delete(retryFace);
    for (const sheet of sheets.values()) {
      sheet.detach();
      restoreMedia(sheet);
    }
    updateInputGuards(false);
    notice?.remove();
  };
}
