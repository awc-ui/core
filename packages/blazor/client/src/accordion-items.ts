import { waitForReadoutHandoff } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";
import { childKeyAttribute, createKeyedChildren, type KeyedChild } from "./keyed-children";
import type { ChildEntry } from "./protocol/messages";

const itemTag = "awc-accordion-item";
const attributes = [
  childKeyAttribute, "value", "headline", "supporting-text", "icon", "disabled",
  "content-max-height", "density",
] as const;

type ItemHost = HTMLElement & { value: string; disabled: boolean; focusHeader(): Promise<void> };
type FrameClock = Parameters<typeof waitForReadoutHandoff>[0];

export interface AccordionItem extends KeyedChild {
  readonly headlineText: string | null;
  readonly contentText: string | null;
}

function childrenOf(host: HTMLElement): ItemHost[] {
  return Array.from(host.children).filter(element => element.localName === itemTag) as ItemHost[];
}

export function accordionItemAt(host: HTMLElement, index: number): ItemHost | undefined {
  return childrenOf(host)[index];
}

export function readAccordionItems(entries: readonly ChildEntry[]): AccordionItem[] {
  return entries.map(({ key, data }) => {
    const { headline, headlineText, contentText, supportingText, icon, disabled, contentMaxHeight, density } = data;
    if (typeof headline !== "string" || (headlineText !== null && typeof headlineText !== "string")
      || (contentText !== null && typeof contentText !== "string") || typeof supportingText !== "string"
      || typeof icon !== "string" || typeof disabled !== "boolean" || typeof contentMaxHeight !== "string"
      || typeof density !== "number" || !Number.isInteger(density) || density < -4 || density > 0) {
      throw new TypeError("Invalid MdAccordionItem registration");
    }
    const fields = new Map<string, string>([
      [childKeyAttribute, key], ["value", key], ["headline", headline], ["supporting-text", supportingText],
      ["icon", icon], ["content-max-height", contentMaxHeight], ["density", String(density)],
    ]);
    if (disabled) fields.set("disabled", "");
    return { key, attributes: fields, headlineText, contentText };
  });
}

function updateTextSlot(item: ItemHost, slot: "headline" | "panel", value: string | null) {
  const selector = slot === "headline" ? '[data-awc-accordion-headline]' : '[data-awc-accordion-panel]';
  let carrier = item.querySelector<HTMLElement>(selector);
  if (value === null) {
    carrier?.remove();
    return;
  }
  if (!carrier) {
    carrier = item.ownerDocument.createElement(slot === "headline" ? "span" : "div");
    if (slot === "headline") {
      carrier.slot = "headline";
      carrier.setAttribute("data-awc-accordion-headline", "");
    } else {
      carrier.setAttribute("data-awc-accordion-panel", "");
    }
    carrier.textContent = value;
    item.append(carrier);
  } else if (carrier.textContent !== value) {
    carrier.textContent = value;
  }
}

export function accordionItemsRendered(host: HTMLElement): boolean {
  return Boolean(host.shadowRoot?.querySelector("slot")) && childrenOf(host).every((item, index) =>
    item.hasAttribute("data-awc-motion-ready") && item.getAttribute("data-index") === String(index) &&
    Boolean(item.shadowRoot?.querySelector("button[aria-expanded]")));
}

export function createAccordionItems(host: HTMLElement, clock: FrameClock, signal: AbortSignal) {
  const applyChildren = createKeyedChildren(host, itemTag, attributes, () => {}, { preserveExisting: true });
  return (items: readonly AccordionItem[]) => {
    const before = childrenOf(host);
    const original = before.find(item => item.matches(":focus-within"));
    applyChildren(items);
    const current = childrenOf(host);
    current.forEach((item, index) => {
      updateTextSlot(item, "headline", items[index].headlineText);
      updateTextSlot(item, "panel", items[index].contentText);
    });
    if (!original || (!original.disabled && original.matches(":focus-within"))) return;

    const root = host.getRootNode() as Document | ShadowRoot;
    const previousPosition = before.indexOf(original);
    void waitForReadoutHandoff(clock, signal, readAssetFailureMs(host.ownerDocument), () => {
      if (!host.isConnected) return true;
      const active = root.activeElement;
      if (active && active !== original && active !== host.ownerDocument.body) return true;
      const live = childrenOf(host);
      const next = live.includes(original) && !original.disabled ? original
        : live.slice(previousPosition).find(item => !item.disabled) ??
          live.slice(0, previousPosition).reverse().find(item => !item.disabled);
      if (!next) return true;
      if (!next.hasAttribute("data-awc-motion-ready")) return false;
      void next.focusHeader();
      return next.matches(":focus-within");
    }, [host]).catch(() => {
      // A detached or hidden group need not restore focus.
    });
  };
}
