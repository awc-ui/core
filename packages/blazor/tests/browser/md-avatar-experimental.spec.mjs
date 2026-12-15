import { once } from 'node:events';
import { createServer } from 'node:http';
import { expect } from '@playwright/test';
import { engines, scenario } from './scenario.mjs';

const adaImage = /\/avatar-lab\/ada(?:\.[^/.]+)?\.png$/;
const graceImage = 'avatar-lab/grace.png';
const missingImage = 'avatar-lab/missing.png';

async function openAvatarLab(page, path = '/md-avatar-experimental') {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('runtime')).toHaveText('Server', { timeout: 120_000 });
  await expect(page.locator('awc-shell[data-awc-kind="awc-avatar"][data-awc-ready~="attached"]'))
    .toHaveCount(3, { timeout: 120_000 });
}

scenario('Experimental MdAvatar forwards initial and repeated image results and recovers from a failed image', engines, async ({ browser, browserName }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await openAvatarLab(page);
    const avatar = page.getByTestId('profile-avatar').locator('awc-avatar');
    const events = page.getByTestId('avatar-events');
    const image = avatar.locator('[part="image"]');
    const control = name => page.getByRole('button', { name, exact: true });
    const dimensions = () => avatar.evaluate(element => {
      const { width, height, x, y } = element.getBoundingClientRect();
      return { width, height, x, y };
    });

    const originalSrc = await image.getAttribute('src');
    expect('/' + originalSrc).toMatch(adaImage);
    await expect(events).toHaveText('load: ' + originalSrc);
    await page.goto('about:blank');
    await openAvatarLab(page);
    await expect(events).toHaveText('load: ' + originalSrc);
    await expect(image).toHaveAttribute('src', originalSrc);
    if (browserName === 'chromium') {
      expect(await image.evaluate(element => performance.getEntriesByName(element.currentSrc)
        .some(entry => entry.transferSize === 0 && entry.decodedBodySize > 0))).toBe(true);
    }
    await expect(image).toHaveAttribute('aria-hidden', 'true');
    const before = await dimensions();

    await control('Try missing image').click();
    await expect(events).toHaveText('load: ' + originalSrc + ', error: ' + missingImage);
    await expect(avatar.locator('[part="initials"]')).toHaveText('AL');
    await expect(image).toHaveCount(0);
    expect(await dimensions()).toEqual(before);

    await control('Load alternate image').click();
    await expect(events).toHaveText('load: ' + originalSrc + ', error: ' + missingImage + ', load: ' + graceImage);
    await expect(image).toHaveAttribute('src', graceImage);
    expect(await dimensions()).toEqual(before);
  } finally {
    await context.close();
  }
});

scenario('Experimental MdAvatar preserves accessibility, custom dimensions and Core fallback content', engines, async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 900 }, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await openAvatarLab(page);
    const profile = page.getByTestId('profile-avatar');
    const avatar = profile.locator('awc-avatar');
    const decorative = page.getByTestId('decorative-avatar');
    const control = name => page.getByRole('button', { name, exact: true });

    await expect(profile.getByRole('img', { name: 'Ada Lovelace' })).toBeVisible();
    await expect(avatar).toHaveAttribute('title', 'Profile avatar');
    await expect(page.getByRole('img', { name: 'Éva Marin' }).locator('[part="initials"]')).toHaveText('ÉVA');
    await expect(decorative.locator('awc-avatar')).toHaveAttribute('aria-hidden', 'true');
    await expect(decorative.locator('[part="icon"]')).toHaveText('person');
    await expect(decorative.getByRole('img')).toHaveCount(0);

    await control('Toggle alternative text').click();
    await expect(profile.getByRole('img', { name: 'Profile photo alternative' })).toBeVisible();
    await expect(avatar.locator('[part="image"]')).toHaveAttribute('alt', 'Profile photo alternative');
    await control('Toggle label').click();
    await expect(profile.getByRole('img', { name: "Ada's profile" })).toBeVisible();
    await control('Toggle lazy loading').click();
    const image = avatar.locator('[part="image"]');
    await expect(image).toHaveAttribute('loading', 'lazy');
    await expect(image).not.toHaveAttribute('crossorigin');
    await control('Toggle anonymous image request').click();
    await expect(image).toHaveAttribute('crossorigin', 'anonymous');
    await control('Toggle anonymous image request').click();
    await expect(image).not.toHaveAttribute('crossorigin');

    await control('Show initials').click();
    await expect(avatar.locator('[part="initials"]')).toHaveText('AL');
    await expect(profile.getByRole('img', { name: "Ada's profile" })).toBeVisible();
    await expect(avatar).toHaveClass(/md-avatar--palette-/);
    await control('Toggle palette').click();
    await expect(avatar).not.toHaveClass(/md-avatar--palette-/);

    await expect(avatar).toHaveCSS('width', '40px');
    await control('Toggle density').click();
    await expect(avatar).toHaveCSS('width', '34px');
    await control('Toggle custom size').click();
    await expect(avatar).toHaveCSS('width', '64px');
    await expect(avatar).toHaveCSS('height', '64px');
    await control('Toggle CSS size').click();
    await expect(avatar).toHaveCSS('width', '52px');
    await control('Toggle CSS size').click();
    await expect(avatar).toHaveCSS('width', '64px');
    await control('Toggle shape').click();
    await expect(avatar).toHaveCSS('border-radius', '0px');
    await control('Toggle custom size').click();
    await expect(avatar).toHaveCSS('width', '34px');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  } finally {
    await context.close();
  }
});

scenario('Experimental MdAvatar ignores an obsolete response while a replacement image loads', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  const settled = Promise.withResolvers();
  try {
    await page.route(url => adaImage.test(url.pathname), async route => {
      started.resolve();
      await release.promise;
      try {
        await route.fulfill({ status: 404, body: '' });
      } catch {
        // The browser may already have canceled the superseded image request.
      } finally {
        settled.resolve();
      }
    });
    await openAvatarLab(page);
    await started.promise;
    const avatar = page.getByTestId('profile-avatar').locator('awc-avatar');
    const previous = await avatar.locator('[part="image"]').elementHandle();
    await page.getByRole('button', { name: 'Load alternate image', exact: true }).click();
    await expect(page.getByTestId('avatar-events')).toHaveText('load: ' + graceImage);
    release.resolve();
    await settled.promise;
    await previous.evaluate(image => image.dispatchEvent(new Event('error')));
    await expect(avatar.locator('[part="image"]')).toHaveAttribute('src', graceImage);
    await expect(page.getByTestId('avatar-events')).toHaveText('load: ' + graceImage);
    await previous.dispose();
  } finally {
    release.resolve();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
});

scenario('Experimental MdAvatar forwards an image error during the first attachment', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await page.route(url => adaImage.test(url.pathname),
      route => route.fulfill({ status: 404, body: '' }));
    await openAvatarLab(page);
    const avatar = page.getByTestId('profile-avatar').getByRole('img', { name: 'Ada Lovelace' });
    await expect(avatar.locator('[part="initials"]')).toHaveText('AL');
    await expect(page.getByTestId('avatar-events')).toHaveText(/^error: avatar-lab\/ada(?:\.[^/.]+)?\.png$/);
    await expect(avatar).toHaveCSS('width', '40px');
  } finally {
    await context.close();
  }
});

scenario('Experimental MdAvatar retries the same source after a cross-origin image failure', engines, async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  let server;
  try {
    const page = await context.newPage();
    const response = await page.request.get('/avatar-lab/ada.png');
    expect(response.ok()).toBe(true);
    const photo = await response.body();
    server = createServer((_request, reply) => {
      reply.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      reply.end(photo);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const source = `http://127.0.0.1:${server.address().port}/photo.png`;
    await openAvatarLab(page, '/md-avatar-experimental?imageUrl=' + encodeURIComponent(source));

    const avatar = page.getByTestId('profile-avatar').locator('awc-avatar');
    const events = page.getByTestId('avatar-events');
    const initial = 'load: ' + source;
    const toggle = page.getByRole('button', { name: 'Toggle anonymous image request' });
    await expect(events).toHaveText(initial);
    await toggle.click();
    const failed = initial + ', error: ' + source;
    await expect(events).toHaveText(failed);
    await expect(avatar.locator('[part="initials"]')).toHaveText('AL');
    await toggle.click();
    await expect(events).toHaveText(failed + ', load: ' + source);
    await expect(avatar.locator('[part="image"]')).toHaveAttribute('src', source);
  } finally {
    await context.close();
    if (server) await new Promise(resolve => server.close(resolve));
  }
});
