import { mkdir, mkdtemp } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { exportCapture } from '../../src/libraries/scripts/capture-media';

const viewport = { width: 1920, height: 1080 };
const projectPath = '/dashboard/scene?projectId=20&view=design';

test('capture Project 20 from Design to 3D', async ({ browser }) => {
  const base = new URL(process.env.THREED_CAPTURE_BASE_URL ?? 'http://localhost:4444');
  if (base.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)
    || base.username || base.password) {
    throw new Error('THREED_CAPTURE_BASE_URL must point to a running local HTTP App.');
  }

  const captures = resolve('reference/captures');
  await mkdir(captures, { recursive: true });
  const directory = await mkdtemp(join(captures, 'project-20-design-to-3d-'));
  const context = await browser.newContext({ viewport, colorScheme: 'dark', serviceWorkers: 'block' });
  let backend: string | null = null;

  console.log('Capture directory: ' + directory);
  try {
    await context.route('**/*', route => /^(GET|HEAD|OPTIONS)$/.test(route.request().method())
      ? route.continue()
      : route.abort('blockedbyclient'));
    const page = await context.newPage();
    const response = await page.goto(new URL(projectPath, base).href, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    });
    expect(response?.ok(), 'The running ThreeD App should serve public Project 20').toBe(true);
    await expect(page).toHaveURL(new URL(projectPath, base).href);
    const workspace = page.getByTestId('project-scene-workspace');
    const design = page.getByRole('button', { name: 'ThreeD Design View', exact: true });
    const scene = page.getByTitle('3D View', { exact: true });
    const canvas = workspace.locator('canvas[data-graphics-context]').first();

    await expect(design).toHaveAttribute('aria-pressed', 'true', { timeout: 45_000 });
    await expect(workspace).toHaveAttribute('aria-busy', 'false', { timeout: 60_000 });
    await expect(canvas).toBeVisible({ timeout: 30_000 });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.screenshot({ path: join(directory, '01-design.png') });

    await page.screencast.start({ path: join(directory, 'capture.webm'), size: viewport, fps: 30 });
    try {
      // Deliberate reading time for viewers. Scene readiness is checked separately.
      await page.waitForTimeout(1_400);
      await scene.click();
      await expect(scene).toHaveAttribute('aria-pressed', 'true');
      await expect(workspace).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 });
      await expect(canvas).toBeVisible({ timeout: 30_000 });
      await expect(canvas).toHaveAttribute('data-graphics-context', /^(webgpu|webgl2)$/);
      backend = await canvas.getAttribute('data-graphics-context');
      await scene.blur();
      await page.mouse.move(20, viewport.height - 20);
      await page.waitForTimeout(700);
      await page.screenshot({ path: join(directory, '02-scene.png') });
      await page.waitForTimeout(1_700);
    } finally {
      await page.screencast.stop();
    }
  } finally {
    await context.close();
  }

  const movie = await exportCapture(directory);
  expect({ width: movie.width, height: movie.height }).toEqual(viewport);
  console.log('Project 20 / ' + backend + ' / ' + movie.width + '?' + movie.height
    + ' / ' + movie.seconds.toFixed(2) + ' s / ' + join(directory, 'demo.mp4'));
});
