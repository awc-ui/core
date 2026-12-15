import { newE2EPage } from '@stencil/core/testing';

describe('awc-segmented-button-set dividers', () => {
  it('overlaps adjacent 1px outlines under a page margin reset in LTR and RTL', async () => {
    const page = await newE2EPage();
    await page.setViewport({ width: 720, height: 360, deviceScaleFactor: 2 });
    await page.setContent(`
      <style>
        * { margin: 0; }
        awc-segmented-button-set { --md-segmented-button-outline-color: #222; }
      </style>
      <awc-segmented-button-set aria-label="Button variant" density="-1">
        <awc-segmented-button value="filled" label="Filled" selected no-checkmark></awc-segmented-button>
        <awc-segmented-button value="tonal" label="Tonal" no-checkmark></awc-segmented-button>
        <awc-segmented-button value="outlined" label="Outlined" no-checkmark disabled></awc-segmented-button>
      </awc-segmented-button-set>
    `);

    async function readDividers(direction: 'ltr' | 'rtl') {
      return page.evaluate(dir => {
        const set = document.querySelector('awc-segmented-button-set')!;
        set.dir = dir;
        const segments = Array.from(set.querySelectorAll('awc-segmented-button'), segment => {
          const box = segment.getBoundingClientRect();
          const outline = getComputedStyle(segment.shadowRoot!.querySelector('.md-segmented-button__outline')!);
          return {
            start: dir === 'rtl' ? -box.right : box.left,
            end: dir === 'rtl' ? -box.left : box.right,
            startBorder: outline.borderInlineStartWidth,
            endBorder: outline.borderInlineEndWidth,
          };
        });
        return [
          [segments[0].end - segments[1].start, segments[0].endBorder, segments[1].startBorder],
          [segments[1].end - segments[2].start, segments[1].endBorder, segments[2].startBorder],
        ];
      }, direction);
    }

    const dividers = [[1, '1px', '1px'], [1, '1px', '0px']];
    expect(await readDividers('ltr')).toEqual(dividers);
    expect(await readDividers('rtl')).toEqual(dividers);
  }, 60000);
});
