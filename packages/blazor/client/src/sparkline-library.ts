import { createActionLibrary } from "./action-library";
import { createChartSeriesProjection, prepareChartMethod } from "./charts-common";
import type { LibraryOptions } from "./library";
import type { ReconcileKind } from "./reconcile";

export function createSparklineLibrary(options: LibraryOptions, kind: ReconcileKind) {
  return createActionLibrary(options, kind, ({ host, sink, current }) => {
    const spark = host as unknown as HTMLElement & { data: readonly (number | null)[] };
    const forwardClick = (event: Event) => {
      if (!current() || !host.isConnected || event.target !== host ||
          !(event instanceof options.scope.CustomEvent) || !event.detail) return;
      const { dataIndex, value } = event.detail;
      if (!Number.isInteger(dataIndex) || dataIndex < 0 || dataIndex >= spark.data.length ||
          value !== spark.data[dataIndex]) return;

      sink.command("mdSparkClick", { dataIndex, value });
    };
    host.addEventListener("mdSparkClick", forwardClick);
    return () => host.removeEventListener("mdSparkClick", forwardClick);
  }, host => host.getAttribute("role") === "img" &&
    Boolean(host.shadowRoot?.querySelector('[part="canvas"] canvas')),
  undefined, undefined, "afterHandoff", prepareChartMethod, createChartSeriesProjection());
}
