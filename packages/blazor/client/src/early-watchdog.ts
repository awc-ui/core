import { persistStartupDrafts } from "./draft-storage";
import { readAssetWaits } from "./head-config";
import type { OwnershipFeature, OwnershipWindow } from "./ownership";
import { isControlId } from "./protocol/codec";
import { clearStartupFailure, hasOwnedEmptyShellNotice, showStartupFailure, showStartupSlow } from "./startup-failure";

const interactiveShell = 'awc-shell[data-awc-attach]:is([data-awc-kind="awc-tabs"], [data-awc-kind="awc-breadcrumbs"], [data-awc-kind="awc-navigation-bar"], [data-awc-kind="awc-navigation-rail"], [data-awc-kind="awc-stepper"], [data-awc-kind="awc-app-bar"], [data-awc-kind="awc-table"], [data-awc-kind="awc-table-container"], [data-awc-kind="awc-area-chart"], [data-awc-kind="awc-bar-chart"], [data-awc-kind="awc-line-chart"], [data-awc-kind="awc-pie-chart"], [data-awc-kind="awc-sparkline"], [data-awc-kind="awc-dialog"], [data-awc-kind="awc-bottom-sheet"], [data-awc-kind="awc-side-sheet"], [data-awc-kind="awc-snackbar"], [data-awc-kind="awc-menu"], [data-awc-kind="awc-fab-menu"], [data-awc-kind="awc-tooltip"], [data-awc-kind="awc-text-field"], [data-awc-kind="awc-checkbox"], [data-awc-kind="awc-radio"], [data-awc-kind="awc-time-picker"], [data-awc-kind="awc-color-picker"], [data-awc-kind="awc-transfer-list"], [data-awc-kind="awc-avatar"], [data-awc-kind="awc-list"], [data-awc-kind="awc-organization-chart"], [data-awc-kind="awc-toolbar"], [data-awc-kind="awc-accordion"], [data-awc-kind="awc-card"], [data-awc-kind="awc-badge"], [data-awc-kind="awc-chip"], [data-awc-kind="awc-date-picker"], [data-awc-kind="awc-divider"], [data-awc-kind="awc-loading-indicator"], [data-awc-kind="awc-meter"], [data-awc-kind="awc-progress-indicator"], [data-awc-kind="awc-skeleton"], [data-awc-kind="awc-status-dot"], [data-awc-kind="awc-select"], [data-awc-kind="awc-autocomplete"], [data-awc-kind="awc-search"], [data-awc-kind="awc-otp-field"], [data-awc-kind="awc-rating"], [data-awc-kind="awc-number-field"], [data-awc-kind="awc-slider"], [data-awc-kind="awc-switch"], [data-awc-kind="awc-button"], [data-awc-kind="awc-fab"], [data-awc-kind="awc-icon-button"], [data-awc-kind="awc-split-button"], [data-awc-kind="awc-button-group"], [data-awc-kind="awc-segmented-button-set"], [data-awc-kind="awc-multi-select"])[data-awc-mode="shell"]';
const startupWatchdogKey = Symbol.for("awc.blazor.library-startup-watchdog.v1");

interface StartupState {
  registered: boolean;
  stop?: () => void;
}

function libraryStartupState(scope: OwnershipWindow): StartupState {
  const globals = scope as unknown as Record<symbol, StartupState | undefined>;
  const existing = globals[startupWatchdogKey];
  if (existing) return existing;
  const state: StartupState = { registered: false };
  Object.defineProperty(scope, startupWatchdogKey, { value: state });
  return state;
}

/** Signal from the compatible product bundle, independently of any control connection. */
export function markLibraryStartupRegistered(scope: OwnershipWindow): void {
  const state = libraryStartupState(scope);
  if (state.registered) return;
  state.registered = true;
  state.stop?.();
}

export const libraryStartupWatchdogFeature: OwnershipFeature = {
  name: "library-startup-watchdog",
  install({ window: scope, store }) {
    const state = libraryStartupState(scope);
    if (state.registered || state.stop) return;

    const failures = new Map<HTMLElement, { shell: HTMLElement; notice: HTMLElement }>();
    const slowNotices = new Map<HTMLElement, { shell: HTMLElement; notice: HTMLElement; clear: () => void }>();
    let expired = false;
    const reload = () => {
      persistStartupDrafts(scope, scope.document);
      scope.history.go(0);
    };

    function isInteractive(shell: HTMLElement) {
      return shell.localName === "awc-shell" &&
        (shell.hasAttribute("data-awc-restore") || shell.hasAttribute("data-awc-attach"));
    }

    function isEmptyInteractiveShell(shell: HTMLElement) {
      const empty = shell.childNodes.length === 0 || hasOwnedEmptyShellNotice(shell);
      return empty && shell.matches(interactiveShell) &&
        isControlId(shell.getAttribute("data-awc-id")) && isControlId(shell.getAttribute("data-awc-attach"));
    }

    function mark(target: HTMLElement, shell: HTMLElement) {
      const ready = (shell.getAttribute("data-awc-ready") ?? "").split(/\s+/);
      if (ready.includes("attached") || ready.includes("failed")) return;
      if (!expired) {
        if (!slowNotices.has(target)) {
          slowNotices.set(target, { shell, ...showStartupSlow(shell, target === shell) });
        }
        return;
      }
      const notice = showStartupFailure(target, reload);
      if (notice) failures.set(target, { shell, notice });
    }

    function clearSlow() {
      for (const { clear } of slowNotices.values()) clear();
      slowNotices.clear();
    }

    function showStatus() {
      if (state.registered) return;
      for (const [target, { shell, notice, clear }] of slowNotices) {
        const stillApplicable = target === shell
          ? isEmptyInteractiveShell(shell)
          : target.parentElement === shell && isInteractive(shell);
        if (target.isConnected && notice.parentElement === shell && stillApplicable) continue;
        clear();
        slowNotices.delete(target);
      }
      for (const [target, { shell, notice }] of failures) {
        const stillApplicable = target === shell
          ? notice.parentElement === shell && isEmptyInteractiveShell(shell)
          : target.parentElement === shell && notice.previousSibling === target && isInteractive(shell);
        if (target.isConnected && stillApplicable) continue;
        clearStartupFailure(target);
        failures.delete(target);
      }
      for (const id of store.controlIds()) {
        const host = store.host(id);
        if (!(host instanceof scope.HTMLElement) || !host.isConnected || failures.has(host)) continue;
        const shell = host.parentElement;
        if (shell && isInteractive(shell)) mark(host, shell);
      }
      for (const shell of scope.document.querySelectorAll<HTMLElement>(interactiveShell)) {
        if (shell instanceof store.shellConstructor && !failures.has(shell) && isEmptyInteractiveShell(shell)) {
          mark(shell, shell);
        }
      }
    }

    const observer = new scope.MutationObserver(showStatus);
    function observeStatus() {
      if (state.registered) return;
      // The same document can gain new Shells during streaming or enhanced navigation.
      observer.observe(scope.document, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["data-awc-restore", "data-awc-attach", "data-awc-id", "data-awc-kind", "data-awc-mode"],
      });
      showStatus();
    }

    const { failureMs, slowMs } = readAssetWaits(scope.document);
    const slow = slowMs === undefined ? undefined : scope.setTimeout(observeStatus, slowMs);
    const deadline = scope.setTimeout(() => {
      expired = true;
      clearSlow();
      observeStatus();
    }, failureMs);

    state.stop = () => {
      scope.clearTimeout(deadline);
      if (slow !== undefined) scope.clearTimeout(slow);
      observer.disconnect();
      clearSlow();
      for (const target of failures.keys()) clearStartupFailure(target);
      failures.clear();
      state.stop = undefined;
    };
  },
};
