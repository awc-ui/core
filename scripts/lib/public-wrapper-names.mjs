/**
 * Core tags are awc-*, so Stencil's output targets name each generated wrapper
 * AwcX. The published React, Angular and Vue wrapper names stay MdX.
 *
 * Renames only the wrapper's own identifiers: the exported const/class, its
 * React Events type, the React server's client reference and Angular's
 * directive list entry. Names that refer to what Core exports — `AwcX as
 * AwcXElement`, `defineAwcX`, `AwcXCustomEvent`, `Components.AwcX`,
 * `JSX.AwcX` — are left alone. Idempotent.
 */
export function keepPublicWrapperNames(source) {
  const names = new Set([...source.matchAll(/^export (?:const|class) Awc(\w+)\b|^\s*d\.Awc(\w+),?$/gm)].map(match => match[1] ?? match[2]));
  if (!names.size) return source;
  const list = [...names].sort((a, b) => b.length - a.length).join('|');
  return source
    .replace(new RegExp(`\\bAwc(${list})Events\\b`, 'g'), 'Md$1Events')
    .replace(new RegExp(`\\bd\\.Awc(${list})\\b`, 'g'), 'd.Md$1')
    .replace(new RegExp(`\\bclientComponents\\.Awc(${list})\\b`, 'g'), 'clientComponents.Md$1')
    .replace(new RegExp(`(?<![\\w.])Awc(${list})(?!\\w)(?!\\s+as\\b)`, 'g'), 'Md$1');
}
