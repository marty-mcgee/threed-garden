import { mkdir, mkdtemp } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { exportCapture } from '../../src/libraries/scripts/capture-media';
import { demoArchive, demoViewport, localDemoUrl, navigateGuestDemo, openGuestDemo } from './local-demo';
import { expectSoccerScenarioCompleted, soccerScenarioName, soccerScenarioPanel, waitForSoccerScenario } from './soccer-scenario';

test('capture Project 21 Soccer Run + Kick', async ({ browser }) => {
  const url = localDemoUrl('/dashboard/scene?projectId=21');
  const captures = resolve('reference/captures');
  await mkdir(captures, { recursive: true });
  const directory = await mkdtemp(join(captures, 'project-21-soccer-run-and-kick-'));
  console.log('Capture directory: ' + directory);

  const archive = demoArchive('project-21');
  const { context, close } = await openGuestDemo(browser, archive);
  let backend: string | null = null;
  let captureCompleted = false;
  try {
    const page = await context.newPage();
    await navigateGuestDemo(page, url, archive);
    const workspace = page.getByTestId('project-scene-workspace');
    const canvas = workspace.locator('canvas[data-graphics-context]').first();
    const start = soccerScenarioPanel(page).getByRole('button', { name: `Run Scenario: ${soccerScenarioName}`, exact: true });
    await expect(workspace).toHaveAttribute('aria-busy', 'false', { timeout: 60_000 });
    const sceneView = page.getByTitle('3D View', { exact: true });
    if (await sceneView.getAttribute('aria-pressed') !== 'true') await sceneView.click();
    await expect(sceneView).toHaveAttribute('aria-pressed', 'true');
    await expect(canvas).toBeVisible({ timeout: 30_000 });
    await expect(canvas).toHaveAttribute('data-graphics-context', /^(webgpu|webgl2)$/);
    const simulations = workspace.getByRole('heading', { name: 'Simulations', exact: true, includeHidden: true });
    await simulations.waitFor({ state: 'attached', timeout: 30_000 });
    if (!(await simulations.isVisible())) {
      await page.getByRole('button', { name: 'Tools', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Simulations', exact: true }).click();
    }
    await expect(start).toBeEnabled({ timeout: 60_000 });
    backend = await canvas.getAttribute('data-graphics-context');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.screenshot({ path: join(directory, '01-scenario.png') });

    await page.screencast.start({ path: join(directory, 'capture.webm'), size: demoViewport, fps: 30 });
    try {
      // Leave time to read the opening and final frames in the exported demo.
      await page.waitForTimeout(1_000);
      await start.click();
      await waitForSoccerScenario(page, 210_000);
      await page.screenshot({ path: join(directory, '02-scene.png') });
      await expectSoccerScenarioCompleted(page);
      await page.waitForTimeout(1_500);
    } finally {
      await page.screencast.stop();
    }
    captureCompleted = true;
  } catch (error) {
    await context.pages()[0]?.screenshot({ path: join(directory, 'failure.png'), timeout: 5_000 }).catch(() => {});
    throw error;
  } finally {
    await close({ keepArchive: captureCompleted });
  }

  const movie = await exportCapture(directory);
  expect({ width: movie.width, height: movie.height }).toEqual(demoViewport);
  console.log(`Project 21 / ${backend} / ${movie.width}x${movie.height} / ${movie.seconds.toFixed(2)} s / ${join(directory, 'demo.mp4')}`);
});
