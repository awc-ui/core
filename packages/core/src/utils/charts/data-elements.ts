import type { MdPieDatum } from '../../components/awc-pie-chart/awc-pie-chart.types';
import type { MdChartAxisValue } from './types';

/** Internal notifications; public interaction events stay on the chart. */
export const PIE_SLICE_CHANGE = 'mdPieSliceChange';
export const SPARKLINE_POINT_CHANGE = 'mdSparklinePointChange';
export const PIE_SLICE_FIELDS = {
  label: 'label', value: 'value', color: 'color', selected: 'selected', radius: 'radius',
  sliceId: 'id', sliceHidden: 'hidden', childSlices: 'children',
} as const satisfies Record<string, keyof MdPieDatum>;

const directChildren = (host: Element, tag: string) => Array.from(host.children)
  .filter(child => child.localName === tag && !child.getAttribute('slot'));

/** Pure HTML/SSR decoder; typed arrays retain their identity. */
export function readPieChildren(value: unknown): MdPieDatum[] | null | undefined {
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return undefined; }
  }
  return value === null || Array.isArray(value) ? value : undefined;
}

/** No descriptors means the caller must keep its legacy array unchanged. */
export function readPieSlices(host: Element): MdPieDatum[] | undefined {
  const children = directChildren(host, 'awc-pie-slice');
  if (!children.length) return undefined;
  return children.map(child => {
    const props = child as unknown as Record<string, unknown>;
    const datum: Record<string, unknown> = { label: '', value: 0 };
    for (const [prop, field] of Object.entries(PIE_SLICE_FIELDS)) {
      const value = prop === 'childSlices' ? readPieChildren(props[prop]) : props[prop];
      if (value !== undefined) datum[field] = value;
    }
    const nested = readPieSlices(child);
    if (nested !== undefined) datum.children = nested;
    return datum as unknown as MdPieDatum;
  });
}

/** A missing, removed or explicit null attribute is a gap, never numeric zero. */
export function readSparklineValue(value: unknown): number | null {
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text || text === 'null') return null;
    value = Number(text);
  }
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Preserve label types through SSR without treating ordinary HTML text as JSON. */
export function readSparklineLabel(value: unknown): unknown {
  if (value == null) return undefined;
  if (typeof value !== 'string') return value;
  try {
    const envelope: unknown = JSON.parse(value);
    if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) return value;
    const record = envelope as Record<string, unknown>;
    if (Object.keys(record).length !== 2 || !Object.prototype.hasOwnProperty.call(record, '$awcPointLabel') || !Object.prototype.hasOwnProperty.call(record, 'value')) return value;
    if (record.$awcPointLabel === 'string' && typeof record.value === 'string') return record.value;
    if (record.$awcPointLabel === 'number' && typeof record.value === 'number' && Number.isFinite(record.value)) return record.value;
    if (record.$awcPointLabel === 'null' && record.value === null) return null;
    if (record.$awcPointLabel === 'date' && typeof record.value === 'string') {
      const date = new Date(record.value);
      if (Number.isFinite(date.getTime()) && date.toISOString() === record.value) return date;
    }
  } catch { /* An ordinary HTML label is a literal string. */ }
  return value;
}

export interface SparklinePoints {
  data: (number | null)[];
  labels: (MdChartAxisValue | undefined)[];
}
export function readSparklinePoints(host: Element): SparklinePoints | undefined {
  const children = directChildren(host, 'awc-sparkline-point');
  if (!children.length) return undefined;
  return {
    data: children.map(child => readSparklineValue((child as unknown as { value?: unknown }).value)),
    labels: children.map(child => (child as unknown as { label?: MdChartAxisValue }).label),
  };
}

/** Child labels are partial overrides; entirely omitted labels preserve identity. */
export function resolveSparklineLabels(points: SparklinePoints | undefined, labels: MdChartAxisValue[] | undefined): MdChartAxisValue[] | undefined {
  if (!points || !points.labels.some(label => label !== undefined)) return labels;
  return points.labels.map((label, index) => label !== undefined ? label : labels?.[index] !== undefined ? labels[index] : index);
}

/** Observe only valid descriptor chains, including pie descendants at any depth. */
function observeData<T>(host: HTMLElement, tag: string, event: string, recursive: boolean, read: (host: HTMLElement) => T, changed: (value: T) => void): () => void {
  let active = true;
  let queued = false;
  const belongs = (node: Element | null): boolean => {
    if (node === host) return true;
    while (node && node !== host) {
      if (node.localName !== tag || node.getAttribute('slot')) return false;
      node = node.parentElement;
      if (!recursive) return node === host;
    }
    return node === host;
  };
  const refresh = () => {
    if (!active || queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; if (active) changed(read(host)); });
  };
  const onChange = (notification: Event) => {
    const target = notification.target as Element | null;
    if (target?.localName === tag && belongs(target)) refresh();
  };
  const observer = typeof MutationObserver === 'undefined' ? undefined : new MutationObserver(records => {
    if (records.some(record => record.type === 'childList'
      ? record.target === host || (recursive && record.target.nodeType === 1 && belongs(record.target as Element))
      : record.target.nodeType === 1 && (record.target as Element).localName === tag && (record.target.parentElement === host || (recursive && belongs(record.target.parentElement))))) refresh();
  });
  observer?.observe(host, { childList: true, attributes: true, attributeFilter: ['slot'], subtree: true });
  host.addEventListener(event, onChange);
  changed(read(host));
  return () => { active = false; observer?.disconnect(); host.removeEventListener(event, onChange); };
}

export const observePieSlices = (host: HTMLElement, changed: (slices: MdPieDatum[] | undefined) => void) =>
  observeData(host, 'awc-pie-slice', PIE_SLICE_CHANGE, true, readPieSlices, changed);
export const observeSparklinePoints = (host: HTMLElement, changed: (points: SparklinePoints | undefined) => void) =>
  observeData(host, 'awc-sparkline-point', SPARKLINE_POINT_CHANGE, false, readSparklinePoints, changed);
