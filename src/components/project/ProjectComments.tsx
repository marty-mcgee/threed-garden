'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

type CommentPage = {
  versionId: number | null;
  more: boolean;
  items: {
    id: number;
    author: string;
    owner: boolean;
    unread: boolean;
    body: string;
    createdAt: string;
    versionId: number | null;
  }[];
};

const endpoint = '/api/project/comments';

export function useCommentNotifications(ids: string) {
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!ids) return;
    const keys = ids.split(',');
    let current: AbortController | undefined;
    async function refresh() {
      current?.abort();
      current = new AbortController();
      const { signal } = current;
      const result: Record<number, number> = {};
      try {
        for (let index = 0; index < keys.length; index += 100) {
          const response = await fetch(endpoint + '?ids=' + keys.slice(index, index + 100).join(','), {
            cache: 'no-store',
            signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
          });
          if (!response.ok) throw new Error();
          for (const row of await response.json()) result[row.projectId] = row.unread;
        }
        if (!signal.aborted) setCounts(result);
      } catch {
        if (!signal.aborted) setCounts({});
      }
    }
    void refresh();
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 60000);
    window.addEventListener('focus', refresh);
    return () => {
      current?.abort();
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [ids, revision]);
  return {
    counts,
    refresh: () => setRevision(value => value + 1),
  };
}

const context = (id: number | null) => id === null ? 'Project discussion' : 'Version ' + id;

export function ProjectComments({ projectId, unread, refresh, initiallyOpen = false }: {
  initiallyOpen?: boolean;
  projectId: number;
  unread: number;
  refresh: () => void;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [page, setPage] = useState<CommentPage>();
  const [before, setBefore] = useState<number>();
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [body, setBody] = useState('');
  const [draftVersion, setDraftVersion] = useState<number | null>();
  const key = useRef('');
  useEffect(() => {
    if (!open) return;
    let current: AbortController | undefined;
    async function load() {
      current?.abort();
      current = new AbortController();
      const { signal } = current;
      try {
        const response = await fetch(endpoint + '?projectId=' + projectId + (before ? '&before=' + before : ''), {
          cache: 'no-store',
          signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
        });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!signal.aborted) {
          setPage(result);
          setFailed(false);
        }
      } catch {
        if (signal.aborted) return;
        setPage(undefined);
        setFailed(true);
      }
    }
    void load();
    const timer = setInterval(load, 30000);
    window.addEventListener('focus', load);
    return () => {
      current?.abort();
      clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, [projectId, open, before, revision]);

  const ids = page?.items.filter(item => item.unread).map(item => item.id) ?? [];
  const changed = draftVersion !== undefined && page?.versionId !== draftVersion;
  async function submit(read: boolean) {
    if (!page || busy || (!read && (!body.trim() || changed))) return;
    setBusy(true);
    setMessage('');
    try {
      if (!read) key.current ||= crypto.randomUUID();
      const response = await fetch(endpoint, {
        method: read ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify(read ? { projectId, ids } : {
          projectId,
          versionId: page.versionId,
          body,
          requestKey: key.current,
        }),
      });
      if (response.status === 409) {
        setMessage('The saved version changed. Review your draft before posting.');
        return;
      }
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (read ? !result.success : !result.id) throw new Error();
      if (!read) {
        key.current = '';
        setBody('');
        setDraftVersion(undefined);
        setBefore(undefined);
      }
      setMessage(read ? 'Displayed comments marked read.' : 'Comment posted.');
    } catch {
      setMessage(read ? 'Read status unconfirmed. Retry.' : 'Post unconfirmed. Check the discussion before retrying.');
    } finally {
      setBusy(false);
      setPage(undefined);
      setRevision(value => value + 1);
      refresh();
    }
  }

  return <details open={open} className="mb-3 text-sm" onToggle={event => {
    setOpen(event.currentTarget.open);
    if (!event.currentTarget.open) {
      setPage(undefined);
      setBefore(undefined);
    }
  }}>
    <summary className="cursor-pointer py-2 font-medium">Project comments{unread > 0 && <span className="ml-2 rounded bg-muted px-2 py-1 text-xs">{unread} unread</span>}</summary>
    {open && <div className="space-y-2">
      <p role="status" className="text-xs">{message}</p>
      {!page && (failed ? <p role="alert">Discussion unavailable. <Button size="sm" variant="outline"
        onClick={() => setRevision(value => value + 1)}>Retry comments</Button></p> : <p>Loading comments…</p>)}
      {page && <>
        <label className="block text-xs">{context(page.versionId)} · Visible to the owner and Project collaborators. Comments are excluded from client reviews.
          <textarea className="mt-1 block w-full rounded border bg-background p-2 text-sm" rows={3} maxLength={2000}
            value={body} disabled={busy} onChange={event => {
              key.current = '';
              setBody(event.target.value);
              setDraftVersion(event.target.value ? draftVersion === undefined ? page.versionId : draftVersion : undefined);
            }} />
        </label>
        {changed && <Button size="sm" variant="outline" onClick={() => {
          key.current = '';
          setDraftVersion(page.versionId);
        }}>Use latest version for draft</Button>}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy || !body.trim() || changed} onClick={() => submit(false)}>Post comment</Button>
          {!!ids.length && <Button size="sm" variant="outline" disabled={busy} onClick={() => submit(true)}>Mark displayed read</Button>}
        </div>
        {!page.items.length && <p>No comments yet.</p>}
        <ol className="space-y-2">{page.items.map(item => <li key={item.id} className="break-words rounded border p-2">
          <strong>{item.author}{item.owner && ' · Owner'}</strong>{item.unread && ' · Unread'}
          <p className="text-xs text-muted-foreground">{context(item.versionId)} · <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time></p>
          <p className="whitespace-pre-wrap">{item.body}</p>
        </li>)}</ol>
        <div className="flex flex-wrap gap-2">
          {before && <Button size="sm" variant="outline" onClick={() => setBefore(undefined)}>Newest comments</Button>}
          {page.more && <Button size="sm" variant="outline" onClick={() => setBefore(page.items.at(-1)?.id)}>Older comments</Button>}
        </div>
      </>}
    </div>}
  </details>;
}
