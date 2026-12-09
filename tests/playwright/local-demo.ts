import { expect, type Browser, type Page } from '@playwright/test';
import { link, mkdir, mkdtemp, rmdir, stat, unlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

export const demoViewport = { width: 1920, height: 1080 };

export function localDemoUrl(path: string) {
  const base = new URL(process.env.THREED_CAPTURE_BASE_URL ?? 'http://localhost:4444');
  if (base.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)
    || base.username || base.password) {
    throw new Error('THREED_CAPTURE_BASE_URL must point to a running local HTTP App.');
  }
  return new URL(path, base).href;
}

type DemoArchive = { file: string; mode: 'record' | 'replay' };

export function demoArchive(project: 'project-20' | 'project-21'): DemoArchive | undefined {
  const record = process.env.THREED_CAPTURE_RECORD_HAR;
  const replay = process.env.THREED_CAPTURE_REPLAY_HAR;
  if (record && replay) throw new Error('Choose either THREED_CAPTURE_RECORD_HAR or THREED_CAPTURE_REPLAY_HAR.');
  const directory = record || replay;
  if (directory) return { file: resolve(directory, project + '.har.zip'), mode: record ? 'record' : 'replay' };
}

export async function navigateGuestDemo(page: Page, url: string, archive?: DemoArchive) {
  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  expect(response?.ok(), 'The public Project Scene should load').toBe(true);
  await expect(page).toHaveURL(url);
  if (archive && await page.evaluate(() => typeof Reflect.get(globalThis, '__next_r') === 'string')) {
    throw new Error('Offline capture archives require a production-mode App build. Next.js development hydration uses a live debug WebSocket.');
  }
}

export async function openGuestDemo(browser: Browser, archive?: DemoArchive) {
  const context = await browser.newContext({
    viewport: demoViewport,
    colorScheme: 'dark',
    serviceWorkers: 'block',
    offline: archive?.mode === 'replay',
  });
  let staging: { directory: string; file: string } | undefined;
  async function close({ keepArchive = false } = {}) {
    try {
      await context.close();
      if (keepArchive && staging && archive) await link(staging.file, archive.file);
    } finally {
      if (staging) {
        await unlink(staging.file).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
        });
        await rmdir(staging.directory);
      }
    }
  }

  try {
    if (archive?.mode === 'record') {
      const existing = await stat(archive.file).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') throw error;
        return null;
      });
      if (existing) throw new Error('Choose a fresh capture archive directory: ' + archive.file);
      const parent = dirname(archive.file);
      await mkdir(parent, { recursive: true });
      const directory = await mkdtemp(join(parent, '.archive-'));
      staging = { directory, file: join(directory, 'capture.har.zip') };
      await context.routeFromHAR(staging.file, { update: true, updateMode: 'minimal', updateContent: 'attach' });
    }
    if (archive?.mode === 'replay') {
      await context.routeFromHAR(archive.file, { notFound: 'abort' });
      await context.routeWebSocket('**/*', socket => socket.close());
    }
    // Playwright checks routes in reverse registration order.
    await context.route('**/*', route => /^(GET|HEAD|OPTIONS)$/.test(route.request().method())
      ? route.fallback()
      : route.abort('blockedbyclient'));
    return { context, close };
  } catch (error) {
    await close();
    throw error;
  }
}
