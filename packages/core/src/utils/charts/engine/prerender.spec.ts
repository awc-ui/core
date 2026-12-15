import { Build, h } from '@stencil/core';
import { newSpecPage } from '@stencil/core/testing';
import { MdAreaChart } from '../../../components/awc-area-chart/awc-area-chart';
import { MdBarChart } from '../../../components/awc-bar-chart/awc-bar-chart';
import { MdLineChart } from '../../../components/awc-line-chart/awc-line-chart';
import { MdPieChart } from '../../../components/awc-pie-chart/awc-pie-chart';
import { MdSparkline } from '../../../components/awc-sparkline/awc-sparkline';
import { LineChartEngine } from './chart';
import { BarChartEngine } from './bar-chart';
import { PieChartEngine } from './pie-chart';
import type { BarChartSpec } from './bar-layout';
import type { PieChartSpec } from './pie-layout';
import { computeLayout, type EngineTheme, type LineChartSpec } from './layout';
import { drawSceneSvg } from './renderer-svg';
import { ChartPrerender, setChartPrerenderSize } from './prerender';
import { installCanvas, makeChartContainer } from './test-utils/canvas-harness';

// SSR and browser cases share this module; always restore Stencil's platform
// flags, including when a test fails before reaching its local cleanup.
let previousBuild: { isServer: boolean; isBrowser: boolean };
beforeEach(() => { previousBuild = { isServer: Build.isServer, isBrowser: Build.isBrowser }; });
afterEach(() => { Object.assign(Build, previousBuild); });

const theme: EngineTheme = {
  background: 'transparent', textColor: '#111', textColorMuted: '#555', axisLineColor: '#aaa',
  gridLineColor: '#ccc', surface: '#fff', fontFamily: 'sans-serif', labelSize: 11, titleSize: 14,
};
const spec: LineChartSpec = {
  series: [{ label: 'A', color: '#6750a4', data: [1, 5, 2], curve: 'smooth', connectNulls: false, showMarks: true, hidden: false }],
  xValues: ['Jan', 'Feb', 'Mar'], xScale: 'category', xFormatter: String,
  yScale: 'value', yFormatter: String, area: true, stack: 'none', legend: 'top',
};

const cases = [
  ['awc-area-chart', MdAreaChart, { series: [{ label: 'A', data: [1, 5, -2] }] }],
  ['awc-bar-chart', MdBarChart, { series: [{ label: 'A', data: [1, 5, -2] }] }],
  ['awc-line-chart', MdLineChart, { series: [{ label: 'A', data: [1, 5, -2] }] }],
  ['awc-pie-chart', MdPieChart, { data: [{ label: 'A', value: 3 }, { label: 'B', value: 8 }] }],
  ['awc-sparkline', MdSparkline, { data: [1, 5, -2], variant: 'area' }],
  ['awc-sparkline', MdSparkline, { data: [1, 5, -2], variant: 'bar' }],
] as const;

describe('Core SSR chart frame', () => {
  it.each(cases)('%s serializes real geometry, theme tokens and existing overlays', async (tag, component, props) => {
    const page = await newSpecPage({
      components: [component], hydrateServerSide: true,
      template: () => h(tag, { ...props, ref: (host?: HTMLElement) => { if (host) setChartPrerenderSize(host, { width: 428, height: 188 }); }, label: '<unsafe & title>' }),
    });
    const root = page.root!;
    expect('prerenderWidth' in page.rootInstance).toBe(false);
    expect('prerenderHeight' in page.rootInstance).toBe(false);
    const shadow = root.shadowRoot ?? root;
    const frame = shadow.querySelector('[data-md-chart-prerender]')!;
    expect(frame).not.toBeNull();
    expect(frame.getAttribute('data-reference-width')).toBe('428');
    expect(frame.getAttribute('data-reference-height')).toBe('188');
    if (tag === 'awc-bar-chart' || ('variant' in props && props.variant === 'bar')) {
      expect(frame.querySelectorAll('[data-md-chart-rect]')).toHaveLength(3);
    } else expect(frame.querySelectorAll('path').length).toBeGreaterThan(1);
    expect(frame.outerHTML).toContain('var(--md-sys-color-primary');
    expect(frame.outerHTML).not.toMatch(/NaN|Infinity|<unsafe/);
    expect(shadow.querySelector('canvas')).toBeNull();
    if (tag !== 'awc-sparkline') {
      expect(frame.querySelector('foreignObject')).toBeNull();
      expect(frame.querySelector('[data-key]')).not.toBeNull();
      expect(frame.querySelector('[data-key]')!.closest('svg')).toBeNull();
      expect(shadow.querySelector('table')).not.toBeNull();
      expect(root.getAttribute('role')).toBe('figure');
    }
  });

  it.each([
    'red;position:fixed;inset:0;z-index:123456',
    'var(--primary,red);position:fixed;inset:0;z-index:123456',
    'red\n;position:fixed;inset:0;z-index:123456',
    'url(https://chart-color.invalid/paint.svg#p)',
    'var(--primary,url(https://chart-color.invalid/paint.svg#p))',
    String.raw`u\72l(https://chart-color.invalid/paint.svg#p)`,
  ])('does not serialize a color as declarations or a paint URL: %s', async color => {
    const css = Object.getOwnPropertyDescriptor(globalThis, 'CSS');
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
    Object.defineProperty(globalThis, 'CSS', { configurable: true, value: undefined });
    try {
      const page = await newSpecPage({ components: [MdBarChart], hydrateServerSide: true,
        template: () => h('awc-bar-chart', { series: [{ label: 'A', color, data: [1, 2] }, { label: 'B', color, data: [3, 4] }] }),
      });
      const frame = (page.root!.shadowRoot ?? page.root!).querySelector('[data-md-chart-prerender]')!;
      expect(frame.querySelectorAll('[data-md-chart-rect]')).toHaveLength(4);
      // Mock CSSStyleDeclaration accepts values real browsers reject. Inspect
      // its serialized bytes, too: a property setter alone is not protection.
      expect(frame.outerHTML).not.toMatch(/position:\s*fixed|z-index:\s*123456|chart-color\.invalid|background-image|u\\72l/i);
      for (const bar of Array.from(frame.querySelectorAll<HTMLElement>('[data-md-chart-rect]'))) expect(bar.style.position).toBe('absolute');
      expect(frame.outerHTML).toContain('var(--md-sys-color-primary');
      expect(warning.mock.calls.filter(args => String(args[0]).startsWith('[md-chart]'))).toHaveLength(0);
      expect(JSON.stringify(warning.mock.calls)).not.toContain(color);
    } finally { warning.mockRestore(); if (css) Object.defineProperty(globalThis, 'CSS', css); else delete (globalThis as { CSS?: unknown }).CSS; }
  });

  it.each(cases)('%s rejects external SVG paint colors without fetching them', async (tag, component, props) => {
    const color = 'url(https://chart-color.invalid/paint.svg#p)';
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const input = 'series' in props ? { ...props, series: props.series.map(s => ({ ...s, color })) }
        : tag === 'awc-pie-chart' ? { ...props, data: [{ label: 'A', value: 3, color }] } : { ...props, color };
      const page = await newSpecPage({ components: [component], hydrateServerSide: true, template: () => h(tag, input) });
      const frame = (page.root!.shadowRoot ?? page.root!).querySelector('[data-md-chart-prerender]')!;
      expect(frame.outerHTML).not.toContain('chart-color.invalid');
      expect(frame.outerHTML).toContain('var(--md-sys-color-primary');
      expect(warning.mock.calls.filter(args => String(args[0]).startsWith('[md-chart]'))).toHaveLength(0);
      expect(JSON.stringify(warning.mock.calls)).not.toContain(color);
    } finally { warning.mockRestore(); }
  });

  it('accepts only recorder-created gradient URLs, including when scene colors bypass the component resolver', () => {
    const color = 'url(#user-paint)';
    const scene = computeLayout({ ...spec, series: spec.series.map(s => ({ ...s, color })) }, theme, 428, 188);
    // Leave the initial stroke untouched: invalid Canvas-style assignments
    // retain it rather than selecting a user-provided SVG paint server.
    const svg = drawSceneSvg({ ...scene, gridlines: [], axisLines: [], markers: [] }, document);
    expect(svg.outerHTML).not.toContain('user-paint');
    const gradient = svg.querySelector('linearGradient')!;
    expect(gradient).not.toBeNull();
    expect(svg.querySelector(`path[fill="url(#${gradient.id})"]`)).not.toBeNull();
    expect(Array.from(gradient.querySelectorAll('stop')).every(stop => stop.getAttribute('stop-color') === 'transparent')).toBe(true);
    expect(Array.from(svg.querySelectorAll('[stroke]')).some(path => path.getAttribute('stroke') === '#000')).toBe(true);
  });

  it('keeps gradients symbolic instead of baking the server light palette', async () => {
    const page = await newSpecPage({ components: [MdAreaChart], hydrateServerSide: true,
      template: () => h('awc-area-chart', { stack: 'none', series: [{ label: 'A', data: [-3, 5, 2] }] }),
    });
    const stops = Array.from((page.root!.shadowRoot ?? page.root!).querySelectorAll('stop'));
    expect(stops.length).toBeGreaterThan(1);
    expect(stops.some(stop => stop.getAttribute('stop-color')!.includes('color-mix(in srgb, var('))).toBe(true);
  });
});

describe('Core frame adoption', () => {
  beforeEach(() => { Build.isServer = false; });

  it('retains the snapshot at zero size, then paints a settled canvas before removing it', () => {
    const { ctx, restore } = installCanvas();
    const container = makeChartContainer(0, 0);
    const snapshot = drawSceneSvg(computeLayout(spec, theme, 428, 188), document);
    snapshot.setAttribute('data-md-chart-prerender', '');
    container.appendChild(snapshot);
    const engine = new LineChartEngine(container);
    try {
      engine.setSpec(spec, theme);
      expect(snapshot.isConnected).toBe(true);
      expect(ctx.callsTo('stroke')).toHaveLength(0);
      container.getBoundingClientRect = () => ({ width: 428, height: 188 } as DOMRect);
      // The removal itself must observe a completed paint, not a queued rAF.
      const remove = jest.spyOn(snapshot, 'remove').mockImplementation(() => {
        expect(ctx.callsTo('stroke').length).toBeGreaterThan(0);
        expect(container.querySelector('canvas')!.style.opacity).not.toBe('0');
        snapshot.parentNode!.removeChild(snapshot);
      });
      engine.resize();
      expect(remove).toHaveBeenCalledTimes(1);
      expect(container.querySelector('[data-md-chart-prerender]')).toBeNull();
      expect(engine.getScene()!.areas[0].points.length).toBeGreaterThan(1);
    } finally { engine.dispose(); container.remove(); restore(); }
  });

  it.each(['line', 'bar', 'pie'] as const)('%s releases stale SSR data only after a valid empty paint', kind => {
    const { ctx, restore } = installCanvas();
    const container = makeChartContainer(0, 0);
    const snapshot = drawSceneSvg(computeLayout(spec, theme, 428, 188), document);
    snapshot.setAttribute('data-md-chart-prerender', '');
    container.appendChild(snapshot);
    const bar: BarChartSpec = { series: [], categories: [], categoryFormatter: String, valueScale: 'value', valueFormatter: String,
      stack: 'none', horizontal: false, categoryGapRatio: 0.3, barGapRatio: 0.2, cornerRadius: 6, showLabels: false };
    const pie: PieChartSpec = { data: [], innerRadius: '0%', outerRadius: '80%', startAngleDeg: 90, endAngleDeg: -270,
      paddingAngleDeg: 0, cornerRadius: 0, showLabels: false, highlight: 'none', legend: 'none', valueFormatter: String };
    const engine = kind === 'line' ? new LineChartEngine(container) : kind === 'bar' ? new BarChartEngine(container) : new PieChartEngine(container);
    try {
      // An authoritative empty update arrives while adoption cannot yet paint.
      if (engine instanceof LineChartEngine) engine.setSpec({ ...spec, series: [], xValues: [] }, theme);
      else if (engine instanceof BarChartEngine) engine.setSpec(bar, theme);
      else engine.setSpec(pie, theme);
      expect(snapshot.isConnected).toBe(true);
      expect(ctx.callsTo('clearRect')).toHaveLength(0);
      const remove = jest.spyOn(snapshot, 'remove').mockImplementation(() => {
        expect(ctx.callsTo('clearRect')).toHaveLength(1);
        expect(ctx.callsTo('clearRect')[0].args).toEqual([0, 0, 428, 188]);
        expect(container.querySelector('canvas')!.style.opacity).not.toBe('0');
        snapshot.parentNode!.removeChild(snapshot);
      });
      container.getBoundingClientRect = () => ({ width: 428, height: 188 } as DOMRect);
      engine.resize();
      const scene = engine.getScene()!;
      expect([...scene.lines, ...scene.areas, ...scene.bars, ...scene.slices, ...scene.markers]).toHaveLength(0);
      expect(remove).toHaveBeenCalledTimes(1);
      expect(container.querySelector('[data-md-chart-prerender]')).toBeNull();
      // A same-size observer callback cannot start an entrance or clear twice.
      engine.resize();
      expect(ctx.callsTo('clearRect')).toHaveLength(1);
    } finally { engine.dispose(); container.remove(); restore(); }
  });

  it('retains the snapshot if Canvas2D is unavailable', () => {
    const container = makeChartContainer();
    container.innerHTML = '<svg data-md-chart-prerender></svg>';
    const frame = new ChartPrerender(container);
    frame.complete(computeLayout(spec, theme, 400, 300), [], document.createElement('canvas'), false);
    expect(container.querySelector('[data-md-chart-prerender]')).not.toBeNull();
    container.remove();
  });

  it('uses bounded defaults for invalid declared dimensions', () => {
    Build.isServer = true;
    const container = makeChartContainer(0, 0);
    try { expect(new ChartPrerender(container, { width: NaN, height: -5 }).measure()).toEqual({ width: 288, height: 188 }); }
    finally { Build.isServer = false; container.remove(); }
  });
});
