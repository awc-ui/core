import { newE2EPage } from '@stencil/core/testing';

describe('awc-list-item e2e', () => {
  it('renders initial image selection at full size and animates a subsequent selection', async () => {
    const page = await newE2EPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await page.setContent(`
      <awc-list-item headline="Photo" leading-image="photo.png" selected
        style="--md-sys-motion-duration-medium2: 10s"></awc-list-item>
    `);
    const state = () => page.evaluate(() => {
      const circle = document.querySelector('awc-list-item')!.shadowRoot!.querySelector('[part="image-selection-circle"]')!;
      const { animationName, opacity, transform } = getComputedStyle(circle);
      return { animationName, opacity, transform };
    });
    expect(await state()).toEqual({ animationName: 'none', opacity: '1', transform: 'matrix(1, 0, 0, 1, 0, 0)' });

    await page.evaluate(async () => {
      for (let frame = 0; frame < 3; frame++) {
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      }
    });
    const item = await page.find('awc-list-item');
    await item.setProperty('selected', false);
    await page.waitForChanges();
    await item.setProperty('selected', true);
    await page.waitForChanges();
    expect((await state()).animationName).toBe('md-list-item-image-selection-in');

    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    expect(await state()).toEqual({ animationName: 'none', opacity: '1', transform: 'matrix(1, 0, 0, 1, 0, 0)' });
    const transitions = await page.evaluate(() => {
      const host = document.querySelector('awc-list-item')!;
      const row = host.shadowRoot!.querySelector('.md-list-item__row')!;
      return [getComputedStyle(host).transitionProperty, getComputedStyle(row).transitionProperty];
    });
    expect(transitions).toEqual(['box-shadow', 'none']);
  });

  it('renders', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-list-item headline="Item"></awc-list-item>');
    const el = await page.find('awc-list-item');
    expect(el).toBeTruthy();
  });

  /**
   * Regression: the segmented list-style's `:host-context()` block must
   * not declare `--_container-color`. If it does, its specificity
   * (pseudo-class + attribute + tag = 0,2,1) beats
   * `:host(.md-list-item--selected)` (0,2,0) and selected rows in
   * segmented lists fail to paint the secondary-container tint.
   *
   * We verify the cascade by reading the resolved value of the private
   * `--_container-color` custom property directly — this works without
   * design tokens loaded because the rules use literal hex fallbacks.
   */
  it('resolves --_container-color to the selected palette inside a segmented list', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <awc-list list-style="segmented" selection-mode="single-select">
        <awc-list-item headline="Photos" selected></awc-list-item>
        <awc-list-item headline="Videos"></awc-list-item>
      </awc-list>
    `);
    await page.waitForChanges();

    const [selectedColor, restingColor] = await page.evaluate(() => {
      const norm = (v: string) => v.trim().toLowerCase().replace(/\s+/g, '');
      const selected = document.querySelector('awc-list-item[selected]') as HTMLElement;
      const resting = document.querySelector('awc-list-item:not([selected])') as HTMLElement;
      return [
        norm(getComputedStyle(selected).getPropertyValue('--_container-color')),
        norm(getComputedStyle(resting).getPropertyValue('--_container-color')),
      ];
    });

    expect(selectedColor).toBeTruthy();
    expect(restingColor).toBeTruthy();
    expect(selectedColor).not.toBe(restingColor);
  });

  /**
   * Regression: the reorder drag handle carries both `.md-list-item__drag-handle`
   * (pointer-events: auto) and `.material-symbols-outlined` (pointer-events: none,
   * for the glyph font). Both are single-class selectors, so if the handle rule
   * does NOT outscore the icon-font rule the latter wins on source order, the
   * handle resolves to `pointer-events: none`, the pointer falls through to the
   * row, `pointerdown`'s composedPath never includes the handle, and the drag
   * never starts. The handle rule doubles up the `.material-symbols-outlined`
   * class to win the cascade; verify the resolved value AND that a shadow-aware
   * hit test at the handle's centre actually lands on the handle.
   */
  it('keeps the reorder drag handle hittable (pointer-events: auto)', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <awc-list reorderable>
        <awc-list-item type="button" headline="One"></awc-list-item>
        <awc-list-item type="button" headline="Two"></awc-list-item>
      </awc-list>
    `);
    await page.waitForChanges();

    const result = await page.evaluate(() => {
      const item = document.querySelector('awc-list-item') as HTMLElement;
      const handle = item.shadowRoot!.querySelector('[data-list-drag-handle]') as HTMLElement;
      const pointerEvents = getComputedStyle(handle).pointerEvents;
      const r = handle.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      // Shadow-aware deepest hit test (what a real pointer resolves to).
      let el = document.elementFromPoint(x, y) as Element | null;
      while (el && (el as HTMLElement).shadowRoot) {
        const inner = (el as HTMLElement).shadowRoot!.elementFromPoint(x, y);
        if (!inner || inner === el) break;
        el = inner;
      }
      const hitIsHandle = !!el && el.getAttribute('data-list-drag-handle') === 'true';
      return { pointerEvents, hitIsHandle };
    });

    expect(result.pointerEvents).toBe('auto');
    expect(result.hitIsHandle).toBe(true);
  });
});
