'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Revision } from '@/libraries/services/threed/design/estimate-contract';
import type { ReviewSummary } from '@/libraries/services/project/proposal';
import { encodeReviewImage, type Options } from './client-preview';

const endpoint = '/api/project/reviews';

export function ReviewHistory({ projectId }: { projectId: number }) {
  const [rows, setRows] = useState<ReviewSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setRows([]);
    setBusy(true);
    setMessage('');
    void fetch(endpoint + '?projectId=' + projectId, {
      cache: 'no-store',
      signal: controller.signal,
    }).then(async response => {
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!controller.signal.aborted) setRows(result);
    }).catch(() => {
      if (!controller.signal.aborted) setMessage('Review history unavailable. Try refreshing.');
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, [projectId, version]);

  return <div className="grid gap-3 text-sm">
    <Button variant="outline" type="button" disabled={busy} onClick={() => setVersion(value => value + 1)}>Refresh reviews</Button>
    <p role="status">{busy ? 'Updating reviews…' : message || (!rows.length && 'No client reviews yet.')}</p>
    {rows.map(row => {
      const expired = Date.parse(row.expiresAt) <= Date.now();
      const href = '/review/' + row.id;
      return <article className="grid gap-2 break-words rounded-md border p-3" key={row.id}>
        <strong>{row.reviewer}</strong>
        <p>Revision {new Date(row.date).toLocaleString()} · {row.decision === 'approved' ? 'Approved' : row.decision === 'changes' ? 'Changes requested' : 'No decision'}</p>
        {row.feedback && <p className="whitespace-pre-wrap">{row.feedback}</p>}
        <p>{row.revokedAt ? 'Access revoked' : (expired ? 'Expired ' : 'Expires ') + new Date(row.expiresAt).toLocaleString()}</p>
        <a className="underline" target="_blank" rel="noopener noreferrer" href={href}>View saved proposal</a>
        {!row.revokedAt && !expired && <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={async () => {
            try {
              await navigator.clipboard.writeText(new URL(href, location.origin).href);
              setMessage('Review link copied.');
            } catch {
              setMessage('Copy the View saved proposal link manually.');
            }
          }}>Copy review link</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={async () => {
            if (!window.confirm('Revoke this review link for ' + row.reviewer + '?')) return;
            setBusy(true);
            try {
              const response = await fetch(endpoint, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  id: row.id,
                  action: 'revoke',
                }),
              });
              if (!response.ok) throw new Error();
              setVersion(value => value + 1);
            } catch {
              setMessage('Revocation unconfirmed. Refresh reviews before retrying.');
              setBusy(false);
            }
          }}>Revoke access</Button>
        </div>}
      </article>;
    })}
  </div>;
}

export function ClientReviews({ projectId, selected, baseline, choices }: {
  projectId: number;
  selected: Revision;
  baseline?: Revision;
  choices: (group: HTMLFieldSetElement) => Options | null;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(false);
  return <details className="rounded-md border p-3" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold">Signed-in client reviews</summary>
    <div className="mt-3 grid gap-3">
      <p>Save Project first. Preview the selected details and images above. Each link saves a separate copy for one verified account. No invitation is sent. Revoke older links separately.</p>
      <label>Reviewer email<Input type="email" maxLength={254} disabled={busy} name="reviewer" /></label>
      <label>Access in days (1–30)<Input type="number" min={1} max={30} defaultValue={7} name="days" disabled={busy} /></label>
      <Button type="button" disabled={busy} onClick={async event => {
        const group = event.currentTarget.closest('fieldset');
        if (!group) return;
        const email = group.querySelector<HTMLInputElement>('[name=reviewer]')!;
        const days = group.querySelector<HTMLInputElement>('[name=days]')!;
        if (!email.value.trim() || !email.reportValidity() || !days.value || !days.reportValidity()) {
          setMessage('Enter a reviewer email and an access period of 1–30 days.');
          return;
        }
        const options = choices(group);
        if (!options) return;
        const { photos, ...display } = options;
        if (!window.confirm('Grant ' + email.value + ' access to this saved proposal for ' + days.value + ' days?')) return;
        setBusy(true);
        setMessage('');
        try {
          const images = [];
          for (const photo of photos) images.push(await encodeReviewImage(photo));
          const body = JSON.stringify({
            ...display,
            images,
            selected,
            baseline,
            email: email.value.trim(),
            days: days.valueAsNumber,
            projectId,
          });
          if (new Blob([body]).size > 4000000) {
            setMessage('Choose fewer images to keep the request under 4 MB.');
            return;
          }
          const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
          });
          if (response.status === 409) setMessage('Save Project with the selected revisions before sharing.');
          else if (response.status === 422) setMessage('Use a different active account with a verified email.');
          else if (!response.ok) throw new Error();
          else {
            setMessage('Review created. Check the saved proposal below before copying its link.');
            setVersion(value => value + 1);
          }
        } catch {
          setMessage('Creation unconfirmed. Refresh reviews before retrying.');
        } finally {
          setBusy(false);
        }
      }}>{busy ? 'Creating review…' : 'Create review link'}</Button>
      <p role="status">{message}</p>
      {open && <ReviewHistory key={version} projectId={projectId} />}
    </div>
  </details>;
}
