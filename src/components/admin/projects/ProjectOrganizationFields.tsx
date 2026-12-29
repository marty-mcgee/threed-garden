'use client';

import { useEffect, useRef } from 'react';
import { ChevronRight, Tags } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { statuses, type OrganizationRow } from '@/libraries/services/project/organization';
import type { ProjectDraft } from './project-editor-draft';

type Fields = ProjectDraft['organization'];

export function ProjectOrganizationFields({ draft, onChange, disabled, conflict, resolve }: {
  draft: Fields;
  onChange: (value: Fields) => void;
  disabled: boolean;
  conflict: OrganizationRow['details'] | undefined;
  resolve: (keepDraft: boolean) => void;
}) {
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (conflict && panel.current) panel.current.open = true;
  }, [conflict]);
  const change = (value: Partial<Fields>) => onChange({
    ...draft,
    ...value,
  });
  const summary = [
    draft.archived && 'Archived',
    draft.favorite && 'Favorite',
    draft.status,
    draft.collection.trim(),
    draft.client.trim(),
    draft.tags.trim(),
  ].filter(Boolean).join(' · ');

  return <details ref={panel} data-project-organization="" className="group min-w-0 rounded-lg border bg-card px-3 py-2 text-xs any-pointer-coarse:[&_button]:min-h-11">
    <summary className="flex min-h-7 cursor-pointer list-none items-center gap-2 any-pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
      <Tags aria-hidden="true" className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
      <span className="text-sm font-semibold">Organize</span>
      <span className="min-w-0 flex-1 truncate text-muted-foreground group-open:invisible">
        {conflict ? 'Compare changes' : summary || 'Collection, client, tags and status'}
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 group-open:rotate-90" />
    </summary>
    {conflict && <div role="alert" className="my-2 grid gap-1 break-words rounded-md border p-2">
      <strong>Changed elsewhere. Compare the saved details with your draft below.</strong>
      <p>{conflict.favorite ? 'Favorite' : 'Standard'} · {conflict.archived ? 'Archived' : 'Active'} · {conflict.status || 'No status'}</p>
      <p>Collection — {conflict.collection || 'None'}</p>
      <p>Client — {conflict.client || 'None'}</p>
      <p>Tags — {conflict.tags.join(', ') || 'None'}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => resolve(false)}>Discard draft and use saved</Button>
        <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => resolve(true)}>Keep editing my draft</Button>
      </div>
    </div>}
    <fieldset disabled={disabled} className="mt-2 grid min-w-0 gap-2 sm:grid-cols-2 [&_input]:text-xs">
      <p className="text-muted-foreground sm:col-span-2">Private to you. Archiving hides this Project on the active Dashboard and preserves access.</p>
      <label className="grid gap-1">Collection<Input name="collection" className="h-8" maxLength={80} value={draft.collection}
        onChange={event => change({ collection: event.target.value })} /></label>
      <label className="grid gap-1">Client<Input name="client" className="h-8" maxLength={100} value={draft.client}
        onChange={event => change({ client: event.target.value })} /></label>
      <label className="grid gap-1">Tags, separated by commas<Input name="tags" className="h-8" value={draft.tags}
        onChange={event => change({ tags: event.target.value })} /></label>
      <label className="grid gap-1">Status
        <select name="status" className="h-8 rounded-md border bg-background px-2" value={draft.status}
          onChange={event => change({ status: event.target.value as Fields['status'] })}>
          <option value="">No status</option>
          {statuses.map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
      <div className="flex gap-4 sm:col-span-2 any-pointer-coarse:[&_label]:min-h-11">
        <label className="flex min-h-7 items-center gap-2"><input name="favorite" type="checkbox" checked={draft.favorite}
          onChange={event => change({ favorite: event.target.checked })} />Favorite</label>
        <label className="flex min-h-7 items-center gap-2"><input name="archived" type="checkbox" checked={draft.archived}
          onChange={event => change({ archived: event.target.checked })} />Archived</label>
      </div>
    </fieldset>
  </details>;
}
