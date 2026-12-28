'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ReviewHistory } from '@/components/threed/design/ClientReviews';
import { emptyOrganization, parseOrganization, statuses, type OrganizationRow } from '@/libraries/services/project/organization';

export function useOrganization(ids: string) {
  const [drafts] = useState(() => new Map<number, { revision: number; fields: FormData }>());
  const [pending, setPending] = useState<Record<number, boolean>>({});
  const [messages, setMessages] = useState<Record<number, string>>({});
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
    drafts,
    pending,
    messages,
    markPending: (id: number, busy: boolean) => setPending(current => ({
      ...current,
      [id]: busy,
    })),
    notify: (id: number, message: string) => setMessages(current => ({
      ...current,
      [id]: message,
    })),
    failed,
    ready: loaded === ids && !failed,
    reload: () => setRetry(value => value + 1),
    saved: (row: OrganizationRow) => setRows(current => (current[row.projectId]?.revision ?? 0) >= row.revision ? current : ({
      ...current,
      [row.projectId]: row,
    })),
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

export function OrganizationEditor({ projectId, organization }: {
  projectId: number;
  organization: ReturnType<typeof useOrganization>;
}) {
  const { drafts, saved } = organization;
  const row = organization.rows[projectId];
  const details = row?.details ?? emptyOrganization;
  const draft = drafts.get(projectId);
  const [revision, setRevision] = useState(draft?.revision ?? row?.revision ?? 0);
  const conflict = row && revision < row.revision;
  const fields = draft?.fields;
  const busy = Boolean(organization.pending[projectId]);
  const message = organization.messages[projectId];
  const setMessage = (text: string) => organization.notify(projectId, text);
  const [reset, setReset] = useState(0);
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (conflict && panel.current) panel.current.open = true;
  }, [conflict]);
  return <details ref={panel} className="mb-3 rounded-md border p-2 text-xs">
    <summary className="cursor-pointer break-words py-2">
      {[details.favorite && '★ Favorite', details.archived && 'Archived', details.status, details.collection, 'Organize'].filter(Boolean).join(' · ')}
      {message && <span role="status" className="mt-1 block text-muted-foreground">{message}</span>}
    </summary>
    {conflict && <div role="alert" className="grid gap-2 break-words py-2">
      <strong>Changed elsewhere. Compare the saved details with your draft below.</strong>
      <p>{details.favorite ? 'Favorite' : 'Standard'} · {details.archived ? 'Archived' : 'Active'} · {details.status || 'No status'}</p>
      <p>Collection — {details.collection || 'None'}</p>
      <p>Client — {details.client || 'None'}</p>
      <p>Tags — {details.tags.join(', ') || 'None'}</p>
      <Button type="button" variant="outline" disabled={busy} onClick={() => {
        drafts.delete(projectId);
        setRevision(row.revision);
        setReset(value => value + 1);
        setMessage('Loaded the saved details.');
      }}>Discard draft and use saved</Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => {
        if (draft) drafts.set(projectId, { ...draft, revision: row.revision });
        setRevision(row.revision);
        setMessage('Review your draft. Saving replaces the saved organization details.');
      }}>Keep editing my draft</Button>
    </div>}
    <form key={reset} onChange={event => {
      drafts.set(projectId, {
        revision,
        fields: new FormData(event.currentTarget),
      });
      setMessage('Unsaved organization changes.');
    }} onSubmit={async event => {
      event.preventDefault();
      if (busy || conflict) return;
      const form = new FormData(event.currentTarget);
      let draft;
      try {
        draft = parseOrganization({
          favorite: form.has('favorite'),
          archived: form.has('archived'),
          client: form.get('client'),
          collection: form.get('collection'),
          status: form.get('status'),
          tags: String(form.get('tags')).split(','),
        });
      } catch {
        setMessage('Use up to 12 tags of 32 characters each.');
        return;
      }
      organization.markPending(projectId, true);
      setMessage('');
      try {
        const response = await fetch('/api/project/organization', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectId,
            revision,
            details: draft,
          }),
        });
        if (response.status === 409) {
          const latest = await fetch('/api/project/organization?ids=' + projectId, { cache: 'no-store' });
          if (!latest.ok) throw new Error();
          const [updated]: OrganizationRow[] = await latest.json();
          if (!updated || updated.projectId !== projectId || updated.revision <= revision) throw new Error();
          saved(updated);
          setMessage('Your draft is still available.');
          return;
        }
        if (!response.ok) throw new Error();
        const result = await response.json();
        drafts.delete(projectId);
        saved(result);
        setMessage('Organization saved.');
      } catch {
        setMessage('Unable to save. Your edits are still here. Please retry.');
      } finally {
        organization.markPending(projectId, false);
      }
    }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3 py-2">
        <p>Private to you. Archive hides this card from your active Dashboard. Access stays unchanged.</p>
        <label><input name="favorite" type="checkbox" defaultChecked={fields?.has('favorite') ?? details.favorite} /> Favorite</label>
        <label>Collection<Input name="collection" maxLength={80} defaultValue={String(fields?.get('collection') ?? details.collection)} /></label>
        <label>Client<Input name="client" maxLength={100} defaultValue={String(fields?.get('client') ?? details.client)} /></label>
        <label>Tags, separated by commas<Input name="tags" defaultValue={String(fields?.get('tags') ?? details.tags.join(', '))} /></label>
        <label>Status<select name="status" className="block h-10 w-full rounded-md border bg-background" defaultValue={String(fields?.get('status') ?? details.status)}>
          <option value="">No status</option>
          {statuses.map(value => <option key={value}>{value}</option>)}
        </select></label>
        <label><input name="archived" type="checkbox" defaultChecked={fields?.has('archived') ?? details.archived} /> Archived</label>
        <Button type="submit" size="sm" disabled={Boolean(conflict)}>{busy ? 'Saving…' : 'Save organization'}</Button>
      </fieldset>
    </form>
  </details>;
}
