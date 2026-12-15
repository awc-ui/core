import { prepareCatalogProperties } from "./catalog-properties";
import { applyWithoutInteractionMotion, restoreInteractionMarkers } from "@awc-ui/core/interaction-motion";
import { createDraftCapture, type Editor, type TextFieldDraft } from "./draft-capture";
import { acquireInertGuard } from "./inert-guard";
import type { OwnershipFeature, OwnershipWindow } from "./ownership";
import { persistStartupDrafts } from "./draft-storage";
import { observeStartupFailure, readStrings, showStartupFailure } from "./startup-failure";

/** Private SSR markers. Consumer-authored inertness is never represented by this token. */
export const catalogPending = "data-awc-catalog-pending";
export const catalogInert = "awc-catalog";
const statusAttribute = "data-awc-catalog-status";
const key = Symbol.for("awc.blazor.catalog-startup.v1");
const editors = new Set(["awc-search", "awc-autocomplete", "awc-number-field", "awc-date-picker", "awc-otp-field"]);

type Field = HTMLElement & { value: string; inputValue: string };
function owner(source: HTMLElement): HTMLElement | undefined {
  for (let node: HTMLElement | undefined = source; node;) {
    const parent: HTMLElement | null = node.parentElement;
    if (parent?.localName === "awc-shell" && parent.getAttribute("data-awc-kind") === node.localName) return node;
    node = parent ?? (node.getRootNode() as ShadowRoot).host as HTMLElement | undefined;
  }
}
function nativeEditors(host: HTMLElement): Editor[] {
  const root = host.shadowRoot;
  if (!root) return [];
  if (host.localName === "awc-otp-field") return Array.from(root.querySelectorAll<HTMLInputElement>('input[part~="cell"]'));
  if (host.localName === "awc-search") return Array.from(root.querySelectorAll<HTMLInputElement>('input[part~="input"]'));
  const field = root.querySelector('awc-text-field[part~="field"]');
  return Array.from(field?.shadowRoot?.querySelectorAll<Editor>('input[part~="input"],textarea[part~="input"]') ?? []);
}
function active(host: HTMLElement): boolean {
  const shell = host.parentElement;
  return editors.has(host.localName) && host.hasAttribute(catalogPending) && !installed(host)?.restoring.has(host) &&
    shell?.localName === "awc-shell" && shell.getAttribute("data-awc-kind") === host.localName &&
    !(shell.getAttribute("data-awc-ready") ?? "").split(/\s+/).some(token => token === "attached" || token === "failed" || token === "capture-ready");
}
function editor(host: HTMLElement): Editor | undefined {
  const inputs = nativeEditors(host);
  return inputs.find(input => (input.getRootNode() as ShadowRoot).activeElement === input) ?? inputs[0];
}
function text(host: HTMLElement): string { return nativeEditors(host).map(input => input.value).join(""); }

interface Pending {
  release(): void;
  readonly observer: MutationObserver;
  resume(): void;
  suspend(): void;
  readonly notice: Element;
  unobserveFailure(): void;
}
interface Startup {
  readonly capture: ReturnType<typeof createDraftCapture>;
  readonly pending: WeakMap<HTMLElement, Pending>;
  readonly restoring: WeakSet<HTMLElement>;
  readonly failed: WeakSet<HTMLElement>;
  readonly otpDrafts: WeakMap<HTMLElement, { text: string; value: string }>;
}
function installed(host: HTMLElement): Startup | undefined {
  return (host.ownerDocument.defaultView as unknown as Record<symbol, Startup | undefined> | null)?.[key];
}
function state(scope: OwnershipWindow): Startup {
  const globals = scope as unknown as Record<symbol, Startup | undefined>;
  if (globals[key]) return globals[key]!;
  const capture = createDraftCapture(scope.document, {
    selector: `awc-shell > [${catalogPending}]`, seedOnce: true, active, owner, editor,
    text: host => text(host),
    baseline: host => nativeEditors(host).map(input => input.defaultValue).join(""),
    editorIndex: (host, input) => nativeEditors(host).indexOf(input),
    editorValues: host => host.localName === "awc-otp-field" ? nativeEditors(host).map(input => input.value) : undefined,
    committedValue(event, host) {
      if (event.type !== "mdChange" || event.composedPath()[0] !== host ||
          !["awc-number-field", "awc-date-picker"].includes(host.localName)) return;
      const value = (event as CustomEvent<{ value?: unknown }>).detail?.value;
      if (typeof value === "string" || value === null || (typeof value === "number" && Number.isFinite(value))) return value;
    },
    eventText(event, host) {
      if (event.type !== "mdInput" && event.type !== "mdChange") return;
      // A blur/rehome notification cannot complete or replace native composition.
      // Its raw text is recorded by the native composition/input lifecycle instead.
      if (capture.read(host)?.composing) return;
      if (event.type === "mdChange" && !["awc-number-field", "awc-date-picker"].includes(host.localName)) return;
      const source = event.composedPath()[0] as HTMLElement;
      const detail: unknown = (event as CustomEvent).detail;
      if (typeof detail === "string" && (source === host || source.localName === "awc-text-field")) return detail;
      // Number/date details are committed values, not the literal native draft.
      if (source === host) return text(host);
    },
  });
  const result = { capture, pending: new WeakMap<HTMLElement, Pending>(),
    restoring: new WeakSet<HTMLElement>(), failed: new WeakSet<HTMLElement>(),
    otpDrafts: new WeakMap<HTMLElement, { text: string; value: string }>() };
  Object.defineProperty(scope, key, { value: result });
  // Editors accept native text only. Early button/menu/submit commands have no safe replay.
  const blockCommand = (event: Event) => {
    const source = event.composedPath()[0] as HTMLElement | undefined;
    const host = source && owner(source);
    if (!host?.hasAttribute(catalogPending)) return;
    // Tab moves focus; it never activates a pending control. This includes
    // Shift+Tab from trailing buttons inside an otherwise editable host.
    if (event.type === "keydown" && (event as KeyboardEvent).key === "Tab") return;
    const input = nativeEditors(host).includes(source as Editor);
    if (event.type === "input") {
      // A pending OTP candidate can contain several characters in one cell.
      // Let the browser finish composition before Core distributes the code;
      // the final native input reaches Core normally, with no replay.
      if (host.localName === "awc-otp-field" && input && event.isTrusted && (event as InputEvent).isComposing) {
        event.stopImmediatePropagation();
      }
      return;
    }
    const keyboard = event as KeyboardEvent;
    const typing = event.type === "keydown" && input && (keyboard.isComposing || keyboard.keyCode === 229 ||
      !["Enter", "ArrowUp", "ArrowDown", "PageUp", "PageDown"].includes(keyboard.key));
    if (input && (event.type !== "keydown" || typing)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const type of ["click", "pointerdown", "keydown", "input"]) scope.document.addEventListener(type, blockCommand, true);
  return result;
}

/** Seed before loading Core. Also called for streamed/re-homed SSR hosts. */
export function prepareCatalogStartup(scope: OwnershipWindow, host: HTMLElement): boolean {
  if (installed(host)?.failed.has(host)) return false;
  if (!host.hasAttribute(catalogPending)) return true;
  if (host.parentElement?.getAttribute("data-awc-ready")?.split(/\s+/).includes("failed")) return false;
  const startup = state(scope);
  startup.capture.seed(host);
  const prior = startup.pending.get(host);
  if (prior) {
    try { prepareCatalogProperties(host.parentElement ?? host); }
    catch (error) {
      startup.failed.add(host);
      prior.suspend();
      showStartupFailure(host, () => { persistStartupDrafts(scope, scope.document); scope.history.go(0); });
      scope.console.error(error);
      return false;
    }
    prior.resume();
    return true;
  }

  // Adopt only the explicit SSR temporary-inert token, never consumer inert="".
  const readable = host.hasAttribute("data-awc-catalog-readable");
  if (readable && host.getAttribute("inert") === catalogInert) {
    host.removeAttribute("inert");
    if (host.inert) host.inert = false;
  }
  const release = readable ? () => {} : acquireInertGuard(host, host.getAttribute("inert") === catalogInert);
  const shell = host.parentElement;
  if (shell?.localName !== "awc-shell") { release(); return false; }
  let notice = Array.from(shell.children).find(child => child.hasAttribute(statusAttribute));
  if (!notice) {
    notice = scope.document.createElement("span");
    notice.setAttribute(statusAttribute, "");
    notice.setAttribute("role", "status");
    shell.append(notice);
  }
  notice.textContent = readStrings(scope.document).slow;
  shell.setAttribute("aria-busy", "true");
  let roots = new WeakSet<Node>();
  const observer = new scope.MutationObserver(refresh);
  startup.pending.set(host, { release, observer, notice, resume: refresh,
    unobserveFailure: observeStartupFailure(host, () => {
      // Invalid properties set the terminal flag before showing their failure.
      // A watchdog timeout may instead clear when the compatible Library arrives.
      const terminal = startup.failed.has(host);
      const draft = startup.capture.read(host);
      retirePending(scope, host);
      if (!terminal) return () => {
        if (!host.isConnected || !host.hasAttribute(catalogPending)) return;
        startup.capture.rearm(host, draft);
        prepareCatalogStartup(scope, host);
      };
    }),
    suspend() { observer.disconnect(); roots = new WeakSet<Node>(); } });
  function refresh() {
    const pending = startup.pending.get(host);
    if (!pending) return;
    if (!host.isConnected || !host.hasAttribute(catalogPending)) { pending.observer.disconnect(); return; }
    // Ownership retains the Core host across Blazor's shell replacement. The
    // pending notice and busy state belong to its current shell as well.
    const currentShell = host.parentElement;
    if (currentShell?.localName === "awc-shell") {
      if (currentShell.getAttribute("aria-busy") !== "true") currentShell.setAttribute("aria-busy", "true");
      if (pending.notice.parentElement !== currentShell) currentShell.append(pending.notice);
    }
    for (const root of [host, host.shadowRoot, ...nativeEditors(host).map(input => input.getRootNode())]) {
      if (!root || roots.has(root)) continue;
      roots.add(root);
      observer.observe(root, { subtree: true, childList: true, attributes: true,
        attributeFilter: ["class", "data-awc-motion-ready"] });
    }
    startup.capture.seed(host);
    const draft = startup.capture.read(host);
    if (draft && active(host)) restoreCatalogDraft(host, draft);
  }
  try {
    prepareCatalogProperties(shell);
  } catch (error) {
    startup.failed.add(host);
    observer.disconnect();
    showStartupFailure(host, () => { persistStartupDrafts(scope, scope.document); scope.history.go(0); });
    scope.console.error(error);
    return false;
  }
  refresh();
  // Capture is installed. Commands remain guarded; marked content stays readable.
  if (editors.has(host.localName)) release();
  return true;
}

/** Native SSR editing remains available even before the first dirty draft. */
export function capturesCatalogDraft(host: HTMLElement): boolean {
  return !!installed(host) && active(host) && nativeEditors(host).length > 0;
}

export function readCatalogDraft(scope: object, host: HTMLElement): TextFieldDraft | undefined {
  if (!active(host)) return;
  const capture = (scope as Record<symbol, Startup | undefined>)[key]?.capture;
  capture?.seed(host);
  return capture?.read(host);
}

export function hasNativeCatalogDraft(host: HTMLElement, draft: TextFieldDraft): boolean {
  const inputs = nativeEditors(host);
  return inputs.length > 0 && inputs.every((input, index) => input.value ===
    (host.localName === "awc-otp-field" ? (draft.composing && draft.editorValues ? draft.editorValues[index] ?? "" : draft.text.charAt(index)) : draft.text));
}

/** Restore raw native text; number/date keep their uncommitted formatting and invalid drafts. */
export function restoreCatalogDraft(host: HTMLElement, draft: TextFieldDraft, coreReady = false): void {
  const inputs = nativeEditors(host);
  if (!inputs.length) return;
  const loaded = coreReady || restoreInteractionMarkers(host);
  const field = host.shadowRoot?.querySelector<Field>('awc-text-field[part~="field"]');
  const otp = host.localName === "awc-otp-field";
  const normalized = loaded && otp && !draft.composing ? installed(host)?.otpDrafts.get(host) : undefined;
  let value = normalized?.text === draft.text ? normalized.value : draft.text;
  const valueHost = host.localName === "awc-search" || otp;
  const draftMarker = host.localName === "awc-number-field" ? "data-awc-number-draft" : "data-awc-date-draft";
  const rawCells = otp && draft.composing ? draft.editorValues : undefined;
  const cellValue = (index: number) => rawCells ? rawCells[index] ?? "" : otp ? value.charAt(index) : draft.text;
  const needsNative = inputs.some((input, index) => input.value !== cellValue(index));
  const needsCore = loaded && !(otp && draft.composing) && (!draft.composing || needsNative) && (valueHost ? (host as Field).value !== value
    : field?.value !== draft.text || (host.localName === "awc-autocomplete"
      ? (host as Field).inputValue !== draft.text : !host.hasAttribute(draftMarker)));
  if (!needsNative && !needsCore) {
    if (rawCells) restoreCatalogDraftSelection(host, draft);
    return;
  }
  // Reconciliation after Core-first upgrade must use the same motion fence as attachment.
  if (!coreReady && loaded && applyWithoutInteractionMotion(host, () => restoreCatalogDraft(host, draft, true))) return;
  const restoring = installed(host)?.restoring;
  restoring?.add(host);
  try {
    if (loaded && !(otp && draft.composing) && (!draft.composing || needsNative)) {
      if (host.localName === "awc-search" || host.localName === "awc-otp-field") {
        if ((host as Field).value !== value) (host as Field).value = value;
        if (otp && !draft.composing) {
          // Remember Core's projection separately: the captured raw text/selection
          // must survive IME, but must not overwrite normalized cells on each render.
          value = (host as Field).value;
          installed(host)?.otpDrafts.set(host, { text: draft.text, value });
        }
      } else {
        if (host.localName === "awc-autocomplete" && (host as Field).inputValue !== draft.text) (host as Field).inputValue = draft.text;
        if (field && (!draft.composing || inputs[0].value !== draft.text) && field.value !== draft.text) field.value = draft.text;
        if (field && host.localName !== "awc-autocomplete" && !host.hasAttribute(draftMarker)) {
          const Event = host.ownerDocument.defaultView!.CustomEvent;
          field.dispatchEvent(new Event("mdInput", { detail: draft.text, bubbles: true, composed: true }));
        }
      }
    }
    inputs.forEach((input, index) => {
      const cell = cellValue(index);
      if (input.value !== cell) input.value = cell;
    });
    restoreCatalogDraftSelection(host, draft);
  } finally { restoring?.delete(host); }
}

/** Rehoming can blur the editor and collapse its range without ending the draft. */
export function restoreCatalogDraftSelection(host: HTMLElement, draft: TextFieldDraft): void {
  const selected = nativeEditors(host)[draft.editorIndex ?? 0];
  const range = draft.selection;
  const text = host.localName === "awc-otp-field"
    ? (draft.composing && draft.editorValues ? draft.editorValues[draft.editorIndex ?? 0] ?? "" : draft.text.charAt(draft.editorIndex ?? 0))
    : draft.text;
  if (selected && range && selected.value === text &&
      (selected.selectionStart !== range.start || selected.selectionEnd !== range.end || selected.selectionDirection !== range.direction)) {
    // setSelectionRange does not focus an editor or replay an interaction.
    selected.setSelectionRange(range.start, range.end, range.direction);
  }
}

export function forgetCatalogDraft(scope: object, host: HTMLElement): void {
  installed(host)?.otpDrafts.delete(host);
  (scope as Record<symbol, Startup | undefined>)[key]?.capture.forget(host);
}

function retirePending(scope: OwnershipWindow, host: HTMLElement): void {
  const startup = (scope as unknown as Record<symbol, Startup | undefined>)[key];
  const pending = startup?.pending.get(host);
  if (!pending) return;
  pending.observer.disconnect();
  pending.unobserveFailure();
  pending.release();
  const shell = host.parentElement;
  if (shell?.getAttribute("aria-busy") === "true") shell.removeAttribute("aria-busy");
  pending.notice.remove();
  startup!.capture.forget(host);
  startup!.otpDrafts.delete(host);
  startup!.pending.delete(host);
}

/** Called only once the adapter has installed listeners and validated its rendered snapshot. */
export function completeCatalogStartup(scope: OwnershipWindow, host: HTMLElement): void {
  retirePending(scope, host);
  host.removeAttribute(catalogPending);
}

export const catalogStartupFeature: OwnershipFeature = {
  name: "catalog-startup",
  install({ window: scope }) {
    state(scope);
    const scan = (root: ParentNode) => {
      for (const host of root.querySelectorAll<HTMLElement>(`awc-shell > [${catalogPending}]`)) prepareCatalogStartup(scope, host);
    };
    scan(scope.document);
    new scope.MutationObserver(records => {
      for (const record of records) {
        for (const node of record.removedNodes) {
          if (!(node instanceof scope.HTMLElement) || node.isConnected) continue;
          for (const host of [node, ...node.querySelectorAll<HTMLElement>(`[${catalogPending}]`)]) {
            state(scope).pending.get(host)?.suspend();
          }
        }
        for (const node of record.addedNodes) {
          if (node instanceof scope.HTMLElement) {
            if (node.hasAttribute(catalogPending)) prepareCatalogStartup(scope, node);
            scan(node);
          }
        }
      }
    }).observe(scope.document, { subtree: true, childList: true });
  },
};
