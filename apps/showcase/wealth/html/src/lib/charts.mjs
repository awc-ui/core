/**
 * The chart elements, as markup.
 *
 * TWO CHANNELS, AND THE SPLIT IS DELIBERATE.
 *
 * `series` / `data` / `nodes` ride in a `serialized:` attribute, because that
 * is what makes the component's accessible data table — the screen-reader
 * version of the plot — render into the static HTML. That table is the one
 * thing that makes a canvas chart legible with JavaScript off, so it is worth
 * putting the payload in the markup.
 *
 * `xAxis` / `yAxis` / `yAxes` and `valueFormatter` ride in `data-chart` and are
 * applied by `client/charts.mjs` after load: the axes do not deserialize from
 * their attributes (an inconsistency in the components' prop declarations,
 * reported upstream, and the reason a chart set up from markup alone draws
 * `0..6` down the axis instead of the category names), and a formatter is a
 * closure over the translator, which no attribute could ever have carried.
 *
 * Paying for a script here costs this build nothing. A chart draws into a
 * `<canvas>`, and a canvas cannot be pre-painted — the plot is already
 * conditional on JavaScript in all five builds. Doing the same for the tables
 * would have cost something real, which is why those are written out complete.
 *
 * ONE WEALTH-SPECIFIC TRAP, inherited from the React build: `awc-pie-chart`
 * takes `data`, NOT `series`. `pieChart` below writes the right attribute so a
 * screen cannot get it wrong.
 */

import { attrs, html, raw } from './html.mjs';
import { prop } from './props.mjs';

/**
 * @param {string} tag one of awc-bar-chart / awc-line-chart / awc-area-chart
 * @param {object} options
 *   `series`     — plotted data, serialised into the attribute
 *   `config`     — { xAxis, yAxis, yAxes, format, axisFormats } for the client
 *   `attributes` — everything the component's readme lists as an attribute
 */
function chart(tag, { series, config = {}, attributes = {} }) {
  return html`<${raw(tag)}${attrs({
    series: prop(series),
    'data-chart': JSON.stringify(config),
    ...attributes,
  })}></${raw(tag)}>`;
}

export const barChart = (options) => chart('awc-bar-chart', options);
export const lineChart = (options) => chart('awc-line-chart', options);
export const areaChart = (options) => chart('awc-area-chart', options);

/**
 * The donut / pie. `data` is the payload prop on this component — the one
 * chart in the family that does not call it `series`. `children` is for the
 * center slot the overview's donut fills.
 */
export function pieChart({ data, config = {}, attributes = {}, children }) {
  return html`<awc-pie-chart${attrs({
    data: prop(data),
    'data-chart': JSON.stringify(config),
    ...attributes,
  })}>${children}</awc-pie-chart>`;
}

/**
 * The KPI-tile sparkline. `labels` and `data` are both structured; `format`
 * travels in `data-chart` like the charts above, because the tooltip formatter
 * is a closure too.
 *
 * `currency` and `digits` are the same `data-chart` channel, not a second one:
 * a KPI tile plots a EUR total and wants the compact default, while a price
 * series is quoted in the instrument's OWN currency at two digits, and a
 * tooltip that read €412 over a series of dollars would be a wrong number
 * rather than a differently-formatted one. Both are optional and omitted from
 * the payload when absent, so every existing call site is unchanged.
 */
export function sparkline({ data, labels, format = 'currency', currency, digits, attributes = {} }) {
  return html`<awc-sparkline${attrs({
    data: prop(data),
    labels: prop(labels),
    'data-chart': JSON.stringify({ format, currency, digits }),
    ...attributes,
  })}></awc-sparkline>`;
}

/**
 * The household tree. `nodes` is the structured payload, serialised like every
 * other chart's; `children` carries the `slot="empty"` message, which React
 * renders as a child of the element rather than as a prop.
 */
export function organizationChart({ nodes, attributes = {}, children = '' }) {
  return html`<awc-organization-chart${attrs({
    nodes: prop(nodes),
    ...attributes,
  })}>${children}</awc-organization-chart>`;
}
