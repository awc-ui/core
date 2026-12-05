/** Color values only, never CSS declarations or SVG paint-server URLs. SSR's
 * mock style setter is not a parser, so validate before assigning properties. */
const names = new Set(('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen transparent currentcolor canvas canvastext linktext visitedtext activetext buttonface buttontext buttonborder field fieldtext highlight highlighttext selecteditem selecteditemtext mark marktext graytext accentcolor accentcolortext').split(' '));
const functions = new Set('var rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix light-dark calc min max clamp'.split(' '));

export function isChartColor(value: string): boolean {
  // No escapes/comments/control characters: they can disguise url() or split
  // declarations when a permissive mock serializes a property value verbatim.
  if (typeof value !== 'string' || /[^#a-zA-Z0-9_+.,%()/ -]|\/\*|\*\//.test(value)) return false;
  const color = value.trim();
  if (!color) return false;
  let depth = 0;
  for (let i = 0; i < color.length; i++) {
    if (color[i] === '(') depth++;
    if (color[i] === ')' && (--depth < 0 || (depth === 0 && i !== color.length - 1))) return false;
  }
  if (depth !== 0) return false;
  for (const match of color.matchAll(/([a-zA-Z][\w-]*)\s*\(/g)) if (!functions.has(match[1].toLowerCase())) return false;
  for (const match of color.matchAll(/\bvar\(([^,)]*)/gi)) if (!/^--[\w-]+$/.test(match[1].trim())) return false;
  const shaped = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(color) || names.has(color.toLowerCase()) || /^(?:var|rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(.+\)$/i.test(color);
  return shaped && (typeof CSS === 'undefined' || typeof CSS.supports !== 'function' || CSS.supports('color', color));
}

export function safeChartColor(value: string, fallback = 'transparent'): string {
  return isChartColor(value) ? value : isChartColor(fallback) ? fallback : 'transparent';
}

export function setChartColor(style: CSSStyleDeclaration, property: 'color' | 'background-color', value: string): void {
  style.setProperty(property, safeChartColor(value));
}

/** SVG fill/stroke accept URLs; color-mix constrains a deferred var() to the
 * CSS <color> grammar even if the page defines that variable as a URL. */
export function svgChartColor(value: string): string {
  const color = safeChartColor(value);
  return /var\(/i.test(color) ? `color-mix(in srgb, ${color} 100%, transparent)` : color;
}
