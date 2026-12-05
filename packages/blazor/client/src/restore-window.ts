import { isControlId } from "./protocol/codec";
import { PROTOCOL_VERSION } from "./protocol/messages";

/** Restore notice ceiling. The .NET IdentityMap must use the same entry limit. */
export const MAX_RESTORE_WINDOW_IDS = 512;
const emptyRelease = JSON.stringify({ protocol: PROTOCOL_VERSION, runtime: "webAssembly", controlIds: [] });
// A GUID-N contributes 32 ASCII characters, two quotes, and at most one comma.
const MAX_RELEASE_CHARS = emptyRelease.length + MAX_RESTORE_WINDOW_IDS * 35 - 1;

export function areRestoreWindowIds(value: unknown): value is readonly string[] {
  if (!Array.isArray(value) || value.length > MAX_RESTORE_WINDOW_IDS) return false;
  const ids = new Set<string>();
  for (const id of value) {
    if (!isControlId(id) || ids.has(id)) return false;
    ids.add(id);
  }
  return true;
}

export function parseRestoreWindowRelease(json: string): {
  runtime: "server" | "webAssembly";
  controlIds: readonly string[];
} {
  if (typeof json !== "string") throw new TypeError("Restore window release must be JSON text");
  if (json.length > MAX_RELEASE_CHARS) {
    throw new TypeError("Restore window release exceeds the JSON envelope limit");
  }
  const notice: unknown = JSON.parse(json);
  if (!notice || typeof notice !== "object" || Array.isArray(notice) || Object.keys(notice).length !== 3 ||
      !("protocol" in notice) || notice.protocol !== PROTOCOL_VERSION ||
      !("runtime" in notice) || (notice.runtime !== "server" && notice.runtime !== "webAssembly") ||
      !("controlIds" in notice) || !areRestoreWindowIds(notice.controlIds)) {
    throw new TypeError("Invalid restore window release");
  }
  return { runtime: notice.runtime, controlIds: notice.controlIds };
}
