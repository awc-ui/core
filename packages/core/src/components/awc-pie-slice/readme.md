# awc-pie-slice

A nonvisual slice descriptor for `awc-pie-chart`. Each slice has separate typed properties: `label`, `value`, `color`, `selected`, `radius`, `sliceId`, `sliceHidden`, and `childSlices`.

```html
<awc-pie-chart label="Revenue" no-animation>
  <awc-pie-slice label="Retail" value="62" slice-id="retail">
    <awc-pie-slice label="Online" value="40" slice-id="online"></awc-pie-slice>
    <awc-pie-slice label="Stores" value="22" slice-id="stores"></awc-pie-slice>
  </awc-pie-slice>
  <awc-pie-slice label="Wholesale" value="38" color="tertiary"></awc-pie-slice>
</awc-pie-chart>
```

Only direct children in the default slot participate. Nest slices directly inside another slice to describe additional rings at any depth. DOM order controls datum order. Named-slot descriptors and descriptors inside ordinary wrapper elements are ignored.

Direct slice children take precedence over the chart's existing `data` array without changing it. Removing every eligible child restores the latest `data` value. The same rule applies within a slice: nested descriptors override its `childSlices` array; removing them restores that fallback. Assign arrays as JavaScript properties or framework bindings, and replace arrays to update them. SSR wrappers transport `childSlices` through escaped JSON.

`label` defaults to an empty string and `value` to zero; the other properties are optional. `slice-id` and `slice-hidden` describe chart data. Standard DOM `id` and `hidden` keep their DOM meaning. The descriptor itself is always nonvisual, including outside a chart.

Property updates, child insertion/removal/reordering, and slot changes update the chart. The chart retains its existing `mdSliceClick` and `mdLegendClick` events; nested click indices follow the chart's depth-first datum ordering. The parent owns legends, tooltips, keyboard interaction, layout and accessibility.
