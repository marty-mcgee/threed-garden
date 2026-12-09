import { defineConfig } from '@playwright/test';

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
      use: {
        browserName: 'chromium',
        channel: process.env.THREED_CAPTURE_BROWSER === 'edge' ? 'msedge' : undefined,
        headless: process.env.THREED_CAPTURE_HEADED !== '1',
      },
    },
  ],
});
