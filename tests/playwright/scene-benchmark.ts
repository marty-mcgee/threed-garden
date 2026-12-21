import { chromium, expect, firefox } from '@playwright/test';
import { localDemoUrl } from './local-demo';

async function benchmark() {
  const [browserName, projectId, graphics = 'low'] = process.argv.slice(2);
  if ((browserName !== 'edge' && browserName !== 'firefox') || !/^\d+$/.test(projectId ?? '')
    || !Number.isSafeInteger(Number(projectId)) || Number(projectId) <= 0
    || (graphics !== 'low' && graphics !== 'standard')) {
    throw new Error('Usage: node --import tsx tests/playwright/scene-benchmark.ts <edge|firefox> <Project ID> [low|standard]');
  }
  const url = localDemoUrl('/dashboard/scene?' + new URLSearchParams({ projectId, view: '3d', graphics }));
  const headless = process.env.THREED_CAPTURE_HEADED !== '1';
  const browser = browserName === 'edge' ? await chromium.launch({ channel: 'msedge', headless }) : await firefox.launch({ headless });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block' });
    // Use a fresh guest session. The localhost App owns all Project and asset reads.
    await context.route('**/*', route => ['GET', 'HEAD', 'OPTIONS'].includes(route.request().method())
      ? route.continue() : route.abort());
    const page = await context.newPage();
    const renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) throw new Error('WebGL 2 hardware probe is unavailable.');
      const extension = gl.getExtension('WEBGL_debug_renderer_info');
      const name = extension && gl.getParameter(extension.UNMASKED_RENDERER_WEBGL);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return typeof name === 'string' ? name : null;
    });
    if (!renderer || /swiftshader|warp|basic render|llvmpipe|software|virtual/i.test(renderer)) {
      throw new Error('Hardware renderer could not be verified. Choose a hardware-accelerated browser before opening the Project.');
    }

    const started = performance.now();
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    expect(response?.ok(), 'Public Project Scene route').toBe(true);
    await expect.poll(() => new URL(page.url()).searchParams.get('projectId')).toBe(projectId);
    const workspace = page.getByTestId('project-scene-workspace');
    const canvas = workspace.locator('canvas[data-graphics-context]').first();
    const stopped = workspace.getByText('3D rendering stopped for safety', { exact: true });
    await expect(canvas.or(stopped).first()).toBeVisible({ timeout: 60_000 });
    if (await stopped.isVisible()) throw new Error('ThreeD stopped rendering before the Scene was ready. No benchmark sample was taken.');
    await expect(workspace).toHaveAttribute('aria-busy', 'false', { timeout: 60_000 });
    const readyMs = Math.round(performance.now() - started);
    await expect(canvas).toHaveAttribute('data-graphics-context', /^(webgpu|webgl2)$/);
    const backend = await canvas.getAttribute('data-graphics-context');

    await page.getByTitle('Scene Controls', { exact: true }).click();
    await expect(page.getByRole('switch', { name: 'Reduced Graphics' })).toHaveAttribute('aria-checked', graphics === 'low' ? 'true' : 'false');
    await page.getByRole('button', { name: 'Show Graphics Usage', exact: true }).click();
    const usage = page.getByRole('region', { name: 'Scene Graphics Usage' });
    await expect(usage).toBeVisible();

    const frames = await page.evaluate(() => new Promise<number[]>((resolve, reject) => {
      const durations: number[] = [];
      let previous: number | undefined;
      let frame: number;
      const timeout = window.setTimeout(() => {
        cancelAnimationFrame(frame);
        reject(new Error('The Scene did not produce 120 frame intervals within 15 seconds.'));
      }, 15_000);
      const sampler = {
        onFrame(now: number) {
          if (previous !== undefined) durations.push(now - previous);
          previous = now;
          if (durations.length === 120) {
            window.clearTimeout(timeout);
            resolve(durations);
          } else frame = requestAnimationFrame(sampler.onFrame);
        },
      };
      frame = requestAnimationFrame(sampler.onFrame);
    }));
    await expect(canvas).toHaveAttribute('data-graphics-context', /^(webgpu|webgl2)$/);
    const [memory, resources, buffer] = await usage.locator('dd').allTextContents();
    frames.sort((a, b) => a - b);
    console.log(JSON.stringify({
      browser: browserName, projectId: Number(projectId), graphics, webgl2ProbeRenderer: renderer, backend, readyMs,
      p95IdleFrameIntervalMs: Number(frames[Math.ceil(frames.length * 0.95) - 1].toFixed(2)),
      trackedGraphicsMemory: memory, texturesAndGeometries: resources, canvasBuffer: buffer,
    }, null, 2));
  } finally {
    await browser.close();
  }
}

void benchmark().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
