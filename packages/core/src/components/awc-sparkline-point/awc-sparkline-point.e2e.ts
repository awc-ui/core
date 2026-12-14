import { newE2EPage } from '@stencil/core/testing';

for (const variant of ['line', 'area', 'bar']) {
  it(`sparkline ${variant} preserves indexed gaps, typed labels, updates and fallback in the browser`, async () => {
    const page = await newE2EPage();
    const scene = async () => page.evaluate(async () => {
      const chart = document.querySelector('awc-sparkline') as any; const result = (await chart.getInstance()).getScene();
      return { values: result.hoverPoints[0]?.values, labels: result.xValues };
    });
    const waitForValues = async (values: (number | null)[]) => {
      await page.waitForChanges();
      await page.waitForFunction(async (expected: (number | null)[]) => {
        const chart = document.querySelector('awc-sparkline') as any; const result = (await chart.getInstance())?.getScene();
        return JSON.stringify(result?.hoverPoints[0]?.values) === JSON.stringify(expected);
      }, { timeout: 10000 }, values);
    };
    try {
      await page.setContent(`<awc-sparkline variant="${variant}" height="100px" style="width:300px;display:block" no-animation show-marks="all">
        <awc-sparkline-point value="0" label='{"$awcPointLabel":"number","value":0}'></awc-sparkline-point>
        <awc-sparkline-point value="null"></awc-sparkline-point>
        <awc-sparkline-point value="8" label=""></awc-sparkline-point>
        <awc-sparkline-point value="99" slot="ignored"></awc-sparkline-point>
        <div><awc-sparkline-point value="88"></awc-sparkline-point></div>
      </awc-sparkline>`);
      await page.evaluate(() => {
        const chart = document.querySelector('awc-sparkline') as any; chart.data = [90]; chart.labels = ['A', 'B', 'C'];
        chart.addEventListener('mdSparkClick', (event: any) => { (window as any).pointClick = event.detail; });
      });
      await waitForValues([0, null, 8]); expect(await scene()).toEqual({ values: [0, null, 8], labels: [0, 'B', ''] });
      const clickAt = await page.evaluate(async () => {
        const chart = document.querySelector('awc-sparkline') as any; const result = (await chart.getInstance()).getScene();
        const canvas = chart.shadowRoot.querySelector('canvas'); const rect = canvas.getBoundingClientRect(); const point = result.hoverPoints[0].byIndex[2];
        return { x: rect.left + point.x, y: rect.top + point.y };
      });
      await page.mouse.click(clickAt.x, clickAt.y); expect(await page.evaluate(() => (window as any).pointClick)).toEqual({ dataIndex: 2, value: 8 });
      await page.evaluate(() => (document.querySelector('awc-sparkline-point[value="8"]') as any).value = 12);
      await waitForValues([0, null, 12]); expect(await page.evaluate(() => document.querySelector('awc-sparkline')!.getAttribute('aria-label'))).toContain('latest 12');
      await page.evaluate(() => {
        const points = document.querySelector('awc-sparkline')!.querySelectorAll(':scope > awc-sparkline-point:not([slot])');
        points[1].setAttribute('value', '4'); points[0].removeAttribute('label'); points[2].removeAttribute('label');
      });
      await waitForValues([0, 4, 12]); expect((await scene()).labels).toEqual(['A', 'B', 'C']);
      await page.evaluate(() => document.querySelector('awc-sparkline')!.querySelectorAll(':scope > awc-sparkline-point:not([slot])')[1].removeAttribute('value'));
      await waitForValues([0, null, 12]);
      await page.evaluate(() => {
        const chart = document.querySelector('awc-sparkline') as any; const points = chart.querySelectorAll(':scope > awc-sparkline-point:not([slot])'); chart.prepend(points[2]);
      });
      await waitForValues([12, 0, null]);
      await page.evaluate(() => {
        const chart = document.querySelector('awc-sparkline') as any; chart.data = [4, null, 9];
        [...chart.children].filter((child: Element) => child.localName === 'awc-sparkline-point').forEach((child: Element) => child.remove());
      });
      await waitForValues([4, null, 9]); expect((await scene()).labels).toEqual(['A', 'B', 'C']);
    } finally { await page.close(); }
  });
}
