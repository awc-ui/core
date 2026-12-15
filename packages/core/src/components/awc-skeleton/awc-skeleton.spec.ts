import { Build } from '@stencil/core';
import { newSpecPage } from '@stencil/core/testing';
import { MdSkeleton } from './awc-skeleton';

describe('awc-skeleton', () => {
  it('renders text lines by default and exposes a busy status', async () => {
    const page = await newSpecPage({
      components: [MdSkeleton],
      html: `<awc-skeleton lines="3"></awc-skeleton>`,
    });
    const host = page.root!;
    expect(host).toHaveClass('md-skeleton--text');
    expect(host.getAttribute('role')).toBe('status');
    expect(host.getAttribute('aria-busy')).toBe('true');
    expect(host.shadowRoot!.querySelectorAll('.md-skeleton__line')).toHaveLength(3);
    // The last of multiple lines is tapered.
    expect(host.shadowRoot!.querySelector('.md-skeleton__line--tapered')).toBeTruthy();
  });

  it('renders a single shape for non-text variants', async () => {
    const page = await newSpecPage({
      components: [MdSkeleton],
      html: `<awc-skeleton variant="rounded"></awc-skeleton>`,
    });
    const host = page.root!;
    expect(host).toHaveClass('md-skeleton--rounded');
    expect(host.shadowRoot!.querySelector('.md-skeleton__shape')).toBeTruthy();
    expect(host.shadowRoot!.querySelectorAll('.md-skeleton__line')).toHaveLength(0);
  });

  it('reflects full-width / full-height so the responsive CSS applies', async () => {
    const page = await newSpecPage({
      components: [MdSkeleton],
      html: `<awc-skeleton variant="rectangular" full-width full-height></awc-skeleton>`,
    });
    const host = page.root!;
    expect(host.hasAttribute('full-width')).toBe(true);
    expect(host.hasAttribute('full-height')).toBe(true);
  });

  it('can opt out of the busy-state announcement and hides from AT', async () => {
    const page = await newSpecPage({
      components: [MdSkeleton],
      html: `<awc-skeleton announce="false"></awc-skeleton>`,
    });
    const host = page.root!;
    expect(host.getAttribute('role')).toBeNull();
    expect(host.getAttribute('aria-busy')).toBeNull();
    // Decorative skeleton is removed from the a11y tree.
    expect(host.getAttribute('aria-hidden')).toBe('true');
  });

  it('uses a custom accessible label when announcing', async () => {
    const page = await newSpecPage({
      components: [MdSkeleton],
      html: `<awc-skeleton aria-label="Loading profile"></awc-skeleton>`,
    });
    expect(page.root!.getAttribute('aria-label')).toBe('Loading profile');
  });

  it.each([
    ['0', 1],
    ['-3', 1],
    ['1', 1],
    ['4', 4],
  ])('coerces lines="%s" to %i rendered line(s)', async (lines, expected) => {
    const page = await newSpecPage({
      components: [MdSkeleton],
      html: `<awc-skeleton lines="${lines}"></awc-skeleton>`,
    });
    expect(page.root!.shadowRoot!.querySelectorAll('.md-skeleton__line')).toHaveLength(expected);
  });

  it('applies width / height as the sizing custom properties', async () => {
    const page = await newSpecPage({
      components: [MdSkeleton],
      html: `<awc-skeleton variant="rectangular" width="240px" height="80px"></awc-skeleton>`,
    });
    const style = page.root!.getAttribute('style') || '';
    expect(style).toContain('--_w: 240px');
    expect(style).toContain('--_h: 80px');
  });

  it('reflects the animation as a host class', async () => {
    const page = await newSpecPage({
      components: [MdSkeleton],
      html: `<awc-skeleton animation="wave"></awc-skeleton>`,
    });
    expect(page.root!).toHaveClass('md-skeleton--anim-wave');
  });
});


describe('skeleton initial entrance continuity', () => {
  afterEach(() => { jest.restoreAllMocks(); });

  it.each(['pulse', 'wave'])('retains the visible SSR snapshot while keeping ambient %s available', async animation => {
    jest.replaceProperty(Build, 'isServer', true);
    const ssr = await newSpecPage({ components: [MdSkeleton], hydrateServerSide: true,
      html: `<awc-skeleton animation="${animation}" lines="2"></awc-skeleton>` });
    expect(ssr.root).toHaveClass('md-skeleton--prerendered');
    expect(ssr.root).toHaveClass(`md-skeleton--anim-${animation}`);
    const html = ssr.body.innerHTML;
    jest.replaceProperty(Build, 'isServer', false);
    const page = await newSpecPage({ components: [MdSkeleton], hydrateClientSide: true, html });
    expect(page.root).toHaveClass('md-skeleton--prerendered');
    expect(page.root).toHaveClass(`md-skeleton--anim-${animation}`);
    page.root!.animation = 'none';
    await page.waitForChanges();
    expect(page.root).toHaveClass('md-skeleton--anim-none');
    page.root!.animation = animation;
    await page.waitForChanges();
    expect(page.root).toHaveClass(`md-skeleton--anim-${animation}`);
    expect(page.root).toHaveClass('md-skeleton--prerendered');
    expect(page.root!.shadowRoot!.querySelectorAll('[part~="line"]')).toHaveLength(2);
  });

  it('keeps the existing bloom policy for fresh client-created skeletons', async () => {
    jest.replaceProperty(Build, 'isServer', false);
    const page = await newSpecPage({ components: [MdSkeleton], html: '<awc-skeleton></awc-skeleton>' });
    expect(page.root).not.toHaveClass('md-skeleton--prerendered');
    expect(page.root).toHaveClass('md-skeleton--anim-pulse');
  });
});


it('reconnects reduced-motion changes while preserving the visible SSR snapshot', async () => {
  const page = await newSpecPage({ components: [MdSkeleton], html: '' });
  const original = Object.getOwnPropertyDescriptor(page.win, 'matchMedia');
  const listeners = new Set<(event: { matches: boolean }) => void>();
  const media = {
    matches: false,
    addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: (event: { matches: boolean }) => void) => listeners.delete(listener),
  };
  Object.defineProperty(page.win, 'matchMedia', { configurable: true, value: () => media });
  try {
    await page.setContent('<awc-skeleton class="md-skeleton--prerendered" animation="wave"></awc-skeleton>');
    const root = page.root!;
    expect(listeners.size).toBe(1);
    expect(root).toHaveClass('md-skeleton--anim-wave');
    root.remove();
    await page.waitForChanges();
    expect(listeners.size).toBe(0);
    media.matches = true;
    page.body.appendChild(root);
    await page.waitForChanges();
    expect(listeners.size).toBe(1);
    expect(root).toHaveClass('md-skeleton--anim-none');
    expect(root).toHaveClass('md-skeleton--prerendered');
    media.matches = false;
    for (const listener of listeners) listener({ matches: false });
    await page.waitForChanges();
    expect(root).toHaveClass('md-skeleton--anim-wave');
    root.remove();
    expect(listeners.size).toBe(0);
  } finally {
    if (original) Object.defineProperty(page.win, 'matchMedia', original);
    else delete (page.win as any).matchMedia;
  }
});
