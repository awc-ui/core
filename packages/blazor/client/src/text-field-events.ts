import { metadata } from "./generated/metadata";
import { listen, type EventRoute, type EventSink } from "./listen";
import type { TextFieldUpdateOn } from "./protocol/presentation";

const { binding, events } = metadata["awc-text-field"];
const change = "mdChange" satisfies keyof typeof events;
const routes: readonly EventRoute[] = [
  ...Object.entries(events).map(([name, event]): EventRoute => name === binding.event
    ? { name, class: "value", property: binding.property }
    : { name, class: event.class }),
  // The value route runs first. This optional callback carries Core's event detail.
  { name: binding.event, class: "notification" },
];

export type TextFieldHost = HTMLElement & { value: string | null };
export type TextFieldEventScope = Pick<Window, "setTimeout" | "clearTimeout">;

export interface TextFieldEventOptions {
  /** The committed model baseline when the host already contains a captured draft. */
  readonly lastCommitted?: string | null;
  /** Whether the captured editor is still in a composition. */
  readonly composing?: boolean;
}

export type SubmitPreparation = "ready" | "composing" | "unavailable" | "invalid";

export interface TextFieldEvents {
  /** Commits the current Core draft before the form captures its delivery cut. */
  prepareForSubmit(): SubmitPreparation;
  updateTiming(mode: TextFieldUpdateOn, notifyInput?: boolean): void;
  acceptAuthoritativeValue(): void;
  hasLiveDraft(value: unknown, pendingRenderBaseline?: string): boolean;
  release(): void;
}

export function listenToTextField(
  scope: TextFieldEventScope,
  host: TextFieldHost,
  sink: EventSink,
  initialTiming: TextFieldUpdateOn,
  initialNotifyInput = false,
  options: TextFieldEventOptions = {},
): TextFieldEvents {
  let timing = initialTiming;
  let notifyInput = initialNotifyInput;
  const committed = options.lastCommitted === undefined ? host[binding.property] : options.lastCommitted;
  let lastCommitted = committed ?? "";
  let lastInputDraft: string | undefined;
  let composing = options.composing ?? false;
  let pendingEnter: number | undefined;
  let released = false;
  let draftEpoch = 0;

  const stopCoreEvents = listen(host, routes, {
    ...sink,
    edit(value) {
      const draft = typeof value === "string" ? value : "";
      if (draft === lastInputDraft) return;
      lastInputDraft = draft;
      draftEpoch++;
      if (timing !== "input") return;
      lastCommitted = draft;
      sink.edit(value);
    },
    notify(name, payload, childKey) {
      if (name !== binding.event || notifyInput) return sink.notify(name, payload, childKey);
    },
    command(name, payload, childKey) {
      // Core can emit mdChange before blur (native change or Clear). The
      // change-mode callback is paired with the value admitted at commit.
      if (timing === "input" || name !== change) return sink.command(name, payload, childKey);
    },
  });

  function nativeEditor(event: Event): HTMLInputElement | HTMLTextAreaElement | undefined {
    const source = event.composedPath()[0] as Element | undefined;
    if (host.shadowRoot && source?.getRootNode() === host.shadowRoot &&
        source.matches("input[part~=input],textarea[part~=input]")) {
      return source as HTMLInputElement | HTMLTextAreaElement;
    }
  }

  function commitCurrent() {
    const value = host[binding.property];
    if (!host.isConnected || typeof value !== "string" || value === lastCommitted) return;
    lastCommitted = value;
    sink.edit(value);
    // Queue the callback directly with the committed draft. There is no DOM event replay.
    if (timing === "change") sink.command(change, { detail: value });
  }

  function onBlur(event: Event) {
    if (event.composedPath()[0] !== host && !nativeEditor(event)) return;
    composing = false;
    if (timing === "change") commitCurrent();
  }

  function onComposition(event: CompositionEvent) {
    if (nativeEditor(event)) {
      composing = event.type === "compositionstart";
      if (composing) draftEpoch++;
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (timing !== "change" || event.key !== "Enter" || event.defaultPrevented || event.repeat ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing ||
        event.keyCode === 229 || composing || pendingEnter !== undefined) return;
    const editor = nativeEditor(event);
    if (editor?.localName !== "input" || editor.disabled) return;

    // Capture schedules this before Core schedules its own form action. The
    // task sees cancellation from the rest of keydown propagation.
    const entered = host[binding.property];
    pendingEnter = scope.setTimeout(() => {
      pendingEnter = undefined;
      if (timing === "change" && !event.defaultPrevented && !composing && host[binding.property] === entered) commitCurrent();
    }, 0);
  }

  function onFormLifecycle(event: Event) {
    if (event.target !== host || !sink.nonEdit) return;
    const detail = (event as CustomEvent<{ source?: unknown; value?: unknown }>).detail;
    const source = detail?.source;
    const value = detail?.value;
    if ((source !== "formReset" && source !== "stateRestore") || typeof value !== "string") return;
    if (pendingEnter !== undefined) scope.clearTimeout(pendingEnter);
    pendingEnter = undefined;
    // Suppress blur/Enter commits for the browser-written draft while the
    // model's committed value is requested on the ordered control channel.
    lastCommitted = lastInputDraft = value;
    const epoch = ++draftEpoch;
    sink.nonEdit({ type: "nonEdit", source, value }, () =>
      !released && draftEpoch === epoch && host[binding.property] === value);
  }

  // A native editor can blur into a Core affordance (for example, Tab to
  // Clear). The shadow root still sees that blur when the host does not.
  const root = host.shadowRoot;
  root?.addEventListener("blur", onBlur, true);
  host.addEventListener("blur", onBlur, true);
  host.addEventListener("compositionstart", onComposition, true);
  host.addEventListener("compositionend", onComposition, true);
  host.addEventListener("keydown", onKeyDown, true);
  host.addEventListener("awc-form-lifecycle", onFormLifecycle);

  return {
    prepareForSubmit() {
      if (released || !host.isConnected) return "unavailable";
      if (composing) return "composing";
      commitCurrent();
      return "ready";
    },
    updateTiming(mode, sendInput = false) {
      if (timing !== mode) lastInputDraft = undefined;
      timing = mode;
      notifyInput = sendInput;
    },
    acceptAuthoritativeValue() {
      lastCommitted = host[binding.property] ?? "";
      lastInputDraft = undefined;
    },
    hasLiveDraft(value, pendingRenderBaseline) {
      if (composing || (value !== null && typeof value !== "string")) return false;
      const editor = root?.querySelector<HTMLInputElement | HTMLTextAreaElement>("input[part~=input],textarea[part~=input]");
      const draft = value ?? "";
      const core = host[binding.property] ?? "";
      if ((editor?.value ?? core) === draft) return true;
      // Core may have accepted a programmatic draft before its editor renders.
      return pendingRenderBaseline !== undefined && editor?.value === pendingRenderBaseline && core === draft;
    },
    release() {
      released = true;
      stopCoreEvents();
      root?.removeEventListener("blur", onBlur, true);
      host.removeEventListener("blur", onBlur, true);
      host.removeEventListener("compositionstart", onComposition, true);
      host.removeEventListener("compositionend", onComposition, true);
      host.removeEventListener("keydown", onKeyDown, true);
      host.removeEventListener("awc-form-lifecycle", onFormLifecycle);
      if (pendingEnter !== undefined) scope.clearTimeout(pendingEnter);
    },
  };
}
