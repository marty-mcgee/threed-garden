import { expect, test } from '@playwright/test';
import { FIRST_PROJECT_START_HREF, FIRST_PROJECT_WALKTHROUGH_HREF } from '../../src/libraries/config/app-links';
import { localDemoUrl } from './local-demo';

const productionOrigin = 'https://threedgarden.com';
const origin = process.env.THREED_PUBLIC_MARKETING_PRODUCTION === '1' ? productionOrigin : new URL(localDemoUrl('/')).origin;
const publicPaths = ['/', '/learn', '/learn/first-project'];

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ context }) => {
  await context.route('**/*', route => ['GET', 'HEAD'].includes(route.request().method()) ? route.continue() : route.abort());
});

test('public discovery lists the launch pages', async ({ request }) => {
  const robots = await request.get(`${origin}/robots.txt`);
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).toContain(`Sitemap: ${productionOrigin}/sitemap.xml`);

  const sitemap = await request.get(`${origin}/sitemap.xml`);
  expect(sitemap.ok(), 'The running app must serve the advertised sitemap').toBe(true);
  expect(sitemap.headers()['content-type']).toContain('xml');
  const locations = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  expect(locations.sort()).toEqual(publicPaths.map(path => new URL(path, productionOrigin).href).sort());
});

test.describe('social previews', () => {
  test.use({ userAgent: 'Twitterbot/1.0' });

  for (const path of publicPaths) {
    test(`a signed-out crawler can share ${path}`, async ({ page, request }) => {
      const response = await page.goto(new URL(path, origin).href, { waitUntil: 'domcontentloaded' });
      expect(response?.ok()).toBe(true);
      const head = page.locator('head');
      await expect(head.locator('meta[property="og:title"]').first()).toHaveAttribute('content', /\S/);
      await expect(head.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
      for (const selector of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
        const content = await head.locator(selector).first().getAttribute('content');
        expect(content, `${path} ${selector}`).toBeTruthy();
        const image = new URL(content!, productionOrigin);
        if (image.origin === productionOrigin) {
          const target = new URL(origin);
          image.protocol = target.protocol;
          image.host = target.host;
        }
        const asset = await request.get(image.href);
        expect(asset.ok(), `${path} ${selector} image is reachable`).toBe(true);
        expect(asset.headers()['content-type']).toMatch(/^image\//);
      }
    });
  }
});

for (const width of [390, 1440]) {
  test(`public Project previews and walkthrough at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    const response = await page.goto(origin, { waitUntil: 'domcontentloaded' });
    expect(response?.ok()).toBe(true);

    const showcase = page.getByRole('region', { name: 'Real Projects. Room for your ideas.' });
    const previews = showcase.getByRole('img');
    expect(await previews.count()).toBeGreaterThan(0);
    for (const image of await previews.all()) {
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
    }
    await expect(page.locator('canvas[data-graphics-context]')).toHaveCount(0);

    await page.getByRole('link', { name: 'Watch the Walkthrough', exact: true }).first().click();
    await expect(page).toHaveURL(new URL(FIRST_PROJECT_WALKTHROUGH_HREF, origin).href);
    await expect(page.getByRole('link', { name: 'Create Your First Project', exact: true })).toHaveAttribute('href', FIRST_PROJECT_START_HREF);
    const video = page.getByLabel('First Project video walkthrough', { exact: true });
    await expect(video).toBeVisible();
    await video.evaluate((node: HTMLVideoElement) => { node.muted = true; void node.play().catch(() => undefined); });
    await expect.poll(() => video.evaluate((node: HTMLVideoElement) => node.currentTime)).toBeGreaterThan(0);
    await expect(page.locator('canvas[data-graphics-context]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
