import { expect, test } from '@playwright/test';
import { APP_DEMO_HREF, FIRST_PROJECT_WALKTHROUGH_HREF } from '../../src/libraries/config/app-links';
import { localDemoUrl } from './local-demo';

test.use({ serviceWorkers: 'block' });

for (const width of [390, 1440]) {
  test(`first Project onboarding at ${width}px`, async ({ context, page }) => {
    const origin = new URL(localDemoUrl('/')).origin;
    const projectName = 'First Project browser fixture';
    const projectScene = localDemoUrl('/dashboard/scene?projectId=900001');
    let signedIn = false;
    let createRequests = 0;
    let featuredAlbumRequests = 0;

    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/api/project/templates' && request.method() === 'POST') {
        createRequests += 1;
        return route.fulfill({ status: 201, json: { success: true, data: { project: { id: 900001 } } } });
      }
      if (request.method() !== 'GET') return route.abort();

      switch (url.pathname) {
        case '/api/auth/session':
          return route.fulfill({ json: signedIn
            ? { user: { id: 'first-project-fixture', name: 'Pilot Test' }, expires: '2099-12-31T00:00:00.000Z' }
            : null,
          });
        case '/api/map/projects':
          return route.fulfill({ json: { success: true, projects: [], pagination: { offset: 0, total: 0, limit: 24 } } });
        case '/api/multimedia/albums':
          featuredAlbumRequests += 1;
          return route.fulfill({ json: { success: true, data: [] } });
        case '/api/multimedia/playback/media':
          return url.searchParams.get('mediaId') === '43'
            ? route.fulfill({ json: { success: true, data: { id: 43, fileUrl: '/first-project-fixture.mp4' } } })
            : route.abort();
        case '/first-project-fixture.mp4':
          return route.fulfill({ status: 204 });
        case '/dashboard/scene':
          // A successful form submission must reach the Scene URL without loading a GPU scene.
          return route.fulfill({ contentType: 'text/html', body: '<h1>Project Scene fixture</h1>' });
        default:
          return route.continue();
      }
    });

    await page.setViewportSize({ width, height: 850 });
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Plan your space/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Account menu.*Signed out/ })).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(featuredAlbumRequests).toBe(0);
    await page.getByRole('heading', { name: 'Take a moment to listen.' }).scrollIntoViewIfNeeded();
    await expect(page.getByText('No featured Tracks are available right now.', { exact: false })).toBeVisible();
    expect(featuredAlbumRequests).toBeGreaterThan(0);
    await page.getByRole('link', { name: 'Watch the Walkthrough', exact: true }).first().click();
    await expect(page).toHaveURL(localDemoUrl('/learn/first-project#walkthrough'));
    await expect(page.locator('video')).toHaveAttribute('poster', '/learn/videos/first-project-experience.webp');
    await expect(page.getByRole('link', { name: 'Share First Project Feedback' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await page.getByRole('link', { name: 'Create Your First Project', exact: true }).click();
    await expect(page).toHaveURL(localDemoUrl('/auth/sign-up?from=first-project'));
    await expect(page.getByRole('heading', { level: 1, name: /^(Create New User|Sign Up Temporarily Unavailable)$/ })).toBeVisible();
    await page.getByRole('link', { name: 'Sign In', exact: true }).click();
    await expect(page).toHaveURL(localDemoUrl('/auth/sign-in?from=first-project'));
    await expect(page.getByRole('link', { name: 'Create an Account' })).toHaveAttribute('href', '/auth/sign-up?from=first-project');

    signedIn = true;
    const dashboardStart = localDemoUrl('/dashboard?start=first-project');
    const dialog = page.getByRole('dialog', { name: 'Create a Project from a Template' });
    await page.goto(dashboardStart, { waitUntil: 'domcontentloaded' });
    await expect(dialog.getByRole('button', { name: /ThreeD Starter/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByRole('switch', { name: 'Public Project' })).toHaveAttribute('aria-checked', 'false');
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page).toHaveURL(localDemoUrl('/dashboard'));
    await expect(dialog).toHaveCount(0);
    expect(createRequests).toBe(0);

    await page.goto(dashboardStart, { waitUntil: 'domcontentloaded' });
    await dialog.getByRole('textbox', { name: 'Project Name' }).fill(projectName);
    const submitted = page.waitForRequest(request => request.method() === 'POST'
      && request.url() === localDemoUrl('/api/project/templates'));
    await dialog.getByRole('button', { name: 'Create & Open Project' }).click();
    expect((await submitted).postDataJSON()).toEqual({
      name: projectName,
      description: '',
      isPublic: false,
      templateKey: 'threed-starter',
    });
    await expect(page).toHaveURL(projectScene);
    await expect(page.getByRole('heading', { name: 'Project Scene fixture' })).toBeVisible();
    expect(createRequests).toBe(1);
  });
}

test('a Scene without a graphics backend can open the walkthrough and switch to 2D', async ({ context, page }) => {
  const scene = new URL(localDemoUrl(APP_DEMO_HREF));
  scene.searchParams.set('view', '3d');
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    // Deny writes and leave 3D files and video out of this recovery exercise.
    if (url.origin !== scene.origin || request.method() !== 'GET'
      || /\.(fbx|obj|glb|gltf|hdr|bin|exr|ktx2|mp4)$/i.test(url.pathname)) return route.abort();
    return route.continue();
  });
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'gpu', { configurable: true, get: () => undefined });
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(getContext, canvas, args) {
        const unavailable = ['webgl', 'webgl2', 'experimental-webgl', 'webgpu'];
        return unavailable.includes(args[0]) ? null : Reflect.apply(getContext, canvas, args);
      },
    });
  });

  const response = await page.goto(scene.href, { waitUntil: 'domcontentloaded' });
  expect(response?.ok()).toBe(true);
  const recovery = page.getByRole('alert').filter({ hasText: '3D rendering stopped for safety' });
  await expect(recovery).toBeVisible();
  await expect(page.locator('canvas[data-graphics-context]')).toHaveCount(0);
  const walkthrough = page.waitForEvent('popup');
  await recovery.getByRole('link', { name: /Watch the First Project Walkthrough/ }).click();
  const guide = await walkthrough;
  await expect(guide).toHaveURL(localDemoUrl(FIRST_PROJECT_WALKTHROUGH_HREF));
  await expect(guide.getByRole('heading', { name: 'Your first Project', exact: true })).toBeVisible();
  await expect(page).toHaveURL(scene.href);
  await recovery.getByRole('button', { name: 'Open 2D View', exact: true }).click();
  scene.searchParams.set('view', '2d');
  await expect(page).toHaveURL(scene.href);
  await expect(page.locator('.leaflet-container')).toBeVisible();
  await expect(page.locator('canvas[data-graphics-context]')).toHaveCount(0);
  await expect(recovery).toBeHidden();
});

test('the walkthrough keeps its poster and can retry a failed video file', async ({ context, page }) => {
  const walkthrough = new URL(localDemoUrl(FIRST_PROJECT_WALKTHROUGH_HREF));
  const fileUrl = '/first-project-video-fixture.mp4';
  let playbackRequests = 0;
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== walkthrough.origin || request.method() !== 'GET') return route.abort();
    if (url.pathname === '/api/multimedia/playback/media' && url.searchParams.get('mediaId') === '43') {
      playbackRequests += 1;
      return route.fulfill({ json: { success: true, data: { id: 43, fileUrl } } });
    }
    if (url.pathname === fileUrl) return route.fulfill({ status: 503 });
    return route.continue();
  });

  await page.goto(walkthrough.href, { waitUntil: 'domcontentloaded' });
  const player = page.locator('video[aria-label="First Project video walkthrough"]');
  await expect(player).toHaveAttribute('src', fileUrl);
  await player.evaluate((video: HTMLVideoElement) => { void video.play().catch(() => undefined); });

  const poster = page.getByRole('img', { name: 'First Project video walkthrough' });
  await expect(poster).toBeVisible();
  await expect(page.getByText('The video could not play.', { exact: true })).toBeVisible();
  await expect(page.getByText('Wait for', { exact: false }).filter({ hasText: 'ThreeD Project saved' })).toBeVisible();
  await page.getByRole('button', { name: 'Retry Video' }).click();
  await expect(player).toHaveAttribute('src', fileUrl);
  expect(playbackRequests).toBeGreaterThanOrEqual(2);
  await expect(page).toHaveURL(walkthrough.href);
});
