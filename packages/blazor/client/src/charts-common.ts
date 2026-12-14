import type { JsonValue } from "./protocol/messages";
import type { Presentation } from "./protocol/presentation";

const maxPoints = 16_384; // Matches ChartDataWire.MaxPoints.
const maxSeries = 128;
const zoomCharts = new Set(["awc-area-chart", "awc-bar-chart", "awc-line-chart"]);

interface ChartHost extends HTMLElement {
  refreshTheme(): Promise<void>;
  resize(): Promise<void>;
  setZoom(startIndex: number, endIndex: number): Promise<void>;
  resetZoom(): Promise<void>;
}

export function chartIndex(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < maxPoints;
}

/** Prepare only reviewed methods. The attachment must still own the Core host when the call starts. */
export function prepareChartMethod(host: HTMLElement, name: string, args: readonly JsonValue[]) {
  const chart = host as ChartHost;
  let invoke: () => Promise<void>;
  if (name === "setZoom" && zoomCharts.has(host.localName)) {
    const [start, end] = args;
    if (args.length !== 2 || !chartIndex(start) || !chartIndex(end) || start >= end) return;
    invoke = () => chart.setZoom(start, end);
  } else {
    if (args.length) return;
    if (name === "resize") invoke = () => chart.resize();
    else if (name === "refreshTheme") invoke = () => chart.refreshTheme();
    else if (name === "resetZoom" && zoomCharts.has(host.localName)) invoke = () => chart.resetZoom();
    else return;
  }

  const shell = host.parentElement;
  const control = shell?.getAttribute("data-awc-id");
  const attach = shell?.getAttribute("data-awc-attach");

  return async (): Promise<null> => {
    if (!host.isConnected || shell?.localName !== "awc-shell" || host.parentElement !== shell ||
        shell.getAttribute("data-awc-kind") !== host.localName ||
        shell.getAttribute("data-awc-mode") !== "shell" ||
        !control || !attach || shell.getAttribute("data-awc-id") !== control ||
        shell.getAttribute("data-awc-attach") !== attach) {
      throw new Error("The Core chart is outside its owning Shell connection.");
    }

    if (!host.shadowRoot?.querySelector('[part="canvas"] canvas')) {
      throw new Error("The Core chart has no rendered canvas.");
    }
    const result = await invoke();
    if (result !== undefined) throw new TypeError("Invalid Core chart method result.");
    return null;
  };
}

export function chartPoint(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value));
}

export function chartRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasFields(record: Record<string, unknown>, fields: readonly string[]): boolean {
  return Object.keys(record).every(name => fields.includes(name));
}

function metadataFields(record: Record<string, unknown>, name: string): boolean {
  return hasFields(record, ["id", "label", "color", name]) &&
    [record.id, record.label, record.color].every(value => value === undefined || typeof value === "string");
}

type ChartDataKind = "sparkline" | "category" | "line" | "pie";

function readChartData(wire: string, shape: ChartDataKind): unknown[] {
  const points: unknown = JSON.parse(wire);
  if (!Array.isArray(points) || points.length > maxPoints) throw new TypeError("Chart data requires a bounded array.");

  if (shape === "sparkline") {
    if (points.every(chartPoint)) return points;
  } else if (shape === "pie") {
    if (points.every(item => chartRecord(item) && metadataFields(item, "value") &&
        typeof item.label === "string" && typeof item.value === "number" &&
        Number.isFinite(item.value) && item.value >= 0)) return points;
  } else if (points.length <= maxSeries) {
    let count = 0;
    const valid = points.every(item => {
      if (!chartRecord(item) || !metadataFields(item, "data") || !Array.isArray(item.data)) return false;
      count += item.data.length;
      return count <= maxPoints && item.data.every(point => shape === "category" ? chartPoint(point) :
        chartRecord(point) && hasFields(point, ["x", "y"]) && typeof point.x === "number" &&
        Number.isFinite(point.x) && chartPoint(point.y));
    });
    if (valid) return points;
  }
  throw new TypeError("Chart data does not match the reviewed chart schema.");
}

/** Project a validated chart value without widening the shared control value protocol. */
export function createChartSeriesProjection(shape: ChartDataKind = "sparkline") {
  const applied = new WeakMap<HTMLElement, string>();
  const name = shape === "category" || shape === "line" ? "series" : "data";
  return (presentation: Presentation) => {
    const properties = new Map(presentation.properties);
    const wire = properties.get(name);
    if (typeof wire !== "string") throw new TypeError("Chart data requires an encoded array.");

    const points = readChartData(wire, shape);
    properties.delete(name);

    return {
      presentation: { ...presentation, properties },
      apply(host: HTMLElement) {
        if (!host.isConnected || applied.get(host) === wire) return;
        (host as HTMLElement & { data?: unknown[]; series?: unknown[] })[name] = points;
        applied.set(host, wire);
      },
    };
  };
}
