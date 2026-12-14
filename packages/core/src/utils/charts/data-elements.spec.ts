import { PIE_SLICE_CHANGE, SPARKLINE_POINT_CHANGE, observePieSlices, observeSparklinePoints, readPieChildren, readPieSlices, readSparklineLabel, readSparklinePoints, readSparklineValue, resolveSparklineLabels } from './data-elements';

const element = (tag: string, props: Record<string, unknown> = {}) => Object.assign(document.createElement(tag), props);
const slice = (props: Record<string, unknown> = {}) => element('awc-pie-slice', props);
const point = (props: Record<string, unknown> = {}) => element('awc-sparkline-point', props);

describe('declarative pie data', () => {
  it('preserves all eight fields, explicit zero/false/empty, and separates DOM id/hidden', () => {
    const host = element('awc-pie-chart');
    const children = [{ label: 'fallback', value: 3 }];
    host.append(slice({ label: '', value: 0, color: '', selected: false, radius: 0, sliceId: '', sliceHidden: false, childSlices: children, id: 'DOM', hidden: true, unknown: 9 }));
    expect(readPieSlices(host)).toEqual([{ label: '', value: 0, color: '', selected: false, radius: 0, id: '', hidden: false, children }]);
    expect(readPieSlices(host)![0].children).toBe(children);
  });

  it('recursively overrides fallback children in DOM order and restores them after removal', () => {
    const host = element('awc-pie-chart'); const fallback = [{ label: 'fallback', value: 7, custom: 'kept' }];
    const a = slice({ label: 'A', value: 20, childSlices: fallback }); const b = slice({ label: 'B', value: 3 });
    const c = slice({ label: 'C', value: 4 }); const d = slice({ label: 'D', value: 1 });
    host.append(a); a.append(b, c); b.append(d);
    expect(readPieSlices(host)).toEqual([{ label: 'A', value: 20, children: [{ label: 'B', value: 3, children: [{ label: 'D', value: 1 }] }, { label: 'C', value: 4 }] }]);
    a.prepend(c); expect(readPieSlices(host)![0].children!.map(x => x.label)).toEqual(['C', 'B']);
    b.remove(); c.remove(); expect(readPieSlices(host)![0].children).toBe(fallback);
    a.remove(); expect(readPieSlices(host)).toBeUndefined();
  });

  it('ignores named-slot and wrapper descendants at every depth, preserving empty descriptors', () => {
    const host = element('awc-pie-chart'); const a = slice(); const named = slice({ label: 'named' }); named.setAttribute('slot', 'header');
    const wrapper = element('div'); wrapper.append(slice({ label: 'wrapped' })); a.append(named, wrapper); host.append(a);
    expect(readPieSlices(host)).toEqual([{ label: '', value: 0 }]);
    named.setAttribute('slot', ''); expect(readPieSlices(host)![0].children).toEqual([{ label: 'named', value: 0 }]);
  });

  it('decodes only valid array child fallbacks and retains typed array identity', () => {
    const data = [{ label: 'A', value: 1, children: [{ label: 'B', value: 2 }] }];
    expect(readPieChildren(data)).toBe(data); expect(readPieChildren(JSON.stringify(data))).toEqual(data);
    expect(readPieChildren(null)).toBeNull(); expect(readPieChildren('null')).toBeNull();
    for (const invalid of [undefined, '{}', 'bad', 4]) expect(readPieChildren(invalid)).toBeUndefined();
  });
});

describe('declarative sparkline data', () => {
  it.each([undefined, null, '', ' ', 'null', 'no-number', NaN, Infinity, {}, false])('keeps %p as a gap', value => {
    expect(readSparklineValue(value)).toBeNull();
  });
  it.each([[0, 0], ['0', 0], [-4.5, -4.5], ['-4.5', -4.5], ['2e2', 200]])('reads numeric %p as %p', (value, expected) => {
    expect(readSparklineValue(value)).toBe(expected);
  });
  it('preserves gap positions and resolves partial labels without discarding zero/empty/null', () => {
    const host = element('awc-sparkline'); const labels = ['Parent A', 'Parent B', 'Parent C'];
    const points = [point({ value: 0, label: 0 }), point(), point({ value: 8, label: '' }), point({ label: null }), point()];
    host.append(...points);
    const read = readSparklinePoints(host)!;
    expect(read.data).toEqual([0, null, 8, null, null]);
    expect(resolveSparklineLabels(read, labels)).toEqual([0, 'Parent B', '', null, 4]);
    for (const child of points) (child as any).label = undefined;
    expect(resolveSparklineLabels(readSparklinePoints(host), labels)).toBe(labels);
    expect(resolveSparklineLabels(undefined, labels)).toBe(labels);
    expect(resolveSparklineLabels(readSparklinePoints(host), undefined)).toBeUndefined();
  });
  it('ignores named-slot and wrapped points and tracks DOM order', () => {
    const host = element('awc-sparkline'); const a = point({ value: 1 }); const b = point({ value: 2 });
    const named = point({ value: 99 }); named.setAttribute('slot', 'named'); const wrap = element('span'); wrap.append(point({ value: 88 }));
    host.append(a, b, named, wrap); host.prepend(b);
    expect(readSparklinePoints(host)!.data).toEqual([2, 1]); a.remove(); b.remove(); expect(readSparklinePoints(host)).toBeUndefined();
  });
  it('preserves typed Date identity and decodes only exact valid SSR label envelopes', () => {
    const date = new Date('2026-01-02T03:04:05.000Z'); expect(readSparklineLabel(date)).toBe(date);
    for (const [type, value] of [['number', 0], ['string', ''], ['null', null]] as const) {
      expect(readSparklineLabel(JSON.stringify({ $awcPointLabel: type, value }))).toBe(value);
    }
    expect(readSparklineLabel(JSON.stringify({ $awcPointLabel: 'date', value: date.toISOString() }))).toEqual(date);
    expect(readSparklineLabel(null)).toBeUndefined(); expect(readSparklineLabel(undefined)).toBeUndefined();
    for (const literal of ['0', '', 'Date', '{bad', '{"$awcPointLabel":"date","value":"bad"}', '{"$awcPointLabel":"number","value":"0"}', '{"$awcPointLabel":"string","value":"x","extra":1}']) expect(readSparklineLabel(literal)).toBe(literal);
    const literal = '{"$awcPointLabel":"number","value":0}';
    expect(readSparklineLabel(JSON.stringify({ $awcPointLabel: 'string', value: literal }))).toBe(literal);
  });
});

describe('descriptor lifecycle observation', () => {
  let original: typeof MutationObserver; let deliver: MutationCallback; let disconnect: jest.Mock;
  beforeEach(() => {
    original = global.MutationObserver; disconnect = jest.fn();
    global.MutationObserver = class { constructor(callback: MutationCallback) { deliver = callback; } observe() {} disconnect = disconnect; takeRecords() { return []; } } as any;
  });
  afterEach(() => { global.MutationObserver = original; });
  const mutation = (target: Node, type = 'childList') => deliver([{ target, type } as MutationRecord], {} as MutationObserver);
  const emit = (target: Element, event: string) => target.dispatchEvent(new CustomEvent(event, { bubbles: true }));

  it('batches deep pie changes, follows slot transitions and cancels pending work on disposal', async () => {
    const host = element('awc-pie-chart'); const a = slice({ label: 'A' }); const b = slice({ label: 'B', value: 1 }); a.append(b); host.append(a);
    const changed = jest.fn(); const stop = observePieSlices(host, changed);
    (b as any).value = 2; emit(b, PIE_SLICE_CHANGE); emit(b, PIE_SLICE_CHANGE); await Promise.resolve();
    expect(changed).toHaveBeenCalledTimes(2); expect(changed.mock.calls[1][0][0].children[0].value).toBe(2);
    b.setAttribute('slot', 'named'); mutation(b, 'attributes'); await Promise.resolve(); expect(changed.mock.calls.at(-1)[0][0].children).toBeUndefined();
    b.setAttribute('slot', ''); mutation(b, 'attributes'); await Promise.resolve(); expect(changed.mock.calls.at(-1)[0][0].children[0].value).toBe(2);
    b.remove(); mutation(a); stop(); await Promise.resolve(); const count = changed.mock.calls.length; emit(a, PIE_SLICE_CHANGE); await Promise.resolve();
    expect(changed).toHaveBeenCalledTimes(count); expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('ignores wrapped or named pie branches and nested sparkline points', async () => {
    const pie = element('awc-pie-chart'); const named = slice(); named.setAttribute('slot', 'named'); const nested = slice(); named.append(nested); pie.append(named);
    const changed = jest.fn(); const stop = observePieSlices(pie, changed); emit(nested, PIE_SLICE_CHANGE); mutation(named); await Promise.resolve(); expect(changed).toHaveBeenCalledTimes(1); stop();
    const spark = element('awc-sparkline'); const a = point(); const child = point(); a.append(child); spark.append(a);
    const updated = jest.fn(); const dispose = observeSparklinePoints(spark, updated); emit(child, SPARKLINE_POINT_CHANGE); mutation(child, 'attributes'); mutation(a); await Promise.resolve(); expect(updated).toHaveBeenCalledTimes(1);
    a.remove(); mutation(spark); await Promise.resolve(); expect(updated).toHaveBeenLastCalledWith(undefined); dispose();
  });
});
