'use client';

import { useEffect, useState } from 'react';
import { Circle, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  isPlaywrightDemo,
  isPlaywrightLoopback,
  playwrightDemos,
  type PlaywrightCaptureStatus,
  type PlaywrightDemo,
} from '@/libraries/services/multimedia/playwright-capture-contract';

export function ProjectPlaywrightCapture({ projectId }: { projectId: string }) {
  const demos = (Object.keys(playwrightDemos) as PlaywrightDemo[])
    .filter(demo => playwrightDemos[demo].projectId === projectId);
  const [selected, select] = useState(demos[0]);
  const [open, setOpen] = useState(false);
  const [local, setLocal] = useState(false);

  useEffect(() => {
    setLocal(window.location.protocol === 'http:' && isPlaywrightLoopback(window.location.hostname));
  }, []);

  if (!local || !selected) return null;

  return <details className="mb-3 rounded-md border px-3 py-2" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer font-medium"><Video className="mr-1.5 inline h-3.5 w-3.5 text-cyan-500" aria-hidden />Playwright</summary>
    {open && <div className="mt-2 space-y-2">
      {demos.length > 1 ? <label className="grid gap-1">
        Demo
        <select className="h-8 w-full rounded-md border bg-background px-2" value={selected}
          onChange={event => { if (isPlaywrightDemo(event.target.value)) select(event.target.value); }}>
          {demos.map(demo => <option key={demo} value={demo}>{playwrightDemos[demo].label}</option>)}
        </select>
      </label> : <p className="font-medium">{playwrightDemos[selected].label}</p>}
      <p className="text-muted-foreground">Playwright runs this demo in a separate guest browser and saves the files locally.</p>
      <RecordDemo key={selected} demo={selected} />
    </div>}
  </details>;
}

const unavailable = 'The local Playwright recorder could not be reached.';

function RecordDemo({ demo }: { demo: PlaywrightDemo }) {
  const endpoint = `/api/project/playwright-capture?demo=${demo}`;
  const [status, setStatus] = useState<PlaywrightCaptureStatus | null>(null);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState('');
  const [revision, refresh] = useState(0);

  useEffect(() => {
    if (starting) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const response = await fetch(endpoint, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error(unavailable);
        const next: PlaywrightCaptureStatus = await response.json();
        if (controller.signal.aborted) return;
        setStatus(next);
        setMessage(current => current === unavailable ? '' : current);
        if (next.busy) timer = setTimeout(load, 3_000);
      } catch {
        if (controller.signal.aborted) return;
        setMessage(unavailable);
        timer = setTimeout(load, 5_000);
      }
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [endpoint, revision, starting]);

  async function record() {
    setStarting(true);
    setMessage('');
    try {
      const response = await fetch(endpoint, { method: 'POST' });
      const next = await response.json();
      if (!response.ok) throw new Error(next.error || unavailable);
      setStatus(next);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : unavailable);
    } finally {
      setStarting(false);
      refresh(value => value + 1);
    }
  }

  const capture = status?.capture;
  return <>
    <Button type="button" size="sm" className="h-8 gap-1.5" disabled={!status || status.busy || starting} onClick={record}>
      <Circle className="h-3 w-3 fill-current" aria-hidden />Record Now
    </Button>
    {message && <p role="alert">{message}</p>}
    {!status && !message && <p role="status">Checking recorder…</p>}
    {status?.busy ? <p role="status">{capture?.status === 'recording' ? 'Recording demo…' : 'Another Playwright recording is running.'}</p>
      : capture?.status === 'completed' ? <p role="status">Saved <code>demo.mp4</code> and <code>poster.webp</code>.</p>
        : capture?.status === 'failed' && <p role="alert">{capture.message}</p>}
    {capture && 'folder' in capture && capture.folder && <p className="break-all"><code>{capture.folder}</code></p>}
  </>;
}
