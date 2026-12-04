import type { Delivery } from "./delivery";
import { appendUnresolvedNotice, appendUnsavedNotice } from "./edit-notice";
import { readAbandonmentMs } from "./head-config";
import type { OutcomeMessage } from "./protocol/messages";
import { readStrings } from "./startup-failure";

export function createDiscreteEditRecovery(
  scope: Pick<Window, "setTimeout" | "clearTimeout">,
  host: HTMLElement,
  delivery: Delivery,
  controlId: string,
  connectionId: string,
) {
  let button: HTMLButtonElement | undefined;
  let unresolved: HTMLElement | undefined;
  let tooLarge: HTMLElement | undefined;
  let outcomeTimer: number | undefined;
  let retryTimer: number | undefined;
  const deadline = readAbandonmentMs(host.ownerDocument);

  function clearOutcomeWait(): void {
    if (outcomeTimer !== undefined) scope.clearTimeout(outcomeTimer);
    outcomeTimer = undefined;
  }

  function clearRetryWait(): void {
    if (retryTimer !== undefined) scope.clearTimeout(retryTimer);
    retryTimer = undefined;
  }

  function clearDraftNotice(): void {
    clearOutcomeWait();
    clearRetryWait();
    button?.parentElement?.remove();
    button = undefined;
    unresolved?.remove();
    unresolved = undefined;
  }

  function clear(): void {
    clearDraftNotice();
    tooLarge?.remove();
    tooLarge = undefined;
  }

  function offerRetry(): void {
    clearOutcomeWait();
    clearRetryWait();
    if (button) {
      button.disabled = false;
      return;
    }
    const edit = delivery.currentEdit(controlId, connectionId);
    if (!edit) return;
    const action = appendUnsavedNotice(host);
    button = action;
    action.addEventListener("click", () => {
      if (button !== action || action.disabled || delivery.currentEdit(controlId, connectionId) !== edit) return;
      action.disabled = true;
      retryTimer = scope.setTimeout(() => {
        retryTimer = undefined;
        if (button === action) action.disabled = false;
      }, deadline);
      void delivery.retryEdit(controlId, connectionId).then(sent => {
        if (!sent && button === action) {
          if (delivery.currentEdit(controlId, connectionId) === edit) offerRetry();
          else clear();
        }
      }, () => {
        if (button === action) offerRetry();
      });
    });
  }

  return {
    clear,
    offerRetry,
    newEdit(send: () => void) {
      clearDraftNotice();
      send();
      if (!tooLarge && delivery.pendingEdit(controlId)) offerRetry();
    },
    editSize(exceeded: boolean) {
      if (!exceeded) {
        tooLarge?.remove();
        tooLarge = undefined;
        return;
      }
      clear();
      const notice = host.ownerDocument.createElement("div");
      notice.setAttribute("data-awc-edit-too-large", "");
      notice.setAttribute("role", "alert");
      notice.textContent = readStrings(host.ownerDocument).editTooLarge;
      host.after(notice);
      tooLarge = notice;
    },
    waitForOutcome(isCurrent: () => boolean) {
      if (button) return;
      clearOutcomeWait();
      outcomeTimer = scope.setTimeout(() => {
        outcomeTimer = undefined;
        if (isCurrent()) offerRetry();
      }, deadline);
    },
    outcome(message: OutcomeMessage) {
      if (message.kind === "retryable" || message.kind === "cancelled") {
        if (message.bindingGeneration !== undefined && delivery.hasCurrentEdit(controlId, message)) offerRetry();
        return;
      }
      const pending = message.kind === "superseded" && delivery.isReconcilingEdit(controlId, message);
      const edit = delivery.takeCurrentEdit(controlId, message);
      if (edit) {
        clear();
        if (pending) unresolved = appendUnresolvedNotice(host);
      }
      return edit;
    },
  };
}
