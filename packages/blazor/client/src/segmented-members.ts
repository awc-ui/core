import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import { childKeyAttribute, createKeyedChildren, type KeyedChild } from "./keyed-children";
import type { ChildEntry } from "./protocol/messages";

export const segmentTag = "awc-segmented-button";
type Segment = HTMLElement & { disabled: boolean; segmentTotal: number; groupTabindex?: number | null };
type FrameClock = Parameters<typeof waitForReadoutHandoff>[0];

const attributes = [
  childKeyAttribute, "value", "label", "aria-label", "icon", "disabled",
  "soft-disabled", "no-checkmark", "ripple", "density",
] as const;

export function readSegmentMembers(entries: readonly ChildEntry[]): KeyedChild[] {
  return entries.map(({ key, data }) => {
    const { label, ariaLabel, icon, disabled, softDisabled, noCheckmark, ripple, density } = data;
    if (typeof label !== "string" || (ariaLabel !== null && typeof ariaLabel !== "string")
      || typeof icon !== "string" || typeof disabled !== "boolean" || typeof softDisabled !== "boolean"
      || typeof noCheckmark !== "boolean" || typeof ripple !== "boolean"
      || typeof density !== "number" || !Number.isInteger(density) || density < -4 || density > 0) {
      throw new TypeError("Invalid MdSegmentedButton registration");
    }
    const fields = new Map<string, string>([
      [childKeyAttribute, key], ["value", key], ["label", label], ["icon", icon],
      ["ripple", String(ripple)], ["density", String(density)],
    ]);
    if (ariaLabel) fields.set("aria-label", ariaLabel);
    if (disabled) fields.set("disabled", "");
    if (softDisabled) fields.set("soft-disabled", "");
    if (noCheckmark) fields.set("no-checkmark", "");
    return { key, attributes: fields };
  });
}

function childrenOf(host: HTMLElement): Segment[] {
  return Array.from(host.children).filter(element => element.localName === segmentTag) as Segment[];
}

export function segmentsRendered(host: HTMLElement): boolean {
  const segments = childrenOf(host);
  return Boolean(host.shadowRoot?.querySelector("slot")) && segments.every(segment =>
    segment.hasAttribute("data-awc-motion-ready") && segment.segmentTotal === segments.length);
}

export function createSegmentMembers(host: HTMLElement, clock: FrameClock, signal: AbortSignal) {
  const applyChildren = createKeyedChildren(host, segmentTag, attributes, () => {}, { preserveExisting: true });
  return (members: readonly KeyedChild[]) => {
    const original = childrenOf(host).find(segment => segment.matches(":focus-within"));
    applyChildren(members);
    if (!original || (!original.disabled && original.matches(":focus-within"))) return;
    const root = host.getRootNode() as Document | ShadowRoot;
    void waitForReadoutHandoff(clock, signal, readAssetFailureMs(host.ownerDocument), () => {
      if (!host.isConnected) return true;
      const active = root.activeElement;
      if (active && active !== original && active !== host.ownerDocument.body) return true;

      let next: Segment | undefined;
      if (original.parentElement === host && !original.disabled) next = original;
      else {
        const enabled = childrenOf(host).filter(segment => !segment.disabled);
        if (!enabled.length) return true;
        next = enabled.find(segment => segment.tabIndex === 0 && (segment.groupTabindex ?? 0) === 0);
      }

      if (!next) return false;
      next.focus({ preventScroll: true });
      return next.matches(":focus-within");
    }, [host]).catch(() => {
      // Hidden and disconnected sets need not take focus.
    });
  };
}
