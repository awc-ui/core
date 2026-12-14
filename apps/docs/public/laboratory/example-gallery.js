import { usageBrandIcon } from './brand-icons.js';

const escape = text => String(text ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const technologies = [
  ['html', 'HTML', 'index.html'], ['react', 'React', 'Recipe.tsx'], ['angular', 'Angular', 'recipe.component.ts'],
  ['vue', 'Vue', 'Recipe.vue'], ['svelte', 'Svelte', 'Recipe.svelte'],
];
const icon = name => `<span class="material-symbols-outlined" aria-hidden="true">${name}</span>`;
const categories = [
  { id: 'showcase-index', title: 'Showcase', icon: 'web', prefix: 'showcase-', summary: 'Explore complete applications built with AWC UI.' },
  { id: 'recipes', title: 'Recipes', icon: 'code', prefix: 'recipes-', summary: 'Try a working example and switch frameworks to see the code.' },
];

export function exampleCollections(guides) {
  return categories.map(category => ({
    ...category,
    items: guides.filter(item => item.section === 'examples' && item.id.startsWith(category.prefix) && item.id !== category.id),
  }));
}

export function recipeSource(recipe, language) {
  if (language !== 'html') return recipe.code[language];
  return `<div id="recipe">
${recipe.html}
</div>

<script type="module">
  import '@awc-ui/core/define';

  const root = document.querySelector('#recipe');
  const components = [...root.querySelectorAll('*')].filter(el => el.localName.startsWith('awc-'));
  await Promise.all(components.map(el => customElements.whenDefined(el.localName)));

  ${recipe.setup.toString()}
  setup(root);
</script>`;
}

function exampleCard(item, href) {
  const app = item.id.startsWith('showcase-');
  const url = app ? item.links.find(link => link.href.startsWith(item.route))?.href : null;
  const destination = app ? `href="https://awc-ui.dev${escape(url || item.route)}" target="_blank" rel="noopener noreferrer"`
    : `href="${escape(href(item.id))}" data-laboratory-route="examples" data-guide-route="${escape(item.id)}"`;
  const preview = app
    ? `<img src="/laboratory/thumbnails/${escape(item.id)}.jpg" loading="lazy" decoding="async" alt="" width="1152" height="720">`
    : ['light', 'dark'].map(mode => `<img data-recipe-theme="${mode}" src="/laboratory/thumbnails/${escape(item.id)}-${mode}.png" loading="lazy" decoding="async" alt="" width="840" height="525">`).join('');
  return `<a class="example-card" ${destination} aria-label="${escape(item.title)}${app ? ' (opens in a new tab)' : ''}">
    <awc-card full-width variant="outlined">
      <div class="example-image">${preview}</div>
      <div class="example-caption"><h2>${escape(item.title)}</h2>${icon(app ? 'open_in_new' : 'arrow_forward')}</div>
    </awc-card>
  </a>`;
}

export function renderExamples({ workspace, guides, guideId, href, navigate, paintCode, codeBlock }) {
  const collections = exampleCollections(guides);
  const index = Math.max(0, collections.findIndex(item => guideId === item.id || guideId.startsWith(item.prefix)));
  const selected = collections[index];
  const recipe = selected.id === 'recipes' && selected.items.find(item => item.id === guideId);
  const tabs = collections.map(({ id, title, icon, items }, i) => `<awc-navigation-rail-tab
    value="${id}" label="${title}" title="${title}" data-count="${items.length}" icon="${icon}" density="-2"
    data-laboratory-route="examples" data-guide-route="${id}" href="${escape(href(id))}"${i === index ? ' active' : ''}>
  </awc-navigation-rail-tab>`).join('');
  workspace.setAttribute('aria-labelledby', 'laboratory-guide-title');
  workspace.innerHTML = `<div class="shell handbook example-browser">
    <aside class="sidebar handbook-sidebar" aria-label="Showcase navigation">
      <div class="sidebar-heading"><span>SHOWCASE</span></div>
      <awc-text-field id="laboratory-guide-search" variant="outlined" density="-3" placeholder="Search showcase…" aria-label="Search recipes and apps" clearable="internal"></awc-text-field>
      <div id="laboratory-guide-index">
        <awc-navigation-rail id="laboratory-topic-navigation" label="Showcase" variant="expanded" density="-2" active-index="${index}">${tabs}</awc-navigation-rail>
      </div>
    </aside>
    <article id="laboratory-guide-reader" class="handbook-reader" aria-labelledby="laboratory-guide-title">
      <div class="handbook-topic-picker"><awc-select label="Collection" density="-2" value="${selected.id}">
        ${collections.map(({id,title,items}) => `<awc-select-option value="${id}">${title} (${items.length})</awc-select-option>`).join('')}
      </awc-select></div>
      <div id="example-results" hidden></div>
      <div id="handbook-body"></div>
      <p id="laboratory-guide-notice" class="handbook-notice" role="status" aria-live="polite"></p>
    </article>
  </div>`;
  workspace.querySelector('.handbook-topic-picker awc-select').addEventListener('mdChange', event => {
    if (collections.some(item => item.id === event.detail)) navigate('examples', event.detail);
  });
  const reader = workspace.querySelector('#handbook-body');
  bindGallerySearch(workspace, collections, href);
  if (recipe) {
    void renderRecipe(reader, recipe, href, paintCode, codeBlock);
    return;
  }
  reader.innerHTML = `<header class="handbook-heading">
    <div><h1 tabindex="-1" id="laboratory-guide-title">${selected.title}</h1>
      <p>${selected.summary}</p>
    </div>
  </header>
  <div class="example-grid">${selected.items.map(item => exampleCard(item, href)).join('')}</div>`;
}

// Keep the active recipe mounted so clearing a search restores its current state.
function bindGallerySearch(workspace, collections, href) {
  const view = workspace.ownerDocument.defaultView;
  const reader = workspace.querySelector('#handbook-body');
  const results = workspace.querySelector('#example-results');
  const notice = workspace.querySelector('#laboratory-guide-notice');
  const tabs = workspace.querySelectorAll('#laboratory-topic-navigation [data-count]');
  const field = workspace.querySelector('#laboratory-guide-search');
  let previousScroll = 0;
  field.addEventListener('mdInput', ({ detail }) => {
    const query = String(detail ?? '').trim().toLowerCase();
    const words = query.split(/\s+/);
    const matches = collections.map(({ items }, i) => {
      const filtered = query ? items.filter(item => {
        const description = `${item.title} ${item.summary} ${item.id}`.toLowerCase();
        return words.every(word => description.includes(word));
      }) : items;
      tabs[i].dataset.count = filtered.length;
      return filtered;
    });
    const wasSearching = !results.hidden;
    if (query && !wasSearching) previousScroll = view.scrollY;
    results.hidden = !query;
    reader.hidden = !!query;
    const label = query ? 'example-results-title' : 'laboratory-guide-title';
    workspace.setAttribute('aria-labelledby', label);
    workspace.querySelector('#laboratory-guide-reader').setAttribute('aria-labelledby', label);
    if (!query) {
      results.replaceChildren();
      notice.textContent = '';
      if (wasSearching) view.scrollTo({ top: previousScroll });
      return;
    }
    const total = matches[0].length + matches[1].length;
    const countLabel = `${total} ${total === 1 ? 'result' : 'results'}`;
    notice.textContent = countLabel;
    results.innerHTML = `<header class="handbook-heading">
      <div><h1 id="example-results-title">Search results</h1>
        <p></p></div>
      </header>${matches.map((items, i) => !items.length ? '' : `
        <section><h2>${escape(collections[i].title)}</h2>
          <div class="example-grid">${items.map(item => exampleCard(item, href)).join('')}</div>
        </section>`).join('')}`;
    results.querySelector('.handbook-heading p').textContent = total ? countLabel : 'No matches. Try another search.';
    view.scrollTo({ top: 0 });
  });
}

async function renderRecipe(reader, item, href, paintCode, codeBlock) {
  const slug = item.id.slice('recipes-'.length);
  const frameUrl = `/laboratory/recipe-frame.html?recipe=${encodeURIComponent(slug)}`;
  reader.innerHTML = `<a class="example-back" href="${escape(href('recipes'))}" data-laboratory-route="examples" data-guide-route="recipes">${icon('arrow_back')}All recipes</a>
    <header class="handbook-heading"><div><h1 tabindex="-1" id="laboratory-guide-title">${escape(item.title)}</h1><p>${escape(item.summary)}</p></div></header>
    <awc-card class="recipe-live" full-width variant="outlined">
      <div class="handbook-demo-bar"><span>${icon('visibility')}Live preview</span>
        <div><awc-icon-button data-recipe-reset icon="restart_alt" aria-label="Reset recipe" title="Reset recipe"></awc-icon-button>
          <a target="_blank" rel="noopener noreferrer" href="${frameUrl}" aria-label="Open preview in a new tab" title="Open preview in a new tab">${icon('open_in_new')}</a></div>
      </div>
      <iframe title="${escape(item.title)} interactive example" src="${frameUrl}"></iframe>
    </awc-card>
    <section class="recipe-source">
      <h2>Implementation</h2>
      <awc-tabs variant="secondary" tab-width="auto" aria-label="Recipe technology" active-tab-index="0">
        ${technologies.map(([lang, title]) => `<awc-tab inline-icon label="${title}">${usageBrandIcon(lang)}</awc-tab>`).join('')}
      </awc-tabs>
      <div data-recipe-source role="tabpanel"></div>
    </section>`;
  const frame = reader.querySelector('iframe');
  reader.querySelector('[data-recipe-reset]').addEventListener('mdClick', () => { frame.src = frameUrl; });
  frame.addEventListener('load', () => {
    const root = frame.contentDocument?.querySelector('#recipe');
    if (!root || !frame.isConnected) return;
    const observer = new frame.contentWindow.ResizeObserver(() => {
      frame.style.height = `${Math.min(760, Math.max(260, Math.ceil(root.getBoundingClientRect().height + 48)))}px`;
    });
    observer.observe(root);
    frame.contentWindow.addEventListener('pagehide', () => observer.disconnect(), { once: true });
  });
  const source = reader.querySelector('[data-recipe-source]');
  let recipe;
  try { recipe = await import(`./recipes/${slug}.js`); }
  catch {
    source.textContent = 'Could not load this recipe. Reload to try again.';
    return;
  }
  if (!reader.isConnected) return;
  function show(index) {
    const [language, , filename] = technologies[index];
    source.innerHTML = codeBlock({ filename, language }, language);
    paintCode(source.querySelector('pre'), recipeSource(recipe, language), language);
  }
  reader.querySelector('awc-tabs').addEventListener('mdTabChange', event => {
    if (technologies[event.detail.index]) show(event.detail.index);
  });
  show(0);
}
