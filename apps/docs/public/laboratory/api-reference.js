import { CHART_SERIES_TAGS } from './chart-series-editor.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

// Astro groups helper elements with their parent. Selecting a helper here must
// never change the component being edited or its preview.
export function apiReferenceTags(selectedTag, components) {
  const tags = new Set([selectedTag]);
  for (const component of components) {
    if (component.parent === selectedTag) tags.add(component.tag);
    if (component.tag === selectedTag && component.parent) tags.add(component.parent);
  }
  if (CHART_SERIES_TAGS.includes(selectedTag)) tags.add('awc-chart-series');
  return [...tags];
}

// Keep the table contract in sync with apps/docs/src/components/ApiTable.astro.
// Use the original reference values, including literal defaults and JS-only props.
export function apiReferenceMarkup(data) {
  const code = value => `<code>${escape(value)}</code>`;
  const described = row => [code(row.name), escape(row.description || '—')];
  function section(rows, title, icon, columns, cells, note = '') {
    if (!rows?.length) return '';
    return `<section class="reference-section">
      <header><span class="material-symbols-outlined" aria-hidden="true">${icon}</span><h3>${title}</h3></header>
      ${note && `<p>${note}</p>`}
      <div class="reference-scroll" role="region" aria-label="${title}" tabindex="0">
        <table>
          <thead><tr>${columns.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
          <tbody>${rows.map(row => `<tr>${cells(row).map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
    </section>`;
  }
  return [
    section(data.props, 'Properties', 'tune', ['Property', 'Attribute', 'Type', 'Default', 'Reflects'], prop => [
      code(prop.name),
      prop.attribute ? code(prop.attribute) : '<span class="reference-js" title="Assign directly on the element. This property has no HTML attribute.">JS only</span>',
      code(prop.type), code(prop.default === '' || prop.default == null ? '—' : prop.default), prop.reflect ? 'Yes' : '—',
    ]),
    section(data.methods, 'Methods', 'function', ['Method', 'Parameters'], method => [code(method.name + '()'), code(method.params || 'none')]),
    section(data.slots, 'Slots', 'view_in_ar', ['Slot', 'Description'], described),
    section(data.cssCustomProps, 'CSS Custom Properties', 'palette', ['Property', 'Description'], described,
      'Set these variables on the host element to style a single instance.'),
    section(data.cssParts, 'CSS Shadow Parts', 'layers', ['Part', 'Description'], described,
      'Use <code>::part()</code> to style exposed elements inside the shadow DOM.'),
  ].join('');
}

export function createApiReferenceUI({ root, getReference }) {
  let owner, request = 0;
  function show(selectedTag, components) {
    if (owner === selectedTag) return;
    owner = selectedTag;
    const tags = apiReferenceTags(selectedTag, components);
    root.innerHTML = `<div class="reference-heading">
      <h2>API Reference</h2>
      ${tags.length === 1 ? `<code>${escape(selectedTag)}</code>` : `<awc-select label="Element" density="-3" value="${escape(selectedTag)}">
        ${tags.map(tag => `<awc-select-option value="${escape(tag)}">${escape(tag)}</awc-select-option>`).join('')}
      </awc-select>`}
      <awc-text-field variant="outlined" density="-3" placeholder="Filter API…" aria-label="Filter API" clearable="internal">
        <span slot="leading-icon" class="material-symbols-outlined" aria-hidden="true">search</span>
      </awc-text-field>
    </div>
    <div class="reference-tables"></div>
    <p class="empty-state" role="status" hidden>No matching API entries.</p>`;
    const selector = root.querySelector('awc-select');
    const filter = root.querySelector('awc-text-field');
    const tables = root.querySelector('.reference-tables');
    const empty = root.querySelector('[role="status"]');
    function filterRows() {
      const query = (filter.value || '').trim().toLowerCase();
      let any = false;
      for (const section of tables.querySelectorAll('section')) {
        const matchSection = section.querySelector('h3').textContent.toLowerCase().includes(query);
        let matches = 0;
        for (const row of section.querySelectorAll('tbody tr')) {
          row.hidden = !matchSection && !row.textContent.toLowerCase().includes(query);
          if (!row.hidden) matches++;
        }
        section.hidden = !matches;
        if (matches) any = true;
      }
      empty.hidden = any;
    }
    async function load(tag) {
      const id = ++request;
      filter.value = '';
      filter.disabled = true;
      empty.hidden = true;
      tables.setAttribute('aria-busy', 'true');
      tables.textContent = 'Loading API reference…';
      try {
        const data = await getReference(tag);
        if (id !== request) return;
        if (data.tag !== tag) throw new Error('Mismatched API reference');
        tables.innerHTML = apiReferenceMarkup(data);
        filter.disabled = false;
      } catch {
        if (id !== request) return;
        tables.innerHTML = `<p role="alert">Couldn’t load the API reference for ${escape(tag)}.</p>
          <awc-button size="sm" variant="text" icon="refresh">Retry</awc-button>`;
        tables.querySelector('awc-button').addEventListener('mdClick', () => load(tag));
      } finally {
        if (id === request) tables.removeAttribute('aria-busy');
      }
    }
    filter.addEventListener('mdInput', filterRows);
    selector?.addEventListener('mdChange', event => {
      if (event.target === selector && tags.includes(event.detail)) void load(event.detail);
    });
    return load(selectedTag);
  }
  return { show };
}
