import { readdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { expect, test } from '@playwright/test';
import { navigateGuestDemo, openGuestDemo } from './local-demo';

test('records a successful guest page, replays it offline, and blocks unrecorded requests', async ({ browser }, testInfo) => {
  const url = 'http://playwright-fixture.invalid/';
  const file = testInfo.outputPath('guest.har.zip');
  const recording = { file, mode: 'record' } as const;
  const recorder = await openGuestDemo(browser, recording);
  let completed = false;
  try {
    const page = await recorder.context.newPage();
    await page.route(url, route => route.fulfill({ contentType: 'text/html', body: '<main>Offline capture fixture</main>' }));
    await navigateGuestDemo(page, url, recording);
    await expect(page.getByRole('main')).toHaveText('Offline capture fixture');
    completed = true;
  } finally {
    await recorder.close({ keepArchive: completed });
  }
  expect(await readdir(dirname(file))).toEqual(['guest.har.zip']);
  await expect(openGuestDemo(browser, recording)).rejects.toThrow('Choose a fresh capture archive directory');

  const archive = { file, mode: 'replay' } as const;
  const { context, close } = await openGuestDemo(browser, archive);
  try {
    const page = await context.newPage();
    await navigateGuestDemo(page, url, archive);
    await expect(page.getByRole('main')).toHaveText('Offline capture fixture');
    const uncaptured = page.waitForEvent('requestfailed', {
      predicate: request => request.url() === url + 'uncaptured',
    });
    await page.evaluate(() => fetch('/uncaptured').catch(() => undefined));
    expect((await uncaptured).failure()?.errorText).toMatch(/^net::ERR_(FAILED|INTERNET_DISCONNECTED)/);
  } finally {
    await close();
  }
});

test('discards the archive when the development-mode check fails', async ({ browser }, testInfo) => {
  const url = 'http://playwright-fixture.invalid/';
  const archive = { file: testInfo.outputPath('guest.har.zip'), mode: 'record' } as const;
  const { context, close } = await openGuestDemo(browser, archive);
  try {
    const page = await context.newPage();
    await page.route(url, route => route.fulfill({
      contentType: 'text/html',
      body: '<script>self.__next_r = "fixture";</script><main>Development Scene</main>',
    }));
    await expect(navigateGuestDemo(page, url, archive))
      .rejects.toThrow('Offline capture archives require a production-mode App build.');
  } finally {
    await close();
  }
  expect(await readdir(dirname(archive.file))).toEqual([]);
});
