import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 640, height: 360 } });

test('records a browser interaction and saves a still', async ({ page }, testInfo) => {
  const fixture = testInfo.outputPath('fixture.html');
  await writeFile(fixture, '<button onclick="this.textContent = \'Scene\'">Design</button>', 'utf8');
  await page.goto(pathToFileURL(fixture).href);
  const still = testInfo.outputPath('02-scene.png');
  const video = testInfo.outputPath('capture.webm');

  await page.screencast.start({ path: video, size: { width: 640, height: 360 } });
  try {
    await page.getByRole('button', { name: 'Design' }).click();
    await expect(page.getByRole('button', { name: 'Scene' })).toBeVisible();
    await page.screenshot({ path: still });
    // Hold the final frame briefly so the recorder captures the visible result.
    await page.waitForTimeout(500);
  } finally {
    await page.screencast.stop();
  }

  expect((await readFile(still)).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect((await readFile(video)).subarray(0, 4).toString('hex')).toBe('1a45dfa3');
});
