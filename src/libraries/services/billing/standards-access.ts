import 'server-only';
import { and, eq, lte } from 'drizzle-orm';
import { db } from '@/libraries/db/client';
import { billing, billingModuleAccessPeriods as periods } from '@/libraries/schema/billing';
import { checkoutContext, ownCustomer } from './checkout';
import { readStripeLiveMode } from './stripe-mode';
import { stripeCustomerConfig } from './stripe-config';
import type { AccessEvidence } from './module-access';
import { readStripeModuleEvidence } from './stripe-module-access';
import { testBindings } from './standards-catalog';

/** For authenticated server callers only. No Customer creation, backfill or history writes. */
export async function standardsAccessEvidence(actorId: string): Promise<AccessEvidence> {
  const fallback: AccessEvidence = {
    module: 'building-standards',
    historicalAccess: false,
    current: 'unavailable',
    plan: null,
    base: null,
    addon: null,
  };
  if (!actorId) return fallback;
  let historicalAccess = false;
  try {
    const scope = stripeCustomerConfig(await db.transaction(readStripeLiveMode))?.scope;
    if (!scope) return fallback;
    const bindings = testBindings(scope);
    if (!bindings.length) return fallback;
    const [history] = await db.select({ id: periods.id }).from(periods)
      .innerJoin(billing, eq(periods.billingId, billing.id))
      .where(and(eq(billing.userId, actorId), eq(periods.liveMode, scope.liveMode),
        eq(periods.stripeAccountId, scope.accountId), eq(periods.moduleKey, 'building-standards'),
        lte(periods.startsAt, new Date()))).limit(1);
    historicalAccess = Boolean(history);
    // Local history can still support reading during a Stripe outage.
    const context = await checkoutContext();
    if (context.scope.liveMode !== scope.liveMode || context.scope.accountId !== scope.accountId) return fallback;
    const customer = await ownCustomer(context, actorId);
    if (!customer) return {
      ...fallback,
      historicalAccess,
    };
    return await readStripeModuleEvidence({
      ...scope,
      customer,
      historicalAccess,
      bindings,
    }, params => context.stripe.subscriptions.list(params));
  } catch {
    return {
      ...fallback,
      historicalAccess,
    };
  }
}
