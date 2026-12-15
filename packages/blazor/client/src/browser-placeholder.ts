import type { Presentation } from "./protocol/presentation";

const pending = "data-awc-browser-pending";
const selector = ':scope > [slot="awc-browser-placeholder"][data-awc-browser-placeholder="awc-text-field"]';

/** Mirrors the Core light-DOM contract used by BrowserOnlyPrerenderer. */
export function mountTextFieldPlaceholder(host: HTMLElement, properties: Presentation["properties"], value: string | null): void {
  mountFieldReadout(host, properties, value, "awc-text-field");
}

export function mountFieldReadout(
  host: HTMLElement,
  properties: Presentation["properties"],
  value: string | null,
  tag: "awc-text-field" | "awc-select",
): void {
  if (host.hasAttribute(pending)) return;

  const create = (tag: string) => host.ownerDocument.createElement(tag);
  const text = (key: string) => {
    const input = properties.get(key);
    return typeof input === "string" ? input : "";
  };
  function textPart(marker: string, content: string) {
    const part = create("span");
    part.setAttribute(marker, "");
    part.textContent = content;
    return part;
  }

  const requestedVariant = text("variant");
  const variant = requestedVariant === "outlined" || requestedVariant !== "filled" && tag === "awc-select"
    ? "outlined"
    : "filled";
  const density = properties.get("density");
  const plainValue = value ?? "";
  const displayed = text("type").toLowerCase() === "password" ? "" : plainValue;
  const hint = text("placeholder");
  const error = properties.get("error") === true ? text("errorText") : "";
  const supporting = error || text("supportingText");
  const maxLength = properties.get("maxLength");

  const placeholder = create("div");
  placeholder.setAttribute("slot", "awc-browser-placeholder");
  placeholder.setAttribute("data-awc-browser-placeholder", tag);
  placeholder.setAttribute("aria-busy", "true");
  placeholder.setAttribute("data-awc-placeholder-variant", variant);
  if (plainValue || hint || properties.get("appearFocused") === true) {
    placeholder.setAttribute("data-awc-placeholder-floating", "");
  }
  if (density === -1 || density === -2 || density === -3 || density === -4) {
    placeholder.setAttribute("data-awc-placeholder-density", String(density));
  }
  placeholder.append(
    textPart("data-awc-placeholder-label", text("label")),
    textPart("data-awc-placeholder-value", plainValue ? displayed : hint),
  );

  if (supporting || typeof maxLength === "number" || properties.get("reserveSupportingSpace") === true) {
    const row = create("span");
    row.setAttribute("data-awc-placeholder-support", "");
    const message = create("span");
    message.textContent = supporting;
    row.append(message);
    if (typeof maxLength === "number") {
      const count = create("span");
      count.textContent = `${displayed.length}/${maxLength}`;
      row.append(count);
    }
    placeholder.append(row);
  }
  if (tag === "awc-select" && properties.get("fullWidth") === true) host.setAttribute("full-width", "");
  host.setAttribute(pending, "");
  host.append(placeholder);
}

/** Called in the same task as attachment, once the native input is rendered and capture is active. */
export function revealTextField(host: HTMLElement): void {
  if (!host.hasAttribute(pending)) return;
  host.querySelector(selector)?.remove();
  host.removeAttribute(pending);
}

/** The light-DOM readout cannot leave until Core's rendered input and label contain the snapshot. */
export function hasRenderedTextFieldSnapshot(host: HTMLElement, label: string, value: string | null): boolean {
  const root = host.shadowRoot;
  const input = root?.querySelector<HTMLInputElement | HTMLTextAreaElement>("input,textarea");
  if (!input || (root?.querySelector('[part="label"]')?.textContent ?? "") !== label) return false;

  const text = value ?? "";
  if (input.value === text) return true;
  if (input.type === "file") return input.value === "";

  // Native controls may normalize the assigned value (e.g. an invalid number).
  // Compare the effect of that same assignment on a detached control of the
  // same kind. Never write to or read back from a second visible control.
  const document = host.ownerDocument;
  let native: HTMLInputElement | HTMLTextAreaElement;
  if (input.localName === "input") {
    const probe = document.createElement("input");
    probe.type = input.type;
    for (const name of ["min", "max", "step"]) {
      const constraint = input.getAttribute(name);
      if (constraint !== null) probe.setAttribute(name, constraint);
    }
    native = probe;
  } else {
    native = document.createElement("textarea");
  }
  native.value = text;
  return input.value === native.value;
}

export type TextFieldFrameScope = Pick<Window, "requestAnimationFrame" | "cancelAnimationFrame" | "setTimeout" | "clearTimeout"> & { MutationObserver?: typeof MutationObserver };

/** Bounds the wait even when the document is hidden or the pending host is removed. */
export function waitForReadoutHandoff(
  clock: TextFieldFrameScope,
  signal: AbortSignal,
  deadlineMs: number,
  ready: () => boolean,
  observed: readonly (Element | ShadowRoot | null | undefined)[] = [],
): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    let frame: number | undefined;
    let settled = false;
    const observer = observed.length && clock.MutationObserver
      ? new clock.MutationObserver(() => sample()) : undefined;
    const deadline = clock.setTimeout(() => sample(true), deadlineMs);

    function finish(error?: unknown): void {
      if (settled) return;
      settled = true;
      clock.clearTimeout(deadline);
      observer?.disconnect();
      if (frame !== undefined) clock.cancelAnimationFrame(frame);
      signal.removeEventListener("abort", onAbort);
      if (error === undefined) resolve();
      else reject(error);
    }

    function onAbort(): void {
      finish(signal.reason);
    }

    function sample(atDeadline = false): void {
      if (settled) return;
      try {
        if (ready()) finish();
        else if (atDeadline) finish(new Error("Core did not render the pending control"));
        else if (!settled && frame === undefined) {
          frame = clock.requestAnimationFrame(() => {
            frame = undefined;
            sample();
          });
        }
      } catch (error) {
        finish(error);
      }
    }

    signal.addEventListener("abort", onAbort, { once: true });
    for (const node of observed) {
      if (node) observer?.observe(node, { attributes: true, childList: true, subtree: true });
    }
    sample();
  });
}
