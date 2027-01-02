import Stripe from 'stripe';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/libraries/db/client';
import { billing, billingStripeCustomers as links, billingCheckoutReceipts as receipts, billingModuleAccessPeriods as periods } from '@/libraries/schema/billing';
import { paidStandardsInvoice } from '@/libraries/services/billing/standards-catalog';
import { stripeCustomerConfig } from '@/libraries/services/billing/stripe-config';

export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get('stripe-signature');
  if (!signature) return new Response(null, { status: 400 });
  let event: Stripe.Event | undefined;
  for (const live of [false, true]) {
    const config = stripeCustomerConfig(live);
    const secret = live ? process.env.STRIPE_LIVE_WEBHOOK_SECRET : process.env.STRIPE_TEST_WEBHOOK_SECRET;
    if (!config || !secret) continue;
    try {
      const verified = new Stripe(config.secretKey).webhooks.constructEvent(raw, signature, secret);
      if (verified.livemode !== live || (verified.account && verified.account !== config.scope.accountId)) continue;
      event = verified;
      break;
    } catch { continue; }
  }
  if (!event) return new Response(null, { status: 400 });
  if (event.type === 'invoice.paid' && !event.livemode) {
    const config = stripeCustomerConfig(false);
    if (!config) return new Response(null, { status: 503 });
    const snapshot = event.data.object;
    const legacy = snapshot as Stripe.Invoice & {
      subscription?: string;
      subscription_details?: { metadata?: Stripe.Metadata };
    };
    const metadata = legacy.subscription_details?.metadata;
    const retrieve = event.api_version === '2012-03-25' && !Array.isArray(snapshot.lines?.data) &&
      snapshot.livemode === false && snapshot.status === 'paid' && snapshot.currency === 'usd' &&
      /^in_[a-zA-Z0-9]+$/.test(snapshot.id) && typeof legacy.subscription === 'string' &&
      typeof snapshot.customer === 'string' && metadata?.standards && metadata.threed_user_id;
    let purchase = Array.isArray(snapshot.lines?.data) ? paidStandardsInvoice(snapshot, config.scope) : null;
    if (purchase || retrieve) {
      const stripe = new Stripe(config.secretKey, {
        timeout: 10000,
        maxNetworkRetries: 1,
      });
      if ((await stripe.accounts.retrieve(null)).id !== config.scope.accountId) {
        return new Response(null, { status: 503 });
      }
      if (retrieve) {
        // Older snapshots lack the item-level evidence needed by the current validator.
        const invoice = await stripe.invoices.retrieve(snapshot.id);
        const details = invoice.parent?.subscription_details;
        if (invoice.id !== snapshot.id || invoice.customer !== snapshot.customer ||
            invoice.amount_paid !== snapshot.amount_paid || details?.subscription !== legacy.subscription ||
            details?.metadata?.threed_user_id !== metadata?.threed_user_id ||
            details?.metadata?.standards !== metadata?.standards ||
            details?.metadata?.price !== metadata?.price) return new Response(null, { status: 400 });
        purchase = paidStandardsInvoice(invoice, config.scope);
      }
      if (!purchase) return new Response(null, { status: 200 });
      const verified = purchase;
      await db.transaction(async tx => {
        const [owner] = await tx.select({ billingId: billing.id }).from(billing)
          .innerJoin(links, eq(links.billingId, billing.id))
          .where(and(eq(billing.userId, verified.userId), eq(links.customerId, verified.customer),
            eq(links.liveMode, false))).for('share');
        if (!owner) return;
        await tx.insert(periods).values({
          ...verified.period,
          billingId: owner.billingId,
        }).onConflictDoNothing({
          target: [
            periods.stripeAccountId,
            periods.liveMode,
            periods.moduleKey,
            periods.sourceReference,
          ],
        });
      });
    }
  }
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded' ||
      event.type === 'checkout.session.async_payment_failed') {
    const session = event.data.object;
    if (session.mode === 'subscription' && typeof session.customer === 'string' &&
        typeof session.subscription === 'string' && session.client_reference_id) {
      const [link] = await db.select({ id: links.requestId }).from(links).innerJoin(billing, eq(links.billingId, billing.id))
        .where(and(eq(links.customerId, session.customer), eq(links.liveMode, event.livemode),
          eq(billing.userId, session.client_reference_id)));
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
