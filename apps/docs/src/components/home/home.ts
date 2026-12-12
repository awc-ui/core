import { initPlayground } from './playground';

export function initHome(page: HTMLElement) {
  const get = <T extends HTMLElement = HTMLElement>(query: string) => page.querySelector<T>(query)!;
  const menu = get('.mobile-menu');
  const nav = get('.compact-nav');
  function setMenu(open: boolean) {
    menu.setAttribute('aria-expanded', String(open));
    nav.hidden = !open;
  }
  menu.addEventListener('click', () => setMenu(nav.hidden));
  document.addEventListener('click', (event) => {
    if (!menu.contains(event.target as Node)) setMenu(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !nav.hidden) {
      setMenu(false);
      menu.focus();
    }
  });
  // The anchors can be reached by scrolling, opening a deep link, or using the menu.
  const links = Array.from(page.querySelectorAll<HTMLElement>('.home-header [data-section]'));
  const sections = Array.from(page.querySelectorAll('main section[id]'));
  let current = '';
  let scheduled = false;
  function updateSection() {
    scheduled = false;
    const edge = Math.max(90, Math.min(200, window.innerHeight * .25));
    const section = sections.findLast(item => item.getBoundingClientRect().top <= edge);
    const id = section?.id ?? '';
    if (id === current) return;
    current = id;
    for (const link of links) {
      const active = link.dataset.section === current;
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
      link.setAttribute('variant', active ? 'tonal' : 'text');
    }
  }
  function scheduleUpdate() {
    if (!scheduled) requestAnimationFrame(updateSection);
    scheduled = true;
  }
  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  window.addEventListener('pageshow', scheduleUpdate);
  new ResizeObserver(scheduleUpdate).observe(get('main'));
  updateSection();

  initPlayground(page);

  const notice = get('.copy-notice');
  let timer: number;
  page.querySelectorAll<HTMLElement>('[data-copy],[data-copy-code]').forEach(button => {
    button.addEventListener('click', async () => {
      const text = button.dataset.copy ?? get('.language:not([hidden]) code').textContent!;
      window.clearTimeout(timer);
      page.querySelector('.copied')?.classList.remove('copied');
      try {
        await navigator.clipboard.writeText(text);
        button.classList.add('copied');
        notice.textContent = 'Copied to clipboard';
      } catch {
        notice.textContent = 'Copy unavailable. Select the text to copy it manually.';
      }
      timer = window.setTimeout(() => {
        button.classList.remove('copied');
        notice.textContent = '';
      }, 2200);
    });
  });
}
