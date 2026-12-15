import { createActionLibrary } from "./action-library";
import { readAssetFailureMs } from "./head-config";
import { showOverlayFailure } from "./overlay-recovery";
import type { LibraryOptions } from "./library";
import type { ChildEntry } from "./protocol/messages";
import type { ReconcileKind } from "./reconcile";

import { bindShellOverlay, type ShellOverlayHost } from "./shell-overlay";

function readState(entries: readonly ChildEntry[]) {
  const { open, revision, blockUserClose, text, actionLabel } = entries[0]?.data ?? {};
  if (entries.length !== 1 || entries[0].key !== "overlay-state" || typeof open !== "boolean" ||
      typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0 ||
      typeof blockUserClose !== "boolean" || typeof text !== "string" || typeof actionLabel !== "string") {
    throw new TypeError("Invalid overlay preview state");
  }
  return { open, revision, blockUserClose, text, actionLabel };
}

interface Mounted {
  text: HTMLParagraphElement;
  action: HTMLButtonElement;
  state: ReturnType<typeof readState>;
  applyOpen?: () => void;
}

const reasonsByTag: Record<string, ReadonlySet<string>> = {
  "awc-dialog": new Set(["escape", "scrim", "cancel", "close-button", "confirm"]),
  "awc-side-sheet": new Set(["escape", "scrim", "close-button"]),
  "awc-bottom-sheet": new Set(["escape", "scrim", "close-button", "drag"]),
};

export function createOverlayPreviewLibrary(
  options: LibraryOptions, kind: ReconcileKind,
) {
  const reasons = reasonsByTag[kind.tag];
  const mounted = new WeakMap<HTMLElement, Mounted>();
  const { CustomEvent } = options.scope;
  const output = options.console ?? globalThis.console;

  return createActionLibrary(options, kind, ({ host, sink, current, presentation }) => {
    const entry = mounted.get(host)!;
    let active = false;
    let closing = false;
    let nativeClosed = false;
    let failed = false;
    let releaseFailure: (() => void) | undefined;
    let openAttempt = 0;
    const isConsumerInert = () => presentation()?.attributes.has("inert") === true;
    const overlay = bindShellOverlay(host as unknown as ShellOverlayHost, {
      ceilingMs: readAssetFailureMs(host.ownerDocument),
      isConsumerInert,
      dismissEvent: "awc-overlay-close-request",
      restoreFocus: false,
      allowDismiss(event) {
        const reason: unknown = event instanceof CustomEvent ? event.detail?.reason : undefined;
        const { open, revision, blockUserClose } = entry.state;
        if (current() && open && !blockUserClose && typeof reason === "string" && reasons.has(reason)) {
          sink.command("overlayCloseRequest", { revision, reason });
        }
        // The current .NET snapshot owns open state.
        return false;
      },
      onNativeClose() { nativeClosed = true; },
      onClosed() {
        ++openAttempt;
        active = closing = false;
        if (!current()) return;
        if (nativeClosed && !entry.state.open) {
          sink.command("overlayClosed", { revision: entry.state.revision });
        }
        nativeClosed = false;
        applyOpen();
      },
      onFailure() {
        failed = true;
        if (!current()) return;
        output.error(kind.tag + " could not complete its overlay lifecycle.");
        releaseFailure = showOverlayFailure(host, options.scope);
      },
    });

    function applyOpen(): void {
      if (failed || !current()) return;
      if (entry.state.open && !isConsumerInert()) {
        if (!active) {
          active = true;
          const attempt = ++openAttempt;
          void overlay.open().then(shown => {
            if (attempt === openAttempt && !shown && !closing) active = false;
          });
        }
      } else if (active && !closing) {
        closing = overlay.close();
      }
    }

    const bodyAction = () => {
      if (current() && entry.state.open && entry.state.actionLabel) {
        sink.command("overlayBodyAction", { revision: entry.state.revision });
      }
    };

    entry.action.addEventListener("click", bodyAction);
    entry.applyOpen = applyOpen;
    applyOpen();
    return () => {
      entry.applyOpen = undefined;
      entry.action.removeEventListener("click", bodyAction);
      releaseFailure?.();
      overlay.release();
    };
  }, host => Boolean(host.shadowRoot?.querySelector("slot:not([name])")), entries => {
    const state = readState(entries);
    return host => {
      let entry = mounted.get(host);
      if (!entry) {
        const text = host.querySelector<HTMLParagraphElement>(":scope > p[data-awc-overlay-text]")
          ?? host.ownerDocument.createElement("p");
        const action = host.querySelector<HTMLButtonElement>(":scope > button[data-awc-overlay-action]")
          ?? host.ownerDocument.createElement("button");
        text.setAttribute("data-awc-overlay-text", "");
        action.setAttribute("data-awc-overlay-action", "");
        action.type = "button";
        if (text.parentElement !== host) host.append(text);
        if (action.parentElement !== host) host.append(action);
        entry = { text, action, state };
        mounted.set(host, entry);
      }
      entry.state = state;
      if (entry.text.textContent !== state.text) entry.text.textContent = state.text;
      if (entry.action.textContent !== state.actionLabel) entry.action.textContent = state.actionLabel;
      entry.action.hidden = !state.actionLabel;
      return entry.applyOpen ? () => entry.applyOpen?.() : undefined;
    };
  }, undefined, "afterHandoff", (host, name, args) => {
    if (name === "whenClosed" && args.length === 0) {
      return async () => {
        await (host as unknown as ShellOverlayHost).whenClosed();
        return null;
      };
    }
  });
}
