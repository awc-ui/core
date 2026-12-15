import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const path = '/md-list-experimental';
const row = (list, name) => list.getByRole('option', { name, exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const key = (page, name) => page.locator(`awc-list-item[data-awc-child-key="${name}"]`);

async function open(page) {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('runtime')).toHaveText('Server', { timeout: 30_000 });
  await expect(page.locator('awc-shell[data-awc-kind="awc-list"][data-awc-ready~="attached"]'))
    .toHaveCount(3, { timeout: 30_000 });
}

scenario('Experimental MdList keeps direct semantic rows and sends one keyed action across declarative insertion', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL });
    try {
      await open(page);
      const list = page.getByRole('list', { name: 'Workspace', exact: true });
      const note = list.getByRole('button', { name: 'New note', exact: true });
      const link = list.getByRole('link', { name: 'Workspace details', exact: true });
      await expect(list.getByRole('listitem')).toHaveCount(4);
      await expect(list.locator(':scope > awc-list-item')).toHaveCount(4);
      await expect(list.getByRole('listitem').first()).toContainText('Workspace summary');
      await note.press('Enter');
      await expect(page.getByTestId('list-clicked')).toHaveText('note');
      await expect(page.getByTestId('list-clicks')).toHaveText('1');

      const before = await key(page, 'note').elementHandle();
      await button(page, 'Insert review').click();
      await expect(list.getByRole('listitem')).toHaveCount(5);
      await expect(list.getByRole('button').first()).toHaveAccessibleName('Review notes');
      expect(await key(page, 'note').evaluate((node, previous) => node === previous, before)).toBe(true);
      await note.press('ArrowDown');
      await expect(list.getByRole('button', { name: 'Share note', exact: true })).toBeFocused();
      await page.keyboard.press('Space');
      await expect(page.getByTestId('list-clicked')).toHaveText('share');
      await expect(page.getByTestId('list-clicks')).toHaveText('2');

      await expect(link).toHaveAttribute('href', '#list-details');
      await link.press('Enter');
      await expect(page).toHaveURL(/#list-details$/);
    } finally {
      await page.close();
    }
  });

scenario('Experimental MdList retains keyed selection and roving focus through data reorder and supports keyed methods', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
    try {
      await open(page);
      const list = page.getByRole('listbox', { name: 'Team filters', exact: true });
      const alpha = row(list, 'Alpha');
      const beta = row(list, 'Beta');
      await expect(list).toHaveAttribute('aria-multiselectable', 'true');
      await expect(row(list, 'Locked')).toHaveAttribute('aria-disabled', 'true');

      await alpha.press('Space');
      await expect(alpha).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByTestId('list-selected')).toHaveText('alpha selected');
      await expect(page.getByTestId('list-selection-count')).toHaveText('1');

      const previousBeta = await key(page, 'beta').elementHandle();
      await button(page, 'Reverse on next focus').click();
      await alpha.press('ArrowDown');
      await expect(list.getByRole('option').first()).toHaveAccessibleName('Locked');
      await expect(beta).toBeFocused();
      await expect(beta).toHaveAttribute('tabindex', '0');
      await expect(alpha).toHaveAttribute('aria-selected', 'true');
      expect(await key(page, 'beta').evaluate((node, previous) => node === previous, previousBeta)).toBe(true);

      await beta.press('Enter');
      await expect(page.getByTestId('list-selected')).toHaveText('beta selected');
      await expect(page.getByTestId('list-selection-count')).toHaveText('2');
      await button(page, 'Remove Gamma').click();
      await expect(row(list, 'Gamma')).toHaveCount(0);

      await button(page, 'Focus Beta').click();
      await expect(page.getByTestId('list-method-result')).toHaveText('focused');
      await expect(beta).toBeFocused();
      await button(page, 'Toggle Alpha from .NET').click();
      await expect(page.getByTestId('list-method-result')).toHaveText('selected');
      await expect(alpha).toHaveAttribute('aria-selected', 'false');
      await expect(beta).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByTestId('list-selection-count')).toHaveText('2');
    } finally {
      await page.close();
    }
  });

scenario('Experimental MdList exposes single-select options and clears the previous selection', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL });
    try {
      await open(page);
      const list = page.getByRole('listbox', { name: 'Project priority', exact: true });
      const routine = row(list, 'Routine');
      const urgent = row(list, 'Urgent');
      await expect(list).not.toHaveAttribute('aria-multiselectable', 'true');
      await routine.press('Space');
      await expect(routine).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByTestId('list-priority')).toHaveText('routine');
      await page.keyboard.press('ArrowDown');
      await expect(urgent).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(urgent).toHaveAttribute('aria-selected', 'true');
      await expect(routine).toHaveAttribute('aria-selected', 'false');
      await expect(page.getByTestId('list-priority')).toHaveText('urgent');
    } finally {
      await page.close();
    }
  });


scenario('Experimental MdList retains an implicit Razor-keyed node, selection, and focus as siblings move', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
    try {
      await page.goto(`${path}?identity=true`);
      const list = page.getByRole('listbox', { name: 'Razor-keyed rows', exact: true });
      const alpha = row(list, 'Alpha');
      await expect(alpha).toHaveAttribute('aria-selected', 'false');
      await alpha.press('Space');
      await expect(alpha).toHaveAttribute('aria-selected', 'true');
      const original = await alpha.elementHandle();
      const originalKey = await alpha.getAttribute('data-awc-child-key');
      await expect(page.getByTestId('razor-keyed-selection')).toHaveText(originalKey);

      const changes = [
        ['Prepend keyed row', ['Prepended', 'Alpha', 'Beta', 'Gamma']],
        ['Reverse keyed rows', ['Gamma', 'Beta', 'Alpha', 'Prepended']],
        ['Remove keyed sibling', ['Gamma', 'Alpha', 'Prepended']],
      ];
      for (const [action, headings] of changes) {
        await button(page, action).evaluate(element => element.click());
        await expect.poll(() => list.getByRole('option').evaluateAll(rows => rows.map(row => row.getAttribute('headline'))))
          .toEqual(headings);
        expect(await alpha.evaluate((element, before) => element === before, original)).toBe(true);
        await expect(alpha).toHaveAttribute('data-awc-child-key', originalKey);
        await expect(alpha).toHaveAttribute('aria-selected', 'true');
        await expect(alpha).toBeFocused();
      }
    } finally { await page.close(); }
  });

scenario('Experimental MdList suppresses a cancelled DOM click and forwards the next valid activation once', engines,
  async ({ browser }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL });
    try {
      await open(page);
      const list = page.getByRole('list', { name: 'Workspace', exact: true });
      const note = list.getByRole('button', { name: 'New note', exact: true });
      for (const location of ['ancestor', 'sameHost', 'capture']) {
        await list.evaluate((host, location) => {
          const listener = location === 'sameHost' ? host : host.closest('section');
          listener.addEventListener('mdClick', event => event.preventDefault(),
            { once: true, capture: location === 'capture' });
        }, location);
        await note.press('Enter');
      }
      await list.getByRole('button', { name: 'Share note', exact: true }).press('Enter');
      await expect(page.getByTestId('list-clicked')).toHaveText('share');
      await expect(page.getByTestId('list-clicks')).toHaveText('1');
    } finally { await page.close(); }
  });
