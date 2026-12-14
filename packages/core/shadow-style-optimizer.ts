import type { Config } from '@stencil/core';
import { basename } from 'node:path';
import { transform } from 'lightningcss';

const buttonSheet = 'awc-button.css';
const optimizedSheets = new Set([buttonSheet, 'awc-ripple.css', 'awc-loading-indicator.css']);

// Match declarations and var() arguments in Lightning CSS output. Quoted text,
// comments and escapes take precedence, so their contents remain literal.
const cssTokens = /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\/\*[\s\S]*?\*\/|\\[\s\S]|([;{]\s*)(--_[\w-]+)(?=\s*:)|(\bvar\(\s*)(--_[\w-]+)(?=\s*[,)])|(--_[\w-]+)/g;

function compactButtonVariables(css: string): string {
  const declared = new Set<string>();
  const usage = new Map<string, number>();
  const reserved = new Set<string>();
  for (const [, , declaration, , reference, other] of css.matchAll(cssTokens)) {
    if (declaration) declared.add(declaration);
    if (other) reserved.add(other);
    const name = declaration ?? reference ?? other;
    if (name) usage.set(name, (usage.get(name) ?? 0) + 1);
  }

  // Preserve public tokens and private names used outside local declarations
  // and var(), for example in @property or transition-property.
  const ordered = [...declared].filter(name => !reserved.has(name)).sort((left, right) =>
    usage.get(right)! - usage.get(left)! || (left < right ? -1 : 1));
  const aliases = new Map<string, string>();
  let index = 0;
  for (const name of ordered) {
    let alias: string;
    do {
      const letter = String.fromCharCode(97 + index % 26);
      const group = Math.floor(index++ / 26);
      alias = '--_z' + letter + (group || '');
    } while (usage.has(alias));
    aliases.set(name, alias);
  }

  return css.replace(cssTokens, (token, start, declaration, fn, reference) => {
    const alias = aliases.get(declaration ?? reference);
    return alias ? (start ?? fn) + alias : token;
  });
}

export const shadowStyleOptimizer: NonNullable<Config['plugins']>[number] = {
  name: 'shadow-style-optimizer',
  pluginType: 'css',
  transform(source, id) {
    const filename = basename(id.split('?', 1)[0]);
    if (!optimizedSheets.has(filename)) return null;
    const { code } = transform({ filename, code: Buffer.from(source), minify: true });
    const css = code.toString();
    return filename === buttonSheet ? compactButtonVariables(css) : css;
  },
};
