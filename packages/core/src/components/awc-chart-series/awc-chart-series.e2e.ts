import { newE2EPage, type E2EPage } from '@stencil/core/testing';

async function waitForLabels(page: E2EPage, tag: string, labels: string[]) {
  await page.waitForChanges();
  await page.waitForFunction(async (tagName: string, expected: string[]) => {
    const chart = document.querySelector(tagName) as any;
    const scene = (await chart?.getInstance())?.getScene();
    const table = chart?.shadowRoot?.querySelector('table')?.textContent || '';
    return JSON.stringify(scene?.legend.map((item: any) => item.label)) === JSON.stringify(expected)
      && expected.every(label => table.includes(label));
  }, { timeout: 10000 }, tag, labels);
}

for (const tag of ['awc-line-chart', 'awc-area-chart', 'awc-bar-chart']) {
  it(`${tag} observes declarative updates, order, removal and slots while retaining its legacy fallback`, async () => {
    const page = await newE2EPage();
    try {
      await page.setContent(`
        <${tag} label="Chart title" height="300px" no-animation legend="bottom" stack="none" style="display:block;width:500px">
          <awc-chart-series series-id="a" label="Alpha" data="[12,18,30]" point-colors='{"0":"#123456"}'></awc-chart-series>
          <awc-chart-series series-id="b" label="Beta" data="[7,11,16]"></awc-chart-series>
          <awc-chart-series slot="header" label="Ignored header"></awc-chart-series>
          <div><awc-chart-series label="Ignored nested"></awc-chart-series></div>
        </${tag}>
      `);
      await page.evaluate((tagName: string) => {
        const chart = document.querySelector(tagName) as any;
        chart.xAxis = { data: ['Jan', 'Feb', 'Mar'] };
        chart.series = [{ id: 'legacy', label: 'Legacy fallback', data: [4, 9, 6] }];
      }, tag);
      await waitForLabels(page, tag, ['Alpha', 'Beta']);
      expect(await page.evaluate((tagName: string) => {
        const descriptor = document.querySelector(`${tagName} > awc-chart-series`) as any;
        return { data: descriptor.data, pointColors: descriptor.pointColors };
      }, tag)).toEqual({ data: [12, 18, 30], pointColors: { 0: '#123456' } });
      expect(await page.evaluate((tagName: string) => document.querySelector(tagName)!.shadowRoot!.querySelector('table')!.textContent, tag)).toContain('30');
      expect(await page.evaluate((tagName: string) => {
        const chart = document.querySelector(tagName) as any;
        return {
          hasCanvas: !!chart.shadowRoot.querySelector('canvas'),
          hasLegacy: chart.shadowRoot.querySelector('table').textContent.includes('Legacy fallback'),
          legacyLabel: chart.series[0].label,
        };
      }, tag)).toEqual({ hasCanvas: true, hasLegacy: false, legacyLabel: 'Legacy fallback' });

      await page.evaluate((tagName: string) => {
        const child = document.querySelector(`${tagName} > awc-chart-series[series-id="a"]`) as any;
        child.label = 'Alpha updated'; child.data = [30, 9, 38];
      }, tag);
      await waitForLabels(page, tag, ['Alpha updated', 'Beta']);
      expect(await page.evaluate((tagName: string) => document.querySelector(tagName)!.shadowRoot!.querySelector('table')!.textContent, tag)).toContain('38');

      await page.evaluate((tagName: string) => {
        const chart = document.querySelector(tagName)!;
        chart.append(chart.querySelector(':scope > awc-chart-series[series-id="a"]')!);
      }, tag);
      await waitForLabels(page, tag, ['Beta', 'Alpha updated']);
      await page.evaluate((tagName: string) => document.querySelector(`${tagName} > awc-chart-series[series-id="b"]`)!.remove(), tag);
      await waitForLabels(page, tag, ['Alpha updated']);

      await page.evaluate((tagName: string) => {
        const chart = document.querySelector(tagName)!;
        [...chart.children].filter(child => child.localName === 'awc-chart-series' && !child.getAttribute('slot')).forEach(child => child.remove());
      }, tag);
      await waitForLabels(page, tag, ['Legacy fallback']);
      expect(await page.evaluate((tagName: string) => (document.querySelector(tagName) as any).series, tag)).toEqual([{ id: 'legacy', label: 'Legacy fallback', data: [4, 9, 6] }]);

      await page.evaluate((tagName: string) => {
        const child = document.createElement('awc-chart-series') as any;
        Object.assign(child, { label: 'Restored child', data: [3, 6, 9] });
        child.id = 'restored'; document.querySelector(tagName)!.append(child);
      }, tag);
      await waitForLabels(page, tag, ['Restored child']);
      await page.evaluate(() => document.getElementById('restored')!.setAttribute('slot', 'footer'));
      await waitForLabels(page, tag, ['Legacy fallback']);
      await page.evaluate(() => document.getElementById('restored')!.setAttribute('slot', ''));
      await waitForLabels(page, tag, ['Restored child']);
    } finally { await page.close(); }
  });
}

it('a standalone descriptor stays nonvisual even when it contains text and authored dimensions', async () => {
  const page = await newE2EPage();
  try {
    await page.setContent('<awc-chart-series style="width:200px;height:80px">Visible sentinel</awc-chart-series><p>Following content</p>');
    await page.waitForChanges();
    expect(await page.evaluate(() => {
      const descriptor = document.querySelector('awc-chart-series')!;
      const bounds = descriptor.getBoundingClientRect();
      return { display: getComputedStyle(descriptor).display, width: bounds.width, height: bounds.height, text: descriptor.textContent };
    })).toEqual({ display: 'none', width: 0, height: 0, text: 'Visible sentinel' });
  } finally { await page.close(); }
});
