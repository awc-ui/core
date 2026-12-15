import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

scenario('Experimental MdButtonGroup preserves keyed members, focus, layout, and selection commands in Server', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await gateBlazor(page);
    await page.goto('/md-button-group-experimental');
    await page.waitForFunction(() => typeof window.awcStartBlazor === 'function');
    const region = page.getByTestId('button-group-control');
    await expect(region).toHaveCount(0);

    await page.evaluate(() => window.awcStartBlazor());
    await expect(page.getByTestId('runtime')).toHaveText('Server', { timeout: 120_000 });
    const shell = region.locator('awc-shell');
    await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 120_000 });

    const group = shell.locator(':scope > awc-button-group');
    const member = name => group.getByRole('button', { name, exact: true });
    const list = member('List');
    const unavailable = member('Unavailable');
    const grid = member('Grid');
    const map = member('Map');
    const labButton = name => page.getByRole('button', { name, exact: true });
    const commands = page.getByTestId('selection-commands');
    const changes = page.getByTestId('selection-changes');
    const expectedChanges = [];

    async function expectCommands() {
      await expect(commands).toHaveText(String(expectedChanges.length));
      await expect.poll(async () => JSON.parse(await changes.innerText())).toEqual(expectedChanges);
    }

    async function expectChange(values, added, removed) {
      expectedChanges.push({ values, added, removed });
      await expectCommands();
    }

    async function expectMembers(keys, selected) {
      await expect.poll(() => group.evaluate(element => {
        const children = [...element.children];
        const assigned = element.shadowRoot?.querySelector('slot')?.assignedElements();
        return {
          direct: children.map(child => [child.value, child.localName]),
          slotted: assigned?.length === children.length && children.every((child, index) => assigned[index] === child),
          connected: children.map(child => [child.connectedLeft, child.connectedRight]),
          toggled: children.every(child => child.toggle === true),
          selected: children.filter(child => child.selected).map(child => child.value),
        };
      })).toEqual({
        direct: keys.map(key => [key, key === 'grid' ? 'awc-icon-button' : 'awc-button']),
        slotted: true,
        connected: keys.map((_, index) => [index > 0, index < keys.length - 1]),
        toggled: true,
        selected,
      });
    }

    async function expectLayout(textKeys) {
      const readLayout = () => group.evaluate((element, keys) => {
        const groupRect = element.getBoundingClientRect();
        const members = [...element.children].map(child => ({ key: child.value, rect: child.getBoundingClientRect() }));
        const textWidths = keys.map(key => members.find(member => member.key === key).rect.width);
        const gaps = members.slice(1).map(({ rect }, index) => rect.left - members[index].rect.right);
        const tolerance = 1;

        return {
          fillsContainer: Math.abs(groupRect.width - element.closest('section').getBoundingClientRect().width) <= tolerance,
          fillsGroup: Math.abs(members[0].rect.left - groupRect.left) <= tolerance
            && Math.abs(members.at(-1).rect.right - groupRect.right) <= tolerance,
          positiveWidths: members.every(({ rect }) => rect.width > 0 && rect.width < groupRect.width),
          equalTextWidths: Math.max(...textWidths) - Math.min(...textWidths) <= tolerance,
          connectedSeams: gaps.every(gap => gap > 0 && Math.abs(gap - gaps[0]) <= tolerance),
        };
      }, textKeys);

      await expect.poll(readLayout).toEqual({
        fillsContainer: true,
        fillsGroup: true,
        positiveWidths: true,
        equalTextWidths: true,
        connectedSeams: true,
      });
    }

    const initialKeys = ['list', 'blocked', 'grid'];
    const addedKeys = [...initialKeys, 'map'];
    const reversedKeys = ['map', 'grid', 'blocked', 'list'];
    const retainedKeys = ['grid', 'blocked', 'list'];
    await expect(group).toHaveRole('group');
    await expect(group).toHaveAccessibleName('View options');
    for (const [prop, value] of Object.entries({
      variant: 'connected', size: 'md', shape: 'square', selectionMode: 'multi-select',
      required: true, fullWidth: true, density: -1,
    })) {
      await expect(group).toHaveJSProperty(prop, value);
    }
    await expectMembers(initialKeys, ['list']);
    await expectLayout(['list', 'blocked']);
    const listWidth = () => list.evaluate(element => element.getBoundingClientRect().width);
    const initialListWidth = await listWidth();
    await expect(list).toHaveAttribute('tabindex', '0');
    await expect(unavailable).toHaveAttribute('tabindex', '-1');
    await expect(grid).toHaveAttribute('tabindex', '-1');
    await expect(unavailable).toBeDisabled();
    await expectCommands();

    const initialMembers = await group.evaluateHandle(element => new Map(
      [...element.children].map(child => [child.value, child]),
    ));
    async function expectRetainedMembers() {
      expect(await group.evaluate((element, original) =>
        [...original].every(([key, child]) => [...element.children].find(member => member.value === key) === child),
      initialMembers)).toBe(true);
    }

    await list.focus();
    await page.keyboard.press('ArrowRight');
    await expect(grid).toBeFocused();
    await expect(grid).toHaveAttribute('tabindex', '0');
    await expect(list).toHaveAttribute('tabindex', '-1');
    await expect(grid).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Enter');
    await expect(grid).toHaveAttribute('aria-pressed', 'true');
    await expectChange(['list', 'grid'], ['grid'], []);

    await group.evaluate(element => {
      element.addEventListener('mdSelectionChange', event => {
        if (event.detail.removed.includes('list')) element.labPublicSelection = event;
      }, { once: true });
    });
    await list.click();
    await expectChange(['grid'], [], ['list']);
    await expect(list).toHaveAttribute('aria-pressed', 'false');

    await group.evaluate(element => {
      const event = element.labPublicSelection;
      if (!event) throw new Error('The Core public selection event was not observed');
      element.dispatchEvent(event);
      element.dispatchEvent(new CustomEvent(event.type, { bubbles: true, composed: true, detail: event.detail }));
    });

    // A real pointer press reaches the disabled member without Playwright waiting for it to enable.
    const disabledBounds = await unavailable.boundingBox();
    expect(disabledBounds).not.toBeNull();
    await page.mouse.click(disabledBounds.x + disabledBounds.width / 2, disabledBounds.y + disabledBounds.height / 2);
    await expect(unavailable).toHaveAttribute('aria-pressed', 'false');

    await grid.focus();
    // Dispatch to the lab control without moving the browser's focus away from the group.
    for (const render of [1, 2, 3]) {
      await labButton('Rerender group parent').dispatchEvent('click');
      await expect(group).toHaveAttribute('data-lab-render', String(render));
      await expect(grid).toBeFocused();
      await expect(grid).toHaveAttribute('tabindex', '0');
      await expectMembers(initialKeys, ['grid']);
      await expectRetainedMembers();
      await expectCommands();
    }

    await labButton('Add map').click();
    await expectMembers(addedKeys, ['grid', 'map']);
    await expect(map).toHaveAttribute('aria-pressed', 'true');
    await expectLayout(['list', 'blocked', 'map']);
    expect(await listWidth()).toBeLessThan(initialListWidth);
    const inserted = await map.elementHandle();
    await expectRetainedMembers();

    await labButton('Reverse members').click();
    await expectMembers(reversedKeys, ['map', 'grid']);
    await expectRetainedMembers();
    expect(await map.evaluate((element, original) => element === original, inserted)).toBe(true);
    await expectLayout(['list', 'blocked', 'map']);
    await list.click();
    await expectChange(['map', 'grid', 'list'], ['list'], []);

    await labButton('Remove map').click();
    await expectMembers(retainedKeys, ['grid', 'list']);
    await expect(map).toHaveCount(0);
    expect(await inserted.evaluate(element => element.isConnected)).toBe(false);
    await expectRetainedMembers();
    await expectLayout(['list', 'blocked']);
    await expectCommands();

    await grid.click();
    await expectChange(['list'], [], ['grid']);
    await list.click();
    await expectMembers(retainedKeys, ['list']);
    await expect(list).toHaveAttribute('aria-pressed', 'true');
    await expectCommands();

    // Properties and children arrive in one snapshot. The final mode applies
    // to the entire incoming collection, including its initial selections.
    await labButton('Seed two selections').click();
    await expectMembers(['first', 'discard', 'kept', 'focus', 'fallback'], ['discard', 'kept']);
    await labButton('Keep one selection').click();
    await expect(group).toHaveJSProperty('selectionMode', 'single-select');
    await expectMembers(['first', 'kept', 'focus', 'fallback'], ['kept']);
    await expectCommands();

    const kept = member('Kept');
    await member('Focus').focus();
    await labButton('Remove focused item').dispatchEvent('click');
    await expect(kept).toBeFocused();
    await expect(kept).toHaveAttribute('tabindex', '0');
    await member('First').focus();
    await labButton('Disable first item').dispatchEvent('click');
    await expect(kept).toBeFocused();
    await expect(kept).toHaveAttribute('tabindex', '0');

    await labButton('Remove selected item').click();
    await expectMembers(['first', 'fallback'], ['fallback']);
    await expect(member('Fallback')).toHaveAttribute('tabindex', '0');
    await expectCommands();
  } finally {
    await context.close();
  }
});
