// Same light-DOM table declarations and control precedence as table-library.ts.
export function projectTable(tree, entries, { element, carrier, object, check }) {
  const keyAttribute = key => ({ 'data-awc-child-key': key });
  const managed = { 'data-awc-table-managed': '' };
  const text = value => { check(typeof value === 'string'); return value; };
  const bool = value => { check(typeof value === 'boolean'); return value; };
  function properties(data, names) {
    object(data, names);
    for (const name of names) check(Object.hasOwn(data, name));
    return { ...data };
  }
  function unique(values) {
    check(Array.isArray(values));
    const keys = new Set();
    for (const value of values) {
      check(value && typeof value === 'object' && typeof value.key === 'string' && value.key && !keys.has(value.key));
      keys.add(value.key);
    }
    return values;
  }
  function cell(data, section) {
    object(data, ['key', 'align', 'rowHeader', 'numeric', 'ellipsis', 'text', 'sort', 'expand', 'select']);
    const props = { align: data.align, numeric: bool(data.numeric), ellipsis: bool(data.ellipsis) };
    if (section === 'head' || bool(data.rowHeader)) { props.head = true; props.scope = section === 'head' ? 'col' : 'row'; }
    else bool(data.rowHeader);
    const node = element('awc-table-cell', props, keyAttribute(data.key), [], text(data.text));
    let control;
    if (data.sort) {
      object(data.sort, ['column', 'defaultOrder', 'iconPosition', 'icon', 'inactiveIcon', 'disabled', 'sortedAscendingLabel', 'sortedDescendingLabel', 'density', 'label']);
      const { label, ...rest } = data.sort;
      control = element('awc-table-sort-label', properties(rest, ['column', 'defaultOrder', 'iconPosition', 'icon', 'inactiveIcon', 'disabled', 'sortedAscendingLabel', 'sortedDescendingLabel', 'density']), {}, [], text(label));
    } else if (data.expand) control = element('awc-table-expand-toggle', properties(data.expand, ['buttonLabel', 'icon']));
    else if (data.select) control = element('awc-checkbox', {}, { 'aria-label': text(data.select) });
    if (control) { node.text = ''; node.children.push(control); }
    return node;
  }
  function rows(data, section) {
    object(data, ['rows', 'window']);
    return unique(data.rows).map(row => {
      object(row, ['key', 'highlight', 'expanded', 'details', 'cells']);
      check(row.expanded === undefined || typeof row.expanded === 'boolean');
      const details = row.details == null ? undefined : text(row.details);
      const node = element('awc-table-row', { highlight: bool(row.highlight) }, { ...keyAttribute(row.key), ...managed, value: row.key, ...(details !== undefined ? { expandable: '' } : {}), ...(row.expanded ? { expanded: '' } : {}) }, unique(row.cells).map(data => cell(data, section)));
      if (details !== undefined) node.children.push(carrier('div', { slot: 'expanded' }, details));
      return node;
    });
  }
  const byKey = Object.fromEntries(entries.map(entry => [entry.key, entry.data]));
  check(entries.every(entry => ['table', 'controls', 'commands', 'toolbar', 'pagination', 'head', 'body', 'foot'].includes(entry.key)));
  const wrapped = tree.tag === 'awc-table-container';
  check(wrapped === Object.hasOwn(byKey, 'table') && (wrapped || !byKey.toolbar && !byKey.pagination));
  const table = wrapped ? element('awc-table', properties(byKey.table, ['label', 'caption', 'summary', 'minWidth', 'columnTemplate', 'columns', 'striped', 'noDividers']), keyAttribute('table')) : tree;
  if (wrapped) tree.children.push(table);
  Object.assign(table.attributes, managed);
  const controls = object(byKey.controls ?? {}, ['sortBy', 'sortOrder', 'selection']);
  Object.assign(table.attributes, { 'sort-by': text(controls.sortBy ?? ''), 'sort-order': controls.sortOrder ?? 'none', selection: controls.selection ?? 'none' });
  check(['asc', 'desc', 'none'].includes(table.attributes['sort-order']) && ['none', 'single', 'multiple'].includes(table.attributes.selection));
  // Command context tokens never become Core properties or HTML attributes.
  if (byKey.commands) check(typeof byKey.commands === 'object' && !Array.isArray(byKey.commands));
  for (const section of ['head', 'body', 'foot']) {
    if (byKey[section]) table.children.push(element(`awc-table-${section}`, {}, keyAttribute(section), rows(byKey[section], section)));
  }
  if (byKey.toolbar) tree.children.push(element('awc-table-toolbar', properties(byKey.toolbar, ['headline', 'supportingText', 'labelSelected', 'compact', 'density']), { slot: 'top' }));
  const pagination = byKey.pagination;
  if (pagination) {
    const { commandOwner, ...renderedPage } = pagination;
    check(commandOwner === undefined || typeof commandOwner === 'string' && /^[0-9a-f]{32}$/.test(commandOwner));
    const { page, rowsPerPage, ...props } = properties(renderedPage, ['count', 'page', 'rowsPerPage', 'rowsPerPageOptions', 'showFirstLast', 'compact', 'disabled', 'density', 'labelDisplayedRows', 'labelRowsPerPage', 'labelFirstPage', 'labelPreviousPage', 'labelNextPage', 'labelLastPage']);
    check(Number.isSafeInteger(page) && page >= 0 && Number.isSafeInteger(rowsPerPage) && rowsPerPage > 0 && Number.isSafeInteger(props.count) && props.count >= 0);
    tree.children.push(element('awc-table-pagination', props, { slot: 'bottom', ...managed, page: String(page), 'rows-per-page': String(rowsPerPage) }));
  }
  const window = byKey.body?.window;
  if (window) {
    object(window, ['offset', 'totalRows']);
    check(Number.isSafeInteger(window.offset) && window.offset >= 0 && Number.isSafeInteger(window.totalRows) && byKey.body.rows.length > 0 && byKey.body.rows.length <= window.totalRows - window.offset);
  }
  table.attributes['row-count'] = String(window?.totalRows ?? pagination?.count ?? 0);
  table.attributes['row-offset'] = String(window?.offset ?? (pagination ? pagination.page * pagination.rowsPerPage : 0));
}
