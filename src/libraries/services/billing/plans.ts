import 'server-only';
import Stripe from 'stripe';
import { and, eq } from 'drizzle-orm';
import { billingPlans } from '@/libraries/schema/billing';
import { isSubscriberPrice } from './offer-eligibility';
import { db } from '@/libraries/db/client';
import { requireUsersAdmin, UserAdminError } from '@/libraries/services/users/admin';
import { InputValidationError, readChoice, readGuid, readString } from '@/libraries/utils/input-validation';
import { stripeCustomerConfig } from './stripe-config';
import { readStripeLiveMode } from './stripe-mode';

function reference(value: unknown) {
  return readString(value, 1, 255);
}

async function openCatalog(actorId: string, expected?: { accountId: string; liveMode: boolean }) {
  await requireUsersAdmin(actorId);
  const mode = await db.transaction(readStripeLiveMode);
  const config = stripeCustomerConfig(mode);
  if (!config) throw new UserAdminError(503, `Configure the ${mode ? 'Live' : 'Test'} Stripe key and account in Billing settings.`);
  if (expected && (expected.accountId !== config.scope.accountId || expected.liveMode !== mode)) {
    throw new UserAdminError(409, 'The Stripe environment changed. Refresh Plans and review the environment.');
  }
  const stripe = new Stripe(config.secretKey, { timeout: 10000, maxNetworkRetries: 1 });
  const account = await stripe.accounts.retrieve(null);
  if (account.id !== config.scope.accountId) throw new UserAdminError(503, 'The Stripe key and configured account ID do not match.');
  return { stripe, scope: config.scope };
}

async function recurringPrices(stripe: Stripe, product: string) {
  const results = await Promise.all([true, false].map(async active => {
    const prices: Stripe.Price[] = [];
    for await (const price of stripe.prices.list({ product, type: 'recurring', active, limit: 100 })) prices.push(price);
    return prices;
  }));
  return results.flat();
}

function priceSummary(price: Stripe.Price, approved: boolean, canPublish: boolean) {
  return {
    id: price.id,
    approved,
    canPublish,
    active: price.active,
    currency: price.currency,
    amount: price.unit_amount_decimal?.toString() ?? null,
    interval: price.recurring!.interval,
    count: price.recurring!.interval_count,
    metered: price.recurring!.usage_type === 'metered',
  };
}

export type BillingPlan = {
  id: string;
  name: string;
  description: string;
  active: boolean;
  defaultPrice: string | null;
  prices: ReturnType<typeof priceSummary>[];
};

export async function listBillingPlans(actorId: string, archived: boolean) {
  const { stripe, scope } = await openCatalog(actorId);
  const approved = await db.select().from(billingPlans).where(eq(billingPlans.liveMode, scope.liveMode));
  const approvedProducts = new Map(approved.map(row => [row.stripePriceId, row.stripeProductId]));
  const plans = new Map<string, BillingPlan>();
  // Stripe pages Prices in creation order. Collect both price states so sorting
  // and counts cover every recurring rate, including an archived Plan's rates.
  for (const active of [true, false]) {
    const prices = stripe.prices.list({ type: 'recurring', active, limit: 100, expand: ['data.product'] });
    for await (const price of prices) {
      const product = price.product;
      if (typeof product === 'string') throw new Error('Stripe did not expand the recurring Price product.');
      if (product.deleted || product.active === archived) continue;
      let plan = plans.get(product.id);
      if (!plan) {
        plan = {
          id: product.id,
          name: product.name,
          description: product.description ?? '',
          active: product.active,
          defaultPrice: typeof product.default_price === 'string' ? product.default_price : product.default_price?.id ?? null,
          prices: [],
        };
        plans.set(product.id, plan);
      }
      plan.prices.push(priceSummary(price, approvedProducts.get(price.id) === product.id, product.active && isSubscriberPrice(price, scope.liveMode)));
    }
  }
  return { scope, rows: Array.from(plans.values()) };
}

function priceInput(form: FormData) {
  const dollars = readString(form.get('amount'), 1, 10, true);
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(dollars)) throw new InputValidationError('Enter a USD amount from 0 to 999999.99 with up to two decimal places.');
  const [whole, cents = ''] = dollars.split('.');
  return {
    currency: 'usd',
    unit_amount: Number(whole) * 100 + Number(cents.padEnd(2, '0')),
    recurring: { interval: readChoice(form.get('interval'), ['month', 'year'] as const) },
  };
}

function catalogWriteError(stage: 'publish' | 'unpublish', error: unknown): never {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  const code = cause && typeof cause === 'object' && 'code' in cause &&
    typeof cause.code === 'string' && /^[0-9A-Z]{5}$/.test(cause.code) ? cause.code : undefined;
  console.error('Billing Plans catalog write failed', { stage, code });
  if (code === '42501') throw new UserAdminError(503, 'The App database role cannot write Billing Plans. Check its catalog permissions.');
  if (code === '42P01' || code === '42703' || code === '42P10') {
    throw new UserAdminError(503, 'The App database is missing the expected Billing Plans schema. Check the migration in this environment.');
  }
  if (code === '23514') throw new UserAdminError(409, 'The Stripe product or price ID failed the Billing Plans ID constraint.');
  throw new UserAdminError(503, 'Could not save the subscriber catalog. Check the server log for the Billing Plans catalog write error.');
}

export async function changeBillingPlan(actorId: string, form: FormData) {
  const { stripe, scope } = await openCatalog(actorId, {
    accountId: reference(form.get('accountId')),
    liveMode: readChoice(form.get('mode'), ['live', 'test'] as const) === 'live',
  });
  const action = readChoice(form.get('action'), ['create', 'edit', 'addPrice', 'defaultPrice', 'archivePrice', 'restorePrice', 'archive', 'restore', 'publishPrice', 'unpublishPrice'] as const);
  const options = { idempotencyKey: 'threed-plan-' + readGuid(form.get('requestId')) };
  if (action === 'create') {
    await stripe.products.create({
      name: readString(form.get('name'), 1, 250, true),
      description: readString(form.get('description'), 0, 1000, true) || undefined,
      default_price_data: priceInput(form),
    }, options);
    return;
  }
  const productId = reference(form.get('product'));
  if (action === 'unpublishPrice') {
    const priceId = reference(form.get('price'));
    try {
      await db.delete(billingPlans).where(and(eq(billingPlans.liveMode, scope.liveMode),
        eq(billingPlans.stripeProductId, productId), eq(billingPlans.stripePriceId, priceId)));
    } catch (error) {
      catalogWriteError('unpublish', error);
    }
    return;
  }
  const product = await stripe.products.retrieve(productId);
  if (action === 'publishPrice') {
    const price = await stripe.prices.retrieve(reference(form.get('price')));
    const priceProduct = typeof price.product === 'string' ? price.product : price.product.id;
    if (!product.active || priceProduct !== product.id || !isSubscriberPrice(price, scope.liveMode)) {
      throw new UserAdminError(409, 'Choose an active recurring USD price supported by Plans + Pricing.');
    }
    try {
      await db.insert(billingPlans).values({
        liveMode: scope.liveMode, stripePriceId: price.id, stripeProductId: product.id,
      }).onConflictDoNothing({
        target: [billingPlans.liveMode, billingPlans.stripePriceId],
      });
    } catch (error) {
      catalogWriteError('publish', error);
    }
    return;
  }
  const prices = await recurringPrices(stripe, product.id);
  if (!prices.length) throw new UserAdminError(409, 'This Product has no recurring Prices.');
  if (action === 'archive' || action === 'restore') {
    await stripe.products.update(product.id, { active: action === 'restore' }, options);
    return;
  }
  if (!product.active) throw new UserAdminError(409, 'Restore the archived Plan before editing it.');
  if (action === 'edit') {
    if (product.name !== form.get('previousName') || (product.description ?? '') !== form.get('previousDescription')) {
      throw new UserAdminError(409, 'The Plan details changed. Refresh Plans before editing.');
    }
    await stripe.products.update(product.id, {
      name: readString(form.get('name'), 1, 250, true),
      description: readString(form.get('description'), 0, 1000, true),
    }, options);
    return;
  }
  if (action === 'addPrice') {
    await stripe.prices.create({ product: product.id, ...priceInput(form) }, options);
    return;
  }
  const price = prices.find(item => item.id === form.get('price'));
  if (!price) throw new UserAdminError(409, 'The selected recurring Price does not belong to this Plan.');
  if (action === 'defaultPrice') {
    if (!price.active) throw new UserAdminError(409, 'Restore this Price before making it the default.');
    await stripe.products.update(product.id, { default_price: price.id }, options);
  } else {
    if (action === 'archivePrice' && product.default_price === price.id) {
      throw new UserAdminError(409, 'Choose another default Price before archiving this one.');
    }
    await stripe.prices.update(price.id, { active: action === 'restorePrice' }, options);
  }
}

export function billingPlanError(error: unknown) {
  if (error instanceof UserAdminError || error instanceof InputValidationError) return error.message;
  if (error instanceof Stripe.errors.StripePermissionError) return 'Check the Stripe key permissions for Accounts (Read), Products and Prices (Read to view, Write to manage).';
  if (error instanceof Stripe.errors.StripeAuthenticationError) return 'Stripe rejected the configured key for this environment.';
  if (error instanceof Stripe.errors.StripeInvalidRequestError) return 'Stripe rejected the catalog request. Refresh Plans and check the Stripe request log' + (error.requestId ? ' for ' + error.requestId : '') + '.';
  return 'Unable to confirm the Stripe catalog request. Refresh Plans to check the saved state.';
}
