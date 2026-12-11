export const playwrightDemos = {
  'design-to-3d': { projectId: '20', label: 'Design to 3D', runner: 'project-20' },
  'soccer-run-and-kick': { projectId: '21', label: 'Soccer Run + Kick', runner: 'project-21' },
  'soccer-run-and-kick-simultaneously': { projectId: '21', label: 'Soccer Run + Kick (Simultaneously)', runner: 'project-21' },
} as const;

export type PlaywrightDemo = keyof typeof playwrightDemos;

export function isPlaywrightDemo(value: string | null): value is PlaywrightDemo {
  return value !== null && Object.hasOwn(playwrightDemos, value);
}

export function isPlaywrightLoopback(hostname: string) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
}

export type PlaywrightCapture = { status: 'recording' }
  | { status: 'completed'; folder: string }
  | { status: 'failed'; message: string; folder?: string };

export type PlaywrightCaptureStatus = {
  busy: boolean;
  capture: PlaywrightCapture | null;
};
