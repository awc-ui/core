export const childKeyAttribute = "data-awc-child-key";

function matches(element: Element, attributes: ReadonlyMap<string, string>, knownAttributes: readonly string[], text = ""): boolean {
  return element.textContent === text && knownAttributes.every(name => element.getAttribute(name) === (attributes.get(name) ?? null));
}

function update(element: Element, attributes: ReadonlyMap<string, string>, knownAttributes: readonly string[]): void {
  for (const name of knownAttributes) {
    const value = attributes.get(name);
    if (value === undefined) element.removeAttribute(name);
    else if (element.getAttribute(name) !== value) element.setAttribute(name, value);
  }
}

export interface KeyedChild {
  readonly key: string;
  readonly attributes: ReadonlyMap<string, string>;
  readonly text?: string;
}

/** Retains matching direct nodes through adoption and later keyed changes. */
export function createKeyedChildren(
  host: HTMLElement, tag: string, knownAttributes: readonly string[], reportPrerenderMismatch: () => void,
  { preserveExisting = false }: { preserveExisting?: boolean } = {},
) {
  let first = true;
  return (children: readonly KeyedChild[]) => {
    const existing = Array.from(host.children).filter(node => node.localName === tag);
    const byKey = new Map<string, Element>();
    const duplicates = new Set<string>();
    for (const node of existing) {
      const key = node.getAttribute(childKeyAttribute);
      if (key === null) continue;
      if (byKey.has(key)) duplicates.add(key);
      else byKey.set(key, node);
    }

    const kept = new Set<Element>();
    let cursor: Element | undefined = existing[0];
    let mismatch = false;
    for (const { key, attributes, text } of children) {
      const candidate = duplicates.has(key) ? undefined : byKey.get(key);
      const node = candidate && (!first || preserveExisting || matches(candidate, attributes, knownAttributes, text))
        ? candidate
        : host.ownerDocument.createElement(tag);
      if (first && candidate && node !== candidate) mismatch = true;
      update(node, attributes, knownAttributes);
      if (text !== undefined && node.textContent !== text) node.textContent = text;
      if (node !== cursor) {
        const container = host as HTMLElement & { moveBefore?: (element: Element, before: Element | null) => void };
        if (preserveExisting && node.parentElement === host && container.moveBefore) container.moveBefore(node, cursor ?? null);
        else host.insertBefore(node, cursor ?? null);
      }
      cursor = node.nextElementSibling ?? undefined;
      while (cursor && cursor.localName !== tag) cursor = cursor.nextElementSibling ?? undefined;
      kept.add(node);
    }
    for (const node of existing) {
      if (!kept.has(node)) {
        if (first) mismatch = true;
        node.remove();
      }
    }
    first = false;
    if (mismatch) reportPrerenderMismatch();

  };
}
