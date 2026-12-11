import { execFile } from 'node:child_process';
import { basename, join } from 'node:path';
import { playwrightDemos, type PlaywrightCaptureStatus, type PlaywrightDemo, type PlaywrightCapture } from './playwright-capture-contract';

type CaptureState = {
  busy: boolean;
  runs: Map<PlaywrightDemo, { actorId: string; capture: PlaywrightCapture }>;
};

// Keep a single recorder across route reloads in the local development process.
const local = globalThis as typeof globalThis & { threeDPlaywrightCapture?: CaptureState };
const state = local.threeDPlaywrightCapture ??= { busy: false, runs: new Map() };

export function readPlaywrightCapture(actorId: string, demo: PlaywrightDemo): PlaywrightCaptureStatus {
  const run = state.runs.get(demo);
  return {
    busy: state.busy,
    capture: run?.actorId === actorId ? run.capture : null,
  };
}

function captureEnvironment(origin: string, demo: PlaywrightDemo): NodeJS.ProcessEnv {
  // Keep the browser, OS and conversion settings without forwarding App secrets.
  const inherited = [
    'PATH', 'HOME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'SystemRoot',
    'WINDIR', 'TEMP', 'TMP', 'TMPDIR', 'ProgramFiles', 'ProgramFiles(x86)',
    'DISPLAY', 'XAUTHORITY', 'XDG_RUNTIME_DIR', 'PLAYWRIGHT_BROWSERS_PATH',
    'THREED_CAPTURE_BROWSER', 'THREED_CAPTURE_HEADED', 'THREED_FFMPEG_PATH', 'THREED_FFPROBE_PATH',
  ];
  return {
    ...Object.fromEntries(inherited.map(key => [key, process.env[key]])),
    NODE_ENV: 'test',
    THREED_CAPTURE_BASE_URL: origin,
    THREED_CAPTURE_SOCCER_SCENARIO: demo === 'soccer-run-and-kick-simultaneously' ? 'simultaneous' : undefined,
  };
}

export function startPlaywrightCapture(actorId: string, demo: PlaywrightDemo, origin: string) {
  if (state.busy) return false;
  const cwd = process.cwd();
  const cli = join(cwd, 'node_modules', '@playwright', 'test', 'cli.js');
  const output = join(cwd, 'reference', 'playwright-scene-test-results');
  const run: { actorId: string; capture: PlaywrightCapture } = { actorId, capture: { status: 'recording' } };
  state.runs.set(demo, run);
  state.busy = true;

  try {
    execFile(process.execPath, [cli, 'test', `--project=${playwrightDemos[demo].runner}`, '--output', output], {
      cwd,
      env: captureEnvironment(origin, demo),
      windowsHide: true,
      timeout: 10 * 60_000,
    }, (error, stdout, stderr) => {
      const directory = /^Capture directory: (.+)$/m.exec(stdout)?.[1]?.trim();
      const name = directory ? basename(directory) : '';
      const folder = /^project-(20|21)-[a-z\d-]+-[a-z\d]{6}$/i.test(name) ? `reference/captures/${name}` : undefined;

      if (!error && folder) {
        run.capture = { status: 'completed', folder };
      } else {
        const output = stdout + stderr;
        const message = /Install FFmpeg and FFprobe/.test(output)
          ? 'Install FFmpeg and FFprobe to export the recording.'
          : /Executable doesn't exist|executable.*not found|Cannot find module.*playwright/i.test(output)
            ? 'Install Playwright and its recording browser in this checkout.'
            : 'Playwright did not finish the capture. Check the App and any files in the capture folder, then try again.';
        run.capture = { status: 'failed', message, folder };
      }
      state.busy = false;
    });
  } catch {
    run.capture = { status: 'failed', message: 'Playwright could not start. Check the local installation and try again.' };
    state.busy = false;
  }
  return true;
}
