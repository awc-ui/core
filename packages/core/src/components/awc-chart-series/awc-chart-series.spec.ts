import { newSpecPage } from '@stencil/core/testing';
import { MdChartSeries } from './awc-chart-series';
import { MdLineChart } from '../awc-line-chart/awc-line-chart';
import { MdAreaChart } from '../awc-area-chart/awc-area-chart';
import { MdBarChart } from '../awc-bar-chart/awc-bar-chart';
import { CHART_SERIES_CHANGE, readChartSeries } from '../../utils/charts/series-elements';
import { installCanvas } from '../../utils/charts/engine/test-utils/canvas-harness';

const authored = {
  label: 'Sales', data: [12, null, 30], stroke: false, fill: false, range: [[0, 2], null], color: 'error',
  stack: 'group-a', curve: 'linear', dash: 'dotted', seriesHidden: false, connectNulls: false,
  showMarks: false, symbol: 'diamond', pointSymbols: { 0: 'square' }, pointColors: { 0: 'error' },
  pointWidths: { 0: 2 }, overlay: false, widthRatio: 0, seriesId: 'sales', yAxisIndex: 0,
  dashAfter: 0, hollow: false, lineWidth: 0, markSize: 0,
};

describe('awc-chart-series public properties', () => {
  it('has no visible content and leaves optional fields unset', async () => {
    const page = await newSpecPage({ components: [MdChartSeries], html: '<awc-chart-series></awc-chart-series>' });
    expect(page.root!.shadowRoot!.textContent).toBe('');
    expect((page.root as any).data).toEqual([]);
    for (const key of Object.keys(authored).filter(key => key !== 'data')) expect((page.root as any)[key]).toBeUndefined();
  });

  it('restores typed structured props from SSR attributes and allows a later empty-array override', async () => {
    const page = await newSpecPage({ components: [MdChartSeries], html: `<awc-chart-series data="[11,null,33]" range='[[1,2],null]' point-symbols='{"0":"diamond"}' point-colors='{"0":"#123456"}' point-widths='{"0":0}'></awc-chart-series>` });
    const descriptor = page.root as any;
    expect(descriptor.data).toEqual([11, null, 33]);
    expect(descriptor.range).toEqual([[1, 2], null]);
    expect(descriptor.pointSymbols).toEqual({ 0: 'diamond' });
    expect(descriptor.pointColors).toEqual({ 0: '#123456' });
    expect(descriptor.pointWidths).toEqual({ 0: 0 });
    descriptor.pointColors = undefined; await page.waitForChanges();
    expect(descriptor.pointColors).toBeUndefined();
    descriptor.setAttribute('point-colors', '{"1":"#654321"}'); await page.waitForChanges();
    expect(descriptor.pointColors).toEqual({ 1: '#654321' });
    descriptor.removeAttribute('point-colors'); await page.waitForChanges();
    expect(descriptor.pointColors).toBeUndefined();
    const changed = jest.fn(); descriptor.addEventListener(CHART_SERIES_CHANGE, changed);
    descriptor.setAttribute('data', '[22,44]'); await page.waitForChanges();
    expect(descriptor.data).toEqual([22, 44]); expect(changed).toHaveBeenCalledTimes(1);
    descriptor.data = []; await page.waitForChanges();
    expect(descriptor.data).toEqual([]); expect(changed).toHaveBeenCalledTimes(2);
    descriptor.setAttribute('data', 'invalid'); await page.waitForChanges();
    expect(descriptor.data).toEqual([]); expect(changed).toHaveBeenCalledTimes(3);
  });

  it.each(Object.entries(authored))('notifies its parent when %s is reassigned', async (key, value) => {
    const page = await newSpecPage({ components: [MdChartSeries], html: '<awc-chart-series></awc-chart-series>' });
    const changed = jest.fn(); page.root!.addEventListener(CHART_SERIES_CHANGE, changed);
    (page.root as any)[key] = value; await page.waitForChanges();
    expect((page.root as any)[key]).toEqual(value); expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.calls[0][0].bubbles).toBe(true);
    expect(changed.mock.calls[0][0].composed).toBe(true);
  });

  it('notifies for scalar attribute changes and preserves explicit false/zero', async () => {
    const page = await newSpecPage({ components: [MdChartSeries], html: '<awc-chart-series></awc-chart-series>' });
    const changed = jest.fn(); page.root!.addEventListener(CHART_SERIES_CHANGE, changed);
    page.root!.setAttribute('series-hidden', 'false');
    page.root!.setAttribute('line-width', '0');
    page.root!.setAttribute('label', 'Renamed');
    await page.waitForChanges();
    expect((page.root as any).seriesHidden).toBe(false); expect((page.root as any).lineWidth).toBe(0);
    expect((page.root as any).label).toBe('Renamed'); expect(changed).toHaveBeenCalledTimes(3);
  });

  it('maps scalar attributes while keeping native id/hidden separate from series identity/visibility', async () => {
    const page = await newSpecPage({ components: [MdChartSeries], html: '<awc-chart-series id="dom-id" hidden series-id="data-id" series-hidden="false" label="Series" line-width="0" show-marks="false"></awc-chart-series>' });
    const wrapper = document.createElement('div'); wrapper.append(page.root!);
    expect(readChartSeries(wrapper)).toEqual([{ data: [], id: 'data-id', hidden: false, label: 'Series', lineWidth: 0, showMarks: false }]);
    expect(page.root!.id).toBe('dom-id'); expect(page.root!.hidden).toBe(true);
  });
});

describe.each([
  ['line', MdLineChart], ['area', MdAreaChart], ['bar', MdBarChart],
] as const)('awc-%s-chart declarative series', (kind, Component) => {
  let restore: () => void;
  let originalObserver: typeof MutationObserver;
  let membershipChanged: (host: HTMLElement) => void;
  beforeEach(() => {
    ({ restore } = installCanvas());
    originalObserver = global.MutationObserver;
    const observers: { host: Node; callback: MutationCallback; active: boolean }[] = [];
    global.MutationObserver = class {
      private entry?: typeof observers[number];
      constructor(private callback: MutationCallback) {}
      observe(host: Node, options: MutationObserverInit) {
        if (options.childList) { this.entry = { host, callback: this.callback, active: true }; observers.push(this.entry); }
      }
      disconnect() { if (this.entry) this.entry.active = false; }
      takeRecords() { return []; }
    } as any;
    membershipChanged = host => observers.filter(o => o.active && o.host === host).forEach(o => o.callback([{ type: 'childList', target: host } as unknown as MutationRecord], {} as MutationObserver));
  });
  afterEach(() => { restore(); global.MutationObserver = originalObserver; });
  async function create(children = '<awc-chart-series series-id="sales" label="Sales"></awc-chart-series><awc-chart-series series-id="costs" label="Costs"></awc-chart-series>') {
    const page = await newSpecPage({ components: [Component, MdChartSeries], html: `<awc-${kind}-chart label="Chart title" no-animation stack="none">${children}</awc-${kind}-chart>` });
    const host = page.root as any;
    const plot = host.shadowRoot.querySelector('[part="canvas"]') as HTMLElement;
    const rect = () => ({ width: 600, height: 360, x: 0, y: 0, left: 0, top: 0, right: 600, bottom: 360, toJSON: () => ({}) }) as DOMRect;
    host.getBoundingClientRect = rect; plot.getBoundingClientRect = rect;
    host.xAxis = { data: ['Jan', 'Feb', 'Mar'] };
    const series = Array.from(host.children).filter((el: any) => el.localName === 'awc-chart-series') as any[];
    await page.waitForChanges();
    return { page, host, plot, series, instance: page.rootInstance as any };
  }

  it('renders child data in its engine/a11y summary, preserves multiple series and emits child series IDs', async () => {
    const { page, host, plot, series } = await create();
    const fallback = [{ id: 'legacy', label: 'Legacy', data: [99] }]; host.series = fallback;
    series[0].data = [12, 18, 30]; series[1].data = [8, null, 11];
    await page.waitForChanges(); await host.resize();
    expect(host.series).toBe(fallback);
    expect(host.getAttribute('aria-label')).toContain('Chart title'); expect(host.getAttribute('aria-label')).toContain('2 series');
    const table = host.shadowRoot.querySelector('table').textContent;
    expect(table).toContain('Sales'); expect(table).toContain('Costs'); expect(table).toContain('30'); expect(table).not.toContain('Legacy');
    const engine = await host.getInstance(); expect(engine.getScene()).toBeTruthy();
    expect(engine.getScene().legend.map((item: any) => item.label)).toEqual(['Sales', 'Costs']);
    const legendClick = jest.fn(); host.addEventListener('mdLegendClick', legendClick);
    host.shadowRoot.querySelector('button[data-series-index="1"]').click(); await page.waitForChanges();
    expect(legendClick).toHaveBeenCalled(); expect(legendClick.mock.calls.at(-1)[0].detail).toEqual({ seriesIndex: 1, seriesId: 'costs', selected: false });
  });

  it('updates immutable data and optional fields, retains parent defaults when an override is cleared', async () => {
    const { page, host, series, instance } = await create('<awc-chart-series label="Sales"></awc-chart-series>');
    host.lineWidth = 4; series[0].data = [1, 2]; series[0].lineWidth = 0; series[0].seriesHidden = false;
    await page.waitForChanges();
    expect(instance.effectiveSeries).toEqual([{ label: 'Sales', data: [1, 2], lineWidth: 0, hidden: false }]);
    const previous = instance.effectiveSeries;
    series[0].data = [...series[0].data, 3]; series[0].lineWidth = undefined;
    await page.waitForChanges();
    expect(instance.effectiveSeries).not.toBe(previous);
    expect(instance.effectiveSeries).toEqual([{ label: 'Sales', data: [1, 2, 3], hidden: false }]);
    expect(host.shadowRoot.querySelector('table').textContent).toContain('3');
    expect(host.lineWidth).toBe(4);
  });

  it('follows child order, keeps an empty descriptor authoritative and restores the latest legacy array on removal', async () => {
    const { page, host, series, instance } = await create();
    host.series = [{ label: 'Old fallback', data: [1] }];
    series[0].data = [12]; series[1].data = [8]; await page.waitForChanges();
    host.prepend(series[1]); membershipChanged(host); await page.waitForChanges();
    expect(instance.effectiveSeries.map((s: any) => s.label)).toEqual(['Costs', 'Sales']);
    series[1].remove(); membershipChanged(host); await page.waitForChanges();
    series[0].data = []; await page.waitForChanges();
    expect(instance.effectiveSeries).toEqual([{ label: 'Sales', id: 'sales', data: [] }]);
    const latest = [{ label: 'New fallback', data: [77], custom: 'preserved' }]; host.series = latest;
    series[0].remove(); membershipChanged(host); await page.waitForChanges();
    expect(instance.effectiveSeries).toBe(latest);
    expect(host.shadowRoot.querySelector('table').textContent).toContain('77');
    host.series = []; await page.waitForChanges();
    expect(host.shadowRoot.querySelector('[part="empty"]')).toBeTruthy();
  });

  it('ignores nested and named-slot descriptors and preserves the legacy fallback unchanged', async () => {
    const { page, host, instance } = await create('<div><awc-chart-series label="Nested"></awc-chart-series></div><awc-chart-series slot="header" label="Header"></awc-chart-series>');
    const fallback = [{ id: 'legacy', label: 'Legacy', data: [99], custom: 'untouched' }]; host.series = fallback;
    await page.waitForChanges();
    expect(instance.effectiveSeries).toBe(fallback); expect(host.shadowRoot.querySelector('table').textContent).toContain('Legacy');
  });
});

it('retains line-chart XY data and independent series coordinates', async () => {
  const { restore } = installCanvas();
  try {
    const page = await newSpecPage({ components: [MdLineChart, MdChartSeries], html: '<awc-line-chart no-animation><awc-chart-series label="Irregular"></awc-chart-series></awc-line-chart>' });
    const host = page.root as any; const child = host.querySelector('awc-chart-series');
    host.xAxis = { scale: 'value' }; child.data = [{ x: 2, y: 10 }, [5, 20]];
    await page.waitForChanges();
    expect((page.rootInstance as any).effectiveSeries[0].data).toEqual([{ x: 2, y: 10 }, [5, 20]]);
    const table = host.shadowRoot.querySelector('table').textContent; expect(table).toContain('10'); expect(table).toContain('20');
  } finally { restore(); }
});
