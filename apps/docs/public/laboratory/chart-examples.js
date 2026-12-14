// Curated, data-backed ComponentDemo examples from the chart component docs.
// Props use Stencil property names so object-valued chart inputs stay typed.
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
const sales = [42, 55, 48, 71, 66, 89];
const trafficSeries = [
  { label: 'Search', color: 'primary', data: [42, 55, 48, 71, 66, 89] },
  { label: 'Social', color: 'secondary', data: [22, 27, 35, 31, 40, 46] },
  { label: 'Direct', color: 'tertiary', data: [16, 20, 18, 24, 27, 30] },
];
const trafficAxis = { data: months, label: 'Month' };

const ex = (tag, slug, title, label, props = {}, extra = {}) => ({
  // Keep published chart addresses stable independently of the DOM tag.
  id: `${tag.replace(/^awc-/, 'md-')}--${slug}`, tag, title, label, props, ...extra,
});

export const chartExamples = [
  ex('awc-area-chart', 'race', 'Energy race', 'Press play, or drag the slider', {
    label: 'Energy mix', stack: 'normal', curve: 'linear', legend: 'top-end',
    series: [
      { label: 'Coal', color: 'tertiary', data: [58, 54, 47, 40, 31, 22, 15] },
      { label: 'Gas', color: 'secondary', data: [22, 26, 30, 33, 34, 32, 28] },
      { label: 'Solar', color: 'primary', data: [1, 3, 7, 14, 24, 38, 55] },
    ], xAxis: { data: [2000, 2004, 2008, 2012, 2016, 2020, 2024] },
  }, { behavior: 'race' }),
  ...[false, true].map(rtl => ex('awc-area-chart', rtl ? 'rtl' : 'ltr', rtl ? 'Right to left' : 'Left to right',
    rtl ? 'Time flows from right to left' : 'Time flows from left to right', {
    label: 'Traffic sources', stack: 'normal', legend: 'bottom',
    series: trafficSeries, xAxis: trafficAxis,
  }, { wrapperStyle: `direction:${rtl ? 'rtl' : 'ltr'};` })),
  ex('awc-area-chart', 'rtl-reversed', 'Reversed data', 'Reversed months and values in a right-to-left chart', {
    label: 'Traffic sources', stack: 'normal', legend: 'none',
    series: trafficSeries.map(item => ({ ...item, data: [...item.data].reverse() })), xAxis: { ...trafficAxis, data: [...months].reverse() },
  }, { wrapperStyle: 'direction:rtl;' }),
  ...[0, -1, -2, -3, -4].map(density => ex('awc-area-chart', `density-${String(density).replace('-', 'minus-')}`,
    `Density ${density}`, 'Density 0 through -4 — padding, corner radius and axis type all taper', {
      density, label: 'Sessions', stack: 'normal', legend: 'none',
      series: trafficSeries, xAxis: trafficAxis,
    })),
  ...[0, -3].map(density => ex('awc-area-chart', `rtl-density-${String(density).replace('-', 'minus-')}`,
    `RTL density ${density}`, 'dir=rtl at density 0 and -3', {
      density, label: 'Sessions', stack: 'normal', legend: 'none',
      series: trafficSeries, xAxis: trafficAxis,
    }, { wrapperStyle: 'direction:rtl;' })),
  ex('awc-area-chart', 'zoom-parts', 'Zoom slider parts', 'Drag the slider to inspect the themed zoom handle', {
    label: 'Sessions', stack: 'normal', zoom: 'slider', legend: 'bottom',
    series: trafficSeries, xAxis: trafficAxis,
  }, { style: '.chart-example::part(zoom-handle) { background: var(--md-sys-color-primary); }' }),

  ex('awc-bar-chart', 'drilldown', 'Regional drilldown', 'Click a bar to descend', {
    label: 'Population', legend: 'none', showLabels: true, clickable: true,
    series: [{ label: 'Population (M)', color: 'primary', data: [1460, 4753, 748, 1041, 45] }],
    xAxis: { data: ['Africa', 'Asia', 'Europe', 'Americas', 'Oceania'] },
  }, { behavior: 'drilldown' }),
  ex('awc-bar-chart', 'race', 'City population race', 'Press play — city populations, 1950 → 2020', {
    label: 'City population', layout: 'horizontal', legend: 'none', showLabels: true,
    series: [{ label: 'Population (M)', color: 'primary', data: [18.8, 37.4, 30.3, 27.1, 21.8, 22.0] }],
    xAxis: { data: ['New York', 'Tokyo', 'Delhi', 'Shanghai', 'Mexico City', 'São Paulo'] },
  }, { behavior: 'race' }),
  ex('awc-bar-chart', 'events', 'Chart events', 'Every event, live — click a bar, toggle a legend chip, drag the zoom slider', {
    label: 'Revenue by region', legend: 'top-end', zoom: 'slider', clickable: true,
    series: trafficSeries, xAxis: trafficAxis,
  }),
  ...[false, true].map(rtl => ex('awc-bar-chart', rtl ? 'rtl' : 'ltr', rtl ? 'Right to left' : 'Left to right',
    'Same markup, dir=ltr vs dir=rtl', { label: 'Revenue by region', legend: 'top-end',
      series: trafficSeries, xAxis: trafficAxis }, { wrapperStyle: `direction:${rtl ? 'rtl' : 'ltr'};` })),
  ex('awc-bar-chart', 'rtl-locale', 'Arabic locale', 'dir=rtl with locale=ar-EG vs dir=rtl alone', {
    locale: 'ar-EG', label: 'الإيرادات حسب المنطقة', legend: 'none', showLabels: true,
    series: [{ label: 'الإيرادات', data: [1234, 980, 1520, 1120] }],
    xAxis: { data: ['القاهرة', 'دبي', 'الرياض', 'عمّان'] },
  }, { wrapperStyle: 'direction:rtl;' }),
  ...[0, -1, -2, -3, -4].map(density => ex('awc-bar-chart', `density-${String(density).replace('-', 'minus-')}`,
    `Density ${density}`, 'Density 0 through -4 — padding, shape and the height floor all taper', {
      density, label: 'Revenue by region', legend: 'none', series: trafficSeries, xAxis: trafficAxis,
    })),
  ...[0, -4].map(density => ex('awc-bar-chart', `rtl-density-${String(density).replace('-', 'minus-')}`,
    `RTL density ${density}`, 'dir=rtl at density 0 and -4', {
      density, locale: 'ar-EG', label: 'الإيرادات', legend: 'none', showLabels: true,
      series: trafficSeries, xAxis: trafficAxis,
    }, { wrapperStyle: 'direction:rtl;' })),
  ex('awc-bar-chart', 'canvas-part', 'Canvas part', '::part(canvas) — the plot box, outlined', {
    label: 'Sessions by device', legend: 'bottom', series: [{ label: 'Sessions', data: [320, 210, 150] }],
    xAxis: { data: ['Desktop', 'Mobile', 'Tablet'] },
  }, { style: '.chart-example::part(canvas) { outline: 2px solid var(--md-sys-color-primary); }' }),

  ...['expressive', 'grow', 'fade', 'draw', 'stagger', 'none'].map(animation =>
    ex('awc-line-chart', `animation-${animation}`, animation === 'none' ? 'No animation' : `${animation[0].toUpperCase()}${animation.slice(1)} animation`,
      animation === 'none' ? 'Render the final values immediately' : 'Use Reset to replay the entrance animation', {
        animation, curve: 'smooth', grid: 'both', legend: 'none',
        series: [{ label: 'Revenue', data: [40, 62, 55, 78, 70, 96, 88, 110, 102, 128] }],
        xAxis: { data: [...months, 'Jul', 'Aug', 'Sep', 'Oct'] },
      }, { style: 'block-size:200px;' })),
  ex('awc-line-chart', 'sequential-draw', 'Sequential draw', 'Use Reset to draw each line in turn', {
    label: 'Units sold by region', animation: 'stagger', animationDuration: 700, legend: 'bottom',
    series: [{ label: 'North', data: [12, 18, 15, 23, 28] }, { label: 'South', data: [8, 11, 16, 17, 24] }],
    xAxis: { data: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] },
  }),
  ex('awc-line-chart', 'race', 'Championship race', 'Press play, or drag the slider', {
    label: "F1 drivers' championship", curve: 'linear', legend: 'top-end',
    series: [{ label: 'Driver A', data: [10, 18, 22, 30, 38, 45] }, { label: 'Driver B', data: [15, 20, 24, 27, 32, 40] }],
    xAxis: { data: [1, 2, 3, 4, 5, 6], label: 'Race' },
  }, { behavior: 'race' }),
  ...[false, true].map(rtl => ex('awc-line-chart', rtl ? 'rtl' : 'ltr', rtl ? 'Right to left' : 'Left to right',
    'Same markup and the same data, dir=ltr vs dir=rtl', { label: 'Sessions', legend: 'top-end',
      grid: 'horizontal', showMarks: true, series: trafficSeries, xAxis: trafficAxis }, { wrapperStyle: `direction:${rtl ? 'rtl' : 'ltr'};` })),
  ...[0, -1, -2, -3, -4].map(density => ex('awc-line-chart', `density-${String(density).replace('-', 'minus-')}`,
    `Density ${density}`, 'Density 0 through -4 — padding, axis labels and the legend all taper', {
      density, label: 'Sessions', legend: 'top-end', series: trafficSeries, xAxis: trafficAxis,
    })),
  ex('awc-line-chart', 'custom-parts', 'Canvas and footer parts', '::part(canvas) and ::part(footer) overridden from outside the shadow root', {
    label: 'Sessions', legend: 'top-end', series: trafficSeries, xAxis: trafficAxis,
  }, { style: '.chart-example::part(canvas) { outline: 1px solid var(--md-sys-color-outline); } .chart-example::part(footer) { color: var(--md-sys-color-primary); }' }),

  ex('awc-pie-chart', 'donut-race', 'Donut race', 'Press play, or drag the year', {
    label: 'Nuclear generation by country', innerRadius: '40%',
    data: [{ label: 'United States', value: 781.86 }, { label: 'United Kingdom', value: 40.59 }, { label: 'France', value: 380.45 }, { label: 'Germany', value: 0 }, { label: 'Japan', value: 84.91 }],
  }, { behavior: 'race' }),
  ex('awc-pie-chart', 'drilldown', 'Category drilldown', 'Click a slice to descend', {
    label: 'Traffic sources', legend: 'right', innerRadius: '45%',
    data: [{ label: 'Direct', value: 320 }, { label: 'Organic search', value: 240 }, { label: 'Paid social', value: 180 }, { label: 'Referral', value: 120 }],
  }, { behavior: 'drilldown' }),

  ex('awc-sparkline', 'kpi-card', 'KPI card', 'Weekly signups with an inline trend', {
    variant: 'area', color: 'primary', heightProp: '32px', data: [12, 18, 15, 24, 31, 27, 36],
  }, { wrapperStyle: 'max-inline-size:260px;padding:16px;display:grid;gap:6px;' }),
  ...[false, true].map(rtl => ex('awc-sparkline', rtl ? 'rtl' : 'ltr', rtl ? 'Right to left' : 'Left to right',
    'Same array, dir=ltr vs dir=rtl — the rise climbs right, then left', { variant: 'bar', color: 'primary', min: 0, heightProp: '64px', data: [4, 9, 14, 20, 27, 35, 44] }, { wrapperStyle: `direction:${rtl ? 'rtl' : 'ltr'};` })),
  ex('awc-sparkline', 'fixed-height', 'Fixed height', 'The default 28px height stays fixed at density -4', {
    variant: 'area', color: 'primary', data: [4, 9, 14, 20, 27, 35, 44],
  }, { density: -4 }),
  ex('awc-sparkline', 'canvas-part', 'Canvas part', '::part(canvas) — the drawing surface outlined, so you can see the box the engine gets', {
    variant: 'line', color: 'primary', heightProp: '48px', data: [12, 18, 15, 24, 31, 27, 36],
  }, { style: '.chart-example::part(canvas) { outline: 2px solid var(--md-sys-color-primary); }' }),
];

const BAR_TREE = [
  { label: 'Africa', value: 1460, children: [{ label: 'Nigeria', value: 223 }, { label: 'Ethiopia', value: 126 }, { label: 'Egypt', value: 112 }, { label: 'DR Congo', value: 102 }, { label: 'Tanzania', value: 67 }] },
  { label: 'Asia', value: 4753, children: [{ label: 'China', value: 1425 }, { label: 'India', value: 1428 }, { label: 'Indonesia', value: 277 }, { label: 'Pakistan', value: 240 }, { label: 'Bangladesh', value: 173 }] },
  { label: 'Europe', value: 748, children: [{ label: 'Russia', value: 144 }, { label: 'Germany', value: 83 }, { label: 'UK', value: 68 }, { label: 'France', value: 65 }, { label: 'Italy', value: 59 }] },
  { label: 'Americas', value: 1041, children: [{ label: 'USA', value: 340 }, { label: 'Brazil', value: 216 }, { label: 'Mexico', value: 128 }, { label: 'Colombia', value: 52 }, { label: 'Argentina', value: 45 }] },
  { label: 'Oceania', value: 45, children: [{ label: 'Australia', value: 26 }, { label: 'Papua New Guinea', value: 10 }, { label: 'New Zealand', value: 5 }] },
];
const PIE_TREE = [
  { label: 'Direct', value: 320, children: [{ label: 'Bookmarks', value: 180 }, { label: 'Typed URL', value: 140 }] },
  { label: 'Organic search', value: 240, children: [{ label: 'Google', value: 190 }, { label: 'Bing', value: 32 }, { label: 'Other', value: 18 }] },
  { label: 'Paid social', value: 180, children: [{ label: 'Instagram', value: 96 }, { label: 'LinkedIn', value: 54 }, { label: 'X', value: 30 }] },
  { label: 'Referral', value: 120 },
];
const BAR_CITIES = ['New York', 'Tokyo', 'Delhi', 'Shanghai', 'Mexico City', 'São Paulo'];
const BAR_FRAMES = [
  [12.3, 11.3, 1.4, 4.3, 3.4, 2.3], [14.2, 16.7, 2.3, 6.9, 5.4, 4.0],
  [16.2, 23.3, 3.5, 6.0, 8.8, 7.6], [15.6, 28.5, 5.6, 5.9, 13.0, 12.1],
  [16.1, 32.5, 9.4, 7.8, 15.6, 14.8], [17.8, 34.5, 15.7, 14.2, 18.5, 17.0],
  [18.4, 36.9, 21.9, 19.9, 20.1, 19.7], [18.8, 37.4, 30.3, 27.1, 21.8, 22.0],
];
const PIE_YEARS = [1965, 1980, 1995, 2010, 2024];
const PIE_HISTORY = [
  { label: 'United States', values: [3.85, 119.97, 403.88, 780.06, 781.86] },
  { label: 'United Kingdom', values: [15.13, 33.62, 61.09, 81.62, 40.59] },
  { label: 'France', values: [.9, 14.71, 224.1, 451.53, 380.45] },
  { label: 'Germany', values: [.12, 14.46, 138.64, 163.05, 0] },
  { label: 'Japan', values: [.03, 19.7, 159.58, 293.04, 84.91] },
];

/** Attach controls and real chart events; no chart data changes until input. */
export function bindChartExample(node, example) {
  if (!node || !example?.behavior || !node.parentElement) return () => {};
  const doc = node.ownerDocument;
  const parent = node.parentElement;
  const controls = doc.createElement('div');
  controls.className = 'chart-example-controls';
  controls.style.cssText = 'display:flex;align-items:center;gap:8px;margin-block:8px;flex-wrap:wrap;';
  const button = (text, label) => {
    const el = doc.createElement('awc-button'); el.setAttribute('variant', 'tonal'); el.setAttribute('density', '-2'); el.textContent = text; el.setAttribute('aria-label', label); return el;
  };
  let removeBehavior = () => {};
  if (example.behavior === 'race') {
    const play = button('Play', 'Play chart race');
    const reset = button('Reset', 'Reset chart race');
    const slider = doc.createElement('input'); slider.type = 'range'; slider.min = '0'; slider.max = '1000'; slider.value = '1000'; slider.setAttribute('aria-label', 'Race progress'); slider.style.flex = '1 1 160px';
    const readout = doc.createElement('output'); readout.textContent = example.tag === 'awc-pie-chart' ? String(PIE_YEARS.at(-1)) : example.tag === 'awc-bar-chart' ? '2020' : '100%';
    controls.append(play, slider, reset, readout); parent.append(controls);
    const win = doc.defaultView;
    let raf = 0, last = 0, progress = 1;
    const setPlayState = running => { play.textContent = running ? 'Pause' : 'Play'; play.setAttribute('aria-label', running ? 'Pause chart race' : 'Play chart race'); };
    const update = p => {
      progress = Math.max(0, Math.min(1, p)); slider.value = String(Math.round(progress * 1000));
      if (example.tag === 'awc-pie-chart') {
        const t = progress * (PIE_YEARS.length - 1), i = Math.min(PIE_YEARS.length - 2, Math.floor(t)), f = t >= PIE_YEARS.length - 1 ? 1 : t - i;
        node.data = PIE_HISTORY.map(s => ({ label: s.label, value: Math.max(0, Math.round((s.values[i] + (s.values[i + 1] - s.values[i]) * f) * 10) / 10) }));
        readout.textContent = String(Math.round(PIE_YEARS[0] + (PIE_YEARS.at(-1) - PIE_YEARS[0]) * progress));
      } else if (example.tag === 'awc-bar-chart') {
        const t = progress * (BAR_FRAMES.length - 1), i = Math.min(BAR_FRAMES.length - 2, Math.floor(t)), f = t >= BAR_FRAMES.length - 1 ? 1 : t - i;
        const ordered = BAR_CITIES.map((label, k) => ({ label, value: Math.round((BAR_FRAMES[i][k] + (BAR_FRAMES[i + 1][k] - BAR_FRAMES[i][k]) * f) * 10) / 10 })).sort((a, b) => b.value - a.value);
        node.xAxis = { data: ordered.map(d => d.label) };
        node.series = [{ label: 'Population (M)', color: 'primary', data: ordered.map(d => d.value) }];
        readout.textContent = `${1950 + Math.round(70 * progress)}`;
      } else {
        // Keep every point visible; interpolate values from zero to the actual
        // data while preserving the original category and series order.
        const base = example.props.series || [];
        node.series = base.map(s => ({ ...s, data: s.data.map(v => v == null ? v : Math.round(v * progress * 100) / 100) }));
        readout.textContent = `${Math.round(progress * 100)}%`;
      }
    };
    const stop = () => { if (raf) win.cancelAnimationFrame(raf); raf = 0; last = 0; setPlayState(false); };
    const step = now => {
      if (!node.isConnected) return stop();
      if (!last) last = now;
      const next = Math.min(1, progress + (now - last) / 8000); last = now; update(next);
      if (next >= 1) return stop();
      raf = win.requestAnimationFrame(step);
    };
    const toggle = () => {
      if (raf) return stop();
      if (progress >= 1) update(0);
      setPlayState(true); last = 0; raf = win.requestAnimationFrame(step);
    };
    const input = () => { stop(); update(Number(slider.value) / 1000); };
    const resetRace = () => { stop(); update(1); };
    play.addEventListener('click', toggle); reset.addEventListener('click', resetRace); slider.addEventListener('input', input);
    removeBehavior = () => { stop(); play.removeEventListener('click', toggle); reset.removeEventListener('click', resetRace); slider.removeEventListener('input', input); };
  } else {
    const back = button('Back', 'Go up one chart level'); back.disabled = true;
    const trail = doc.createElement('output'); trail.textContent = example.tag === 'awc-pie-chart' ? 'All traffic' : 'World';
    controls.append(back, trail); parent.append(controls);
    const tree = example.tag === 'awc-pie-chart' ? PIE_TREE : BAR_TREE;
    let level = tree, parentIndex = -1, busy = false;
    const show = () => {
      if (example.tag === 'awc-pie-chart') node.data = level.map(d => ({ label: d.label, value: d.value }));
      else { node.series = [{ label: 'Population (M)', color: 'primary', data: level.map(d => d.value) }]; node.xAxis = { data: level.map(d => d.label) }; node.clickable = level.some(d => d.children?.length); }
      back.disabled = parentIndex < 0; trail.textContent = parentIndex < 0 ? (example.tag === 'awc-pie-chart' ? 'All traffic' : 'World') : `${example.tag === 'awc-pie-chart' ? 'All traffic' : 'World'} › ${tree[parentIndex].label}`;
    };
    const click = async event => {
      if (busy) return;
      const index = event.detail?.dataIndex, item = level[index];
      if (!item?.children?.length) return;
      busy = true;
      try { await node.drill?.(index, 'down'); parentIndex = index; level = item.children; show(); } finally { busy = false; }
    };
    const goBack = async () => {
      if (busy || parentIndex < 0) return;
      busy = true;
      try { await node.drill?.(parentIndex, 'up'); parentIndex = -1; level = tree; show(); } finally { busy = false; }
    };
    const eventName = example.tag === 'awc-pie-chart' ? 'mdSliceClick' : 'mdBarClick';
    node.addEventListener(eventName, click); back.addEventListener('click', goBack);
    removeBehavior = () => { node.removeEventListener(eventName, click); back.removeEventListener('click', goBack); };
  }
  return () => { removeBehavior(); controls.remove(); };
}
