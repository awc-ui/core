# awc-sparkline-point

A nonvisual indexed point for `awc-sparkline`, with separate `value` and optional `label` properties.

```html
<awc-sparkline no-animation show-marks="all">
  <awc-sparkline-point value="12" label="Monday"></awc-sparkline-point>
  <awc-sparkline-point value="null" label="Tuesday"></awc-sparkline-point>
  <awc-sparkline-point value="18" label="Wednesday"></awc-sparkline-point>
</awc-sparkline>
```

Only direct children in the default slot participate. Each eligible descriptor keeps one array position: an omitted value, removed value attribute, or `value="null"` is a gap, not zero. Numeric zero remains a real point. This preserves existing gap and click-index behavior; line/area sparklines retain their existing policy of connecting across gaps.

Children override the chart's `data` array without modifying it. Removing every eligible descriptor restores the latest legacy array. Named-slot and wrapped descriptors are ignored.

Labels may be strings, numbers, or `Date` objects when assigned as properties. If no child supplies a label, the parent's `labels` array is used unchanged. If any label is supplied, each missing child label uses `labels[index]`, then its numeric index. Zero and empty-string labels are preserved. Clear an optional label by assigning `undefined` or removing its attribute. Framework SSR wrappers preserve label types using an internal serialized transport; ordinary HTML label text remains literal.

Property changes, insertion/removal/reordering, and slot changes update the chart. `mdSparkClick` remains on the sparkline and reports the original point position, including positions separated by gaps. The descriptor itself is always nonvisual.
