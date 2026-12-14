const jsonArrayAttributes: Record<string, string[]> = {
  "awc-autocomplete": ["options"],
  "awc-multi-select": ["options"],
  "awc-organization-chart": ["nodes"],
  "awc-select": ["options"],
  "awc-transfer-list": ["items"],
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
  const list = [...names].sort((a, b) => b.length - a.length).join("|");
  return source
    .replace(new RegExp(`\\bd\\.Awc(${list})\\b`, "g"), "d.Md$1")
    .replace(new RegExp(`(?<![\\w.])Awc(${list})(?!\\w)(?!\\s+as\\b)`, "g"), "Md$1");
}

/** Preserve server form values while upstream regenerates Angular accessors. */
export function withAngularSsrAccessors<
  T extends { generator?: (...args: any[]) => any },
>(target: T): T {
  return {
    ...target,
    async generator(config: any, compilerCtx: any, buildCtx: any) {
      const redirected = new Set<string>();
      let proxiesRedirected = false;
      const attributes = new Map<string, Record<string, unknown>>();
      for (const { tagName, properties = [] } of buildCtx.components) {
        const serialized: Record<string, unknown> = {};
        for (const { name, attribute } of properties) {
          if (
            name === "value" &&
            ["awc-autocomplete", "awc-multi-select"].includes(tagName)
          ) {
            serialized[name] = [attribute ?? null, "values"];
          } else if (typeof attribute === "string") {
            if (jsonArrayAttributes[tagName]?.includes(name))
              serialized[name] = [attribute, "json"];
            else if (
              attribute !==
              name.replace(
                /[A-Z]/g,
                (letter: string) => `-${letter.toLowerCase()}`,
              )
            )
              serialized[name] = attribute;
          } else {
            serialized[name] = false;
          }
        }
        const className = tagName
          .split("-")
          .map((part: string) => part[0].toUpperCase() + part.slice(1))
          .join("");
        attributes.set(className, serialized);
      }
      const fs = new Proxy(compilerCtx.fs, {
        get(original, key) {
          if (key !== "writeFile") return Reflect.get(original, key);
          return (path: string, source: string, ...options: any[]) => {
            if (source.includes("from './angular-component-lib/utils'")) {
              source = source
                .replace(
                  "from './angular-component-lib/utils'",
                  "from './ssr-inputs'",
                )
                .replace(
                  "import { ProxyCmp",
                  "import { initializeSsrInputs, ProxyCmp",
                )
                .replace(
                  /(@ProxyCmp\(\{\s*)(defineCustomElementFn: define(\w+),?)/g,
                  (
                    _,
                    prefix: string,
                    registration: string,
                    className: string,
                  ) => {
                    if (!attributes.has(className))
                      throw new Error(
                        `Missing Angular SSR input metadata for ${className}`,
                      );
                    const metadata = attributes.get(className)!;
                    return Object.keys(metadata).length
                      ? `${prefix}ssrAttributes: ${JSON.stringify(metadata)},\n  ${registration}`
                      : `${prefix}${registration}`;
                  },
                )
                .replaceAll(
                  "this.el = r.nativeElement;",
                  "this.el = r.nativeElement;\n    initializeSsrInputs(this);",
                );
              source = keepPublicWrapperNames(source);
              proxiesRedirected = true;
            } else if (/[/\\]directives[/\\]index\.ts$/.test(path)) {
              source = keepPublicWrapperNames(source);
            }
            if (
              /[/\\](text|select|boolean|number)-value-accessor\.ts$/.test(path)
            ) {
              if (!source.includes("from './value-accessor'")) {
                throw new Error(
                  "Angular accessor base import changed; update withAngularSsrAccessors.",
                );
              }
              source = source.replace(
                "from './value-accessor'",
                "from './ssr-value-accessor'",
              );
              if (/[/\\]boolean-value-accessor\.ts$/.test(path)) {
                const write =
                  "this.el.nativeElement.checked = this.lastValue = value == null ? false : value;";
                if (!source.includes(write))
                  throw new Error(
                    "Angular boolean writer changed; update withAngularSsrAccessors.",
                  );
                source = source.replace(
                  write,
                  "this.writeHostProperty('checked', this.lastValue = value == null ? false : value);",
                );
              }
              redirected.add(path);
            }
            return original.writeFile(path, source, ...options);
          };
        },
      });
      await target.generator?.(config, { ...compilerCtx, fs }, buildCtx);
      if (!proxiesRedirected)
        throw new Error(
          "Angular proxy runtime import changed; update withAngularSsrAccessors.",
        );
      if (redirected.size !== 4)
        throw new Error(
          "Expected four generated Angular accessors; update withAngularSsrAccessors.",
        );
    },
  };
}
