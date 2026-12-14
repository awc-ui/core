import { persistStartupDrafts, type DraftStorageScope } from "./draft-storage";
import { showStartupFailure } from "./startup-failure";

const modalHosts = 'awc-shell[data-awc-mode="shell"] > :is(awc-dialog,awc-bottom-sheet,awc-side-sheet)';

interface ModalHost extends HTMLElement {
  open?: boolean;
  variant?: string;
}

/** Keep one owned recovery message reachable while a different modal traps focus. */
export function showOverlayFailure(host: HTMLElement, scope: DraftStorageScope & Pick<Window, "history">): () => void {
  const document = host.ownerDocument;
  const notice = showStartupFailure(host, () => {
    persistStartupDrafts(scope, document);
    scope.history.go(0);
  });
  const Observer = host.ownerDocument.defaultView?.MutationObserver;
  if (!notice || !Observer) return () => {};

  const placeNotice = () => {
    if (!notice.isConnected || !host.isConnected) {
      observer.disconnect();
      notice.remove();
      return;
    }
    const modal = Array.from(document.querySelectorAll<ModalHost>(modalHosts)).find(candidate =>
      candidate !== host && candidate.open && !candidate.closest("[inert]") &&
      !candidate.hasAttribute("data-awc-overlay-covered") &&
      (candidate.localName !== "awc-side-sheet" || candidate.variant === "modal"));
    if (modal) {
      if (notice.parentElement !== modal) modal.append(notice);
    } else if (notice.previousElementSibling !== host) {
      host.after(notice);
    }
  };

  const observer = new Observer(placeNotice);
  observer.observe(document, {
    attributes: true,
    attributeFilter: ["open", "variant", "inert", "data-awc-overlay-covered"],
    childList: true,
    subtree: true,
  });
  placeNotice();
  return () => {
    observer.disconnect();
    if (!host.isConnected) notice.remove();
    else if (notice.isConnected && notice.previousElementSibling !== host) host.after(notice);
  };
}
