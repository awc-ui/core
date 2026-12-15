import { newE2EPage } from '@stencil/core/testing';

it('pie descriptors update nested rings, keyboard payloads, slot membership and legacy fallback in the browser', async () => {
  const page = await newE2EPage();
  const waitForLabels = async (labels: string[]) => {
    await page.waitForChanges();
    try {
      await page.waitForFunction(async (expected: string[]) => {
        const chart = document.querySelector('awc-pie-chart') as any;
        const scene = (await chart.getInstance())?.getScene();
        // A single-slice pie intentionally hides its redundant legend.
        if (expected.length === 1) return scene?.slices.length === 1 && chart.shadowRoot.querySelector('table')?.textContent.includes(expected[0]);
        return JSON.stringify(scene?.legend.map((item: any) => item.label)) === JSON.stringify(expected);
      }, { timeout: 10000 }, labels);
    } catch (error) {
      const actual = await page.evaluate(async () => {
        const chart = document.querySelector('awc-pie-chart') as any;
        return { data: chart.data, labels: (await chart.getInstance())?.getScene()?.legend.map((item: any) => item.label), children: [...chart.children].map((child: Element) => ({ tag: child.localName, slot: child.getAttribute('slot'), label: child.getAttribute('label') })), table: chart.shadowRoot.querySelector('table')?.textContent };
      });
      throw new Error(`Expected pie labels ${JSON.stringify(labels)}, actual ${JSON.stringify(actual)}: ${String(error)}`);
    }
  };
  try {
    await page.setContent(`<awc-pie-chart label="Revenue" height="320px" style="width:500px;display:block" no-animation>
      <awc-pie-slice label="Retail" value="60" slice-id="retail" child-slices='[{"label":"Fallback child","value":7}]'>
        <awc-pie-slice label="Online" value="40" slice-id="online"><awc-pie-slice label="Mobile" value="25" slice-id="mobile"></awc-pie-slice></awc-pie-slice>
      </awc-pie-slice>
      <awc-pie-slice label="Wholesale" value="40" slice-id="wholesale"></awc-pie-slice>
      <awc-pie-slice label="Ignored" value="99" slot="header"></awc-pie-slice>
      <div><awc-pie-slice label="Wrapped" value="99"></awc-pie-slice></div>
    </awc-pie-chart>`);
    await page.evaluate(() => {
      const chart = document.querySelector('awc-pie-chart') as any;
      chart.data = [{ label: 'Legacy', value: 9 }];
      chart.addEventListener('mdSliceClick', (event: any) => { (window as any).sliceClick = { dataIndex: event.detail.dataIndex, seriesId: event.detail.seriesId, value: event.detail.value }; });
    });
    await waitForLabels(['Retail', 'Online', 'Mobile', 'Wholesale']);
    expect(await page.evaluate(() => document.querySelector('awc-pie-chart')!.shadowRoot!.querySelector('table')!.textContent)).toContain('Retail');
    await page.evaluate(() => Object.assign(document.querySelector('[slice-id="mobile"]')!, { label: 'Mobile updated', value: 27 }));
    await waitForLabels(['Retail', 'Online', 'Mobile updated', 'Wholesale']);
    const plot = await page.find('awc-pie-chart >>> [part="canvas"]'); await plot.focus();
    for (const key of ['Home', 'ArrowRight', 'ArrowRight', 'Enter']) await page.keyboard.press(key as any);
    expect(await page.evaluate(() => (window as any).sliceClick)).toEqual({ dataIndex: 2, seriesId: 'mobile', value: 27 });
    await page.evaluate(() => document.querySelector('[slice-id="online"]')!.remove());
    await waitForLabels(['Retail', 'Fallback child', 'Wholesale']);
    await page.evaluate(() => document.querySelector('awc-pie-chart')!.prepend(document.querySelector('[slice-id="wholesale"]')!));
    await waitForLabels(['Wholesale', 'Retail', 'Fallback child']);
    await page.evaluate(() => document.querySelector('[slice-id="wholesale"]')!.setAttribute('slot', 'header'));
    await waitForLabels(['Retail', 'Fallback child']);
    await page.evaluate(() => {
      const chart = document.querySelector('awc-pie-chart') as any; chart.data = [{ label: 'Latest fallback', value: 77 }];
      [...chart.children].filter((child: Element) => child.localName === 'awc-pie-slice').forEach((child: Element) => child.remove());
    });
    await waitForLabels(['Latest fallback']);
    expect(await page.evaluate(() => document.querySelector('awc-pie-chart')!.shadowRoot!.querySelector('table')!.textContent)).toContain('77');
  } finally { await page.close(); }
});

it('both descriptors remain nonvisual outside charts, including nested slices and authored text', async () => {
  const page = await newE2EPage();
  try {
    await page.setContent('<awc-pie-slice style="width:200px;height:80px">Hidden slice<awc-pie-slice>Hidden nested</awc-pie-slice></awc-pie-slice><awc-sparkline-point style="width:200px;height:80px">Hidden point</awc-sparkline-point>');
    await page.waitForChanges();
    expect(await page.evaluate(() => [...document.querySelectorAll('awc-pie-slice,awc-sparkline-point')].map(element => {
      const rect = element.getBoundingClientRect(); return { display: getComputedStyle(element).display, width: rect.width, height: rect.height };
    }))).toEqual([{ display: 'none', width: 0, height: 0 }, { display: 'none', width: 0, height: 0 }, { display: 'none', width: 0, height: 0 }]);
  } finally { await page.close(); }
});
