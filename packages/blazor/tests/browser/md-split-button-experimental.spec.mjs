import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';
import { gateBlazor } from './startup-gates.mjs';

scenario('Experimental MdSplitButton delivers separate Server commands and vetoes activation before the toggle', engines, async ({ browser, browserName }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await gateBlazor(page);
    await page.goto('/md-split-button-experimental');
    await page.waitForFunction(() => typeof window.awcStartBlazor === 'function');
    const region = page.getByTestId('split-button-control');
    await expect(region).toHaveCount(0);

    await page.evaluate(() => window.awcStartBlazor());
    await expect(page.getByTestId('runtime')).toHaveText('Server', { timeout: 120_000 });
    await expect(region.locator('awc-shell')).toHaveAttribute('data-awc-ready', /\battached\b/, { timeout: 120_000 });
    const host = region.locator('awc-split-button');
    const leading = region.getByRole('button', { name: 'Save', exact: true });
    const trailing = region.getByRole('button', { name: 'More save options', exact: true });
    const leadingCommands = page.getByTestId('leading-commands');
    const trailingCommands = page.getByTestId('trailing-commands');
    const trailingResults = page.getByTestId('trailing-results');
    const labButton = name => page.getByRole('button', { name, exact: true });
    const readChecked = () => host.evaluate(element => element.trailingChecked);

    await expect(trailing).toHaveAttribute('aria-expanded', 'false');
    // Element references cross the shadow boundary without a string IDREF.
    // Playwright's DOM description matcher only sees the empty attribute.
    await expect.poll(() => leading.evaluate(button =>
      button.ariaDescribedByElements?.map(element => element.textContent))).toEqual(['Save the current document.']);
    if (browserName === 'chromium') {
      const session = await context.newCDPSession(page);
      try {
        await expect.poll(async () => {
          const { nodes } = await session.send('Accessibility.getFullAXTree');
          return nodes.find(node => !node.ignored && node.role?.value === 'button' && node.name?.value === 'Save')
            ?.description?.value;
        }).toBe('Save the current document.');
      } finally {
        await session.detach();
      }
    }
    await labButton('Toggle popup fixture').click();
    if (await trailing.evaluate(button => 'ariaControlsElements' in button)) {
      const controls = () => trailing.evaluate(button => (button.ariaControlsElements ?? []).map(popup => popup.id));
      await expect.poll(controls).toEqual(['save-menu']);
      await labButton('Toggle popup fixture').click();
      await expect.poll(controls).toEqual([]);
    } else {
      await expect(trailing).toHaveAttribute('aria-controls', 'save-menu');
    }

    await leading.click();
    await leading.press('Enter');
    await trailing.click();
    await trailing.press('Space');
    await trailing.press('Enter');
    await expect(leadingCommands).toHaveText('2');
    await expect(trailingCommands).toHaveText('3');
    await expect(trailingResults).toHaveText('true, false, true');
    await expect(trailing).toHaveAttribute('aria-expanded', 'true');

    // Count public Core events as well as managed commands, so the veto and
    // disabled assertions do not depend on waiting for a missing server event.
    await host.evaluate(element => {
      element.dataset.labActivations = '0';
      const count = () => { element.dataset.labActivations = String(Number(element.dataset.labActivations) + 1); };
      element.addEventListener('mdLeadingClick', count);
      element.addEventListener('mdTrailingClick', count);
    });

    async function pointerClick(button) {
      // Playwright's locator.click waits for aria-disabled to clear.
      const bounds = await button.boundingBox();
      expect(bounds).not.toBeNull();
      await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    }

    await labButton('Toggle disabled').click();
    for (const button of [leading, trailing]) {
      await expect(button).toHaveJSProperty('disabled', true);
      await expect(button).toHaveAttribute('tabindex', '-1');
      expect(await button.evaluate(element => {
        element.focus();
        return element.getRootNode().activeElement === element;
      })).toBe(false);
      await pointerClick(button);
    }
    await expect(host).toHaveAttribute('data-lab-activations', '0');
    expect(await readChecked()).toBe(true);
    await labButton('Toggle disabled').click();

    await labButton('Toggle soft disabled').click();
    for (const button of [leading, trailing]) {
      await expect(button).toHaveJSProperty('disabled', false);
      await expect(button).toHaveAttribute('aria-disabled', 'true');
      await expect(button).toHaveAttribute('tabindex', '0');
      await button.focus();
      await expect(button).toBeFocused();
      await page.keyboard.press('Enter');
      await page.keyboard.press('Space');
      await pointerClick(button);
    }
    await expect(host).toHaveAttribute('data-lab-activations', '0');
    expect(await readChecked()).toBe(true);
    await labButton('Toggle soft disabled').click();
    await expect(trailing).not.toHaveAttribute('aria-disabled', 'true');

    await labButton('Toggle cancellation').click();
    await expect(host).toHaveAttribute('data-cancel', 'true');
    for (const button of [leading, trailing]) {
      await button.click();
      expect(await readChecked()).toBe(true);
      await button.press('Enter');
      expect(await readChecked()).toBe(true);
    }
    await expect(host).toHaveAttribute('data-lab-activations', '0');
    await expect(leadingCommands).toHaveText('2');
    await expect(trailingCommands).toHaveText('3');

    await labButton('Toggle cancellation').click();
    await expect(host).toHaveAttribute('data-cancel', 'false');
    await trailing.click();
    await expect(trailingCommands).toHaveText('4');
    await expect(trailingResults).toHaveText('true, false, true, false');
    await expect(trailing).toHaveAttribute('aria-expanded', 'false');
    await leading.press('Space');
    await expect(leadingCommands).toHaveText('3');
    await expect(host).toHaveAttribute('data-lab-activations', '2');

    await labButton('Rename menu trigger').click();
    const renamedTrailing = region.getByRole('button', { name: 'Save options', exact: true });
    await expect(trailing).toHaveCount(0);
    await expect(renamedTrailing).toHaveAttribute('aria-expanded', 'false');
    await labButton('Apply checked snapshot').click();
    await expect(renamedTrailing).toHaveAttribute('aria-expanded', 'true');
    await expect(trailingCommands).toHaveText('4');
    await expect(host).toHaveAttribute('data-lab-activations', '2');
    await host.evaluate(element => {
      element.dispatchEvent(new CustomEvent('mdLeadingClick'));
      element.dispatchEvent(new CustomEvent('mdTrailingClick', { detail: { checked: true } }));
    });
    await renamedTrailing.press('Enter');
    await expect(leadingCommands).toHaveText('3');
    await expect(trailingResults).toHaveText('true, false, true, false, false');
  } finally {
    await context.close();
  }
});
