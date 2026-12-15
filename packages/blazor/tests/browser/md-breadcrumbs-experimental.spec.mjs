import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const pagePath = '/md-breadcrumbs-experimental';
const keyed = (trail, key) => trail.locator('awc-breadcrumb-item[data-awc-child-key="' + key + '"]');

function breadcrumbScenario(title, run) {
  scenario(title, engines, async ({ browser, browserName }, testInfo) => {
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL, reducedMotion: 'reduce' });
    try {
      await run(page, browserName);
    } finally {
      await page.close();
    }
  });
}

async function open(page) {
  await page.goto(pagePath);
  await expect(page.getByTestId('runtime')).toHaveText('Server');
  await expect(page.locator('awc-shell[data-awc-kind="awc-breadcrumbs"][data-awc-ready~="attached"]')).toHaveCount(2);
  return {
    workspace: page.getByRole('navigation', { name: 'Workspace', exact: true }),
    projects: page.getByRole('navigation', { name: 'Project trail', exact: true }),
  };
}

breadcrumbScenario('keyboard activates a real anchor through the Blazor router', async page => {
  const { workspace } = await open(page);
  await expect(workspace.getByRole('list')).toHaveCount(1);
  await expect(workspace.getByRole('listitem')).toHaveCount(6);
  await expect(workspace.locator('[aria-current="page"]')).toMatchAriaSnapshot('- text: Workspace overview');
  await expect(workspace.getByRole('link', { name: 'Workspace overview' })).toHaveCount(0);
  await expect(workspace.getByRole('link', { name: 'Unavailable' })).toHaveCount(0);

  const route = workspace.getByRole('link', { name: 'Routed section' });
  await expect(route).toHaveAttribute('href', 'md-breadcrumbs-experimental/routed');
  await page.evaluate(() => { window.breadcrumbsDocument = 'original'; });
  await route.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(pagePath + '/routed');
  await expect(page.getByRole('heading', { name: 'Routed destination' })).toBeVisible();
  expect(await page.evaluate(() => window.breadcrumbsDocument)).toBe('original');
});

breadcrumbScenario('native fragment, new tab and opting out retain browser defaults', async page => {
  const context = page.context();
  const { workspace } = await open(page);
  const fragment = workspace.getByRole('link', { name: 'Jump to summary' });
  await fragment.click();
  await expect(page).toHaveURL(pagePath + '#breadcrumb-summary');
  await expect(page.getByTestId('selection')).toHaveText('jump|Jump to summary|md-breadcrumbs-experimental#breadcrumb-summary');
  await expect(page.getByTestId('item-selection')).toHaveText('jump');

  const newTab = workspace.getByRole('link', { name: 'New tab' });
  await expect(newTab).toHaveAttribute('rel', /noopener/);
  const [tab] = await Promise.all([context.waitForEvent('page'), newTab.click()]);
  await expect(tab.getByRole('heading', { name: 'New tab destination' })).toBeVisible();

  await page.evaluate(() => { window.breadcrumbsDocument = 'original'; });
  await workspace.getByRole('link', { name: 'Native section' }).click();
  await expect(page.getByRole('heading', { name: 'Native destination' })).toBeVisible();
  expect(await page.evaluate(() => window.breadcrumbsDocument)).toBeUndefined();
});

breadcrumbScenario('narrow trail expands by keyboard and preserves keyed nodes across .NET changes', async (page, browserName) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const { projects } = await open(page);
  const overflow = projects.getByRole('button', { name: 'Reveal project trail' });
  await expect(overflow).toHaveAttribute('aria-expanded', 'false');
  await expect(projects.getByRole('link', { name: 'Division', exact: true })).toHaveCount(0);
  const review = keyed(projects, 'review');
  await expect(review.locator('[aria-current="page"]')).toMatchAriaSnapshot('- text: A long current project name with review notes');
  const inside = await review.locator('[aria-current="page"]').evaluate(node => {
    const landmark = node.getRootNode().host.parentElement.getBoundingClientRect();
    const label = node.getBoundingClientRect();
    return { labelRight: label.right, limit: Math.min(landmark.right, window.innerWidth) };
  });
  expect(inside.labelRight).toBeLessThanOrEqual(inside.limit + 1);

  await review.evaluate(node => { window.heldCrumb = node; });
  const first = projects.getByRole('link', { name: 'Projects', exact: true });
  const trailing = projects.getByRole('link', { name: 'Library', exact: true });
  await expect(trailing).toBeVisible();
  await first.focus();
  // Include all controls under WebKit's macOS keyboard navigation settings.
  await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
  await expect(overflow).toBeFocused();
  await expect(projects.getByRole('list')).toMatchAriaSnapshot(`
    - list:
      - listitem:
        - link "Projects"
      - listitem:
        - button "Reveal project trail"
      - listitem:
        - link "Library"
      - listitem:
        - text: A long current project name with review notes
  `);
  await page.keyboard.press('Enter');
  const division = projects.getByRole('link', { name: 'Division', exact: true });
  await expect(division).toBeFocused();
  await expect(page.getByTestId('expansion')).toHaveText('True|5');
  await expect(overflow).toHaveCount(0);

  await page.getByRole('button', { name: 'Append project' }).click();
  await expect(keyed(projects, 'draft').locator('[aria-current="page"]')).toMatchAriaSnapshot('- text: Draft');
  await expect(review.getByRole('link')).toBeVisible();
  expect(await review.evaluate(node => node === window.heldCrumb)).toBe(true);
  await page.getByRole('button', { name: 'Reorder projects' }).click();
  await expect(keyed(projects, 'home').locator('[aria-current="page"]')).toMatchAriaSnapshot('- text: Projects');
  await expect(projects.locator('[aria-current="page"]')).toHaveCount(1);
  expect(await review.evaluate(node => node === window.heldCrumb)).toBe(true);
  await page.getByRole('button', { name: 'Change separator' }).click();
  await expect(review.locator('[part="separator"]')).toHaveText('›');
  await page.getByRole('button', { name: 'Remove review' }).click();
  await expect(review).toHaveCount(0);
  await expect(keyed(projects, 'home').locator('[aria-current="page"]')).toHaveCount(1);
});

breadcrumbScenario('dynamic collapse windows remove an empty overflow affordance', async page => {
  const { projects } = await open(page);
  await expect(projects.getByRole('button', { name: 'Reveal project trail' })).toBeVisible();
  await page.getByRole('button', { name: 'Widen visible window' }).click();
  await expect(projects.getByRole('button', { name: 'Reveal project trail' })).toHaveCount(0);
  await expect(projects.getByRole('link', { name: 'Division', exact: true })).toBeVisible();
  await expect(projects.getByRole('listitem')).toHaveCount(5);
});


breadcrumbScenario('retains focus without moveBefore and moves to a surviving crumb after removal', async page => {
  const { projects } = await open(page);
  await page.getByRole('button', { name: 'Widen visible window' }).click();
  await projects.evaluate(node => { node.moveBefore = undefined; });
  const division = projects.getByRole('link', { name: 'Division', exact: true });
  const handle = await division.elementHandle();
  await division.focus();
  await page.getByRole('button', { name: 'Reorder projects' }).evaluate(node => node.click());
  await expect(keyed(projects, 'home').locator('[aria-current="page"]')).toBeVisible();
  expect(await division.evaluate((node, old) => node === old, handle)).toBe(true);
  await expect(division).toBeFocused();
  await keyed(projects, 'review').getByRole('link').focus();
  await page.getByRole('button', { name: 'Remove review' }).evaluate(node => node.click());
  await expect(keyed(projects, 'review')).toHaveCount(0);
  await expect(projects.getByRole('link', { name: 'Library', exact: true })).toBeFocused();
});

breadcrumbScenario('keeps native keyboard navigation inside an opted-out container', async page => {
  const { workspace } = await open(page);
  await workspace.evaluate(node => {
    node.closest('main').setAttribute('data-enhance-nav', 'false');
    window.breadcrumbsDocument = 'original';
  });
  await workspace.getByRole('link', { name: 'Routed section' }).press('Enter');
  await expect(page).toHaveURL(pagePath + '/routed');
  await expect(page.getByRole('heading', { name: 'Routed destination' })).toBeVisible();
  expect(await page.evaluate(() => window.breadcrumbsDocument)).toBeUndefined();
});
