// Named fixtures from the chart documentation. Only the named demos install these callbacks.
const wholeNumber = new Intl.NumberFormat('en-US');
const days = Object.fromEntries(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  .map(day => [day.slice(0, 3), day]));

export function prepareChartVariant(example) {
  if (example.tag !== 'awc-area-chart' || example.id !== 'md-area-chart--fan-forecast') return example;

  const actual = [18.7, 19.1, 20.4, 21.6, 19.8, 19.4, 19.9, 21.7];
  const forecast = [21.6, 24.9, 23.4, 24.2, 24.5, 26.1, 27.2, 27.6];
  const anchor = actual.at(-1);
  const confidence = (sigma, opacity) => ({
    label: `${sigma}σ confidence`,
    color: `color-mix(in srgb, var(--md-sys-color-error, #B3261E) ${opacity}%, transparent)`,
    range: [
      ...Array(actual.length - 1).fill(null), [anchor, anchor],
      ...forecast.map((mean, index) => {
        const spread = sigma * 0.9 * Math.sqrt(index + 1);
        return [mean - spread, mean + spread];
      }),
    ],
  });
  example.props.series = [
    confidence(3, 18), confidence(2, 30), confidence(1, 45),
    { label: 'Net income', color: 'primary', data: [...actual, ...forecast], fill: false },
  ];
  return example;
}

function element(doc, tag, css, text) {
  const item = doc.createElement(tag);
  if (css) item.style.cssText = css;
  if (text != null) item.textContent = text;
  return item;
}

function chartTooltip(node, ctx) {
  const doc = node.ownerDocument;
  const rows = ctx.series;
  const pie = node.localName === 'awc-pie-chart';
  const area = node.localName === 'awc-area-chart';
  const bar = node.localName === 'awc-bar-chart';
  const hasTotal = area || bar;
  if (pie && !rows[0]) return undefined;

  const card = element(doc, 'div', 'min-width:170px;font-variant-numeric:tabular-nums');
  const label = pie ? rows[0].label : area && Object.hasOwn(days, ctx.axisLabel) ? days[ctx.axisLabel] : ctx.axisLabel;
  card.append(element(doc, 'div', 'font-size:.68em;letter-spacing:.1em;text-transform:uppercase;opacity:.65', label));

  const total = rows.reduce((sum, row) => sum + (row.value ?? 0), 0);
  if (hasTotal || pie) {
    const header = element(doc, 'div', 'display:flex;align-items:baseline;gap:5px;margin:2px 0 7px');
    header.append(
      element(doc, 'strong', 'font-size:1.5em;line-height:1.1', pie ? rows[0].formattedValue : wholeNumber.format(total)),
      element(doc, 'span', 'font-size:.76em;opacity:.65', bar ? 'sessions' : 'visits'),
    );
    if (area && ctx.dataIndex > 0) {
      const previous = (node.series ?? []).reduce((sum, series) => {
        const value = series.data?.[ctx.dataIndex - 1];
        return sum + (typeof value === 'number' ? value : 0);
      }, 0);
      if (previous) {
        const delta = Math.round(((total - previous) / previous) * 100);
        header.append(element(doc, 'strong', 'margin-inline-start:auto;font-size:.73em', `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}%`));
      }
    }
    card.append(header);
  }

  const highlighted = row => ctx.focusedSeriesIndex == null || ctx.focusedSeriesIndex < 0 || row.focused;
  const colorMark = (row, css) => {
    const mark = element(doc, 'span', css);
    mark.style.backgroundColor = row.color;
    return mark;
  };
  if (area) {
    const composition = element(doc, 'div', 'display:flex;gap:2px;height:6px;margin-block-end:6px');
    for (const row of rows) {
      const segment = colorMark(row, 'border-radius:8px');
      segment.style.flexGrow = Math.max(row.value ?? 0, 0.001);
      segment.style.opacity = highlighted(row) ? '1' : '.35';
      composition.append(segment);
    }
    card.append(composition);
  }
  if (pie) {
    const share = element(doc, 'div', 'display:flex;gap:8px;align-items:center;font-size:.8em', 'Share of all traffic');
    share.prepend(colorMark(rows[0], 'width:9px;height:9px;border-radius:3px'));
    card.append(share);
    return card;
  }
  function appendRow(row, missing = false) {
    const line = element(doc, 'div', 'display:grid;grid-template-columns:9px 1fr auto;gap:8px;align-items:center;padding:2px 0');
    if (missing || !highlighted(row)) line.style.opacity = '.55';
    line.append(
      colorMark(row, 'width:9px;height:9px;border-radius:3px'),
      element(doc, 'span', '', row.label),
      element(doc, missing ? 'span' : 'strong', '', missing ? 'No reading' : row.formattedValue),
    );
    if (hasTotal) {
      const percentage = total ? (row.value ?? 0) / total * 100 : 0;
      line.style.gridTemplateColumns += ' 35px';
      line.append(element(doc, 'span', 'text-align:end;opacity:.65', `${Math.round(percentage)}%`));
      if (bar) {
        const rule = colorMark(row, 'height:3px;border-radius:8px;grid-column:2 / -1');
        rule.style.width = `${Math.max(0, Math.min(100, percentage))}%`;
        line.append(rule);
      }
    }
    card.append(line);
  }
  rows.forEach(row => appendRow(row));
  ctx.missing?.forEach(row => appendRow(row, true));
  return card;
}

const formatEvent = {
  mdAreaClick: detail => `${detail.series?.label ?? `Series ${detail.seriesIndex}`} at ${detail.axisValue} = ${detail.value ?? '—'}`,
  mdMarkerClick: detail => `${detail.series?.label ?? `Series ${detail.seriesIndex}`} at ${detail.axisValue} = ${detail.value ?? '—'}`,
  mdLineClick: detail => `Series ${detail.seriesIndex}, nearest point ${detail.dataIndex}`,
  mdAxisClick: detail => `${detail.axisValue} · ${detail.seriesValues.map(row => `${row.label} ${row.value ?? '—'}`).join(', ')}`,
  mdLegendClick: detail => `Series ${detail.seriesIndex} ${detail.selected ? 'shown' : 'hidden'}`,
  mdZoom: detail => detail.reset ? 'Reset' : `Indexes ${detail.startIndex}–${detail.endIndex}`,
  mdBarClick: detail => `Bar ${detail.dataIndex} = ${detail.value ?? '—'}`,
  mdSparkClick: detail => `Point ${detail.dataIndex} = ${detail.value ?? '—'}`,
};

function bindEventLog(node, events) {
  const doc = node.ownerDocument;
  const existing = node.querySelector('[data-event-log]');
  const log = existing ?? element(doc, 'div',
    'display:grid;gap:4px;padding-block-start:8px;font:.8rem ui-monospace,monospace',
    'No events yet. Interact with the chart to see its event payloads.');
  log.setAttribute('role', 'log');
  if (!existing) {
    if (node.localName === 'awc-sparkline') node.after(log);
    else {
      log.slot = 'footer';
      node.append(log);
    }
  }

  const handlers = events.map(name => {
    const listener = event => {
      if (event.target !== node || !event.detail) return;
      if (!log.querySelector('[data-chart-event]')) log.replaceChildren();
      const row = element(doc, 'div', 'display:flex;flex-wrap:wrap;gap:0 8px;overflow-wrap:anywhere');
      row.dataset.chartEvent = '';
      row.append(
        element(doc, 'strong', 'color:var(--md-sys-color-primary)', name),
        element(doc, 'span', '', formatEvent[name](event.detail)),
      );
      log.prepend(row);
      while (log.children.length > 4) log.lastElementChild.remove();
    };
    node.addEventListener(name, listener);
    return [name, listener];
  });
  return () => {
    for (const [name, listener] of handlers) node.removeEventListener(name, listener);
    if (!existing) log.remove();
  };
}

export function bindChartVariant(node, example) {
  if (node.localName !== example.tag) return undefined;
  switch (example.id) {
    case 'md-area-chart--fan-forecast':
      node.valueFormatter = value => value == null ? '—' : `${value.toFixed(1)}M`;
      break;
    case 'md-area-chart--custom-tooltip':
    case 'md-bar-chart--custom-tooltip':
    case 'md-line-chart--custom-tooltip':
    case 'md-pie-chart--custom-tooltip':
      node.tooltipRenderer = context => chartTooltip(node, context);
      break;
    case 'md-bar-chart--events':
      return bindEventLog(node, ['mdBarClick', 'mdAxisClick', 'mdLegendClick', 'mdZoom']);
    case 'md-area-chart--event-payloads':
      node.valueFormatter = value => `${wholeNumber.format(value ?? 0)} GB`;
      return bindEventLog(node, ['mdAreaClick', 'mdAxisClick', 'mdLegendClick', 'mdZoom']);
    case 'md-line-chart--event-payloads':
      node.valueFormatter = value => wholeNumber.format(value ?? 0);
      return bindEventLog(node, ['mdMarkerClick', 'mdLineClick', 'mdAxisClick', 'mdLegendClick', 'mdZoom']);
    case 'md-pie-chart--nested-rings':
      node.valueFormatter = value => `${value.toFixed(2)}%`;
      break;
    case 'md-sparkline--event-payloads':
      node.valueFormatter = value => wholeNumber.format(value ?? 0);
      return bindEventLog(node, ['mdSparkClick']);
  }
  return undefined;
}
