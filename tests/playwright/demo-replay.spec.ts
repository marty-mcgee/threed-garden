import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { navigateGuestDemo, openGuestDemo } from './local-demo';

test('replays a recorded page and blocks requests missing from the archive', async ({ browser }, testInfo) => {
  const url = 'http://playwright-fixture.invalid/';
  const file = testInfo.outputPath('guest.har');
  await writeFile(file, JSON.stringify({
    log: {
      version: '1.2',
      creator: { name: 'ThreeD capture fixture', version: '1' },
      entries: [
        {
          request: { url, method: 'GET', headers: [] },
          response: {
            status: 200,
            headers: [{ name: 'content-type', value: 'text/html' }],
            content: { mimeType: 'text/html', text: '<main>Offline capture fixture</main>' },
          },
        },
      ],
    },
  }));
  const archive = { file, mode: 'replay' } as const;
  const context = await openGuestDemo(browser, archive);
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
    await context.close();
  }
});

test('explains why development-mode navigation cannot be archived', async ({ page }, testInfo) => {
  const url = 'http://playwright-fixture.invalid/';
  await page.route(url, route => route.fulfill({
    contentType: 'text/html',
    body: '<script>self.__next_r = "fixture";</script><main>Development Scene</main>',
  }));
  await expect(navigateGuestDemo(page, url, { file: testInfo.outputPath('guest.har'), mode: 'record' }))
    .rejects.toThrow('Offline capture archives require a production-mode App build.');
});
