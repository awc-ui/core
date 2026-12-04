/** A Core-owned, imperative overlay with a distinct native exit boundary. */
export interface ShellOverlayHost extends HTMLElement {
  readonly open: boolean;
  show(): Promise<void>;
  close?(): Promise<void>;
  whenClosed(): Promise<void>;
}

interface OverlayHooks {
  readonly ceilingMs: number;
  /** Core may set inert on its host while closed. These hosts supply their consumer-inert decision. */
  isConsumerInert?: () => boolean;
  /** Supply a synchronous decision from the currently applied snapshot. */
  allowDismiss?: (event: Event) => boolean;
  /** Disable Shell restoration when Core already owns modal focus. */
  restoreFocus?: boolean;
  /** Some families use a different *cancelable* request event. */
  dismissEvent?: string;
  requestClose?: () => Promise<void>;
  onNativeClose?: (event: Event) => void;
  onClosed?: () => void;
  onFailure?: () => void;
}

interface Cycle {
  readonly trigger: HTMLElement | null;
  timer?: number;
  cancelOpen?: () => void;
  closing: boolean;
  nativeClose: boolean;
}

// A reconnect can retain its Core element. Reject openings during teardown and
// retire a host whose Core exit never acknowledges. Recovery then needs a new node.
const attached = new WeakSet<ShellOverlayHost>();
const retiring = new WeakSet<ShellOverlayHost>();

function focused(document: Document): HTMLElement | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  const view = document.defaultView;
  return view && active instanceof view.HTMLElement ? active : null;
}

function inside(element: Element, host: HTMLElement): boolean {
  for (let node: Node | null = element; node;) {
    if (node === host) return true;
    const root = node.getRootNode();
    node = node.parentNode ?? (root === node && "host" in root ? (root as ShadowRoot).host : null);
  }
  return false;
}

function restoreFocus(host: ShellOverlayHost, trigger: HTMLElement | null): void {
  if (!trigger?.isConnected || trigger.ownerDocument !== host.ownerDocument) return;
  const { ownerDocument: document } = host;
  const active = focused(document);
  if (!active || active === document.body || active === document.documentElement || inside(active, host)) {
    trigger.focus({ preventScroll: true });
  }
}

/** Bind after the shared action adapter hands off the script-owned Core host. */
export function bindShellOverlay(host: ShellOverlayHost, hooks: OverlayHooks) {
  const view = host.ownerDocument.defaultView;
  const shell = host.parentElement;
  const requestClose = hooks.requestClose ?? host.close?.bind(host);
  if (!view || shell?.localName !== "awc-shell" || shell.getAttribute("data-awc-mode") !== "shell" ||
      shell.getAttribute("data-awc-kind") !== host.localName || !host.isConnected || attached.has(host) ||
      typeof host.show !== "function" || typeof requestClose !== "function" || typeof host.whenClosed !== "function" ||
      !Number.isInteger(hooks.ceilingMs) || hooks.ceilingMs < 1 || hooks.ceilingMs > 2_147_483_647) {
    throw new TypeError("An overlay requires one connected Shell-owned Core host and a bounded lifetime.");
  }

  attached.add(host);
  const dismiss = hooks.dismissEvent ?? "mdCancel";
  let cycle: Cycle | undefined;
  let released = false;
  const owned = () => !released && host.isConnected && host.parentElement === shell &&
    shell.getAttribute("data-awc-kind") === host.localName && shell.getAttribute("data-awc-mode") === "shell";

  const isCurrent = (candidate: Cycle) => cycle === candidate && owned();
  function clearTimer(candidate: Cycle) {
    if (candidate.timer !== undefined) view!.clearTimeout(candidate.timer);
    candidate.timer = undefined;
  }

  function retire(candidate: Cycle) {
    clearTimer(candidate);
    candidate.cancelOpen?.();
    cycle = undefined;
  }

  function closeAbandoned() {
    retiring.add(host);
    // Keep a fence against a replacement lease on this same DOM object. Native
    // disconnection handles detached nodes; a hung exit never unblocks the fence.
    if (!host.isConnected) return;
    void (async () => {
      await requestClose!();
      await host.whenClosed();
      if (!host.open) retiring.delete(host);
    })().catch(() => { /* Core did not confirm exit. Keep this node retired. */ });
  }

  function fail(candidate: Cycle) {
    if (!isCurrent(candidate)) return;
    retire(candidate);
    closeAbandoned();
    hooks.onFailure?.();
  }

  function arm(candidate: Cycle) {
    clearTimer(candidate);
    candidate.timer = view!.setTimeout(() => fail(candidate), hooks.ceilingMs);
  }

  function beginClose(candidate: Cycle) {
    if (candidate.closing) return;
    candidate.closing = true;
    arm(candidate);
  }

  function onRequest(event: Event) {
    if (owned() && cycle && event.composedPath()[0] === host && event.cancelable &&
        !event.defaultPrevented && hooks.allowDismiss?.(event) === false) {
      event.preventDefault();
    }
  }

  function onNativeClose(event: Event) {
    const active = cycle;
    if (!active || !isCurrent(active) || event.composedPath()[0] !== host || active.nativeClose) return;
    active.nativeClose = true;
    beginClose(active);
    hooks.onNativeClose?.(event);
  }

  host.addEventListener(dismiss, onRequest);
  host.addEventListener("mdClose", onNativeClose);

  async function watchExit(candidate: Cycle) {
    await host.whenClosed();
    if (!isCurrent(candidate)) return;
    if (host.open) {
      fail(candidate);
      return;
    }
    retire(candidate);
    if (hooks.restoreFocus !== false) restoreFocus(host, candidate.trigger);
    if (owned()) hooks.onClosed?.();
  }

  return {
    async open(trigger: HTMLElement | null = focused(host.ownerDocument)): Promise<boolean> {
      if (!owned() || cycle || retiring.has(host) || host.open || shell.closest("[inert]") ||
          (hooks.isConsumerInert?.() ?? host.hasAttribute("inert"))) return false;
      const candidate: Cycle = {
        trigger: trigger && !inside(trigger, host) ? trigger : null,
        closing: false,
        nativeClose: false,
      };
      cycle = candidate;
      arm(candidate);
      try {
        const abandoned = new Promise<false>(resolve => { candidate.cancelOpen = () => resolve(false); });
        const shown = await Promise.race([host.show().then(() => true), abandoned]);
        candidate.cancelOpen = undefined;
        if (!shown || !isCurrent(candidate)) return false;
        if (!candidate.closing && host.open) clearTimer(candidate);
        void watchExit(candidate).catch(() => fail(candidate));
        return host.open && !candidate.closing;
      } catch {
        fail(candidate);
        return false;
      }
    },
    close(request = requestClose!): boolean {
      const active = cycle;
      if (!active || !isCurrent(active) || active.closing) return false;
      beginClose(active);
      try {
        void request().catch(() => fail(active));
      } catch {
        fail(active);
      }
      return true;
    },
    release(): void {
      if (released) return;
      released = true;
      attached.delete(host);
      host.removeEventListener(dismiss, onRequest);
      host.removeEventListener("mdClose", onNativeClose);
      if (cycle) {
        retire(cycle);
        closeAbandoned();
      }
    },
  };
}
