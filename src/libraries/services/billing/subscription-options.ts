import type { currentSubscription } from './checkout';

type Subscription = Awaited<ReturnType<typeof currentSubscription>>;

// Presentation decisions only. The server rechecks eligibility for every action.
export function subscriptionOptions(subscription: Subscription, context: {
  unavailable?: boolean;
  awaitingConfirmation?: boolean;
  offerIds?: readonly string[];
} = {}) {
  if (context.unavailable) return { action: 'unavailable' } as const;
  if (context.awaitingConfirmation) return { action: 'pending' } as const;
  // currentSubscription excludes canceled and incomplete_expired records.
  if (!subscription) return { action: 'signup' } as const;

  const paymentIssue = ['past_due', 'unpaid', 'incomplete'].includes(subscription.status);
  const canChange = Boolean(subscription.item) &&
    (subscription.status === 'active' || subscription.status === 'trialing');
  const outsideCatalog = context.offerIds !== undefined &&
    subscription.priceIds.some(id => id !== subscription.standardsPriceId && !context.offerIds?.includes(id));
  return {
    action: canChange ? 'change' : 'manage',
    paymentIssue,
    outsideCatalog,
    ending: subscription.cancelAtPeriodEnd || Boolean(subscription.cancelAt),
    trial: subscription.status === 'trialing',
  } as const;
}
