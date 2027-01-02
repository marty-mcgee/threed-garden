import type Stripe from 'stripe';
import type { AccessEvidence, ModuleKey, PaidPlan } from './module-access';
import { isSubscriberPrice } from './offer-eligibility';

type Scope = Readonly<{
  accountId: string;
  liveMode: boolean;
}>;

export type PriceBinding = Scope & Readonly<{
  priceId: string;
  productId: string;
  purpose: PaidPlan | ModuleKey;
}>;

type Request = Scope & Readonly<{
  customer: string;
  historicalAccess: boolean;
  bindings: readonly PriceBinding[];
}>;

type SubscriptionReader = (params: Stripe.SubscriptionListParams) =>
  Promise<Pick<Stripe.ApiList<Stripe.Subscription>, 'data' | 'has_more'>>;

function id(value: string | { id: string } | null | undefined) {
  return typeof value === 'string' ? value : value?.id;
}

function bindingFor(request: Request, item: Stripe.SubscriptionItem) {
  const price = item.price;
  if (item.quantity !== 1 || !isSubscriberPrice(price, request.liveMode) ||
      !price.unit_amount || price.unit_amount < 0 || !price.id) return null;
  const matches = request.bindings.filter(mapping =>
    mapping.accountId === request.accountId && mapping.liveMode === request.liveMode &&
    mapping.priceId === price.id);
  if (matches.length !== 1 || !matches[0].productId || matches[0].productId !== id(price.product)) return null;
  return matches[0];
}

function paidPeriod(sub: Stripe.Subscription, invoice: Stripe.Invoice, item: Stripe.SubscriptionItem) {
  const matches = invoice.lines.data.filter(line =>
    line.parent?.subscription_item_details?.subscription_item === item.id);
  if (matches.length !== 1) return null;
  const line = matches[0];
  const details = line.parent?.subscription_item_details;
  const pricing = line.pricing?.price_details;
  if (!item.id || item.subscription !== sub.id || line.livemode !== sub.livemode ||
      line.parent?.type !== 'subscription_item_details' || details?.subscription !== sub.id ||
      details.proration !== false || details.invoice_item !== null || line.quantity !== 1 ||
      !(line.amount > 0) || line.currency !== item.price.currency ||
      id(pricing?.price) !== item.price.id || pricing?.product !== id(item.price.product) ||
      line.period.start !== item.current_period_start || line.period.end !== item.current_period_end) return null;
  const startsAt = item.current_period_start * 1000;
  const endsAt = Math.min(item.current_period_end, sub.cancel_at ?? Infinity) * 1000;
  if (!Number.isSafeInteger(startsAt) || !Number.isSafeInteger(endsAt) || startsAt >= endsAt) return null;
  return {
    startsAt,
    endsAt,
  };
}

/** Read current Stripe state. Never treat the first item, a receipt or a redirect as proof. */
export async function readStripeModuleEvidence(request: Request, list: SubscriptionReader): Promise<AccessEvidence> {
  const empty: AccessEvidence = {
    module: 'building-standards',
    historicalAccess: request.historicalAccess,
    current: 'verified',
    plan: null,
    base: null,
    addon: null,
  };
  const conflict = {
    ...empty,
    current: 'conflicting',
  } as const;
  if (!request.accountId || !request.customer || typeof request.liveMode !== 'boolean') return conflict;
  try {
    const page = await list({
      customer: request.customer,
      status: 'all',
      limit: 100,
      expand: ['data.latest_invoice'],
    });
    if (page.has_more !== false || page.data.some(sub =>
      sub.customer !== request.customer || sub.livemode !== request.liveMode)) return conflict;
    const subscriptions = page.data.filter(sub =>
      sub.status !== 'canceled' && sub.status !== 'incomplete_expired');
    if (!subscriptions.length) return empty;
    if (subscriptions.length !== 1) return conflict;
    const sub = subscriptions[0];
    if (sub.status !== 'active' || sub.pause_collection) return empty;
    if (!sub.id || sub.pending_update || sub.items.has_more !== false ||
        sub.items.data.length < 1 || sub.items.data.length > 2) return conflict;
    const items = sub.items.data.map(item => ({
      item,
      binding: bindingFor(request, item),
    }));
    const bases = items.filter(row => row.binding && row.binding.purpose !== 'building-standards');
    const plan = bases[0]?.binding?.purpose;
    if (bases.length !== 1 || (plan !== 'plus' && plan !== 'pro' && plan !== 'ultra')) return conflict;
    const base = bases[0].item;
    const addon = items.find(row => row.binding?.purpose === 'building-standards')?.item;
    if (items.length === 2 && (!addon || addon.id === base.id ||
        addon.price.recurring?.interval !== base.price.recurring?.interval ||
        addon.price.recurring?.interval_count !== base.price.recurring?.interval_count)) return conflict;
    const invoice = sub.latest_invoice;
    if (!invoice || typeof invoice === 'string' || invoice.customer !== request.customer ||
        invoice.livemode !== request.liveMode || invoice.parent?.type !== 'subscription_details' ||
        id(invoice.parent.subscription_details?.subscription) !== sub.id ||
        invoice.lines.has_more !== false || invoice.lines.data.length !== items.length) return conflict;
    if (invoice.status !== 'paid' || !(invoice.amount_paid > 0) || invoice.amount_remaining !== 0) return empty;
    const basePeriod = paidPeriod(sub, invoice, base);
    const addonPeriod = addon ? paidPeriod(sub, invoice, addon) : null;
    if (!basePeriod || (addon && !addonPeriod)) return conflict;
    return {
      ...empty,
      plan,
      cancellationScheduled: Boolean(sub.cancel_at_period_end || sub.cancel_at),
      base: basePeriod,
      addon: addonPeriod,
    };
  } catch {
    return {
      ...empty,
      current: 'unavailable',
    };
  }
}
