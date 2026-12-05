'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { PaidAccount } from '@/libraries/services/billing/admin-contract';
import type { AdminUserRecord } from '@/libraries/services/users/contracts';

type Owner = Pick<AdminUserRecord, 'id' | 'name' | 'email'>;
export type BillingDraft = { mode: 'create' | 'edit' | 'delete'; records: PaidAccount[] };

function OwnerPicker({ selected, choose }: { selected: Owner | null; choose: (owner: Owner) => void }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{ key: string; rows: Owner[]; total: number; error?: string } | null>(null);
  const key = JSON.stringify([search, page, attempt]);
  const current = response?.key === key ? response : null;
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ view: 'available-owners', search, page: String(page) });
        const res = await fetch('/api/admin/billing?' + params, {cache: 'no-store', signal: controller.signal});
        const body = await res.json();
        if (!res.ok) throw Error(body.error || 'Could not load Users.');
        if (!controller.signal.aborted) setResponse({key, rows: body.data, total: body.total});
      } catch (error) {
        if (!controller.signal.aborted) setResponse({key, rows: [], total: 0, error: error instanceof Error ? error.message : 'Could not load Users.'});
      }
    }, 150);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [key, page, search]);
  return <div className="space-y-2">
    <label className="block text-sm font-medium">Find owner
      <Input value={search} maxLength={100} placeholder="Search Users by name or email" onChange={e => { setSearch(e.target.value); setPage(1); }} />
    </label>
    {current?.error ? <p role="alert">{current.error} <Button type="button" size="sm" variant="outline" onClick={() => setAttempt(attempt + 1)}>Retry</Button></p>
      : !current ? <p role="status">Loading Users…</p> : <>
        <div className="max-h-44 overflow-y-auto rounded border p-2" role="radiogroup" aria-label="Choose owner">
          {current.rows.map(row => <label key={row.id} className="flex cursor-pointer items-center gap-2 p-1 text-sm">
            <input type="radio" name="owner" checked={row.id === selected?.id} onChange={() => choose(row)} />
            <span>{row.name ? row.name + ' · ' : ''}{row.email}</span>
          </label>)}
          {!current.rows.length && <p>No matching Users without a Paid Account.</p>}
        </div>
        {(page > 1 || page * 25 < current.total) && <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous Users</Button>
          <Button type="button" size="sm" variant="outline" disabled={page * 25 >= current.total} onClick={() => setPage(page + 1)}>Next Users</Button>
        </div>}
      </>}
    {selected && <p className="text-sm">Selected owner · {selected.email}</p>}
  </div>;
}

export function BillingDialog({draft, onClose, onSaved}: { draft: BillingDraft; onClose: () => void; onSaved: (message: string) => void }) {
  const [owner, setOwner] = useState<Owner | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const deleting = draft.mode === 'delete';
  const creating = draft.mode === 'create';
  const count = draft.records.length;
  const subject = count === 1 ? 'Paid Account #' + draft.records[0].id : count + ' Paid Accounts';
  const ready = deleting || (owner && (creating || draft.records.some(row => row.userId !== owner.id)));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving.current || !ready) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const selection = draft.records.map(({id, userId}) => ({ id, userId }));
      const payload = creating ? {userId: owner!.id} : deleting ? {selection} : {selection, userId: owner!.id};
      const response = await fetch('/api/admin/billing', {
        method: creating ? 'POST' : deleting ? 'DELETE' : 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw Error(body.error || 'Paid Account change failed.');
      const ids = new Set<number>(body.data?.map((row: {id: number}) => row.id));
      if (creating ? ids.size !== 1 || !Number.isInteger(body.data[0].id) : ids.size !== count || selection.some(row => !ids.has(row.id))) {
        throw Error('Save could not be confirmed. Refresh the list before retrying.');
      }
      onSaved(creating ? 'Created Paid Account #' + body.data[0].id + '.' : subject + (deleting ? ' deleted.' : ' updated.'));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Save could not be confirmed. Refresh the list before retrying.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return <Dialog open onOpenChange={open => { if (!open && !saving.current) onClose(); }}>
    <DialogContent className="max-h-[90dvh] gap-3 overflow-y-auto p-4 sm:max-w-lg" showCloseButton={!busy}>
      <DialogHeader>
        <DialogTitle className="text-base">{creating ? 'Add Paid Account' : (deleting ? 'Delete ' : 'Edit ') + subject}</DialogTitle>
        <DialogDescription className="text-xs">{deleting ? 'Confirm removal of the selected Paid Accounts. Their Users and usage history are retained.' :
          creating ? 'Choose a User without a Paid Account.' : 'Choose a new owner who has no Paid Account.'}</DialogDescription>
      </DialogHeader>
      {!creating && <p className="text-sm text-muted-foreground">This change removes this account’s local Stripe links. Existing Customers stay in Stripe under their original identity.</p>}
      {!creating && <ul className="max-h-24 overflow-y-auto text-xs">{draft.records.map(row => <li key={row.id}>#{row.id} · {row.email}</li>)}</ul>}
      <form className="space-y-3" onSubmit={submit}>
        {!deleting && <fieldset disabled={busy} className="admin-editor-panel text-xs [&_input:not([type=radio])]:mt-1 [&_input:not([type=radio])]:h-8 [&_input:not([type=radio])]:text-xs [&_label]:text-xs"><OwnerPicker selected={owner} choose={setOwner} /></fieldset>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter className="border-t pt-3 [&_button]:h-8 [&_button]:text-xs">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" variant={deleting ? 'destructive' : 'success'} disabled={busy || !ready}>
            {busy ? 'Saving…' : deleting ? 'Confirm Delete' : creating ? 'Create Paid Account' : 'Save Changes'}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
