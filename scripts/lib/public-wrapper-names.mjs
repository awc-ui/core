/**
 * Make the 2.0 React names aliases of the generated components. This preserves
 * object identity, event types and tree-shaking without defining any md-* tags.
 */
export function withReactAliases(source) {
  const aliases = [...source.matchAll(/^export const Awc(\w+):/gm)].map(([, suffix]) =>
    `export { Awc${suffix} as Md${suffix}, type Awc${suffix}Events as Md${suffix}Events };`);
  if (!aliases.length) throw new Error('Expected generated React component exports');
  if (source.includes(aliases[0])) return source;
  return source.trimEnd() + '\n\n' + aliases.join('\n') + '\n';
}
