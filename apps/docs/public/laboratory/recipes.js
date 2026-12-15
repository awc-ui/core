import { tablePreviewRecipe } from './table-preview.js';
// Every source tag gets a working web reference. Structural tags are shown in
// their required parent context; overlays open only after an explicit click.
export const categoryOrder = ['Actions', 'Inputs', 'Navigation', 'Containers', 'Data display', 'Feedback', 'Charts', 'Tables'];
export function categoryFor(tag) {
  if (/table/.test(tag)) return 'Tables';
  if (/chart|sparkline/.test(tag)) return 'Charts';
  if (/button|fab|chip|ripple/.test(tag)) return 'Actions';
  if (/field|select|autocomplete|checkbox|radio|switch|slider|rating|picker|transfer/.test(tag)) return 'Inputs';
  if (/navigation|breadcrumb|tab|app-bar|search|step|toolbar/.test(tag)) return 'Navigation';
  if (/dialog|sheet|card|accordion|menu|list$|list-item/.test(tag)) return 'Containers';
  if (/progress|loading|snackbar|skeleton|tooltip/.test(tag)) return 'Feedback';
  return 'Data display';
}
export const icons = { Actions: '◈', Inputs: '⊞', Navigation: '↗', Containers: '▤', 'Data display': '◉', Feedback: '◌', Charts: '▥', Tables: '▦' };
export const displayName = tag => tag.replace(/^awc-/, '').split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
const options = [{ value: 'design', label: 'Design systems' }, { value: 'mobile', label: 'Mobile apps' }, { value: 'platform', label: 'Platform engineering' }];
const tableMarkup = `<awc-table-container variant="outlined"><awc-table-toolbar headline="Platform releases" supporting-text="One shared component contract"></awc-table-toolbar><awc-table columns="3" label="Platform releases" column-template="2fr 1fr 1fr"><awc-table-head><awc-table-row><awc-table-cell><awc-table-sort-label column="platform">Platform</awc-table-sort-label></awc-table-cell><awc-table-cell>Framework</awc-table-cell><awc-table-cell>Status</awc-table-cell></awc-table-row></awc-table-head><awc-table-body><awc-table-row><awc-table-cell>Apple platforms</awc-table-cell><awc-table-cell>SwiftUI</awc-table-cell><awc-table-cell>Generated</awc-table-cell></awc-table-row><awc-table-row expandable><div slot="expanded" style="padding:16px">Android builds include native Compose components and shared design tokens.</div><awc-table-cell><awc-table-expand-toggle></awc-table-expand-toggle> Android</awc-table-cell><awc-table-cell>Compose</awc-table-cell><awc-table-cell>Generated</awc-table-cell></awc-table-row></awc-table-body><awc-table-foot><awc-table-row><awc-table-cell>2 targets</awc-table-cell><awc-table-cell>1 contract</awc-table-cell><awc-table-cell>AWC UI</awc-table-cell></awc-table-row></awc-table-foot></awc-table><awc-table-pagination count="2" rows-per-page="5"></awc-table-pagination></awc-table-container>`;
const tabsMarkup = `<div style="width:100%"><awc-tabs id="reference-tabs" aria-label="Workspace sections"><awc-tab label="Overview"></awc-tab><awc-tab label="Activity"></awc-tab><awc-tab label="Settings"></awc-tab></awc-tabs><awc-tab-panels for="reference-tabs"><awc-tab-panel active><p class="support-copy">Your workspace, across every platform.</p></awc-tab-panel><awc-tab-panel><p class="support-copy">Recent activity will appear here.</p></awc-tab-panel><awc-tab-panel><p class="support-copy">Make this workspace your own.</p></awc-tab-panel></awc-tab-panels></div>`;
const stepperMarkup = `<awc-stepper><awc-step label="Details" description="Your workspace"><p class="support-copy">Create a shared design system.</p></awc-step><awc-step label="Platforms" description="Choose targets"><p class="support-copy">Generate SwiftUI and Compose.</p></awc-step><awc-step label="Review" description="Ready to build"><p class="support-copy">Run each native playground.</p></awc-step></awc-stepper>`;
const accordionMarkup = `<awc-accordion><awc-accordion-item headline="A shared design language" supporting-text="Built for every surface" expanded><p class="support-copy">Colors, spacing, shapes, and component contracts come from the same AWC source.</p></awc-accordion-item><awc-accordion-item headline="Native by design" supporting-text="Platform-specific implementations"><p class="support-copy">Native views retain each platform's own controls and behavior.</p></awc-accordion-item></awc-accordion>`;
const listMarkup = `<awc-list selection-mode="single-select"><awc-list-item headline="Design systems" supporting-text="Tokens and shared primitives" leading-icon="palette" lines="2"></awc-list-item><awc-list-item headline="Mobile apps" supporting-text="SwiftUI and Jetpack Compose" leading-icon="devices" lines="2"></awc-list-item><awc-list-item headline="Platform engineering" supporting-text="Build once, inspect everywhere" leading-icon="terminal" lines="2"></awc-list-item></awc-list>`;
const railMarkup = `<awc-navigation-rail><awc-navigation-rail-tab icon="home" label="Home" active></awc-navigation-rail-tab><awc-navigation-rail-tab icon="favorite" label="Saved"></awc-navigation-rail-tab><awc-navigation-rail-tab icon="settings" label="Settings"></awc-navigation-rail-tab></awc-navigation-rail>`;
const navMarkup = `<awc-navigation-bar><awc-navigation-tab icon="home" label="Home"></awc-navigation-tab><awc-navigation-tab icon="explore" label="Explore"></awc-navigation-tab><awc-navigation-tab icon="bookmark" label="Saved"></awc-navigation-tab></awc-navigation-bar>`;
const segmentMarkup = `<awc-segmented-button-set><awc-segmented-button label="Day" value="day" selected></awc-segmented-button><awc-segmented-button label="Week" value="week"></awc-segmented-button><awc-segmented-button label="Month" value="month"></awc-segmented-button></awc-segmented-button-set>`;
const menuMarkup = `<awc-menu id="demo-menu" anchor="demo-menu-trigger"><awc-menu-item-group label="Workspace"><awc-menu-item headline="New project" supporting-text="Start something new"></awc-menu-item><awc-menu-item headline="Duplicate" trailing-text="⌘D"></awc-menu-item><awc-sub-menu-item headline="Export"><awc-menu slot="submenu"><awc-menu-item headline="SwiftUI"></awc-menu-item><awc-menu-item headline="Compose"></awc-menu-item></awc-menu></awc-sub-menu-item></awc-menu-item-group></awc-menu>`;

export function recipeFor(tag, segmentedContext) {
  if (tag === 'awc-table') return tablePreviewRecipe();
  let html = '', props = {}, mode = '', note = 'Interactive reference', setup = null, text;
  const bare = tag.slice(4);
  if (tag.startsWith('awc-table')) {
    html = tableMarkup; mode = 'wide'; note = tag === 'awc-table' ? 'Composed table reference' : 'Shown inside its table context';
    if (tag === 'awc-table') props = { selection: 'multiple' };
    if (tag === 'awc-table-pagination') props = { rowsPerPage: 1 };
    // The selected row must be a body row. The first row in the full table is
    // a header, where selection and expanded-detail controls do not apply.
    if (tag === 'awc-table-row') {
      html = '<awc-table columns="2" label="Platform details" selection="multiple"><awc-table-body><awc-table-row value="android"><awc-table-cell><awc-table-expand-toggle></awc-table-expand-toggle> Android</awc-table-cell><awc-table-cell>Jetpack Compose</awc-table-cell><div slot="expanded" style="padding:16px">Native Compose components use shared design tokens.</div></awc-table-row></awc-table-body></awc-table>';
      props = { expandable: true, clickable: true };
    }
  }
  else if (['awc-tabs', 'awc-tab', 'awc-tab-panel', 'awc-tab-panels'].includes(tag)) { html = tabsMarkup; mode = 'wide'; note = 'Composed tabs reference'; }
  else if (['awc-step', 'awc-stepper'].includes(tag)) { html = stepperMarkup; mode = 'wide'; }
  else if (tag.startsWith('awc-accordion')) { html = accordionMarkup; mode = 'wide'; }
  else if (['awc-list', 'awc-list-item'].includes(tag)) { html = listMarkup; mode = 'wide'; }
  else if (tag.startsWith('awc-navigation-rail')) { html = railMarkup; }
  else if (['awc-navigation-bar', 'awc-navigation-tab'].includes(tag)) { html = navMarkup; mode = 'wide'; }
  else if (tag.startsWith('awc-segmented-button')) {
    html = tag === 'awc-segmented-button' && segmentedContext?.mode === 'standalone'
      ? '<awc-segmented-button label="Day" value="day" selected></awc-segmented-button>' : segmentMarkup;
  }
  else if (tag.startsWith('awc-breadcrumb')) { html = '<awc-breadcrumbs><awc-breadcrumb-item href="#home" icon="home">Home</awc-breadcrumb-item><awc-breadcrumb-item href="#projects">Projects</awc-breadcrumb-item><awc-breadcrumb-item>AWC Native</awc-breadcrumb-item></awc-breadcrumbs>'; }
  else if (['awc-menu', 'awc-menu-item', 'awc-menu-item-group', 'awc-sub-menu-item'].includes(tag)) {
    html = `<div class="overlay-launch" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px"><awc-button id="demo-menu-trigger" variant="tonal" data-awc-action="toggle" data-awc-target="demo-menu">Open menu</awc-button>${menuMarkup}</div>`;
    note = 'Open to inspect the menu';
  } else if (tag.startsWith('awc-fab-menu')) {
    html = '<div data-awc-fab-menu-context style="width:360px;height:246px;flex:none;position:relative;display:flex;align-items:flex-end;justify-content:center"><awc-fab id="demo-fab-anchor" icon="add" aria-label="Create actions"></awc-fab><awc-fab-menu id="demo-fab-menu" anchor="demo-fab-anchor" placement="up"><awc-fab-menu-item icon="edit" label="New document"></awc-fab-menu-item><awc-fab-menu-item icon="folder" label="New folder"></awc-fab-menu-item><awc-fab-menu-item icon="photo" label="Upload image"></awc-fab-menu-item></awc-fab-menu></div>';
    note = 'Open to inspect actions';
  } else {
    switch (tag) {
      case 'awc-button': text = 'Continue'; html = `<awc-button>${text}</awc-button>`; props = { variant: 'filled', size: 'md' }; break;
      case 'awc-button-group': html = '<awc-button-group><awc-button value="day" selected>Day</awc-button><awc-button value="week">Week</awc-button><awc-button value="month">Month</awc-button></awc-button-group>'; break;
      case 'awc-icon-button': html = '<awc-icon-button aria-label="Save to favorites"></awc-icon-button>'; props = { icon: 'favorite', variant: 'tonal', toggle: true, size: 'lg' }; break;
      case 'awc-fab': html = '<awc-fab></awc-fab>'; props = { icon: 'add', label: 'Create', extended: true }; break;
      case 'awc-split-button': html = '<awc-split-button></awc-split-button>'; props = { label: 'Create project', icon: 'add', size: 'md' }; break;
      case 'awc-chip': html = '<awc-chip></awc-chip>'; props = { label: 'Design systems', variant: 'filter', icon: 'palette' }; break;
      case 'awc-card': html = '<awc-card class="card-content"><div class="card-symbol">✧</div><h3>Ideas take shape.</h3><p>A shared design language, built for every surface.</p><awc-button variant="text">Explore workspace</awc-button></awc-card>'; break;
      case 'awc-avatar': html = '<awc-avatar></awc-avatar>'; props = { name: 'Alex Morgan', size: 'large' }; break;
      case 'awc-badge': html = '<awc-icon-button data-awc-badge-context icon="notifications" size="md" aria-label="Notifications" style="--md-icon-button-container-width:48px;--md-icon-button-container-height:48px"><awc-badge></awc-badge></awc-icon-button>'; props = { value: '8' }; break;
      case 'awc-status-dot': html = '<div data-awc-status-dot-context style="position:relative;display:inline-flex;align-items:center;gap:12px;flex:none"><awc-icon-button icon="notifications" size="md" aria-label="Notifications" style="flex:none;--md-icon-button-container-width:48px;--md-icon-button-container-height:48px"></awc-icon-button><awc-status-dot></awc-status-dot></div>'; props = { state: 'online', label: 'All systems operational' }; break;
      case 'awc-checkbox': html = '<label style="display:flex;align-items:center;gap:12px"><awc-checkbox></awc-checkbox><span>Keep me updated</span></label>'; props = { checked: true }; break;
      case 'awc-switch': html = '<div style="display:flex;align-items:center;gap:18px"><span class="demo-label">Enable notifications</span><awc-switch aria-label="Enable notifications"></awc-switch></div>'; props = { selected: true, icons: true }; break;
      case 'awc-radio': html = '<fieldset style="border:0;display:grid;gap:12px"><legend>Workspace access</legend><label style="display:flex;align-items:center;gap:12px"><awc-radio name="demo-choice" value="shared"></awc-radio><span>Shared workspace</span></label><label style="display:flex;align-items:center;gap:12px"><awc-radio name="demo-choice" value="private"></awc-radio><span>Private workspace</span></label></fieldset>'; props = { checked: true }; break;
      case 'awc-text-field': html = '<awc-text-field></awc-text-field>'; props = { label: 'Workspace name', value: 'AWC Studio', supportingText: 'Make room for your next idea.', variant: 'outlined' }; break;
      case 'awc-number-field': html = '<awc-number-field></awc-number-field>'; props = { label: 'Team members', value: 8, min: 1, max: 100, variant: 'outlined' }; break;
      case 'awc-otp-field': html = '<awc-otp-field></awc-otp-field>'; props = { label: 'Verification code', value: '248', supportingText: 'Enter the 6-digit code.' }; break;
      case 'awc-select': case 'awc-autocomplete': case 'awc-multi-select': html = `<${tag}></${tag}>`; props = { label: 'Team', options, supportingText: 'Choose your workspace team.', variant: 'outlined', value: tag === 'awc-multi-select' ? ['design'] : 'design' }; break;
      case 'awc-select-option': html = '<awc-select label="Team" variant="outlined"><awc-select-option value="design" label="Design systems"></awc-select-option><awc-select-option value="mobile" label="Mobile apps"></awc-select-option></awc-select>'; note = 'Open the select to inspect its option'; break;
      case 'awc-slider': html = '<awc-slider></awc-slider>'; props = { value: 65, labeled: true, sliderAriaLabel: 'Intensity', size: 'md' }; break;
      case 'awc-rating': html = '<awc-rating></awc-rating>'; props = { value: 4, showValueLabel: true, size: 'lg' }; break;
      case 'awc-date-picker': html = '<awc-date-picker></awc-date-picker>'; props = { value: '2026-10-07', label: 'Start date', variant: 'docked' }; break;
      case 'awc-time-picker': html = '<awc-time-picker></awc-time-picker>'; props = { value: '09:30', label: 'Meeting time', variant: 'input' }; break;
      case 'awc-color-picker': html = '<awc-color-picker></awc-color-picker>'; props = { value: '#08796C', presets: ['#08796C', '#6750A4', '#B45F40', '#466785'] }; break;
      case 'awc-divider': html = '<div data-awc-divider-context style="width:300px;height:96px;max-width:100%;flex:none;display:grid;grid-template:100% / 100%;align-items:center"><awc-divider></awc-divider></div>'; break;
      case 'awc-progress-indicator': html = '<div data-awc-progress-context style="width:300px;flex:none;display:flex;justify-content:center"><awc-progress-indicator></awc-progress-indicator></div>'; props = { value: 64, wave: true, label: 'Building native components' }; break;
      case 'awc-loading-indicator': html = '<awc-loading-indicator></awc-loading-indicator>'; props = { variant: 'contained' }; break;
      case 'awc-meter': html = '<div data-awc-meter-context style="width:300px;flex:none;display:flex;justify-content:center"><awc-meter></awc-meter></div>'; props = { value: 72, showLabel: true, showValue: true, label: 'Storage used' }; break;
      case 'awc-skeleton': html = '<div data-awc-skeleton-context style="width:260px;height:160px;flex:none;font-size:16px"><awc-skeleton></awc-skeleton></div>'; props = { lines: 3, animation: 'wave', fullWidth: true }; break;
      case 'awc-ripple': html = '<button type="button" class="inline-ripple" style="position:relative;overflow:hidden;padding:16px 24px;border:0;border-radius:16px;background:var(--md-sys-color-surface-container-highest);color:var(--md-sys-color-on-surface);font:500 14px/20px Roboto,sans-serif;letter-spacing:.1px;cursor:pointer">Tap to see the ripple<awc-ripple></awc-ripple></button>'; note = 'Interaction primitive inside a button'; break;
      case 'awc-tooltip': html = '<awc-tooltip><awc-button variant="tonal">Hover or focus me</awc-button></awc-tooltip>'; props = { text: 'One source. Every surface.' }; break;
      case 'awc-app-bar': html = '<awc-app-bar><awc-icon-button slot="trailing" icon="search" aria-label="Search"></awc-icon-button></awc-app-bar>'; props = { headline: 'Your workspace', leadingIcon: 'menu', leadingIconLabel: 'Open navigation' }; mode = 'wide'; break;
      case 'awc-toolbar': html = '<awc-toolbar><awc-icon-button icon="undo" aria-label="Undo"></awc-icon-button><awc-icon-button icon="redo" aria-label="Redo"></awc-icon-button><awc-divider vertical></awc-divider><awc-icon-button icon="format_bold" aria-label="Bold" toggle></awc-icon-button><awc-icon-button icon="format_italic" aria-label="Italic" toggle></awc-icon-button></awc-toolbar>'; props = { variant: 'floating', ariaLabelProp: 'Formatting' }; break;
      case 'awc-search': html = '<awc-search><awc-list slot="results"><awc-list-item headline="Design tokens" supporting-text="Shared foundations"></awc-list-item><awc-list-item headline="Native components" supporting-text="SwiftUI and Compose"></awc-list-item></awc-list></awc-search>'; props = { layout: 'docked', placeholder: 'Search your workspace' }; break;
      case 'awc-dialog': case 'awc-bottom-sheet': case 'awc-side-sheet': case 'awc-snackbar': {
        const overlay = tag === 'awc-snackbar' ? `<awc-snackbar id="demo-overlay" message="Your changes are saved" action="Undo" closeable></awc-snackbar>` : `<${tag} id="demo-overlay" headline="Make room for your next idea"${tag === 'awc-dialog' ? '' : ' closeable'}${tag === 'awc-side-sheet' ? ' variant="modal" side="end"' : ''}><p class="support-copy" style="padding:8px 20px">Every great project starts with a shared workspace.</p><awc-button slot="actions" data-awc-action="close" data-awc-target="demo-overlay">Got it</awc-button></${tag}>`;
        html = `<div class="overlay-launch"><awc-button data-awc-action="open" data-awc-target="demo-overlay" variant="tonal">Open ${bare.replaceAll('-', ' ')}</awc-button><p class="reference-note">Open the component to explore its behavior.</p>${overlay}</div>`;
        if (tag === 'awc-snackbar') props = { open: true, autoHide: false };
        note = tag === 'awc-snackbar' ? 'Open snackbar to show it again' : 'Click to open the overlay'; break;
      }
      case 'awc-pie-slice': html = '<awc-pie-chart label="Slice preview" height-prop="260px" no-animation><awc-pie-slice></awc-pie-slice></awc-pie-chart>'; props = { label: 'Web', value: 45 }; mode = 'wide'; note = 'Slice props inside a parent chart'; break;
      case 'awc-sparkline-point': html = '<awc-sparkline height-prop="90px" no-animation><awc-sparkline-point></awc-sparkline-point><awc-sparkline-point value="24" label="Tue"></awc-sparkline-point></awc-sparkline>'; props = { value: 12, label: 'Mon' }; note = 'Point props inside a parent sparkline'; break;
      case 'awc-chart-series': html = '<awc-line-chart label="Series preview" height-prop="260px" no-animation><awc-chart-series></awc-chart-series></awc-line-chart>'; props = { label: 'This week', data: [18, 28, 23, 42, 36, 52, 46], color: 'primary' }; mode = 'wide'; note = 'Series props inside a parent chart'; break;
      case 'awc-bar-chart': case 'awc-area-chart': case 'awc-line-chart':
        html = `<${tag}></${tag}>`; props = { label: 'Weekly activity', subtitle: 'Workspace interactions', series: [{ label: 'This week', data: [18, 28, 23, 42, 36, 52, 46] }, { label: 'Last week', data: [12, 18, 16, 25, 29, 36, 33], color: 'tertiary' }], xAxis: { data: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] }, heightProp: '260px', noAnimation: true }; mode = 'wide'; break;
      case 'awc-pie-chart': html = '<awc-pie-chart></awc-pie-chart>'; props = { label: 'Platform distribution', data: [{ label: 'Web', value: 45 }, { label: 'iOS', value: 30 }, { label: 'Android', value: 25 }], innerRadius: '55%', heightProp: '260px', noAnimation: true }; mode = 'wide'; break;
      case 'awc-sparkline': html = '<awc-sparkline></awc-sparkline>'; props = { data: [12, 18, 15, 28, 24, 34, 31, 42, 37, 48], variant: 'area', heightProp: '90px', noAnimation: true }; break;
      case 'awc-organization-chart': html = '<awc-organization-chart></awc-organization-chart>'; props = { nodes: [{ id: 'studio', name: 'AWC Studio', title: 'Design systems', children: [{ id: 'ios', name: 'iOS', title: 'SwiftUI' }, { id: 'android', name: 'Android', title: 'Compose' }] }], selectionMode: 'single' }; mode = 'wide'; break;
      case 'awc-transfer-list': html = '<awc-transfer-list></awc-transfer-list>'; props = { items: options, value: ['design'], sourceTitle: 'Available teams', targetTitle: 'Your teams', searchable: false }; mode = 'wide'; break;
      default: html = `<${tag}>${displayName(tag)}</${tag}>`; note = 'Source component reference';
    }
  }
  const editableContent = {
    'awc-button': ['Continue', 'Button label'],
    'awc-split-button': ['', 'Default slot', 'Additional text after the label. The label property stays unchanged.'],
    'awc-breadcrumb-item': ['Home', 'Breadcrumb label'],
    'awc-accordion-item': ['Colors, spacing, shapes, and component contracts come from the same AWC source.', 'Panel content'],
    'awc-tab-panel': ['Your workspace, across every platform.', 'Panel content'],
    'awc-step': ['Create a shared design system.', 'Step content'],
    'awc-table-sort-label': ['Platform', 'Column label'],
  };
  const content = editableContent[tag];
  if (content) text = content[0];
  if (html.includes('data-awc-action=')) setup = setupRecipeActions;
  if (tag === 'awc-table-pagination') note = 'Two sample rows. Page events let your application load another page.';
  return { html, props, mode, note, setup, text, textLabel: content?.[1], textDescription: content ? content[2] || 'Plain text in the selected component’s default slot. Updates the preview and usage examples.' : undefined };
}

/** The same declarative actions are emitted by the framework snippet builder. */
export function setupRecipeActions(root) {
  for (const trigger of root.querySelectorAll('[data-awc-action]')) {
    const id = trigger.getAttribute('data-awc-target');
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(id || '')) continue;
    const target = root.querySelector(`#${id}`);
    if (!target) continue;
    trigger.addEventListener('click', () => {
      const action = trigger.getAttribute('data-awc-action');
      if (action === 'open') target.open = true;
      else if (action === 'close') target.open = false;
      else if (action === 'toggle') target.open = !target.open;
    });
  }
}

/** Keep authored Accordion Item paragraphs until the user actually replaces its slot. */
export function nativeRecipeSlots(tag, edits = {}) {
  const recipe = recipeFor(tag);
  return { ...(recipe.text !== undefined && tag !== 'awc-accordion-item' ? { '': recipe.text } : {}), ...edits };
}
