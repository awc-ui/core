import { isChartColor, safeChartColor, setChartColor, svgChartColor } from './color-value';

// Exercise the real mock style serializer used by SSR, without browser parsing.
describe('chart color values without CSS.supports', () => {
  let css: PropertyDescriptor | undefined;
  beforeEach(() => {
    css = Object.getOwnPropertyDescriptor(globalThis, 'CSS');
    Object.defineProperty(globalThis, 'CSS', { configurable: true, value: undefined });
  });
  afterEach(() => {
    if (css) Object.defineProperty(globalThis, 'CSS', css);
    else delete (globalThis as { CSS?: unknown }).CSS;
  });

  it.each([
    '#abc', '#abcd', '#123456', '#12345678', 'rebeccapurple', 'transparent', 'currentColor', 'CanvasText',
    'rgb(103, 80, 164)', 'rgb(103 80 164 / 50%)', 'hsl(270deg 40% 50%)', 'hwb(270 20% 30%)',
    'lab(50% 20 30)', 'oklch(60% .2 270)', 'color(display-p3 1 0 .5)',
    'var(--md-sys-color-primary, #6750A4)', 'var(--accent, var(--md-sys-color-primary, red))',
    'color-mix(in srgb, var(--accent) 50%, transparent)', 'light-dark(white, black)',
  ])('preserves a color value: %s', color => {
    expect(isChartColor(color)).toBe(true);
    const el = document.createElement('span');
    setChartColor(el.style, 'background-color', color);
    expect(el.style.getPropertyValue('background-color')).toBe(color);
    expect(el.outerHTML).toContain(color);
  });

  it.each([
    'red;position:fixed;inset:0;z-index:123456', 'red\n', 'red\r', 'red\t', 'red\0',
    'red!important', 'red/*comment*/', 'red"', "red'", 'red}',
    'url(https://chart-color.invalid/p.svg#p)', 'URL(#user-paint)', 'url (#user-paint)',
    String.raw`u\72l(#user-paint)`, 'var(--x,url(#user-paint))',
    'color-mix(in srgb, red, URL(#user-paint))', 'var(--x, image-set(red))',
    'inherit', 'unset', 'revert', 'none', '#abcde', 'var(x)', 'var(--x) red', 'var(--x',
  ])('rejects declarations, controls and paint resources: %s', color => {
    expect(isChartColor(color)).toBe(false);
    expect(safeChartColor(color, color)).toBe('transparent');
    const el = document.createElement('span');
    el.style.cssText = 'position:absolute';
    setChartColor(el.style, 'background-color', color);
    setChartColor(el.style, 'color', color);
    expect(el.style.cssText).toBe('position: absolute; background-color: transparent; color: transparent;');
  });

  it('constrains deferred SVG variables to colors, while retaining theme resolution', () => {
    expect(svgChartColor('var(--accent, red)')).toBe('color-mix(in srgb, var(--accent, red) 100%, transparent)');
    expect(svgChartColor('url(#user-paint)')).toBe('transparent');
  });
});
