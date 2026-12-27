'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import type { Proposal, ReviewSummary } from '@/libraries/services/project/proposal';

type Review = Omit<ReviewSummary, 'reviewer' | 'date'> & {
  proposal: Proposal;
  isOwner: boolean;
};

export default function ReviewPage() {
  const { id } = useParams<{ id: string }>();
  const { data, status } = useSession();
  if (status === 'loading') return <p role="status">Checking access…</p>;
  if (!data?.user?.id) return <main className="mx-auto max-w-xl p-8">
    <h1 className="text-2xl font-bold">Private design review</h1>
    <p><a className="underline" href="/auth/sign-in" target="_blank" rel="noopener noreferrer">Sign in</a> with the invited account, then return and refresh this page.</p>
  </main>;
  return <ReviewDocument key={id + ':' + data.user.id} id={id} />;
}

function ReviewDocument({ id }: { id: string }) {
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [feedback, setFeedback] = useState('');
  useEffect(() => {
    if (!review || review.isOwner) return;
    const deadline = Date.parse(review.expiresAt);
    const expire = () => {
      setReview(null);
      setError('Review access has expired.');
    };
    // Long grants can exceed the maximum browser timer delay. Each refresh
    // schedules the final deadline again once it is close enough.
    const remaining = deadline - Date.now();
    if (remaining > 2147483647) return;
    const timer = setTimeout(expire, Math.max(0, remaining));
    return () => clearTimeout(timer);
  }, [review]);
  useEffect(() => {
    let controller: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let snapshot: Review | null = null;
    const refresh = async () => {
      controller?.abort();
      clearTimeout(timer);
      controller = new AbortController();
      const { signal } = controller;
      try {
        const response = await fetch('/api/project/reviews?id=' + encodeURIComponent(id) + (snapshot ? '&access=1' : ''), {
          signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
          cache: 'no-store',
        });
        if (!response.ok) throw new Error();
        const result: Review = await response.json();
        if (signal.aborted) return;
        if (result.id !== id || (snapshot && result.isOwner !== snapshot.isOwner)) throw new Error();
        const record = snapshot ? { ...snapshot, ...result } : result;
        const remaining = Date.parse(record.expiresAt) - Date.now();
        if (!record.proposal || !Number.isFinite(remaining) || (!record.isOwner && remaining <= 0)) throw new Error();
        snapshot = record;
        setReview(record);
        setError('');
        if (!record.isOwner && remaining > 30000) timer = setTimeout(refresh, 30000);
      } catch {
        if (signal.aborted) return;
        snapshot = null;
        setReview(null);
        setError('Review unavailable. Check your account, connection or link expiry.');
      }
    };
    void refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      controller?.abort();
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, [id, version]);
  if (!review) return <main className="mx-auto max-w-xl p-8">
    <p role="status">{error || 'Checking review access…'}</p>
    {error && <Button onClick={() => setVersion(value => value + 1)}>Retry</Button>}
  </main>;
  const { proposal, decision, isOwner } = review;
  const { before, after } = proposal;
  async function decide(action: 'approved' | 'changes') {
    if (busy || !window.confirm(action === 'approved' ? 'Approve this exact revision? This decision is final.' : 'Send your requested changes? A new review will be needed for approval.')) return;
    setBusy(true);
    try {
      const response = await fetch('/api/project/reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          action,
          feedback,
        }),
      });
      if (!response.ok) throw new Error();
      setMessage('Decision recorded.');
    } catch {
      setMessage('Decision unconfirmed. Check the refreshed review before retrying.');
    } finally {
      setReview(null);
      setVersion(value => value + 1);
      setBusy(false);
    }
  }
  function card(value: Proposal['after'], label: string) {
    return <article className="min-w-0 space-y-3 rounded-xl border bg-card p-5">
      <h2 className="text-xl font-semibold">{label}</h2>
      <p className="text-sm text-muted-foreground">Revision <time dateTime={value.date}>{value.date}</time></p>
      {value.total && <strong className="block text-2xl">{value.total} USD</strong>}
      <ul className="list-inside list-disc">{value.materials.map(material => <li key={material}>{material}</li>)}</ul>
    </article>;
  }
  return <main className="mx-auto max-w-5xl space-y-6 break-words p-5 md:p-10">
    {proposal.brand && <p className="font-semibold">{proposal.brand}</p>}
    <h1 className="font-serif text-4xl">{decision === 'approved' && after.total ? 'Final estimate' : 'Design proposal'}</h1>
    <section className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
      {before && card(before, 'Before')}
      {card(after, before ? 'After' : 'Proposal')}
    </section>
    {proposal.change && <p>Estimated change {proposal.change} USD</p>}
    <nav className="flex flex-wrap gap-4">{proposal.images.map((_, i) => <a key={i} className="underline" href={'#view-' + i}>View {i + 1}</a>)}</nav>
    {proposal.images.map((image, i) => <figure className="space-y-2" id={'view-' + i} key={i}>
      <img src={image.src} alt={image.caption || 'Design view ' + (i + 1)} className="max-h-[75vh] w-full rounded-xl object-contain" />
      <figcaption>View {i + 1} {image.caption}</figcaption>
    </figure>)}
    {decision ? <section className="space-y-2 rounded-xl border p-4">
      <h2 className="text-xl font-semibold">{decision === 'approved' ? 'Approved' : 'Changes requested'}</h2>
      {review.decidedAt && <p>{new Date(review.decidedAt).toLocaleString()}</p>}
      <p className="whitespace-pre-wrap">{review.feedback}</p>
      <p>This decision applies only to the displayed proposal. Changes require a new review.</p>
    </section> : !isOwner && <fieldset disabled={busy} className="grid gap-3 rounded-xl border p-4">
      <legend>Review this revision</legend>
      <label>Comments<textarea className="block w-full rounded border bg-background p-2" rows={4} maxLength={1000} value={feedback} onChange={event => setFeedback(event.target.value)} /></label>
      <p>Describe any requested changes before submitting. Each review allows one decision.</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" disabled={!feedback.trim()} onClick={() => decide('changes')}>Request changes</Button>
        <Button onClick={() => decide('approved')}>Approve revision</Button>
      </div>
    </fieldset>}
    <p role="status">{message}</p>
    <p>{review.revokedAt ? 'Access revoked' : 'Review access ends ' + new Date(review.expiresAt).toLocaleString()}</p>
  </main>;
}
