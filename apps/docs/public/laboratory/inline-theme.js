import { computeStudioTheme, DEFAULT_STUDIO_THEME, loadStudioTheme } from './studio-theme.js';
import { themeExportSource } from './studio-ui.js';

const seeds = [['primary', 'Primary'], ['secondary', 'Secondary'], ['tertiary', 'Tertiary']];
const presets = [['#6750A4', 'Violet'], ['#2464AA', 'Blue'], ['#087E73', 'Teal'], ['#526B31', 'Olive'], ['#B44F36', 'Clay'], ['#9F4270', 'Rose']];
const defaultWorkspace = 'Design Systems';
const defaultProgress = 65;
const colorRoles = [
  ['Primary', 'primary', 'on-primary'],
  ['Secondary', 'secondary', 'on-secondary'],
  ['Tertiary', 'tertiary', 'on-tertiary'],
  ['Surface', 'surface', 'on-surface'],
  ['Container', 'surface-container', 'on-surface'],
  ['Error', 'error', 'on-error'],
];

function seedControl(role, label) {
  return `<div class="inline-theme-seed" data-seed="${role}">
    <div class="inline-theme-seed-label"><span>${label}</span>
      ${role === 'primary' ? '' : `<label class="inline-theme-auto"><awc-switch density="-3" aria-label="Derive ${role} color automatically"></awc-switch>Auto</label>`}
    </div>
    <awc-color-picker variant="popover" dismiss-on-outside-click format="hex" density="-2" aria-label="${label} seed color">
      <awc-button slot="trigger" variant="outlined" size="sm" full-width>
        <span class="inline-theme-seed-dot" slot="leading-icon" aria-hidden="true"></span>
        <span class="inline-theme-hex"></span>
      </awc-button>
    </awc-color-picker>
  </div>`;
}

function buttonModes(data, options) {
  return options.map(([key, label]) => `<button type="button" ${data}="${key}" aria-pressed="false">${label}</button>`).join('');
}

function previewMarkup() {
  return `<div class="inline-theme-preview">
    <awc-card variant="filled" full-width>
      <header class="inline-theme-example-heading">
        <span class="inline-theme-avatar" aria-hidden="true">
          <awc-avatar name="Maya Lee" size="medium" color-from-name="false"></awc-avatar>
          <awc-status-dot state="online" size="small" shape="circle"></awc-status-dot>
        </span>
        <div>
          <h4 data-demo-title>${defaultWorkspace}</h4>
          <p>Maya Lee · Online</p>
        </div>
      </header>
      <div class="inline-theme-release">
        <span>Release progress</span>
        <strong>${defaultProgress}%</strong>
        <awc-progress-indicator variant="linear" value="${defaultProgress}" label="Release progress"></awc-progress-indicator>
      </div>
    </awc-card>
    <awc-card variant="outlined" class="inline-theme-settings" full-width>
      <h4>Workspace settings</h4>
      <awc-text-field variant="outlined" density="-2" label="Workspace name" value="${defaultWorkspace}" max-length="40"></awc-text-field>
      <div class="inline-theme-preferences">
        <label class="inline-theme-preference">
          <span>Team notifications</span>
          <awc-switch selected density="-2" aria-label="Team notifications"></awc-switch>
        </label>
        <label class="inline-theme-preference inline-theme-digest">
          <awc-checkbox checked density="-2" aria-label="Weekly digest"></awc-checkbox>
          <span>Weekly digest</span>
        </label>
      </div>
      <div class="inline-theme-chips" role="group" aria-label="Notification topics">
        <awc-chip variant="filter" density="-2" selected>Activity</awc-chip>
        <awc-chip variant="filter" density="-2">Mentions</awc-chip>
      </div>
      <div class="inline-theme-demo-actions">
        <awc-button variant="filled" size="sm" data-demo-save>Save settings</awc-button>
        <awc-button variant="tonal" size="sm" data-demo-reset>Reset</awc-button>
      </div>
      <span class="inline-theme-status" data-demo-status role="status"></span>
    </awc-card>
  </div>`;
}

function bindPreview(preview) {
  const field = preview.querySelector('awc-text-field');
  const title = preview.querySelector('[data-demo-title]');
  const notifications = preview.querySelector('awc-switch');
  const digest = preview.querySelector('awc-checkbox');
  const chips = preview.querySelectorAll('awc-chip');
  const status = preview.querySelector('[data-demo-status]');

  preview.querySelector('[data-demo-save]').addEventListener('click', () => {
    const name = field.value.trim() || defaultWorkspace;
    field.value = name;
    title.textContent = name;
    status.textContent = 'Preview settings saved.';
  });
  preview.querySelector('[data-demo-reset]').addEventListener('click', () => {
    field.value = defaultWorkspace;
    title.textContent = defaultWorkspace;
    notifications.selected = true;
    digest.checked = true;
    chips.forEach((chip, index) => { chip.selected = index === 0; });
    status.textContent = 'Preview settings reset.';
  });
}

const paletteChoices = [
  ['#6750A4', 'Violet'], ['#2464AA', 'Ocean'], ['#087E73', 'Lagoon'],
  ['#526B31', 'Olive'], ['#B44F36', 'Clay'], ['#9F4270', 'Berry'],
];

const roleSwatches = () => colorRoles.map(([label, role, foreground]) => {
  const token = `--md-sys-color-${role}`;
  const onToken = `--md-sys-color-${foreground}`;
  return `<button type="button" class="inline-theme-role" data-color-token="${token}" data-foreground="${onToken}" aria-label="Copy ${token}" title="Copy ${token}">
    <span>${label}</span><code></code>
  </button>`;
}).join('');

function focusedMarkup(topic) {
  const presets = paletteChoices.map(([hex, name]) =>
    `<awc-segmented-button value="${hex}" label="${name}" no-checkmark></awc-segmented-button>`).join('');
  const header = (eyebrow, title, copy, control = '') => `<header class="inline-theme-header">
    <div><span class="inline-theme-eyebrow">${eyebrow}</span><h2>${title}</h2><p>${copy}</p></div>${control}
  </header>`;
  const modeSet = `<awc-segmented-button-set data-theme-mode-set aria-label="Preview color scheme" density="-2">
    <awc-segmented-button value="light" label="Light" no-checkmark selected></awc-segmented-button>
    <awc-segmented-button value="dark" label="Dark" no-checkmark></awc-segmented-button>
  </awc-segmented-button-set>`;
  let body = '';

  if (topic === 'theming-overview') body = `${header('Theme system', 'A palette that works together', 'Start with one seed. Compare the colors AWC uses for actions, surfaces, and text.', `<awc-segmented-button-set data-palette-choice aria-label="Palette seed" density="-2">${presets}</awc-segmented-button-set>`)}
    <div class="inline-theme-overview-grid">
      <awc-card variant="filled" full-width data-theme-preview>
        <span class="inline-theme-eyebrow">Live preview</span><h3>Workspace overview</h3>
        <p>One palette, shared across actions, surfaces, and status.</p>
        <div class="inline-theme-preview-actions"><awc-button variant="filled">Create project</awc-button><awc-button variant="tonal">View activity</awc-button></div>
        <awc-progress-indicator value="68" label="Project completion"></awc-progress-indicator>
      </awc-card>
      <div class="inline-theme-role-grid" aria-label="Key color roles">${roleSwatches()}</div>
    </div>`;
  else if (topic === 'theming-custom-theme') body = `${header('Apply a brand', 'Make the palette yours', 'Choose a starting point, then copy the generated theme into your app.', `<awc-segmented-button-set data-brand-choice aria-label="Brand palette" density="-2">${presets}</awc-segmented-button-set>`)}
    <div class="inline-theme-brand-grid">
      <awc-card variant="outlined" full-width data-theme-preview><span class="inline-theme-eyebrow">Brand preview</span><h3>Northstar workspace</h3><p>Actions, chips, and surfaces inherit the same semantic roles.</p><div class="inline-theme-preview-actions"><awc-button variant="filled" icon="arrow_forward">Continue</awc-button><awc-chip variant="assist" label="On track"></awc-chip></div></awc-card>
      <div class="inline-theme-brand-export"><div class="inline-theme-export-toolbar"><strong>theme.css</strong><div><awc-button variant="filled" size="sm" data-theme-apply>Apply to Laboratory</awc-button><awc-button variant="tonal" size="sm" icon="content_copy" data-theme-copy>Copy CSS</awc-button></div></div><pre tabindex="0"><code data-theme-export></code></pre></div>
    </div>`;
  else if (topic === 'theming-tokens') body = `${header('Design tokens', 'Explore color roles', 'Semantic variables keep component colors consistent. Select a swatch to copy its token.', modeSet)}
    <div class="inline-theme-role-grid inline-theme-role-grid--tokens" aria-label="Color role tokens">${roleSwatches()}</div>
    <awc-card variant="outlined" full-width data-theme-preview><span class="inline-theme-eyebrow">Token in context</span><div class="inline-theme-preview-actions"><awc-button variant="filled">Primary action</awc-button><awc-button variant="outlined">Secondary action</awc-button><awc-chip variant="assist" label="Status"></awc-chip></div></awc-card>`;
  else if (topic === 'theming-dark-mode') body = `${header('Color schemes', 'Check both modes together', 'Compare the same settings in both schemes. Choose which one to use in the other previews.', modeSet)}
    <div class="inline-theme-mode-grid">
      ${['light','dark'].map(mode => `<awc-card variant="filled" full-width data-theme-preview data-preview-mode="${mode}"><span class="inline-theme-eyebrow">${mode === 'light' ? 'Light scheme' : 'Dark scheme'}</span><h3>Account settings</h3><p>Surface, text, and controls stay paired.</p><div class="inline-theme-preview-actions"><awc-button variant="filled">Save changes</awc-button><awc-switch ${mode === 'dark' ? 'selected' : ''} aria-label="${mode} mode notifications"></awc-switch></div></awc-card>`).join('')}
    </div>`;
  else if (topic === 'theming-typography') body = `${header('Typography', 'A clear type scale', 'Use named roles to keep hierarchy consistent from page titles to control labels.', modeSet)}
    <awc-card variant="outlined" full-width class="inline-theme-type-sample" data-theme-preview>
      <awc-text-field data-type-copy label="Sample body text" value="Keep teams aligned with clear, readable updates." density="-2"></awc-text-field>
      ${[['display-small','Your workspace'],['headline-small','Projects'],['title-medium','Design system refresh'],['body-large','Keep teams aligned with clear, readable updates.','data-type-sample-body'],['label-large','VIEW PROJECT']].map(([role, copy, attr = '']) => `<div class="inline-theme-type-row"><code>${role}</code><span ${attr} style="font:var(--md-sys-typescale-${role}-font);letter-spacing:var(--md-sys-typescale-${role}-letter-spacing)">${copy}</span></div>`).join('')}
    </awc-card>`;
  else if (topic === 'theming-customization') body = `${header('Component styles', 'Tune one component', 'Use a documented component variable to create a local style while the rest follows the shared theme.', modeSet)}
    <div class="inline-theme-custom-grid">
      <awc-card variant="outlined" full-width data-theme-preview><span class="inline-theme-eyebrow">Component preview</span><h3>Export report</h3><p>Local styling only changes this action.</p><div class="inline-theme-preview-actions"><awc-button variant="filled" data-custom-button>Archive report</awc-button><awc-button variant="filled">Share report</awc-button></div><awc-select data-style-role label="Local button color" value="tertiary" density="-2"><awc-select-option value="primary">Primary</awc-select-option><awc-select-option value="secondary">Secondary</awc-select-option><awc-select-option value="tertiary">Tertiary</awc-select-option></awc-select><awc-segmented-button-set data-style-density aria-label="Button density" density="-2"><awc-segmented-button value="0" label="Comfortable" no-checkmark selected></awc-segmented-button><awc-segmented-button value="-2" label="Compact" no-checkmark></awc-segmented-button></awc-segmented-button-set></awc-card>
      <div class="inline-theme-brand-export"><div class="inline-theme-export-toolbar"><span class="inline-theme-eyebrow">Local override</span><awc-button size="sm" variant="tonal" data-copy-style icon="content_copy">Copy example</awc-button></div><pre tabindex="0"><code data-style-code></code></pre></div>
    </div>`;
  return `<div class="inline-theme"><section class="inline-theme-editor inline-theme-focused" data-topic="${topic}">${body}<span class="inline-theme-status" data-theme-status role="status"></span></section></div>`;
}

function markup(topic = 'theme-generator') {
  if (topic !== 'theme-generator') return focusedMarkup(topic);
  return `<div class="inline-theme">
    <section class="inline-theme-editor" aria-label="Theme editor">
      <header class="inline-theme-header">
        <h2>Theme editor</h2>
        <awc-segmented-button-set class="inline-theme-mode" aria-label="Color scheme" density="-2">
          <awc-segmented-button value="light" label="Light" no-checkmark selected></awc-segmented-button>
          <awc-segmented-button value="dark" label="Dark" no-checkmark></awc-segmented-button>
        </awc-segmented-button-set>
      </header>
      <div class="inline-theme-workbench">
        <div class="inline-theme-controls">
          <h3>Seed colors</h3>
          ${seedControl(...seeds[0])}
          <div class="inline-theme-presets" role="group" aria-label="Primary seed presets">
            ${presets.map(([hex, name]) => `<button type="button" style="--preset:${hex}" data-preset="${hex}" title="${name} ${hex}" aria-label="${name} preset ${hex}" aria-pressed="false"></button>`).join('')}
          </div>
          ${seeds.slice(1).map(([role, label]) => seedControl(role, label)).join('')}
          <label class="inline-theme-contrast">
            <span>Contrast <output></output></span>
            <input type="range" min="-1" max="1" step="0.05" value="0">
          </label>
        </div>
        <div class="inline-theme-showcase" aria-label="Live component preview">
          <h3>Live preview</h3>
          ${previewMarkup()}
        </div>
      </div>
      <div class="inline-theme-palette">
        <h3>Color tokens</h3>
        <div class="inline-theme-swatches">
          ${colorRoles.map(([label, role, foreground]) => {
            const token = `--md-sys-color-${role}`;
            return `<button type="button" data-color-token="${token}" style="background:var(${token});color:var(--md-sys-color-${foreground})" aria-label="Copy ${token}" title="Copy ${token}">
              <span>${label}</span><code></code>
            </button>`;
          }).join('')}
        </div>
      </div>
      <footer class="inline-theme-footer">
        <awc-button variant="text" size="sm" icon="restart_alt" data-theme-reset>Reset theme</awc-button>
        <awc-button variant="filled" size="sm" data-theme-apply>Apply to Laboratory</awc-button>
      </footer>
      <span class="inline-theme-status" data-theme-status role="status"></span>
      <details class="inline-theme-export">
        <summary>Export theme</summary>
        <div class="inline-theme-export-toolbar">
          <div class="inline-theme-segments" role="group" aria-label="Export language">
            ${buttonModes('data-theme-format', [['css', 'CSS'], ['javascript', 'JavaScript']])}
          </div>
          <awc-button variant="tonal" size="sm" icon="content_copy" data-theme-copy>Copy CSS</awc-button>
        </div>
        <pre tabindex="0"><code></code></pre>
      </details>
    </section>
  </div>`;
}

export function createInlineTheme({ onApply, copyText }) {
  let result;
  let format = 'css';
  let styleRole = 'tertiary';
  let styleDensity = '0';

  function mount(container, topic = 'theme-generator') {
    result ??= computeStudioTheme(loadStudioTheme());
    container.innerHTML = markup(topic);
    const root = container.firstElementChild;
    const find = selector => root.querySelector(selector);
    const all = selector => Array.from(root.querySelectorAll(selector));
    const showcase = find('.inline-theme-showcase');
    const swatches = find('.inline-theme-swatches');
    const contrast = find('input[type="range"]');
    const pickerRows = all('[data-seed]').map(row => ({
      role: row.dataset.seed,
      picker: row.querySelector('awc-color-picker'),
      trigger: row.querySelector('[slot="trigger"]'),
      dot: row.querySelector('.inline-theme-seed-dot'),
      hex: row.querySelector('.inline-theme-hex'),
      auto: row.querySelector('awc-switch'),
    }));
    const apply = find('[data-theme-apply]');
    const status = find('[data-theme-status]');
    const exportPanel = find('.inline-theme-export');
    const exportCopy = find('[data-theme-copy]');

    function paintExport() {
      for (const button of all('[data-theme-format]')) {
        button.setAttribute('aria-pressed', String(button.dataset.themeFormat === format));
      }
      const source = themeExportSource(result, format);
      exportPanel.querySelector('pre code').textContent = source.code;
      exportCopy.textContent = source.label;
      exportCopy.setAttribute('aria-label', `Copy ${source.filename}`);
    }

    function paint() {
      const { config, swatches: values, tokens } = result;
      for (const { role, picker, trigger, dot, hex, auto } of pickerRows) {
        const seed = config[`${role}Hex`];
        const value = seed || values[role];
        if (picker.value !== value) picker.value = value;
        trigger.setAttribute('aria-label', `Choose ${role} seed color, ${value}`);
        dot.style.backgroundColor = value;
        hex.textContent = value;
        if (auto) {
          auto.selected = !seed;
          picker.disabled = !seed;
          trigger.disabled = !seed;
          if (!seed) picker.open = false;
        }
      }
      for (const button of all('[data-preset]')) {
        button.setAttribute('aria-pressed', String(button.dataset.preset === config.primaryHex));
      }
      const level = config.contrastLevel;
      if (contrast) {
        contrast.value = String(level);
        contrast.setAttribute('aria-valuetext', level === 0 ? 'Standard contrast' : String(level));
        find('.inline-theme-contrast output').textContent = level > 0 ? `+${level}` : String(level);
      }
      for (const button of all('.inline-theme-mode awc-segmented-button, [data-theme-mode-set] awc-segmented-button')) {
        button.selected = (button.value || button.getAttribute('value')) === config.mode;
      }
      for (const button of all('[data-palette-choice] awc-segmented-button, [data-brand-choice] awc-segmented-button')) {
        button.selected = (button.value || button.getAttribute('value')) === config.primaryHex;
      }
      for (const element of [showcase, swatches, ...all('[data-theme-preview]:not([data-preview-mode])')].filter(Boolean)) {
        element.dataset.theme = config.mode;
        element.style.colorScheme = config.mode;
        for (const [token, value] of Object.entries(tokens[config.mode])) element.style.setProperty(token, value);
      }
      for (const element of all('[data-preview-mode]')) {
        const mode = element.dataset.previewMode;
        element.toggleAttribute('data-current-scheme', mode === config.mode);
        element.dataset.theme = mode;
        element.style.colorScheme = mode;
        for (const [token, value] of Object.entries(tokens[mode])) element.style.setProperty(token, value);
      }
      for (const button of all('[data-color-token]')) {
        const mode = button.dataset.mode || config.mode;
        const value = tokens[mode][button.dataset.colorToken];
        button.style.backgroundColor = value;
        if (button.dataset.foreground) button.style.color = tokens[mode][button.dataset.foreground];
        button.querySelector('code').textContent = value;
      }
      const brandExport = find('[data-theme-export]');
      if (brandExport) brandExport.textContent = themeExportSource(result, 'css').code;
      const styleButton = find('[data-custom-button]');
      if (styleButton) {
        const rolePicker = find('[data-style-role]');
        if (rolePicker && rolePicker.value !== styleRole) rolePicker.value = styleRole;
        for (const segment of all('[data-style-density] awc-segmented-button')) {
          segment.selected = (segment.value || segment.getAttribute('value')) === styleDensity;
        }
        styleButton.style.setProperty('--md-button-container-color', `var(--md-sys-color-${styleRole})`);
        styleButton.style.setProperty('--md-button-label-color', `var(--md-sys-color-on-${styleRole})`);
        styleButton.density = Number(styleDensity);
        const code = find('[data-style-code]');
        if (code) code.textContent = `<awc-button class="archive" variant="filled" density="${styleDensity}">Archive report</awc-button>\n\n<style>\n  awc-button.archive {\n    --md-button-container-color: var(--md-sys-color-${styleRole});\n    --md-button-label-color: var(--md-sys-color-on-${styleRole});\n  }\n</style>`;
      }
      if (exportPanel?.open) paintExport();
    }

    function change(patch) {
      try {
        result = computeStudioTheme({ ...result.config, ...patch });
        if (status) status.textContent = '';
        paint();
      } catch (error) {
        if (status) status.textContent = error.message;
      }
    }

    for (const { role, picker, auto } of pickerRows) {
      const seedKey = `${role}Hex`;
      const update = event => {
        if (event.target === picker && event.detail?.value) change({ [seedKey]: event.detail.value });
      };
      picker.addEventListener('mdInput', update);
      picker.addEventListener('mdChange', update);
      picker.addEventListener('mdOpenChange', event => {
        if (event.target !== picker || !event.detail.open) return;
        for (const other of pickerRows) {
          if (other.picker !== picker) other.picker.open = false;
        }
      });
      auto?.addEventListener('mdChange', event => {
        if (event.target === auto) change({ [seedKey]: event.detail.selected ? null : result.swatches[role] });
      });
    }
    contrast?.addEventListener('input', () => change({ contrastLevel: Number(contrast.value) }));
    for (const set of all('.inline-theme-mode, [data-theme-mode-set]')) set.addEventListener('mdChange', event => {
      if (event.target !== set) return;
      const mode = event.detail?.[0];
      if (mode === 'light' || mode === 'dark') change({ mode });
    });
    for (const set of all('[data-palette-choice], [data-brand-choice]')) set.addEventListener('mdChange', event => {
      if (event.target !== set) return;
      const primaryHex = event.detail?.[0];
      if (paletteChoices.some(([hex]) => hex === primaryHex)) change({ primaryHex, secondaryHex: null, tertiaryHex: null });
    });
    find('[data-style-role]')?.addEventListener('mdChange', event => {
      if (event.target !== find('[data-style-role]') || !['primary','secondary','tertiary'].includes(event.detail)) return;
      styleRole = event.detail;
      paint();
    });
    find('[data-style-density]')?.addEventListener('mdChange', event => {
      if (event.target !== find('[data-style-density]') || !['0','-2'].includes(event.detail?.[0])) return;
      styleDensity = event.detail[0];
      paint();
    });
    find('[data-type-copy]')?.addEventListener('mdInput', event => {
      if (event.target === find('[data-type-copy]') && typeof event.detail === 'string') {
        const sample = find('[data-type-sample-body]');
        if (sample) sample.textContent = event.detail;
      }
    });
    for (const button of all('[data-preset]')) {
      button.addEventListener('click', () => change({ primaryHex: button.dataset.preset }));
    }
    async function copy(value) {
      try {
        await copyText(value);
        if (status) status.textContent = 'Copied to clipboard.';
      } catch {
        if (status) status.textContent = 'Clipboard unavailable. Select the text to copy it manually.';
      }
    }
    for (const button of all('[data-color-token]')) {
      button.addEventListener('click', () => copy('var(' + button.dataset.colorToken + ')'));
    }
    for (const button of all('[data-theme-format]')) {
      button.addEventListener('click', () => { format = button.dataset.themeFormat; paintExport(); });
    }
    exportPanel?.addEventListener('toggle', () => { if (exportPanel.open) paintExport(); });
    if (exportCopy) exportCopy.addEventListener('click', () => copy(themeExportSource(result, exportPanel ? format : 'css').code));
    find('[data-copy-style]')?.addEventListener('mdClick', () => copy(find('[data-style-code]').textContent));

    find('[data-theme-reset]')?.addEventListener('mdClick', () => {
      change({ ...DEFAULT_STUDIO_THEME, mode: result.config.mode });
      if (status) status.textContent = 'Theme defaults restored.';
    });
    apply?.addEventListener('mdClick', async () => {
      apply.disabled = true;
      try {
        await onApply({ ...result.config });
        if (status) status.textContent = 'Theme applied to the Laboratory.';
      } catch (error) {
        if (status) status.textContent = error.message;
      } finally {
        apply.disabled = false;
      }
    });
    if (showcase) bindPreview(showcase);
    paint();
  }

  return { mount };
}
