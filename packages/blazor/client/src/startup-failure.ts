import { acquireInertGuard } from "./inert-guard";
import type { OwnershipWindow } from "./ownership";

const failureCleanupKey = Symbol.for("awc.blazor.startup-failure-cleanup.v1");
type FailureCleanup = () => void | (() => void);
type FailureTarget = HTMLElement & { [failureCleanupKey]?: FailureCleanup };

/** Shared across early/Library bundles; pending owners retire their own state. */
export function observeStartupFailure(target: FailureTarget, cleanup: FailureCleanup): () => void {
  target[failureCleanupKey] = cleanup;
  return () => { if (target[failureCleanupKey] === cleanup) delete target[failureCleanupKey]; };
}

const failedNotice = "data-awc-startup-failure";
const slowStateKey = Symbol.for("awc.blazor.slow-startup-state.v1");
const emptyShellNoticeKey = Symbol.for("awc.blazor.empty-shell-startup-failure.v1");

/** Recognizes the exact Shell-owned notice across separately bundled entries. */
export function hasOwnedEmptyShellNotice(shell: Element): boolean {
  if (shell.childNodes.length !== 1) return false;
  const child = shell.firstChild as unknown as Record<symbol, unknown>;
  return child[emptyShellNoticeKey] === shell;
}
const defaults = {
  slow: "Still loading",
  failed: "Could not load",
  retry: "Retry",
  unsavedInput: "Unsaved input",
  editTooLarge: "This edit is too large to save. Shorten the text and try again.",
  pending: "Pending",
  reloadWarning: "Retry reloads the page and may discard unsaved input.",
};
const failures = new WeakMap<HTMLElement, { shell?: HTMLElement; notice: HTMLElement; release: () => void }>();

// Document capture must precede Core's own action handlers. Weak membership
// keeps detached failed hosts collectible even if their owner never clears them.
const readableFailures = new WeakMap<Document, WeakSet<EventTarget>>();
function guardReadableFailure(target: HTMLElement): () => void {
  const document = target.ownerDocument;
  let targets = readableFailures.get(document);
  if (!targets) {
    targets = new WeakSet<EventTarget>();
    readableFailures.set(document, targets);
    const guarded = targets;
    const block = (event: Event) => {
      if (event.type === "keydown" && (event as KeyboardEvent).key === "Tab") return;
      if (!event.composedPath().some(node => guarded.has(node))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    for (const type of ["click", "pointerdown", "keydown"]) document.addEventListener(type, block, true);
  }
  targets.add(target);
  return () => { targets.delete(target); };
}

export function readStrings(document: Document): typeof defaults {
  const meta = document.querySelector('meta[name="awc-strings"]')?.getAttribute("content");
  if (!meta || meta.length > 4096) return defaults;
  try {
    const json: unknown = JSON.parse(meta);
    if (typeof json !== "object" || json === null) return defaults;
    const values = json as Record<string, unknown>;
    function text(key: keyof typeof defaults): string {
      const value = values[key];
      return typeof value === "string" && value.trim() ? value : defaults[key];
    }
    return {
      slow: text("slow"), failed: text("failed"), retry: text("retry"), unsavedInput: text("unsavedInput"),
      reloadWarning: text("reloadWarning"), pending: text("pending"), editTooLarge: text("editTooLarge"),
    };
  } catch {
    return defaults;
  }
}

function setReadiness(shell: HTMLElement, state: "failed" | "slow", active: boolean): void {
  const tokens = new Set((shell.getAttribute("data-awc-ready") ?? "").split(/\s+/).filter(Boolean));
  if (active && state === "failed") {
    tokens.delete("mounting");
    tokens.delete("attached");
  }
  if (active) tokens.add(state);
  else tokens.delete(state);
  if (tokens.size) shell.setAttribute("data-awc-ready", [...tokens].join(" "));
  else shell.removeAttribute("data-awc-ready");
}

/** Show a local failure outside the target's inert subtree. Non-Shell owners opt in explicitly. */
export function showStartupFailure(
  target: HTMLElement, reload: () => void, placement: "shell" | "beside-target" = "shell",
): HTMLElement | undefined {
  const emptyShell = placement === "shell" && target.localName === "awc-shell";
  const shell = placement === "shell" ? (emptyShell ? target : target.parentElement) : undefined;
  if (!target.isConnected || failures.has(target) || (placement === "shell" && shell?.localName !== "awc-shell")) return;
  if (shell) {
    const slow = shell as unknown as Record<symbol, SlowStatus | undefined>;
    if (emptyShell && shell.childNodes.length !== 0 &&
        (shell.childNodes.length !== 1 || shell.firstChild !== slow[slowStateKey]?.notice)) return;
    clearStartupSlow(shell, slow);
  }

  const recover = (target as FailureTarget)[failureCleanupKey]?.();
  const document = target.ownerDocument;
  const strings = readStrings(document);
  const notice = document.createElement("div");
  notice.setAttribute("role", "alert");
  notice.setAttribute(failedNotice, "");
  const message = document.createElement("span");
  message.textContent = strings.failed + ". " + strings.reloadWarning;
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = strings.retry;
  retry.addEventListener("click", reload);
  notice.append(message, retry);

  const releaseGuard = emptyShell ? undefined : target.hasAttribute("data-awc-catalog-readable")
    ? guardReadableFailure(target) : acquireInertGuard(target);
  failures.set(target, { shell: shell ?? undefined, notice, release() {
    retry.removeEventListener("click", reload);
    releaseGuard?.();
    recover?.();
  } });
  if (shell) setReadiness(shell, "failed", true);
  if (emptyShell && shell) {
    Object.defineProperty(notice, emptyShellNoticeKey, { value: shell });
    shell.append(notice);
  } else {
    target.after(notice);
  }
  return notice;
}

export function clearStartupFailure(target: HTMLElement): void {
  const failure = failures.get(target);
  if (!failure) return;
  failures.delete(target);
  failure.notice.remove();
  if (failure.shell) setReadiness(failure.shell, "failed", false);
  failure.release();
}

interface SlowStatus {
  notice: HTMLElement;
  users: number;
}

function clearStartupSlow(shell: HTMLElement, owner: Record<symbol, SlowStatus | undefined>): void {
  const status = owner[slowStateKey];
  if (!status) return;
  delete owner[slowStateKey];
  status.notice.remove();
  setReadiness(shell, "slow", false);
}

/** Shares one status while the Library and Core wait on the same Shell. */
export function showStartupSlow(shell: HTMLElement, visible: boolean): {
  notice: HTMLElement;
  clear: () => void;
} {
  const owner = shell as unknown as Record<symbol, SlowStatus | undefined>;
  let status = owner[slowStateKey];
  if (status?.notice.parentElement !== shell) {
    clearStartupSlow(shell, owner);
    const notice = shell.ownerDocument.createElement("span");
    notice.setAttribute("role", "status");
    notice.setAttribute("data-awc-startup-slow", "");
    if (shell.childNodes.length === 0) Object.defineProperty(notice, emptyShellNoticeKey, { value: shell });
    status = { notice, users: 0 };
    Object.defineProperty(shell, slowStateKey, { value: status, configurable: true });
    setReadiness(shell, "slow", true);
    shell.append(notice);
    notice.textContent = readStrings(shell.ownerDocument).slow;
  }
  const active = status;
  if (!visible) active.notice.className = "awc-startup-slow-assistive";
  active.users++;
  let cleared = false;
  return {
    notice: active.notice,
    clear() {
      if (cleared) return;
      cleared = true;
      if (--active.users === 0 && owner[slowStateKey] === active) clearStartupSlow(shell, owner);
    },
  };
}

/** Keeps the Core marker scoped to this host's bounded startup wait. */
export function waitForCoreSlow(scope: OwnershipWindow, host: HTMLElement, slowMs: number | undefined): () => void {
  if (slowMs === undefined) return () => {};
  let clear: (() => void) | undefined;
  const timer = scope.setTimeout(() => {
    const shell = host.parentElement;
    if (!host.isConnected || shell?.localName !== "awc-shell") return;
    const ready = (shell.getAttribute("data-awc-ready") ?? "").split(/\s+/);
    if (ready.includes("attached") || ready.includes("failed")) return;
    clear = showStartupSlow(shell, false).clear;
  }, slowMs);
  return () => {
    scope.clearTimeout(timer);
    clear?.();
  };
}
