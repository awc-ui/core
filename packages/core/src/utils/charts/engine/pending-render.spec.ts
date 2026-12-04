import { LineChartEngine } from './chart';
import { BarChartEngine } from './bar-chart';
import { PieChartEngine } from './pie-chart';
import type { EngineTheme } from './layout';
import { installCanvas, makeChartContainer } from './test-utils/canvas-harness';

const theme: EngineTheme = {
  background: 'transparent', textColor: '#111', textColorMuted: '#555', axisLineColor: '#aaa',
  gridLineColor: '#ccc', surface: '#fff', fontFamily: 'sans-serif', labelSize: 11, titleSize: 14,
};

// Pre-existing in main de249: a zero-size setSpec kept the last painted size,
// so revealing at that same size skipped the pending data in resize().
describe.each(['line', 'bar', 'pie'] as const)('%s deferred chart rendering', kind => {
  let restore: () => void;
  let ctx: ReturnType<typeof installCanvas>['ctx'];
  let container: HTMLElement;
  let engine: LineChartEngine | BarChartEngine | PieChartEngine;
  let width: number;
  let height: number;

  function create(snapshot = false) {
    ({ ctx, restore } = installCanvas());
    width = snapshot ? 0 : 400;
    height = snapshot ? 0 : 300;
    container = makeChartContainer();
    container.getBoundingClientRect = () => ({ width, height } as DOMRect);
    if (snapshot) container.innerHTML = '<svg data-md-chart-prerender></svg>';
    engine = kind === 'line' ? new LineChartEngine(container) : kind === 'bar' ? new BarChartEngine(container) : new PieChartEngine(container);
  }

  function apply(values: number[], animation: 'none' | 'fade' = 'none') {
    const motion = { animation, animationDuration: 10000 };
    if (engine instanceof LineChartEngine) engine.setSpec({
      ...motion, series: [{ label: 'A', color: '#6750a4', data: values, curve: 'linear', connectNulls: false, showMarks: true, hidden: false }],
      xValues: values.map((_, i) => i), xScale: 'category', xFormatter: String,
      yScale: 'value', yFormatter: String, area: false, stack: 'none', legend: 'none',
    }, theme);
    else if (engine instanceof BarChartEngine) engine.setSpec({
      ...motion, series: [{ label: 'A', color: '#6750a4', data: values, hidden: false }],
      categories: values.map((_, i) => i), categoryFormatter: String, valueScale: 'value', valueFormatter: String,
      stack: 'none', horizontal: false, categoryGapRatio: 0.3, barGapRatio: 0.2, cornerRadius: 0, showLabels: false,
    }, theme);
    else engine.setSpec({
      ...motion, data: values.map((value, i) => ({ label: String(i), value, color: '#6750a4' })),
      innerRadius: '0%', outerRadius: '80%', startAngleDeg: 90, endAngleDeg: -270,
      paddingAngleDeg: 0, cornerRadius: 0, showLabels: false, highlight: 'none', legend: 'none', valueFormatter: String,
    }, theme);
  }

  function expectReadings(values: number[]) {
    const scene = engine.getScene()!;
    if (kind === 'pie') {
      expect(scene.slices).toHaveLength(values.length);
      const total = values.reduce((sum, value) => sum + value, 0);
      scene.slices.forEach((slice, i) => expect(Math.abs(slice.endAngle - slice.startAngle) / (Math.PI * 2)).toBeCloseTo(values[i] / total));
    } else {
      expect(scene.xPositions).toHaveLength(values.length);
      expect(Object.values(scene.hoverPoints[0]?.byIndex ?? {}).map(point => point.value)).toEqual(values);
    }
  }

  afterEach(() => { engine?.dispose(); container?.remove(); restore?.(); });

  it.each([[0, 0], [0, 300], [400, 0], [1, 300], [400, 1]])('paints the latest pending data after a %s×%s interval at the original size', (hiddenWidth, hiddenHeight) => {
    create();
    apply([2, 4, 3]);
    const previous = engine.getScene();
    width = hiddenWidth; height = hiddenHeight;
    ctx.reset();
    apply([9, 8, 7]);
    apply([20, 4, 30]);
    engine.resize();
    expect(engine.getScene()).toBe(previous);
    expect(ctx.callsTo('clearRect')).toHaveLength(0);
    width = 400; height = 300;
    engine.resize();
    expect(engine.getScene()).not.toBe(previous);
    expectReadings([20, 4, 30]);
    expect(ctx.callsTo('clearRect').length).toBeGreaterThan(0);
    const painted = engine.getScene();
    const calls = ctx.calls.length;
    engine.resize();
    expect(engine.getScene()).toBe(painted);
    expect(ctx.calls.length).toBe(calls);
  });

  it('honors an authoritative empty update after a hidden interval', () => {
    create(); apply([2, 4, 3]);
    width = height = 0;
    apply([]);
    width = 400; height = 300;
    engine.resize();
    expectReadings([]);
    const scene = engine.getScene()!;
    expect([...scene.lines, ...scene.areas, ...scene.bars, ...scene.slices, ...scene.markers]).toHaveLength(0);
  });

  it('keeps a fresh entrance running on unchanged-size observer delivery', () => {
    create(); apply([2, 4, 3], 'fade');
    const frame = (engine as any).introRaf;
    const scene = engine.getScene();
    const canvas = container.querySelector('canvas')!;
    const opacity = canvas.style.opacity;
    const calls = ctx.calls.length;
    expect(frame).not.toBe(0);
    engine.resize();
    expect((engine as any).introRaf).toBe(frame);
    expect(engine.getScene()).toBe(scene);
    expect(canvas.style.opacity).toBe(opacity);
    expect(ctx.calls.length).toBe(calls);
  });

  it('retains the initial SSR snapshot through pending updates until a valid paint', () => {
    create(true);
    const snapshot = container.querySelector('[data-md-chart-prerender]')!;
    const remove = jest.spyOn(snapshot, 'remove').mockImplementation(() => {
      expect(ctx.callsTo('clearRect').length).toBeGreaterThan(0);
      expectReadings([20, 4, 30]);
      expect(container.querySelector('canvas')!.style.opacity).not.toBe('0');
      snapshot.parentNode!.removeChild(snapshot);
    });
    apply([2, 4, 3], 'fade');
    apply([20, 4, 30], 'fade');
    engine.resize();
    expect(snapshot.isConnected).toBe(true);
    expect(ctx.callsTo('clearRect')).toHaveLength(0);
    expect(remove).not.toHaveBeenCalled();
    width = 400; height = 300;
    engine.resize();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(snapshot.isConnected).toBe(false);
    expect((engine as any).introRaf).toBe(0);
    const calls = ctx.calls.length;
    engine.resize();
    expect(ctx.calls.length).toBe(calls);
  });
});
