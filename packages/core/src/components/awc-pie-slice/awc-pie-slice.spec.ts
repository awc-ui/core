import { newSpecPage } from '@stencil/core/testing';
import { MdPieSlice } from './awc-pie-slice';
import { MdPieChart } from '../awc-pie-chart/awc-pie-chart';
import { PIE_SLICE_CHANGE } from '../../utils/charts/data-elements';
import { installCanvas } from '../../utils/charts/engine/test-utils/canvas-harness';

const fields = { label: 'Retail', value: 20, color: '', selected: false, radius: 0, sliceId: '', sliceHidden: false, childSlices: [{ label: 'Online', value: 2 }] };

describe('awc-pie-slice public properties', () => {
  it('defaults only label/value and exposes a hidden host with a nested composition slot', async () => {
    const page = await newSpecPage({ components: [MdPieSlice], html: '<awc-pie-slice></awc-pie-slice>' });
    const child = page.root as any;
    expect(child.label).toBe(''); expect(child.value).toBe(0);
    expect(child.shadowRoot.querySelector('slot')).toBeTruthy();
    for (const key of Object.keys(fields).filter(key => !['label', 'value'].includes(key))) expect(child[key]).toBeUndefined();
  });
  it.each(Object.entries(fields))('notifies its owning chart when %s is reassigned', async (name, value) => {
    const page = await newSpecPage({ components: [MdPieSlice], html: '<awc-pie-slice></awc-pie-slice>' });
    const changed = jest.fn(); page.root!.addEventListener(PIE_SLICE_CHANGE, changed);
    (page.root as any)[name] = value; await page.waitForChanges();
    expect((page.root as any)[name]).toEqual(value); expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.calls[0][0].bubbles).toBe(true); expect(changed.mock.calls[0][0].composed).toBe(true);
  });
  it('deserializes child arrays, preserves false/zero aliases and resets removed structured attributes', async () => {
    const page = await newSpecPage({ components: [MdPieSlice], html: `<awc-pie-slice id="DOM" hidden slice-id="data" slice-hidden="false" selected="false" value="0" radius="0" child-slices='[{"label":"A","value":2}]'></awc-pie-slice>` });
    const child = page.root as any;
    expect(child.childSlices).toEqual([{ label: 'A', value: 2 }]);
    expect(child.sliceId).toBe('data'); expect(child.id).toBe('DOM'); expect(child.hidden).toBe(true);
    expect(child.sliceHidden).toBe(false); expect(child.selected).toBe(false); expect(child.radius).toBe(0); expect(child.value).toBe(0);
    child.setAttribute('child-slices', 'null'); await page.waitForChanges(); expect(child.childSlices).toBeNull();
    child.removeAttribute('child-slices'); await page.waitForChanges(); expect(child.childSlices).toBeUndefined();
    child.setAttribute('child-slices', 'bad JSON'); await page.waitForChanges(); expect(child.childSlices).toBeUndefined();
  });
});

describe('pie chart descriptor integration', () => {
  let restore: () => void; let originalObserver: typeof MutationObserver; let mutation: (target: Node, type?: string) => void;
  beforeEach(() => {
    ({ restore } = installCanvas()); originalObserver = global.MutationObserver;
    const observers: { host: Node; callback: MutationCallback; active: boolean }[] = [];
    global.MutationObserver = class { private entry?: typeof observers[number]; constructor(private callback: MutationCallback) {} observe(host: Node, options: MutationObserverInit) { if (options.childList) { this.entry = { host, callback: this.callback, active: true }; observers.push(this.entry); } } disconnect() { if (this.entry) this.entry.active = false; } takeRecords() { return []; } } as any;
    mutation = (target, type = 'childList') => observers.filter(o => o.active && (o.host === target || (o.host as Element).contains(target))).forEach(o => o.callback([{ target, type } as MutationRecord], {} as MutationObserver));
  });
  afterEach(() => { restore(); global.MutationObserver = originalObserver; });
  async function create() {
    const page = await newSpecPage({ components: [MdPieChart, MdPieSlice], html: `<awc-pie-chart label="Revenue" no-animation><awc-pie-slice label="Retail" value="60" slice-id="retail"><awc-pie-slice label="Online" value="40" slice-id="online"><awc-pie-slice label="Mobile" value="25" slice-id="mobile"></awc-pie-slice></awc-pie-slice></awc-pie-slice><awc-pie-slice label="Wholesale" value="40" slice-id="wholesale"></awc-pie-slice></awc-pie-chart>` });
    const host = page.root as any; const plot = host.shadowRoot.querySelector('[part="canvas"]');
    const rect = () => ({ width: 500, height: 300, x: 0, y: 0, left: 0, top: 0, right: 500, bottom: 300, toJSON: () => ({}) }) as DOMRect;
    host.getBoundingClientRect = rect; plot.getBoundingClientRect = rect; await page.waitForChanges(); await host.resize();
    return { page, host, plot, instance: page.rootInstance as any };
  }
  it('renders child data and nested rings, preserves legacy arrays and reports nested datum identities', async () => {
    const { page, host, plot, instance } = await create(); const fallback = [{ label: 'Legacy', value: 99 }]; host.data = fallback; await page.waitForChanges();
    expect(host.data).toBe(fallback); expect(host.getAttribute('aria-label')).toContain('2 slices');
    expect(host.shadowRoot.querySelector('table').textContent).toContain('Retail'); expect(host.shadowRoot.querySelector('table').textContent).not.toContain('Legacy');
    const engine = await host.getInstance(); const changed = jest.spyOn(engine, 'setSpec');
    const mobile = host.querySelector('[slice-id="mobile"]'); Object.assign(mobile, { value: 27, selected: false, radius: 0, sliceHidden: false, color: '#123456' }); await page.waitForChanges();
    const data = (changed.mock.calls.at(-1)![0] as any).data;
    expect(data.map((d: any) => [d.label, d.level, d.parent])).toEqual([['Retail', 0, undefined], ['Online', 1, 0], ['Mobile', 2, 1], ['Wholesale', 0, undefined]]);
    expect(data[2]).toMatchObject({ value: 27, selected: false, radius: 0, hidden: false, color: '#123456' });
    const click = jest.fn(); host.addEventListener('mdSliceClick', click);
    for (const key of ['Home', 'ArrowRight', 'ArrowRight', 'Enter']) { plot.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); await page.waitForChanges(); }
    expect(click).toHaveBeenCalledTimes(1); expect(click.mock.calls[0][0].detail).toMatchObject({ dataIndex: 2, seriesId: 'mobile', value: 27, series: { label: 'Mobile' } });
    expect(instance.effectiveData[0].children[0].children[0].value).toBe(27);
  });
  it('follows deep updates, order and slots, then restores the latest nested/top-level fallback identities', async () => {
    const { page, host, instance } = await create();
    const retail = host.querySelector('[slice-id="retail"]'); const online = host.querySelector('[slice-id="online"]'); const wholesale = host.querySelector('[slice-id="wholesale"]');
    const childFallback = [{ label: 'Fallback child', value: 7, custom: 'retained' }]; retail.childSlices = childFallback; await page.waitForChanges(); expect(instance.effectiveData[0].children[0].label).toBe('Online');
    online.remove(); mutation(retail); await page.waitForChanges(); expect(instance.effectiveData[0].children).toBe(childFallback);
    host.prepend(wholesale); mutation(host); await page.waitForChanges(); expect(instance.effectiveData.map((d: any) => d.label)).toEqual(['Wholesale', 'Retail']);
    wholesale.setAttribute('slot', 'header'); mutation(wholesale, 'attributes'); await page.waitForChanges(); expect(instance.effectiveData.map((d: any) => d.label)).toEqual(['Retail']);
    wholesale.setAttribute('slot', ''); mutation(wholesale, 'attributes'); await page.waitForChanges(); expect(instance.effectiveData).toHaveLength(2);
    const latest = [{ label: 'New legacy', value: 77, custom: 'retained' }]; host.data = latest; await page.waitForChanges();
    retail.remove(); wholesale.remove(); mutation(host); await page.waitForChanges(); expect(instance.effectiveData).toBe(latest); expect(host.data).toBe(latest); expect(host.shadowRoot.querySelector('table').textContent).toContain('New legacy');
  });
});
