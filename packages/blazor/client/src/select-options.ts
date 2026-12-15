import type { ChildEntry } from "./protocol/messages";
import { childKeyAttribute as keyAttribute, createKeyedChildren } from "./keyed-children";

const tag = "awc-select-option";


const stringAttributes = {
  value: "value",
  label: "label",
  icon: "icon",
  iconColor: "icon-color",
  supportingText: "supporting-text",
} as const;

const booleanAttributes = { disabled: "disabled" } as const;
const stringFields = Object.entries(stringAttributes);
const booleanFields = Object.entries(booleanAttributes);

export function readSelectOptions(children: readonly ChildEntry[]) {
  return children.map(({ key, data }) => {
    const attributes = new Map<string, string>([[keyAttribute, key]]);
    for (const field of Object.keys(data)) {
      if (!Object.hasOwn(stringAttributes, field) && !Object.hasOwn(booleanAttributes, field)) {
        throw new TypeError("MdSelectOption data has an unknown property");
      }
    }
    for (const [field, attribute] of stringFields) {
      const value = data[field];
      if (value === undefined || value === "") continue;
      if (typeof value !== "string") throw new TypeError("MdSelectOption text must be a string");
      attributes.set(attribute, value);
    }
    for (const [field, attribute] of booleanFields) {
      const value = data[field];
      if (value === undefined || value === false) continue;
      if (value !== true) throw new TypeError("MdSelectOption flags must be boolean");
      attributes.set(attribute, "");
    }
    return { key, attributes };
  });
}

const knownAttributes = [
  ...Object.values(stringAttributes),
  ...Object.values(booleanAttributes),
  "selected",
  keyAttribute,
];

export function createSelectOptions(host: HTMLElement, reportPrerenderMismatch: () => void) {
  const apply = createKeyedChildren(host, tag, host.hasAttribute("data-awc-catalog-pending")
    ? knownAttributes.filter(name => name !== "selected") : knownAttributes, reportPrerenderMismatch,
    { preserveExisting: host.hasAttribute("data-awc-catalog-pending") });
  return (children: readonly ChildEntry[] = []) => {
    const options = readSelectOptions(children);
    apply(options);
    const labels = new Map<string, string>();
    for (const { attributes } of options) {
      const value = attributes.get("value");
      if (value && !labels.has(value)) labels.set(value, attributes.get("label")?.trim() ?? "");
    }
    return labels;
  };
}
