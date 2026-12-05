import { createActionLibrary } from "./action-library";
import type { LibraryOptions } from "./library";
import type { ChildEntry, JsonObject, JsonValue } from "./protocol/messages";
import type { ReconcileKind } from "./reconcile";

type OrganizationHost = HTMLElement & { nodes: readonly JsonObject[] };

function readNodes(
  value: JsonValue, tokens: Map<string, number>, used: Set<number>, depth = 1,
): readonly JsonObject[] {
  if (!Array.isArray(value)) throw new TypeError("Invalid organization chart nodes.");
  return value.map(value => {
    if (!value || typeof value !== "object" || Array.isArray(value) || depth > 10 || tokens.size >= 256) {
      throw new TypeError("Invalid organization chart node or tree size.");
    }
    const { id, token, name, title, avatarInitials, expanded, selectable, children } = value;
    if (typeof id !== "string" || !id.trim() || tokens.has(id) ||
        typeof token !== "number" || !Number.isInteger(token) || token < 1 || token > 0xffffffff || used.has(token) ||
        typeof name !== "string" || !name.trim() ||
        (title !== undefined && typeof title !== "string") ||
        (avatarInitials !== undefined && typeof avatarInitials !== "string") ||
        (expanded !== undefined && typeof expanded !== "boolean") ||
        (selectable !== undefined && typeof selectable !== "boolean")) {
      throw new TypeError("Invalid organization chart node.");
    }
    tokens.set(id, token);
    used.add(token);
    return {
      id, name,
      ...(title === undefined ? {} : { title }),
      ...(avatarInitials === undefined ? {} : { avatarInitials }),
      ...(expanded === undefined ? {} : { expanded }),
      ...(selectable === undefined ? {} : { selectable }),
      ...(children === undefined ? {} : { children: [...readNodes(children, tokens, used, depth + 1)] }),
    };
  });
}

export function createOrganizationChartLibrary(options: LibraryOptions, kind: ReconcileKind) {
  const applied = new WeakMap<HTMLElement, { signature: string; tokens: ReadonlyMap<string, number> }>();
  return createActionLibrary(options, kind, ({ host, sink, current }) => {
    const forward = (event: Event) => {
      if (!current() || !host.isConnected || event.composedPath()[0] !== host ||
          !(event instanceof options.scope.CustomEvent)) return;
      const tokens = applied.get(host)?.tokens;
      const id: unknown = event.detail?.node?.id;
      if (!tokens || typeof id !== "string") return;
      const token = tokens.get(id);
      if (token === undefined) return;
      if (event.type === "mdNodeToggle" && typeof event.detail.expanded === "boolean") {
        sink.command("mdNodeToggle", { detail: { token, expanded: event.detail.expanded } });
      }
      if (event.type === "mdSelectionChange") {
        const selected: unknown = event.detail.selectedIds;
        if (!Array.isArray(selected)) return;
        const selectedTokens = new Set<number>();
        for (const key of selected) {
          if (typeof key !== "string") return;
          const selectedToken = tokens.get(key);
          // Core can retain IDs removed by a later tree snapshot.
          if (selectedToken !== undefined) selectedTokens.add(selectedToken);
        }
        sink.command("mdSelectionChange", { detail: { token, selectedTokens: [...selectedTokens] } });
      }
    };
    host.addEventListener("mdNodeToggle", forward);
    host.addEventListener("mdSelectionChange", forward);
    return () => {
      host.removeEventListener("mdNodeToggle", forward);
      host.removeEventListener("mdSelectionChange", forward);
    };
  }, host => {
    const roots = (host as unknown as OrganizationHost).nodes;
    if (!roots.length) return !!host.shadowRoot?.querySelector('[part="empty"]');
    const tree = host.shadowRoot?.querySelector('[role="tree"]');
    return tree?.children.length === roots.length &&
      roots.every((root, index) => tree.children[index].getAttribute("data-id") === root.id);
  }, (entries: readonly ChildEntry[]) => {
    if (entries.length !== 1 || entries[0].key !== "nodes") throw new TypeError("Missing organization chart nodes.");
    const tokens = new Map<string, number>();
    const roots = readNodes(entries[0].data.nodes, tokens, new Set());
    const signature = JSON.stringify(entries[0].data.nodes);
    return host => {
      if (applied.get(host)?.signature === signature) return;
      (host as OrganizationHost).nodes = roots;
      applied.set(host, { signature, tokens });
    };
  });
}
