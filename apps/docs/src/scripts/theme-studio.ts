import {
  applyThemeStylesheet, computeTheme, DEFAULT_SEED_COLORS, generateCss,
  type RoleKey,
} from '@awc-ui/theme';

const storageKey = 'awc-component-studio-theme-v1';
const seedRoles = ['primary', 'secondary', 'tertiary'] as const;
type Mode = 'dark' | 'light';
type Preference = {
  version: 1;
  primaryHex: string;
  secondaryHex: string | null;
  tertiaryHex: string | null;
  contrastLevel: number;
  mode: Mode;
};
const defaults: Preference = {
  version: 1, primaryHex: DEFAULT_SEED_COLORS.primary, secondaryHex: null,
  tertiaryHex: null, contrastLevel: 0, mode: 'dark',
};

function normalizeHex(value: unknown) {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value.toUpperCase() : null;
}

function readPalette(mode: Mode): Preference {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (saved?.version === 1) return {
      version: 1,
      primaryHex: normalizeHex(saved.primaryHex) ?? defaults.primaryHex,
      secondaryHex: normalizeHex(saved.secondaryHex),
      tertiaryHex: normalizeHex(saved.tertiaryHex),
      contrastLevel: Number.isFinite(saved.contrastLevel) ? Math.min(1, Math.max(-1, saved.contrastLevel)) : 0,
      mode: saved.mode === 'light' || saved.mode === 'dark' ? saved.mode : mode,
    };
  } catch { /* Storage is optional. */ }
  return { ...defaults, mode };
}

function compute(config: Preference) {
  return computeTheme({
    primaryHex: config.primaryHex,
    secondaryHex: config.secondaryHex ?? undefined,
    tertiaryHex: config.tertiaryHex ?? undefined,
    contrastLevel: config.contrastLevel,
  });
}

// localStorage is origin-specific. Carry only the public palette on links to a
// separately hosted Laboratory, preserving its section, technology and sample.
function updateLaboratoryLinks(config: Preference) {
  const base = document.querySelector<HTMLElement>('#laboratory')?.dataset.laboratory;
  if (!base || new URL(base, location.href).origin === location.origin) return;
  for (const link of document.querySelectorAll('.awc-home [href]')) {
    const href = link.getAttribute('href');
    if (!href?.startsWith(base)) continue;
    const url = new URL(href, location.href);
    url.searchParams.set('awcTheme', JSON.stringify(config));
    link.setAttribute('href', url.href);
  }
}

export function initThemeStudio(sheet: HTMLElement) {
  const root = document.documentElement;
  const get = <T extends HTMLElement = HTMLElement>(query: string) => sheet.querySelector<T>(query)!;
  const mode = () => root.dataset.theme === 'light' ? 'light' : 'dark';
  let config = readPalette(mode());
  let palette = compute(config);
  const contrast = get('[data-studio-contrast]');
  const status = get('[data-studio-status]');
  const toggles = document.querySelectorAll<HTMLElement>('.home-header .theme-button, [data-studio-mode]');

  function render() {
    root.dataset.theme = config.mode;
    root.style.colorScheme = config.mode;
    applyThemeStylesheet(palette, 'awc-studio-palette');
    for (const button of toggles) {
      button.title = config.mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
    }
    for (const button of sheet.querySelectorAll<HTMLElement>('[data-seed]')) {
      button.setAttribute('aria-pressed', String(button.dataset.seed === config.primaryHex));
    }
    for (const role of seedRoles) {
      const field = get(`[data-role="${role}"]`);
      const trigger = field.querySelector('awc-button')!;
      const seed = config[`${role}Hex`];
      const hex = seed ?? palette.roles.light[role];
      field.setAttribute('value', hex);
      trigger.querySelector<HTMLElement>('.seed-swatch')!.style.backgroundColor = hex;
      trigger.querySelector('.seed-value')!.textContent = hex;
      trigger.setAttribute('aria-label', `Choose ${role} seed color, ${hex}`);
      if (role !== 'primary') {
        get(`[data-auto="${role}"]`).toggleAttribute('selected', !seed);
        field.toggleAttribute('disabled', !seed);
        trigger.toggleAttribute('disabled', !seed);
      }
    }
    contrast.setAttribute('value', String(config.contrastLevel));
    for (const code of sheet.querySelectorAll<HTMLElement>('[data-tone]')) {
      const hex = palette.roles[config.mode][code.dataset.tone as RoleKey];
      code.textContent = hex;
      code.parentElement!.querySelector<HTMLElement>('.role-tone')!.style.backgroundColor = hex;
    }
  }

  function change(patch: Partial<Preference>, commit = true) {
    config = { ...config, ...patch };
    if (Object.keys(patch).some(key => key !== 'mode')) palette = compute(config);
    render();
    status.textContent = '';
    if (!commit) return;
    updateLaboratoryLinks(config);
    try {
      localStorage.setItem(storageKey, JSON.stringify(config));
      if (patch.mode && !document.querySelector('starlight-theme-select')) localStorage.setItem('starlight-theme', config.mode);
    } catch { /* The picker still works without persistent storage. */ }
  }

  for (const button of document.querySelectorAll('[data-open-theme]')) {
    button.addEventListener('click', () => sheet.setAttribute('open', ''));
  }
  for (const button of toggles) {
    button.addEventListener('click', () => {
      const next = mode() === 'dark' ? 'light' : 'dark';
      const select = document.querySelector<HTMLSelectElement>('starlight-theme-select select');
      if (select) {
        select.value = next;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      change({ mode: next });
    });
  }
  for (const preset of sheet.querySelectorAll<HTMLElement>('[data-seed]')) {
    preset.addEventListener('click', () => change({ primaryHex: preset.dataset.seed! }));
  }
  for (const role of seedRoles) {
    const field = get(`[data-role="${role}"]`);
    for (const type of ['mdInput', 'mdChange']) {
      field.addEventListener(type, event => {
        if (event.target !== field) return;
        const hex = normalizeHex((event as CustomEvent).detail.value);
        if (hex) change({ [`${role}Hex`]: hex }, type === 'mdChange');
      });
    }
    if (role !== 'primary') get(`[data-auto="${role}"]`).addEventListener('mdChange', event => {
      change({ [`${role}Hex`]: (event as CustomEvent).detail.selected ? null : palette.roles.light[role] });
    });
  }
  contrast.addEventListener('mdChange', event => {
    const value = Number((event as CustomEvent).detail);
    if ([0, .5, 1].includes(value)) change({ contrastLevel: value });
  });
  get('[data-reset-palette]').addEventListener('click', () => change({ ...defaults, mode: mode() }));
  get('[data-studio-copy]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(generateCss(palette));
      status.textContent = 'Light and dark theme CSS copied.';
    } catch { status.textContent = 'Unable to copy. Check clipboard permissions.'; }
  });
  new MutationObserver(() => {
    if (config.mode !== mode()) change({ mode: mode() });
  }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  function sync() {
    const saved = readPalette(mode());
    if (JSON.stringify(saved) === JSON.stringify(config)) return;
    change(saved, false);
    updateLaboratoryLinks(saved);
  }
  window.addEventListener('storage', event => { if (event.key === storageKey) sync(); });
  window.addEventListener('pageshow', event => { if (event.persisted) sync(); });
  render();
  updateLaboratoryLinks(config);
}
