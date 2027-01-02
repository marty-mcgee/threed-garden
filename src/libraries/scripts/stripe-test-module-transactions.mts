// Explicit operator command only. Never include this in CI or automatic validation.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import Stripe from 'stripe';
import * as adapter from '../services/billing/stripe-module-access';
import * as policy from '../services/billing/module-access';
import type { PriceBinding } from '../services/billing/stripe-module-access';

const { readStripeModuleEvidence } = 'readStripeModuleEvidence' in adapter
  ? adapter : (adapter as unknown as { default: typeof adapter }).default;
const { moduleAccess } = 'moduleAccess' in policy
  ? policy : (policy as unknown as { default: typeof policy }).default;
const fixture = 'threed_p8_standards_v1';
const productId = 'prod_threed_p8_standards_v1';
const plans = [
  {
    purpose: 'plus',
    productId: 'prod_Vktm8l0XcNodyQ',
    priceId: 'price_0UjNytd0duLVF3aeUUNQVc0g',
    amount: 2000,
    interval: 'month',
    addon: false,
  },
  {
    purpose: 'pro',
    productId: 'prod_VlF9ug3mhVfqAK',
    priceId: 'price_0UjifHd0duLVF3aem2tf7wRy',
    amount: 3000,
    interval: 'month',
    addon: true,
  },
  {
    purpose: 'ultra',
    productId: 'prod_VlFBQdwpO2vBwx',
    priceId: 'price_0Uk31Wd0duLVF3aegeFJw3i9',
    amount: 40500,
    interval: 'year',
    addon: true,
  },
] as const;

let stage = 'configuration';
async function execute() {
  const [command, run, ...extra] = process.argv.slice(2);
  const write = command === '--write-test-only';
  if ((!write && command !== '--verify-test-only') || !/^[a-z0-9-]{6,32}$/.test(run ?? '') || extra.length) {
    throw new Error('Expected a Test mode command and a run ID');
  }
  const env = parseEnv(readFileSync('.env.local', 'utf8'));
  const key = env.STRIPE_TEST_SECRET_KEY ?? env.STRIPE_SECRET_KEY;
  const accountId = env.STRIPE_TEST_ACCOUNT_ID ?? env.STRIPE_ACCOUNT_ID;
  if (!key || !/^(sk|rk)_test_[a-zA-Z0-9]+$/.test(key) || !accountId) throw new Error('Test config required');
  const stripe = new Stripe(key, {
    timeout: 15000,
    maxNetworkRetries: 1,
  });
  stage = 'account';
  assert.ok((await stripe.accounts.retrieve(null)).id === accountId);
  const scope = {
    accountId,
    liveMode: false,
  };
  const bindings: PriceBinding[] = [];
  function verifyPrice(price: Stripe.Price, product: string, interval: string, amount: number) {
    assert.ok(price.livemode === false && price.active && price.currency === 'usd' &&
      price.product === product && price.unit_amount === amount && price.billing_scheme === 'per_unit' &&
      !price.transform_quantity && price.recurring?.usage_type === 'licensed' &&
      price.recurring.interval === interval && price.recurring.interval_count === 1);
  }
  stage = 'base prices';
  for (const plan of plans) {
    verifyPrice(await stripe.prices.retrieve(plan.priceId), plan.productId, plan.interval, plan.amount);
    bindings.push({
      ...scope,
      purpose: plan.purpose,
      priceId: plan.priceId,
      productId: plan.productId,
    });
  }
  stage = 'test product';
  const product = await stripe.products.retrieve(productId).catch(error => {
    if (!write || error.code !== 'resource_missing') throw error;
    return stripe.products.create({
      id: productId,
      name: 'Building Standards',
      metadata: { fixture },
    }, { idempotencyKey: fixture + '_product' });
  });
  assert.ok(!product.deleted && product.livemode === false && product.active && product.metadata.fixture === fixture);
  const addons = new Map<string, Stripe.Price>();
  for (const interval of ['month', 'year'] as const) {
    stage = 'test price ' + interval;
    const lookup = fixture + '_' + interval;
    const amount = interval === 'month' ? 1000 : 9000;
    const existing = await stripe.prices.list({ lookup_keys: [lookup] });
    assert.ok(!existing.has_more && existing.data.length <= 1);
    if (!write) assert.ok(existing.data[0]);
    const price = existing.data[0] ?? await stripe.prices.create({
      product: productId,
      currency: 'usd',
      unit_amount: amount,
      recurring: { interval },
      lookup_key: lookup,
      metadata: { fixture },
    }, { idempotencyKey: lookup });
    verifyPrice(price, productId, interval, amount);
    assert.equal(price.metadata.fixture, fixture);
    addons.set(interval, price);
    bindings.push({
      ...scope,
      priceId: price.id,
      productId,
      purpose: 'building-standards',
    });
    console.log('Test price', interval, price.id, price.unit_amount);
  }
  for (const plan of plans) {
    const marker = fixture + '-' + run + '-' + plan.purpose;
    stage = plan.purpose + ' synthetic customer';
    const email = marker + '@example.invalid';
    const previous = await stripe.customers.list({ email });
    assert.ok(!previous.has_more && previous.data.length <= 1);
    if (!write) assert.ok(previous.data[0]);
    const customer = previous.data[0] ?? await stripe.customers.create({
      email,
      name: 'ThreeD P8 synthetic ' + plan.purpose,
      payment_method: 'pm_card_visa',
      metadata: { marker },
    }, { idempotencyKey: marker + '-customer' });
    assert.ok(customer.livemode === false && customer.metadata.marker === marker);
    stage = plan.purpose + ' test subscription';
    const prior = await stripe.subscriptions.list({
      customer: customer.id,
      status: 'all',
    });
    assert.ok(!prior.has_more && prior.data.length <= 1);
    const addon = plan.addon ? addons.get(plan.interval) : undefined;
    const items: Stripe.SubscriptionCreateParams.Item[] = [{ price: plan.priceId }];
    if (addon) items.push({ price: addon.id });
    let subscription = prior.data[0];
    if (!subscription) {
      assert.ok(write);
      const cards = await stripe.paymentMethods.list({
        customer: customer.id,
        type: 'card',
      });
      assert.ok(cards.data.length === 1 && cards.data[0].livemode === false);
      subscription = await stripe.subscriptions.create({
        customer: customer.id,
        items,
        default_payment_method: cards.data[0].id,
        payment_behavior: 'error_if_incomplete',
        cancel_at_period_end: true,
        metadata: { marker },
      }, { idempotencyKey: marker + '-subscription' });
    }
    assert.ok(subscription.livemode === false && subscription.metadata.marker === marker &&
      subscription.customer === customer.id && subscription.cancel_at_period_end);
    stage = plan.purpose + ' invoice and access';
    const evidence = await readStripeModuleEvidence({
      ...scope,
      customer: customer.id,
      historicalAccess: false,
      bindings,
    }, async params => {
      const page = await stripe.subscriptions.list(params);
      const sub = page.data[0];
      const invoice = sub.latest_invoice;
      assert.ok(sub.id === subscription.id && invoice && typeof invoice !== 'string' &&
        invoice.livemode === false && invoice.currency === 'usd' && invoice.status === 'paid' &&
        invoice.amount_paid === plan.amount + (addon?.unit_amount ?? 0));
      assert.ok(sub.cancel_at_period_end && sub.items.data.length === items.length);
      console.log(plan.purpose, sub.id, sub.status, invoice.id, invoice.status, invoice.amount_paid,
        'USD cents, ends', new Date(sub.items.data[0].current_period_end * 1000).toISOString());
      return page;
    });
    const access = moduleAccess(evidence, Date.now());
    console.log(plan.purpose, evidence.current, access);
    assert.equal(evidence.plan, plan.purpose);
    assert.equal(access, plan.addon ? 'full' : 'none');
  }
}

execute().catch(error => {
  console.error('Stripe Test stopped at', stage, error.type, error.code, error.statusCode, error.param, error.requestId);
  process.exitCode = 1;
});
