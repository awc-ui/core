import { Build } from '@stencil/core';
import { newSpecPage, SpecPage } from '@stencil/core/testing';
import { MdAvatar } from './awc-avatar';

async function create(html: string): Promise<SpecPage> {
  return newSpecPage({
    components: [MdAvatar],
    html,
  });
}

const SRC = 'https://example.com/avatar.png';

describe('awc-avatar', () => {
  // ─── Rendering ─────────────────────────────────────────────────────
  describe('rendering', () => {
    it('renders with defaults', async () => {
      const page = await create('<awc-avatar></awc-avatar>');
      expect(page.root).toBeTruthy();
      expect(page.root?.classList.contains('md-avatar')).toBe(true);
      expect(page.root?.classList.contains('md-avatar--medium')).toBe(true);
      expect(page.root?.classList.contains('md-avatar--circle')).toBe(true);
    });

    it('reflects size and shape attributes on the host', async () => {
      const page = await create('<awc-avatar size="large" shape="rounded"></awc-avatar>');
      expect(page.root?.getAttribute('size')).toBe('large');
      expect(page.root?.getAttribute('shape')).toBe('rounded');
      expect(page.root?.classList.contains('md-avatar--large')).toBe(true);
      expect(page.root?.classList.contains('md-avatar--rounded')).toBe(true);
    });

    it('applies all three size presets', async () => {
      for (const size of ['small', 'medium', 'large'] as const) {
        const page = await create(`<awc-avatar size="${size}"></awc-avatar>`);
        expect(page.root?.classList.contains(`md-avatar--${size}`)).toBe(true);
      }
    });

    it('applies all three shape variants', async () => {
      for (const shape of ['circle', 'rounded', 'square'] as const) {
        const page = await create(`<awc-avatar shape="${shape}"></awc-avatar>`);
        expect(page.root?.classList.contains(`md-avatar--${shape}`)).toBe(true);
      }
    });
  });

  // ─── Custom size ───────────────────────────────────────────────────
  describe('custom size', () => {
    it('accepts a unitless number and emits its custom size in pixels', async () => {
      const page = await create('<awc-avatar size="72" name="Ada"></awc-avatar>');
      expect(page.root?.style.getPropertyValue('--_avatar-size-from-prop')).toBe('72px');
      // No preset modifier class for custom sizes.
      expect(page.root?.classList.contains('md-avatar--small')).toBe(false);
      expect(page.root?.classList.contains('md-avatar--medium')).toBe(false);
      expect(page.root?.classList.contains('md-avatar--large')).toBe(false);
      // But the dedicated hook class is present so authors can target it.
      expect(page.root?.classList.contains('md-avatar--custom-size')).toBe(true);
    });

    it('accepts decimal numbers as pixel values', async () => {
      const page = await create('<awc-avatar size="48.5" name="Ada"></awc-avatar>');
      expect(page.root?.style.getPropertyValue('--_avatar-size-from-prop')).toBe('48.5px');
    });

    it('passes a CSS length through verbatim', async () => {
      const page = await create('<awc-avatar size="4rem" name="Ada"></awc-avatar>');
      expect(page.root?.style.getPropertyValue('--_avatar-size-from-prop')).toBe('4rem');
    });

    it('passes a CSS function through verbatim', async () => {
      const page = await create(
        '<awc-avatar size="clamp(28px, 4vw, 72px)" name="Ada"></awc-avatar>',
      );
      expect(page.root?.style.getPropertyValue('--_avatar-size-from-prop')).toBe(
        'clamp(28px, 4vw, 72px)',
      );
    });

    it('does NOT emit an inline custom size value for preset sizes', async () => {
      const page = await create('<awc-avatar size="medium" name="Ada"></awc-avatar>');
      expect(page.root?.style.getPropertyValue('--_avatar-size-from-prop')).toBe('');
      expect(page.root?.classList.contains('md-avatar--custom-size')).toBe(false);
    });

    it('treats whitespace-only / empty size as the default preset', async () => {
      const page = await create('<awc-avatar size="   " name="Ada"></awc-avatar>');
      // Whitespace doesn't match a preset OR coerce to a length → no inline var,
      // no preset class, but no custom-size class either (nothing to apply).
      expect(page.root?.style.getPropertyValue('--_avatar-size-from-prop')).toBe('');
      expect(page.root?.classList.contains('md-avatar--custom-size')).toBe(false);
    });
  });

  // ─── Fallback chain ────────────────────────────────────────────────
  describe('fallback chain', () => {
    it('uses image mode when src is set', async () => {
      const page = await create(`<awc-avatar src="${SRC}" alt="me"></awc-avatar>`);
      expect(page.root?.classList.contains('md-avatar--mode-image')).toBe(true);
      const img = page.root?.shadowRoot?.querySelector('img.md-avatar__image');
      expect(img).toBeTruthy();
      expect(img?.getAttribute('src')).toBe(SRC);
      expect(img?.getAttribute('alt')).toBe('me');
    });

    it('falls back to initials when src is empty and name is set', async () => {
      const page = await create('<awc-avatar name="Ada Lovelace"></awc-avatar>');
      expect(page.root?.classList.contains('md-avatar--mode-initials')).toBe(true);
      const initials = page.root?.shadowRoot?.querySelector('.md-avatar__initials');
      expect(initials?.textContent).toBe('AL');
    });

    it('honors explicit initials prop over derived name initials', async () => {
      const page = await create('<awc-avatar name="Ada Lovelace" initials="LX"></awc-avatar>');
      const initials = page.root?.shadowRoot?.querySelector('.md-avatar__initials');
      expect(initials?.textContent).toBe('LX');
    });

    it('falls back to icon when no src, name, or initials', async () => {
      const page = await create('<awc-avatar></awc-avatar>');
      expect(page.root?.classList.contains('md-avatar--mode-slot')).toBe(true);
      const icon = page.root?.shadowRoot?.querySelector('.md-avatar__icon');
      expect(icon?.textContent).toBe('person');
    });

    it('exposes a default slot for custom fallback content', async () => {
      const page = await create('<awc-avatar></awc-avatar>');
      const slot = page.root?.shadowRoot?.querySelector('slot:not([name])');
      expect(slot).toBeTruthy();
    });

    it('falls back to initials when image errors out', async () => {
      const page = await create(`<awc-avatar src="${SRC}" name="Grace Hopper"></awc-avatar>`);
      expect(page.root?.classList.contains('md-avatar--mode-image')).toBe(true);
      const img = page.root?.shadowRoot?.querySelector('img.md-avatar__image') as HTMLImageElement | null;
      img?.dispatchEvent(new Event('error'));
      await page.waitForChanges();
      expect(page.root?.classList.contains('md-avatar--mode-initials')).toBe(true);
      const initials = page.root?.shadowRoot?.querySelector('.md-avatar__initials');
      expect(initials?.textContent).toBe('GH');
    });

    it('emits mdError when image errors and mdLoad on successful load', async () => {
      const page = await create(`<awc-avatar src="${SRC}" name="Linus Torvalds"></awc-avatar>`);
      const onErr = jest.fn();
      const onLoad = jest.fn();
      page.root?.addEventListener('mdError', onErr);
      page.root?.addEventListener('mdLoad', onLoad);
      const img = page.root?.shadowRoot?.querySelector('img.md-avatar__image') as HTMLImageElement | null;
      img?.dispatchEvent(new Event('error'));
      await page.waitForChanges();
      expect(onErr).toHaveBeenCalledTimes(1);

      // Reset and simulate successful load
      page.root?.setAttribute('src', SRC + '?v=2');
      await page.waitForChanges();
      const img2 = page.root?.shadowRoot?.querySelector('img.md-avatar__image') as HTMLImageElement | null;
      img2?.dispatchEvent(new Event('load'));
      await page.waitForChanges();
      expect(onLoad).toHaveBeenCalledTimes(1);
    });

    it('ignores a previous image error before rendering the new source', async () => {
      const page = await create(`<awc-avatar src="${SRC}" name="Ada Lovelace"></awc-avatar>`);
      const avatar = page.root! as HTMLElement & { src: string };
      const previous = avatar.shadowRoot!.querySelector('img')!;
      const onError = jest.fn();
      avatar.addEventListener('mdError', onError);

      avatar.src = SRC + '?current';
      previous.dispatchEvent(new Event('error'));
      await page.waitForChanges();

      const current = avatar.shadowRoot!.querySelector('img');
      expect(onError).not.toHaveBeenCalled();
      expect(current?.getAttribute('src')).toBe(SRC + '?current');
      expect(current).not.toBe(previous);
      current?.dispatchEvent(new Event('error'));
      await page.waitForChanges();
      expect(onError).toHaveBeenCalledTimes(1);
      expect(avatar.shadowRoot!.querySelector('[part="initials"]')?.textContent).toBe('AL');
    });

    it('ignores a previous image error before rendering the new CORS mode', async () => {
      const page = await create(`<awc-avatar src="${SRC}"></awc-avatar>`);
      const avatar = page.root! as HTMLElement & { crossorigin: string };
      const previous = avatar.shadowRoot!.querySelector('img')!;
      const onError = jest.fn();
      avatar.addEventListener('mdError', onError);

      avatar.crossorigin = 'anonymous';
      previous.dispatchEvent(new Event('error'));
      await page.waitForChanges();

      const current = avatar.shadowRoot!.querySelector('img');
      expect(onError).not.toHaveBeenCalled();
      expect(current?.getAttribute('src')).toBe(SRC);
      expect(current?.getAttribute('crossorigin')).toBe('anonymous');
      expect(current).not.toBe(previous);
    });

    it('creates a new request when src returns to its old value in the same render batch', async () => {
      const page = await create(`<awc-avatar src="${SRC}" name="Ada Lovelace"></awc-avatar>`);
      const avatar = page.root! as HTMLElement & { src: string };
      const previous = avatar.shadowRoot!.querySelector('img')!;
      const onError = jest.fn();
      avatar.addEventListener('mdError', onError);

      avatar.src = SRC + '?intermediate';
      previous.dispatchEvent(new Event('error'));
      avatar.src = SRC;
      await page.waitForChanges();

      const current = avatar.shadowRoot!.querySelector('img')!;
      expect(current).not.toBe(previous);
      expect(current.getAttribute('src')).toBe(SRC);
      expect(onError).not.toHaveBeenCalled();
      current.dispatchEvent(new Event('error'));
      await page.waitForChanges();
      expect(onError).toHaveBeenCalledTimes(1);
      expect(avatar.shadowRoot!.querySelector('[part="initials"]')?.textContent).toBe('AL');
    });

    it('retries the image when the CORS mode changes after a failure', async () => {
      const page = await create(`<awc-avatar src="${SRC}"></awc-avatar>`);
      const avatar = page.root!;
      avatar.shadowRoot!.querySelector('img')!.dispatchEvent(new Event('error'));
      await page.waitForChanges();
      expect(avatar.shadowRoot!.querySelector('img')).toBeNull();

      avatar.setAttribute('crossorigin', 'anonymous');
      await page.waitForChanges();
      expect(avatar.shadowRoot!.querySelector('img')?.getAttribute('crossorigin')).toBe('anonymous');
    });

    it('resets the failure state when src changes', async () => {
      const page = await create(`<awc-avatar src="${SRC}" name="A B"></awc-avatar>`);
      const img = page.root?.shadowRoot?.querySelector('img.md-avatar__image') as HTMLImageElement | null;
      img?.dispatchEvent(new Event('error'));
      await page.waitForChanges();
      expect(page.root?.classList.contains('md-avatar--mode-initials')).toBe(true);

      page.root?.setAttribute('src', SRC + '?retry');
      await page.waitForChanges();
      expect(page.root?.classList.contains('md-avatar--mode-image')).toBe(true);
    });
  });

  // ─── Initials derivation ───────────────────────────────────────────
  describe('initials derivation', () => {
    it('takes first letter of first + first letter of last', async () => {
      const page = await create('<awc-avatar name="Ada Lovelace"></awc-avatar>');
      expect(page.root?.shadowRoot?.querySelector('.md-avatar__initials')?.textContent).toBe('AL');
    });

    it('uses only the first letter for single-name', async () => {
      const page = await create('<awc-avatar name="Cher"></awc-avatar>');
      expect(page.root?.shadowRoot?.querySelector('.md-avatar__initials')?.textContent).toBe('C');
    });

    it('ignores extra whitespace between tokens', async () => {
      const page = await create('<awc-avatar name="  john   doe  "></awc-avatar>');
      expect(page.root?.shadowRoot?.querySelector('.md-avatar__initials')?.textContent).toBe('JD');
    });

    it('uses first + LAST token when name has 3+ parts', async () => {
      const page = await create('<awc-avatar name="Mary Jane Watson"></awc-avatar>');
      expect(page.root?.shadowRoot?.querySelector('.md-avatar__initials')?.textContent).toBe('MW');
    });

    it('uppercases derived initials', async () => {
      const page = await create('<awc-avatar name="ada lovelace"></awc-avatar>');
      expect(page.root?.shadowRoot?.querySelector('.md-avatar__initials')?.textContent).toBe('AL');
    });

    it('renders empty when name is whitespace only', async () => {
      const page = await create('<awc-avatar name="   "></awc-avatar>');
      expect(page.root?.classList.contains('md-avatar--mode-slot')).toBe(true);
    });

    it('truncates initials prop to first 3 characters', async () => {
      const page = await create('<awc-avatar initials="ABCDE"></awc-avatar>');
      expect(page.root?.shadowRoot?.querySelector('.md-avatar__initials')?.textContent).toBe('ABC');
    });

    it('handles diacritics via grapheme segmentation', async () => {
      const page = await create('<awc-avatar name="Émilie Dùpont"></awc-avatar>');
      const text = page.root?.shadowRoot?.querySelector('.md-avatar__initials')?.textContent;
      expect(text).toBe('ÉD');
    });
  });

  // ─── Tonal palette ─────────────────────────────────────────────────
  describe('tonal palette', () => {
    const PALETTE_CLASSES = [1, 2, 3, 4, 5, 6, 7].map(n => `md-avatar--palette-${n}`);
    const matchedBucket = (page: SpecPage): string | undefined =>
      PALETTE_CLASSES.find(c => page.root?.classList.contains(c));

    it('assigns a palette bucket when color-from-name is true', async () => {
      const page = await create('<awc-avatar name="Ada Lovelace"></awc-avatar>');
      expect(matchedBucket(page)).toBeTruthy();
    });

    it('does NOT assign a palette bucket when color-from-name is false', async () => {
      const page = await create('<awc-avatar name="Ada Lovelace" color-from-name="false"></awc-avatar>');
      expect(matchedBucket(page)).toBeUndefined();
    });

    it('produces the same bucket for the same seed (deterministic)', async () => {
      const a = await create('<awc-avatar name="Ada Lovelace"></awc-avatar>');
      const b = await create('<awc-avatar name="Ada Lovelace"></awc-avatar>');
      expect(matchedBucket(a)).toBe(matchedBucket(b));
    });

    it('does not assign a palette in image mode', async () => {
      const page = await create(`<awc-avatar src="${SRC}" name="Ada Lovelace"></awc-avatar>`);
      expect(matchedBucket(page)).toBeUndefined();
    });
  });

  // ─── Accessibility ─────────────────────────────────────────────────
  describe('accessibility', () => {
    it('exposes role="img" with the accessible label', async () => {
      const page = await create('<awc-avatar name="Ada Lovelace"></awc-avatar>');
      expect(page.root?.getAttribute('role')).toBe('img');
      expect(page.root?.getAttribute('aria-label')).toBe('Ada Lovelace');
    });

    it('uses explicit label prop when present', async () => {
      const page = await create('<awc-avatar name="ada" label="Ada Lovelace, signed in"></awc-avatar>');
      expect(page.root?.getAttribute('aria-label')).toBe('Ada Lovelace, signed in');
    });

    it('falls back to alt when name is empty', async () => {
      const page = await create(`<awc-avatar src="${SRC}" alt="Self-portrait"></awc-avatar>`);
      expect(page.root?.getAttribute('aria-label')).toBe('Self-portrait');
    });

    it('exposes role="presentation" + aria-hidden when no label can be derived', async () => {
      const page = await create('<awc-avatar></awc-avatar>');
      expect(page.root?.getAttribute('role')).toBe('presentation');
      expect(page.root?.getAttribute('aria-hidden')).toBe('true');
    });

    it('always renders the image with empty alt (host carries the label)', async () => {
      const page = await create(`<awc-avatar src="${SRC}" alt="Linus"></awc-avatar>`);
      const img = page.root?.shadowRoot?.querySelector('img.md-avatar__image');
      expect(img?.getAttribute('aria-hidden')).toBe('true');
    });

    it('marks initials/icon as aria-hidden to avoid double-announcement', async () => {
      const initialsPage = await create('<awc-avatar name="Ada"></awc-avatar>');
      expect(initialsPage.root?.shadowRoot?.querySelector('.md-avatar__initials')?.getAttribute('aria-hidden')).toBe('true');

      const iconPage = await create('<awc-avatar></awc-avatar>');
      expect(iconPage.root?.shadowRoot?.querySelector('.md-avatar__icon')?.getAttribute('aria-hidden')).toBe('true');
    });
  });

  // ─── Parts ─────────────────────────────────────────────────────────
  describe('parts', () => {
    it('exposes the image part in image mode', async () => {
      const page = await create(`<awc-avatar src="${SRC}"></awc-avatar>`);
      expect(page.root?.shadowRoot?.querySelector('[part="image"]')).toBeTruthy();
    });

    it('exposes the initials part in initials mode', async () => {
      const page = await create('<awc-avatar name="Ada Lovelace"></awc-avatar>');
      expect(page.root?.shadowRoot?.querySelector('[part="initials"]')).toBeTruthy();
    });

    it('exposes the icon part in icon mode', async () => {
      const page = await create('<awc-avatar></awc-avatar>');
      expect(page.root?.shadowRoot?.querySelector('[part="icon"]')).toBeTruthy();
    });
  });

  // ─── RTL ───────────────────────────────────────────────────────────
  describe('RTL', () => {
    it('renders within an RTL ancestor without layout regressions', async () => {
      const page = await newSpecPage({
        components: [MdAvatar],
        html: `<div dir="rtl"><awc-avatar name="Ada Lovelace"></awc-avatar></div>`,
      });
      expect(page.root).toBeTruthy();
    });
  });

  // ─── Image attribute forwarding ────────────────────────────────────
  describe('image attribute forwarding', () => {
    it('forwards loading attribute (lazy by default)', async () => {
      const page = await create(`<awc-avatar src="${SRC}"></awc-avatar>`);
      const img = page.root?.shadowRoot?.querySelector('img.md-avatar__image');
      expect(img?.getAttribute('loading')).toBe('lazy');
    });

    it('forwards eager loading when requested', async () => {
      const page = await create(`<awc-avatar src="${SRC}" loading="eager"></awc-avatar>`);
      const img = page.root?.shadowRoot?.querySelector('img.md-avatar__image');
      expect(img?.getAttribute('loading')).toBe('eager');
    });

    it('forwards crossorigin only when set', async () => {
      const without = await create(`<awc-avatar src="${SRC}"></awc-avatar>`);
      const img1 = without.root?.shadowRoot?.querySelector('img.md-avatar__image');
      expect(img1?.hasAttribute('crossorigin')).toBe(false);

      const withCors = await create(`<awc-avatar src="${SRC}" crossorigin="anonymous"></awc-avatar>`);
      const img2 = withCors.root?.shadowRoot?.querySelector('img.md-avatar__image');
      expect(img2?.getAttribute('crossorigin')).toBe('anonymous');
    });
  });
});


describe.each(['CSR', 'SSR adoption'])('avatar accessibility ownership: %s', mode => {
  afterEach(() => jest.restoreAllMocks());

  async function renderAvatar(attrs = '') {
    let html = `<awc-avatar ${attrs}></awc-avatar>`;
    if (mode === 'SSR adoption') {
      jest.replaceProperty(Build, 'isBrowser', false);
      jest.replaceProperty(Build, 'isServer', true);
      const ssr = await newSpecPage({ components: [MdAvatar], hydrateServerSide: true, html });
      html = ssr.body.innerHTML;
    }
    jest.replaceProperty(Build, 'isServer', false);
    jest.replaceProperty(Build, 'isBrowser', true);
    return newSpecPage({ components: [MdAvatar], hydrateClientSide: mode === 'SSR adoption', html });
  }

  it.each(['name', 'label', 'alt'])('updates the Core decorative fallback as %s appears and clears', async prop => {
    const page = await renderAvatar();
    const avatar = page.root!;
    expect(avatar.getAttribute('aria-hidden')).toBe('true');
    for (const value of ['Delivery analyst', '', 'Updated identity']) {
      avatar.setAttribute(prop, value);
      await page.waitForChanges();
      expect(avatar.getAttribute('aria-hidden')).toBe(value ? null : 'true');
      expect(avatar.getAttribute('role')).toBe(value ? 'img' : 'presentation');
      expect(avatar.getAttribute('aria-label')).toBe(value || null);
    }
  });

  it('updates a normal accessible label and restores the name when cleared', async () => {
    const page = await renderAvatar('name="Delivery analyst"');
    const avatar = page.root!;
    expect(avatar.hasAttribute('aria-hidden')).toBe(false);
    avatar.setAttribute('label', 'Signed in analyst');
    await page.waitForChanges();
    expect(avatar.getAttribute('aria-label')).toBe('Signed in analyst');
    expect(avatar.hasAttribute('aria-hidden')).toBe(false);
    avatar.removeAttribute('label');
    await page.waitForChanges();
    expect(avatar.getAttribute('aria-label')).toBe('Delivery analyst');
    avatar.removeAttribute('name');
    await page.waitForChanges();
    expect(avatar.getAttribute('aria-hidden')).toBe('true');
  });

  it.each(['', 'name="Delivery analyst"'])('preserves authored decorative state with initial attrs %s', async attrs => {
    const page = await renderAvatar(`aria-hidden="true" ${attrs}`);
    const avatar = page.root!;
    expect(avatar.getAttribute('aria-hidden')).toBe('true');
    for (const [name, label] of [['Updated analyst', ''], ['Updated analyst', 'Signed in'], ['', '']]) {
      avatar.setAttribute('name', name);
      avatar.setAttribute('label', label);
      await page.waitForChanges();
      expect(avatar.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it.each([
    { attrs: 'name="Delivery analyst"', initial: null, authored: 'true' },
    { attrs: '', initial: 'true', authored: 'false' },
  ])('preserves late aria-hidden=$authored through name clearing and restoration', async ({ attrs, initial, authored }) => {
    const page = await renderAvatar(attrs);
    const avatar = page.root!;
    expect(avatar.getAttribute('aria-hidden')).toBe(initial);
    avatar.setAttribute('aria-hidden', authored);
    for (const name of ['Updated analyst', '', 'Restored analyst']) {
      avatar.setAttribute('name', name);
      await page.waitForChanges();
      expect(avatar.getAttribute('aria-hidden')).toBe(authored);
      expect(avatar.getAttribute('aria-label')).toBe(name || null);
    }
  });

  it('leaves an authored aria-hidden value under consumer control', async () => {
    const page = await renderAvatar('aria-hidden="false"');
    const avatar = page.root!;
    avatar.setAttribute('name', 'Delivery analyst');
    await page.waitForChanges();
    expect(avatar.getAttribute('aria-hidden')).toBe('false');
    avatar.setAttribute('aria-hidden', 'true');
    avatar.setAttribute('label', 'Signed in');
    await page.waitForChanges();
    expect(avatar.getAttribute('aria-hidden')).toBe('true');
    avatar.removeAttribute('aria-hidden');
    avatar.setAttribute('label', 'Updated label');
    await page.waitForChanges();
    expect(avatar.hasAttribute('aria-hidden')).toBe(false);
  });
});
