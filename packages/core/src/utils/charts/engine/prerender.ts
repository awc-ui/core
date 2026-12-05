import { Build } from '@stencil/core';
import { setChartColor } from '../color-value';
import type { RenderScene } from './scene';
import { drawSceneSvg } from './renderer-svg';
import { isRtl } from './rtl';
import { chevronVertices, CHEVRON_MAX_TIP, CHEVRON_METRICS } from './renderer-canvas';

export interface PrerenderSize { width: number; height: number }
const prerenderSizes = new WeakMap<HTMLElement, PrerenderSize>();
/** Private Core SSR input; never a component prop, attribute or barrel export. */
export function setChartPrerenderSize(host: HTMLElement, size: PrerenderSize): void { prerenderSizes.set(host, { ...size }); }
export function getChartPrerenderSize(host: HTMLElement, fallback?: PrerenderSize): PrerenderSize | undefined { return prerenderSizes.get(host) ?? fallback; }

/** A serializable first frame and its atomic handoff to the live Core engine. */
export class ChartPrerender {
  readonly server = Build.isServer;
  readonly adopted: boolean;
  private snapshot: Element | null;

  constructor(private container: HTMLElement, private size: PrerenderSize = { width: 288, height: 188 }) {
    this.snapshot = container.querySelector('[data-md-chart-prerender]');
    this.adopted = !!this.snapshot;
  }

  measure(): PrerenderSize {
    if (!this.server) return this.container.getBoundingClientRect();
    // A reference coordinate system, NOT a measurement of CSS. A narrow basis
    // asks the existing tick planner for a conservative initial label density.
    const valid = (value: number, fallback: number) => Number.isFinite(value) && value >= 2 ? Math.round(value) : fallback;
    return { width: valid(this.size.width, 288), height: valid(this.size.height, 188) };
  }

  layoutSpec<T extends { legendExtent?: number }>(spec: T): T {
    // The DOM grid reserves the real legend extent; layout still owns its gap.
    return this.server ? { ...spec, legendExtent: 0 } : spec;
  }

  complete(scene: RenderScene, layers: HTMLElement[], canvas: HTMLCanvasElement, painted: boolean): void {
    if (!Build.isServer) {
      // Callers arrive only after layout and Canvas paint complete. An empty
      // scene is authoritative too; zero-size/no-context renders cannot retire it.
      if (painted) { this.snapshot?.remove(); this.snapshot = null; }
      return;
    }
    const doc = this.container.ownerDocument;
    const div = (style: string) => { const el = doc.createElement('div'); el.style.cssText = style; return el; };
    const frame = div('position:absolute;inset:0;display:grid;min-width:0;min-height:0;container-type:size;z-index:1');
    frame.setAttribute('data-md-chart-prerender', '');
    frame.setAttribute('part', 'plot-prerender');
    frame.dataset.referenceWidth = String(scene.width);
    frame.dataset.referenceHeight = String(scene.height);
    const body = div('position:relative;min-width:0;min-height:0;container-type:size');
    const legend = layers.flatMap(layer => Array.from(layer.children)).find(el => el.getAttribute('part') === 'legend') as HTMLElement | undefined;
    const position = scene.legendPosition ?? 'top-end';
    const side = position === 'left' || position === 'right';
    const trailing = position === 'right' || position.startsWith('bottom');
    const direction = isRtl(this.container) ? 'rtl' : 'ltr';
    // Grid track order is physical; preserve text direction inside each cell.
    if (side) { frame.style.direction = 'ltr'; body.style.direction = direction; if (legend) legend.style.direction = direction; }
    frame.style[side ? 'gridTemplateColumns' : 'gridTemplateRows'] = legend ? (trailing ? 'minmax(0,1fr) auto' : 'auto minmax(0,1fr)') : 'minmax(0,1fr)';
    if (legend) {
      // Preserve the overlay's exact font, wrapping, gaps and max width. Normal
      // flow reserves its actual extent before any component script runs.
      legend.style.position = 'relative';
      legend.style.transform = 'none';
      legend.style.left = legend.style.right = 'auto';
      legend.style.top = side ? 'auto' : trailing ? '-2px' : '2px';
      legend.style.bottom = 'auto';
      legend.style.marginInline = '12px';
      if (side) { legend.style.maxWidth = '30cqw'; legend.style.alignSelf = 'center'; legend.style.marginInline = '0'; legend.style.translate = position === 'left' ? '12px' : '-12px'; }
      else legend.style.justifySelf = position.endsWith('end') ? 'end' : position.endsWith('start') ? 'start' : 'stretch';
      if (!trailing) frame.appendChild(legend);
    }
    frame.appendChild(body);
    if (legend && trailing) frame.appendChild(legend);

    const inset = scene.radialInset ?? 0;
    const p = inset ? { x: scene.plot.x + inset, y: scene.plot.y + inset, width: Math.max(16, scene.plot.width - inset * 2), height: Math.max(16, scene.plot.height - inset * 2) } : scene.plot;
    const right = scene.width - p.x - p.width, bottom = scene.height - p.y - p.height;
    const coordinate = (v: number, start: number, length: number, total: number) => v < start ? `${v}px`
      : v > start + length ? `calc(100% - ${total - v}px)`
      : `calc(${(v - start) / length * 100}% + ${start - (v - start) / length * (total - length)}px)`;
    const x = (v: number) => coordinate(v, p.x, p.width, scene.width);
    const y = (v: number) => coordinate(v, p.y, p.height, scene.height);
    // Translate the shared gutters after layout: Chromium rounds a fractional
    // SVG layout origin, shifting strokes even when its scene coordinates agree.
    const viewport = div(`position:absolute;left:0;top:0;transform:translate(${p.x}px,${p.y}px);width:calc(100% - ${p.x + right}px);height:calc(100% - ${p.y + bottom}px);container-type:size`);
    viewport.setAttribute('data-md-chart-plot', '');
    body.appendChild(viewport);
    const empty = { ...scene, background: undefined, bands: [], gridlines: [], axisLines: [], areas: [], bars: [], slices: [], lines: [], markers: [], ripple: undefined };
    const singles = scene.lines.filter(line => line.points.length === 1);
    const rectangles: HTMLElement[] = [];
    // roundRect calls follow the existing painter's visible rectangular bars.
    const rectangularBars = scene.bars.filter(bar => !bar.arrow && bar.w > 0 && bar.h > 0);
    let rectangleIndex = 0;
    const fixedArrows = scene.bars.filter(bar => bar.arrow && bar.widthLimit && bar.w > 0 && bar.h > 0);
    const fixedArrowSet = new Set(fixedArrows);
    const geometry = drawSceneSvg({ ...scene, bars: scene.bars.filter(bar => !fixedArrowSet.has(bar)), markers: [], lines: scene.lines.filter(line => line.points.length !== 1) }, doc, (rect, color) => {
      const el = div(`position:absolute;left:${x(rect.x)};top:${y(rect.y)};width:calc(${rect.w / p.width} * (100% - ${p.x + right}px));height:calc(${rect.h / p.height} * (100% - ${p.y + bottom}px));border-radius:${rect.radii.map(r => `${r}px`).join(' ')}`);
      const bar = rectangularBars[rectangleIndex++];
      if (bar?.widthLimit) {
        const horizontal = bar.horizontal;
        const slot = bar.widthLimit.slot / (horizontal ? p.height : p.width);
        const gutter = horizontal ? p.y + bottom : p.x + right;
        el.style[horizontal ? 'top' : 'left'] = horizontal ? y(rect.y + rect.h / 2) : x(rect.x + rect.w / 2);
        el.style[horizontal ? 'height' : 'width'] = `min(${bar.widthLimit.pixels}px, calc(${slot} * (100% - ${gutter}px)))`;
        el.style.transform = horizontal ? 'translateY(-50%)' : 'translateX(-50%)';
      }
      setChartColor(el.style, 'background-color', color);
      el.setAttribute('data-md-chart-rect', '');
      rectangles.push(el);
    });
    const radial = scene.radialBounds;
    const bounds = radial ?? p;
    geometry.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`);
    geometry.setAttribute('preserveAspectRatio', radial ? 'xMidYMid meet' : 'none');
    geometry.style.overflow = 'visible';
    // Polar strokes are band bodies, not fixed-width Cartesian axes: scale
    // them with the filled cap discs emitted by the same painter.
    if (!scene.polar) for (const path of Array.from(geometry.querySelectorAll('path'))) path.setAttribute('vector-effect', 'non-scaling-stroke');
    viewport.appendChild(geometry);
    rectangles.forEach(el => body.appendChild(el));
    for (const bar of fixedArrows) {
      const horizontal = !!bar.horizontal, limit = bar.widthLimit!, inset = limit.inset ?? 0;
      const cross = horizontal ? p.height : p.width, value = horizontal ? p.width : p.height;
      const crossGutter = horizontal ? p.y + bottom : p.x + right, valueGutter = horizontal ? p.x + right : p.y + bottom;
      const el = div('position:absolute');
      el.style.setProperty('--md-bar-thickness', `min(${limit.pixels}px, calc(${limit.slot / cross} * (100${horizontal ? 'cqh' : 'cqw'} - ${crossGutter}px)))`);
      el.style.setProperty('--md-bar-tip', `min(${CHEVRON_MAX_TIP}px, calc(var(--md-bar-thickness) * ${CHEVRON_METRICS.tipRatio}))`);
      el.style.setProperty('--md-bar-value', `calc(${((horizontal ? bar.w : bar.h) + inset) / value} * (100${horizontal ? 'cqw' : 'cqh'} - ${valueGutter}px))`);
      el.style.setProperty('--md-bar-gap', `min(${CHEVRON_METRICS.maxGap}px, calc(var(--md-bar-thickness) * ${CHEVRON_METRICS.gapRatio}), calc(var(--md-bar-value) * ${CHEVRON_METRICS.gapLengthRatio}))`);
      el.style.setProperty('--md-bar-body', 'calc(var(--md-bar-value) - var(--md-bar-gap))');
      el.style[horizontal ? 'height' : 'width'] = 'var(--md-bar-thickness)';
      el.style[horizontal ? 'width' : 'height'] = 'calc(var(--md-bar-body) + 2 * var(--md-bar-tip))';
      el.style[horizontal ? 'top' : 'left'] = horizontal ? y(bar.y + bar.h / 2) : x(bar.x + bar.w / 2);
      el.style[horizontal ? 'left' : 'top'] = `calc(${horizontal ? x(bar.x - inset / 2) : y(bar.y - inset / 2)} + var(--md-bar-gap) / 2 - var(--md-bar-tip))`;
      el.style.transform = horizontal ? 'translateY(-50%)' : 'translateX(-50%)';
      const along = (fraction: number, tip: number) => `calc(${fraction} * var(--md-bar-body) + ${tip + 1} * var(--md-bar-tip))`;
      el.style.clipPath = `polygon(${chevronVertices(bar).map(([vx,vy,tx,ty]) => `${horizontal ? along(vx,tx) : `${vx * 100}%`} ${horizontal ? `${vy * 100}%` : along(vy,ty)}`).join(',')})`;
      setChartColor(el.style, 'background-color', bar.color);
      el.setAttribute('data-md-chart-chevron', `${bar.seriesIndex}:${bar.dataIndex}`);
      body.appendChild(el);
    }

    // The painter still traces each symbol. Only its CSS anchor is responsive;
    // filled circles and their radii must not stretch with the plot's aspect.
    const marks = [...scene.markers.map(m => ({ x: m.x, y: m.y, r: m.r + 2, markers: [m], lines: [] })),
      ...singles.map(line => ({ ...line.points[0], r: line.width + 2, markers: [], lines: [line] }))];
    for (const m of marks) {
      const svg = drawSceneSvg({ ...empty, markers: m.markers, lines: m.lines }, doc);
      svg.setAttribute('viewBox', `${m.x - m.r} ${m.y - m.r} ${m.r * 2} ${m.r * 2}`);
      svg.style.cssText = `position:absolute;left:${x(m.x)};top:${y(m.y)};width:${m.r * 2}px;height:${m.r * 2}px;transform:translate(-50%,-50%);overflow:visible`;
      body.appendChild(svg);
    }
    for (const layer of layers) {
      for (const el of Array.from(layer.querySelectorAll<HTMLElement>('[style]'))) {
        if (el.closest('[part="legend"]')) continue;
        const title = el.dataset.key === 'title' || el.dataset.key === 'subtitle';
        if (side && title && radial) {
          const value = parseFloat(el.style.left);
          el.style.left = value === scene.width / 2 ? '50%' : value < scene.width / 2 ? `${value}px` : `calc(100% - ${scene.width - value}px)`;
          el.style.direction = direction;
          frame.appendChild(el);
        } else if (radial && !title) {
          const at = (value: number, center: number, axis: string) => `calc(50${axis} + ${value - center} * min(100cqw / ${radial.width}, 100cqh / ${radial.height}))`;
          if (/^-?[\d.]+px$/.test(el.style.left)) el.style.left = at(parseFloat(el.style.left), radial.x + radial.width / 2, 'cqw');
          if (/^-?[\d.]+px$/.test(el.style.top)) el.style.top = at(parseFloat(el.style.top), radial.y + radial.height / 2, 'cqh');
          viewport.appendChild(el);
        } else {
          if (/^-?[\d.]+px$/.test(el.style.left)) {
            const value = parseFloat(el.style.left);
            el.style.left = radial && title ? (value === scene.width / 2 ? '50%' : value < scene.width / 2 ? `${value}px` : `calc(100% - ${scene.width - value}px)`) : x(value);
          }
          if (/^-?[\d.]+px$/.test(el.style.top)) el.style.top = y(parseFloat(el.style.top));
        }
      }
      body.appendChild(layer);
    }
    this.snapshot?.remove();
    this.container.appendChild(frame); this.snapshot = frame;
    canvas.remove();
  }
}
