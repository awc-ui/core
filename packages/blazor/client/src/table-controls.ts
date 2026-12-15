import { childKeyAttribute } from "./keyed-children";
import type { JsonObject, JsonValue } from "./protocol/messages";

export const tableManaged = "data-awc-table-managed";

export interface TableControl {
  readonly tag: string;
  readonly attributes: ReadonlyMap<string, string>;
  readonly text?: string;
}

export function readTableText(value: JsonValue): string {
  if (typeof value !== "string") throw new TypeError("Invalid table text.");
  return value;
}

export function readTableObject(value: JsonValue): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError("Invalid table entry.");
  return value;
}

function control(tag: string, value: JsonObject, fields: readonly string[], text?: string): TableControl {
  const attributes = new Map<string, string>();
  for (const field of fields) {
    const attribute = field.replace(/[A-Z]/g, letter => "-" + letter.toLowerCase());
    const input = value[field];
    if (typeof input === "boolean") {
      if (input) attributes.set(attribute, "");
    } else if (typeof input === "string" || (typeof input === "number" && Number.isSafeInteger(input))) {
      attributes.set(attribute, String(input));
    } else {
      throw new TypeError("Invalid table control property.");
    }
  }
  return { tag, attributes, text };
}

export function readCellControl(data: JsonObject): TableControl | undefined {
  if (data.sort) {
    const sort = readTableObject(data.sort);
    return control("awc-table-sort-label", sort, [
      "column", "defaultOrder", "iconPosition", "icon", "inactiveIcon", "disabled",
      "sortedAscendingLabel", "sortedDescendingLabel", "density",
    ], readTableText(sort.label));
  }
  if (data.expand) return control("awc-table-expand-toggle", readTableObject(data.expand), ["buttonLabel", "icon"]);
  if (data.select) return {
    tag: "awc-checkbox",
    attributes: new Map([["aria-label", readTableText(data.select)]]),
  };
}

export function readChrome(name: "toolbar" | "pagination", data: JsonObject): TableControl {
  const config = name === "toolbar"
    ? control("awc-table-toolbar", data, ["headline", "supportingText", "labelSelected", "compact", "density"])
    : control("awc-table-pagination", data, [
      "count", "page", "rowsPerPage", "rowsPerPageOptions", "showFirstLast", "compact", "disabled", "density",
      "labelDisplayedRows", "labelRowsPerPage", "labelFirstPage", "labelPreviousPage", "labelNextPage", "labelLastPage",
    ]);
  const attributes = new Map(config.attributes);
  attributes.set("slot", name === "toolbar" ? "top" : "bottom");
  if (name === "pagination") attributes.set(tableManaged, "");
  return { ...config, attributes };
}

/** Keep Core nodes alive when the declaration is unchanged. Own only declared attributes and text. */
export function createTableControlWriter() {
  const inputs = new WeakMap<HTMLElement, ReadonlyMap<string, string>>();
  return (parent: HTMLElement, config: TableControl | undefined, previous: HTMLElement | undefined) => {
    if (!config) {
      previous?.remove();
      return;
    }
    const node = previous?.localName === config.tag ? previous : parent.ownerDocument.createElement(config.tag);
    const last = inputs.get(node);
    for (const name of last?.keys() ?? []) {
      if (!config.attributes.has(name)) node.removeAttribute(name);
    }
    for (const [name, value] of config.attributes) {
      if (last?.get(name) !== value) node.setAttribute(name, value);
    }
    inputs.set(node, config.attributes);
    if (config.text !== undefined && node.textContent !== config.text) node.textContent = config.text;
    if (node !== previous) {
      previous?.remove();
      parent.append(node);
    }
  };
}

export function selectedKeys(table: HTMLElement): string[] {
  return Array.from(table.querySelectorAll<HTMLElement & { selected?: boolean }>("awc-table-body > awc-table-row"))
    .filter(row => row.selected === true && !row.matches("[disabled],[selectable=false]"))
    .map(row => row.getAttribute(childKeyAttribute))
    .filter((key): key is string => key !== null);
}
