// Application-owned sample rows: awc-table coordinates layout and interaction,
// while the consumer applies sorting and pagination to its authored children.
const samples = [
  ['apple', 'Apple platforms', 'SwiftUI', 'Released'],
  ['android', 'Android', 'Compose', 'Released'],
  ['angular', 'Angular', 'TypeScript', 'Released'],
  ['astro', 'Astro', 'HTML', 'Preview'],
  ['html', 'HTML', 'Web Components', 'Released'],
  ['next', 'Next.js', 'React', 'Released'],
  ['nuxt', 'Nuxt', 'Vue', 'Preview'],
  ['react', 'React', 'TypeScript', 'Released'],
  ['svelte', 'Svelte', 'TypeScript', 'Released'],
  ['sveltekit', 'SvelteKit', 'Svelte', 'Preview'],
  ['vue', 'Vue', 'TypeScript', 'Released'],
  ['web', 'Web', 'JavaScript', 'Preview'],
];
const columns = ['platform', 'framework', 'status'];
const cells = values => values.map((text, index) => `<awc-table-cell${index < 2 ? ' sticky="start"' : ''}>${text}</awc-table-cell>`).join('');
const selectionCell = label => `<span class="table-preview-selection" style="display:inline-flex;align-items:center;justify-content:center;flex:0 0 48px"><awc-checkbox aria-label="${label}"></awc-checkbox></span>`;
const expansionCell = toggle => `<span class="table-preview-expansion" style="display:inline-flex;align-items:center;justify-content:center;flex:0 0 32px"${toggle ? '' : ' aria-hidden="true"'}>${toggle ? '<awc-table-expand-toggle></awc-table-expand-toggle>' : ''}</span>`;
const platformCell = (selection, expansion, content) => `<span class="table-preview-platform" style="display:flex;align-items:center;gap:8px">${selection}${expansion}${content}</span>`;
const rows = samples.map(([value, ...values]) => {
  const label = values[0];
  values[0] = platformCell(selectionCell(`Select ${label}`), expansionCell(value === 'android'), `<span>${label}</span>`);
  return `<awc-table-row value="${value}"${value === 'android' ? ' expandable' : ''}>${cells(values)}${value === 'android' ? '<div slot="expanded" style="padding:16px">Android builds include native Compose components and shared design tokens.</div>' : ''}</awc-table-row>`;
}).join('');

export const TABLE_PROPERTY_NOTES = Object.freeze({
  label: 'Accessible table name. Use caption for a visible title.',
  columns: '0 derives the count from the authored cells. Clear columnTemplate to use this count.',
  columnTemplate: 'Overrides columns and the column-template style. Leave blank for automatic tracks or a CSS style override. pinColumn() and setColumnVisibility() require explicit tracks, for example 250px 190px 160px, with one cell per column and no repeat() or colspan cells.',
  minWidth: 'Try 900px to inspect horizontal scrolling and the two pinned columns.',
  stickyHeader: 'Scroll inside the table to see the header stay in place.',
  stickyFooter: 'Scroll inside the table to see the footer stay in place.',
  frozenHeader: 'Moves the header outside the body scroll area. This example caps the scroll area at 280px.',
  scrollbar: 'Applies to the body scroll area when frozenHeader is enabled.',
  pinMode: 'Compare the two pinned columns while scrolling horizontally; set minWidth to 900px to create overflow.',
  pinIcon: 'Icon for the two pinned header cells. Leave blank for the default pin.',
  keepHeight: 'Reserves the table height across data changes. Turn off to allow it to shrink.',
  sortBy: 'Sortable keys: platform, framework, status. This sample applies the requested order to its rows.',
  sortOrder: 'Choose a sortBy key first. An empty order restores the original sample order.',
  loadingMode: 'Enable loading to preview this state.',
  loadingRows: 'Used with loading enabled and loadingMode set to skeleton.',
  rowOffset: 'Accessible row position offset; does not change the displayed page. Pagination updates it for this sample.',
  rowCount: 'Accessible total row count; does not add or remove rows.',
  summary: 'Accessible table description; not visible body text.',
});

export function tablePreviewRecipe() {
  return {
    html: `<style>awc-table .table-preview-selection[hidden]{display:none!important}awc-table .table-preview-platform-header::part(pin){order:1;margin-inline-start:8px;margin-inline-end:0}</style><awc-table-container variant="outlined" max-height="280px"><awc-table-toolbar slot="top" headline="Platform releases" supporting-text="Sort headers, select rows or change page"></awc-table-toolbar><awc-table label="Platform releases"><awc-table-head><awc-table-row>${columns.map((key, index) => {
      const sortLabel = `<awc-table-sort-label column="${key}">${['Platform', 'Framework', 'Status'][index]}</awc-table-sort-label>`;
      return `<awc-table-cell head${index < 2 ? ' sticky="start"' : ''}${index === 0 ? ' class="table-preview-platform-header"' : ''}>${index === 0 ? platformCell(selectionCell('Select all rows'), expansionCell(false), sortLabel) : sortLabel}</awc-table-cell>`;
    }).join('')}</awc-table-row></awc-table-head><awc-table-body>${rows}</awc-table-body><awc-table-foot><awc-table-row>${cells(['12 platforms', '3 columns', 'AWC UI'])}</awc-table-row></awc-table-foot></awc-table><awc-table-pagination slot="bottom" count="12" rows-per-page="6" rows-per-page-options="3,6,12" show-first-last></awc-table-pagination></awc-table-container>`,
    props: { selection: 'multiple', keepHeight: false, rowCount: samples.length },
    mode: 'wide', note: 'Sort, select and paginate the sample rows',
    setup: setupTablePreview,
    events: ['mdPageChange', 'mdRowsPerPageChange'],
  };
}

export function setupTablePreview(root) {
  const table = root.querySelector('awc-table');
  const body = table?.querySelector('awc-table-body');
  const pagination = root.querySelector('awc-table-pagination');
  const toolbar = root.querySelector('awc-table-toolbar');
  if (!table || !body || !pagination) return;
  const authoredRows = [...body.children];
  const sampleValues = new Map(samples.map(([value, ...fields]) => [value, fields]));
  let disposed = false;
  let emptyToolbarState;
  const render = ({ updateOffset = false } = {}) => {
    if (disposed) return;
    const showEmpty = table.empty && !table.loading;
    pagination.hidden = Boolean(showEmpty);
    // Empty is a presentation state, not a destructive change to the sample.
    // Keep page and row selection intact while hiding unavailable actions.
    if (toolbar) {
      if (showEmpty) {
        emptyToolbarState ??= { numSelected: toolbar.numSelected ?? 0 };
        toolbar.numSelected = 0;
      } else if (emptyToolbarState) {
        toolbar.numSelected = emptyToolbarState.numSelected;
        emptyToolbarState = undefined;
      }
    }
    const column = columns.indexOf(table.sortBy);
    const ordered = [...authoredRows];
    if (column >= 0 && ['asc', 'desc'].includes(table.sortOrder)) {
      ordered.sort((a, b) => sampleValues.get(a.getAttribute('value'))[column].localeCompare(sampleValues.get(b.getAttribute('value'))[column]) * (table.sortOrder === 'desc' ? -1 : 1));
    }
    const size = Math.max(1, Number(pagination.rowsPerPage) || 6);
    const page = Math.max(0, Math.min(Number(pagination.page) || 0, Math.ceil(ordered.length / size) - 1));
    pagination.page = page;
    const offset = page * size;
    const visible = ordered.slice(offset, offset + size);
    // Keep live row instances and their state across order/page changes.
    if (visible.length !== body.children.length || visible.some((row, i) => row !== body.children[i])) body.replaceChildren(...visible);
    for (const checkbox of table.querySelectorAll('awc-checkbox')) {
      checkbox.hidden = showEmpty || table.selection === 'none' || checkbox.closest('awc-table-head') && table.selection !== 'multiple';
    }
    for (const slot of table.querySelectorAll('.table-preview-selection')) slot.hidden = showEmpty || table.selection === 'none';
    if (updateOffset) table.rowOffset = offset;
  };
  const sort = () => render();
  const page = () => render({ updateOffset: true });
  table.addEventListener('mdSortChange', sort);
  pagination.addEventListener('mdPageChange', page);
  pagination.addEventListener('mdRowsPerPageChange', page);
  // Property editor changes update reflected sort state without firing a
  // user-request event. Observe only sort, selection and presentation attributes, not row mutations.
  const Observer = root.ownerDocument.defaultView.MutationObserver;
  const observer = new Observer(sort);
  observer.observe(table, { attributes: true, attributeFilter: ['sort-by', 'sort-order', 'selection', 'empty', 'loading'] });
  render();
  return () => {
    disposed = true; observer.disconnect();
    table.removeEventListener('mdSortChange', sort);
    pagination.removeEventListener('mdPageChange', page);
    pagination.removeEventListener('mdRowsPerPageChange', page);
  };
}
