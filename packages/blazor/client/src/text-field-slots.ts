import { metadata } from "./generated/metadata";
import type { Presentation } from "./protocol/presentation";

const supportedSlots = metadata["awc-text-field"].slots;
const ownedSlot = "data-awc-slot";
const iconClass = "material-symbols-outlined";

/**
 * Applies the checked snapshot's icon text to the host's light DOM. Reserved
 * markers identify both the server's icon spans and spans created here, so
 * rehome and reconnect preserve their node identity without another registry.
 */
export function applyTextFieldSlots(host: HTMLElement, slots: Presentation["slots"]): void {
  const owned = new Set<string>();
  const occupied = new Set<string>();
  for (const child of Array.from(host.children)) {
    const slot = child.getAttribute("slot");
    if (!slot || !Object.hasOwn(supportedSlots, slot)) continue;
    if (child.localName !== "span" || child.getAttribute(ownedSlot) !== slot || child.childElementCount !== 0) {
      occupied.add(slot);
      continue;
    }

    const text = slots.get(slot);
    if (text === undefined || owned.has(slot)) {
      child.remove();
      continue;
    }
    owned.add(slot);
    if (child.textContent !== text) child.textContent = text;
  }

  for (const [slot, text] of slots) {
    if (!Object.hasOwn(supportedSlots, slot) || owned.has(slot) || occupied.has(slot)) continue;
    const child = host.ownerDocument.createElement("span");
    child.setAttribute("slot", slot);
    child.setAttribute(ownedSlot, slot);
    child.setAttribute("aria-hidden", "true");
    child.classList.add(iconClass);
    child.textContent = text;
    host.append(child);
  }
}
