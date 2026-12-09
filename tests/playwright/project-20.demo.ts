import { mkdir, mkdtemp } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { exportCapture } from '../../src/libraries/scripts/capture-media';
import { demoArchive, demoViewport as viewport, localDemoUrl, navigateGuestDemo, openGuestDemo } from './local-demo';

const projectPath = '/dashboard/scene?projectId=20&view=design';

test('capture Project 20 from Design to 3D', async ({ browser }) => {
  const url = localDemoUrl(projectPath);
  const captures = resolve('reference/captures');
  await mkdir(captures, { recursive: true });
  const directory = await mkdtemp(join(captures, 'project-20-design-to-3d-'));
  const archive = demoArchive('project-20');
  const { context, close } = await openGuestDemo(browser, archive);
  let backend: string | null = null;
  let captureCompleted = false;

  console.log('Capture directory: ' + directory);
  try {
    const page = await context.newPage();
    await navigateGuestDemo(page, url, archive);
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
    captureCompleted = true;
  } finally {
    await close({ keepArchive: captureCompleted });
  }

  const movie = await exportCapture(directory);
  expect({ width: movie.width, height: movie.height }).toEqual(viewport);
  console.log('Project 20 / ' + backend + ' / ' + movie.width + '?' + movie.height
    + ' / ' + movie.seconds.toFixed(2) + ' s / ' + join(directory, 'demo.mp4'));
});
