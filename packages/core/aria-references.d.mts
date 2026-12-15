export interface AriaReferences {
  readonly labelledBy?: readonly Element[];
  readonly describedBy?: readonly Element[];
  readonly errorMessage?: readonly Element[];
}

/**
 * Reflect element references on the role-bearing node of an upgraded
 * awc-text-field, awc-checkbox, awc-select, awc-button or the leading split-button segment. Pass a complete snapshot.
 * Omitted and empty relationships clear their previous references, and an empty
 * snapshot releases the binding.
 *
 * References must be connected in the target's own tree or an ancestor tree.
 * Returns false for an ineligible target, unsupported native reflection or
 * out-of-scope references. Use Core's label and supporting/error text for
 * authored text where the engine lacks element reflection. An explicit
 * labelledBy relationship has the browser's normal precedence over aria-label.
 * Set validity through the control's existing APIs for errorMessage semantics.
 */
export declare function setAriaReferences(host: HTMLElement, snapshot?: AriaReferences): boolean;
