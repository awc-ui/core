import { createActionLibrary } from "./action-library";
import { applyButtonGroupMembers, readButtonGroupMembers, type MemberElement } from "./button-group-library";
import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import { childKeyAttribute } from "./keyed-children";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";

async function restoreToolbarFocus(
  host: HTMLElement,
  original: MemberElement | undefined,
  clock: Parameters<typeof waitForReadoutHandoff>[0],
  signal: AbortSignal,
): Promise<void> {
  if (!original || (!original.disabled && original.matches(":focus-within"))) return;

  const key = original.getAttribute(childKeyAttribute);
  const document = host.ownerDocument;
  const root = host.getRootNode() as Document | ShadowRoot;
  const focusAvailable = () => {
    const active = root.activeElement;
    if (active === original) return true;
    return (!active || active === document.body) &&
      (!document.activeElement || document.activeElement === document.body);
  };
  if (!focusAvailable()) return;

  let moved = false;
  const onFocus = () => { if (!focusAvailable()) moved = true; };
  const canRestore = () => !moved && !signal.aborted && host.isConnected && focusAvailable();
  const ready = (member: MemberElement) => member.hasAttribute("data-awc-motion-ready") &&
    member.getAttribute("role") === "button" && member.hasAttribute("tabindex");

  // Watch both roots so focus moving within a containing shadow root is observed too.
  document.addEventListener("focusin", onFocus, true);
  root.addEventListener("focusin", onFocus, true);
  try {
    // The action reconciler writes containerSemantics after applying children.
    await Promise.resolve();
    let target: MemberElement | undefined;
    await waitForReadoutHandoff(clock, signal, readAssetFailureMs(document), () => {
      if (!canRestore()) return true;
      const enabled = (Array.from(host.children) as MemberElement[]).filter(member => !member.disabled);
      const keyed = enabled.find(member => member.getAttribute(childKeyAttribute) === key);
      if (keyed) {
        if (!ready(keyed)) return false;
        target = keyed;
        return true;
      }
      if (!enabled.length || (host as HTMLElement & { containerSemantics: string }).containerSemantics === "generic") {
        return true;
      }
      target = enabled.find(member => ready(member) && member.groupTabindex === 0 && member.tabIndex === 0);
      return target !== undefined;
    }, [host]);
    if (target?.parentElement === host && !target.disabled && canRestore()) {
      target.focus({ preventScroll: true });
    }
  } catch {
    // A disconnected or unrendered toolbar need not restore focus.
  } finally {
    document.removeEventListener("focusin", onFocus, true);
    root.removeEventListener("focusin", onFocus, true);
  }
}

export function createToolbarLibrary(options: LibraryOptions, kind: ReconcileKind) {
  const { CustomEvent, MouseEvent } = options.scope;
  const seen = new WeakSet<Event>();
  return createActionLibrary(options, kind, ({ host, sink, current }) => {
    const receive = (event: Event) => {
      if (!current() || !host.isConnected || !(event instanceof CustomEvent) || seen.has(event)) return;
      const origin = event.composedPath()[0];
      const member = Array.from(host.children).find(child => child === origin);
      if (!member || !("disabled" in member) || member.disabled === true) return;
      const key = member.getAttribute(childKeyAttribute);
      if (key === null) return;
      const detail = event.detail;
      if (member.localName === "awc-button") {
        if (detail?.value !== key || detail.toggle !== false ||
            !(detail.originalEvent instanceof MouseEvent)) return;
      } else if (member.localName !== "awc-icon-button" || detail?.selected !== false) {
        return;
      }

      seen.add(event);
      // A consumer can cancel awc-button's event later in the same dispatch.
      options.scope.queueMicrotask(() => {
        if (current() && host.isConnected && member.parentElement === host && !event.defaultPrevented) {
          sink.command("mdClick", { detail: {} }, key);
        }
      });
    };
    host.addEventListener("mdClick", receive);
    return () => host.removeEventListener("mdClick", receive);
  }, host => Boolean(host.shadowRoot?.querySelector("slot")) &&
    Array.from(host.children).every(member => member.hasAttribute("data-awc-motion-ready")),
  entries => {
    const members = readButtonGroupMembers(entries).map((member, index) => {
      const slot = entries[index].data.slot;
      if ((slot !== "" && slot !== "leading" && slot !== "trailing") || member.initiallySelected) {
        throw new TypeError("Invalid MdToolbar item slot or selection state");
      }
      return { ...member, slot } as const;
    });
    return (host, signal) => applyButtonGroupMembers(host, members, options.scope, signal, restoreToolbarFocus);
  });
}
