import { newSpecPage } from '@stencil/core/testing';
import { MdAreaChart } from '../../components/md-area-chart/md-area-chart';
import { MdBarChart } from '../../components/md-bar-chart/md-bar-chart';
import { MdLineChart } from '../../components/md-line-chart/md-line-chart';
import { MdPieChart } from '../../components/md-pie-chart/md-pie-chart';
import { MdSparkline } from '../../components/md-sparkline/md-sparkline';
import { MdChartSeries } from '../../components/md-chart-series/md-chart-series';
import { MdPieSlice } from '../../components/md-pie-slice/md-pie-slice';
import { MdSparklinePoint } from '../../components/md-sparkline-point/md-sparkline-point';
import { installCanvas } from './engine/test-utils/canvas-harness';

const fixtures = [
  { tag: 'md-area-chart', component: MdAreaChart },
  { tag: 'md-bar-chart', component: MdBarChart },
  { tag: 'md-line-chart', component: MdLineChart },
  { tag: 'md-pie-chart', component: MdPieChart },
  ...['line', 'area', 'bar'].map(variant => ({ tag: 'md-sparkline', component: MdSparkline, variant })),
];

describe.each(fixtures)('$tag $variant connection data', fixture => {
  let restoreCanvas: () => void;
  let cleanup: (() => void) | undefined;
  beforeEach(() => { ({ restore: restoreCanvas } = installCanvas()); });
  afterEach(async () => {
    cleanup?.();
    await Promise.resolve();
    jest.restoreAllMocks();
    restoreCanvas();
  });

  async function create(fallback = false) {
    const pie = fixture.tag === 'md-pie-chart';
    const spark = fixture.tag === 'md-sparkline';
    const children = pie
      ? '<md-pie-slice label="A" value="4"><md-pie-slice label="Nested" value="2"></md-pie-slice></md-pie-slice><md-pie-slice label="B" value="6"></md-pie-slice>'
      : spark
        ? '<md-sparkline-point label="A" value="2"></md-sparkline-point><md-sparkline-point label="B" value="4"></md-sparkline-point>'
        : '<md-chart-series label="A" data="[2,4,3]"></md-chart-series><md-chart-series label="B" data="[1,3,2]"></md-chart-series>';
    const page = await newSpecPage({ components: [fixture.component, MdChartSeries, MdPieSlice, MdSparklinePoint], html: '' });
    const ready = jest.fn();
    page.doc.addEventListener('mdReady', ready);
    await page.setContent(`<${fixture.tag} variant="${'variant' in fixture ? fixture.variant : ''}" legend="none" animation="fade" animation-duration="10000">${fallback ? '' : children}</${fixture.tag}>`);
    const host = page.root! as any;
    const plot = host.shadowRoot.querySelector('[part="canvas"]');
    const rect = () => ({ width: 500, height: 240, x: 0, y: 0, top: 0, left: 0, right: 500, bottom: 240, toJSON: () => ({}) }) as DOMRect;
    host.getBoundingClientRect = plot.getBoundingClientRect = rect;
    if (fallback) {
      if (pie) host.data = [{ label: 'A', value: 4 }, { label: 'B', value: 6 }];
      else if (spark) host.data = [2, 4, 3];
      else host.series = [{ label: 'A', data: [2, 4, 3] }];
    }
    await page.waitForChanges();
    await host.resize();
    const engine = await host.getInstance() as any;
    const destination = page.doc.createElement('div');
    page.doc.body.append(destination);
    const detach = () => { host.remove(); };
    const reconnect = () => { destination.append(host); };
    cleanup = detach;
    const changeChild = () => {
      if (pie || spark) host.firstElementChild.value = 40;
      else host.firstElementChild.data = [20, 4, 30];
    };
    const firstValue = (chart: any) => pie ? chart.spec.data[0].value : chart.spec.series[0].data[0];
    return { page, host, engine, plot, ready, detach, reconnect, changeChild, firstValue, pie, spark };
  }

  it.each([false, true])('keeps an active entrance without a refeed on an unchanged move (fallback=%s)', async fallback => {
    const { page, host, engine, plot, ready, detach, reconnect } = await create(fallback);
    let nextFrame = 1000;
    jest.spyOn(global, 'requestAnimationFrame').mockImplementation(() => ++nextFrame);
    const cancel = jest.spyOn(global, 'cancelAnimationFrame').mockImplementation(() => {});
    engine.replay();
    const intro = engine.introRaf;
    const canvas = plot.querySelector('canvas');
    const setSpec = jest.spyOn(engine, 'setSpec');
    expect(intro).toBeGreaterThan(0);
    cancel.mockClear();
    detach(); reconnect();
    await page.waitForChanges();
    expect(await host.getInstance()).toBe(engine);
    expect(plot.querySelector('canvas')).toBe(canvas);
    expect(setSpec).not.toHaveBeenCalled();
    expect(engine.introRaf).toBe(intro);
    expect(cancel).not.toHaveBeenCalledWith(intro);
    expect(ready).toHaveBeenCalledTimes(1);
  });

  it('refeeds changed child values into a retained engine', async () => {
    const { page, host, engine, ready, detach, reconnect, changeChild, firstValue, pie, spark } = await create();
    const setSpec = jest.spyOn(engine, 'setSpec');
    detach(); changeChild(); reconnect();
    await page.waitForChanges();
    expect(await host.getInstance()).toBe(engine);
    expect(setSpec).toHaveBeenCalledTimes(1);
    expect(firstValue(engine)).toBe(pie || spark ? 40 : 20);
    expect(ready).toHaveBeenCalledTimes(1);
  });

  it('refeeds changed descriptor order and removal back to the prop fallback', async () => {
    const { page, host, engine, detach, reconnect, spark, pie, firstValue } = await create();
    const setSpec = jest.spyOn(engine, 'setSpec');
    detach(); host.prepend(host.lastElementChild); reconnect();
    await page.waitForChanges();
    expect(setSpec).toHaveBeenCalledTimes(1);
    expect(firstValue(engine)).toBe(pie ? 6 : spark ? 4 : 1);
    if (pie) host.data = [{ label: 'Fallback', value: 77 }];
    else if (spark) host.data = [77];
    else host.series = [{ label: 'Fallback', data: [77] }];
    await page.waitForChanges(); setSpec.mockClear();
    detach(); for (const child of Array.from(host.children) as HTMLElement[]) child.remove(); reconnect();
    await page.waitForChanges();
    expect(setSpec).toHaveBeenCalledTimes(1);
    expect(firstValue(engine)).toBe(77);
  });

  it('initializes a replacement engine once with current children and no new entrance or ready event', async () => {
    const { page, host, engine, ready, detach, reconnect, changeChild, firstValue, pie, spark } = await create();
    const setSpec = jest.spyOn(Object.getPrototypeOf(engine), 'setSpec');
    detach();
    await Promise.resolve();
    expect(await host.getInstance()).toBeNull();
    changeChild(); reconnect();
    await page.waitForChanges();
    const replacement = await host.getInstance();
    expect(replacement).not.toBe(engine);
    expect(setSpec).toHaveBeenCalledTimes(1);
    expect(firstValue(replacement)).toBe(pie || spark ? 40 : 20);
    expect(replacement.introRaf).toBe(0);
    expect(ready).toHaveBeenCalledTimes(1);
  });

  it('keeps prop updates made during a synchronous detach', async () => {
    const { page, host, engine, detach, reconnect, spark } = await create(true);
    const setSpec = jest.spyOn(engine, 'setSpec');
    detach();
    if (spark) host.color = '#123456';
    else host.label = 'Updated title';
    reconnect();
    await page.waitForChanges();
    expect(await host.getInstance()).toBe(engine);
    expect(setSpec).toHaveBeenCalled();
    expect(spark ? engine.spec.series[0].color : engine.spec.title).toBe(spark ? '#123456' : 'Updated title');
  });
});
