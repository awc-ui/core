/**
 * Apply a synchronous snapshot while Core interaction motion is quiet on the
 * host and its composed descendants. Returns false without invoking apply
 * until the host is connected and its Core lifecycle has loaded.
 */
export declare function applyWithoutInteractionMotion(host: HTMLElement, apply: () => void): boolean;

/**
 * Repair hydration and lifecycle-owned motion readiness markers after a DOM
 * patch. Returns false when the connected, loaded Core lifecycle is unavailable.
 */
export declare function restoreInteractionMarkers(host: HTMLElement): boolean;
