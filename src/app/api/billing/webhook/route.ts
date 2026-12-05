import Stripe from 'stripe';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/libraries/db/client';
import { billing, billingStripeCustomers as links, billingCheckoutReceipts as receipts } from '@/libraries/schema/billing';
import { stripeCustomerConfig } from '@/libraries/services/billing/stripe-config';

export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get('stripe-signature');
  if (!signature) return new Response(null, { status: 400 });
  let event: Stripe.Event | undefined;
  let account: string | undefined;
  for (const live of [false, true]) {
    const config = stripeCustomerConfig(live);
    const secret = live ? process.env.STRIPE_LIVE_WEBHOOK_SECRET : process.env.STRIPE_TEST_WEBHOOK_SECRET;
    if (!config || !secret) continue;
    try {
      const verified = new Stripe(config.secretKey).webhooks.constructEvent(raw, signature, secret);
      if (verified.livemode !== live || (verified.account && verified.account !== config.scope.accountId)) continue;
      event = verified;
      account = config.scope.accountId;
      break;
    } catch { continue; }
  }
  if (!event || !account) return new Response(null, { status: 400 });
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded' ||
      event.type === 'checkout.session.async_payment_failed') {
    const session = event.data.object;
    if (session.mode === 'subscription' && typeof session.customer === 'string' &&
        typeof session.subscription === 'string' && session.client_reference_id) {
      const [link] = await db.select({ id: links.requestId }).from(links).innerJoin(billing, eq(links.billingId, billing.id))
        .where(and(eq(links.customerId, session.customer), eq(links.liveMode, event.livemode),
          eq(links.stripeAccountId, account), eq(billing.userId, session.client_reference_id)));
      if (link) {
        const paymentStatus = event.type === 'checkout.session.async_payment_failed' ? 'failed' : session.payment_status;
        await db.insert(receipts).values({ sessionId: session.id, customerLink: link.id, subscriptionId: session.subscription,
          paymentStatus, eventCreated: event.created }).onConflictDoUpdate({ target: receipts.sessionId,
          set: { paymentStatus, eventCreated: event.created },
          setWhere: sql`${receipts.eventCreated} <= ${event.created} and ${receipts.paymentStatus} = 'unpaid'` });
      }
    }
  }
  return new Response(null, { status: 200 });
}
