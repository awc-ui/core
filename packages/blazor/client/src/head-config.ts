const DEFAULT_ASSET_FAILURE_MS = 10_000;
const DEFAULT_ASSET_SLOW_MS = 2_000;
const MAX_TIMER_MS = 2_147_483_647;

function readTimer(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_TIMER_MS
    ? value : fallback;
}

function readConfig(document: Pick<Document, "querySelector">): Record<string, unknown> {
  const content = document.querySelector('meta[name="awc-config"]')?.getAttribute("content");
  let config: Record<string, unknown> = {};
  if (content && content.length <= 1024) {
    try {
      const parsed: unknown = JSON.parse(content);
      if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
        config = parsed as Record<string, unknown>;
      }
    } catch { /* Use the MdHead defaults for unusable configuration. */ }
  }
  return config;
}

/** Reads the asset deadlines in whole browser-timer milliseconds. */
export function readAssetWaits(document: Pick<Document, "querySelector">): {
  failureMs: number;
  slowMs: number | undefined;
} {
  const config = readConfig(document);
  const failureMs = readTimer(Object.hasOwn(config, "assetFailureMs") ? config.assetFailureMs : undefined, DEFAULT_ASSET_FAILURE_MS);
  const threshold = readTimer(Object.hasOwn(config, "assetSlowMs") ? config.assetSlowMs : undefined, DEFAULT_ASSET_SLOW_MS);
  const slowMs = failureMs <= 1 ? undefined : threshold < failureMs ? threshold : failureMs - 1;
  return { failureMs, slowMs };
}

/** Reads the MdHead asset failure ceiling. */
export function readAssetFailureMs(document: Pick<Document, "querySelector">): number {
  return readAssetWaits(document).failureMs;
}

export function readAbandonmentMs(document: Pick<Document, "querySelector">): number {
  return readTimer(readConfig(document).abandonmentMs, 30_000);
}

/** The browser guard allows the binding owner to reach its typed decision first. */
export function readSubmitWaits(document: Document): { guardMs: number; heldGuardMs: number } {
  const config = readConfig(document);
  const guard = (value: unknown, fallback: number) => Math.min(MAX_TIMER_MS, readTimer(value, fallback) + 5_000);
  return { guardMs: guard(config.submitFlushMs, 1_000), heldGuardMs: guard(config.abandonmentMs, 30_000) };
}
