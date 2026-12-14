// Complete projections for typed non-chart CLR records whose public fields
// evolved after the original Playground composite-value mapper was written.
// Every member here is checked against Awc.Blazor's current public records.

const enums = {
  MdTableCellAlign: { start:'Start', center:'Center', end:'End', justify:'Justify' },
  MdTableCellPadding: { default:'Default', none:'None', checkbox:'Checkbox' },
  MdTableCellSticky: { start:'Start', end:'End' },
  MdTableCellVariant: { body:'Body', meta:'Meta' },
  MdTableSortLabelDefaultOrder: { asc:'Asc', desc:'Desc' },
  MdTableSortLabelIconPosition: { start:'Start', end:'End' },
  MdTableSortLabelInactiveIcon: { always:'Always', hover:'Hover' },
};

const definitions = {
  'MdSelectOptionData<string>': { ctor:['Value'], fields:{ Value:'string', Key:'string?', Label:'string', Disabled:'bool', Selected:'bool', Icon:'string', IconColor:'string', SupportingText:'string', Description:'string?' } },
  MdBreadcrumbItemData: { ctor:['Key','Label'], fields:{ Key:'string', Label:'string', Href:'string', Target:'string', Rel:'string', Icon:'string', Disabled:'bool', Density:'int', DisableEnhancedNavigation:'bool' } },
  MdOrganizationChartNode: { ctor:['Id','Name'], fields:{ Id:'string', Name:'string', Title:'string?', Avatar:'string?', Accent:'string?', AvatarInitials:'string?', Expanded:'bool?', Selectable:'bool?', Children:'IReadOnlyList<MdOrganizationChartNode>' } },
  MdTableData: { ctor:[], fields:{ Head:'IReadOnlyList<MdTableRowData>?', Body:'IReadOnlyList<MdTableRowData>', BodyWindow:'MdTableBodyWindow?', Foot:'IReadOnlyList<MdTableRowData>?' } },
  MdTableBodyWindow: { ctor:['Offset','TotalRows'], fields:{ Offset:'int', TotalRows:'int' } },
  MdTableRowData: { ctor:['Key','Cells'], fields:{ Key:'string', Cells:'IReadOnlyList<MdTableCellData>', Clickable:'bool', Disabled:'bool', Expandable:'bool', Selectable:'bool', Selected:'bool', Value:'string', Highlight:'bool', Details:'string?', Expanded:'bool' } },
  MdTableCellData: { ctor:['Key','Text'], fields:{ Key:'string', Text:'string', Align:'MdTableCellAlign', ColSpan:'double', Density:'int', NoPinIndicator:'bool', Padding:'MdTableCellPadding', PinIcon:'string', RowSpan:'double', Sticky:'MdTableCellSticky?', Variant:'MdTableCellVariant', Numeric:'bool', Ellipsis:'bool', RowHeader:'bool', SortLabel:'MdTableSortLabelData?', ExpandToggle:'MdTableExpandToggleData?', SelectionLabel:'string?' } },
  MdTableSortLabelData: { ctor:['Column','Label'], fields:{ Column:'string', Label:'string', Disabled:'bool', DefaultOrder:'MdTableSortLabelDefaultOrder', IconPosition:'MdTableSortLabelIconPosition', Icon:'string', InactiveIcon:'MdTableSortLabelInactiveIcon', SortedAscendingLabel:'string', SortedDescendingLabel:'string', Density:'int' } },
  MdTableExpandToggleData: { ctor:[], fields:{ ButtonLabel:'string', Icon:'string' } },
  MdTableSettings: { ctor:[], fields:{ Label:'string', Caption:'string', Summary:'string', MinWidth:'string', ColumnTemplate:'string', Columns:'int', Striped:'bool', NoDividers:'bool' } },
};

const camel = key => key[0].toLowerCase() + key.slice(1);
const nullable = type => type.endsWith('?');
const baseType = type => nullable(type) ? type.slice(0,-1) : type;
const quote = value => JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4,'0')}`);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value) && [Object.prototype,null].includes(Object.getPrototypeOf(value));

function parseCollection(value, at) {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { throw new Error(`${at} requires valid JSON data.`); }
}

function emit(type, value, at, state) {
  if (--state.budget.nodes < 0 || state.depth > 24) throw new Error(`${at} exceeds the typed example size limit.`);
  if (value === null) {
    if (nullable(type)) return 'null';
    throw new Error(`${at} does not accept null.`);
  }
  const bare = baseType(type);
  if (bare === 'string') {
    if (typeof value !== 'string') throw new Error(`${at} requires a string.`);
    return quote(value);
  }
  if (bare === 'bool') {
    if (typeof value !== 'boolean') throw new Error(`${at} requires a boolean.`);
    return String(value);
  }
  if (bare === 'int') {
    if (!Number.isSafeInteger(value) || value < -2147483648 || value > 2147483647) throw new Error(`${at} requires a 32-bit integer.`);
    return String(value);
  }
  if (bare === 'double') {
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${at} requires a finite number.`);
    return Number.isInteger(value) ? `${value}.0` : String(value);
  }
  if (enums[bare]) {
    const name = enums[bare][String(value)] || (Object.values(enums[bare]).includes(value) ? value : null);
    if (!name) throw new Error(`${at} has no supported ${bare} value for ${JSON.stringify(value)}.`);
    return `${bare}.${name}`;
  }
  const list = bare.match(/^IReadOnlyList<(.+)>$/)?.[1];
  if (list) {
    if (!Array.isArray(value)) throw new Error(`${at} requires an array.`);
    if (value.length > 1000) throw new Error(`${at} exceeds 1000 items.`);
    return `new ${list}[] { ${value.map((item,index) => emit(list,item,`${at}[${index}]`,{...state,depth:state.depth+1})).join(', ')} }`;
  }
  const definition = definitions[bare];
  if (!definition) throw new Error(`${at} uses unsupported typed record ${bare}.`);
  if (!object(value)) throw new Error(`${at} requires an object.`);
  const mapped = new Map();
  for (const [key,item] of Object.entries(value)) {
    const name = Object.keys(definition.fields).find(field => field === key || camel(field) === key);
    if (!name) throw new Error(`${at}.${key} is not a public ${bare} property.`);
    if (mapped.has(name)) throw new Error(`${at} supplies ${name} twice.`);
    mapped.set(name,item);
  }
  if (bare === 'MdSelectOptionData<string>' && !mapped.has('Label') && mapped.has('Value')) mapped.set('Label',mapped.get('Value'));
  if (bare === 'MdOrganizationChartNode') {
    const id = mapped.get('Id'), name = mapped.get('Name');
    if (typeof id !== 'string' || !id.trim() || typeof name !== 'string' || !name.trim()) throw new Error(`${at} requires nonempty id and name strings.`);
    if (state.ids.has(id)) throw new Error(`${at} repeats organization node id ${JSON.stringify(id)}.`);
    if (state.ids.size >= 256 || at.split('.Children').length > 10) throw new Error(`${at} exceeds the organization chart limit of 256 nodes and 10 levels.`);
    state.ids.add(id);
  }
  const args = definition.ctor.map(name => {
    if (!mapped.has(name)) throw new Error(`${at}.${camel(name)} is required by ${bare}.`);
    return emit(definition.fields[name],mapped.get(name),`${at}.${name}`,{...state,depth:state.depth+1});
  });
  const init = [...mapped].filter(([name]) => !definition.ctor.includes(name)).map(([name,item]) => `${name} = ${emit(definition.fields[name],item,`${at}.${name}`,{...state,depth:state.depth+1})}`);
  return `new ${bare}(${args.join(', ')})${init.length ? ` { ${init.join(', ')} }` : ''}`;
}

/** Return a C# expression for an updated non-chart public DTO, null otherwise. */
export function blazorTypedComplexValue(tag, parameter, input) {
  const target = tag === 'awc-select' || tag === 'awc-autocomplete' ? parameter === 'Options' ? 'options' : null
    : tag === 'awc-organization-chart' ? parameter === 'Nodes' ? 'nodes' : null
    : tag === 'awc-breadcrumbs' ? parameter === 'Items' ? 'breadcrumbs' : null
    : tag === 'awc-table' || tag === 'awc-table-container' ? parameter === 'Data' ? 'table-data' : parameter === 'Table' ? 'table-settings' : null
    : null;
  if (!target) return null;
  let value = input;
  try {
    if (target === 'options' || target === 'nodes' || target === 'breadcrumbs') value = parseCollection(value, `${tag}.${parameter}`);
    const type = target === 'options' ? `${tag === 'awc-select' ? 'IReadOnlyList<MdSelectOptionData<string>>?' : 'IReadOnlyList<MdSelectOptionData<string>>'}`
      : target === 'nodes' ? 'IReadOnlyList<MdOrganizationChartNode>'
      : target === 'breadcrumbs' ? 'IReadOnlyList<MdBreadcrumbItemData>?'
      : target === 'table-data' ? 'MdTableData?' : 'MdTableSettings';
    const expression = emit(type,value,`${tag}.${parameter}`,{depth:0,budget:{nodes:10000},ids:new Set()});
    return { expression, diagnostics: [] };
  } catch (error) {
    return { expression:null, diagnostics:[error instanceof Error ? error.message : String(error)] };
  }
}
