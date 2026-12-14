import { createActionLibrary } from "./action-library";
import { chartIndex, chartPoint, chartRecord, createChartSeriesProjection, prepareChartMethod } from "./charts-common";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";

const charts = {
  "awc-area-chart": { shape: "category", activation: "mdAxisClick" },
  "awc-bar-chart": { shape: "category", activation: "mdBarClick" },
  "awc-line-chart": { shape: "line", activation: "mdAxisClick" },
  "awc-pie-chart": { shape: "pie", activation: "mdSliceClick" },
} as const;

export function createDataChartLibrary(options: LibraryOptions, kind: ReconcileKind) {
  const { shape, activation } = charts[kind.tag as keyof typeof charts];
  const events = shape === "pie" ? [activation] : [activation, "mdZoom"];

  return createActionLibrary(options, kind, ({ host, sink, current }) => {
    const forward = (event: Event) => {
      if (!current() || !host.isConnected || event.target !== host ||
          !(event instanceof options.scope.CustomEvent) || !chartRecord(event.detail)) return;

      if (event.type === "mdZoom") {
        const { startIndex, endIndex, reset } = event.detail;
        if (chartIndex(startIndex) && chartIndex(endIndex) && startIndex <= endIndex && typeof reset === "boolean") {
          sink.command("mdZoom", { startIndex, endIndex, reset });
        }
        return;
      }

      const { dataIndex, seriesIndex, value } = event.detail;
      if (!chartIndex(dataIndex)) return;
      if (activation === "mdAxisClick") sink.command(activation, { dataIndex });
      else if (chartIndex(seriesIndex) && chartPoint(value)) sink.command(activation, { dataIndex, seriesIndex, value });
    };
    for (const event of events) host.addEventListener(event, forward);
    return () => {
      for (const event of events) host.removeEventListener(event, forward);
    };
  }, host => host.getAttribute("role") === "figure" &&
    Boolean(host.shadowRoot?.querySelector('[part="canvas"] canvas')),
  undefined, undefined, "afterHandoff", prepareChartMethod, createChartSeriesProjection(shape));
}
