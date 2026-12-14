import { newE2EPage } from '@stencil/core/testing';

describe('awc-checkbox (e2e)', () => {
  it('shows prechecked and mixed glyphs immediately and animates a real check', async () => {
    const page = await newE2EPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await page.setContent(`
      <awc-checkbox id="checked" checked aria-label="Checked"></awc-checkbox>
      <awc-checkbox id="mixed" indeterminate aria-label="Mixed"></awc-checkbox>
      <awc-checkbox id="off" aria-label="Unchecked" style="--md-sys-motion-duration-short2: 10s"></awc-checkbox>
    `);

    const initial = await page.evaluate(() => ['checked', 'mixed'].map((id) => {
      const icon = document.getElementById(id)!.shadowRoot!.querySelector('[part="icon"]')!;
      const glyph = icon.firstElementChild!;
      return [glyph.textContent!.trim(), getComputedStyle(icon).opacity, getComputedStyle(glyph).animationName];
    }));
    expect(initial).toEqual([['check', '1', 'none'], ['remove', '1', 'none']]);

    await (await page.find('#off')).click();
    await page.waitForChanges();
    expect(await page.evaluate(() => {
      const glyph = document.getElementById('off')!.shadowRoot!.querySelector('[part="icon"] > span')!;
      const animationName = getComputedStyle(glyph).animationName;
      const motion = glyph.getAnimations().find((animation) =>
        (animation as CSSAnimation).animationName === 'md-checkbox-glyph-in');
      motion?.cancel();
      return { animationName, running: !!motion };
    })).toEqual({ animationName: 'md-checkbox-glyph-in', running: true });
    await page.waitForFunction(() => {
      const glyph = document.getElementById('off')!.shadowRoot!.querySelector('[part="icon"] > span')!;
      return getComputedStyle(glyph).animationName === 'none' && getComputedStyle(glyph).opacity === '1';
    });
  });

  it('does not replay the checked glyph after a batch that returns to checked', async () => {
    const page = await newE2EPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await page.setContent('<awc-checkbox checked aria-label="Checked" style="--md-sys-motion-duration-short2: 10s"></awc-checkbox>');
    await page.waitForFunction(() => document.querySelector('awc-checkbox')!.hasAttribute('data-awc-motion-ready'));

    await page.evaluate(() => {
      const checkbox = document.querySelector('awc-checkbox')!;
      checkbox.indeterminate = true;
      checkbox.indeterminate = false;
    });
    await page.waitForChanges();

    expect(await page.evaluate(() => {
      const checkbox = document.querySelector('awc-checkbox')!;
      const glyph = checkbox.shadowRoot!.querySelector('[part="icon"] > span')!;
      return [checkbox.getAttribute('aria-checked'), glyph.textContent!.trim(), getComputedStyle(glyph).animationName];
    })).toEqual(['true', 'check', 'none']);
  });

  // ─── Form participation (ElementInternals, real browser) ───

  it('submits its value under name only when checked', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <form id="f">
        <awc-checkbox name="agree" value="yes"></awc-checkbox>
      </form>`);
    const read = () =>
      page.evaluate(() => {
        const fd = new FormData(document.getElementById('f') as HTMLFormElement);
        return fd.get('agree');
      });
    expect(await read()).toBeNull(); // unchecked → absent
    await (await page.find('awc-checkbox')).click(); // check
    await page.waitForChanges();
    expect(await read()).toBe('yes'); // checked → submitted
  });

  it('uses "on" as the default submitted value', async () => {
    const page = await newE2EPage();
    await page.setContent(`<form id="f"><awc-checkbox name="opt" checked></awc-checkbox></form>`);
    const val = await page.evaluate(() => new FormData(document.getElementById('f') as HTMLFormElement).get('opt'));
    expect(val).toBe('on');
  });

  it('restores its checked state on form reset', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <form id="f">
        <awc-checkbox name="agree" checked></awc-checkbox>
        <button type="reset" id="r">reset</button>
      </form>`);
    const cb = await page.find('awc-checkbox');
    await cb.click(); // now unchecked
    await page.waitForChanges();
    expect(await cb.getProperty('checked')).toBe(false);
    await (await page.find('#r')).click();
    await page.waitForChanges();
    expect(await cb.getProperty('checked')).toBe(true); // restored to initial
  });

  // ─── nested-interactive regression guard ───

  it('has no native <input> nested inside the role="checkbox" host', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-checkbox name="x"></awc-checkbox>');
    const hasInput = await page.evaluate(
      () => !!document.querySelector('awc-checkbox')!.shadowRoot!.querySelector('input'),
    );
    expect(hasInput).toBe(false);
  });

  // ─── Label association (labelable form-associated element) ───

  it('toggles when the wrapping label text is clicked (native labelable forwarding)', async () => {
    const page = await newE2EPage();
    await page.setContent('<label style="display:inline-flex;gap:12px;align-items:center">Accept terms <awc-checkbox id="c"></awc-checkbox></label>');
    await page.waitForChanges();
    // click the label's text region (left edge), not the checkbox itself
    const box = await page.evaluate(() => {
      const r = document.querySelector('label')!.getBoundingClientRect();
      return { x: r.left + 4, y: r.top + r.height / 2 };
    });
    await page.mouse.click(box.x, box.y);
    await page.waitForChanges();
    expect(await (await page.find('#c')).getProperty('checked')).toBe(true);
  });

  it('derives its accessible name from the wrapping label', async () => {
    const page = await newE2EPage();
    await page.setContent('<label>Accept terms <awc-checkbox></awc-checkbox></label>');
    await page.waitForChanges();
    const snapshot = await page.accessibility.snapshot();
    const findByRole = (node: any): any => {
      if (!node) return null;
      if (node.role === 'checkbox' || node.role === 'CheckBox') return node;
      for (const child of node.children || []) {
        const hit = findByRole(child);
        if (hit) return hit;
      }
      return null;
    };
    const cb = findByRole(snapshot);
    expect(cb).toBeTruthy();
    expect(cb.name).toContain('Accept terms');
  });

  // ─── Keyboard (WAI-ARIA checkbox: Space toggles, Enter reserved for submit) ───

  it('Space toggles, Enter does not', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-checkbox></awc-checkbox>');
    const cb = await page.find('awc-checkbox');
    await cb.focus();
    await page.keyboard.press('Enter');
    await page.waitForChanges();
    expect(await cb.getProperty('checked')).toBe(false);
    await page.keyboard.press(' ');
    await page.waitForChanges();
    expect(await cb.getProperty('checked')).toBe(true);
  });

  it('disabled does not toggle or fire mdChange', async () => {
    const page = await newE2EPage();
    await page.setContent('<awc-checkbox disabled></awc-checkbox>');
    const cb = await page.find('awc-checkbox');
    const spy = await cb.spyOnEvent('mdChange');
    await cb.click();
    await page.waitForChanges();
    expect(await cb.getProperty('checked')).toBe(false);
    expect(spy).not.toHaveReceivedEvent();
  });
});
