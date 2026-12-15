import type { Delivery, SubmitCut } from "./delivery";
import { readSubmitWaits } from "./head-config";
import type { OwnershipFeature, OwnershipWindow } from "./ownership";
import type { SubmitAbandonedMessage, SubmitDecision, SubmitDecisionMessage, SubmitRequestedMessage } from "./protocol/messages";
import { readStrings } from "./startup-failure";
import { createSubmitReplay } from "./submit-replay";
import type { SubmitPreparation } from "./text-field-events";

const featureKey = Symbol.for("awc.blazor.submit-flush.v1");
const candidates = 'awc-shell[data-awc-mode="shell"]:is([data-awc-kind="awc-text-field"],[data-awc-kind="awc-checkbox"],[data-awc-kind="awc-radio"],[data-awc-kind="awc-time-picker"],[data-awc-kind="awc-color-picker"],[data-awc-kind="awc-transfer-list"],[data-awc-kind="awc-date-picker"],[data-awc-kind="awc-select"],[data-awc-kind="awc-autocomplete"],[data-awc-kind="awc-search"],[data-awc-kind="awc-otp-field"],[data-awc-kind="awc-rating"],[data-awc-kind="awc-number-field"],[data-awc-kind="awc-slider"],[data-awc-kind="awc-switch"],[data-awc-kind="awc-segmented-button-set"],[data-awc-kind="awc-multi-select"])';
const pollMs = 32;

export interface SubmitParticipant {
  prepare(): SubmitPreparation;
  cut(): SubmitCut | undefined;
  request(message: SubmitRequestedMessage | SubmitAbandonedMessage): Promise<void>;
  clearDraft(): void;
}

interface Request {
  readonly cut: SubmitCut;
  readonly participant: SubmitParticipant;
  decision?: SubmitDecision;
}

interface Attempt {
  readonly form: HTMLFormElement;
  readonly submitter: HTMLButtonElement | HTMLInputElement | null;
  readonly key: string;
  readonly ids: Set<string>;
  readonly requests: Map<string, Request>;
  readonly feedbackAt: number;
  deadline: number;
  timer?: number;
  held: boolean;
}

function sameCut(left: SubmitCut, right: SubmitCut): boolean {
  return left.after?.sequence === right.after?.sequence &&
    left.after?.bindingGeneration === right.after?.bindingGeneration &&
    left.after?.baseRevision === right.after?.baseRevision;
}

function createSubmitFlush(scope: OwnershipWindow) {
  const document = scope.document;
  const replay = createSubmitReplay(scope);
  const participants = new WeakMap<Element, SubmitParticipant>();
  const byForm = new WeakMap<HTMLFormElement, Attempt>();
  const attempts = new Map<string, Attempt>();
  const notices = new WeakMap<HTMLFormElement, { element: HTMLElement; marker: string }>();
  let serial = 0;

  function fields(form: HTMLFormElement): Map<string, SubmitParticipant | undefined> {
    const result = new Map<string, SubmitParticipant | undefined>();
    for (const shell of document.querySelectorAll(candidates)) {
      if (!shell.hasAttribute("data-awc-attach") && !shell.hasAttribute("data-awc-restore")) continue;
      const id = shell.getAttribute("data-awc-id");
      if (!id) continue;
      const host = shell.querySelector(`:scope > ${shell.getAttribute("data-awc-kind")}`);
      const formId = host?.getAttribute("form");
      const owner = formId === null || formId === undefined ? shell.closest("form") : document.getElementById(formId);
      if (owner !== form) continue;
      const participant = host ? participants.get(host) : undefined;
      if (participant || !result.has(id)) result.set(id, participant);
    }
    for (const group of form.querySelectorAll("div[data-awc-radio-group-id]")) {
      const id = group.getAttribute("data-awc-radio-group-id");
      if (id && group.closest("form") === form) result.set(id, participants.get(group));
    }
    return result;
  }

  function clearNotice(form: HTMLFormElement): void {
    notices.get(form)?.element.remove();
    notices.delete(form);
  }

  function announce(form: HTMLFormElement, state: "waiting" | "pending" | "retry"): void {
    if (!form.isConnected) return;
    const marker = `data-awc-submit-${state}`;
    const previous = notices.get(form);
    if (previous?.marker === marker && previous.element.isConnected) return;
    const element = previous?.element ?? document.createElement("div");
    if (previous) element.removeAttribute(previous.marker);
    if (!element.isConnected) {
      element.setAttribute("role", "status");
      form.append(element);
    }
    element.setAttribute(marker, "");
    const notice = { element, marker };
    notices.set(form, notice);
    // Publish text after the live region enters the accessibility tree.
    scope.setTimeout(() => {
      if (notices.get(form) !== notice || !element.isConnected) return;
      const strings = readStrings(document);
      const text = state === "retry" ? strings.retry : strings.pending;
      if (element.textContent !== text) element.textContent = text;
    }, 0);
  }

  function stop(attempt: Attempt): void {
    attempts.delete(attempt.key);
    byForm.delete(attempt.form);
    if (attempt.timer !== undefined) scope.clearTimeout(attempt.timer);
  }

  function cancel(attempt: Attempt): void {
    stop(attempt);
    const message: SubmitAbandonedMessage = { type: "submitAbandoned", formKey: attempt.key };
    for (const request of attempt.requests.values()) {
      if (request.decision === "release") continue;
      // The binding owner also expires the attempt if the connection has already closed.
      void request.participant.request(message).catch(() => {});
    }
  }

  function abandon(attempt: Attempt): void {
    cancel(attempt);
    announce(attempt.form, "retry");
  }

  function poll(attempt: Attempt): void {
    const { form, ids, requests } = attempt;
    if (!form.isConnected) {
      cancel(attempt);
      clearNotice(form);
      return;
    }

    const now = scope.performance.now();
    if (now >= attempt.deadline ||
        (attempt.submitter && (!attempt.submitter.isConnected || attempt.submitter.form !== form))) {
      abandon(attempt);
      return;
    }

    const current = fields(form);
    // Prerender and interactive shells can swap in one render. A new participant
    // can join before replay, but an old connection can never release its replacement.
    for (const id of current.keys()) ids.add(id);
    let settled = current.size === ids.size;
    for (const id of ids) {
      const participant = current.get(id);
      const requested = requests.get(id);
      if (requested && participant !== requested.participant) {
        abandon(attempt);
        return;
      }
      const preparation = participant?.prepare();
      if (preparation === "invalid") {
        abandon(attempt);
        return;
      }
      if (!participant || preparation !== "ready") {
        settled = false;
        continue;
      }
      const cut = participant.cut();
      if (!cut || (requested && !sameCut(requested.cut, cut))) {
        abandon(attempt);
        return;
      }
      if (!requested) {
        requests.set(id, { cut, participant });
        const message: SubmitRequestedMessage = { type: "submitRequested", formKey: attempt.key, ...cut };
        void participant.request(message).catch(() => {
          if (attempts.has(attempt.key)) abandon(attempt);
        });
      }
      settled &&= requested?.decision === "release";
    }

    if (!settled) {
      // Waiting feedback does not authorize retry or replace the binding owner's decision.
      if (!attempt.held && now >= attempt.feedbackAt) announce(form, "waiting");
      attempt.timer = scope.setTimeout(() => poll(attempt), pollMs);
      return;
    }

    stop(attempt);
    clearNotice(form);
    replay.replay(form, attempt.submitter);
  }

  scope.addEventListener("submit", event => {
    if (!(event instanceof scope.SubmitEvent)) return;
    const form = event.target;
    if (!(form instanceof scope.HTMLFormElement)) return;

    if (replay.consume(event)) {
      for (const participant of fields(form).values()) participant?.clearDraft();
      return;
    }
    if (event.defaultPrevented) return;

    const previous = byForm.get(form);
    const eligible = fields(form);
    if (!previous && !eligible.size) {
      clearNotice(form);
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (previous && !previous.held) return;
    if (previous) cancel(previous);
    clearNotice(form);
    if (!eligible.size) return;

    const submitter = event.submitter;
    if (submitter !== null && !(submitter instanceof scope.HTMLButtonElement) &&
        !(submitter instanceof scope.HTMLInputElement)) return;

    const now = scope.performance.now();
    const { guardMs } = readSubmitWaits(document);
    const attempt: Attempt = {
      form, submitter, key: String(++serial), ids: new Set(eligible.keys()), requests: new Map(),
      // The guard includes five seconds for the binding owner's decision to arrive.
      feedbackAt: now + Math.max(1, guardMs - 5_000),
      deadline: now + guardMs,
      held: false,
    };
    byForm.set(form, attempt);
    attempts.set(attempt.key, attempt);
    poll(attempt);
  }, true);

  scope.addEventListener("pagehide", () => {
    for (const attempt of attempts.values()) {
      cancel(attempt);
      clearNotice(attempt.form);
    }
  });

  return {
    register(host: Element, participant: SubmitParticipant): () => void {
      participants.set(host, participant);
      return () => {
        if (participants.get(host) === participant) participants.delete(host);
      };
    },
    decide(participant: SubmitParticipant, message: SubmitDecisionMessage): void {
      const attempt = attempts.get(message.formKey);
      if (!attempt) return;
      const request = [...attempt.requests.values()].find(request => request.participant === participant);
      if (!request || request.decision === "release") return;
      request.decision = message.decision;
      if (message.decision === "hold" && !attempt.held) {
        attempt.held = true;
        attempt.deadline = scope.performance.now() + readSubmitWaits(document).heldGuardMs;
        announce(attempt.form, "pending");
      }
    },
  };
}

export function submitFlush(scope: object): ReturnType<typeof createSubmitFlush> | undefined {
  return (scope as Record<symbol, ReturnType<typeof createSubmitFlush> | undefined>)[featureKey];
}

/** A discrete control has no composition or blur draft to flush. Its latest Edit still has to be admitted. */
export function attachDiscreteSubmit(
  scope: object, host: Element, delivery: Delivery, controlId: string, connectionId: string,
  prepare: () => SubmitPreparation = () => "ready",
) {
  const submits = submitFlush(scope);
  if (!submits) return;
  const participant: SubmitParticipant = {
    prepare,
    cut: () => delivery.submitCut(controlId, connectionId),
    request: message => delivery.requestSubmit(controlId, connectionId, message),
    clearDraft() {},
  };
  return {
    release: submits.register(host, participant),
    decide: (message: SubmitDecisionMessage) => submits.decide(participant, message),
  };
}

export const submitFlushFeature: OwnershipFeature = {
  name: "submit-flush",
  install({ window: scope }) {
    if (!submitFlush(scope)) Object.defineProperty(scope, featureKey, { value: createSubmitFlush(scope) });
  },
};
