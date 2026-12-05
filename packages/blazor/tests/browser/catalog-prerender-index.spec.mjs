import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const pages = JSON.parse(readFileSync(new URL('./catalog-prerender-pages.json', import.meta.url), 'utf8'));

scenario('Prerender catalog index accepts an omitted route parameter', engines, async ({ browser }) => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    for (const route of ['/catalog-prerender', '/catalog-prerender/unknown-example', '/catalog-prerender']) {
      const response = await page.goto(route);
      expect(response.status()).toBe(200);
      if (route.endsWith('/unknown-example')) {
        await expect(page.getByRole('heading', { name: 'Unknown catalog example' })).toBeVisible();
      } else {
        await expect(page.getByRole('heading', { name: 'Prerendered component catalog' })).toBeVisible();
        const links = await page.getByRole('navigation', { name: 'Prerendered examples' }).locator('a').evaluateAll(nodes => nodes.map(node => new URL(node.href).pathname).sort());
        expect(links).toEqual(pages.map(page => page.path).sort());
      }
    }
    expect(errors).toEqual([]);
  } finally { await page.close(); }
});
