import { renderExamples } from './example-gallery.js';
import { groups, guides, installationTechnologies, aiPromptExamples } from './laboratory-guide-content.js';
import { formsDemoMarkup, bindFormsDemo } from './forms-guide.js';
import { usageBrandIcon } from './brand-icons.js';
import { createInlineTheme } from './inline-theme.js';
import { renderCode } from './syntax-highlighting.js';

export const laboratorySections = Object.freeze([
  { id: 'start', label: 'Start Here', title: 'Start with AWC UI', description: 'Install your package, render a component, and make it yours.' },
  { id: 'components', label: 'Components' },
  { id: 'guides', label: 'Guides', title: 'The essentials', description: 'Framework setup, server rendering, behavior and accessibility. A few steps for each task.' },
  { id: 'theme', label: 'Theme', title: 'Make it yours', description: 'Generate your palette, use shared tokens, and support light and dark modes.' },
  { id: 'examples', label: 'Showcase', title: 'Build from an example', description: 'Small recipes and complete applications built with the same components.' },
]);

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
function inline(value) { return escape(value).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>'); }
function stepBlocks(step) { return step.blocks || (step.code ? [{code:step.code,language:step.language,filename:step.filename}] : []); }
// AWC input/select events carry the string itself, not an object with a value field.
export function bindGuideSelect(control, allowedValues, onSelect) {
  control.addEventListener('mdChange', event => {
    if (event.target === control && typeof event.detail === 'string' && allowedValues.includes(event.detail)) onSelect(event.detail);
  });
}

export function readInstallationTechnology(href) {
  const value = new URL(href, 'http://localhost').searchParams.get('technology');
  return installationTechnologies.some(item => item.id === value) ? value : 'html';
}

const sectionIds = new Set(laboratorySections.map(section => section.id));
const INSTALL = 'getting-started-installation';
const firstTopics = { start: INSTALL, guides: 'guides-forms', theme: 'theming-overview', examples: 'showcase-index' };
const topicIcons = {
  index: 'info', [INSTALL]: 'download', 'getting-started-index': 'devices', 'getting-started-quick-start': 'touch_app',
  'frameworks-ssr': 'dns', 'guides-forms': 'edit_note', 'guides-accessibility': 'accessibility_new',
  'guides-iconography': 'interests', 'guides-building-with-ai': 'auto_awesome', 'behaviour-density': 'density_medium',
  'behaviour-rtl': 'format_textdirection_r_to_l', 'behaviour-ripple': 'water_drop', 'behaviour-shape-morph': 'category',
  'contributing-index': 'handshake', 'contributing-reporting-a-bug': 'bug_report', 'contributing-feature-requests': 'lightbulb',
  'contributing-new-component-requests': 'add_box', 'theming-overview': 'palette', 'theme-generator': 'tune',
  'theming-custom-theme': 'format_paint', 'theming-tokens': 'colorize', 'theming-dark-mode': 'dark_mode',
  'theming-typography': 'text_fields', 'theming-customization': 'design_services',
};
const icon = name => `<span class="material-symbols-outlined" aria-hidden="true">${escape(name)}</span>`;
function topicBrand(topic) {
  const language = topic.technology || (topic.id === 'frameworks-web-components' ? 'html' : topic.id.replace('frameworks-', ''));
  return usageBrandIcon(language === 'swiftui' ? 'swift' : language);
}

export function installationView(setup, existing = false) {
  const { steps } = setup;
  if (setup.projectOptions) {
    const [create, install, example, run] = steps;
    const commands = existing ? install.blocks[0].code : [create, install].map(step => step.blocks[0].code).join('\n');
    const blazor = setup.id === 'blazor';
    const title = existing ? 'Install the package' : 'Set up your project';
    return [
      { title: blazor ? 'Install from NuGet' : title, label: blazor ? 'NuGet' : 'Install',
        body: existing ? install.body : create.body,
        blocks: [{ filename: 'Terminal', language: 'bash', code: commands }] },
      { ...example, label: blazor ? 'Configure' : 'Add a button' },
      { ...run, label: 'Run the app' },
    ];
  }
  const labels = {
    swiftui: ['Swift Package Manager', 'Link AWCUI', 'Add a button', 'Run the app'],
    android: ['Gradle', 'Sync project', 'Add a button', 'Run the app'],
  };
  return steps.map((step, index) => ({ ...step, label: labels[setup.id][index] }));
}

function codeBlock(block, key) {
  const name = block.filename || block.language || 'Example';
  return `<div class="laboratory-guide-code">
    <div class="laboratory-guide-code-toolbar">
      <code>${icon(['sh','bash','shell'].includes(block.language) ? 'terminal' : 'code')}${escape(name)}</code>
      <awc-button variant="text" size="sm" icon="content_copy" data-guide-copy="${key}" aria-label="Copy ${escape(name)}">Copy</awc-button>
    </div>
    <pre data-guide-code="${key}" tabindex="0" aria-label="${escape(name)} source code"></pre>
  </div>`;
}

function segments(id, label, options, selected) {
  return `<awc-segmented-button-set id="${id}" aria-label="${label}" density="-2">
    ${options.map(([value, name]) => `<awc-segmented-button value="${value}" label="${name}" no-checkmark${selected === value ? ' selected' : ''}></awc-segmented-button>`).join('')}
  </awc-segmented-button-set>`;
}

function sampleButton() {
  return `<div class="handbook-interaction">
    <awc-button data-try-create variant="filled" size="sm">Create</awc-button>
    <output aria-live="polite">Ready</output>
    <awc-icon-button data-reset-create icon="restart_alt" aria-label="Reset example" title="Reset example"></awc-icon-button>
  </div>`;
}

function demoCard(label, body, controls = '') {
  return `<awc-card variant="outlined" full-width class="handbook-demo">
    <div class="handbook-demo-bar"><span>${icon('visibility')}${escape(label)}</span>${controls}</div>
    <div class="handbook-demo-body">${body}</div>
  </awc-card>`;
}

function topicDemo(id) {
  switch (id) {
    case 'getting-started-quick-start':
      return demoCard('Try the interaction', sampleButton());
    case 'guides-forms':
      return demoCard('Create an account', formsDemoMarkup());
    case 'guides-accessibility':
      return demoCard('Try it with Tab and Enter', `<div class="handbook-interaction"><awc-button variant="tonal" icon="save" data-try-save>Save changes</awc-button><output aria-live="polite">Unsaved</output></div>`);
    case 'guides-iconography':
      return demoCard('Your SVG in an AWC button slot', `<div class="handbook-interaction"><awc-button variant="filled" data-try-add><svg slot="leading-icon" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9Z"></path></svg>Continue</awc-button><output aria-live="polite">0 clicks</output></div>`);
    case 'behaviour-density':
      return demoCard('Compare spacing', `<div class="handbook-interaction" data-density-sample><awc-text-field label="Project name" value="Atlas"></awc-text-field><awc-button variant="filled" data-try-save>Save</awc-button><output aria-live="polite"></output></div>`,
        segments('handbook-spacing', 'Density', [['0','0'],['-2','−2'],['-4','−4']], '0'));
    case 'behaviour-rtl':
      return demoCard('Compare reading directions', `<div class="handbook-interaction" data-direction-sample dir="rtl"><awc-button variant="filled" trailing-icon="arrow_forward" mirror-icon lang="ar">التالي</awc-button><awc-icon-button icon="search" aria-label="بحث"></awc-icon-button></div>`,
        segments('handbook-direction', 'Text direction', [['ltr','LTR'],['rtl','RTL']], 'rtl'));
    case 'behaviour-shape-morph':
    case 'behaviour-ripple': {
      const attr = id === 'behaviour-ripple' ? 'ripple' : 'shape-morph';
      const name = attr === 'ripple' ? 'Ripple' : 'Morph';
      return demoCard('Press and hold to compare', `<div class="handbook-interaction"><awc-button variant="filled" ${attr}="on">${name} on</awc-button><awc-button variant="filled" ${attr}="off">${name} off</awc-button></div>`);
    }
    default: return '';
  }
}

const paletteTopics = new Set(['theming-overview','theme-generator','theming-custom-theme','theming-tokens','theming-dark-mode','theming-typography','theming-customization']);
export function readLaboratoryRoute(href) {
  const url = new URL(href, 'http://localhost');
  const section = url.searchParams.get('section');
  return { section: sectionIds.has(section) ? section : 'components', guide: url.searchParams.get('guide') || '' };
}

export function laboratoryRouteUrl(href, section, guide = '') {
  const url = new URL(href, 'http://localhost');
  if (!sectionIds.has(section)) section = 'components';
  if (section === 'components') { url.searchParams.delete('section'); url.searchParams.delete('guide'); }
  else { url.searchParams.set('section', section); if (guide) url.searchParams.set('guide', guide); else url.searchParams.delete('guide'); }
  return `${url.pathname}${url.search}${url.hash}`;
}

function normalizedPath(value) { return String(value || '').replace(/^https?:\/\/awc-ui\.dev/, '').split('#')[0].replace(/\/+$/, '') || '/'; }
const sourceRoutes = new Map();
for (const guide of guides) {
  for (const source of [...(guide.source ? [guide.source] : []), ...(guide.route ? [guide.route] : []), ...(guide.sources || []), ...(guide.sourcePaths || []), ...(guide.routes || [])]) {
    const route = source.includes('/content/docs/') ? `/${source.split('/content/docs/')[1].replace(/\.(md|mdx)$/, '').replace(/\/index$/, '')}` : source;
    sourceRoutes.set(normalizedPath(route), guide);
  }
}

export function guideLink(href, currentHref = 'http://localhost/') {
  if (typeof href !== 'string') return null;
  const local = href.startsWith('/') || /^https?:\/\/awc-ui\.dev(?:\/|$)/.test(href);
  const route = normalizedPath(href);
  const guide = local ? sourceRoutes.get(route) : null;
  if (guide) return { href: laboratoryRouteUrl(currentHref, guide.section, guide.id), section: guide.section, guide: guide.id };
  if (local && route === '/components') return { href: laboratoryRouteUrl(currentHref, 'components'), section: 'components' };
  if (local && /^\/components\/[^/]+$/.test(route)) {
    const tag = `awc-${route.split('/').pop()}`;
    const url = new URL(laboratoryRouteUrl(currentHref, 'components'), 'http://localhost');
    url.hash = tag;
    return { href: `${url.pathname}${url.search}${url.hash}`, section: 'components', tag };
  }
  if (local && /^\/(?:theme-generator|theme)$/.test(route)) return { href: laboratoryRouteUrl(currentHref, 'theme'), section: 'theme' };
  if (/^https?:\/\//.test(href)) return { href, external: true };
  if (href.startsWith('/')) return { href: `https://awc-ui.dev${href}`, external: true };
  return null;
}

/** New navigation owns only the guide surface. The component tree is retained. */
export function createLaboratoryGuides({ document: doc, window: win, content = guides, categories = groups, paintCode = renderCode }) {
  const shell = doc.querySelector('.shell');
  const workspace = doc.querySelector('#laboratory-guides');
  const navigation = doc.querySelector('#laboratory-navigation');
  const mobileTrigger = doc.querySelector('#laboratory-navigation-mobile');
  const mobileMenu = doc.querySelector('#laboratory-navigation-menu');
  const navButtons = Array.from(navigation.querySelectorAll('[data-laboratory-section]'));
  const remembered = new Map();
  const stepPositions = new Map();
  let current = { section: 'components', guide: '' };
  let componentScroll = 0;
  let search = '';
  let technology = readInstallationTechnology(win.location.href);

  function rememberedGuide(section) { return remembered.get(section) || firstTopics[section] || ''; }

  function setComponentsVisible(visible) {
    if (visible === !shell.hasAttribute('data-laboratory-inactive')) return;
    if (!visible) {
      componentScroll = win.scrollY;
      shell.style.setProperty('--laboratory-retained-width', `${shell.getBoundingClientRect().width}px`);
      shell.setAttribute('data-laboratory-inactive', '');
      shell.inert = true;
      shell.setAttribute('aria-hidden', 'true');
    } else {
      shell.removeAttribute('data-laboratory-inactive');
      shell.style.removeProperty('--laboratory-retained-width');
      shell.inert = false;
      shell.removeAttribute('aria-hidden');
    }
  }

  function syncNavigation() {
    const ai = current.section === 'guides' && current.guide === 'guides-building-with-ai';
    const shortcut = navigation.querySelector('[data-laboratory-ai]');
    if (shortcut) {
      shortcut.variant = ai ? 'tonal' : 'text';
      if (ai) shortcut.setAttribute('aria-current', 'page'); else shortcut.removeAttribute('aria-current');
    }
    for (const button of navButtons) {
      const active = !ai && button.dataset.laboratorySection === current.section;
      button.variant = active ? 'tonal' : 'text';
      if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
    }
  }

  const roadmap = doc.querySelector('#laboratory-roadmap');
  const roadmapTrigger = doc.querySelector('#roadmap-trigger');
  roadmapTrigger?.addEventListener('mdClick', () => { roadmap.open = true; });
  roadmap?.addEventListener('mdOpen', () => roadmapTrigger.setAttribute('aria-expanded', 'true'));
  roadmap?.addEventListener('mdClose', () => {
    roadmapTrigger.setAttribute('aria-expanded', 'false');
    roadmapTrigger.focus({ preventScroll: true });
  });

  mobileTrigger.addEventListener('mdClick', () => { mobileMenu.open = !mobileMenu.open; });
  function openSection(button) {
    if (!button) return;
    if (button.hasAttribute('data-laboratory-ai')) navigate('guides', 'guides-building-with-ai');
    else if (button.hasAttribute('data-laboratory-archive')) win.open('https://awc-ui.dev/', '_blank', 'noopener,noreferrer');
    else {
      const section = button.dataset.laboratorySection;
      if (section) navigate(section, section === 'examples' ? firstTopics.examples : rememberedGuide(section));
    }
  }
  mobileMenu.addEventListener('mdClick', event => { openSection(event.target); mobileMenu.open = false; });

  function sectionGuides() { return content.filter(guide => guide.section === current.section); }
  function visibleGroups() {
    const allowed = new Set(sectionGuides().map(guide => guide.id));
    const resolved = categories.map(group => ({ ...group, entries: (group.guideIds || []).map(id => content.find(guide => guide.id === id)).filter(guide => guide && allowed.has(guide.id)) })).filter(group => group.entries.length);
    const included = new Set(resolved.flatMap(group => group.entries.map(guide => guide.id)));
    const other = sectionGuides().filter(guide => !included.has(guide.id));
    return [...resolved, ...(other.length ? [{ id: current.section, title: 'Explore', entries: other }] : [])];
  }

  function linkMarkup(link) {
    const destination = guideLink(link.href, win.location.href);
    if (!destination) return '';
    const attributes = destination.external ? ' target="_blank" rel="noopener noreferrer"' : ` data-laboratory-route="${escape(destination.section)}"${destination.guide ? ` data-guide-route="${escape(destination.guide)}"` : ''}${destination.tag ? ` data-component-route="${escape(destination.tag)}"` : ''}`;
    return `<awc-button variant="text" size="sm" href="${escape(destination.href)}"${attributes}>${inline(link.label)}${destination.external ? '<span class="material-symbols-outlined" slot="trailing-icon" aria-hidden="true">open_in_new</span>' : ''}</awc-button>`;
  }

  const existingApps = new Set();
  const themeEditor = createInlineTheme({
    onApply: config => workspace.dispatchEvent(new win.CustomEvent('laboratoryThemeApply', { detail: config })),
    copyText: async value => {
      await win.navigator.clipboard.writeText(value);
      workspace.querySelector('#laboratory-guide-notice').textContent = 'Copied to clipboard.';
    },
  });
  function topicCount(count) {
    return `<awc-chip class="count-chip nav-group-count" variant="input" selectable="false" removable="false" density="-4" inert aria-hidden="true">${count}</awc-chip>`;
  }

  function renderTopicList() {
    const target = workspace.querySelector('#laboratory-guide-index');
    const query = search.trim().toLowerCase();
    const groups = visibleGroups().map(group => ({
      ...group, entries: group.entries.filter(item => `${item.title} ${item.summary} ${group.title}`.toLowerCase().includes(query)),
    })).filter(group => group.entries.length);
    const topics = groups.flatMap(group => group.entries);
    if (!topics.length) {
      target.innerHTML = '<p class="empty-state" role="status">No matching topics.</p>';
      return;
    }
    const active = topics.findIndex(topic => topic.id === current.guide);
    const destinations = groups.map(group => {
      const tabs = group.entries.map(topic => {
        const url = new URL(laboratoryRouteUrl(win.location.href, topic.section, topic.id), win.location.href);
        if (topic.id === INSTALL) url.searchParams.set('technology', technology);
        const title = escape(topic.title);
        return `<awc-navigation-rail-tab label="${title}" title="${title}" value="${escape(topic.id)}"
          href="${escape(url.pathname + url.search + url.hash)}" data-laboratory-route="${topic.section}" data-guide-route="${escape(topic.id)}"
          icon="${topicIcons[topic.id] || (topic.id.startsWith('recipes-') ? 'code' : topic.id.startsWith('showcase-') ? 'web' : 'article')}" density="-2"${topic.id === current.guide ? ' active' : ''}>${topicBrand(topic)}</awc-navigation-rail-tab>`;
      }).join('');
      return `<h3 data-section-header><span>${escape(group.title)}</span>${topicCount(group.entries.length)}</h3>${tabs}`;
    }).join('');
    target.innerHTML = `<awc-navigation-rail id="laboratory-topic-navigation" variant="expanded" density="-2"
      label="Topics" active-index="${active}">${destinations}</awc-navigation-rail>`;
  }

  function picker(id, label, entries, value) {
    return `<awc-select id="${id}" label="${label}" density="-2" value="${escape(value)}">${entries.map(item =>
      `<awc-select-option value="${escape(item.id)}">${escape(item.label || item.title)}</awc-select-option>`).join('')}</awc-select>`;
  }

  function renderHandbook(guide) {
    const section = laboratorySections.find(item => item.id === current.section);
    const topics = visibleGroups().flatMap(group => group.entries);
    workspace.setAttribute('aria-labelledby', 'laboratory-guide-title');
    workspace.innerHTML = `<div class="shell handbook">
      <aside class="sidebar handbook-sidebar" aria-label="${section.label} navigation">
        <div class="sidebar-heading"><span>${section.label.toUpperCase()}</span>${topicCount(topics.length)}</div>
        <awc-text-field id="laboratory-guide-search" variant="outlined" density="-3" placeholder="Find a topic…" aria-label="Search ${section.label}" clearable="internal"></awc-text-field>
        <div id="laboratory-guide-index"></div>
      </aside>
      <article id="laboratory-guide-reader" class="handbook-reader" aria-labelledby="laboratory-guide-title">
        <div class="handbook-topic-picker">${picker('laboratory-guide-picker','Topic',topics,guide.id)}</div>
        <div id="handbook-body"></div>
        <p id="laboratory-guide-notice" class="handbook-notice" role="status" aria-live="polite"></p>
      </article>
    </div>`;
    const field = workspace.querySelector('#laboratory-guide-search');
    field.value = search;
    field.addEventListener('mdInput', event => { search = event.detail || ''; renderTopicList(); });
    renderTopicList();
    bindGuideSelect(workspace.querySelector('#laboratory-guide-picker'), topics.map(item => item.id), id => navigate(current.section,id));
    renderArticle(guide);
  }

  function renderPromptPicker(section) {
    const choices = aiPromptExamples.map(item => ({ id: item.id, label: item.title }));
    section.insertAdjacentHTML('afterend', `<section class="ai-prompt-lab">
      <h2>Try a project prompt</h2>
      ${picker('ai-prompt-picker', 'Task', choices, choices[0].id)}
      <p data-prompt-summary></p>
      ${codeBlock({ filename: 'Prompt', language: 'text' }, 'prompt')}
      <p class="laboratory-step-check">${icon('check_circle')}<span data-prompt-check></span></p>
    </section>`);
    const panel = section.nextElementSibling;
    const show = id => {
      const item = aiPromptExamples.find(example => example.id === id);
      panel.querySelector('[data-prompt-summary]').textContent = item.summary;
      panel.querySelector('[data-prompt-check]').textContent = item.check;
      panel.querySelector('pre').textContent = item.prompt;
    };
    bindGuideSelect(panel.querySelector('awc-select'), choices.map(choice => choice.id), show);
    show(choices[0].id);
  }

  function renderArticle(guide) {
    const reader = workspace.querySelector('#handbook-body');
    const install = guide.id === INSTALL;
    const setup = installationTechnologies.find(item => item.id === technology);
    const steps = install ? installationView(setup, existingApps.has(technology)) : guide.steps;
    const selected = Math.min(stepPositions.get(technology) || 0, steps.length - 1);
    const title = install ? 'Install AWC UI' : guide.title;
    const summary = install ? setup.summary : guide.summary;
    const snippets = (step,index) => stepBlocks(step).map((block,i) => codeBlock(block, `${index}:${i}`)).join('');
    const check = step => step.check ? `<p class="laboratory-step-check">${icon('check_circle')}<span>${inline(step.check)}</span></p>` : '';
    const projectToggle = setup.projectOptions ? segments('handbook-project','Project type',[['new','New project'],['existing','Existing project']],existingApps.has(technology) ? 'existing' : 'new') : '';
    const showPalette = paletteTopics.has(guide.id);
    const heading = `<header class="handbook-heading">
      <div><h1 tabindex="-1" id="laboratory-guide-title">${escape(title)}</h1>
      <p>${inline(summary)}</p></div></header>`;
    if (install) {
      // Preserve the tab strip and keyboard focus while replacing only the setup instructions.
      const activeIndex = installationTechnologies.indexOf(setup);
      let tabs = reader.querySelector('#installation-tabs');
      if (!tabs) {
        reader.innerHTML = `${heading}
          <awc-card variant="outlined" full-width class="handbook-setup">
            <awc-tabs id="installation-tabs" variant="secondary" tab-width="auto" aria-label="Technology" active-tab-index="${activeIndex}">
              ${installationTechnologies.map(item => `<awc-tab id="install-${item.id}" label="${escape(item.label)}" inline-icon aria-controls="installation-panel">${usageBrandIcon(item.id === 'swiftui' ? 'swift' : item.id)}</awc-tab>`).join('')}
            </awc-tabs>
            <div id="installation-panel" role="tabpanel"></div>
          </awc-card>`;
        tabs = reader.querySelector('#installation-tabs');
        tabs.addEventListener('mdTabChange', event => {
          const next = installationTechnologies[event.detail?.index];
          if (event.target === tabs && next && next.id !== technology) {
            navigate('start', INSTALL, { technology: next.id, focus: false });
          }
        });
      } else {
        tabs.activeTabIndex = activeIndex;
        reader.querySelector('.handbook-heading p').innerHTML = inline(summary);
      }
      const panel = reader.querySelector('#installation-panel');
      panel.setAttribute('aria-labelledby', `install-${technology}`);
      panel.innerHTML = `
          <awc-stepper id="laboratory-guide-steps" mode="non-linear" density="-2" auto-complete="false" active="${selected}" finish-label="Start over" label="Installation progress">
            ${steps.map(step=>`<awc-step label="${escape(step.label)}" editable></awc-step>`).join('')}
            <div slot="content" class="handbook-steps">
              ${steps.map((step,i)=>`<section data-guide-step="${i}"${i!==selected ? ' hidden' : ''}>
                <div class="handbook-step-heading"><h2>${escape(step.title)}</h2>${i===0 ? projectToggle : ''}</div>
                ${i===0 ? `<p class="handbook-requirement">${icon('info')}<span>${inline(setup.prerequisites)}</span></p>` : ''}
                <p>${inline(step.body)}</p>${snippets(step,i)}${check(step)}
                ${i === 0 && setup.packageLink ? `<div>${linkMarkup(setup.packageLink)}</div>` : ''}
                ${i===steps.length-1 ? `<div class="handbook-result"><strong>Expected interaction</strong>${sampleButton()}</div>` : ''}
              </section>`).join('')}
            </div>
          </awc-stepper>`;
      const stepper = reader.querySelector('awc-stepper');
      stepper.variant = win.matchMedia('(max-width: 600px)').matches ? 'mobile' : 'default';
      stepper.addEventListener('mdStepChange', event => {
        const index = event.detail?.index;
        if (event.target !== stepper || !Number.isInteger(index) || index < 0 || index >= steps.length) return;
        stepPositions.set(technology,index);
        reader.querySelectorAll('[data-guide-step]').forEach(panel => { panel.hidden = Number(panel.dataset.guideStep)!==index; });
        if (stepper.getBoundingClientRect().top < 76) stepper.scrollIntoView({ block: 'start' });
      });
      stepper.addEventListener('mdComplete', () => {
        reader.querySelector('.handbook-result output').textContent = 'Ready';
        stepper.goTo(0);
      });
      reader.querySelector('#handbook-project')?.addEventListener('mdChange', event => {
        const existing = event.detail[0] === 'existing';
        if (existingApps.has(technology) === existing) return;
        if (existing) existingApps.add(technology); else existingApps.delete(technology);
        const step = installationView(setup,existing)[0];
        const panel = reader.querySelector('[data-guide-step="0"]');
        panel.querySelector('h2').textContent = step.title;
        panel.querySelector('p:not(.handbook-requirement)').innerHTML = inline(step.body);
        paintCode(panel.querySelector('pre'),step.blocks[0].code,'bash');
      });
    } else {
      const links = (guide.links || []).filter(link => (current.section === 'guides' &&
        (/^https:/.test(link.href) || link.href.startsWith('/components/'))));
      const related = links.map(link => linkMarkup({ ...link, label: link.href.endsWith('/issues/new/choose') ? 'Open an issue on GitHub' : link.label })).join('');
      const resources = !related ? '' : `<awc-accordion class="handbook-resources"><awc-accordion-item headline="Resources"><div>${related}</div></awc-accordion-item></awc-accordion>`;
      const setups = guide.id === 'getting-started-index' ? `<div class="handbook-platforms">${installationTechnologies.map(item =>
        `<awc-button variant="outlined" size="sm" data-install="${item.id}">${usageBrandIcon(item.id==='swiftui'?'swift':item.id).replace('slot="icon"','slot="leading-icon"')}${item.label}</awc-button>`).join('')}</div>` : '';
      const requirement = guide.prerequisites ? `<p class="handbook-requirement">${icon('info')}<span>${inline(guide.prerequisites)}</span></p>` : '';
      reader.innerHTML = `${heading}${requirement}${setups}${showPalette ? '<div data-inline-theme tabindex="-1"></div>' : topicDemo(guide.id)}
        <div class="handbook-article">${steps.map((step,i)=>`<section>
          <h2>${escape(step.title)}</h2>${step.body ? `<p>${inline(step.body)}</p>` : ''}${snippets(step,i)}${check(step)}
        </section>`).join('')}</div>${resources}`;
      if (showPalette) themeEditor.mount(reader.querySelector('[data-inline-theme]'), guide.id);
      bindExamples(reader);
    }
    for (const pre of reader.querySelectorAll('[data-guide-code]')) {
      const [step, block] = pre.dataset.guideCode.split(':').map(Number);
      const source = stepBlocks(steps[step])[block];
      paintCode(pre, source.code, source.language || 'text');
    }
    if (guide.id === 'guides-building-with-ai') renderPromptPicker(reader.querySelector('.handbook-article > section'));
  }

  function bindExamples(reader) {
    bindFormsDemo(reader);
    reader.querySelector('#handbook-spacing')?.addEventListener('mdChange', event => {
      for (const field of reader.querySelectorAll('[data-density-sample] > awc-text-field, [data-density-sample] > awc-button')) field.density = Number(event.detail[0]);
    });
    reader.querySelector('#handbook-direction')?.addEventListener('mdChange', event => {
      const sample = reader.querySelector('[data-direction-sample]');
      const rtl = event.detail[0] === 'rtl';
      sample.dir = rtl ? 'rtl' : 'ltr';
      const next = sample.querySelector('awc-button');
      next.lang = rtl ? 'ar' : 'en';
      next.textContent = rtl ? 'التالي' : 'Next';
      sample.querySelector('awc-icon-button').setAttribute('aria-label',rtl ? 'بحث' : 'Search');
    });
    reader.querySelector('[data-try-save]')?.addEventListener('mdClick', () => {
      reader.querySelector('output').textContent = 'Saved';
    });
    let count = 0;
    reader.querySelector('[data-try-add]')?.addEventListener('mdClick', () => {
      count++;
      reader.querySelector('output').textContent = `${count} ${count === 1 ? 'click' : 'clicks'}`;
    });
  }

  // On Theme, the header palette shortcut reveals the inline editor.
  doc.querySelector('#open-theme')?.addEventListener('click', event => {
    if (current.section !== 'theme') return;
    event.stopImmediatePropagation();
    if (!workspace.querySelector('.inline-theme-workbench')) navigate('theme', 'theme-generator');
    workspace.querySelector('[data-inline-theme]')?.focus();
    win.scrollTo({ top: 0 });
  }, true);

  function navigate(section, guide = '', { history = 'push', focus = true, technology: nextTechnology = technology } = {}) {
    if (!sectionIds.has(section)) section = 'components';
    if (guide && !(section === 'examples' && guide === 'recipes') && !content.some(item => item.id === guide && item.section === section)) guide = '';
    if (!guide && firstTopics[section]) guide = firstTopics[section];
    const previous = current.section;
    current = { section, guide };
    technology = installationTechnologies.some(item => item.id === nextTechnology) ? nextTechnology : 'html';
    if (guide !== 'guides-building-with-ai') remembered.set(section, guide);
    if (history !== 'none') {
      const url = new URL(laboratoryRouteUrl(win.location.href, section, guide), win.location.href);
      if (section === 'start' && guide === 'getting-started-installation') url.searchParams.set('technology', technology);
      win.history[history === 'replace' ? 'replaceState' : 'pushState'](null, '', `${url.pathname}${url.search}${url.hash}`);
    }
    setComponentsVisible(section === 'components');
    workspace.hidden = section === 'components';
    workspace.dataset.section = section;
    workspace.dataset.guide = guide;
    if (previous === 'examples' && section === 'components') workspace.replaceChildren();
    syncNavigation();
    if (section !== 'components') {
      const article = content.find(item => item.id === guide && item.section === section);
      if (section === 'examples') {
        search = '';
        renderExamples({
          workspace, guides: content, guideId: guide, navigate, paintCode, codeBlock,
          href: id => laboratoryRouteUrl(win.location.href, 'examples', id),
        });
      } else if (previous === section && workspace.querySelector('.handbook') && !search) {
        const tabs = [...workspace.querySelectorAll('#laboratory-topic-navigation awc-navigation-rail-tab')];
        const rail = workspace.querySelector('#laboratory-topic-navigation');
        if (rail) {
          const active = tabs.findIndex(tab => tab.dataset.guideRoute === guide);
          rail.activeIndex = active;
          tabs.forEach((tab, index) => tab.toggleAttribute('active', index === active));
        }
        const picker = workspace.querySelector('#laboratory-guide-picker');
        picker.value = guide;
        const installation = tabs.find(tab => tab.dataset.guideRoute === INSTALL);
        if (installation) {
          const url = new URL(installation.getAttribute('href'), win.location.href);
          url.searchParams.set('technology', technology);
          installation.href = url.pathname + url.search + url.hash;
        }
        workspace.querySelector('#laboratory-guide-notice').textContent = '';
        renderArticle(article);
      } else {
        search = '';
        renderHandbook(article);
      }
      if (focus) { win.scrollTo({ top: 0 }); workspace.querySelector(guide ? '#laboratory-guide-title' : '#laboratory-guides-title')?.focus({ preventScroll: true }); }
    } else if (previous !== 'components') {
      win.scrollTo({ top: componentScroll });
    }
  }

  navigation.addEventListener('mdClick', event => {
    openSection(event.target.closest('awc-button'));
  });
  workspace.addEventListener('mdClick', async event => {
    const button = event.target.closest('awc-button');
    if (!button) return;
    if (button.dataset.install) navigate('start', INSTALL, { technology: button.dataset.install });
    else if (button.hasAttribute('data-try-create')) button.parentElement.querySelector('output').textContent = 'Created!';
    else if (button.hasAttribute('data-guide-copy')) {
      const pre = button.closest('.laboratory-guide-code').querySelector('pre');
      await copyText(pre.textContent, button);
    }
  });

  async function copyText(value, button) {
    const notice = workspace.querySelector('#laboratory-guide-notice');
    try {
      await win.navigator.clipboard.writeText(value);
      if (!button.isConnected) return;
      button.textContent = 'Copied';
      button.icon = 'check';
      win.setTimeout(() => { button.textContent = 'Copy'; button.icon = 'content_copy'; }, 1800);
      notice.classList.remove('copy-error');
      notice.textContent = 'Copied to clipboard.';
    } catch {
      notice.textContent = 'Clipboard unavailable. Select the text to copy it manually.';
      notice.classList.add('copy-error');
    }
  }

  workspace.addEventListener('click', event => {
    const reset = event.target.closest('[data-reset-create]');
    if (reset) reset.parentElement.querySelector('output').textContent = 'Ready';
    const link = event.composedPath().find(element => element?.dataset?.laboratoryRoute);
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button > 0) return;
    event.preventDefault();
    if (link.dataset.componentRoute) openComponent(link.dataset.componentRoute);
    else navigate(link.dataset.laboratoryRoute, link.dataset.guideRoute || '');
  });
  function openComponent(tag) {
    const oldURL = win.location.href;
    const url = new URL(laboratoryRouteUrl(oldURL, 'components'), oldURL);
    url.hash = tag;
    win.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
    navigate('components', '', { history: 'none' });
    if (new URL(oldURL).hash !== url.hash) win.dispatchEvent(new win.HashChangeEvent('hashchange', { oldURL, newURL: url.href }));
  }
  win.addEventListener('popstate', () => { const route = readLaboratoryRoute(win.location.href); navigate(route.section, route.guide, { history: 'none', technology: readInstallationTechnology(win.location.href) }); });
  win.addEventListener('hashchange', () => { if (readLaboratoryRoute(win.location.href).section === 'components' && /^#awc-[a-z0-9-]+$/.test(win.location.hash) && current.section !== 'components') navigate('components', '', { history: 'replace' }); });
  // The existing '/' component search shortcut should not steal focus while a guide is open.
  doc.addEventListener('keydown', event => { if (current.section !== 'components' && event.key === '/' && !event.composedPath().some(element => ['INPUT','TEXTAREA','AWC-TEXT-FIELD'].includes(element?.tagName))) { event.stopPropagation(); event.preventDefault(); const searchField = workspace.querySelector('#laboratory-guide-search'); if (searchField?.getClientRects().length) searchField.setFocus?.(); } }, true);
  const initial = readLaboratoryRoute(win.location.href);
  navigate(initial.section, initial.guide, { history: 'none', focus: false });
  return { navigate, getRoute: () => ({ ...current }) };
}

if (typeof document !== 'undefined') {
  Promise.all(['awc-button', 'awc-card', 'awc-stepper', 'awc-select'].map(tag => customElements.whenDefined(tag))).then(() => createLaboratoryGuides({ document, window }));
}
