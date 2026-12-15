import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';
import { delayServerTransport } from './transport-latency.mjs';

async function openLab(page) {
  await gateBlazor(page);
  await page.goto('/md-segmented-button-set-experimental');
  await page.waitForFunction(() => typeof window.awcStartBlazor === 'function');
  const region = page.getByTestId('segmented-button-set-control');
  await expect(region).toHaveCount(0);

  await page.evaluate(() => window.awcStartBlazor());
  await expect(page.getByTestId('runtime')).toHaveText('Server', { timeout: 120_000 });
  const shell = region.locator('awc-shell');
  await expect(shell).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 120_000 });
  return shell.locator(':scope > awc-segmented-button-set');
}

function expectSelection(set, keys, selected) {
  return expect.poll(() => set.evaluate(element => {
    const children = [...element.children];
    return {
      keys: children.map(child => child.value),
      segments: children.every((child, index) => child.localName === 'awc-segmented-button'
        && child.segmentIndex === index && child.segmentTotal === children.length),
      selected: children.filter(child => child.getAttribute('aria-checked') === 'true').map(child => child.value),
    };
  })).toEqual({ keys, segments: true, selected });
}

function expectModel(page, values) {
  return expect(page.getByTestId('bound-selection')).toHaveText(JSON.stringify(values));
}

async function pressDisabledSegment(page, segment) {
  const box = await segment.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

const baseKeys = ['one', 'hard', 'two', 'soft', 'three'];

scenario('Experimental MdSegmentedButtonSet binds single selection and radio keyboard behavior in Server', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    const set = await openLab(page);
    const radio = name => set.getByRole('radio', { name, exact: true });
    const one = radio('One');
    const two = radio('Two');
    const soft = radio('Soft disabled');
    const hard = radio('Hard disabled');
    const changes = page.getByTestId('binding-changes');
    const modified = page.getByTestId('modified');

    await expect(set).toHaveRole('radiogroup');
    await expect(set).toHaveAccessibleName('View filters');
    await expectSelection(set, baseKeys, ['one']);
    await expectModel(page, ['one']);
    await expect(changes).toHaveText('[]');
    await expect(modified).toHaveText('False');
    await expect(one).toHaveAttribute('tabindex', '0');
    await expect(two).toHaveAttribute('tabindex', '-1');
    await expect(hard).toHaveAttribute('tabindex', '-1');
    await expect(hard).toHaveAttribute('aria-disabled', 'true');
    await expect(soft).toHaveAttribute('aria-disabled', 'true');

    await page.getByRole('button', { name: 'Assign selection', exact: true }).click();
    await expectModel(page, ['extra', 'two', 'one', 'missing']);
    // Single selection projects the first matching member in DOM order.
    await expectSelection(set, baseKeys, ['one']);
    await expect(changes).toHaveText('[]');
    await expect(modified).toHaveText('False');

    await pressDisabledSegment(page, hard);
    await pressDisabledSegment(page, soft);
    await soft.focus();
    await expect(soft).toBeFocused();
    await page.keyboard.press('Space');
    await page.keyboard.press('Enter');
    await expectSelection(set, baseKeys, ['one']);
    await expectModel(page, ['extra', 'two', 'one', 'missing']);
    await expect(changes).toHaveText('[]');
    await expect(modified).toHaveText('False');

    await one.focus();
    await page.keyboard.press('ArrowRight');
    await expect(two).toBeFocused();
    await expect(two).toHaveAttribute('tabindex', '0');
    await expect(one).toHaveAttribute('tabindex', '-1');
    await expectSelection(set, baseKeys, ['two']);
    await expectModel(page, ['two']);
    await expect(changes).toHaveText('[["two"]]');
    await expect(modified).toHaveText('True');
  } finally {
    await context.close();
  }
});

scenario('Experimental MdSegmentedButtonSet reconciles rapid multi-selection, reset, and dynamic members in Server', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  let transport;
  try {
    const page = await context.newPage();
    transport = await delayServerTransport(page);
    const set = await openLab(page);
    const button = name => page.getByRole('button', { name, exact: true });
    const checkbox = name => set.getByRole('checkbox', { name, exact: true });
    const three = checkbox('Three');
    const changes = page.getByTestId('binding-changes');
    const modified = page.getByTestId('modified');

    await button('Use multiple selection').click();
    await expect(set).toHaveRole('group');
    await expect(set).toHaveAccessibleName('View filters');
    await expect(checkbox('One')).toHaveAttribute('aria-checked', 'true');
    const two = checkbox('Two');
    await expect(two).toHaveJSProperty('icon', 'grid_view');
    await expect(two).toHaveJSProperty('ripple', false);
    await expect(two).toHaveJSProperty('noCheckmark', true);
    await expect(two).toHaveJSProperty('density', -1);

    const assigned = ['extra', 'two', 'one', 'missing'];
    await button('Assign selection').click();
    await expectModel(page, assigned);
    await expectSelection(set, baseKeys, ['one', 'two']);

    // Keep focus on a retained segment while the lab updates the member list.
    const originalThree = await three.elementHandle();
    await three.focus();
    await button('Add extra segment').dispatchEvent('click');
    await expectSelection(set, [...baseKeys, 'extra'], ['one', 'two', 'extra']);
    await expect(checkbox('Extra')).toHaveAttribute('aria-checked', 'true');
    await expect(three).toBeFocused();
    await expectModel(page, assigned);
    await expect(changes).toHaveText('[]');

    await button('Remove extra segment').dispatchEvent('click');
    await expectSelection(set, baseKeys, ['one', 'two']);
    await expect(checkbox('Extra')).toHaveCount(0);
    await expect(three).toBeFocused();
    expect(await three.evaluate((element, original) => element === original, originalThree)).toBe(true);
    await expectModel(page, assigned);
    await expect(changes).toHaveText('[]');
    await expect(modified).toHaveText('False');

    const before = transport.measure();
    // Complete all three activations in one browser turn, before any Server reply.
    const drafts = await set.evaluate(element => {
      const drafts = [];
      const record = event => drafts.push({
        values: [...event.detail],
        frozen: Object.isFrozen(event.detail),
        bubbles: event.bubbles,
      });
      element.addEventListener('awc-segmented-set-selection', record);
      try {
        const members = new Map([...element.children].map(child => [child.value, child]));
        for (const key of ['two', 'three', 'two']) members.get(key).click();
      } finally {
        element.removeEventListener('awc-segmented-set-selection', record);
      }
      return drafts;
    });
    const finalValues = ['one', 'two', 'three'];
    expect(drafts).toEqual([
      { values: ['one'], frozen: true, bubbles: false },
      { values: ['one', 'three'], frozen: true, bubbles: false },
      { values: finalValues, frozen: true, bubbles: false },
    ]);
    await expectSelection(set, baseKeys, finalValues);
    await expectModel(page, finalValues);
    await expect.poll(async () => JSON.parse(await changes.innerText()).at(-1)).toEqual(finalValues);
    await expect(modified).toHaveText('True');
    transport.assertUsed(before);

    await button('Reset selection').click();
    await expectModel(page, ['one']);
    await expectSelection(set, baseKeys, ['one']);

    await three.focus();
    await page.keyboard.press('Space');
    await expect(three).toBeFocused();
    await expectSelection(set, baseKeys, ['one', 'three']);
    await expectModel(page, ['one', 'three']);
    await expect.poll(async () => JSON.parse(await changes.innerText()).at(-1)).toEqual(['one', 'three']);
  } finally {
    transport?.stop();
    await context.close();
  }
});

scenario('Experimental MdSegmentedButtonSet submits the latest pending selection in Server', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  let transport;
  try {
    const page = await context.newPage();
    transport = await delayServerTransport(page);
    const set = await openLab(page);
    const before = transport.measure();
    await set.evaluate(element => {
      element.querySelector('awc-segmented-button[value="two"]').click();
      element.querySelector('awc-segmented-button[value="three"]').click();
      element.closest('form').requestSubmit();
    });
    await expectModel(page, ['three']);
    await expect(page.getByTestId('submitted-selections')).toHaveText('[["three"]]');
    await expect(page.getByTestId('modified')).toHaveText('True');
    transport.assertUsed(before);
  } finally {
    transport?.stop();
    await context.close();
  }
});

scenario('MdSegmentedButtonSet keeps labels and dividers intact in a narrow viewport', engines, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 860 }, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    const set = await openLab(page);
    const geometry = () => set.evaluate(element => ({
      pageWidth: document.documentElement.scrollWidth,
      viewportWidth: document.documentElement.clientWidth,
      innerWidth: element.shadowRoot.querySelector('.md-segmented-button-set__segments').clientWidth,
      scrollWidth: element.shadowRoot.querySelector('.md-segmented-button-set__segments').scrollWidth,
      members: [...element.children].map(member => {
        const bounds = member.getBoundingClientRect();
        const label = member.shadowRoot.querySelector('[part="label"]').getBoundingClientRect();
        const outline = member.shadowRoot.querySelector('.md-segmented-button__outline');
        return {
          key: member.value,
          labelFits: label.left >= bounds.left - 1 && label.right <= bounds.right + 1,
          leadingDivider: getComputedStyle(outline).borderInlineStartWidth,
        };
      }),
    }));

    await expect(set.locator('.md-segmented-button-set__segments')).toHaveAttribute('tabindex', '-1');
    await set.evaluate(element => {
      const before = document.createElement('button');
      before.textContent = 'Before segmented choices';
      element.closest('section').prepend(before);
      before.focus();
    });
    await expect(page.getByRole('button', { name: 'Before segmented choices' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(set.getByRole('radio', { name: 'One', exact: true })).toBeFocused();
    for (const dir of ['ltr', 'rtl']) {
      await set.evaluate((element, value) => element.dir = value, dir);
      await expect.poll(async () => {
        const layout = await geometry();
        return {
          pageFits: layout.pageWidth === layout.viewportWidth,
          groupScrollsLocally: layout.scrollWidth > layout.innerWidth,
          labelsFit: layout.members.every(member => member.labelFits),
          enabledNeighborHasDivider: layout.members.find(member => member.key === 'two').leadingDivider === '1px',
        };
      }).toEqual({ pageFits: true, groupScrollsLocally: true, labelsFit: true, enabledNeighborHasDivider: true });

      const first = set.getByRole('radio', { name: 'One', exact: true });
      const last = set.getByRole('radio', { name: 'Three', exact: true });
      await first.focus();
      await page.keyboard.press('End');
      await expect(last).toBeFocused();
      await expect(last).toHaveAttribute('aria-checked', 'true');
      await expect.poll(async () => last.evaluate(button => {
        const container = button.parentElement.getBoundingClientRect();
        const bounds = button.getBoundingClientRect();
        return bounds.left >= container.left - 1 && bounds.right <= container.right + 1;
      })).toBe(true);
      await page.keyboard.press('Home');
      await expect(first).toBeFocused();
      await expect(first).toHaveAttribute('aria-checked', 'true');
      await expect.poll(async () => first.evaluate(button => {
        const container = button.parentElement.getBoundingClientRect();
        const bounds = button.getBoundingClientRect();
        return bounds.left >= container.left - 1 && bounds.right <= container.right + 1;
      })).toBe(true);
    }
  } finally {
    await context.close();
  }
});

scenario('MdSegmentedButtonSet keeps its geometry on disable and consistent divider colors', engines, async ({ browser, browserName }) => {
  const context = await browser.newContext({ viewport: { width: 1000, height: 860 }, forcedColors: browserName === 'chromium' ? 'active' : 'none' });
  try {
    const page = await context.newPage();
    const set = await openLab(page);
    const two = set.getByRole('radio', { name: 'Two', exact: true });
    const dimensions = () => set.evaluate(element => ({
      width: element.getBoundingClientRect().width,
      edges: [...element.children].map(member => member.getBoundingClientRect().left),
    }));
    const normal = await dimensions();

    const color = await two.evaluate(member => {
      const outline = getComputedStyle(member.shadowRoot.querySelector('.md-segmented-button__outline'));
      return { top: outline.borderTopColor, leading: outline.borderInlineStartColor, forced: matchMedia('(forced-colors: active)').matches };
    });
    expect(color.forced).toBe(browserName === 'chromium');
    expect(color.leading).toBe(color.top);
    const edges = await set.evaluate(element => {
      element.style.setProperty('--md-segmented-button-container-color', 'white');
      const [enabled, disabled] = element.children;
      return {
        enabledLayer: Number(getComputedStyle(enabled).zIndex) || 0,
        disabledLayer: Number(getComputedStyle(disabled).zIndex) || 0,
        disabledDivider: getComputedStyle(disabled.shadowRoot.querySelector('.md-segmented-button__outline')).borderInlineStartWidth,
      };
    });
    expect(edges.enabledLayer).toBeGreaterThan(edges.disabledLayer);
    if (color.forced) expect(edges.disabledDivider).toBe('1px');

    await page.emulateMedia({ forcedColors: 'none', reducedMotion: 'reduce' });
    await set.evaluate(element => {
      element.style.setProperty('--md-segmented-button-selected-container-color', 'white');
      element.style.setProperty('--md-segmented-button-outline-color', 'rgb(195, 0, 100)');
    });
    for (const dir of ['ltr', 'rtl']) {
      const seams = await set.evaluate((element, direction) => {
        element.dir = direction;
        const [, hard, enabled, soft] = [...element.children].map(member => member.getBoundingClientRect());
        const start = direction === 'ltr' ? enabled.left : enabled.right - 1;
        const end = direction === 'ltr' ? enabled.right - 1 : enabled.left;
        return [[start, hard], [end, soft]].map(([x, disabled]) => ({
          x: Math.round(x) - 2,
          y: Math.ceil(Math.max(enabled.top, disabled.top)) + 6,
          width: 5,
          height: 3,
        }));
      }, dir);
      for (const clip of seams) {
        const screenshot = await page.screenshot({ clip, scale: 'css' });
        const visible = await page.evaluate(async png => {
          const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), character => character.charCodeAt(0))], { type: 'image/png' }));
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const context = canvas.getContext('2d');
          context.drawImage(image, 0, 0);
          image.close();
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          for (let index = 0; index < pixels.length; index += 4) {
            if (pixels[index] === 195 && pixels[index + 1] === 0 && pixels[index + 2] === 100) return true;
          }
          return false;
        }, screenshot.toString('base64'));
        expect(visible, `enabled border pixels at ${dir} seam x=${clip.x + 2}`).toBe(true);
      }
    }
    await set.evaluate(element => { element.dir = 'ltr'; });

    await page.keyboard.press('Tab');
    await two.focus();
    await expect(two).toHaveCSS('z-index', '2');
    const soft = set.getByRole('radio', { name: 'Soft disabled', exact: true });
    await soft.focus();
    await expect(soft).toHaveCSS('z-index', '2');

    await two.evaluate(member => member.disabled = true);
    await expect(two).toBeDisabled();
    expect(await dimensions()).toEqual(normal);

    await two.evaluate(member => {
      const wrapper = document.createElement('div');
      wrapper.id = 'detached-segment-fixture';
      document.querySelector('main').append(wrapper);
      wrapper.append(member);
    });
    const detached = page.locator('#detached-segment-fixture').getByRole('radio', { name: 'Two', exact: true });
    await expect(detached).toHaveJSProperty('segmentTotal', 1);
    await expect(detached).toHaveClass(/md-segmented-button--first/);
    await expect(detached).toHaveClass(/md-segmented-button--last/);
    expect(await detached.evaluate(member => getComputedStyle(member).marginInlineStart)).toBe('0px');
  } finally {
    await context.close();
  }
});
