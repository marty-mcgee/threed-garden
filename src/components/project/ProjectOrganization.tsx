'use client';

import { useEffect, useState } from 'react';
import { ReviewHistory } from '@/components/threed/design/ClientReviews';
import type { OrganizationRow } from '@/libraries/services/project/organization';

export function useOrganization(ids: string) {
  const [rows, setRows] = useState<Record<number, OrganizationRow>>({});
  const [loaded, setLoaded] = useState('');
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!ids) return;
    const controller = new AbortController();
    async function load() {
      const list = ids.split(',');
      for (let start = 0; start < list.length; start += 100) {
        const response = await fetch('/api/project/organization?ids=' + list.slice(start, start + 100).join(','), {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
          cache: 'no-store',
        });
        if (!response.ok) throw new Error();
        const result: OrganizationRow[] = await response.json();
        if (controller.signal.aborted) return;
        setRows(current => {
          const next = { ...current };
          for (const row of result) {
            if ((next[row.projectId]?.revision ?? 0) < row.revision) next[row.projectId] = row;
          }
          return next;
        });
      }
      if (!controller.signal.aborted) setLoaded(ids);
    }
    setFailed(false);
    void load().catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [ids, retry]);
  return {
    rows,
    failed,
    ready: loaded === ids && !failed,
    reload: () => setRetry(value => value + 1),
  };
}

export function ReviewManager({ projectId }: { projectId: number }) {
  const [open, setOpen] = useState(false);
  return <details className="mb-3 rounded-md border p-2 text-xs" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer py-2">Client reviews</summary>
    {open && <>
      <p className="mb-2 text-muted-foreground">Each link shows a saved proposal. It excludes later Project edits and Project comments.</p>
      <ReviewHistory projectId={projectId} />
    </>}
  </details>;
}
