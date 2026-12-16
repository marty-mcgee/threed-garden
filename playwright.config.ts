import { defineConfig } from '@playwright/test';

const captureBrowser = {
  browserName: 'chromium' as const,
  channel: process.env.THREED_CAPTURE_BROWSER === 'edge' ? 'msedge' : 'chromium',
  headless: process.env.THREED_CAPTURE_HEADED !== '1',
};

export default defineConfig({
  testDir: 'tests/playwright',
  outputDir: 'test-results/playwright',
  reporter: 'list',
  workers: 1,
  projects: [
    {
      name: 'smoke',
      testMatch: '**/*.spec.ts',
      use: { browserName: 'chromium' },
    },
    {
      name: 'project-20',
      testMatch: '**/project-20.demo.ts',
      timeout: 150_000,
      use: captureBrowser,
    },
    {
      name: 'project-21',
      testMatch: '**/project-21.demo.ts',
      timeout: 420_000,
      use: captureBrowser,
    },
    {
      name: 'starter-scenario',
      testMatch: '**/starter-scenario.demo.ts',
      timeout: 720_000,
      use: { browserName: 'chromium', channel: 'msedge', headless: false },
    },
  ],
});
