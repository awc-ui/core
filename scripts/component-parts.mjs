/** Explicit JSDoc annotations can describe parts rendered by dynamic JSX. */
export function dynamicComponentParts(source) {
  const rendered = new Set();
  for (const expression of source.matchAll(/\bpart=\{([^}]*)\}/g)) {
    for (const literal of expression[1].matchAll(/['"]([^'"]+)['"]/g)) {
      for (const name of literal[1].split(/\s+/)) rendered.add(name);
    }
  }
  const parts = new Map();
  for (const comment of source.matchAll(/\/\*\*[\s\S]*?\*\//g)) {
    for (const match of comment[0].matchAll(/^\s*\*\s*@part\s+([a-z][a-z0-9-]*)(?:\s+-\s*([^\r\n]*))?\s*$/gim)) {
      if (rendered.has(match[1])) parts.set(match[1], { name: match[1], description: match[2]?.trim() || '' });
    }
  }
  return [...parts.values()];
}
