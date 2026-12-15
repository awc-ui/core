import { E2EPage, newE2EPage } from '@stencil/core/testing';

async function recordSelection(page: E2EPage) {
  await page.evaluate(() => {
    const group = document.querySelector('#group') as HTMLAwcButtonGroupElement;
    const entries: unknown[] = [];
    const clicks = new WeakSet<Event>();
    group.addEventListener('click', event => { clicks.add(event); }, true);
    let privateDetail: { values: string[]; added: string[]; removed: string[] } | undefined;

    function record(entry: unknown) {
      entries.push(entry);
      group.dataset.changes = JSON.stringify(entries);
    }

    group.addEventListener('awc-button-group-selection', event => {
      const { detail } = event as CustomEvent<NonNullable<typeof privateDetail>>;
      privateDetail = detail;
      record({
        type: 'private',
        detail,
        local: !event.bubbles && !event.composed && !event.cancelable,
        frozen: [detail, detail.values, detail.added, detail.removed].every(Object.isFrozen),
        selected: Array.from(group.children)
          .filter(child => (child as HTMLAwcButtonElement).selected)
          .map(child => (child as HTMLAwcButtonElement).value),
      });
    });

    group.addEventListener('mdSelectionChange', event => {
      const { values, added, removed, originalEvent } = event.detail;
      record({
        type: 'public',
        detail: { values, added, removed },
        originalClick: originalEvent instanceof MouseEvent && clicks.has(originalEvent),
        publicFlags: event.bubbles && event.composed,
        independent: !privateDetail || (
          privateDetail.values !== values && privateDetail.added !== added && privateDetail.removed !== removed
        ),
      });
      privateDetail = undefined;
    });
  });
}

function selectionLog(page: E2EPage) {
  return page.evaluate(() => JSON.parse((document.querySelector('#group') as HTMLElement).dataset.changes ?? '[]'));
}

function committed(values: string[], added: string[], removed: string[]) {
  const detail = { values, added, removed };
  return [
    { type: 'private', detail, local: true, frozen: true, selected: values },
    publicChange(values, added, removed),
  ];
}

function publicChange(values: string[], added: string[], removed: string[]) {
  return { type: 'public', detail: { values, added, removed }, originalClick: true, publicFlags: true, independent: true };
}

describe('awc-button-group browser selection', () => {
  it('uses the live order and selection after rapid direct-member edits', async () => {
    const page = await newE2EPage({
      html: `
        <awc-button-group id="group" selection-mode="multi-select" variant="connected">
          <awc-button value="remove" selected>Remove</awc-button>
          <awc-button value="a" selected>A</awc-button>
          <awc-icon-button value="b" selected icon="star" aria-label="B"></awc-icon-button>
        </awc-button-group>
        <awc-button id="new" value="new" selected>New</awc-button>
      `,
    });
    await recordSelection(page);

    const afterEdit = await page.evaluate(() => {
      const group = document.querySelector('#group') as HTMLAwcButtonGroupElement;
      const [removed, a, b] = Array.from(group.children) as HTMLAwcButtonElement[];
      const incoming = document.querySelector('#new') as HTMLAwcButtonElement;

      group.prepend(b);
      removed.remove();
      group.append(incoming);
      // Activate the newly grouped, already upgraded member before the observer runs.
      incoming.click();

      return {
        retained: group.children[0] === b && group.children[1] === a,
        geometry: [b, a, incoming].map(child => [child.connectedLeft, child.connectedRight]),
      };
    });

    expect(afterEdit).toEqual({ retained: true, geometry: [[false, true], [true, true], [true, false]] });
    expect(await selectionLog(page)).toEqual(committed(['b', 'a'], [], ['new']));
  }, 60000);

  it('keeps a retained selection, reacts to disabled, and isolates nested keyboard navigation', async () => {
    const page = await newE2EPage({
      html: `
        <awc-button-group id="group" aria-label="Outer">
          <awc-button id="a" value="a" selected>A</awc-button>
          <awc-icon-button id="b" value="b" icon="star" aria-label="B"></awc-icon-button>
          <awc-button-group id="inner" aria-label="Inner" variant="connected" size="xl">
            <awc-button id="inner-a" value="inner-a">Inner A</awc-button>
            <awc-button id="inner-b" value="inner-b">Inner B</awc-button>
          </awc-button-group>
        </awc-button-group>
        <awc-button id="new" value="new" selected>New</awc-button>
      `,
    });
    await recordSelection(page);
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('#b')!.focus();
      const group = document.querySelector('#group')!;
      group.prepend(document.querySelector('#new')!);
      document.querySelector('#b')!.setAttribute('disabled', '');
    });
    await page.waitForChanges();

    expect((await page.find('#group')).getAttribute('role')).toBe('group');
    expect((await page.find('#group')).getAttribute('aria-orientation')).toBeNull();
    expect((await page.find('#a')).getAttribute('aria-pressed')).toBe('true');
    expect((await page.find('#new')).getAttribute('aria-pressed')).toBe('false');
    expect((await page.find('#a')).getAttribute('tabindex')).toBe('0');
    expect((await page.find('#b')).getAttribute('tabindex')).toBe('-1');
    expect((await page.find('#inner-a')).classList.contains('md-button--xl')).toBe(true);
    expect((await page.find('#inner-a')).classList.contains('md-button--connected-right')).toBe(true);

    await page.evaluate(() => document.querySelector<HTMLElement>('#inner-a')!.focus());
    await page.keyboard.press('End');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('inner-b');
    expect((await page.find('#a')).getAttribute('tabindex')).toBe('0');
    expect(await selectionLog(page)).toEqual([]);
  }, 60000);

  it('restores observers and listeners after reconnect without duplicate activation', async () => {
    const page = await newE2EPage({
      html: `
        <awc-button-group id="group" variant="connected">
          <awc-button id="a" value="a" selected>A</awc-button>
          <awc-button id="b" value="b">B</awc-button>
        </awc-button-group>
        <awc-icon-button id="new" value="new" icon="star" aria-label="New"></awc-icon-button>
      `,
    });
    await recordSelection(page);
    await page.evaluate(() => {
      const group = document.querySelector('#group')!;
      const incoming = document.querySelector('#new')!;
      group.remove();
      group.querySelector('#a')!.remove();
      document.body.append(group);
      group.remove();
      document.body.append(group);
      group.append(incoming);
    });
    await page.waitForChanges();

    expect((await page.find('#b')).getAttribute('tabindex')).toBe('0');
    expect((await page.find('#new')).getAttribute('tabindex')).toBe('-1');
    expect((await page.find('#new')).getAttribute('aria-pressed')).toBe('false');
    expect((await page.find('#new')).classList.contains('md-icon-button--connected-left')).toBe(true);
    expect(await selectionLog(page)).toEqual([]);

    await page.evaluate(() => document.querySelector<HTMLElement>('#b')!.focus());
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('new');
    await page.keyboard.press('Enter');
    expect(await selectionLog(page)).toEqual(committed(['new'], ['new'], []));
  }, 60000);

  it('publishes the private commit before the public event and skips disabled and vetoed activations', async () => {
    const page = await newE2EPage({
      html: `
        <awc-button-group id="group" required>
          <awc-button id="a" value="a" selected>A</awc-button>
          <awc-button id="disabled" value="disabled" disabled>Disabled</awc-button>
          <awc-button id="text" value="text">Text</awc-button>
          <awc-icon-button id="icon" value="icon" icon="star" aria-label="Icon"></awc-icon-button>
        </awc-button-group>
      `,
    });
    await recordSelection(page);
    await page.evaluate(() => {
      const text = document.querySelector<HTMLAwcButtonElement>('#text')!;
      text.addEventListener('mdClick', event => event.preventDefault(), { once: true });
      const icon = document.querySelector<HTMLAwcIconButtonElement>('#icon')!;
      icon.addEventListener('awc-icon-button-activate', event => event.preventDefault(), { once: true });
      document.querySelector<HTMLElement>('#disabled')!.click();
      text.click();
      icon.focus();
    });
    await page.keyboard.press('Space');
    expect(await selectionLog(page)).toEqual([]);
    expect((await page.find('#a')).getAttribute('aria-pressed')).toBe('true');

    await page.keyboard.press('Space');
    await page.keyboard.press('Enter');
    expect(await selectionLog(page)).toEqual([
      ...committed(['icon'], ['icon'], ['a']),
      publicChange(['icon'], [], []),
    ]);
  }, 60000);

  it('reconciles batched selection props and members before a same-task activation', async () => {
    const page = await newE2EPage({
      html: `
        <awc-button-group id="group"></awc-button-group>
        <awc-button id="a" value="a" selected>A</awc-button>
        <awc-button id="b" value="b" selected>B</awc-button>
        <awc-button id="c" value="c">C</awc-button>
      `,
    });
    await recordSelection(page);
    await page.evaluate(() => {
      const group = document.querySelector<HTMLAwcButtonGroupElement>('#group')!;
      const entries = Array.from(document.querySelectorAll<HTMLAwcButtonElement>('awc-button'));
      group.append(...entries);
      group.required = true;
      group.selectionMode = 'multi-select';
      entries[2].click();
      group.selectionMode = 'single-select';
      entries[0].remove();
      entries[2].remove();
    });
    await page.waitForChanges();

    expect(await selectionLog(page)).toEqual(committed(['a', 'b', 'c'], ['c'], []));
    expect((await page.find('#b')).getAttribute('aria-pressed')).toBe('true');
  }, 60000);

  it('silently selects an enabled fallback when required loses its only selection', async () => {
    const page = await newE2EPage({
      html: `
        <awc-button-group id="group" required>
          <awc-button id="a" value="a" selected>A</awc-button>
          <awc-button id="b" value="b" disabled>B</awc-button>
          <awc-button id="c" value="c">C</awc-button>
        </awc-button-group>
      `,
    });
    await recordSelection(page);
    await page.evaluate(() => document.querySelector('#a')!.remove());
    await page.waitForChanges();

    expect((await page.find('#b')).getAttribute('aria-pressed')).toBe('false');
    expect((await page.find('#c')).getAttribute('aria-pressed')).toBe('true');
    expect((await page.find('#c')).getAttribute('tabindex')).toBe('0');
    expect(await selectionLog(page)).toEqual([]);
  }, 60000);

  it('transfers group-owned properties and restores authored values when the member leaves', async () => {
    const page = await newE2EPage({
      html: `
        <awc-button-group id="destination" size="xl" shape="round">
          <awc-button value="first">First</awc-button>
        </awc-button-group>
        <awc-button-group id="source" size="lg" shape="round" variant="connected">
          <awc-button id="move" size="xs" value="move" connected-left connected-right group-tabindex="4">Move</awc-button>
          <awc-button value="last">Last</awc-button>
        </awc-button-group>
      `,
    });
    expect((await page.find('#move')).getAttribute('tabindex')).toBe('0');
    await page.evaluate(() => {
      const button = document.querySelector<HTMLAwcButtonElement>('#move')!;
      const destination = document.querySelector('#destination')!;
      destination.append(document.createElement('span'));
      button.shape = 'square';
      destination.append(button);
    });
    await page.waitForChanges();

    const inDestination = await page.evaluate(() => {
      const button = document.querySelector<HTMLAwcButtonElement>('#move')!;
      return [button.toggle, button.shape, button.size, button.connectedLeft, button.connectedRight, button.groupTabindex];
    });
    expect(inDestination).toEqual([true, 'round', 'xl', false, false, -1]);

    await page.evaluate(() => {
      const button = document.querySelector<HTMLAwcButtonElement>('#move')!;
      document.body.append(button);
    });
    await page.waitForChanges();

    const released = await page.evaluate(() => {
      const button = document.querySelector<HTMLAwcButtonElement>('#move')!;
      return [button.toggle, button.shape, button.size, button.connectedLeft, button.connectedRight, button.groupTabindex];
    });
    expect(released).toEqual([false, 'square', 'xs', true, true, 4]);
  }, 60000);
});
