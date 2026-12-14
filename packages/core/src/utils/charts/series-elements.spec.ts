import { CHART_SERIES_CHANGE, CHART_SERIES_FIELDS, observeChartSeries, readChartSeries } from './series-elements';

describe('declarative chart series resolution', () => {
  let host: HTMLElement;
  beforeEach(() => { host = document.createElement('awc-line-chart'); });
  const child = (props: Record<string, unknown> = {}) => Object.assign(document.createElement('awc-chart-series'), props);

  it('preserves every public series field, including false, zero, empty and null values', () => {
    const values = {
      label: '', data: [0, null], stroke: false, fill: false, range: [[0, 2], null], color: '',
      stack: '', curve: 'linear', dash: 'dotted', seriesHidden: false, connectNulls: false,
      showMarks: false, symbol: 'none', pointSymbols: { 0: 'diamond' }, pointColors: { 0: 'error' },
      pointWidths: { 0: 0 }, overlay: false, widthRatio: 0, seriesId: '', yAxisIndex: 0,
      dashAfter: 0, hollow: false, lineWidth: 0, markSize: 0,
    };
    expect(Object.keys(values)).toHaveLength(24);
    host.append(child(values));
    expect(readChartSeries(host)).toEqual([Object.fromEntries(Object.entries(values).map(([key, value]) => [CHART_SERIES_FIELDS[key as keyof typeof values], value]))]);
    (host.firstElementChild as any).color = null;
    expect(readChartSeries(host)![0].color).toBeNull();
  });

  it('decodes only structured SSR fields while keeping typed references and literal strings intact', () => {
    const typed = [11, null, 33];
    const values = { data: typed, range: [[1, 2], null], pointSymbols: { 0: 'diamond' }, pointColors: { 0: '#123456' }, pointWidths: { 0: 0 } };
    host.append(child(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, JSON.stringify(value)]))));
    expect(readChartSeries(host)).toEqual([values]);
    const descriptor = host.firstElementChild as any;
    descriptor.data = typed;
    descriptor.label = '[11,22,33]';
    expect(readChartSeries(host)![0].data).toBe(typed);
    expect(readChartSeries(host)![0].label).toBe('[11,22,33]');
    descriptor.data = [];
    expect(readChartSeries(host)![0].data).toEqual([]);
  });

  it.each(['invalid JSON', '42', '{}', '"text"'])('rejects malformed or wrong-shape JSON array data: %s', value => {
    host.append(child({ data: value, range: value }));
    expect(readChartSeries(host)).toEqual([{ data: [] }]);
  });

  it.each(['invalid JSON', '42', '[]', '"text"'])('rejects malformed or wrong-shape JSON maps: %s', value => {
    host.append(child({ pointSymbols: value, pointColors: value, pointWidths: value }));
    expect(readChartSeries(host)).toEqual([{ data: [] }]);
  });

  it('preserves explicit JSON null rather than interpreting it as an absent field', () => {
    host.append(child({ range: 'null', pointColors: 'null' }));
    expect(readChartSeries(host)).toEqual([{ data: [], range: null, pointColors: null }]);
  });

  it('defaults only data and excludes DOM id/hidden, unknown fields, nested and named-slot descriptors', () => {
    const direct = child({ id: 'dom-id', hidden: true, unknown: 42 });
    host.append(direct);
    const nested = document.createElement('div'); nested.append(child({ label: 'Nested' })); host.append(nested);
    const named = child({ label: 'Header' }); named.setAttribute('slot', 'header'); host.append(named);
    expect(readChartSeries(host)).toEqual([{ data: [] }]);
    direct.remove(); expect(readChartSeries(host)).toBeUndefined();
    named.setAttribute('slot', ''); expect(readChartSeries(host)).toEqual([{ label: 'Header', data: [] }]);
  });

  it('keeps DOM ordering, accepts an empty descriptor and falls back only after every eligible child is removed', () => {
    const a = child({ label: 'A', data: [1] }); const b = child();
    host.append(a, b); expect(readChartSeries(host)).toEqual([{ label: 'A', data: [1] }, { data: [] }]);
    host.prepend(b); expect(readChartSeries(host)).toEqual([{ data: [] }, { label: 'A', data: [1] }]);
    b.remove(); a.remove(); expect(readChartSeries(host)).toBeUndefined();
  });

  describe('change observation', () => {
    let original: typeof MutationObserver;
    let deliver: MutationCallback;
    let disconnected: jest.Mock;
    let observed: jest.Mock;
    beforeEach(() => {
      original = global.MutationObserver;
      disconnected = jest.fn(); observed = jest.fn();
      global.MutationObserver = class {
        constructor(callback: MutationCallback) { deliver = callback; }
        observe = observed; disconnect = disconnected; takeRecords() { return []; }
      } as any;
    });
    afterEach(() => { global.MutationObserver = original; });
    const mutation = (type: string, target: Node) => deliver([{ type, target } as MutationRecord], {} as MutationObserver);
    const notify = (element: HTMLElement) => element.dispatchEvent(new CustomEvent(CHART_SERIES_CHANGE, { bubbles: true }));
    const flush = async () => { await Promise.resolve(); };

    it('coalesces typed updates, observes membership/slot changes and cancels a pending update on dispose', async () => {
      const a = child({ data: [1] }); host.append(a);
      const changed = jest.fn(); const stop = observeChartSeries(host, changed);
      expect(changed).toHaveBeenLastCalledWith([{ data: [1] }]);
      expect(observed).toHaveBeenCalledWith(host, { childList: true, attributes: true, attributeFilter: ['slot'], subtree: true });
      Object.assign(a, { data: [2], label: 'Updated' }); notify(a); notify(a);
      expect(changed).toHaveBeenCalledTimes(1); await flush();
      expect(changed).toHaveBeenCalledTimes(2); expect(changed).toHaveBeenLastCalledWith([{ label: 'Updated', data: [2] }]);
      a.setAttribute('slot', 'header'); mutation('attributes', a); await flush();
      expect(changed).toHaveBeenLastCalledWith(undefined);
      a.setAttribute('slot', ''); mutation('attributes', a); await flush();
      expect(changed).toHaveBeenLastCalledWith([{ label: 'Updated', data: [2] }]);
      a.remove(); mutation('childList', host); await flush();
      expect(changed).toHaveBeenLastCalledWith(undefined);
      host.append(a); mutation('childList', host); const count = changed.mock.calls.length;
      stop(); await flush(); notify(a); await flush();
      expect(changed).toHaveBeenCalledTimes(count); expect(disconnected).toHaveBeenCalledTimes(1);
    });

    it('ignores nested descriptor notifications and unrelated descendant mutations', async () => {
      const wrapper = document.createElement('div'); const nested = child({ data: [1] }); wrapper.append(nested); host.append(wrapper);
      const changed = jest.fn(); const stop = observeChartSeries(host, changed);
      notify(nested); mutation('childList', wrapper); mutation('attributes', nested); await flush();
      expect(changed).toHaveBeenCalledTimes(1); expect(changed).toHaveBeenLastCalledWith(undefined); stop();
    });
  });
});
