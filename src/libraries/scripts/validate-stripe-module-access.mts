import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import * as adapter from '../services/billing/stripe-module-access';
import * as policy from '../services/billing/module-access';

const { readStripeModuleEvidence } = 'readStripeModuleEvidence' in adapter
  ? adapter : (adapter as unknown as { default: typeof adapter }).default;
const { moduleAccess } = 'moduleAccess' in policy
  ? policy : (policy as unknown as { default: typeof policy }).default;
const scope = {
  accountId: 'acct_test',
  liveMode: false,
};
const bindings = (['plus', 'pro', 'ultra', 'building-standards'] as const).map(purpose => ({
  ...scope,
  purpose,
  priceId: 'price_' + purpose,
  productId: 'prod_' + purpose,
}));
const request = {
  ...scope,
  customer: 'cus_owner',
  historicalAccess: false,
  bindings,
};
function fixture(base = 0, includeAddon = true) {
  // Add-on deliberately comes first.
  const items = (includeAddon ? [bindings[3], bindings[base]] : [bindings[base]]).map(mapping => ({
    id: 'si_' + mapping.purpose,
    quantity: 1,
    current_period_start: 10,
    current_period_end: 30,
    subscription: 'sub_one',
    price: {
      id: mapping.priceId,
      product: mapping.productId,
      unit_amount: 100,
      active: true,
      billing_scheme: 'per_unit',
      currency: 'usd',
      livemode: false,
      recurring: {
        interval: 'month',
        interval_count: 1,
        usage_type: 'licensed',
      },
    },
  }));
  const lines = items.map(item => ({
    livemode: false,
    currency: 'usd',
    amount: 100,
    quantity: 1,
    pricing: {
      price_details: {
        price: item.price.id,
        product: item.price.product,
      },
    },
    parent: {
      type: 'subscription_item_details',
      subscription_item_details: {
        subscription_item: item.id,
        subscription: item.subscription,
        proration: false,
        invoice_item: null,
      },
    },
    period: {
      start: 10,
      end: 30,
    },
  }));
  return {
    id: 'sub_one',
    customer: request.customer,
    status: 'active',
    livemode: false,
    cancel_at: 28 as number | null,
    items: {
      has_more: false,
      data: items,
    },
    latest_invoice: {
      customer: request.customer,
      status: 'paid',
      amount_paid: 100 * items.length,
      amount_remaining: 0,
      livemode: false,
      parent: {
        type: 'subscription_details',
        subscription_details: { subscription: 'sub_one' },
      },
      lines: {
        has_more: false,
        data: lines.reverse(),
      },
    },
  };
}
type Fixture = ReturnType<typeof fixture>;
async function check(data: Fixture[], input = request, more = false) {
  return readStripeModuleEvidence(input, async params => {
    assert.deepEqual(params, {
      customer: request.customer,
      status: 'all',
      limit: 100,
      expand: ['data.latest_invoice'],
    });
    return {
      data: data as unknown as Stripe.Subscription[],
      has_more: more,
    };
  });
}
assert.equal(moduleAccess(await check([]), 20000), 'none');
for (const index of [0, 1, 2]) {
  const baseOnly = await check([fixture(index, false)]);
  assert.equal(baseOnly.plan, bindings[index].purpose);
  assert.equal(moduleAccess(baseOnly, 20000), 'none');
  const paid = await check([fixture(index)]);
  assert.equal(paid.plan, bindings[index].purpose);
  assert.equal(moduleAccess(paid, 27999), 'full');
  assert.equal(moduleAccess(paid, 28000), 'none');
}
const retained = {
  ...request,
  historicalAccess: true,
}
const scheduled = await check([fixture(1)], retained)
assert.equal(scheduled.cancellationScheduled, true)
assert.equal(moduleAccess(scheduled, 27999), 'full')
assert.equal(moduleAccess(scheduled, 28000), 'read')
const ended = fixture(1)
ended.status = 'canceled'
assert.equal(moduleAccess(await check([ended], retained), 28001), 'read')
assert.equal(moduleAccess(await check([fixture(1, false)], retained), 28001), 'read')
const restored = fixture(1)
restored.cancel_at = null
ended.id = 'sub_ended'
const reactivated = await check([ended, restored], retained)
assert.equal(reactivated.cancellationScheduled, false)
assert.equal(moduleAccess(reactivated, 28001), 'full')
assert.equal(moduleAccess(reactivated, 30000), 'read')
const changes: Array<(sub: Fixture) => void> = [
  sub => { sub.customer = 'cus_other'; },
  sub => { sub.livemode = true; },
  sub => { sub.status = 'trialing'; },
  sub => { sub.status = 'past_due'; },
  sub => { sub.status = 'canceled'; },
  sub => { sub.items.has_more = true; },
  sub => { sub.items.data.pop(); },
  sub => { sub.items.data[0].quantity = 2; },
  sub => { sub.items.data[0].price.product = 'wrong'; },
  sub => { sub.items.data[0].price.recurring.interval = 'year'; },
  sub => { sub.latest_invoice.status = 'open'; },
  sub => { sub.latest_invoice.customer = 'cus_other'; },
  sub => { sub.latest_invoice.lines.has_more = true; },
  sub => { sub.latest_invoice.lines.data.pop(); },
  sub => { sub.latest_invoice.lines.data[1].period.end = 15; },
  sub => { sub.latest_invoice.lines.data[1].parent.subscription_item_details.proration = true; },
  sub => { sub.latest_invoice.lines.data[0].pricing.price_details.price = 'old'; },
  sub => { sub.latest_invoice.parent.subscription_details.subscription = 'sub_other'; },
];
for (const change of changes) {
  const sub = fixture();
  change(sub);
  assert.equal(moduleAccess(await check([sub]), 20000), 'none', change.toString());
}
assert.equal((await check([fixture(), fixture()])).current, 'conflicting');
assert.equal((await check([fixture()], request, true)).current, 'conflicting');
assert.equal((await check([fixture()], {
  ...request,
  bindings: [...bindings, bindings[0]],
})).current, 'conflicting');
assert.equal((await check([fixture()], {
  ...request,
  accountId: 'acct_other',
})).current, 'conflicting');
for (const historicalAccess of [false, true]) {
  const outage = await readStripeModuleEvidence({
    ...request,
    historicalAccess,
  }, async () => { throw new Error('Offline'); });
  assert.equal(outage.current, 'unavailable');
  assert.equal(moduleAccess(outage, 20000), historicalAccess ? 'read' : 'none');
}
console.log('PASS: Stripe Module evidence with synthetic accounts, invoice lines, cancellation and outages.');
