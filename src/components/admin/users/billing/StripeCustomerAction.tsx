'use client';

import { useRef, useState } from 'react';
import { UserRoundPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PaidAccount } from '@/libraries/services/billing/admin-contract';

export function StripeCustomerAction({ row, scope, disabled, onSaved }: {
  row: PaidAccount;
  scope: { accountId: string; liveMode: boolean };
  disabled: boolean;
  onSaved: () => void;
}) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState('');
  const customerId = row.stripeCustomer?.customerId || confirmed;
  if (customerId) return <code>{customerId}</code>;

  async function create() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/admin/billing/stripe-customer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.id, userId: row.userId, ...scope }),
      });
      const result = await res.json();
      if (!res.ok) throw Error(result.error || 'Unable to create Customer.');
      if (typeof result.customerId !== 'string' || !result.customerId.startsWith('cus_')) throw Error('Unable to confirm Customer. Retry this account.');
      setConfirmed(result.customerId);
      onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to confirm Customer. Retry this account.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <>
    <Button type="button" size="sm" variant="outline" className="h-7 text-xs" disabled={busy || disabled} onClick={create}>
      <UserRoundPlus aria-hidden="true" />{busy ? 'Contacting Stripe…' : row.stripeCustomer ? 'Retry Stripe Customer' : 'Create Stripe Customer'}
    </Button>
    {error && <p role="alert" className="max-w-xs text-destructive">{error}</p>}
  </>;
}
