/**
 * Serialization target for drawSceneCanvas. This implements only that painter's
 * Canvas2D vocabulary; chart geometry, paint order and gradients stay in the
 * existing painter. No chart-specific paths are reconstructed here.
 */
import { isChartColor, safeChartColor, svgChartColor } from '../color-value';
import { drawSceneCanvas } from './renderer-canvas';
import type { RenderScene } from './scene';

const SVG = 'http://www.w3.org/2000/svg';
type Paint = string | CanvasGradient | CanvasPattern;
type RoundedRect = { x: number; y: number; w: number; h: number; radii: number[] };
type RectTarget = (rect: RoundedRect, color: string) => void;

export function drawSceneSvg(scene: RenderScene, doc: Document, roundRect?: RectTarget): SVGSVGElement {
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${scene.width} ${scene.height}`);
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  // Preserve circular geometry; cartesian snapshots fill their eventual box.
  svg.setAttribute('preserveAspectRatio', scene.slices.length ? 'xMidYMid meet' : 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.style.cssText = 'position:absolute;inset:0;display:block;overflow:hidden';
  const ctx = new SvgRecordingContext(svg, doc, roundRect);
  // The target deliberately implements just the operations the painter uses.
  drawSceneCanvas(ctx as unknown as CanvasRenderingContext2D, scene);
  return svg;
}

class SvgRecordingContext {
  private gradients = new WeakMap<object, string>();
  private fillPaint: Paint = '#000';
  private strokePaint: Paint = '#000';
  private validPaint(value: Paint): boolean { return typeof value === 'string' ? isChartColor(value) : !!value && this.gradients.has(value); }
  get fillStyle(): Paint { return this.fillPaint; }
  set fillStyle(value: Paint) { if (this.validPaint(value)) this.fillPaint = value; }
  get strokeStyle(): Paint { return this.strokePaint; }
  set strokeStyle(value: Paint) { if (this.validPaint(value)) this.strokePaint = value; }
  private paintValue(value: Paint): string { return typeof value === 'string' ? svgChartColor(value) : this.gradients.get(value) ?? 'transparent'; }
  lineWidth = 1;
  lineCap: CanvasLineCap = 'butt';
  lineJoin: CanvasLineJoin = 'miter';
  globalAlpha = 1;
  private dash: number[] = [];
  private path = '';
  private current?: [number, number];
  private start?: [number, number];
  private clips: string[] = [];
  private stack: Array<Pick<SvgRecordingContext, 'fillStyle' | 'strokeStyle' | 'lineWidth' | 'lineCap' | 'lineJoin' | 'globalAlpha'> & { dash: number[]; clips: string[] }> = [];
  private defs: SVGDefsElement;
  private sequence = 0;
  private rounded?: RoundedRect;

  constructor(private svg: SVGSVGElement, private doc: Document, private roundRectTarget?: RectTarget) {
    this.defs = this.node('defs');
    svg.appendChild(this.defs);
  }

  private node<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
    const el = this.doc.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  // drawSceneCanvas clears once before painting; this is a fresh target.
  clearRect(): void {}
  beginPath(): void { this.rounded = undefined; this.path = ''; this.current = this.start = undefined; }
  moveTo(x: number, y: number): void {
    this.path += `M${x} ${y}`;
    this.current = this.start = [x, y];
  }
  lineTo(x: number, y: number): void {
    if (!this.current) this.moveTo(x, y);
    else { this.path += `L${x} ${y}`; this.current = [x, y]; }
  }
  closePath(): void { this.path += 'Z'; this.current = this.start; }
  rect(x: number, y: number, w: number, h: number): void {
    this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath();
  }
  roundRect(x: number, y: number, w: number, h: number, radii: number[]): void {
    this.rounded = { x, y, w, h, radii };
    const [tl, tr, br, bl] = radii;
    this.moveTo(x + tl, y);
    this.lineTo(x + w - tr, y); this.arc(x + w - tr, y + tr, tr, -Math.PI / 2, 0);
    this.lineTo(x + w, y + h - br); this.arc(x + w - br, y + h - br, br, 0, Math.PI / 2);
    this.lineTo(x + bl, y + h); this.arc(x + bl, y + h - bl, bl, Math.PI / 2, Math.PI);
    this.lineTo(x, y + tl); this.arc(x + tl, y + tl, tl, Math.PI, 3 * Math.PI / 2);
    this.closePath();
  }
  arc(cx: number, cy: number, r: number, a0: number, a1: number, ccw = false): void {
    const tau = Math.PI * 2;
    const raw = a1 - a0;
    let sweep = ccw ? -raw : raw;
    sweep = sweep >= tau ? tau : ((sweep % tau) + tau) % tau;
    const at = (a: number): [number, number] => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    const start = at(a0);
    if (!this.current) this.moveTo(...start);
    else if (Math.hypot(this.current[0] - start[0], this.current[1] - start[1]) > 1e-9) this.lineTo(...start);
    if (!r || !sweep) return;
    // SVG's single arc cannot express a complete circle. Two half-arcs can.
    const count = sweep >= tau - 1e-9 ? 2 : 1;
    for (let i = 1; i <= count; i++) {
      const end = at(a0 + (ccw ? -1 : 1) * sweep * i / count);
      this.path += `A${r} ${r} 0 ${sweep / count > Math.PI ? 1 : 0} ${ccw ? 0 : 1} ${end[0]} ${end[1]}`;
      this.current = end;
    }
  }
  setLineDash(dash: number[]): void { this.dash = [...dash]; }
  createLinearGradient(x1: number, y1: number, x2: number, y2: number): CanvasGradient {
    const id = `md-chart-gradient-${++this.sequence}`;
    const gradient = this.node('linearGradient', { id, x1, y1, x2, y2, gradientUnits: 'userSpaceOnUse' });
    this.defs.appendChild(gradient);
    const target = {
      addColorStop: (offset: number, color: string) => gradient.appendChild(this.node('stop', { offset, 'stop-color': safeChartColor(color) })),
      toString: () => `url(#${id})`,
    };
    this.gradients.set(target, `url(#${id})`);
    return target;
  }
  private paint(fill: boolean): void {
    if (!this.path) return;
    if (fill && this.rounded && this.roundRectTarget) { this.roundRectTarget(this.rounded, typeof this.fillStyle === 'string' ? this.fillStyle : 'transparent'); return; }
    const el = this.node('path', {
      d: this.path, fill: fill ? this.paintValue(this.fillStyle) : 'none',
      stroke: fill ? 'none' : this.paintValue(this.strokeStyle),
      opacity: this.globalAlpha,
    });
    if (!fill) {
      el.setAttribute('stroke-width', String(this.lineWidth));
      el.setAttribute('stroke-linecap', this.lineCap);
      el.setAttribute('stroke-linejoin', this.lineJoin);
      if (this.dash.length) el.setAttribute('stroke-dasharray', this.dash.join(' '));
    }
    let parent: SVGElement = this.svg;
    for (const id of this.clips) {
      const group = this.node('g', { 'clip-path': `url(#${id})` });
      parent.appendChild(group); parent = group;
    }
    parent.appendChild(el);
  }
  fill(): void { this.paint(true); }
  stroke(): void { this.paint(false); }
  fillRect(x: number, y: number, w: number, h: number): void {
    const old = { path: this.path, current: this.current, start: this.start };
    this.beginPath(); this.rect(x, y, w, h); this.fill();
    Object.assign(this, old);
  }
  clip(): void {
    const id = `md-chart-clip-${++this.sequence}`;
    const clip = this.node('clipPath', { id, clipPathUnits: 'userSpaceOnUse' });
    clip.appendChild(this.node('path', { d: this.path }));
    this.defs.appendChild(clip); this.clips = [...this.clips, id];
  }
  save(): void {
    this.stack.push({ fillStyle: this.fillStyle, strokeStyle: this.strokeStyle, lineWidth: this.lineWidth,
      lineCap: this.lineCap, lineJoin: this.lineJoin, globalAlpha: this.globalAlpha, dash: [...this.dash], clips: [...this.clips] });
  }
  restore(): void { const state = this.stack.pop(); if (state) Object.assign(this, state); }
}
