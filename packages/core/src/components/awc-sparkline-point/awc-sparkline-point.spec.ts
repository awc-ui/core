import { newSpecPage } from '@stencil/core/testing';
import { MdSparklinePoint } from './awc-sparkline-point';
import { MdSparkline } from '../awc-sparkline/awc-sparkline';
import { SPARKLINE_POINT_CHANGE } from '../../utils/charts/data-elements';
import { installCanvas } from '../../utils/charts/engine/test-utils/canvas-harness';

it('keeps omitted/removed/literal-null values as typed gaps and notifies once per update', async () => {
  const page = await newSpecPage({ components: [MdSparklinePoint], html: '<awc-sparkline-point></awc-sparkline-point>' });
  const child = page.root as any; expect(child.value).toBeNull(); expect(child.label).toBeUndefined(); expect(child.shadowRoot.textContent).toBe('');
  const changed = jest.fn(); child.addEventListener(SPARKLINE_POINT_CHANGE, changed);
  child.setAttribute('value', '0'); await page.waitForChanges(); expect(child.value).toBe(0);
  child.setAttribute('value', 'null'); await page.waitForChanges(); expect(child.value).toBeNull();
  child.value = 6; await page.waitForChanges(); child.removeAttribute('value'); await page.waitForChanges(); expect(child.value).toBeNull(); expect(changed).toHaveBeenCalledTimes(4);
});

it('restores SSR label types and preserves ordinary HTML, lookalike strings and optional removal', async () => {
  const page = await newSpecPage({ components: [MdSparklinePoint], html: '<awc-sparkline-point label="0" value="null"></awc-sparkline-point>' });
  const child = page.root as any; expect(child.label).toBe('0');
  for (const [type, value] of [['number', 0], ['string', ''], ['null', null]] as const) { child.setAttribute('label', JSON.stringify({ $awcPointLabel: type, value })); await page.waitForChanges(); expect(child.label).toBe(value); }
  const date = new Date('2026-01-02T03:04:05.000Z'); child.setAttribute('label', JSON.stringify({ $awcPointLabel: 'date', value: date.toISOString() })); await page.waitForChanges(); expect(child.label).toEqual(date);
  child.label = date; await page.waitForChanges(); expect(child.label).toBe(date);
  const literal = '{"$awcPointLabel":"number","value":0}'; child.setAttribute('label', JSON.stringify({ $awcPointLabel: 'string', value: literal })); await page.waitForChanges(); expect(child.label).toBe(literal);
  child.removeAttribute('label'); await page.waitForChanges(); expect(child.label).toBeUndefined();
});

describe('sparkline descriptor integration', () => {
  let restore: () => void; let originalObserver: typeof MutationObserver; let membershipChanged: (host: HTMLElement) => void;
  beforeEach(() => {
    ({ restore } = installCanvas()); originalObserver = global.MutationObserver;
    const observers: { host: Node; callback: MutationCallback; active: boolean }[] = [];
    global.MutationObserver = class { private entry?: typeof observers[number]; constructor(private callback: MutationCallback) {} observe(host: Node, options: MutationObserverInit) { if (options.childList) { this.entry = { host, callback: this.callback, active: true }; observers.push(this.entry); } } disconnect() { if (this.entry) this.entry.active = false; } takeRecords() { return []; } } as any;
    membershipChanged = host => observers.filter(o => o.active && o.host === host).forEach(o => o.callback([{ target: host, type: 'childList' } as unknown as MutationRecord], {} as MutationObserver));
  });
  afterEach(() => { restore(); global.MutationObserver = originalObserver; });

  it.each(['line', 'area', 'bar'])('preserves point indices, partial labels and mdSparkClick for %s', async variant => {
    const page = await newSpecPage({ components: [MdSparkline, MdSparklinePoint], html: `<awc-sparkline variant="${variant}" no-animation><awc-sparkline-point value="0"></awc-sparkline-point><awc-sparkline-point></awc-sparkline-point><awc-sparkline-point value="8"></awc-sparkline-point></awc-sparkline>` });
    const host = page.root as any; const instance = page.rootInstance as any; const points = [...host.children];
    const data = [99]; const labels = ['Parent A', 'Parent B', 'Parent C']; host.data = data; host.labels = labels; await page.waitForChanges();
    expect(host.data).toBe(data); expect(host.labels).toBe(labels); expect(instance.effectiveData).toEqual([0, null, 8]); expect(instance.effectiveLabels).toBe(labels);
    const engine = await host.getInstance(); const updated = jest.spyOn(engine, 'setSpec');
    points[0].label = 0; points[2].label = ''; await page.waitForChanges();
    const [spec, _theme, callbacks] = updated.mock.calls.at(-1)! as any[];
    expect(spec.series[0].data).toEqual([0, null, 8]); expect(spec.xValues ?? spec.categories).toEqual([0, 'Parent B', '']);
    if (variant !== 'bar') expect(spec.series[0].connectNulls).toBe(true);
    const clicked = jest.fn(); host.addEventListener('mdSparkClick', clicked); callbacks.onPointClick(0, 2); expect(clicked.mock.calls[0][0].detail).toEqual({ dataIndex: 2, value: 8 });
    expect(host.getAttribute('aria-label')).toContain('latest 8'); expect(host.getAttribute('aria-label')).toContain('range 0 to 8');
    points[2].value = null; await page.waitForChanges(); expect(instance.effectiveData).toEqual([0, null, null]); expect(host.getAttribute('aria-label')).toContain('latest 0');
    host.prepend(points[2]); membershipChanged(host); await page.waitForChanges(); expect(instance.effectiveData).toEqual([null, 0, null]);
    const latest = [4, null, 9]; host.data = latest; for (const child of points) child.remove(); membershipChanged(host); await page.waitForChanges(); expect(instance.effectiveData).toBe(latest); expect(instance.effectiveLabels).toBe(labels); expect(host.getAttribute('aria-label')).toContain('latest 9');
  });
});
