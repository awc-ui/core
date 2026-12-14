import { createActionLibrary } from "./action-library";
import { readAssetFailureMs } from "./head-config";
import { showOverlayFailure } from "./overlay-recovery";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";
import { bindShellOverlay, type ShellOverlayHost } from "./shell-overlay";

type CloseReason = "auto" | "action" | "close";

interface SnackbarHost extends ShellOverlayHost {
  action: string;
  closeable: boolean;
  dismissLabel: string;
  message: string;
  politeness: string;
  hide(reason?: CloseReason): Promise<void>;
}

function isCloseReason(value: unknown): value is CloseReason {
  return value === "auto" || value === "action" || value === "close";
}

export function createSnackbarLibrary(options: LibraryOptions, kind: ReconcileKind) {
  const sessions = new WeakMap<HTMLElement, ReturnType<typeof bindShellOverlay>>();
  return createActionLibrary(options, kind, ({ host, sink, current }) => {
    const snackbar = host as unknown as SnackbarHost;
    let releaseFailure: (() => void) | undefined;
    const nativeEvent = (event: Event) => current() && host.isConnected &&
      event.composedPath()[0] === host && event instanceof options.scope.CustomEvent;

    const session = bindShellOverlay(snackbar, {
      ceilingMs: readAssetFailureMs(host.ownerDocument),
      requestClose: () => snackbar.hide(),
      onNativeClose(event) {
        if (!nativeEvent(event)) return;
        const reason: unknown = (event as CustomEvent<{ reason?: unknown }>).detail?.reason;
        if (isCloseReason(reason)) void sink.command("mdClose", { reason });
      },
      onClosed() {
        if (current()) void sink.command("closed", {});
      },
      onFailure() {
        if (current()) releaseFailure = showOverlayFailure(host, options.scope);
      },
    });
    sessions.set(host, session);
    const opened = (event: Event) => {
      if (nativeEvent(event) && snackbar.open) void sink.command("mdOpen", {});
    };
    const acted = (event: Event) => {
      if (nativeEvent(event) && snackbar.open) void sink.command("mdAction", {});
    };
    host.addEventListener("mdOpen", opened);
    host.addEventListener("mdAction", acted);
    return () => {
      host.removeEventListener("mdOpen", opened);
      host.removeEventListener("mdAction", acted);
      releaseFailure?.();
      session.release();
      if (sessions.get(host) === session) sessions.delete(host);
    };
  }, host => {
    const snackbar = host as unknown as SnackbarHost;
    const root = host.shadowRoot;
    const announcement = root?.querySelector(".md-snackbar__announcement");
    const action = root?.querySelector('[part="actions"] awc-button');
    const close = root?.querySelector('[part="close"] awc-icon-button');
    return !snackbar.open && typeof snackbar.whenClosed === "function" &&
      announcement?.getAttribute("aria-live") === snackbar.politeness &&
      announcement.getAttribute("role") === (snackbar.politeness === "assertive" ? "alert" : "status") &&
      root?.querySelector('[part="message"]')?.textContent === snackbar.message &&
      (!snackbar.action ? !action : action?.hasAttribute("data-awc-motion-ready") === true &&
        action.textContent === snackbar.action) &&
      (!snackbar.closeable ? !close : close?.hasAttribute("data-awc-motion-ready") === true &&
        close.getAttribute("aria-label") === snackbar.dismissLabel);
  }, undefined, undefined, "afterHandoff", (host, name, args) => {
    if (name === "show" && args.length === 0) return async () => await sessions.get(host)?.open() ?? false;
    const [reason] = args;
    if (name === "hide" && args.length === 1 && isCloseReason(reason)) {
      return async () => sessions.get(host)?.close(() => (host as SnackbarHost).hide(reason)) ?? false;
    }
  });
}
