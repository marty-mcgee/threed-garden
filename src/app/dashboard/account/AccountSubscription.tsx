import { redirect } from 'next/navigation';
import { AccountHelp } from './AccountHelp';
import { auth } from '@/libraries/auth';
import { SubscriptionSummary } from '@/components/billing/SubscriptionSummary';
import { projectCapacity, subscriptionBenefits } from '@/libraries/services/billing/plan-benefits';
import { readOwnedFileStorage } from '@/libraries/services/billing/reports';
import { accountPortalURL, checkoutContext, currentSubscription, logPlansFailure, ownCustomer } from '@/libraries/services/billing/checkout';

async function manageBilling(form: FormData) {
  'use server';
  const user = (await auth())?.user;
  if (!user?.id) redirect('/auth/sign-in');
  let destination: string;
  try {
    destination = await accountPortalURL(user.id, String(form.get('environment')));
  } catch (error) {
    logPlansFailure('account-portal', error);
    destination = '/dashboard/account?notice=portal-unavailable';
  }
  redirect(destination);
}

function storageSummary(usage: Awaited<ReturnType<typeof readOwnedFileStorage>>, fileLimit?: number) {
  if (!usage) return <p role="status" className="text-sm">Model File storage is temporarily unavailable.</p>;
  const recorded = BigInt(usage.knownBytes);
  const limit = fileLimit === undefined ? null : BigInt(fileLimit);
  const bytes = (value: bigint) => value.toLocaleString('en-US') + (value === BigInt(1) ? ' byte' : ' bytes');
  return <section aria-label="Model File storage" className="border-t pt-3 text-sm">
    <h2 className="font-semibold">Model File storage</h2>
    <p>{bytes(recorded)} recorded
      {limit !== null && <> of {bytes(limit)}</>}
    </p>
    {usage.unknownSizes > 0 ? <p role="status">
      {usage.unknownSizes.toLocaleString('en-US')} {usage.unknownSizes === 1 ? 'File has' : 'Files have'} an unknown size. The recorded total is incomplete.
    </p> : limit !== null && <p role="status">{recorded > limit
      ? bytes(recorded - limit) + ' above plan capacity'
      : bytes(limit - recorded) + ' remaining'}</p>}
  </section>;
}

export async function AccountSubscription({ userId, ownedProjects }: { userId: string; ownedProjects: number }) {
  const storage = readOwnedFileStorage(userId).catch(() => null);
  try {
    const context = await checkoutContext();
    const customer = await ownCustomer(context, userId);
    const subscription = customer ? await currentSubscription(context.stripe, customer) : null;
    const benefits = subscriptionBenefits(context.scope, subscription);
    const capacity = projectCapacity(benefits, ownedProjects);
    return <div className="space-y-3">
      <SubscriptionSummary subscription={subscription} liveMode={context.scope.liveMode} onAccountPage
        help={<AccountHelp label="Subscription">
          {subscription && !benefits && (subscription.hasStandards
            ? 'Base Plan benefits are unconfirmed. ThreeD verifies Building Standards access separately. '
            : 'Specific benefits for this subscription are unconfirmed. Check your existing terms before changing plans. ')}
          Plan comparisons are informational. You can still open and recover your saved Projects.
        </AccountHelp>} />
      {benefits && <section className="space-y-1 text-sm">
        <h3 className="font-medium">{subscription?.status === 'trialing' ? 'Current trial benefits' : 'Current plan benefits'}</h3>
        <ul className="list-disc pl-5">
          {benefits.includes.map(feature => <li key={feature}>{feature}</li>)}
          {benefits.revisionsPerProject !== undefined && <li>Estimate revisions per Project · {benefits.revisionsPerProject}</li>}
        </ul>
      </section>}
      {capacity && <p role="status" className="text-sm">
        Owned Projects · {capacity.used} of {capacity.limit} · {capacity.over
          ? `${capacity.over} above plan capacity` : `${capacity.remaining} remaining`}
      </p>}
      {storageSummary(await storage, benefits?.modelFileBytes)}
      {customer && <form action={manageBilling} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="environment" value={context.scope.liveMode ? 'live' : 'test'} />
        <button type="submit" className="min-h-11 rounded-xl border bg-card px-4 py-2 text-sm font-medium hover:bg-muted">
          Manage Billing in Stripe
        </button>
        <AccountHelp label="Manage Billing in Stripe">
          Review invoices, payment methods and cancellation options in Stripe. Check the effective date, credits and amount due before confirming a change.
        </AccountHelp>
      </form>}
    </div>;
  } catch (error) {
    logPlansFailure('account-subscription', error);
    return <div className="space-y-3">
      <p role="status">Subscription status is temporarily unavailable. Check Plans and Subscription again later.</p>
      {storageSummary(await storage)}
    </div>;
  }
}
