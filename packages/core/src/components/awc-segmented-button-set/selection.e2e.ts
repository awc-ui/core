import { newE2EPage } from '@stencil/core/testing';

type SegmentedSet = HTMLAwcSegmentedButtonSetElement & { value: string[] | null };

describe('awc-segmented-button-set browser selection', () => {
  it('projects a property-only model and emits a frozen draft only on a real single-select change', async () => {
    const page = await newE2EPage({
      html: `
        <awc-segmented-button-set value='["b"]' aria-label="View">
          <awc-segmented-button value="a" label="A" selected></awc-segmented-button>
          <awc-segmented-button value="b" label="B"></awc-segmented-button>
          <awc-segmented-button value="c" label="C"></awc-segmented-button>
        </awc-segmented-button-set>
      `,
    });
    const result = await page.evaluate(() => {
      const set = document.querySelector<SegmentedSet>('awc-segmented-button-set')!;
      const [a, b, c] = Array.from(set.querySelectorAll('awc-segmented-button'));
      const events: unknown[] = [];
      let escaped = 0;
      document.body.addEventListener('awc-segmented-set-selection', () => escaped++);
      set.addEventListener('awc-segmented-set-selection', event => {
        const { detail, bubbles, composed, cancelable } = event as CustomEvent<string[]>;
        events.push({
          detail,
          draft: set.value,
          frozen: Object.isFrozen(detail),
          local: event.target === set && !bubbles && !composed && !cancelable,
          independent: set.value !== detail,
        });
      });
      set.addEventListener('mdChange', event => {
        events.push({ public: event.detail, bubbles: event.bubbles, composed: event.composed });
        event.detail.push('listener mutation');
      });

      const initial = [set.value, a.selected, b.selected];
      const model = ['c', 'missing', 'b', 'b'];
      set.value = model;
      set.setAttribute('value', '["a"]');
      const projected = [a.selected, b.selected, c.selected];
      set.removeAttribute('value');
      b.click();
      const retainedModel = set.value === model;
      c.click();
      const freshModel = set.value !== model;
      const committed = set.value;
      set.value = [];
      const cleared = [a.selected, b.selected, c.selected];
      set.value = ['b'];
      set.value = null;
      const released = [a.selected, b.selected, c.selected];
      a.click();

      return { initial, projected, retainedModel, freshModel, committed, cleared, released, escaped, events };
    });

    expect(result).toEqual({
      initial: [null, true, false],
      projected: [false, true, false],
      retainedModel: true,
      freshModel: true,
      committed: ['c'],
      cleared: [false, false, false],
      released: [false, true, false],
      escaped: 0,
      events: [
        { public: ['b', 'listener mutation'], bubbles: true, composed: true },
        { detail: ['c'], draft: ['c'], frozen: true, local: true, independent: true },
        { public: ['c', 'listener mutation'], bubbles: true, composed: true },
        { public: ['a', 'listener mutation'], bubbles: true, composed: true },
      ],
    });
  });

  it('keeps projection and positions current for direct members and emits ordered unique keys', async () => {
    const page = await newE2EPage({
      html: `
        <awc-segmented-button-set multiselect aria-label="Filters">
          <awc-segmented-button value="a" label="A" disabled></awc-segmented-button>
          <awc-segmented-button value="b" label="B"></awc-segmented-button>
          <awc-segmented-button value="soft" label="Soft" soft-disabled></awc-segmented-button>
          <div><awc-segmented-button value="wrapped" label="Wrapped"></awc-segmented-button></div>
        </awc-segmented-button-set>
        <awc-segmented-button id="new" value="new" label="New"></awc-segmented-button>
      `,
    });

    await page.evaluate(() => {
      const set = document.querySelector<SegmentedSet>('awc-segmented-button-set')!;
      const [a, b, soft, wrapped] = Array.from(set.querySelectorAll('awc-segmented-button'));
      const incoming = document.querySelector<HTMLAwcSegmentedButtonElement>('#new')!;
      let events = 0;
      set.addEventListener('awc-segmented-set-selection', () => { set.dataset.events = String(++events); });
      set.addEventListener('mdChange', () => { set.dataset.events = String(++events); });
      set.value = ['missing', 'new', 'a', 'a', 'wrapped'];
      for (const target of [set, a, soft, wrapped]) {
        target.dispatchEvent(new CustomEvent('mdSegmentClick', {
          bubbles: true,
          detail: { selected: true },
        }));
      }
      set.prepend(incoming);
      b.value = 'missing';
    });
    await page.waitForChanges();

    const result = await page.evaluate(() => {
      const set = document.querySelector<SegmentedSet>('awc-segmented-button-set')!;
      const [incoming, a, b, soft, wrapped] = Array.from(set.querySelectorAll('awc-segmented-button'));
      const before = [incoming, a, b, soft, wrapped].map(segment => [segment.selected, segment.segmentIndex, segment.segmentTotal]);
      const silent = set.dataset.events === undefined;
      // Selection uses live children even before the mutation observer runs.
      set.prepend(b);
      incoming.remove();
      soft.disabled = true;
      soft.click();
      b.click();
      b.click();
      return { before, silent, value: set.value, events: set.dataset.events };
    });

    expect(result).toEqual({
      before: [[true, 0, 4], [true, 1, 4], [true, 2, 4], [false, 3, 4], [false, 0, 1]],
      silent: true,
      value: ['missing', 'a'],
      events: '4',
    });
  });

  it('restores standalone radio semantics when segments leave a set', async () => {
    const page = await newE2EPage({
      html: `
        <awc-segmented-button-set aria-label="View">
          <awc-segmented-button value="a" label="A" selected></awc-segmented-button>
          <awc-segmented-button id="radio" value="b" label="B"></awc-segmented-button>
        </awc-segmented-button-set>
        <awc-segmented-button-set multiselect aria-label="Filters">
          <awc-segmented-button id="checkbox" value="c" label="C"></awc-segmented-button>
        </awc-segmented-button-set>
      `,
    });
    const radio = await page.find('#radio');
    const checkbox = await page.find('#checkbox');
    expect(radio!.getAttribute('tabindex')).toBe('-1');
    expect(checkbox!.getAttribute('role')).toBe('checkbox');

    await page.evaluate(() => {
      document.body.append(document.querySelector('#radio')!, document.querySelector('#checkbox')!);
    });
    await page.waitForChanges();

    for (const id of ['radio', 'checkbox']) {
      const segment = await page.find(`#${id}`);
      expect(segment!.getAttribute('tabindex')).toBe('0');
      expect(segment!.getAttribute('role')).toBe('radio');
    }
  });

  it('uses one radio tab stop and supports Arrow, Home, End and activation in both modes', async () => {
    const page = await newE2EPage({
      html: `
        <button id="before">Before</button>
        <awc-segmented-button-set aria-label="View">
          <awc-segmented-button value="a" label="A"></awc-segmented-button>
          <awc-segmented-button value="hard" label="Hard" disabled></awc-segmented-button>
          <awc-segmented-button value="soft" label="Soft" soft-disabled></awc-segmented-button>
          <awc-segmented-button value="b" label="B"></awc-segmented-button>
        </awc-segmented-button-set>
        <button id="after">After</button>
      `,
    });
    await page.evaluate(() => {
      const set = document.querySelector<SegmentedSet>('awc-segmented-button-set')!;
      set.value = ['b'];
      document.querySelector<HTMLButtonElement>('#before')!.focus();
    });
    await page.waitForChanges();

    const state = () => page.evaluate(() => {
      const set = document.querySelector<SegmentedSet>('awc-segmented-button-set')!;
      const active = document.activeElement as HTMLElement | null;
      return {
        focus: active?.id || active?.getAttribute('value'),
        value: set.value,
        stops: Array.from(set.querySelectorAll('awc-segmented-button'), segment => segment.tabIndex),
      };
    });

    await page.keyboard.press('Tab');
    expect(await state()).toEqual({ focus: 'b', value: ['b'], stops: [-1, -1, -1, 0] });
    await page.keyboard.press('ArrowRight');
    await page.waitForChanges();
    expect(await state()).toEqual({ focus: 'a', value: ['a'], stops: [0, -1, -1, -1] });
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.waitForChanges();
    expect(await state()).toEqual({ focus: 'soft', value: ['a'], stops: [-1, -1, 0, -1] });
    await page.keyboard.press('Tab');
    await page.waitForChanges();
    expect(await state()).toEqual({ focus: 'after', value: ['a'], stops: [0, -1, -1, -1] });
    await page.keyboard.down('Shift');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Shift');
    await page.keyboard.press('End');
    await page.waitForChanges();
    expect(await state()).toEqual({ focus: 'b', value: ['b'], stops: [-1, -1, -1, 0] });
    await page.keyboard.press('Home');
    await page.waitForChanges();
    expect(await state()).toEqual({ focus: 'a', value: ['a'], stops: [0, -1, -1, -1] });

    await page.evaluate(() => { document.querySelector<SegmentedSet>('awc-segmented-button-set')!.multiselect = true; });
    await page.waitForChanges();
    await page.keyboard.press('End');
    expect(await state()).toEqual({ focus: 'b', value: ['a'], stops: [0, -1, 0, 0] });
    await page.keyboard.press('Space');
    await page.waitForChanges();
    expect(await state()).toEqual({ focus: 'b', value: ['a', 'b'], stops: [0, -1, 0, 0] });
  });
});
