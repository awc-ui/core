import { test, expect } from '@playwright/test';
import { allEngineOptions } from './scenario.mjs';

test('radio preview uses one direct Core group and preserves native keyboard and reset semantics', allEngineOptions, async ({ page }) => {
  await page.goto('/md-radio-experimental');
  const group = page.getByRole('radiogroup', { name: 'Shipping method' });
  await expect(group).toHaveAttribute('data-awc-radio-ready', '');
  const radios = group.locator(':scope > awc-radio');
  await expect(radios).toHaveCount(5);
  await expect(page.locator('md-radio-group')).toHaveCount(0);
  await expect(group.locator('awc-shell')).toHaveCount(0);
  const readForm = () => page.locator('#radio-form').evaluate(form => [...new FormData(form).entries()]);
  const a = group.getByRole('radio', { name: 'a', exact: true });
  const b = group.getByRole('radio', { name: 'b', exact: true });
  const c = group.getByRole('radio', { name: 'c', exact: true });
  const choiceName = 'choice["]';
  await expect(a).toHaveAttribute('aria-checked', 'true');
  await expect.poll(readForm).toEqual([[choiceName, 'on']]);

  await a.focus();
  await a.press('ArrowRight');
  await expect(b).toBeFocused();
  await expect(b).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('selection')).toHaveText('b');
  await expect(page.getByTestId('changes')).toHaveText('1');
  await expect.poll(readForm).toEqual([[choiceName, 'same']]);

  await b.evaluate(node => { window.savedRadio = node; });
  await page.getByRole('button', { name: 'Reverse radios' }).click();
  await expect.poll(() => radios.evaluateAll(elements => elements.map(element => element.getAttribute('aria-label'))))
    .toEqual(['c', 'b', 'soft', 'hard', 'a']);
  expect(await b.evaluate(node => window.savedRadio === node)).toBe(true);

  await page.getByRole('button', { name: 'Reset form' }).click();
  await expect(a).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('selection')).toHaveText('a');
  await expect(page.getByTestId('changes')).toHaveText('1');
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await expect(page.getByTestId('selection')).toHaveText('(none)');
  await expect(c).toHaveAttribute('tabindex', '0');
  await expect.poll(() => page.locator('#radio-form').evaluate(form => form.checkValidity())).toBe(false);
  await page.getByRole('button', { name: 'Reset form' }).click();
  await expect(a).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('selection')).toHaveText('a');

  await page.getByRole('button', { name: 'Toggle A' }).click();
  await expect(a).toHaveCount(0);
  await expect(c).toHaveAttribute('tabindex', '0');
  await expect.poll(readForm).toEqual([]);
  await page.getByRole('button', { name: 'Select C through Core' }).click();
  await expect(c).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('selection')).toHaveText('c');
  await expect(page.getByTestId('changes')).toHaveText('2');

  const standalone = page.getByRole('radio', { name: 'Receipt' });
  await standalone.click();
  await expect(page.getByTestId('standalone')).toHaveText('True');
  await expect.poll(readForm).toEqual([[choiceName, 'same'], ['receipt', 'on']]);
  await page.getByRole('button', { name: 'Reset form' }).click();
  await expect(page.getByTestId('standalone')).toHaveText('False');
  await expect(page.getByTestId('selection')).toHaveText('(none)');
  await expect(c).toHaveAttribute('tabindex', '0');
});

async function holdExpressDelivery(page) {
  await page.addInitScript(() => {
    const original = WebSocket.prototype.send;
    const decoder = new TextDecoder();
    const held = [];
    let armed = false;
    window.radioSubmitProbe = {
      arm() { armed = true; },
      count() { return held.length; },
      release() {
        armed = false;
        for (const [socket, data] of held.splice(0)) original.call(socket, data);
      },
    };
    WebSocket.prototype.send = function (data) {
      const text = typeof data === 'string' ? data :
        ArrayBuffer.isView(data) || data instanceof ArrayBuffer ? decoder.decode(data) : '';
      if (armed && text.includes('mdChange') && text.includes('generation') && text.includes('express')) {
        held.push([this, data]);
        return;
      }
      return original.call(this, data);
    };
  });
}

test('EditForm saves the selected key once when actual Server radio delivery is held', allEngineOptions, async ({ page }) => {
  await holdExpressDelivery(page);
  await page.goto('/md-radio-experimental');
  const group = page.getByRole('radiogroup', { name: 'Delivery choice' });
  await expect(group).toHaveAttribute('data-awc-radio-ready', '');
  await page.evaluate(() => {
    window.radioSubmitProbe.arm();
    const form = document.querySelector('#radio-edit-form');
    form.querySelector('awc-radio[value=express]').click();
  });
  // Separate transport flushes so SignalR cannot batch the submit with the held radio frame.
  await expect.poll(() => page.evaluate(() => window.radioSubmitProbe.count())).toBe(1);
  await page.locator('#radio-edit-form').evaluate(form => form.requestSubmit(form.querySelector('button[type=submit]')));
  // Give an unprotected submit time to cross the real SignalR connection.
  await page.waitForTimeout(300);
  const saved = await page.evaluate(() => ({
    count: document.querySelector('[data-testid=saves]').textContent,
    choice: document.querySelector('[data-testid=saved-choice]').textContent,
  }));
  expect(saved).toEqual({ count: '0', choice: '' });
  await page.evaluate(() => window.radioSubmitProbe.release());
  await expect(page.getByTestId('saved-choice')).toHaveText('express');
  await expect(page.getByTestId('saves')).toHaveText('1');
  await expect(page.getByTestId('delivery-changes')).toHaveText('1');
});

test('a held Server command cannot select a replacement with the same member key', allEngineOptions, async ({ page }) => {
  await holdExpressDelivery(page);
  await page.goto('/md-radio-experimental');
  const group = page.getByRole('radiogroup', { name: 'Delivery choice' });
  await expect(group).toHaveAttribute('data-awc-radio-ready', '');
  await page.evaluate(() => {
    window.radioSubmitProbe.arm();
    document.querySelector('#radio-edit-form awc-radio[value=express]').click();
  });
  await expect.poll(() => page.evaluate(() => window.radioSubmitProbe.count())).toBe(1);
  await page.getByRole('button', { name: 'Replace express' }).click();
  const replacement = group.getByRole('radio', { name: 'Replacement express delivery' });
  await expect(replacement).toHaveAttribute('aria-checked', 'false');
  await page.evaluate(() => window.radioSubmitProbe.release());
  await page.getByRole('button', { name: 'Save delivery' }).click();
  await expect(page.getByTestId('saved-choice')).toHaveText('standard');
  await expect(page.getByTestId('saves')).toHaveText('1');
  await expect(page.getByTestId('delivery-changes')).toHaveText('0');
  await expect(replacement).toHaveAttribute('aria-checked', 'false');
});

for (const retryFrom of ['group', 'standalone']) {
  test(`a radio Core 404 exposes scoped Retry and cleans up on removal (retry from ${retryFrom})`, allEngineOptions, async ({ page }) => {
    const moduleUrl = url => /\/core\/components\/awc-radio(?:\.[^/.]+)?\.js$/.test(url.pathname);
    const rejectModule = route => route.fulfill({ status: 404, contentType: 'text/javascript', body: '' });
    await page.route(moduleUrl, rejectModule);
    await Promise.all([
      page.waitForResponse(response => moduleUrl(new URL(response.url())) && response.status() === 404),
      page.goto('/md-radio-experimental'),
    ]);

    const shipping = page.locator('#radio-form [data-awc-radio-group-id]');
    const standalone = page.locator('#radio-form awc-shell[data-awc-kind=awc-radio] > awc-radio');
    const groupFailure = page.locator('#radio-form awc-shell[data-awc-kind=div] + [data-awc-startup-failure]');
    const standaloneFailure = page.locator('#radio-form awc-shell[data-awc-kind=awc-radio] > [data-awc-startup-failure]');
    const deliveryFailure = page.locator('#radio-edit-form [data-awc-startup-failure]');
    for (const failure of [groupFailure, standaloneFailure, deliveryFailure]) {
      await expect(failure).toHaveAttribute('role', 'alert');
      await expect(failure).toContainText('Could not load');
      await expect(failure.getByRole('button', { name: 'Retry' })).toBeVisible();
    }
    await expect(shipping).toHaveAttribute('inert', /.*/);
    await expect(standalone).toHaveAttribute('inert', /.*/);
    await expect(page.getByRole('radio')).toHaveCount(0);

    // A render outside the failed radios can still run, and does not add another notice.
    await page.getByRole('button', { name: 'Replace express' }).click();
    await expect(page.locator('#radio-edit-form awc-radio[aria-label="Replacement express delivery"]')).toHaveCount(1);
    const failures = page.locator('[data-awc-startup-failure]');
    await expect(failures).toHaveCount(3);

    const dispose = retryFrom === 'group' ? standalone : shipping;
    await dispose.evaluate(root => {
      window.disposedRadio = root;
      root.remove();
    });
    await expect(failures).toHaveCount(2);
    await expect.poll(() => page.evaluate(() => ({
      inert: window.disposedRadio.inert,
      failed: window.disposedRadio.hasAttribute('data-awc-radio-failed'),
    }))).toEqual({ inert: false, failed: false });
    await expect(deliveryFailure).toBeVisible();

    const failure = retryFrom === 'group' ? groupFailure : standaloneFailure;
    const retry = failure.getByRole('button', { name: 'Retry', exact: true });
    await retry.focus();
    await expect(retry).toBeFocused();
    await page.unroute(moduleUrl, rejectModule);
    await retry.click();

    await expect(failures).toHaveCount(0);
    const group = page.getByRole('radiogroup', { name: 'Shipping method' });
    await expect(group.getByRole('radio', { name: 'a', exact: true })).toHaveAttribute('aria-checked', 'true');
    const receipt = page.getByRole('radio', { name: 'Receipt' });
    await receipt.click();
    await expect(page.getByTestId('standalone')).toHaveText('True');
    await expect(page.getByRole('radio', { name: 'Standard delivery' })).toHaveAttribute('aria-checked', 'true');
  });
}

// Check the actual circle and every line of visible label text, including clipping
// ancestors. Accessible names and document scrollWidth cannot detect this bug.
async function expectRadioLabelGeometry(page, names) {
  const radios = page.locator('.radio-lab awc-radio');
  await expect(radios).toHaveCount(names.length);
  for (const name of names) {
    const radio = page.getByRole('radio', { name, exact: true });
    await expect(radio).toBeVisible();
    await expect.poll(() => radio.evaluate(host => {
      const failures = [];
      const bounds = host.getBoundingClientRect();
      const inside = (inner, outer, x = true, y = true) =>
        (!x || inner.left >= outer.left - 1 && inner.right <= outer.right + 1) &&
        (!y || inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1);
      const visibleWithinAncestors = (rect, element) => {
        for (let ancestor = element; ancestor;
          ancestor = ancestor.parentElement ?? ancestor.getRootNode().host) {
          const style = getComputedStyle(ancestor);
          const clips = value => /hidden|clip|auto|scroll/.test(value);
          if (style.visibility !== 'visible' || Number(style.opacity) <= 0 ||
              !inside(rect, ancestor.getBoundingClientRect(), clips(style.overflowX), clips(style.overflowY)))
            return false;
        }
        return true;
      };
      const circleElement = host.shadowRoot?.querySelector('[part="outer-circle"]');
      const circle = circleElement?.getBoundingClientRect();
      const center = rect => ({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
      if (!circle || Math.abs(circle.width - 20) > 1 || Math.abs(circle.height - 20) > 1 ||
          Math.abs(center(circle).x - center(bounds).x) > 1 ||
          Math.abs(center(circle).y - center(bounds).y) > 1) failures.push('circle is clipped or off-center');
      if (circle && !visibleWithinAncestors(circle, circleElement))
        failures.push('circle is hidden or clipped by an ancestor');
      const labels = [...document.querySelectorAll('label')].filter(label => label.control === host);
      if (labels.length !== 1) return [...failures, `expected one native label, got ${labels.length}`];
      const label = labels[0];
      if (!host.id || label.htmlFor !== host.id) failures.push('missing explicit public label association');
      if (label.textContent.trim() !== host.getAttribute('aria-label')) failures.push('incomplete label text');
      const text = label.querySelector(':scope > span') ?? label;
      const range = document.createRange();
      range.selectNodeContents(text);
      const lines = [...range.getClientRects()];
      const textBounds = range.getBoundingClientRect();
      if (!lines.length || textBounds.width < 1 || textBounds.height < 1) failures.push('empty visible label');
      if (textBounds.left < bounds.right || Math.abs(center(textBounds).y - center(bounds).y) > 2)
        failures.push('label is not aligned beside its radio');
      for (const line of lines) {
        if (!inside(line, label.getBoundingClientRect()) ||
            !inside(line, host.closest('.control-card').getBoundingClientRect()) ||
            line.left < 0 || line.right > window.innerWidth) failures.push('label text exceeds its available space');
        if (!visibleWithinAncestors(line, text))
          failures.push('label text is hidden or clipped by an ancestor');
      }
      return failures;
    }), `${name}: complete circle and native label geometry`).toEqual([]);
  }
}

for (const width of [402, 1280]) {
  test(`radio native labels remain complete and aligned through interaction at ${width}px`, allEngineOptions, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/md-radio-experimental');
    const shipping = page.getByRole('radiogroup', { name: 'Shipping method' });
    const delivery = page.getByRole('radiogroup', { name: 'Delivery choice' });
    for (const group of [shipping, delivery]) {
      await expect(group).toHaveAttribute('data-awc-radio-ready', '');
      expect(await group.evaluate(node => getComputedStyle(node).display)).not.toBe('contents');
      await expect(group.locator(':scope > :not(awc-radio)')).toHaveCount(0);
    }
    await expect(page.getByRole('radio')).toHaveCount(8);
    await page.evaluate(() => document.fonts.ready.then(() => null));
    const screenshot = async name => {
      const path = testInfo.outputPath(`${name}-${width}.png`);
      await page.screenshot({ path, fullPage: true });
      await testInfo.attach(name, { path, contentType: 'image/png' });
    };
    await screenshot('initial');
    const names = ['a', 'hard', 'soft', 'b', 'c', 'Receipt', 'Standard delivery', 'Express delivery'];
    await expectRadioLabelGeometry(page, names);

    const radio = name => shipping.getByRole('radio', { name, exact: true });
    const label = async control => page.locator(`label[for="${await control.getAttribute('id')}"]`);
    // Click real native labels outside the JS-owned group; no dispatchEvent or Core calls.
    await (await label(radio('b'))).click();
    await expect(page.getByTestId('selection')).toHaveText('b');
    await expect(page.getByTestId('changes')).toHaveText('1');
    for (const name of ['hard', 'soft']) {
      const disabledLabel = await label(radio(name));
      await disabledLabel.scrollIntoViewIfNeeded();
      const bounds = await disabledLabel.boundingBox();
      // Locator.click refuses disabled associated controls. A real pointer click
      // on their visible label must still leave the native selection unchanged.
      await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      await expect(radio(name)).toHaveAttribute('aria-disabled', 'true');
      await expect(radio(name)).toHaveAttribute('aria-checked', 'false');
    }
    await expect(page.getByTestId('selection')).toHaveText('b');
    await expect(page.getByTestId('changes')).toHaveText('1');
    await expect(radio('hard')).toHaveAttribute('tabindex', '-1');
    await radio('soft').focus();
    await expect(radio('soft')).toBeFocused();
    await radio('soft').press(' ');
    await expect(page.getByTestId('selection')).toHaveText('b');
    await expect(page.getByTestId('changes')).toHaveText('1');
    await radio('b').focus();
    await radio('b').press('ArrowLeft');
    await expect(radio('a')).toBeFocused();
    await expect(page.getByTestId('selection')).toHaveText('a');
    await expect(page.getByTestId('changes')).toHaveText('2');

    await page.getByRole('button', { name: 'Reverse radios' }).click();
    await expect.poll(() => shipping.locator(':scope > awc-radio').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label'))))
      .toEqual(['c', 'b', 'soft', 'hard', 'a']);
    await expectRadioLabelGeometry(page, names);
    await (await label(radio('c'))).click();
    await expect(page.getByTestId('selection')).toHaveText('c');
    await radio('c').focus();
    await radio('c').press('ArrowRight');
    await expect(radio('b')).toBeFocused();
    await expect(page.getByTestId('selection')).toHaveText('b');
    await expect(page.getByTestId('changes')).toHaveText('4');
    await screenshot('reordered');

    await page.getByRole('button', { name: 'Toggle A' }).click();
    await expect(radio('a')).toHaveCount(0);
    await expect(page.locator('label[for="shipping-radio-a"]')).toHaveCount(0);
    await expectRadioLabelGeometry(page, names.filter(name => name !== 'a'));
    await page.getByRole('button', { name: 'Toggle A' }).click();
    await expectRadioLabelGeometry(page, names);

    const receipt = page.getByRole('radio', { name: 'Receipt', exact: true });
    await page.locator(`label[for="${await receipt.getAttribute('id')}"] > span`).click();
    await expect(receipt).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('standalone')).toHaveText('True');
    await page.getByRole('button', { name: 'Reset form' }).click();
    await expect(page.getByTestId('standalone')).toHaveText('False');

    await page.getByRole('button', { name: 'Replace express' }).click();
    const replacement = delivery.getByRole('radio', { name: 'Replacement express delivery', exact: true });
    await expect(replacement).toHaveAttribute('aria-checked', 'false');
    await expectRadioLabelGeometry(page, [...names.slice(0, -1), 'Replacement express delivery']);
    await (await label(replacement)).click();
    await expect(replacement).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Save delivery' }).click();
    await expect(page.getByTestId('saved-choice')).toHaveText('express');
    await expect(page.getByTestId('delivery-changes')).toHaveText('1');
    await screenshot('replacement');
  });
}
