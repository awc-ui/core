import { newE2EPage, type E2EPage } from '@stencil/core/testing';

type Key = Parameters<E2EPage['keyboard']['press']>[0];

/**
 * A keyboard pick ends on the trigger. The option's Enter/Space keydown picks
 * the value and closes the select, then bubbles to the select's own keydown
 * listener; that listener used to read it as "open", so the menu reopened with
 * focus on its first option and the next Tab fell to the page instead of the
 * next field. Only a real browser shows it: focus and the tab order are not
 * modelled by newSpecPage.
 */
const PAGE = `
  <input id="before" />
  <awc-select id="fruit" label="Fruit" value="banana">
    <awc-select-option value="apple">Apple</awc-select-option>
    <awc-select-option value="banana">Banana</awc-select-option>
    <awc-select-option value="cherry">Cherry</awc-select-option>
  </awc-select>
  <input id="after" />
`;

/** The focused element, followed through every shadow root, as tag names. */
const focusPath = () => {
  const path: string[] = [];
  let node: Element | null = document.activeElement;
  while (node) {
    path.push(node.id && !node.id.includes('-') ? `${node.tagName.toLowerCase()}#${node.id}` : node.tagName.toLowerCase());
    node = node.shadowRoot?.activeElement ?? null;
  }
  return path;
};

async function pick(keys: Key[]) {
  const page = await newE2EPage();
  await page.setContent(PAGE);
  await page.waitForChanges();
  await page.focus('#before');
  await page.keyboard.press('Tab');
  for (const k of keys) {
    await page.keyboard.press(k);
    await page.waitForChanges();
    // The menu focuses its option a frame or two after it opens.
    await new Promise((done) => setTimeout(done, 250));
  }
  // Past the menu's close animation.
  await new Promise((done) => setTimeout(done, 400));
  return page;
}

describe('awc-select keyboard pick', () => {
  const CASES: [string, Key[], string][] = [
    ['Enter', ['Enter', 'ArrowDown', 'ArrowDown', 'Enter'], 'cherry'],
    ['Space', [' ', 'ArrowDown', 'ArrowDown', ' '], 'cherry'],
    ['Enter on the option already selected', ['Enter', 'ArrowDown', 'Enter'], 'banana'],
  ];
  it.each(CASES)('picks with %s, closes, and leaves focus on the trigger', async (_name, keys, value) => {
    const page = await pick(keys);
    const select = await page.find('#fruit');

    expect(await select.getProperty('value')).toBe(value);
    expect(await select.getProperty('open')).toBe(false);
    const path = await page.evaluate(focusPath);
    expect(path[0]).toBe('awc-select#fruit');
    expect(path).toContain('awc-text-field');
    expect(path).not.toContain('awc-menu-item');

    await page.keyboard.press('Tab');
    expect(await page.evaluate(focusPath)).toEqual(['input#after']);
  });

  // The pick hands focus to the trigger and starts the menu's close. Until the
  // menu's next render it used to stay in the tab order with its roving option,
  // so a Tab pressed right after the pick went into the closing menu and the
  // render that made it inert dropped focus on the page.
  it('takes the closing menu out of the tab order before the next frame', async () => {
    const page = await newE2EPage();
    await page.setContent(PAGE);
    await page.waitForChanges();
    await page.focus('#before');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.waitForChanges();
    await new Promise((done) => setTimeout(done, 250));

    const inert = await page.evaluate(async () => {
      const select = document.querySelector('#fruit') as HTMLElement;
      const menu = select.shadowRoot!.querySelector('awc-menu') as HTMLElement;
      const before = menu.inert;
      // The focused option, activated as its Enter key does.
      (select.shadowRoot!.activeElement as HTMLElement).click();
      // Microtasks only (the lazy build calls the menu's close() through a
      // promise): no frame, so no render, runs before `inert` is read.
      for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
      return { before, after: menu.inert };
    });
    expect(inert).toEqual({ before: false, after: true });
  });

  it('a Tab pressed straight after the pick reaches the next field', async () => {
    const page = await newE2EPage();
    await page.setContent(PAGE);
    await page.waitForChanges();
    for (let round = 0; round < 8; round += 1) {
      await page.focus('#before');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await page.waitForChanges();
      await new Promise((done) => setTimeout(done, 250));
      // No wait between the two keys: the menu is still closing.
      await page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
      expect(await page.evaluate(focusPath)).toEqual(['input#after']);
      // Past the close, so the next round opens a closed select.
      await new Promise((done) => setTimeout(done, 400));
      expect(await page.evaluate(focusPath)).toEqual(['input#after']);
    }
  });
});
