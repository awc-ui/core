import { expect, test } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

const samples = Number(process.env.AWC_TABLE_BENCH_SAMPLES || 3);
const sizes = [25, 100, 250, 500, 1000, 2000];

test('measure warm native and managed structural table costs', async ({ page }) => {
  test.setTimeout(240_000);
  const runs = [];
  const cleanup = [];
  const cdp = await page.context().newCDPSession(page);
  const output = process.env.AWC_TABLE_BENCH_OUTPUT || '.verify/table-window-bench.json';
  async function save() {
    const result = { browser: page.context().browser().version(), samples, runs, cleanup };
    await writeFile(output, JSON.stringify(result, null, 2) + '\n');
  }
  let inboundBytes = 0;
  page.on('websocket', socket => {
    socket.on('framereceived', ({ payload }) => {
      inboundBytes += typeof payload === 'string' ? Buffer.byteLength(payload) : payload.length;
    });
  });
  await page.goto('/md-table-data-experimental?bench=true');
  await expect(page.getByTestId('runtime')).toHaveText('Server');
  await page.locator('#mount-full').click();
  await expect(page.locator('#bench-table awc-table-body > awc-table-row')).toHaveCount(25);
  await expect(page.locator('awc-shell[data-awc-kind="awc-table"][data-awc-ready~="attached"]')).toHaveCount(1);
  await page.locator('#unmount-table').click();
  await expect(page.locator('#bench-table')).toHaveCount(0);

  async function measure(mode, operation, total, count) {
    const startBytes = inboundBytes;
    const metric = await page.evaluate(async ({ mode, operation, count }) => {
      const mounted = () => document.querySelector(mode === 'native' ? '#raw-table' : '#bench-table');
      const body = table => table?.querySelector(':scope > awc-table-body');
      const middleCell = table => body(table)?.children[Math.floor(count / 2)]?.children[1]?.textContent;
      const firstKey = table => body(table)?.firstElementChild?.getAttribute('data-awc-child-key');
      const before = operation === 'replace' ? middleCell(mounted()) : firstKey(mounted());
      function nativeTable() {
        const node = document.createElement('awc-table');
        node.id = 'raw-table';
        node.setAttribute('columns', '3');
        node.setAttribute('striped', '');
        node.setAttribute('label', 'Native benchmark table');
        for (const [section, length] of [['head', 1], ['body', count], ['foot', 1]]) {
          const group = document.createElement('awc-table-' + section);
          for (let index = 0; index < length; index++) {
            const row = document.createElement('awc-table-row');
            row.setAttribute('data-awc-child-key', 'r-' + index);
            const content = section === 'head' ? ['Item', 'Status', 'Units'] : ['Record ' + index, 'Available', '42'];
            for (const [column, text] of content.entries()) {
              const cell = document.createElement('awc-table-cell');
              cell.setAttribute('data-awc-child-key', 'c-' + column);
              if (section === 'head') {
                cell.setAttribute('head', '');
                cell.setAttribute('scope', 'col');
              }
              if (section !== 'head' && column === 2) cell.setAttribute('numeric', '');
              cell.textContent = text;
              row.append(cell);
            }
            group.append(row);
          }
          node.append(group);
        }
        document.querySelector('#native-bench-mount').append(node);
      }

      const start = performance.now();
      if (mode === 'native') {
        if (operation === 'mount') nativeTable();
        else body(mounted()).children[Math.floor(count / 2)].children[1].textContent = 'Native changed';
      } else {
        document.querySelector(operation === 'mount' ? '#mount-' + mode :
          operation === 'replace' ? '#update-row' : '#move-window').click();
      }

      await new Promise((resolve, reject) => {
        function frame() {
          const table = mounted();
          const group = body(table);
          const ready = group?.childElementCount === count &&
            group.lastElementChild?.lastElementChild?.getAttribute('role') === 'cell' &&
            table.hasAttribute('data-awc-motion-ready') &&
            (mode === 'native' || table.parentElement.getAttribute('data-awc-ready')?.split(/\s+/).includes('attached'));
          const changed = operation === 'mount' || (operation === 'replace' ? middleCell(table) : firstKey(table)) !== before;
          if (ready && changed) requestAnimationFrame(() => requestAnimationFrame(resolve));
          else if (performance.now() - start > 20_000) reject(new Error('Table did not settle'));
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
      return { elapsedMs: Math.round(performance.now() - start),
        rows: body(mounted()).childElementCount, cells: body(mounted()).querySelectorAll('awc-table-cell').length };
    }, { mode, operation, count });
    const wire = inboundBytes - startBytes;
    const dom = operation === 'replace' ? undefined : await cdp.send('Memory.getDOMCounters');
    runs.push({ mode, operation, total, ...metric, inboundBytes: wire, dom });
  }

  for (const total of sizes) {
    for (let iteration = 0; iteration < samples; iteration++) {
      await measure('native', 'mount', total, total);
      await measure('native', 'replace', total, total);
      await page.locator('#raw-table').evaluate(node => node.remove());

      await page.locator('#bench-size').selectOption(String(total));
      await measure('full', 'mount', total, total);
      await measure('full', 'replace', total, total);
      await page.locator('#unmount-table').click();
      await expect(page.locator('#bench-table')).toHaveCount(0);
    }
    await save();
  }

  for (const total of [100, 1000, 5000]) {
    for (let iteration = 0; iteration < samples; iteration++) {
      await page.locator('#bench-size').selectOption(String(total));
      await cdp.send('HeapProfiler.collectGarbage');
      await measure('window', 'mount', total, 40);
      await measure('window', 'replace', total, 40);
      await measure('window', 'move', total, 40);
      await page.locator('#unmount-table').click();
      await expect(page.locator('#bench-table')).toHaveCount(0);
      // Let the Shell's deferred drop and Core's pending paint work run before collecting.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await cdp.send('HeapProfiler.collectGarbage');
      cleanup.push({ total, iteration, ...await cdp.send('Memory.getDOMCounters') });
    }
    await save();
  }

  await cdp.detach();
});
