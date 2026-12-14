type Select = HTMLElement & { value: string };
type MenuItem = HTMLElement & { selected: boolean };
type Menu = HTMLElement & { show: () => Promise<void> };
type Sample = {
  tag: string;
  html: string;
  properties: Record<string, unknown>;
  mode: string;
  source: Record<string, string>;
};

export function laboratoryExampleURL(base: URL, tag: string, technology: string) {
  const url = new URL(base.href);
  url.hash = tag;
  url.searchParams.set('technology', technology);
  // The chosen technology controls Usage, while the preview always runs on the web.
  url.searchParams.delete('platform');
  return url.href;
}

export function initPlayground(page: HTMLElement) {
  const section = page.querySelector<HTMLElement>('#laboratory')!;
  const get = <T extends HTMLElement = HTMLElement>(query: string) => section.querySelector<T>(query)!;
  const component = get<Select>('[data-component-picker]');
  const technology = get<HTMLElement>('[data-platform-picker]');
  const platformMenu = get<Menu>('[data-platform-menu]');
  const panels = Array.from(section.querySelectorAll<HTMLElement>('[data-language]'));
  const preview = get('[data-preview]');
  const variants = get('[data-variants]');
  const status = get('.sample-message');
  const output = get('output');
  const initial: Sample = {
    tag: 'awc-button', html: preview.innerHTML, properties: {}, mode: '',
    source: Object.fromEntries(panels.map(panel => [
      panel.dataset.language!, panel.querySelector('.source')!.innerHTML,
    ])),
  };
  let current = initial;
  let request: AbortController | undefined;
  let clicks = 0;
  let variant = 'filled';
  let language = 'html';
  const laboratory = new URL(section.dataset.laboratory || '/laboratory/', location.href);

  function updateLaboratoryLinks() {
    const href = laboratoryExampleURL(laboratory, current.tag, language);
    const tagLink = get('[data-reference]');
    tagLink.setAttribute('href', href);
    tagLink.setAttribute('aria-label', `Open ${current.tag} in Laboratory`);
    get('[data-open-lab]').setAttribute('href', href);
  }

  function changeLanguage(id: string) {
    language = id;
    updateLaboratoryLinks();
    // The preview is independent. A language change cannot reset its controls.
    panels.forEach(panel => panel.hidden = panel.dataset.language !== id);
    section.querySelectorAll<HTMLElement>('[data-language-icon]').forEach(icon => {
      icon.hidden = icon.dataset.languageIcon !== id;
    });
    section.querySelectorAll<HTMLElement>('[data-platform-label]').forEach(label => {
      label.hidden = label.dataset.platformLabel !== id;
    });
    const activeLabel = section.querySelector<HTMLElement>(`[data-platform-label="${CSS.escape(id)}"]`)?.textContent?.trim() ?? id;
    technology.setAttribute('aria-label', `Technology: ${activeLabel}`);
    section.querySelectorAll<MenuItem>('[data-platform-option]').forEach(item => {
      item.selected = item.dataset.platformOption === id;
    });
  }
  page.querySelectorAll<HTMLElement>('[data-platform-link]').forEach(link => {
    link.addEventListener('click', () => changeLanguage(link.dataset.platformLink!));
  });
  technology.addEventListener('mdClick', () => { void platformMenu.show(); });
  platformMenu.addEventListener('mdClick', event => {
    const option = (event as Event).composedPath().find((node): node is HTMLElement =>
      node instanceof HTMLElement && node.hasAttribute('data-platform-option'),
    );
    if (option?.dataset.platformOption) changeLanguage(option.dataset.platformOption);
  });

  function showButtonVariant() {
    get('[data-sample]').setAttribute('variant', variant);
    for (const token of section.querySelectorAll<HTMLElement>('.source .line > span')) {
      // Preserve Swift, Kotlin and Razor enum casing when replacing a Shiki token.
      token.textContent = token.textContent!.replace(/filled|tonal|outlined/gi, match =>
        match === match.toUpperCase() ? variant.toUpperCase() :
        match[0] === match[0].toUpperCase() ? variant[0].toUpperCase() + variant.slice(1) : variant
      );
    }
  }
  variants.addEventListener('mdChange', event => {
    const [value] = (event as CustomEvent<string[]>).detail;
    if (!value) return;
    variant = value;
    showButtonVariant();
  });

  function mount() {
    clicks = 0;
    output.textContent = '';
    preview.classList.toggle('wide', current.mode === 'wide');
    // Only the site's own build-generated, reviewed recipes are mounted.
    // Code examples are highlighted separately and never executed.
    const template = document.createElement('template');
    template.innerHTML = current.html;
    preview.replaceChildren(template.content);
    const target = get('[data-preview] ' + current.tag);
    Object.assign(target, current.properties);
    if (current === initial) showButtonVariant();
    for (const trigger of preview.querySelectorAll<HTMLElement>('[data-awc-action]')) {
      const overlay = preview.querySelector<HTMLElement & {open: boolean}>('#' + CSS.escape(trigger.dataset.awcTarget!));
      if (!overlay) continue;
      trigger.addEventListener('click', () => {
        const action = trigger.dataset.awcAction;
        overlay.open = action === 'toggle' ? !overlay.open : action === 'open';
      });
    }
  }
  preview.addEventListener('click', () => {
    if (current !== initial) return;
    clicks++;
    output.textContent = clicks === 1 ? '1 click' : `${clicks} clicks`;
  });
  get('[data-reset]').addEventListener('click', mount);

  async function changeComponent(tag: string) {
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    status.textContent = '';
    section.setAttribute('aria-busy', 'true');
    try {
      let next = initial;
      if (tag !== initial.tag) {
        const response = await fetch(`/component-samples/${encodeURIComponent(tag)}.json`, { signal });
        if (!response.ok) throw new Error('Sample unavailable');
        next = await response.json();
        if (next.tag !== tag) throw new Error('Incorrect sample');
      }
      if (signal.aborted) return;
      current = next;
      get('[data-tag]').textContent = tag;
      updateLaboratoryLinks();
      variants.hidden = current !== initial;
      get('.preview-tools').hidden = current === initial;
      for (const panel of panels) {
        panel.querySelector('.source')!.innerHTML = current.source[panel.dataset.language!];
      }
      mount();
    } catch (error) {
      if (signal.aborted) return;
      component.value = current.tag;
      status.textContent = 'Could not load this example. Select the component again to retry.';
      console.error(error);
    } finally {
      if (!signal.aborted) section.removeAttribute('aria-busy');
    }
  }
  component.addEventListener('mdChange', event => changeComponent((event as CustomEvent<string>).detail));
}
