'use client';
import { Button } from '@/components/ui/button';

export default function BillingError({ reset }: { reset: () => void }) {
  return <section className="space-y-2 p-4">
    <h1 className="font-semibold">Billing</h1>
    <p role="alert">Paid Accounts could not be loaded.</p>
    <Button variant="outline" onClick={reset}>Retry</Button>
  </section>;
}
