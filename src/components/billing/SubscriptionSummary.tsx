import type { currentSubscription } from '@/libraries/services/billing/checkout';
import { subscriptionOptions } from '@/libraries/services/billing/subscription-options';

type Subscription = Awaited<ReturnType<typeof currentSubscription>>;

export function SubscriptionSummary({ subscription, liveMode, offerIds, onAccountPage, help }: {
  subscription: Subscription;
  liveMode: boolean;
  offerIds?: readonly string[];
  onAccountPage?: boolean;
  help?: React.ReactNode;
}) {
  const options = subscriptionOptions(subscription, { offerIds });
  const current = options.action === 'change' || options.action === 'manage' ? options : null;
  const ending = current?.ending;
  const trial = current?.trial;
  const timestamp = ending ? subscription?.cancelAt ?? subscription?.periodEnd
    : trial ? subscription?.trialEnd : subscription?.periodEnd;
  const label = ending ? 'Scheduled end' : trial ? 'Trial ends' : 'Current period ends';
  const date = timestamp ? new Date(timestamp * 1000) : null;
  return <section aria-label="Subscription status" className={onAccountPage ? "space-y-1 text-sm" : "space-y-1 rounded-xl border bg-card p-4 text-sm"}>
    <div className="flex items-center gap-1">
      <h2 className="font-semibold">{liveMode ? 'Subscription' : 'Test subscription'}</h2>
      {help}
    </div>
    {subscription ? <>
      <p className="break-words">{subscription.name} · <span className="capitalize">{subscription.status.replaceAll('_', ' ')}</span></p>
      {date && Number.isFinite(date.getTime()) && <p>{label} · <time dateTime={date.toISOString()}>
        {date.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          timeZone: 'UTC',
        })} UTC
      </time></p>}
      {ending && !date && <p>Cancellation scheduled.</p>}
      {current?.outsideCatalog && <p>Your current price is outside the signup catalog. Check your existing terms before switching. You may be unable to switch back.</p>}
      {current?.paymentIssue &&
        <p role="status">Check your payment status before making another purchase.</p>}
      {current?.action === 'manage' && <p>{onAccountPage
        ? 'Direct plan changes are unavailable.'
        : 'Direct plan changes are unavailable for this subscription. Open My Account to review billing options.'}</p>}
      {!onAccountPage && current?.action === 'change' && <p>Review the effective date, credits and any amount due in Stripe before confirming a change.</p>}
    </> : <p>No current subscription found.</p>}
  </section>;
}
