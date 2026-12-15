const jsonArrayAttributes: Record<string, string[]> = {
  'awc-autocomplete': ['options'],
  'awc-multi-select': ['options'],
  'awc-organization-chart': ['nodes'],
  'awc-select': ['options'],
  'awc-transfer-list': ['items'],
};

/**
 * Core tags are awc-*, so the output target names each proxy AwcX. The
 * published wrapper names stay MdX: rename only the wrapper's own export (and
 * Angular's directive list entry). Core references — `defineAwcX`,
 * `Components.AwcX`, `JSX.AwcX`, `AwcXCustomEvent` — keep Core's names.
 * Same rule as scripts/lib/public-wrapper-names.mjs.
 */
export function keepPublicWrapperNames(source: string): string {
  const names = new Set(
    [...source.matchAll(/^export (?:const|class) Awc(\w+)\b|^\s*d\.Awc(\w+),?$/gm)].map((match) => match[1] ?? match[2]),
  );
  if (!names.size) return source;
  const list = [...names].sort((a, b) => b.length - a.length).join('|');
  return source
    .replace(new RegExp(`\\bd\\.Awc(${list})\\b`, 'g'), 'd.Md$1')
    .replace(new RegExp(`(?<![\\w.])Awc(${list})(?!\\w)(?!\\s+as\\b)`, 'g'), 'Md$1');
}

/** Keep the adapter runtime hand-owned while Stencil regenerates component metadata. */
export function withVueRuntime<T extends { generator?: (...args: any[]) => any }>(target: T): T {
  return {
    ...target,
    async generator(config: any, compilerCtx: any, buildCtx: any) {
      let redirected = false;
      const attributes = new Map<string, Record<string, unknown>>();
      for (const { tagName, properties = [] } of buildCtx.components) {
        const serialized: Record<string, unknown> = {};
        for (const { name, attribute } of properties) {
          if (name === 'value' && ['awc-autocomplete', 'awc-multi-select'].includes(tagName)) {
            serialized[name] = [attribute ?? null, 'values'];
          } else if (typeof attribute === 'string') {
            serialized[name] = jsonArrayAttributes[tagName]?.includes(name) ? [attribute, 'json'] : attribute;
          }
        }
        attributes.set(tagName, serialized);
      }
      // Rewrite the generated source at the upstream write boundary. The Vue
      // target writes a relative proxiesFile key into Stencil's in-memory FS;
      // reading an absolute path afterwards can return stale on-disk content.
      const fs = new Proxy(compilerCtx.fs, {
        get(original, key) {
          if (key !== 'writeFile') return Reflect.get(original, key);
          return (path: string, source: string, ...options: any[]) => {
            if (source.includes("from './vue-component-lib/utils'")) {
              source = source
                .replace("from './vue-component-lib/utils'", "from './runtime.js'")
                .replace(/(defineContainer<[^\r\n]+>\('([a-z\d-]+)',)/g, (_, prefix: string, tag: string) =>
                  `${prefix} ${JSON.stringify(attributes.get(tag) ?? {})},`);
              source = keepPublicWrapperNames(source);
              redirected = true;
            }
            return original.writeFile(path, source, ...options);
          };
        },
      });
      await target.generator?.(config, { ...compilerCtx, fs }, buildCtx);
      if (!redirected) throw new Error('Vue output target runtime import changed; update withVueRuntime.');
    },
  };
}
