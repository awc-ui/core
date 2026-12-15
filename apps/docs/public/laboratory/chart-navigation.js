import { chartVariants } from './chart-variants.js';
import { chartExamples, bindChartExample } from './chart-examples.js';
import { prepareChartVariant, bindChartVariant } from './chart-interactions.js';

// A page has a stable address, but the inspector, API, runtime and code
// generators always receive the actual component tag.
export const chartPages = new Map();
const families = new Map();
for (const fixture of [...chartVariants, ...chartExamples]) {
  const page = prepareChartVariant({ ...fixture, props: { ...fixture.props } });
  if (chartPages.has(page.id)) throw new Error(`Duplicate chart page ${page.id}`);
  chartPages.set(page.id, page);
  if (!families.has(page.tag)) families.set(page.tag, []);
  families.get(page.tag).push(page);
}

// Keep the control mounted while changing variations so the menu can
// close normally and focus remains on its trigger after keyboard selection.
export function renderChartPicker(container, tag, pageId, onSelect) {
  const pages = families.get(tag);
  container.hidden = !pages;
  if (!pages) {
    container.replaceChildren();
    return;
  }
  let select = container.firstElementChild;
  if (select?.dataset.family !== tag) {
    const doc = container.ownerDocument;
    select = doc.createElement('awc-select');
    select.dataset.family = tag;
    select.setAttribute('label', 'Variation');
    select.setAttribute('aria-label', 'Chart variation');
    select.setAttribute('density', '-3');
    select.setAttribute('filterable', '');
    select.setAttribute('search-placeholder', 'Find a variation…');
    for (const { id, title } of [{ id: tag, title: 'Playground' }, ...pages]) {
      const option = doc.createElement('awc-select-option');
      option.setAttribute('value', id);
      option.textContent = title;
      select.append(option);
    }
    select.addEventListener('mdChange', event => {
      const id = event.detail;
      if (event.target === select && (id === tag || chartPages.get(id)?.tag === tag)) onSelect(id);
    });
    select.setAttribute('value', pageId);
    container.replaceChildren(select);
  } else if (select.value !== pageId) {
    select.value = pageId;
  }
}

// Keep the entire contract editable. Lead with the choices that define the
// selected configuration, followed by its structured series or slice editor.
export function chartPropertyOrder(props) {
  const data = ['series', 'data', 'labels', 'xAxis', 'yAxis', 'yAxes', 'yAxis2'];
  return [...Object.keys(props).filter(key => !data.includes(key)), ...data.filter(key => key in props)];
}

const attribute = (name, value) => value == null ? '' : ` ${name}="${String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')}"`;

export function chartRecipe(page) {
  const { tag, slot = '', wrapperStyle = '', style = '' } = page;
  const { dir, ariaHidden, style: hostStyle, ...props } = structuredClone(page.props);
  const direction = dir || /direction:\s*(rtl|ltr)/.exec(wrapperStyle)?.[1];
  const parts = style.startsWith('.chart-example::part(');
  const kpi = page.id === 'md-sparkline--kpi-card';
  const styles = [hostStyle, !direction && !kpi && wrapperStyle, !parts && style].filter(Boolean).join('; ');
  const attrs = attribute('dir', direction) + attribute('aria-hidden', ariaHidden) +
    attribute('style', styles || null) + (parts ? ' class="chart-example"' : '');
  return {
    html: `<${tag}${attrs}>${slot}</${tag}>`,
    props, mode: tag === 'awc-sparkline' ? '' : 'wide', note: page.title,
    setup(canvas) {
      const node = canvas.querySelector(tag);
      if (!node) return;
      const doc = node.ownerDocument;
      const demo = node.parentElement;
      if (parts) {
        const rules = doc.createElement('style');
        rules.textContent = style;
        doc.head.append(rules);
      }
      if (page.density !== undefined) demo.dataset.density = String(page.density);
      if (kpi) {
        demo.style.cssText = wrapperStyle;
        const label = doc.createElement('strong');
        label.textContent = 'Weekly signups';
        demo.prepend(label);
      }
      const removeControls = bindChartExample(node, page);
      const removeEvents = bindChartVariant(node, page);
      return () => { removeControls?.(); removeEvents?.(); };
    },
  };
}
