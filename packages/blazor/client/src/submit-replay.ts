type NativeSubmitter = HTMLButtonElement | HTMLInputElement;
type ReplayScope = Pick<typeof globalThis, "HTMLFormElement" | "HTMLButtonElement" | "HTMLInputElement">;

/** A scoped, one-shot bypass for a submit the binding owner has released. Installs no listeners. */
export function createSubmitReplay(scope: ReplayScope) {
  const active = new WeakMap<HTMLFormElement, { submitter: NativeSubmitter | null; consumed: boolean }>();

  return {
    replay(form: HTMLFormElement, submitter: NativeSubmitter | null): boolean {
      if (!form.isConnected || active.has(form)) return false;
      if (submitter && (!submitter.isConnected || submitter.form !== form ||
          !(submitter instanceof scope.HTMLButtonElement && submitter.type === "submit") &&
          !(submitter instanceof scope.HTMLInputElement && (submitter.type === "submit" || submitter.type === "image")))) {
        return false;
      }

      const requestSubmit = scope.HTMLFormElement.prototype.requestSubmit;
      active.set(form, { submitter, consumed: false });
      try {
        if (submitter) requestSubmit.call(form, submitter);
        else requestSubmit.call(form);
      } finally {
        active.delete(form);
      }
      return true;
    },

    consume(event: SubmitEvent): boolean {
      const form = event.target;
      if (!(form instanceof scope.HTMLFormElement)) return false;
      const replay = active.get(form);
      if (!replay || replay.consumed || replay.submitter !== event.submitter) return false;
      replay.consumed = true;
      return true;
    },
  };
}
