# Chart Series

`awc-chart-series` declares one series inside `awc-line-chart`, `awc-area-chart`, or `awc-bar-chart`. Repeat it for multiple series. Each direct child without a named `slot` supplies one series, in DOM order. While any such children exist, they take precedence over the parent's existing `series` array; removing them all restores that array unchanged.

```html
<awc-line-chart label="Revenue" no-animation>
  <awc-chart-series series-id="sales" label="Sales" color="primary" show-marks></awc-chart-series>
  <awc-chart-series series-id="costs" label="Costs" color="tertiary" dash="dashed"></awc-chart-series>
</awc-line-chart>
<script type="module">
  const chart = document.querySelector('awc-line-chart');
  chart.xAxis = { data: ['Jan', 'Feb', 'Mar'] };
  const [sales, costs] = chart.querySelectorAll('awc-chart-series');
  sales.data = [12, 18, 25];
  costs.data = [8, null, 11];
</script>
```

The child exposes all 24 series fields as typed properties. `seriesId` (`series-id`) maps to `series[].id`, and `seriesHidden` (`series-hidden`) maps to `series[].hidden`; standard HTML `id` and `hidden` retain their DOM meaning. The other properties keep their array API names: `label`, `data`, `stroke`, `fill`, `range`, `color`, `stack`, `curve`, `dash`, `connectNulls`, `showMarks`, `symbol`, `pointSymbols`, `pointColors`, `pointWidths`, `overlay`, `widthRatio`, `yAxisIndex`, `dashAfter`, `hollow`, `lineWidth`, and `markSize`.

A child `label` names the series; the parent's `label` titles the chart. A child `stack` is a grouping key; the parent's `stack` selects the stacking algorithm. Optional properties remain unset until authored, so parent defaults and interactive legend state keep working. Missing `data` defaults to `[]`. Explicit `false`, zero, and empty strings are retained.

Assign `data`, `range`, and the `point*` maps as JavaScript properties or framework property bindings. Their attributes also accept JSON for server-rendered markup, for example `data="[12,18,25]"` and `point-colors='{"0":"primary"}'`; React SSR preserves these structured values automatically. Invalid JSON or the wrong array/map shape is ignored. Reassign arrays/maps to update them: `sales.data = [...sales.data, 30]`. Mutating an existing array in place does not trigger an update. Scalar property assignments and attributes update the chart automatically. Clearing an optional property with `undefined` restores the parent's default.

The series fields have the same chart-specific meaning as the existing array API: line charts additionally accept `{x, y}` / `[x, y]` data points; area and bar charts use numeric/null data. This descriptor does not extend which per-series features a chart renderer supports. It is nonvisual, has no visible slots, and is ignored by pie charts and sparklines. Nested descriptors or children assigned to a named slot do not become series.
