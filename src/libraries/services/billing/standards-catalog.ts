import { createHash } from 'node:crypto';
import type Stripe from 'stripe';
import type { PriceBinding } from './stripe-module-access';
import { isSubscriberPrice } from './offer-eligibility';

type Scope = Pick<PriceBinding, 'accountId' | 'liveMode'>;
type Interval = 'month' | 'year';
type Entry = Omit<PriceBinding, keyof Scope> & {
  amount: number;
  interval: Interval;
};

const moduleProduct = 'prod_threed_p8_standards_v1';
const catalog: readonly Entry[] = [
  {
    purpose: 'plus',
    interval: 'month',
    amount: 2000,
    productId: 'prod_Vktm8l0XcNodyQ',
    priceId: 'price_0UjNytd0duLVF3aeUUNQVc0g',
  },
  {
    purpose: 'plus',
    interval: 'year',
    amount: 18000,
    productId: 'prod_VktnJPBb44JF4c',
    priceId: 'price_0Ujj1ld0duLVF3aeydm1nXQ5',
  },
  {
    purpose: 'pro',
    interval: 'month',
    amount: 3000,
    productId: 'prod_VlF9ug3mhVfqAK',
    priceId: 'price_0UjifHd0duLVF3aem2tf7wRy',
  },
  {
    purpose: 'pro',
    interval: 'year',
    amount: 27000,
    productId: 'prod_VlFA0eXdcvecHS',
    priceId: 'price_0Uk2zkd0duLVF3ae1BAQ9Hz8',
  },
  {
    purpose: 'ultra',
    interval: 'month',
    amount: 4500,
    productId: 'prod_VlEoreI8WOCnvG',
    priceId: 'price_0Uk31sd0duLVF3aeHTUuVxe1',
  },
  {
    purpose: 'ultra',
    interval: 'year',
    amount: 40500,
    productId: 'prod_VlFBQdwpO2vBwx',
    priceId: 'price_0Uk31Wd0duLVF3aegeFJw3i9',
  },
  {
    purpose: 'building-standards',
    interval: 'month',
    amount: 1000,
    productId: moduleProduct,
    priceId: 'price_0Ut6yld0duLVF3aeQS0Zp6S7',
  },
  {
    purpose: 'building-standards',
    interval: 'year',
    amount: 9000,
    productId: moduleProduct,
    priceId: 'price_0Ut6yld0duLVF3ael6Q7dfne',
  },
];

export function testBindings(scope: Scope) {
  const origin = process.env.STRIPE_CHECKOUT_RETURN_ORIGIN || process.env.AUTH_URL || process.env.NEXTAUTH_URL;
  if (scope.liveMode !== false || process.env.VERCEL_ENV === 'production' ||
      !/^http:\/\/localhost:4444\/?$/.test(origin ?? '') ||
      createHash('sha256').update(scope.accountId).digest('hex') !==
        'f30760566e922d93be51a212de10a13f1eaf619ac7dd3c05f6a2dd2137d7b66d') return [];
  return catalog.map(entry => ({
    ...entry,
    ...scope,
  }));
}

export function isStandardsItem(price: Stripe.Price) {
  const product = typeof price.product === 'string' ? price.product : price.product.id;
  return price.livemode === false && catalog.some(entry =>
    entry.purpose === 'building-standards' && entry.priceId === price.id && entry.productId === product);
}

export function isModulePrice(priceId: string, productId: string) {
  return productId === moduleProduct || catalog.some(entry =>
    entry.purpose === 'building-standards' && entry.priceId === priceId);
}

export function combinedCheckout(customer: string, userId: string, basePrice: string, addonPrice: string, origin: string) {
  const metadata = {
    price: basePrice,
    standards: addonPrice,
  };
  // Stable pseudorandom suffix keeps identical Stripe idempotency retries identical.
  const suffix = Array.from(createHash('sha256').update(customer).digest().subarray(0, 8),
    byte => String.fromCharCode(97 + byte % 26)).join('');
  return {
    mode: 'subscription',
    customer,
    client_reference_id: userId,
    integration_identifier: 'threed_standards_' + suffix,
    metadata,
    subscription_data: {
      metadata: {
        ...metadata,
        threed_user_id: userId,
      },
    },
    line_items: [basePrice, addonPrice].map(price => ({
      price,
      quantity: 1,
    })),
    success_url: origin + '/plans?session_id={CHECKOUT_SESSION_ID}',
    cancel_url: origin + '/plans?notice=cancelled',
  } satisfies Stripe.Checkout.SessionCreateParams;
}

type Base = {
  id: string;
  productId: string;
  amount: number;
  interval: string;
  count: number;
};

/** Only the six existing Test Base offers belong to this dedicated portal. */
export function testPlanReview(scope: Scope, current: {
  productId: string | null;
  priceIds: string[];
}, target: Base) {
  const plans = testBindings(scope).filter(entry => entry.purpose !== 'building-standards');
  if (current.priceIds.length !== 1 || !plans.some(plan =>
    plan.productId === current.productId && plan.priceId === current.priceIds[0])) return {};
  if (!plans.some(plan => plan.priceId === target.id && plan.productId === target.productId &&
    plan.amount === target.amount && plan.interval === target.interval && target.count === 1)) return {};
  return { configuration: 'bpc_0Ut799d0duLVF3aezR5OCIHA' };
}

export async function moduleOffer(stripe: Stripe, scope: Scope, base: Base) {
  const entries = testBindings(scope);
  const plan = entries.find(entry => entry.purpose !== 'building-standards' &&
    entry.priceId === base.id && entry.productId === base.productId &&
    entry.amount === base.amount && entry.interval === base.interval && base.count === 1);
  const addon = plan && entries.find(entry =>
    entry.purpose === 'building-standards' && entry.interval === plan.interval);
  if (!addon) return null;
  const price = await stripe.prices.retrieve(addon.priceId, { expand: ['product'] });
  const product = price.product;
  if (typeof product === 'string' || product.deleted || !product.active || product.livemode !== false ||
      product.id !== addon.productId || !isSubscriberPrice(price, false) || price.id !== addon.priceId ||
      price.unit_amount !== addon.amount || price.recurring?.interval !== addon.interval ||
      price.recurring.interval_count !== 1) return null;
  return addon;
}

/** Only use a verified invoice.paid snapshot. No dependency on delivery order or today's Plan. */
export function paidStandardsInvoice(invoice: Stripe.Invoice, scope: Scope) {
  const details = invoice.parent?.subscription_details;
  const metadata = details?.metadata;
  const userId = metadata?.threed_user_id;
  const customer = invoice.customer;
  if (!userId || !metadata?.standards || !metadata.price || !invoice.id ||
      typeof customer !== 'string' || !customer || invoice.livemode !== false ||
      invoice.parent?.type !== 'subscription_details' || typeof details?.subscription !== 'string' ||
      invoice.status !== 'paid' || invoice.currency !== 'usd' || invoice.amount_remaining !== 0 ||
      invoice.lines.has_more !== false || invoice.lines.data.length !== 2) return null;
  const entries = testBindings(scope);
  const base = entries.find(row => row.priceId === metadata.price && row.purpose !== 'building-standards');
  const addon = entries.find(row => row.priceId === metadata.standards && row.purpose === 'building-standards');
  if (!base || !addon || base.interval !== addon.interval || invoice.amount_paid !== base.amount + addon.amount) return null;
  const ids = new Set<string>();
  let start = -Infinity;
  let end = Infinity;
  for (const entry of [base, addon]) {
    const line = invoice.lines.data.find(row => row.pricing?.price_details?.price === entry.priceId);
    const item = line?.parent?.subscription_item_details;
    if (!line || line.livemode !== false || line.currency !== 'usd' || line.quantity !== 1 ||
        line.amount !== entry.amount || line.pricing?.price_details?.product !== entry.productId ||
        line.parent?.type !== 'subscription_item_details' || item?.subscription !== details.subscription ||
        !item.subscription_item || item.proration !== false || item.invoice_item !== null ||
        !Number.isSafeInteger(line.period.start) || !Number.isSafeInteger(line.period.end)) return null;
    ids.add(item.subscription_item);
    start = Math.max(start, line.period.start);
    end = Math.min(end, line.period.end);
  }
  if (ids.size !== 2 || start <= 0 || start >= end || end > 8640000000000) return null;
  return {
    userId,
    customer,
    period: {
      liveMode: false,
      stripeAccountId: scope.accountId,
      moduleKey: addon.purpose,
      planKey: base.purpose,
      sourceReference: invoice.id,
      startsAt: new Date(start * 1000),
      endsAt: new Date(end * 1000),
    },
  };
}
