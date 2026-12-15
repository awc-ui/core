import { newE2EPage } from '@stencil/core/testing';

describe('awc-slider responsive sizing', () => {
  it('horizontal slider fills its container width', async () => {
    const page = await newE2EPage();
    await page.setContent(`<div style="width:600px;"><awc-slider value="50"></awc-slider></div>`);
    await page.waitForChanges();
    const w = await page.evaluate(() =>
      Math.round(document.querySelector('awc-slider')!.getBoundingClientRect().width),
    );
    expect(w).toBe(600);
  }, 60000);

  it('keeps horizontal value indicators within a clipped card in LTR and RTL', async () => {
    const page = await newE2EPage();
    await page.setViewport({ width: 375, height: 640, deviceScaleFactor: 2 });
    await page.setContent(`
      <div id="card" style="inline-size: 180px; padding: 16px; overflow: hidden; border-radius: 24px;">
        <awc-slider value-indicator aria-label="Brightness"></awc-slider>
        <awc-slider range labeled aria-label="Brightness range"></awc-slider>
      </div>
    `);

    for (const dir of ['ltr', 'rtl']) {
      for (const value of [0, 50, 100]) {
        await page.evaluate(({ dir, value }) => {
          document.getElementById('card')!.dir = dir;
          document.querySelector<HTMLAwcSliderElement>('awc-slider:not([range])')!.value = value;
        }, { dir, value });
        await page.waitForChanges();

        const sliders = await page.evaluate(() => {
          const center = (rect: DOMRect) => (rect.left + rect.right) / 2;
          return Array.from(document.querySelectorAll('awc-slider'), slider => {
            const rail = slider.shadowRoot!.querySelector('.md-slider__rail')!.getBoundingClientRect();
            return Array.from(slider.shadowRoot!.querySelectorAll('.md-slider__thumb'), thumb => {
              const label = thumb.querySelector('[part="value-indicator"]')!;
              const labelRect = label.getBoundingClientRect();
              const knob = thumb.querySelector('[part="thumb-knob"]')!.getBoundingClientRect();
              return {
                text: label.textContent!.trim(),
                thumbOffset: center(knob) - rail.left,
                labelOffset: center(labelRect) - center(knob),
                railWidth: rail.width,
                visible: labelRect.left >= rail.left - 0.02 && labelRect.right <= rail.right + 0.02,
              };
            });
          });
        });

        for (const [thumbs, expectedValues] of [[sliders[0], [value]], [sliders[1], [0, 100]]] as const) {
          thumbs.forEach((thumb, index) => {
            const expected = expectedValues[index];
            const percentFromLeft = dir === 'rtl' ? 100 - expected : expected;
            expect(thumb.text).toBe(String(expected));
            expect(thumb.visible).toBe(true);
            expect(thumb.thumbOffset).toBeCloseTo(thumb.railWidth * percentFromLeft / 100);
            if (expected === 50) expect(thumb.labelOffset).toBeCloseTo(0);
          });
        }
      }
    }
  }, 60000);

  it('vertical full-height fills a definite-height parent, falls back otherwise', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <div id="tall" style="height:360px;">
        <awc-slider orientation="vertical" full-height value="50"></awc-slider>
      </div>
      <div id="auto" style="display:inline-block;">
        <awc-slider orientation="vertical" full-height value="50"></awc-slider>
      </div>
      <div id="fixed" style="display:inline-block;">
        <awc-slider orientation="vertical" value="50"></awc-slider>
      </div>
    `);
    await page.waitForChanges();
    const r = await page.evaluate(() => {
      const h = (sel: string) =>
        Math.round(document.querySelector(sel)!.getBoundingClientRect().height);
      return { tall: h('#tall awc-slider'), auto: h('#auto awc-slider'), fixed: h('#fixed awc-slider') };
    });
    // Fills the 360px parent.
    expect(r.tall).toBe(360);
    // Indefinite-height parent → small usable floor (88px), not 0 (no collapse).
    expect(r.auto).toBe(88);
    // Without full-height it stays the fixed track length.
    expect(r.fixed).toBe(200);
  }, 60000);

  it('shrinks to fit a small container instead of overflowing / clipping (the reported bug)', async () => {
    const page = await newE2EPage();
    await page.setContent(`
      <div id="box" style="height:120px; overflow:auto;">
        <awc-slider id="s" orientation="vertical" full-height value="40"></awc-slider>
      </div>
    `);
    await page.waitForChanges();
    const r = await page.evaluate(() => {
      const box = document.getElementById('box')!;
      const sr = document.getElementById('s')!.shadowRoot!;
      const h = (el: Element) => Math.round(el.getBoundingClientRect().height);
      const host = document.getElementById('s')!;
      const rail = sr.querySelector('.md-slider__rail')!;
      const thumb = sr.querySelector('.md-slider__thumb')!;
      return {
        host: h(host),
        rail: h(rail),
        // Thumb must stay within the container (not clipped below it).
        thumbBottom: Math.round(thumb.getBoundingClientRect().bottom),
        boxBottom: Math.round(box.getBoundingClientRect().bottom),
        scrolls: box.scrollHeight > box.clientHeight + 1,
      };
    });
    expect(r.host).toBe(120); // fits the box exactly — no 200px overflow
    expect(r.rail).toBeLessThanOrEqual(120); // rail shrank too
    expect(r.scrolls).toBe(false); // nothing clipped / no scrollbar
    expect(r.thumbBottom).toBeLessThanOrEqual(r.boxBottom + 1); // thumb inside the box
  }, 60000);

  it('the visible rail (not just the host) fills the container at full-height', async () => {
    const page = await newE2EPage();
    await page.setContent(
      `<div style="height:360px;"><awc-slider id="s" orientation="vertical" full-height value="40"></awc-slider></div>`,
    );
    await page.waitForChanges();
    const rail = await page.evaluate(() =>
      Math.round(
        document
          .getElementById('s')!
          .shadowRoot!.querySelector('.md-slider__rail')!
          .getBoundingClientRect().height,
      ),
    );
    // The rail used to be pinned at the 200px track length even when the host grew.
    expect(rail).toBeGreaterThan(330);
  }, 60000);

  it('dragging maps to value across the responsive height', async () => {
    const page = await newE2EPage();
    await page.setContent(
      `<div style="height:360px;"><awc-slider id="s" orientation="vertical" full-height value="50"></awc-slider></div>`,
    );
    await page.waitForChanges();
    const rect = await page.evaluate(() => {
      const r = document
        .getElementById('s')!
        .shadowRoot!.querySelector('.md-slider__rail')!
        .getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, midX: Math.round(r.left + r.width / 2) };
    });
    // Click near the top of the (tall) rail → value should go high.
    await page.mouse.click(rect.midX, Math.round(rect.top + 8));
    await page.waitForChanges();
    const high = await page.evaluate(() => (document.getElementById('s') as any).value);
    expect(high).toBeGreaterThan(85);
    // Click near the bottom → value should go low.
    await page.mouse.click(rect.midX, Math.round(rect.bottom - 8));
    await page.waitForChanges();
    const low = await page.evaluate(() => (document.getElementById('s') as any).value);
    expect(low).toBeLessThan(15);
  }, 60000);
});
