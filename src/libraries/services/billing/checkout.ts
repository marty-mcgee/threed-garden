import 'server-only';
import Stripe from 'stripe';
import { and, eq } from 'drizzle-orm';
import { db } from '@/libraries/db/client';
import { billing, billingCheckoutReceipts, billingPlans, billingStripeCustomers } from '@/libraries/schema/billing';
import { stripeCustomerConfig } from './stripe-config';
import { readStripeLiveMode } from './stripe-mode';
import { isSubscriberPrice } from './offer-eligibility';
import { ensureOwnCustomer } from './stripe-customers';

class CheckoutContextError extends Error {
  constructor(readonly stage: 'billing-mode' | 'billing-configuration' | 'stripe-account', cause?: unknown) {
    super('Billing context unavailable', { cause });
  }
}

export function logPlansFailure(stage: string, error: unknown) {
  const cause = error instanceof CheckoutContextError ? error.cause : error;
  const stripeError = cause instanceof Stripe.errors.StripeError ? cause : undefined;
  console.error('Plans page failed', {
    stage: error instanceof CheckoutContextError ? error.stage : stage,
    stripeType: stripeError?.type,
    stripeStatus: stripeError?.statusCode,
    stripeRequestId: stripeError?.requestId && /^req_[A-Za-z0-9]+$/.test(stripeError.requestId)
      ? stripeError.requestId : undefined,
  });
}

export async function checkoutContext() {
  let stage: CheckoutContextError['stage'] = 'billing-mode';
  try {
    const liveMode = await db.transaction(readStripeLiveMode);
    stage = 'billing-configuration';
    const config = stripeCustomerConfig(liveMode);
    if (!config) throw new Error('Billing configuration unavailable');
    const stripe = new Stripe(config.secretKey, { timeout: 10000, maxNetworkRetries: 1 });
    stage = 'stripe-account';
    if ((await stripe.accounts.retrieve(null)).id !== config.scope.accountId) throw new Error('Billing account mismatch');
    return { stripe, scope: config.scope };
  } catch (error) {
    throw new CheckoutContextError(stage, error);
  }
}

type Context = Awaited<ReturnType<typeof checkoutContext>>;

function offer(price: Stripe.Price, approved: typeof billingPlans.$inferSelect) {
  const product = price.product;
  if (price.id !== approved.stripePriceId || !isSubscriberPrice(price, approved.liveMode) || !price.recurring || price.unit_amount === null || typeof product === 'string' || product.deleted || !product.active || product.id !== approved.stripeProductId) return null;
  return {
    id: price.id,
    productId: product.id,
    name: product.name,
    description: product.description,
    amount: price.unit_amount,
    interval: price.recurring.interval,
    count: price.recurring.interval_count,
  };
}

async function retrieveOffer(stripe: Stripe, approved: typeof billingPlans.$inferSelect) {
  try {
    return offer(await stripe.prices.retrieve(approved.stripePriceId, { expand: ['product'] }), approved);
  } catch (error) {
    if (error instanceof Stripe.errors.StripeInvalidRequestError && error.code === 'resource_missing') return null;
    throw error;
  }
}

async function approvedOffer(context: Context, priceId: string) {
  const [approved] = await db.select().from(billingPlans)
    .where(and(eq(billingPlans.liveMode, context.scope.liveMode), eq(billingPlans.stripePriceId, priceId))).limit(1);
  return approved ? retrieveOffer(context.stripe, approved) : null;
}

export async function currentOffers(context: Context) {
  const approved = await db.select().from(billingPlans).where(eq(billingPlans.liveMode, context.scope.liveMode));
  const offers = [];
  for (const plan of approved) {
    const row = await retrieveOffer(context.stripe, plan);
    if (row) offers.push(row);
  }
  return offers.sort((a,b) => a.name.localeCompare(b.name) || a.amount - b.amount);
}

export async function ownCustomer({ scope }: Context, userId: string) {
  const [row] = await db.select({ customer: billingStripeCustomers.customerId }).from(billing)
    .innerJoin(billingStripeCustomers, eq(billingStripeCustomers.billingId, billing.id))
    .where(and(eq(billing.userId, userId),
      eq(billingStripeCustomers.liveMode, scope.liveMode)));
  return row?.customer ?? null;
}

export async function hasPaidCheckoutReceipt(
  { scope }: Context,
  userId: string,
  { sessionId, customerId, subscriptionId }: { sessionId: string; customerId: string; subscriptionId: string },
) {
  const [receipt] = await db.select({ sessionId: billingCheckoutReceipts.sessionId })
    .from(billingCheckoutReceipts)
    .innerJoin(billingStripeCustomers, eq(billingStripeCustomers.requestId, billingCheckoutReceipts.customerLink))
    .innerJoin(billing, eq(billing.id, billingStripeCustomers.billingId))
    .where(and(
      eq(billing.userId, userId),
      eq(billingStripeCustomers.liveMode, scope.liveMode),
      eq(billingStripeCustomers.customerId, customerId),
      eq(billingCheckoutReceipts.sessionId, sessionId),
      eq(billingCheckoutReceipts.subscriptionId, subscriptionId),
      eq(billingCheckoutReceipts.paymentStatus, 'paid'),
    ));
  return Boolean(receipt);
}

export async function currentSubscription(stripe: Stripe, customer: string) {
  for await (const sub of stripe.subscriptions.list({ customer, status: 'all', limit: 100 })) {
    if (sub.customer === customer && sub.status !== 'canceled' && sub.status !== 'incomplete_expired') {
      const reference = sub.items.data[0]?.price.product;
      const product = typeof reference === 'string' ? await stripe.products.retrieve(reference) : reference;
      return {
        id: sub.id,
        status: sub.status,
        name: product && !product.deleted ? product.name : 'Subscription',
        productId: product && !product.deleted && !sub.items.has_more && sub.items.data.length === 1
          ? product.id : null,
        liveMode: sub.livemode,
        cancelAt: sub.cancel_at,
        cancelAtPeriodEnd: sub.cancel_at_period_end,
        trialEnd: sub.trial_end,
        periodEnd: !sub.items.has_more && sub.items.data.length === 1 ? sub.items.data[0].current_period_end : null,
        priceIds: sub.items.data.map(item => item.price.id),
        item: !sub.items.has_more && sub.items.data.length === 1 && !sub.schedule &&
          (sub.status === 'active' || sub.status === 'trialing') ? sub.items.data[0] : null,
      };
    }
  }
  return null;
}

function checkoutOrigin(liveMode: boolean) {
  const origin = process.env.STRIPE_CHECKOUT_RETURN_ORIGIN ||
    (process.env.VERCEL_ENV === 'production' ? 'https://threedgarden.com' : process.env.AUTH_URL || process.env.NEXTAUTH_URL);
  const base = new URL(origin || '').origin;
  if (liveMode && !base.startsWith('https://')) throw new Error('HTTPS return URL required');
  return base;
}

export async function checkoutURL(userId: string, priceId: string, environment: string) {
  const ctx = await checkoutContext();
  const { stripe, scope } = ctx;
  if (environment !== (scope.liveMode ? 'live' : 'test')) return '/plans?notice=changed';
  const price = await approvedOffer(ctx, priceId);
  if (!price) return '/plans?notice=changed';
  const base = checkoutOrigin(scope.liveMode);
  const { customerId } = await ensureOwnCustomer(userId, scope);
  if (await currentSubscription(stripe, customerId)) return '/plans';
  let previousSession = 'first';
  for await (const session of stripe.checkout.sessions.list({ customer: customerId, limit: 100 })) {
    if (session.mode !== 'subscription' || session.client_reference_id !== userId) continue;
    if (session.status !== 'open') { previousSession = session.id; break; }
    if (session.metadata?.price === priceId && session.url) return session.url;
    return '/plans?notice=open';
  }
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription', customer: customerId, client_reference_id: userId, metadata: { price: priceId },
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: base + '/plans?session_id={CHECKOUT_SESSION_ID}', cancel_url: base + '/plans?notice=cancelled',
  }, { idempotencyKey: 'threed-checkout-' + customerId + '-' + previousSession });
  if (!session.url) throw new Error('Checkout unavailable');
  return session.url;
}

export async function accountPortalURL(userId: string, environment: string) {
  const ctx = await checkoutContext();
  if (environment !== (ctx.scope.liveMode ? 'live' : 'test')) return '/dashboard/account?notice=environment-changed';
  const customer = await ownCustomer(ctx, userId);
  if (!customer) return '/dashboard/account?notice=portal-unavailable';
  const session = await ctx.stripe.billingPortal.sessions.create({
    customer,
    return_url: checkoutOrigin(ctx.scope.liveMode) + '/dashboard/account',
  });
  return session.url;
}

export async function changePlanURL(userId: string, priceId: string, environment: string) {
  const ctx = await checkoutContext();
  const { stripe, scope } = ctx;
  if (environment !== (scope.liveMode ? 'live' : 'test')) return '/plans?notice=changed';
  const customer = await ownCustomer(ctx, userId);
  const subscription = customer && await currentSubscription(stripe, customer);
  if (!customer || !subscription || !subscription.item) return '/plans?notice=change-unavailable';
  if (subscription.priceIds.includes(priceId)) return '/plans';
  const price = await approvedOffer(ctx, priceId);
  if (!price) return '/plans?notice=changed';

  const returnURL = checkoutOrigin(scope.liveMode) + '/plans';
  const session = await stripe.billingPortal.sessions.create({
    customer,
    return_url: returnURL,
    flow_data: {
      type: 'subscription_update_confirm',
      subscription_update_confirm: {
        subscription: subscription.id,
        items: [{ id: subscription.item.id, price: price.id, quantity: subscription.item.quantity ?? 1 }],
      },
      after_completion: { type: 'redirect', redirect: { return_url: returnURL } },
    },
  });
  return session.url;
}
