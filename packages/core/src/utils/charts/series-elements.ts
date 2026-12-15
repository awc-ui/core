import type { MdChartXYSeries } from './types';

/** Internal notification; public chart interaction events stay on the parent. */
export const CHART_SERIES_CHANGE = 'mdChartSeriesChange';

/** DOM id/hidden remain standard attributes; series identity/visibility use explicit aliases. */
export const CHART_SERIES_FIELDS = {
  label: 'label', data: 'data', stroke: 'stroke', fill: 'fill', range: 'range',
  color: 'color', stack: 'stack', curve: 'curve', dash: 'dash',
  seriesHidden: 'hidden', connectNulls: 'connectNulls', showMarks: 'showMarks',
  symbol: 'symbol', pointSymbols: 'pointSymbols', pointColors: 'pointColors',
  pointWidths: 'pointWidths', overlay: 'overlay', widthRatio: 'widthRatio',
  seriesId: 'id', yAxisIndex: 'yAxisIndex', dashAfter: 'dashAfter', hollow: 'hollow',
  lineWidth: 'lineWidth', markSize: 'markSize',
} as const satisfies Record<string, keyof MdChartXYSeries>;

export type ChartSeriesElement = HTMLElement & {
  [K in keyof typeof CHART_SERIES_FIELDS]?: MdChartXYSeries[(typeof CHART_SERIES_FIELDS)[K]];
};

const isSeries = (element: Element): element is ChartSeriesElement => element.localName === 'awc-chart-series';

// React SSR and hydrate HTML carry these typed values through escaped JSON.
// Parse only structured fields: labels and other authored strings stay literal.
const structuredFields: Record<string, 'array' | 'map'> = {
  data: 'array', range: 'array', pointSymbols: 'map', pointColors: 'map', pointWidths: 'map',
};
export function readSeriesField(prop: string, value: unknown): unknown {
  if (typeof value !== 'string' || !structuredFields[prop]) return value;
  try {
    const parsed: unknown = JSON.parse(value);
    if (parsed === null) return parsed;
    return structuredFields[prop] === 'array'
      ? (Array.isArray(parsed) ? parsed : undefined)
      : (typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : undefined);
  } catch { return undefined; }
}

/** Undefined means no declarative children: preserve the parent's original series array. */
export function readChartSeries(host: HTMLElement): MdChartXYSeries[] | undefined {
  const children = Array.from(host.children).filter(child => isSeries(child) && !child.getAttribute('slot'));
  if (!children.length) return undefined;
  return children.map(child => {
    const series: Record<string, unknown> = { data: [] };
    for (const [prop, field] of Object.entries(CHART_SERIES_FIELDS)) {
      const value = readSeriesField(prop, (child as unknown as Record<string, unknown>)[prop]);
      if (value !== undefined) series[field] = value;
    }
    return series as unknown as MdChartXYSeries;
  });
}

/** Observe membership/order/slot changes and typed prop assignments; batch a burst into one refeed. */
export function observeChartSeries(host: HTMLElement, changed: (series: MdChartXYSeries[] | undefined) => void): () => void {
  let active = true;
  let queued = false;
  const refresh = () => {
    if (!active || queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (active) changed(readChartSeries(host));
    });
  };
  const onChange = (event: Event) => {
    const child = event.target as Element | null;
    if (child?.parentElement === host && isSeries(child) && !child.getAttribute('slot')) refresh();
  };
  const observer = typeof MutationObserver === 'undefined' ? undefined : new MutationObserver(records => {
    if (records.some(record => record.type === 'childList' ? record.target === host
      : record.target.nodeType === 1 && record.target.parentElement === host && isSeries(record.target as Element))) refresh();
  });
  observer?.observe(host, { childList: true, attributes: true, attributeFilter: ['slot'], subtree: true });
  host.addEventListener(CHART_SERIES_CHANGE, onChange);
  changed(readChartSeries(host));
  return () => {
    active = false;
    observer?.disconnect();
    host.removeEventListener(CHART_SERIES_CHANGE, onChange);
  };
}
