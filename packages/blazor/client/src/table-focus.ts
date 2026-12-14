import { waitForReadoutHandoff, type TextFieldFrameScope } from "./browser-placeholder";
import { readAssetFailureMs } from "./head-config";

export interface TableRowFocus {
  readonly row: HTMLElement;
  readonly index: number;
  readonly kind: string;
}

export function captureTableRowFocus(host: HTMLElement, active: Element | null): TableRowFocus | undefined {
  if (!active) return;
  const row = active.closest<HTMLElement>("awc-table-body > awc-table-row");
  if (!row?.parentElement || !host.contains(row)) return;
  return { row, index: Array.from(row.parentElement.children).indexOf(row), kind: active.localName };
}

const readyAttribute = "data-awc-motion-ready";
const disabled = "[disabled],[aria-disabled=true]";

function rowControl(table: HTMLElement, original: TableRowFocus): HTMLElement | null | undefined {
  if (original.kind !== "awc-table-expand-toggle" && original.kind !== "awc-checkbox") return;
  const body = Array.from(table.children).find(child => child.localName === "awc-table-body");
  if (!body) return;
  const rows = Array.from(body.children);
  const pivot = Math.min(original.index, rows.length);
  for (const row of [...rows.slice(pivot), ...rows.slice(0, pivot).reverse()]) {
    const control = Array.from(row.children).flatMap(cell => Array.from(cell.children))
      .find(child => child.localName === original.kind) as HTMLElement | undefined;
    if (!control || control.matches(disabled)) continue;
    if (!control.hasAttribute(readyAttribute)) return null;
    const target = original.kind === "awc-table-expand-toggle"
      ? control.shadowRoot?.querySelector<HTMLElement>("awc-icon-button") : control;
    if (!target?.hasAttribute(readyAttribute)) return null;
    if (!target.matches(disabled) && target.tabIndex >= 0) return target;
  }
}

function pagerControl(host: HTMLElement): HTMLElement | undefined {
  const pager = Array.from(host.children).find(child => child.localName === "awc-table-pagination");
  const next = pager?.shadowRoot?.querySelector<HTMLElement>('[part="next-button"]');
  const previous = pager?.shadowRoot?.querySelector<HTMLElement>('[part="prev-button"]');
  return [next, previous].find(button => button && button.tabIndex >= 0 && !button.matches(disabled)) ?? undefined;
}

export async function recoverEvictedTableFocus(
  host: HTMLElement, table: HTMLElement, original: TableRowFocus, scope: TextFieldFrameScope, signal: AbortSignal,
): Promise<void> {
  const document = host.ownerDocument;
  let focusMoved = false;
  const onFocus = () => { focusMoved = true; };
  document.addEventListener("focusin", onFocus, true);
  try {
    // Let observers of the row removal place focus before starting recovery.
    await Promise.resolve();
    await waitForReadoutHandoff(scope, signal, readAssetFailureMs(document), () => {
      if (focusMoved || !host.isConnected || !table.isConnected || document.activeElement !== document.body) return true;
      const matching = rowControl(table, original);
      if (matching === null) return false; // A new Core control is still rendering.

      const target = matching ?? pagerControl(host)
        ?? table.shadowRoot?.querySelector<HTMLElement>('[role="treegrid"]')
        ?? table.shadowRoot?.querySelector<HTMLElement>('[role="table"]');
      if (!target) return false;
      const makeFocusable = !target.hasAttribute("tabindex");
      if (makeFocusable) target.tabIndex = -1;
      target.focus({ preventScroll: true });
      const focused = document.activeElement !== document.body;
      if (makeFocusable) {
        if (focused) target.addEventListener("blur", () => target.removeAttribute("tabindex"), { once: true });
        else target.removeAttribute("tabindex");
      }
      return focused;
    }, [host]);
  } catch {
    // A disconnected or unrendered table cannot restore focus.
  } finally {
    document.removeEventListener("focusin", onFocus, true);
  }
}
