import { createActionLibrary } from "./action-library";
import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import { childKeyAttribute } from "./keyed-children";
import type { LibraryOptions } from "./library";
import type { ChildEntry } from "./protocol/messages";
import type { ReconcileKind } from "./reconcile";

type MemberTag = "awc-button" | "awc-icon-button";
export type MemberElement = HTMLElement & {
  disabled: boolean;
  groupTabindex: number | null;
  icon: string;
  selected: boolean;
  value: string;
};

interface Member {
  readonly key: string;
  readonly tag: MemberTag;
  readonly label: string;
  readonly icon: string | null;
  readonly disabled: boolean;
  readonly initiallySelected: boolean;
  readonly slot?: "" | "leading" | "trailing";
}

// Match .NET String.IsNullOrWhiteSpace at the snapshot boundary.
const blankText = /^[\u0009-\u000D\u0085\p{Z}]*$/u;

export function readButtonGroupMembers(entries: readonly ChildEntry[]): Member[] {
  return entries.map(({ key, data }) => {
    const { label, icon, iconOnly, disabled, initiallySelected } = data;
    if (typeof label !== "string" || blankText.test(label) || !(icon === null || typeof icon === "string")
      || typeof iconOnly !== "boolean" || (iconOnly && (icon === null || blankText.test(icon)))
      || typeof disabled !== "boolean" || typeof initiallySelected !== "boolean") {
      throw new TypeError("Invalid MdButtonGroup item");
    }
    return { key, tag: iconOnly ? "awc-icon-button" : "awc-button", label, icon, disabled, initiallySelected };
  });
}

function reapplyFocus(
  host: HTMLElement,
  original: MemberElement | undefined,
  clock: Parameters<typeof waitForReadoutHandoff>[0],
  signal: AbortSignal,
) {
  if (!original || (!original.disabled && original.matches(":focus-within"))) return;
  const root = host.getRootNode() as Document | ShadowRoot;

  // A second snapshot can disable the first fallback while Stencil is still
  // reflecting its attributes. Wait for the enabled tab stop of the live group.
  void waitForReadoutHandoff(clock, signal, readAssetFailureMs(host.ownerDocument), () => {
    if (!host.isConnected) return true;
    const active = root.activeElement;
    if (active && active !== original && active !== host.ownerDocument.body) return true;
    if (original.parentElement === host && !original.disabled) {
      original.focus({ preventScroll: true });
      return original.matches(":focus-within");
    }

    const enabled = (Array.from(host.children) as MemberElement[]).filter(member => !member.disabled);
    if (!enabled.length) return true;
    const next = enabled.find(member => member.groupTabindex === 0 && member.tabIndex === 0);
    if (!next) return false;
    next.focus({ preventScroll: true });
    return next.matches(":focus-within");
  }, [host]).catch(() => {
    // A disconnected or hidden group need not restore focus.
  });
}

export function applyButtonGroupMembers(
  host: HTMLElement, members: readonly Member[], clock: Parameters<typeof waitForReadoutHandoff>[0], signal: AbortSignal,
  restoreFocus = reapplyFocus,
): void {
  const prior = new Map<string, MemberElement>();
  let focused: MemberElement | undefined;
  for (const element of host.children) {
    const key = element.getAttribute(childKeyAttribute);
    if (key === null) continue;
    const member = element as MemberElement;
    prior.set(key, member);
    if (member.matches(":focus-within")) focused = member;
  }

  // Remove obsolete nodes before placing the remaining nodes, so removing one
  // member does not detach and reinsert its retained neighbours.
  const tags = new Map(members.map(member => [member.key, member.tag]));
  for (const [key, element] of prior) {
    if (tags.get(key) !== element.localName) element.remove();
  }
  let cursor = host.firstElementChild;
  for (const member of members) {
    const retained = prior.get(member.key);
    const existing = retained?.localName === member.tag ? retained : undefined;
    const node = existing ?? host.ownerDocument.createElement(member.tag) as MemberElement;
    if (!existing) {
      node.setAttribute(childKeyAttribute, member.key);
      node.value = member.key;
      node.selected = retained?.selected ?? member.initiallySelected;
    }

    if (member.slot !== undefined && node.slot !== member.slot) node.slot = member.slot;
    if (node.disabled !== member.disabled) node.disabled = member.disabled;
    if (node.icon !== (member.icon ?? "")) node.icon = member.icon ?? "";
    // Give icon-bearing buttons the same name as their visible text, even
    // when the Material Symbol ligature is exposed as text by the browser.
    if (node.getAttribute("aria-label") !== member.label) node.setAttribute("aria-label", member.label);
    if (member.tag === "awc-button" && node.textContent !== member.label) node.textContent = member.label;

    if (node !== cursor) {
      const movable = host as HTMLElement & { moveBefore?: (element: Element, before: Element | null) => void };
      if (existing && movable.moveBefore) movable.moveBefore(node, cursor);
      else host.insertBefore(node, cursor);
    }
    cursor = node.nextElementSibling;
  }
  restoreFocus(host, focused, clock, signal);
}

const stringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(member => typeof member === "string");

export function createButtonGroupLibrary(options: LibraryOptions, kind: ReconcileKind) {
  const seen = new WeakSet<Event>();
  return createActionLibrary(options, kind, ({ host, sink, current }) => {
    const type = "awc-button-group-selection";
    const receive = (event: Event) => {
      if (!current() || !host.isConnected || event.target !== host || seen.has(event)) return;
      const detail = (event as CustomEvent<Partial<Record<"values" | "added" | "removed", unknown>>>).detail;
      if (!detail || !stringArray(detail.values) || !stringArray(detail.added) || !stringArray(detail.removed)) return;
      seen.add(event);
      sink.command("mdSelectionChange", { detail: { values: detail.values, added: detail.added, removed: detail.removed } });
    };
    host.addEventListener(type, receive);
    return () => host.removeEventListener(type, receive);
  }, host => Boolean(host.shadowRoot?.querySelector("slot"))
    && Array.from(host.children).every(member => member.hasAttribute("data-awc-motion-ready")),
  entries => {
    const members = readButtonGroupMembers(entries);
    return (host, signal) => applyButtonGroupMembers(host, members, options.scope, signal);
  });
}
