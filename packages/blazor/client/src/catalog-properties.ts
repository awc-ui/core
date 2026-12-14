import { applyWithoutInteractionMotion } from "@awc-ui/core/interaction-motion";
import { metadata } from "./generated/metadata";

export const catalogProperties = "data-awc-catalog-props";
const searchSettings: Readonly<Record<string, unknown>> = {
  layout: "docked", trigger: "bar", triggerFor: "", voiceSearch: false,
};
// Fixed settings of the reviewed adapters; the remaining names come from metadata.
const extras: Readonly<Record<string, readonly string[]>> = {
  "awc-autocomplete": ["options", "multiple", "virtualize", "inputValue"],
  "awc-organization-chart": ["nodes"],
  "awc-slider": ["awcManagedValue"],
  "awc-search": Object.keys(searchSettings),
  "awc-multi-select": ["virtualize"],
};
function validate(value: unknown, depth = 0, budget = { nodes: 0 }): void {
  if (depth > 32 || ++budget.nodes > 8192) throw new TypeError("Catalog startup properties exceed their bound");
  if (value !== null && typeof value === "object") {
    if (Array.isArray(value) && value.length > 1024) throw new TypeError("Catalog startup array exceeds its bound");
    for (const [name, child] of Object.entries(value)) {
      if (["__proto__", "prototype", "constructor"].includes(name)) throw new TypeError("Invalid catalog startup property");
      validate(child, depth + 1, budget);
    }
  } else if (typeof value === "number" && !Number.isFinite(value)) throw new TypeError("Invalid catalog startup number");
}

/** Consume the exact Core property projection used by the private SSR renderer.
 * Patched Stencil replays configurable own properties through its accessors after
 * construction. Restoring these before define prevents the first default render.
 */
export function prepareCatalogProperties(root: Element): void {
  const nodes = new Set<Element>([root]);
  const writes: Array<() => void> = [];
  for (const node of nodes) {
    for (const child of node.children) nodes.add(child);
    if (node.shadowRoot) for (const child of node.shadowRoot.children) nodes.add(child);
    const carrier = node.getAttribute(catalogProperties);
    if (carrier === null) continue;
    if (carrier.length > 65536) throw new TypeError("Catalog startup properties exceed their bound");
    const properties: unknown = JSON.parse(carrier);
    if (!properties || Array.isArray(properties) || typeof properties !== "object") throw new TypeError("Invalid catalog startup properties");
    const kind = metadata[node.localName as keyof typeof metadata];
    if (!kind || Object.keys(properties).some(name => !Object.hasOwn(kind.properties, name) && !extras[node.localName]?.includes(name))) {
      throw new TypeError("Unknown catalog startup property");
    }
    if (node.localName === "awc-search" && Object.entries(properties).some(([name, value]) =>
      Object.hasOwn(searchSettings, name) && value !== searchSettings[name])) {
      throw new TypeError("Invalid fixed search startup setting");
    }
    if (node.localName === "awc-multi-select" && Object.hasOwn(properties, "virtualize") &&
        (properties as Record<string, unknown>).virtualize !== "never") {
      throw new TypeError("Invalid fixed multi-select startup setting");
    }
    if (node.localName === "awc-slider" && Object.hasOwn(properties, "awcManagedValue")) {
      const managed = (properties as Record<string, unknown>).awcManagedValue as Record<string, unknown> | null;
      if (!managed || typeof managed !== "object" || Array.isArray(managed) ||
          Object.keys(managed).length !== 2 || managed.preservePointer !== false ||
          !(managed.value === null || (typeof managed.value === "number" && Number.isFinite(managed.value)))) {
        throw new TypeError("Invalid slider startup value");
      }
    }
    validate(properties);
    const host = node as HTMLElement & Record<string, unknown>;
    writes.push(() => {
      const apply = () => {
        for (const [name, value] of Object.entries(properties)) host[name] = value;
      };
      if (!applyWithoutInteractionMotion(host, apply)) apply();
      // Do not reapply a stale server value on subsequent attachment/navigation.
      host.removeAttribute(catalogProperties);
    });
  }
  // Validate the complete subtree before writing any property.
  for (const write of writes) write();
}
