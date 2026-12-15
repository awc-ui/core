import { createActionLibrary } from "./action-library";
import { childKeyAttribute, createKeyedChildren, type KeyedChild } from "./keyed-children";
import type { LibraryOptions } from "./library";
import type { ChildEntry, JsonObject, JsonValue } from "./protocol/messages";
import {
  createTableControlWriter, readCellControl, readChrome, selectedKeys, tableManaged, type TableControl,
} from "./table-controls";
import type { ReconcileKind } from "./reconcile";
import { captureTableRowFocus, recoverEvictedTableFocus } from "./table-focus";

const sections = ["head", "body", "foot"] as const;
type Section = typeof sections[number];
type Pagination = HTMLElement & { page: number; rowsPerPage: number; disabled: boolean };
type Toolbar = HTMLElement & { numSelected: number };
const sectionTag = (section: Section) => "awc-table-" + section;
const rowAttributes = [childKeyAttribute, "highlight", "value", tableManaged, "expandable", "expanded"];
const cellAttributes = [childKeyAttribute, "head", "scope", "align", "numeric", "ellipsis"];
const settings = [
  ["label", "label"], ["caption", "caption"], ["summary", "summary"], ["minWidth", "min-width"],
  ["columnTemplate", "column-template"], ["columns", "columns"], ["striped", "striped"], ["noDividers", "no-dividers"],
] as const;
const tableAttributes = [childKeyAttribute, ...settings.map(([, attribute]) => attribute)];

interface Row {
  readonly node: KeyedChild;
  readonly cells: readonly Cell[];
  readonly details?: string;
}

interface Cell {
  readonly node: KeyedChild;
  readonly text: string;
  readonly control?: TableControl;
}

function readObject(value: JsonValue): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError("Invalid table entry.");
  return value;
}

function readString(value: JsonValue): string {
  if (typeof value !== "string") throw new TypeError("Invalid table text.");
  return value;
}

function readFlag(attributes: Map<string, string>, name: string, value: JsonValue): void {
  if (typeof value !== "boolean") throw new TypeError("Invalid table flag.");
  if (value) attributes.set(name, "");
}

function readKey(data: JsonObject): string {
  const key = readString(data.key);
  if (!key) throw new TypeError("Missing table key.");
  return key;
}

function checkKeys(nodes: readonly KeyedChild[]): void {
  if (new Set(nodes.map(item => item.key)).size !== nodes.length) throw new TypeError("Duplicate table key.");
}

function readCell(value: JsonValue, section: Section): Cell {
  const data = readObject(value);
  const key = readKey(data);
  const align = readString(data.align);
  if (!["start", "center", "end", "justify"].includes(align) || typeof data.rowHeader !== "boolean") {
    throw new TypeError("Invalid table cell presentation.");
  }

  const attributes = new Map([[childKeyAttribute, key], ["align", align]]);
  if (section === "head" || data.rowHeader) {
    attributes.set("head", "");
    attributes.set("scope", section === "head" ? "col" : "row");
  }
  readFlag(attributes, "numeric", data.numeric);
  readFlag(attributes, "ellipsis", data.ellipsis);
  return { node: { key, attributes }, text: readString(data.text), control: readCellControl(data) };
}

function readRows(data: JsonObject, section: Section): readonly Row[] {
  if (!Array.isArray(data.rows)) throw new TypeError("Invalid table rows.");
  const rows = data.rows.map(value => {
    const row = readObject(value);
    const key = readKey(row);
    const attributes = new Map([[childKeyAttribute, key], ["value", key], [tableManaged, ""]]);
    const details = row.details === null || row.details === undefined ? undefined : readString(row.details);
    if (details !== undefined) attributes.set("expandable", "");
    if (row.expanded === true) attributes.set("expanded", "");
    readFlag(attributes, "highlight", row.highlight);
    if (!Array.isArray(row.cells)) throw new TypeError("Invalid table cells.");
    const cells = row.cells.map(cell => readCell(cell, section));
    checkKeys(cells.map(cell => cell.node));
    return { node: { key, attributes }, cells, details };
  });
  checkKeys(rows.map(row => row.node));
  return rows;
}

function readWindow(data: JsonObject | undefined, rowCount: number) {
  if (data?.window === undefined) return undefined;
  const { offset, totalRows } = readObject(data.window);
  if (typeof offset !== "number" || !Number.isSafeInteger(offset) || offset < 0 ||
      typeof totalRows !== "number" || !Number.isSafeInteger(totalRows) ||
      rowCount < 1 || rowCount > totalRows - offset) {
    throw new TypeError("Invalid table row window.");
  }
  return { offset, totalRows };
}

function readSettings(data: JsonObject): KeyedChild {
  const key = "table";
  const attributes = new Map([[childKeyAttribute, key]]);
  for (const [member, attribute] of settings) {
    const value = data[member];
    if (member === "columns") {
      if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new TypeError("Invalid column count.");
      attributes.set(attribute, String(value));
    } else if (member === "striped" || member === "noDividers") {
      readFlag(attributes, attribute, value);
    } else {
      attributes.set(attribute, readString(value));
    }
  }
  return { key, attributes };
}

function directChild(parent: HTMLElement, tag: string): HTMLElement | undefined {
  return Array.from(parent.children).find(node => node.localName === tag) as HTMLElement | undefined;
}

export function createTableLibrary(options: LibraryOptions, kind: ReconcileKind) {
  const wrapped = kind.tag === "awc-table-container";
  const writers = new WeakMap<HTMLElement, Map<string, ReturnType<typeof createKeyedChildren>>>();
  const writeControl = createTableControlWriter();
  const tableFor = (host: HTMLElement) => wrapped ? directChild(host, "awc-table") : host;
  const { CustomEvent } = options.scope;
  const commandContexts = new WeakMap<HTMLElement, JsonObject>();

  function updateToolbar(host: HTMLElement, table: HTMLElement) {
    const toolbar = directChild(host, "awc-table-toolbar") as Toolbar | undefined;
    if (toolbar) toolbar.numSelected = table.matches('[selection="none"]') ? 0 : selectedKeys(table).length;
  }

  function writeRow(row: HTMLElement, data: Row) {
    write(row, "awc-table-cell", cellAttributes, data.cells.map(cell => cell.node));
    const cells = Array.from(row.children).filter(child => child.localName === "awc-table-cell") as HTMLElement[];
    cells.forEach((cell, index) => {
      const { control, text } = data.cells[index];
      const previous = cell.firstElementChild as HTMLElement | null;
      if (control && !previous) cell.textContent = "";
      writeControl(cell, control, previous ?? undefined);
      if (!control && cell.textContent !== text) cell.textContent = text;
      if (control?.tag !== "awc-table-sort-label" && previous?.localName === "awc-table-sort-label") {
        cell.removeAttribute("aria-sort");
      }
    });
    writeControl(row, data.details === undefined ? undefined : {
      tag: "div", attributes: new Map([["slot", "expanded"]]), text: data.details,
    }, directChild(row, "div"));
  }

  function write(parent: HTMLElement, tag: string, attributes: readonly string[], nodes: readonly KeyedChild[]) {
    let byTag = writers.get(parent);
    if (!byTag) writers.set(parent, byTag = new Map());
    let writer = byTag.get(tag);
    if (!writer) {
      writer = createKeyedChildren(parent, tag, attributes, () => {}, { preserveExisting: true });
      byTag.set(tag, writer);
    }
    writer(nodes);
  }

  return createActionLibrary(options, kind, ({ host, sink, current }) => {
    const route = (event: Event) => {
      if (!current() || !host.isConnected || !(event instanceof CustomEvent)) return;
      const table = tableFor(host);
      if (!table) return;
      const origin = event.composedPath()[0];
      const detail = event.detail;
      const contexts = commandContexts.get(host);
      if (!contexts) return;
      const command = (kind: string, name: string, payload: JsonObject, key?: string) => {
        const entry = contexts[kind];
        const stamp = key === undefined ? entry : readObject(entry ?? {})[key];
        if (typeof stamp === "number" && Number.isSafeInteger(stamp) && stamp > 0)
          void sink.command(name, { ...payload, context: stamp }, key);
      };
      if (event.type === "mdSortChange" && origin === table &&
          typeof detail?.column === "string" && ["asc", "desc", "none"].includes(detail.order)) {
        command("sort", "mdSortChange", { column: detail.column, order: detail.order });
      } else if (event.type === "awc-table-expand-request" && typeof detail?.expanded === "boolean") {
        const body = directChild(table, "awc-table-body");
        const row = body && Array.from(body.children).find(child => child === origin);
        const key = row?.getAttribute(childKeyAttribute);
        if (key) command("expand", "mdExpandRequest", { expanded: detail.expanded }, key);
      } else if (event.type === "mdSelectionChange" && origin === table) {
        updateToolbar(host, table);
        command("selection", "mdSelectionChange", { keys: selectedKeys(table) });
      } else {
        const page = directChild(host, "awc-table-pagination") as Pagination | undefined;
        if (!page || origin !== page || page.disabled) return;
        if (event.type === "mdPageChange" && Number.isSafeInteger(detail?.page) && detail.page >= 0) {
          command("page", "mdPageChange", { page: detail.page, rowsPerPage: page.rowsPerPage });
        } else if (event.type === "mdRowsPerPageChange" &&
            Number.isSafeInteger(detail?.rowsPerPage) && detail.rowsPerPage > 0) {
          command("page", "mdPageChange", { page: 0, rowsPerPage: detail.rowsPerPage });
        }
      }
    };
    const types = ["mdSortChange", "awc-table-expand-request", "mdSelectionChange", "mdPageChange", "mdRowsPerPageChange"];
    for (const type of types) host.addEventListener(type, route);
    return () => { for (const type of types) host.removeEventListener(type, route); };
  }, host => {
    const table = tableFor(host);
    if (!(table?.shadowRoot?.querySelector('[role="table"]') ||
        table?.shadowRoot?.querySelector('[role="treegrid"]'))) return false;
    const groupsReady = Array.from(table.children).every(group => group.getAttribute("role") === "rowgroup" &&
      Array.from(group.children).every(row => row.getAttribute("role") === "row" &&
        Array.from(row.children).every(cell => cell.localName === "div" ||
          (cell.hasAttribute("role") && Array.from(cell.children).every(child => child.hasAttribute("data-awc-motion-ready"))))));
    return groupsReady && (!wrapped || Array.from(host.children).every(child =>
      child === table || child.hasAttribute("data-awc-motion-ready")));
  }, (entries: readonly ChildEntry[]) => {
    if (new Set(entries.map(entry => entry.key)).size !== entries.length) throw new TypeError("Duplicate table section.");
    const byKey = new Map(entries.map(({ key, data }) => [key, data]));
    const known = ["table", "controls", "commands", "toolbar", "pagination", ...sections];
    if (entries.some(({ key }) => !known.includes(key))) {
      throw new TypeError("Unknown table section.");
    }
    const containerSettings = byKey.get("table");
    if (wrapped !== Boolean(containerSettings)) throw new TypeError("Invalid table container snapshot.");
    const tableNode = containerSettings && readSettings(containerSettings);
    const controls = byKey.get("controls");
    const contexts = byKey.get("commands") ?? {};
    const toolbar = byKey.get("toolbar");
    const pagination = byKey.get("pagination");
    if (!wrapped && (toolbar || pagination)) throw new TypeError("Table chrome requires a container.");
    const top = toolbar && readChrome("toolbar", toolbar);
    const bottom = pagination && readChrome("pagination", pagination);
    const sortBy = readString(controls?.sortBy ?? "");
    const sortOrder = readString(controls?.sortOrder ?? "none");
    const selection = readString(controls?.selection ?? "none");
    const count = pagination?.count;
    const page = pagination?.page;
    const size = pagination?.rowsPerPage;
    if (!["asc", "desc", "none"].includes(sortOrder) || !["none", "single", "multiple"].includes(selection))
      throw new TypeError("Invalid table control state.");
    const groups = sections.map(section => {
      const data = byKey.get(section);
      return { section, rows: data && readRows(data, section) };
    });

    const window = readWindow(byKey.get("body"), groups.find(group => group.section === "body")?.rows?.length ?? 0);
    // The supplied rows are authoritative for their ARIA coordinates. The pager
    // remains independently controlled and supplies coordinates when Data omits them.
    const rowCount = String(window?.totalRows ?? (typeof count === "number" ? count : 0));
    const rowOffset = String(window?.offset ?? (typeof page === "number" && typeof size === "number" ? page * size : 0));

    return (host, signal) => {
      const document = host.ownerDocument;
      const active = document.activeElement;
      const rowFocus = captureTableRowFocus(host, active);
      let focused = active as HTMLElement | null;
      while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement as HTMLElement;
      if (tableNode) write(host, "awc-table", tableAttributes, [tableNode]);
      const table = tableFor(host)!;
      if (!table.hasAttribute(tableManaged)) table.setAttribute(tableManaged, "");
      for (const [attribute, value] of [
        ["sort-by", sortBy], ["sort-order", sortOrder], ["selection", selection],
      ]) {
        if (table.getAttribute(attribute) !== value) table.setAttribute(attribute, value);
      }
      for (const { section, rows } of groups) {
        const tag = sectionTag(section);
        write(table, tag, [childKeyAttribute], rows ? [{ key: section, attributes: new Map([[childKeyAttribute, section]]) }] : []);
        if (!rows) continue;
        const group = directChild(table, tag)!;
        // Core expects light DOM order even when a group is inserted ahead of existing siblings.
        const nextGroup = sections.slice(sections.indexOf(section) + 1)
          .map(later => directChild(table, sectionTag(later))).find(node => node !== undefined);
        if (nextGroup && (group.compareDocumentPosition(nextGroup) & group.DOCUMENT_POSITION_PRECEDING)) {
          table.insertBefore(group, nextGroup);
        }

        write(group, "awc-table-row", rowAttributes, rows.map(row => row.node));
        Array.from(group.children).forEach((row, index) => writeRow(row as HTMLElement, rows[index]));
      }
      if (wrapped) {
        writeControl(host, top, directChild(host, "awc-table-toolbar"));
        writeControl(host, bottom, directChild(host, "awc-table-pagination"));
        updateToolbar(host, table);
      }
      if (table.getAttribute("row-count") !== rowCount) table.setAttribute("row-count", rowCount);
      if (table.getAttribute("row-offset") !== rowOffset) table.setAttribute("row-offset", rowOffset);
      // A retained cell can gain a checkbox or disclosure without a Core slot change.
      table.dispatchEvent(new CustomEvent("mdRowgroupSlotChange"));
      commandContexts.set(host, contexts);
      if (document.activeElement !== document.body) return;
      if (active && host.contains(active) && focused?.isConnected && !focused.matches("[disabled],[aria-disabled=true]")) {
        focused.focus({ preventScroll: true });
      } else if (rowFocus && !host.contains(rowFocus.row)) {
        void recoverEvictedTableFocus(host, table, rowFocus, options.scope, signal);
      }
    };
  });
}
