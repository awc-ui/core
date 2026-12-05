export interface SsrAttributeOptions {
  /** Framework aliases used when the Core property has no attribute mapping. */
  fallbackAttributes?: Readonly<Record<string, string | undefined>>;
  /** Converts a framework's object-valued style prop to CSS before HTML escaping. */
  serializeStyle?: (style: object) => string;
}

export interface EncodedSsrAttributes {
  /** Append this string after the tag name. Each attribute includes its leading space. */
  attributes: string;
  /** Assign these original values to the host in Stencil's beforeHydrate hook. */
  properties: Record<string, unknown>;
}

/** Escape the contents of an HTML attribute value. */
export declare function escapeSsrAttribute(value: unknown): string;

/**
 * Prepare Core host attributes and property writes for server rendering.
 * Pass a trusted tag name and a map from declared Core prop names to attribute
 * names. An empty, null, or undefined mapping uses the framework alias or prop name.
 * Callers validate their own prop allowlists and assemble light DOM and tags.
 */
export declare function encodeSsrAttributes(
  tagName: string,
  props: Readonly<Record<string, unknown>>,
  declaredAttributes: Readonly<Record<string, string | null | undefined>>,
  options?: SsrAttributeOptions,
): EncodedSsrAttributes;
