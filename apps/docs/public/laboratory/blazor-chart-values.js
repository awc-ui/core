/** Lossless, typed C# projections for editable chart properties and declarations. */
const categoryTags = new Set(['awc-area-chart', 'awc-bar-chart']);
const chartTags = new Set([...categoryTags, 'awc-line-chart', 'awc-pie-chart', 'awc-sparkline']);
const string = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const number = value => Object.is(value, -0) ? '-0d' : `${value}d`;
const array = (type, values) => {
  // Razor maps expression columns back to the .razor file. Keep large
  // datasets within the compiler's #line range without splitting literals.
  if (values.length > 64) {
    const rows = [];
    for (let i = 0; i < values.length; i += 8) rows.push(values.slice(i, i + 8).join(', '));
    return `new ${type}[] {\n        ${rows.join(',\n        ')}\n    }`;
  }
  return `new ${type}[] {${values.length ? ` ${values.join(', ')} ` : ''}}`;
};
const chartProperties = new Map([
  ['xAxis', 'MdChartAxis?'], ['yAxis', 'MdChartAxis?'], ['yAxis2', 'MdChartAxis?'], ['yAxes', 'IReadOnlyList<MdChartAxis>?'],
  ['tableLabels', 'MdChartTableLabels?'], ['markLines', 'IReadOnlyList<MdChartMarkLine>?'],
  ['ringWidths', 'IReadOnlyList<double>?'], ['referenceAreas', 'IReadOnlyList<MdSparklineReferenceArea>?'],
  ['labels', 'IReadOnlyList<MdChartAxisValue?>?'], ['barGap', 'MdChartLength?'], ['categoryGap', 'MdChartLength?'], ['innerRadius', 'MdChartLength?'], ['outerRadius', 'MdChartLength?'],
]);

export function blazorChartValue(tag, parameter, value) {
  if (!chartTags.has(tag)) return null;
  const property = parameter[0].toLowerCase() + parameter.slice(1);
  const owned = ['series', 'data', 'labels', ...chartProperties.keys()];
  if (!owned.includes(property)) return null;
  if (property === 'series' && !categoryTags.has(tag) && tag !== 'awc-line-chart') return null;
  if (property === 'data' && tag !== 'awc-pie-chart' && tag !== 'awc-sparkline') return null;
  if (chartProperties.has(property) && !(property === 'labels' && tag === 'awc-sparkline') &&
      !(property === 'referenceAreas' && tag === 'awc-sparkline') &&
      !(property === 'markLines' && tag === 'awc-line-chart') &&
      !(property === 'ringWidths' && tag === 'awc-pie-chart') &&
      !(property === 'barGap' && tag === 'awc-bar-chart') &&
      !(property === 'categoryGap' && tag === 'awc-bar-chart') &&
      !(property === 'innerRadius' && tag === 'awc-pie-chart') &&
      !(property === 'outerRadius' && tag === 'awc-pie-chart') &&
      !(property === 'tableLabels' && ['awc-area-chart','awc-line-chart','awc-pie-chart'].includes(tag)) &&
      !(property === 'xAxis' && ['awc-area-chart','awc-bar-chart','awc-line-chart'].includes(tag)) &&
      !(property === 'yAxis' && ['awc-area-chart','awc-bar-chart','awc-line-chart'].includes(tag)) &&
      !(property === 'yAxis2' && tag === 'awc-bar-chart') &&
      !(property === 'yAxes' && tag === 'awc-line-chart')) return null;

  const diagnostics = [], fields = [];
  let pointCount = 0, fieldIndex = 0;
  const issue = (path, message) => diagnostics.push({ path, message });
  const sourceJSON = JSON.stringify(value, null, 2) ?? 'undefined';
  const field = (type, expression, hint = 'chartValue') => {
    const name = `_laboratory${hint[0].toUpperCase()}${hint.slice(1)}${fieldIndex++}`;
    fields.push(`    private static readonly ${type} ${name} = ${expression};`);
    return name;
  };
  const finite = (item, path, nullable = false) => {
    if (item === null && nullable) return 'null';
    if (typeof item !== 'number' || !Number.isFinite(item)) {
      issue(path, `Expected ${nullable ? 'a finite number or null' : 'a finite number'}.`);
      return nullable ? 'null' : '0d';
    }
    return number(item);
  };
  const sequence = (item, path, count = true) => {
    if (!Array.isArray(item)) { issue(path, 'Expected an array.'); return []; }
    if (count) pointCount += item.length;
    return item;
  };
  const keys = (item, allowed, path, model) => {
    for (const key of Object.keys(item)) if (!allowed.includes(key)) issue(`${path}.${key}`, `${model} has no public ${key} field.`);
  };
  const axisValue = (item, path, nullable = false) => {
    if (item === null && nullable) return 'null';
    if (typeof item === 'string') return `global::Awc.Blazor.Components.MdChartAxisValue.FromString(${string(item)})`;
    if (typeof item === 'number' && Number.isFinite(item)) return `global::Awc.Blazor.Components.MdChartAxisValue.FromNumber(${number(item)})`;
    issue(path, 'Expected a string category/date, finite number, or null where allowed.');
    return nullable ? 'null' : 'global::Awc.Blazor.Components.MdChartAxisValue.FromNumber(0d)';
  };
  const axisValues = (items, path, nullableItems = false) => array(nullableItems ? 'global::Awc.Blazor.Components.MdChartAxisValue?' : 'global::Awc.Blazor.Components.MdChartAxisValue', sequence(items, path).map((item, index) => axisValue(item, `${path}[${index}]`, nullableItems)));
  const stringValue = (item, path, nullable = true) => {
    if (item === null && nullable) return 'null';
    if (typeof item !== 'string') { issue(path, 'Expected a string or null.'); return 'null'; }
    return string(item);
  };
  const boolValue = (item, path) => {
    if (typeof item !== 'boolean') { issue(path, 'Expected a boolean.'); return 'false'; }
    return String(item);
  };
  const attr = (name, type, expression) => {
    const identifier = field(type, expression, name);
    return `${name}="@(${identifier})"`;
  };
  const simpleCSharp = (item, path) => {
    if (typeof item === 'string') return string(item);
    if (typeof item === 'number' && Number.isFinite(item)) return number(item);
    if (typeof item === 'boolean') return String(item);
    if (item === null) return 'null';
    issue(path, 'Expected a string, finite number, boolean, or null.'); return 'null';
  };
  const rangeExpr = (items, path) => items === null ? 'null' : array('global::Awc.Blazor.Components.MdChartRangePoint?', sequence(items, path).map((item,index) => {
    if (item === null) return 'null';
    const at = `${path}[${index}]`;
    if (Array.isArray(item)) {
      if (item.length !== 2) issue(at, 'A range point must be [low, high].');
      return `new global::Awc.Blazor.Components.MdChartRangePoint(${finite(item[0], `${at}[0]`, true)}, ${finite(item[1], `${at}[1]`, true)})`;
    }
    if (record(item)) {
      keys(item, ['low','high'], at, 'MdChartRangePoint');
      return `new global::Awc.Blazor.Components.MdChartRangePoint(${finite(item.low, `${at}.low`, true)}, ${finite(item.high, `${at}.high`, true)})`;
    }
    issue(at, 'A range point must be null, [low, high], or { low, high }.'); return 'null';
  }));
  const pointExpr = (item, path, index) => {
    if (typeof item === 'number' || item === null) return `new global::Awc.Blazor.Components.MdChartPoint(${number(index)}, ${finite(item, path, true)})`;
    if (Array.isArray(item)) {
      if (item.length !== 2) issue(path, 'A line point tuple must contain exactly [x, y].');
      const x = item[0];
      if (typeof x === 'string') return `new global::Awc.Blazor.Components.MdChartPoint(${string(x)}, ${finite(item[1], `${path}[1]`, true)})`;
      return `new global::Awc.Blazor.Components.MdChartPoint(${finite(x, `${path}[0]`)}, ${finite(item[1], `${path}[1]`, true)})`;
    }
    if (record(item)) {
      keys(item, ['x','y'], path, 'MdChartPoint');
      const x = typeof item.x === 'string' ? string(item.x) : finite(item.x, `${path}.x`);
      return `new global::Awc.Blazor.Components.MdChartPoint(${x}, ${finite(item.y, `${path}.y`, true)})`;
    }
    issue(path, 'A line point must be a number, null, [x, y] tuple or { x, y } object.');
    return `new global::Awc.Blazor.Components.MdChartPoint(${number(index)}, null)`;
  };
  const childSeries = (item, index, line) => {
    const path = `series[${index}]`;
    if (!record(item)) { issue(path, 'A chart series must be an object.'); return ''; }
    keys(item, ['data','values','id','label','color','stroke','fill','range','stack','curve','dash','hidden','connectNulls','showMarks','symbol','pointSymbols','pointColors','pointWidths','overlay','widthRatio','yAxisIndex','dashAfter','hollow','lineWidth','markSize'], path, line ? 'MdLineChartSeries' : 'MdChartSeries');
    if (Object.hasOwn(item,'data') && Object.hasOwn(item,'values')) issue(path, 'Specify data or values, not both.');
    // A band or range bar can declare its bounds without a line series.
    const raw = !Object.hasOwn(item, 'data') && !Object.hasOwn(item, 'values') && Array.isArray(item.range)
      ? [] : item.values ?? item.data;
    const pointsMode = line && Array.isArray(raw) && raw.some(point => Array.isArray(point) || record(point));
    if (pointsMode && raw.some(point => typeof point === 'number')) issue(`${path}.data`, 'A line series cannot mix indexed values and x/y points.');
    const attrs = [];
    if (pointsMode) {
      const values = array('global::Awc.Blazor.Components.MdChartPoint', sequence(raw, `${path}.data`).map((point,i) => pointExpr(point, `${path}.data[${i}]`, i)));
      attrs.push(attr('Points','global::Awc.Blazor.Components.MdChartPoint[]',values));
    } else {
      const data = array('double?', sequence(raw, `${path}.data`).map((point,i) => finite(point, `${path}.data[${i}]`, true)));
      attrs.push(attr('Data','double?[]',data));
    }
    for (const [source, target, type] of [
      ['id','SeriesId','string?'],['label','Label','string?'],['color','Color','string?'],['stroke','Stroke','bool?'],['fill','Fill','bool?'],
      ['stack','Stack','string?'],['curve','Curve','string?'],['dash','Dash','string?'],['hidden','Hidden','bool?'],['connectNulls','ConnectNulls','bool?'],
      ['showMarks','ShowMarks','bool?'],['symbol','Symbol','string?'],['overlay','Overlay','bool?'],['widthRatio','WidthRatio','double?'],['yAxisIndex','YAxisIndex','int?'],
      ['dashAfter','DashAfter','int?'],['hollow','Hollow','bool?'],['lineWidth','LineWidth','double?'],['markSize','MarkSize','double?'],
    ]) {
      if (!Object.hasOwn(item, source) || item[source] === null) continue;
      let expression;
      if (type.startsWith('string')) expression = stringValue(item[source], `${path}.${source}`, false);
      else if (type.startsWith('bool')) expression = boolValue(item[source], `${path}.${source}`);
      else if (type.startsWith('int')) {
        if (!Number.isSafeInteger(item[source])) issue(`${path}.${source}`, 'Expected an integer.');
        expression = String(Number.isSafeInteger(item[source]) ? item[source] : 0);
      } else expression = finite(item[source], `${path}.${source}`);
      attrs.push(attr(target,type,expression));
    }
    if (Object.hasOwn(item,'range')) attrs.push(attr('Range','global::Awc.Blazor.Components.MdChartRangePoint?[]',rangeExpr(item.range,`${path}.range`)));
    for (const [source,target,valueType] of [['pointSymbols','PointSymbols','string'],['pointColors','PointColors','string'],['pointWidths','PointWidths','double']]) {
      if (!Object.hasOwn(item, source)) continue;
      if (!record(item[source])) { issue(`${path}.${source}`, 'Expected an object indexed by point number.'); continue; }
      const entries = [];
      for (const [key,value] of Object.entries(item[source])) {
        if (!/^(0|[1-9]\d*)$/.test(key) || !Number.isSafeInteger(Number(key))) { issue(`${path}.${source}.${key}`, 'Point keys must be nonnegative integer indices.'); continue; }
        entries.push(`[${key}] = ${valueType === 'string' ? stringValue(value,`${path}.${source}.${key}`,false) : finite(value,`${path}.${source}.${key}`)}`);
      }
      const expression = `new global::System.Collections.Generic.Dictionary<int, ${valueType}> { ${entries.join(', ')} }`;
      attrs.push(attr(target,`global::System.Collections.Generic.IReadOnlyDictionary<int, ${valueType}>?`,expression));
    }
    return `<MdChartSeriesContent ${attrs.join(' ')} />`;
  };
  const seriesCollection = (items, line) => {
    const values = sequence(items, 'series');
    if (values.length > 128) issue('series', 'The typed chart adapter supports at most 128 series.');
    const children = values.map((item,index) => childSeries(item,index,line));
    return { type: line ? 'IReadOnlyList<MdLineChartSeries>' : 'IReadOnlyList<MdChartSeries>', expression: array(line ? 'global::Awc.Blazor.Components.MdLineChartSeries' : 'global::Awc.Blazor.Components.MdChartSeries', []), childContent: children.join('\n'), fields };
  };
  const pieDatum = (item,path,depth=0,count=true) => {
    if (!record(item)) { issue(path,'A pie slice must be an object.'); return 'new global::Awc.Blazor.Components.MdPieDatum("", 0d)'; }
    if (depth > 32) { issue(path,'Nested pie data is limited to 32 levels.'); return 'new global::Awc.Blazor.Components.MdPieDatum("", 0d)'; }
    keys(item,['label','value','id','color','selected','hidden','radius','children'],path,'MdPieDatum');
    if (count) pointCount++;
    if (typeof item.label !== 'string') issue(`${path}.label`,'A pie slice needs a string label.');
    if (typeof item.value === 'number' && item.value < 0) issue(`${path}.value`,'Pie values must be nonnegative.');
    const children = Object.hasOwn(item,'children') ? `, Children = ${item.children===null?'null':array('global::Awc.Blazor.Components.MdPieDatum',sequence(item.children,`${path}.children`,false).map((child,index) => pieDatum(child,`${path}.children[${index}]`,depth+1,count)))}` : '';
    const props = [];
    for (const [source,target,type] of [['id','Id','string?'],['color','Color','string?'],['selected','Selected','bool?'],['hidden','Hidden','bool?'],['radius','Radius','double?']]) {
      if (!Object.hasOwn(item,source) || item[source] === null) continue;
      const value = type.startsWith('string') ? stringValue(item[source],`${path}.${source}`,false) : type.startsWith('bool') ? boolValue(item[source],`${path}.${source}`) : finite(item[source],`${path}.${source}`);
      props.push(`${target} = ${value}`);
    }
    if (children) props.push(children.slice(2));
    return `new global::Awc.Blazor.Components.MdPieDatum(${string(typeof item.label === 'string' ? item.label : '')}, ${finite(item.value,`${path}.value`)})${props.length ? ` { ${props.join(', ')} }` : ''}`;
  };
  const pieChildren = items => items.map((item,index) => {
    if (!record(item)) return '';
    const props = [`Label="@(${field('string',stringValue(item.label,`data[${index}].label`,false),'pieLabel')})"`, `Value="@(${field('double',finite(item.value,`data[${index}].value`),'pieValue')})"`];
    for (const [source,target,type] of [['id','SliceId','string?'],['color','Color','string?'],['selected','Selected','bool?'],['hidden','Hidden','bool?'],['radius','Radius','double?']]) {
      if (!Object.hasOwn(item,source) || item[source] === null) continue;
      const value = type.startsWith('string') ? stringValue(item[source],`data[${index}].${source}`,false) : type.startsWith('bool') ? boolValue(item[source],`data[${index}].${source}`) : finite(item[source],`data[${index}].${source}`);
      props.push(`${target}="@(${field(type,value,`pie${target}`)})"`);
    }
    const children = Object.hasOwn(item,'children') ? ` ChildSlices="@(${field('global::Awc.Blazor.Components.MdPieDatum[]', array('global::Awc.Blazor.Components.MdPieDatum', record(item) && Array.isArray(item.children) ? item.children.map((child,j)=>pieDatum(child,`data[${index}].children[${j}]`,1,false)) : []), 'pieChildren')})"` : '';
    return `<MdPieSlice ${props.join(' ')}${children} />`;
  }).join('\n');
  const chartAxis = (item,path) => {
    if (item === null) return 'null';
    if (!record(item)) { issue(path,'Expected an axis object or null.'); return 'null'; }
    keys(item,['data','scale','label','min','max','bands','breaks','hideTicks','hidden','axisLine','reverse','position','color','labelRotation','mirrorLabels','dash','gridDash'],path,'MdChartAxis');
    const props=[];
    if (Object.hasOwn(item,'data')) props.push(`Data = ${item.data===null?'null':axisValues(item.data,`${path}.data`,true)}`);
    for(const key of ['scale','label','position','color','dash','gridDash']) if(Object.hasOwn(item,key)&&item[key]!==null) props.push(`${key[0].toUpperCase()+key.slice(1)} = ${stringValue(item[key],`${path}.${key}`,false)}`);
    for(const key of ['min','max','labelRotation']) if(Object.hasOwn(item,key)&&item[key]!==null) props.push(`${key[0].toUpperCase()+key.slice(1)} = ${finite(item[key],`${path}.${key}`)}`);
    for(const key of ['hideTicks','hidden','axisLine','reverse','mirrorLabels']) if(Object.hasOwn(item,key)&&item[key]!==null) props.push(`${key[0].toUpperCase()+key.slice(1)} = ${boolValue(item[key],`${path}.${key}`)}`);
    if(Object.hasOwn(item,'bands')) props.push(`Bands = ${array('global::Awc.Blazor.Components.MdChartAxisBand',sequence(item.bands,`${path}.bands`).map((band,index)=>{
      if(!record(band)){issue(`${path}.bands[${index}]`,'Expected an axis band object.');return 'new global::Awc.Blazor.Components.MdChartAxisBand(global::Awc.Blazor.Components.MdChartAxisValue.FromNumber(0d), global::Awc.Blazor.Components.MdChartAxisValue.FromNumber(0d))'}
      keys(band,['from','to','color','label','labelAlign','labelColor'],`${path}.bands[${index}]`,'MdChartAxisBand');
      const extra=[];for(const [src,dest] of [['color','Color'],['label','Label'],['labelAlign','LabelAlign'],['labelColor','LabelColor']])if(Object.hasOwn(band,src)&&band[src]!==null)extra.push(`${dest} = ${stringValue(band[src],`${path}.bands[${index}].${src}`,false)}`);
      return `new global::Awc.Blazor.Components.MdChartAxisBand(${axisValue(band.from,`${path}.bands[${index}].from`)}, ${axisValue(band.to,`${path}.bands[${index}].to`)})${extra.length?` { ${extra.join(', ')} }`:''}`;
    }))}`);
    if(Object.hasOwn(item,'breaks')) {
      const b=item.breaks; let expr='null';
      if(b==='auto') expr='global::Awc.Blazor.Components.MdChartAxisBreaks.Automatic';
      else if(Array.isArray(b)) expr=`global::Awc.Blazor.Components.MdChartAxisBreaks.Explicit(${array('global::Awc.Blazor.Components.MdChartAxisBreak',b.map((cut,index)=>{
        if(!record(cut)){issue(`${path}.breaks[${index}]`,'Expected an axis break object.');return 'new global::Awc.Blazor.Components.MdChartAxisBreak(global::Awc.Blazor.Components.MdChartAxisValue.FromNumber(0d), global::Awc.Blazor.Components.MdChartAxisValue.FromNumber(0d))'}
        const gap=Object.hasOwn(cut,'gap')&&cut.gap!==null?` { Gap = ${finite(cut.gap,`${path}.breaks[${index}].gap`)} }`:'';
        return `new global::Awc.Blazor.Components.MdChartAxisBreak(${axisValue(cut.from,`${path}.breaks[${index}].from`)}, ${axisValue(cut.to,`${path}.breaks[${index}].to`)})${gap}`;
      }))})`;
      else if(record(b)) {
        if(Object.hasOwn(b,'ranges')||Object.hasOwn(b,'auto')||Object.hasOwn(b,'minGap')||Object.hasOwn(b,'maxBreaks')||Object.hasOwn(b,'gap')||Object.hasOwn(b,'sizing')) {
          keys(b,['ranges','auto','minGap','maxBreaks','gap','sizing'],`${path}.breaks`,'MdChartAxisBreakOptions');
          const opts=[];
          if(Object.hasOwn(b,'ranges')) opts.push(`Ranges = ${array('global::Awc.Blazor.Components.MdChartAxisBreak',sequence(b.ranges,`${path}.breaks.ranges`).map((cut,index)=>`new global::Awc.Blazor.Components.MdChartAxisBreak(${axisValue(cut.from,`${path}.breaks.ranges[${index}].from`)}, ${axisValue(cut.to,`${path}.breaks.ranges[${index}].to`)})`))}`);
          if(Object.hasOwn(b,'auto')) opts.push(`Auto = ${boolValue(b.auto,`${path}.breaks.auto`)}`);
          for(const k of ['minGap','gap']) if(Object.hasOwn(b,k)&&b[k]!==null)opts.push(`${k[0].toUpperCase()+k.slice(1)} = ${finite(b[k],`${path}.breaks.${k}`)}`);
          if(Object.hasOwn(b,'maxBreaks')&&b.maxBreaks!==null)opts.push(`MaxBreaks = ${Number.isSafeInteger(b.maxBreaks)?b.maxBreaks:0}`);
          if(Object.hasOwn(b,'sizing')&&b.sizing!==null)opts.push(`Sizing = ${stringValue(b.sizing,`${path}.breaks.sizing`,false)}`);
          expr=`global::Awc.Blazor.Components.MdChartAxisBreaks.Configure(new global::Awc.Blazor.Components.MdChartAxisBreakOptions { ${opts.join(', ')} })`;
        } else issue(`${path}.breaks`,'Expected auto, an array of ranges, or a break-options object.');
      } else issue(`${path}.breaks`,'Expected auto, an array of ranges, or a break-options object.');
      props.push(`Breaks = ${expr}`);
    }
    return `new global::Awc.Blazor.Components.MdChartAxis { ${props.join(', ')} }`;
  };
  const result = (type, expression, extra={}) => ({ type, expression: diagnostics.length ? null : expression, diagnostics, sourceJSON, fields, ...extra });
  let type=null, expression=null, childContent=null;
  if(property==='series') {
    const line=tag==='awc-line-chart'; const built=seriesCollection(value,line); type=built.type; childContent=built.childContent; expression=built.expression;
  } else if(property==='data'&&tag==='awc-pie-chart') {
    const items=sequence(value,'data',false); type='IReadOnlyList<MdPieDatum>'; expression=array('global::Awc.Blazor.Components.MdPieDatum',items.map((item,index)=>pieDatum(item,`data[${index}]`))); childContent=pieChildren(items);
  } else if(property==='data'&&tag==='awc-sparkline') {
    const items=sequence(value,'data'); type='IReadOnlyList<double?>'; expression=array('double?',items.map((item,index)=>finite(item,`data[${index}]`,true)));
    childContent=items.map((item,index)=>`<MdSparklinePoint Value="@(${field('double?',finite(item,`data[${index}]`,true),`sparkValue`)})" />`).join('\n');
  } else if(property==='labels'&&tag==='awc-sparkline') {
    type=chartProperties.get(property); expression=value===null?'null':array('global::Awc.Blazor.Components.MdChartAxisValue?',sequence(value,'labels').map((item,index)=>axisValue(item,`labels[${index}]`,true)));
  } else if(property==='xAxis'||property==='yAxis'||property==='yAxis2') {
    type='MdChartAxis?'; expression=chartAxis(value,property);
  } else if(property==='yAxes') {
    type='IReadOnlyList<MdChartAxis>?'; expression=value===null?'null':array('global::Awc.Blazor.Components.MdChartAxis',sequence(value,'yAxes').map((item,index)=>chartAxis(item,`yAxes[${index}]`)));
  } else if(property==='tableLabels') {
    type='MdChartTableLabels?';
    if(value===null)expression='null';
    else if(!record(value)){issue('tableLabels','Expected a table-label object or null.');expression='null'}
    else {keys(value,['x','index','series','truncated','category','value','share'],'tableLabels','MdChartTableLabels');const props=[];for(const k of ['x','index','series','truncated','category','value','share'])if(Object.hasOwn(value,k)&&value[k]!==null)props.push(`${k[0].toUpperCase()+k.slice(1)} = ${stringValue(value[k],`tableLabels.${k}`,false)}`);expression=`new global::Awc.Blazor.Components.MdChartTableLabels { ${props.join(', ')} }`;}
  } else if(property==='markLines') {
    type='IReadOnlyList<MdChartMarkLine>?';expression=value===null?'null':array('global::Awc.Blazor.Components.MdChartMarkLine',sequence(value,'markLines').map((line,index)=>{if(!record(line)){issue(`markLines[${index}]`,'Expected a mark-line object.');return 'new global::Awc.Blazor.Components.MdChartMarkLine(global::Awc.Blazor.Components.MdChartAxisValue.FromNumber(0d))'}keys(line,['value','label','color','dash'],`markLines[${index}]`,'MdChartMarkLine');const props=[];for(const k of ['label','color','dash'])if(Object.hasOwn(line,k)&&line[k]!==null)props.push(`${k[0].toUpperCase()+k.slice(1)} = ${stringValue(line[k],`markLines[${index}].${k}`,false)}`);return `new global::Awc.Blazor.Components.MdChartMarkLine(${axisValue(line.value,`markLines[${index}].value`)})${props.length?` { ${props.join(', ')} }`:''}`}));
  } else if(property==='ringWidths') {
    type='IReadOnlyList<double>?';expression=value===null?'null':array('double',sequence(value,'ringWidths').map((item,index)=>finite(item,`ringWidths[${index}]`)));
  } else if(property==='referenceAreas') {
    type='IReadOnlyList<MdSparklineReferenceArea>?';expression=value===null?'null':array('global::Awc.Blazor.Components.MdSparklineReferenceArea',sequence(value,'referenceAreas').map((area,index)=>{if(!record(area)){issue(`referenceAreas[${index}]`,'Expected a reference-area object.');return 'new global::Awc.Blazor.Components.MdSparklineReferenceArea(0, 0)'}keys(area,['from','to','color','label'],`referenceAreas[${index}]`,'MdSparklineReferenceArea');const from=Number.isSafeInteger(area.from)?area.from:0,to=Number.isSafeInteger(area.to)?area.to:0;if(from<0||to<from)issue(`referenceAreas[${index}]`,'Expected 0 <= from <= to.');const props=[];for(const k of ['color','label'])if(Object.hasOwn(area,k)&&area[k]!==null)props.push(`${k[0].toUpperCase()+k.slice(1)} = ${stringValue(area[k],`referenceAreas[${index}].${k}`,false)}`);return `new global::Awc.Blazor.Components.MdSparklineReferenceArea(${from}, ${to})${props.length?` { ${props.join(', ')} }`:''}`}));
  } else if(['barGap','categoryGap','innerRadius','outerRadius'].includes(property)) {
    type='MdChartLength?';
    if(value===null)expression='null';
    else if(typeof value==='string')expression=`global::Awc.Blazor.Components.MdChartLength.FromString(${string(value)})`;
    else if(typeof value==='number'&&Number.isFinite(value))expression=`global::Awc.Blazor.Components.MdChartLength.FromNumber(${number(value)})`;
    else {issue(property,'Expected a CSS length string or finite number.');expression='default'}
  }
  if(pointCount>16384) issue(property, 'Chart data is limited to 16,384 points in total.');
  return result(type,expression, childContent === null ? {} : { childContent });
}
