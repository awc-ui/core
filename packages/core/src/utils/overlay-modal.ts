import { acquireOverlayScrollLock } from './overlay-lifecycle';

export const overlayCloseRequestEvent = 'awc-overlay-close-request';

export function requestOverlayClose(host: HTMLElement, reason: string): boolean {
  const request = new CustomEvent(overlayCloseRequestEvent, { cancelable: true, detail: { reason } });
  return host.dispatchEvent(request);
}

interface ModalFocus {
  focus: () => void;
  trapOutsideFocus?: boolean;
  onEscape?: (event: KeyboardEvent) => void;
  onOutsideEscape?: (event: KeyboardEvent) => void;
}

interface Entry {
  host: HTMLElement;
  surface: HTMLElement;
  opener: Element | null;
  behavior: ModalFocus;
}

interface Stack {
  entries: Entry[];
  guard: (event: FocusEvent) => void;
  outsideKeydown: (event: KeyboardEvent) => void;
  keydown: (event: KeyboardEvent) => void;
}

const stacks = new WeakMap<Document, Stack>();

export function overlayActiveElement(document: Document): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

function inside(element: Element, host: HTMLElement): boolean {
  for (let node: Node | null = element; node;) {
    if (node === host) return true;
    const root = node.getRootNode();
    node = node.parentNode ?? (root === node && 'host' in root ? (root as ShadowRoot).host : null);
  }
  return false;
}

function setCovered(entry: Entry, covered: boolean): void {
  if (covered) entry.host.setAttribute('data-awc-overlay-covered', '');
  else entry.host.removeAttribute('data-awc-overlay-covered');
  entry.surface.inert = covered;
}

/** One Core modal focus lease per open surface, with one focus guard per document. */
export function acquireOverlayModal(
  host: HTMLElement, surface: HTMLElement, behavior: ModalFocus,
): () => void {
  const document = host.ownerDocument;
  let stack = stacks.get(document);
  if (!stack) {
    const entries: Entry[] = [];
    const guard = (event: FocusEvent) => {
      const current = entries[entries.length - 1];
      if (current?.behavior.trapOutsideFocus && !event.composedPath().includes(current.host)) {
        current.behavior.focus();
      }
    };
    // Inside the modal, let the innermost popup handle Escape first.
    const outsideKeydown = (event: KeyboardEvent) => {
      const current = entries[entries.length - 1];
      if (current?.behavior.onOutsideEscape && event.key === 'Escape' && !event.defaultPrevented &&
          !event.composedPath().includes(current.host)) {
        current.behavior.onOutsideEscape(event);
      }
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) entries[entries.length - 1]?.behavior.onEscape?.(event);
    };
    stack = { entries, guard, outsideKeydown, keydown };
    stacks.set(document, stack);
    document.addEventListener('focusin', guard);
    document.addEventListener('keydown', outsideKeydown, true);
    document.addEventListener('keydown', keydown);
  }

  const unlock = acquireOverlayScrollLock(document);
  const entry = { host, surface, opener: overlayActiveElement(document), behavior };
  const previous = stack.entries[stack.entries.length - 1];
  if (previous) setCovered(previous, true);
  stack.entries.push(entry);

  return () => {
    const index = stack.entries.indexOf(entry);
    if (index < 0) return;
    const wasTop = index === stack.entries.length - 1;
    stack.entries.splice(index, 1);
    for (const remaining of stack.entries) {
      if (remaining.opener && inside(remaining.opener, host)) remaining.opener = entry.opener;
    }

    host.removeAttribute('data-awc-overlay-covered');
    unlock();
    if (!wasTop) return;
    const next = stack.entries[stack.entries.length - 1];
    if (next) setCovered(next, false);
    else {
      document.removeEventListener('focusin', stack.guard);
      document.removeEventListener('keydown', stack.outsideKeydown, true);
      document.removeEventListener('keydown', stack.keydown);
      stacks.delete(document);
    }

    const active = overlayActiveElement(document);
    if (!next && active && active !== document.body && active !== document.documentElement && !inside(active, host)) return;
    const opener = entry.opener as HTMLElement | null;
    if (opener?.isConnected && (!next || inside(opener, next.host))) {
      opener.focus?.({ preventScroll: true });
    }
    if (next) {
      const current = overlayActiveElement(document);
      if (!current || !inside(current, next.host)) next.behavior.focus();
    }
  };
}
