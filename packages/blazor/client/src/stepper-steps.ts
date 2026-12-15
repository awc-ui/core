import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import { childKeyAttribute, createKeyedChildren, type KeyedChild } from "./keyed-children";
import type { ChildEntry } from "./protocol/messages";

const stepTag = "awc-step";
const attributes = [
  childKeyAttribute, "value", "label", "description", "error-text", "disabled",
  "optional", "editable", "icon", "completed-icon", "error-icon", "accessible-name",
  "hide-actions", "density",
] as const;

type StepHost = HTMLElement & { value: string; disabled: boolean; completed: boolean; error: boolean };
type FrameClock = Parameters<typeof waitForReadoutHandoff>[0];

export interface StepRegistration extends KeyedChild {
  readonly contentText: string | null;
  readonly completed: boolean;
  readonly error: boolean;
}

function childrenOf(host: HTMLElement): StepHost[] {
  return Array.from(host.children).filter(element => element.localName === stepTag) as StepHost[];
}

function header(step: StepHost): HTMLElement | null | undefined {
  return step.shadowRoot?.querySelector<HTMLElement>('[part="inner"]');
}

export function stepAt(host: HTMLElement, index: number): StepHost | undefined {
  return childrenOf(host)[index];
}

/** Preserve keyboard continuity when an authoritative key hides the focused panel. */
export function restoreStepperPanelFocus(
  clock: FrameClock, host: HTMLElement & { active: number }, signal: AbortSignal,
  write: () => void, isCurrent: () => boolean,
): void {
  const prior = stepAt(host, host.active);
  const oldHeader = prior && header(prior);
  const document = host.ownerDocument;
  const root = host.getRootNode() as Document | ShadowRoot;
  const documentFocus = document.activeElement;
  const panelWasFocused = prior?.matches(":focus-within") && !oldHeader?.matches(":focus-within");
  write();
  if (!prior || !panelWasFocused) return;

  void waitForReadoutHandoff(clock, signal, readAssetFailureMs(document), () => {
    if (!isCurrent() || !host.isConnected) return true;
    const active = root.activeElement;
    const outside = document.activeElement;
    if ((active && active !== prior && active !== document.body) ||
        (outside && outside !== document.body && outside !== documentFocus)) return true;

    const next = stepAt(host, host.active);
    if (!next || next.disabled) return true;
    if (next === prior) return false;
    const target = header(next);
    if (prior.getAttribute("aria-current") === "step" || next.getAttribute("aria-current") !== "step" ||
        !target || target.tabIndex < 0) return false;
    target.focus({ preventScroll: true });
    return next.matches(":focus-within");
  }, [host]).catch(() => {
    // A detached or hidden stepper need not restore focus.
  });
}

export function readSteps(entries: readonly ChildEntry[]): StepRegistration[] {
  return entries.map(({ key, data }) => {
    const { label, description, contentText, completed, error, errorText, disabled, optional,
      editable, icon, completedIcon, errorIcon, accessibleName, hideActions, density } = data;
    if (typeof label !== "string" || typeof description !== "string"
      || (contentText !== null && typeof contentText !== "string") || typeof completed !== "boolean"
      || typeof error !== "boolean" || typeof errorText !== "string" || typeof disabled !== "boolean"
      || typeof optional !== "boolean" || typeof editable !== "boolean" || typeof icon !== "string"
      || typeof completedIcon !== "string" || typeof errorIcon !== "string"
      || (accessibleName !== null && typeof accessibleName !== "string") || typeof hideActions !== "boolean"
      || typeof density !== "number" || !Number.isInteger(density) || density < -4 || density > 0) {
      throw new TypeError("Invalid MdStep registration");
    }
    const fields = new Map<string, string>([
      [childKeyAttribute, key], ["value", key], ["label", label], ["description", description],
      ["error-text", errorText], ["icon", icon], ["completed-icon", completedIcon], ["error-icon", errorIcon],
      ["density", String(density)],
    ]);
    if (accessibleName) fields.set("accessible-name", accessibleName);
    if (disabled) fields.set("disabled", "");
    if (optional) fields.set("optional", "");
    if (editable) fields.set("editable", "");
    if (hideActions) fields.set("hide-actions", "");
    return { key, attributes: fields, contentText, completed, error };
  });
}

export function stepsRendered(host: HTMLElement & { active: number }): boolean {
  return Boolean(host.shadowRoot?.querySelector("slot")) && childrenOf(host).every((step, index) =>
    step.hasAttribute("data-awc-motion-ready") && step.getAttribute("data-index") === String(index) &&
    Boolean(header(step)) && (step.getAttribute("aria-current") === "step") === (host.active === index));
}

export function createStepperSteps(host: HTMLElement, clock: FrameClock, signal: AbortSignal) {
  const applyChildren = createKeyedChildren(host, stepTag, attributes, () => {}, { preserveExisting: true });
  const panels = new WeakMap<StepHost, HTMLElement>();
  const authors = new WeakMap<StepHost, { completed: boolean; error: boolean }>();

  function applyStep(step: StepHost, registration: StepRegistration) {
    const last = authors.get(step);
    if (last?.completed !== registration.completed) step.completed = registration.completed;
    if (last?.error !== registration.error) step.error = registration.error;
    authors.set(step, { completed: registration.completed, error: registration.error });

    // Only the reserved direct SSR carrier belongs to this text projection.
    let panel = panels.get(step) ?? Array.from(step.children).find((child): child is HTMLElement =>
      child.localName === "div" && child.hasAttribute("data-awc-stepper-panel"));
    if (panel) panels.set(step, panel);
    const text = registration.contentText;
    if (!text?.trim()) {
      panel?.remove();
      panels.delete(step);
      return;
    }
    if (!panel) {
      panel = step.ownerDocument.createElement("div");
      panel.setAttribute("data-awc-stepper-panel", "");
      panel.textContent = text;
      panels.set(step, panel);
      step.append(panel);
    } else if (panel.textContent !== text) {
      panel.textContent = text;
    }
  }

  return (steps: readonly StepRegistration[]) => {
    const before = childrenOf(host);
    const original = before.find(step => step.matches(":focus-within"));
    applyChildren(steps);
    childrenOf(host).forEach((step, index) => applyStep(step, steps[index]));
    if (!original || (!original.disabled && original.matches(":focus-within"))) return;

    const root = host.getRootNode() as Document | ShadowRoot;
    void waitForReadoutHandoff(clock, signal, readAssetFailureMs(host.ownerDocument), () => {
      if (!host.isConnected) return true;
      const active = root.activeElement;
      if (active && active !== original && active !== host.ownerDocument.body) return true;
      const live = childrenOf(host);
      const next = live.includes(original) && !original.disabled ? original
        : live.find(step => !step.disabled && step.getAttribute("aria-current") === "step") ??
          live.find(step => !step.disabled);
      if (!next) return true;
      const target = header(next);
      if (!target || !next.hasAttribute("data-awc-motion-ready")) return false;
      if (target.tabIndex < 0) return true;
      target.focus({ preventScroll: true });
      return next.matches(":focus-within");
    }, [host]).catch(() => {
      // A detached or hidden stepper need not restore focus.
    });
  };
}
