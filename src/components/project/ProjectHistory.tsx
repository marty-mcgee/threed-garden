'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { VersionSelection } from './SavedProjectTemplate';

type Version = {
  id: number;
  createdAt: string;
  preview: string | null;
};

type HistoryPage = {
  items: Version[];
  more: boolean;
};

type Details = Omit<VersionSelection, 'createdAt'> & {
  levels: number;
  walls: number;
  surfaces: number;
  roofs: number;
  stairs: number;
  markers: number;
  estimate: boolean;
  terrain: boolean;
};

type HistoryProps = {
  projectId: number;
  recover: (selection: VersionSelection) => void;
};

function InspectVersion({ projectId, id, createdAt, recover }: HistoryProps & Pick<Version, 'id' | 'createdAt'>) {
  const [details, setDetails] = useState<Details>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const url = '/api/project/versions?projectId=' + projectId + '&id=' + id;
  async function inspect() {
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error();
      const value = await response.json();
      if (value?.versionId !== id) throw new Error();
      setDetails(value);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return <div className="mt-2 space-y-2 text-xs">
    {failed && <p role="alert">Version unavailable. Check access or retry.</p>}
    {details ? <>
      <p>{details.levels} Levels · {details.walls} walls · {details.surfaces} surfaces · {details.roofs} roofs · {details.stairs} stairs · {details.markers} markers</p>
      <p>{details.estimate ? 'Includes estimate' : 'No estimate'} · {details.terrain ? 'Includes Terrain' : 'No Terrain'}</p>
      <div className="flex flex-wrap items-center gap-2">
        <a className="underline" href={url + '&export=design'}>Export Design JSON</a>
        <Button size="sm" variant="outline" onClick={() => recover({
          versionId: id,
          createdAt,
          expectedConfiguration: details.expectedConfiguration,
        })}>Recover as new Project</Button>
      </div>
    </> : <Button variant="outline" size="sm" disabled={busy} onClick={inspect}>{busy ? 'Loading…' : 'Inspect version ' + id}</Button>}
  </div>;
}

export function ProjectHistory({ projectId, recover }: HistoryProps) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<HistoryPage>();
  const [cursors, setCursors] = useState<number[]>([]);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const before = cursors.at(-1);
    setPage(undefined);
    setFailed(false);
    async function load() {
      try {
        const response = await fetch('/api/project/versions?projectId=' + projectId + (before ? '&before=' + before : ''), {
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        });
        if (!response.ok) throw new Error();
        const history: HistoryPage = await response.json();
        if (!Array.isArray(history?.items)) throw new Error();
        if (!controller.signal.aborted) setPage(history);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [open, projectId, cursors, reload]);

  return <details className="mb-3 min-w-0 text-sm" onToggle={event => {
    setOpen(event.currentTarget.open);
    if (!event.currentTarget.open) {
      setPage(undefined);
      setCursors([]);
    }
  }}>
    <summary className="cursor-pointer py-2 font-medium">Project history</summary>
    {open && <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Saved versions, newest first. Outlines show visible Design geometry at save time.</p>
      {failed ? <p role="alert">History unavailable. <Button size="sm" variant="outline"
        onClick={() => setReload(value => value + 1)}>Retry history</Button></p>
        : !page ? <p role="status">Loading versions…</p>
        : !page.items.length ? <p>No versions here. Use Save Project in the Scene to record a version.</p>
        : <ol className="space-y-2">{page.items.map(item => <li key={item.id} className="rounded-md border p-2">
          <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
            <strong>Version {item.id}</strong>
            <time className="text-muted-foreground" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
          </div>
          {item.preview ? <svg role="img" aria-label="Saved Design outline" viewBox="0 0 320 180" className="w-full rounded bg-muted text-emerald-700 dark:text-emerald-300">
            <path d={item.preview} fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="2" />
          </svg> : <p className="text-xs text-muted-foreground">No Design preview available</p>}
          <InspectVersion projectId={projectId} id={item.id} createdAt={item.createdAt} recover={recover} />
        </li>)}</ol>}
      <div className="flex flex-wrap gap-2">
        {cursors.length > 0 && <Button size="sm" variant="outline" onClick={() => setCursors(cursors.slice(0, -1))}>Newer versions</Button>}
        {page?.more && page.items.length > 0 && <Button size="sm" variant="outline"
          onClick={() => setCursors([...cursors, page.items[page.items.length - 1].id])}>Older versions</Button>}
      </div>
    </div>}
  </details>;
}
