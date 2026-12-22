import { blazorComponents } from './blazor-api-metadata.js';

// Public record schemas from Awc.Blazor 2.1.1 Components/MdSelectOptionData.cs,
// MdTransferList.cs, MdButtonGroupItem.cs, MdTabs.cs, MdBreadcrumbItem.cs,
// MdListItem.cs, MdMeterFormatOptions.cs, MdOrganizationChart.cs, MdTableData.cs
// and MdTableControls.cs. Only declared constructor/init properties are emitted.
const enums = {
  MdListItemType: { text: 'Text', button: 'Button', link: 'Link' },
  MdTableCellAlign: { start: 'Start', center: 'Center', end: 'End', justify: 'Justify' },
  MdTableSortDirection: { none: 'None', asc: 'Ascending', desc: 'Descending' },
  MdTableSelectionMode: { none: 'None', single: 'Single', multiple: 'Multiple' },
  MdMeterGrouping: { false: 'Disabled', true: 'Always', auto: 'Auto', always: 'Always', min2: 'MinimumTwo' },
};
const schema = (constructor, fields) => ({ constructor, fields });
const schemas = {
  'MdSelectOptionData<string>': schema(['Value'], { Value: 'string', Key: 'string?', Label: 'string', Disabled: 'bool', Icon: 'string', IconColor: 'string', SupportingText: 'string' }),
  MdTransferListItem: schema(['Value', 'Label'], { Value: 'string', Label: 'string', Description: 'string?', Disabled: 'bool' }),
  MdButtonGroupItem: schema(['Value', 'Label'], { Value: 'string', Label: 'string', Icon: 'string?', IconOnly: 'bool', Disabled: 'bool', InitiallySelected: 'bool' }),
  MdTabData: schema(['Key', 'Label'], { Key: 'string', Label: 'string', PanelText: 'string', Icon: 'string', Disabled: 'bool', InlineIcon: 'bool', Density: 'int' }),
  MdBreadcrumbItemData: schema(['Key', 'Label'], { Key: 'string', Label: 'string', Href: 'string', Target: 'string', Rel: 'string', Icon: 'string', Disabled: 'bool', Density: 'int', DisableEnhancedNavigation: 'bool' }),
  MdListItemData: schema(['Key', 'Headline'], { Key: 'string', Headline: 'string', Type: 'MdListItemType', Overline: 'string', SupportingText: 'string', TrailingSupportingText: 'string', LeadingIcon: 'string', TrailingIcon: 'string', Lines: 'int', Href: 'string', Target: 'string', Disabled: 'bool', SoftDisabled: 'bool', Density: 'int' }),
  MdMeterFormatOptions: schema([], {
    LocaleMatcher: 'string?', NumberingSystem: 'string?', Style: 'string?', Currency: 'string?', CurrencyDisplay: 'string?', CurrencySign: 'string?', Unit: 'string?', UnitDisplay: 'string?',
    MinimumIntegerDigits: 'int?', MinimumFractionDigits: 'int?', MaximumFractionDigits: 'int?', MinimumSignificantDigits: 'int?', MaximumSignificantDigits: 'int?', RoundingPriority: 'string?', RoundingIncrement: 'int?', RoundingMode: 'string?', TrailingZeroDisplay: 'string?', Notation: 'string?', CompactDisplay: 'string?', UseGrouping: 'MdMeterGrouping?', SignDisplay: 'string?',
  }),
  MdOrganizationChartNode: schema(['Id', 'Name'], { Id: 'string', Name: 'string', Title: 'string?', AvatarInitials: 'string?', Expanded: 'bool?', Selectable: 'bool?', Children: 'IReadOnlyList<MdOrganizationChartNode>' }),
  MdTableData: schema([], { Head: 'IReadOnlyList<MdTableRowData>?', Body: 'IReadOnlyList<MdTableRowData>', BodyWindow: 'MdTableBodyWindow?', Foot: 'IReadOnlyList<MdTableRowData>?' }),
  MdTableBodyWindow: schema(['Offset', 'TotalRows'], { Offset: 'int', TotalRows: 'int' }),
  MdTableRowData: schema(['Key', 'Cells'], { Key: 'string', Cells: 'IReadOnlyList<MdTableCellData>', Highlight: 'bool', Details: 'string?', Expanded: 'bool' }),
  MdTableCellData: schema(['Key', 'Text'], { Key: 'string', Text: 'string', Align: 'MdTableCellAlign', Numeric: 'bool', Ellipsis: 'bool', RowHeader: 'bool', SortLabel: 'MdTableSortLabelData?', ExpandToggle: 'MdTableExpandToggleData?', SelectionLabel: 'string?' }),
  MdTableSortLabelData: schema(['Column', 'Label'], { Column: 'string', Label: 'string', Disabled: 'bool' }),
  MdTableExpandToggleData: schema([], { ButtonLabel: 'string', Icon: 'string' }),
  MdTableSettings: schema([], { Label: 'string', Caption: 'string', Summary: 'string', MinWidth: 'string', ColumnTemplate: 'string', Columns: 'int', Striped: 'bool', NoDividers: 'bool' }),
  MdTableSortState: schema(['Column', 'Direction'], { Column: 'string', Direction: 'MdTableSortDirection' }),
  MdTablePageState: schema(['Page', 'RowsPerPage'], { Page: 'int', RowsPerPage: 'int' }),
};

const stringLiteral = value => JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
const plainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const stripNullable = type => type.endsWith('?') ? type.slice(0, -1) : type;
const listType = type => type.match(/^IReadOnlyList<(.+)>$/)?.[1] || (type.endsWith('[]') ? type.slice(0, -2) : null);
const camel = value => value[0].toLowerCase() + value.slice(1);

function encode(type, value, at, context) {
  const nullable = type.endsWith('?'), base = stripNullable(type);
  if (value === null) {
    if (nullable) return 'null';
    throw new Error(`${at} does not accept null in the public Razor contract.`);
  }
  if (base === 'string') {
    if (typeof value !== 'string') throw new Error(`${at} requires a string.`);
    return stringLiteral(value);
  }
  if (base === 'bool') {
    if (typeof value !== 'boolean') throw new Error(`${at} requires a boolean.`);
    return String(value);
  }
  if (base === 'int') {
    if (!Number.isSafeInteger(value) || value < -2147483648 || value > 2147483647) throw new Error(`${at} requires a 32-bit integer.`);
    return String(value);
  }
  if (enums[base]) {
    const member = enums[base][String(value)] || Object.values(enums[base]).find(item => item === value);
    if (!member) throw new Error(`${at} has no supported ${base} value for ${JSON.stringify(value)}.`);
    return `${base}.${member}`;
  }
  const itemType = listType(base);
  if (itemType) {
    if (!Array.isArray(value)) throw new Error(`${at} requires an array.`);
    if (value.length > 10000) throw new Error(`${at} exceeds the documentation example limit of 10000 items.`);
    return `new ${itemType}[] { ${value.map((item, index) => encode(itemType, item, `${at}[${index}]`, context)).join(', ')} }`;
  }
  const record = schemas[base];
  if (!record) throw new Error(`${at} uses an unsupported Razor data type ${base}.`);
  if (!plainObject(value)) throw new Error(`${at} requires a plain object.`);
  const values = new Map();
  for (const [name, raw] of Object.entries(value)) {
    const key = Object.keys(record.fields).find(field => field === name || camel(field) === name);
    if (!key) throw new Error(`${at}.${name} has no public ${base} property. Supply this behavior separately in your application.`);
    if (values.has(key)) throw new Error(`${at} supplies ${key} twice.`);
    values.set(key, raw);
  }
  // Core's omitted select label falls back to its value; the Razor record's
  // default is empty, so make that documented Core behavior explicit.
  if (base === 'MdSelectOptionData<string>' && !values.has('Label') && values.has('Value')) values.set('Label', values.get('Value'));
  if (base === 'MdOrganizationChartNode') {
    const id = values.get('Id'), name = values.get('Name');
    if (typeof id !== 'string' || !id.trim() || typeof name !== 'string' || !name.trim()) throw new Error(`${at} requires nonempty id and name strings.`);
    if (context.nodeIds.has(id)) throw new Error(`${at} repeats organization node id ${JSON.stringify(id)}.`);
    context.nodeIds.add(id);
    if (context.nodeIds.size > 256 || at.split('.Children').length > 10) throw new Error(`${at} exceeds the Razor organization chart limit of 256 nodes and 10 levels.`);
  }
  const args = record.constructor.map(name => {
    if (!values.has(name)) throw new Error(`${at}.${camel(name)} is required by ${base}.`);
    return encode(record.fields[name], values.get(name), `${at}.${name}`, context);
  });
  const initializers = [...values].filter(([name]) => !record.constructor.includes(name)).map(([name, raw]) => `${name} = ${encode(record.fields[name], raw, `${at}.${name}`, context)}`);
  return `new ${base}(${args.join(', ')})${initializers.length ? ` { ${initializers.join(', ')} }` : ''}`;
}

/** A raw C# expression plus explicit diagnostics. Null means this mapper does
 * not own the parameter; expression:null means a known parameter is invalid or
 * cannot faithfully represent the supplied data. Callers must surface these
 * diagnostics and must not silently retain the old catalog sample value. */
export function blazorCompositeValue(tag, parameter, value) {
  const entry = blazorComponents[tag], declaredType = entry?.parameters[parameter];
  if (!declaredType) return null;
  let type = declaredType.replaceAll('TValue', entry.referenceType?.match(/<([^>]+)>/)?.[1] || 'TValue');
  const bare = stripNullable(type), itemType = listType(bare);
  const jsonStringParameter = tag === 'awc-number-field' && parameter === 'FormatOptions' && plainObject(value);
  if (!schemas[bare] && !schemas[itemType] && !(itemType === 'string') && !enums[bare] && !jsonStringParameter) return null;
  try {
    if (jsonStringParameter) {
      // This adapter deliberately exposes the original Intl options JSON string.
      // Require actual JSON values; JSON.stringify must not silently drop fields.
      const validate = (item, path) => {
        if (item === null || ['string', 'boolean'].includes(typeof item) || typeof item === 'number' && Number.isFinite(item)) return;
        if (Array.isArray(item)) { item.forEach((v, i) => validate(v, `${path}[${i}]`)); return; }
        if (plainObject(item)) { Object.entries(item).forEach(([k, v]) => validate(v, `${path}.${k}`)); return; }
        throw new Error(`${path} is not a JSON value.`);
      };
      validate(value, `${tag}.${parameter}`);
      return { expression: stringLiteral(JSON.stringify(value)), diagnostics: [] };
    }
    if (tag === 'awc-color-picker' && parameter === 'Presets' && typeof value === 'string') value = value.split(',').map(part => part.trim()).filter(Boolean);
    else if (typeof value === 'string' && ['Options', 'Items', 'Nodes'].includes(parameter)) {
      try { value = JSON.parse(value); } catch { throw new Error(`${tag}.${parameter} requires valid JSON data.`); }
    }
    return { expression: encode(type, value, `${tag}.${parameter}`, { nodeIds: new Set() }), diagnostics: [] };
  } catch (error) {
    return { expression: null, diagnostics: [error.message] };
  }
}
