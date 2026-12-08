// Exercise Stripe's installed SDK against an in-memory HTTP transport.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const Module = require('node:module');
const Stripe = require('stripe');
require('tsx/cjs');

const accountId = 'acct_fixture';
let mode = false;
let allowed = true;
let accountMatches = true;
const writes = [];
const products = new Map();
const prices = new Map();
const approvals = new Map();
const responses = new Map();
function createPrice(product, cents, interval) {
  const price = { id: 'price_' + prices.size, object: 'price', product, currency: 'usd', active: true,
    type: 'recurring', livemode: mode, billing_scheme: 'per_unit', unit_amount: Number(cents), recurring: { interval, interval_count: 1, usage_type: 'licensed' }, unit_amount_decimal: cents };
  prices.set(price.id, price);
  return price;
}
const transport = Stripe.createFetchHttpClient(async (url, init) => {
  const { pathname, searchParams } = new URL(url);
  if (init.method === 'GET') {
    if (pathname === '/v1/account') return Response.json({ id: accountMatches ? accountId : 'other' });
    if (pathname.startsWith('/v1/products/')) return Response.json(products.get(pathname.split('/').pop()));
    if (pathname.startsWith('/v1/prices/')) return Response.json(prices.get(pathname.split('/').pop()));
    const onProducts = pathname === '/v1/products';
    if (!onProducts) assert.equal(pathname, '/v1/prices');
    const data = [...(onProducts ? products : prices).values()].filter(value =>
      String(value.active) === searchParams.get('active') && (onProducts || !searchParams.has('product') || value.product === searchParams.get('product')));
    const start = searchParams.has('starting_after') ? data.findIndex(row => row.id === searchParams.get('starting_after')) + 1 : 0;
    const end = start + Number(searchParams.get('limit') ?? 10);
    const expandProduct = [...searchParams].some(([key, value]) => key.startsWith('expand') && value === 'data.product');
    const page = data.slice(start, end).map(row => expandProduct ? {...row, product: products.get(row.product)} : row);
    return Response.json({ object: 'list', data: page, has_more: data.length > end });
  }
  assert.equal(init.method, 'POST');
  const key = new Headers(init.headers).get('Idempotency-Key');
  assert.match(key, /^threed-plan-/);
  if (responses.has(key)) return Response.json(responses.get(key));
  writes.push(pathname);
  const form = new URLSearchParams(init.body);
  let record;
  if (pathname === '/v1/products') {
    const id = 'prod_' + products.size;
    assert.equal(form.get('default_price_data[currency]'), 'usd');
    const price = createPrice(id, form.get('default_price_data[unit_amount]'), form.get('default_price_data[recurring][interval]'));
    record = { id, object: 'product', active: true, name: form.get('name'),
      description: form.get('description'), default_price: price.id };
    products.set(id, record);
  } else if (pathname === '/v1/prices') {
    record = createPrice(form.get('product'), form.get('unit_amount'), form.get('recurring[interval]'));
  } else {
    const collection = pathname.startsWith('/v1/products/') ? products : prices;
    record = collection.get(pathname.split('/').pop());
    assert.ok(record);
    for (const [field, value] of form) record[field] = field === 'active' ? value === 'true' : value;
  }
  responses.set(key, structuredClone(record));
  return Response.json(record);
});
class LocalStripe extends Stripe {
  constructor(key) {
    assert.equal(key, mode ? 'sk_live_fixture' : 'rk_test_fixture');
    super(key, { httpClient: transport, maxNetworkRetries: 0 });
  }
}
class AdminError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const load = Module._load;
Module._load = function(id, ...args) {
  if (id === 'server-only') return {};
  if (id === 'stripe') return LocalStripe;
  if (id === '@/libraries/db/client') return { db: {
    transaction: callback => callback({}),
    select: () => ({ from: () => ({ where: async () => [...approvals.values()].filter(row => row.liveMode === mode) }) }),
    insert: () => ({ values: row => ({ onConflictDoNothing: async () => {
      approvals.set(row.stripePriceId, row);
    } }) }),
    delete: () => ({ where: async () => { approvals.clear(); } }),
  } };
  if (id === './stripe-mode') return { readStripeLiveMode: () => mode };
  if (id === '@/libraries/services/users/admin') return { UserAdminError: AdminError, requireUsersAdmin() {
    if (!allowed) throw new AdminError(403, 'forbidden');
  } };
  return load.call(this, id, ...args);
};
const { listBillingPlans, changeBillingPlan } = require('../services/billing/plans.ts');
Module._load = load;
process.env.STRIPE_TEST_SECRET_KEY = 'rk_test_fixture';
process.env.STRIPE_LIVE_SECRET_KEY = 'sk_live_fixture';
process.env.STRIPE_TEST_ACCOUNT_ID = process.env.STRIPE_LIVE_ACCOUNT_ID = accountId;
function run(action, params = {}) {
  const form = new FormData();
  for (const [key,value] of Object.entries({ action, accountId, mode: 'test', requestId: randomUUID(), ...params })) form.set(key,value);
  return changeBillingPlan('fixture', form);
}
async function verify() {
  const create = { name:'Creator', description:'Test', amount:'12.25', interval:'month', requestId:randomUUID() };
  allowed = false;
  await assert.rejects(run('create', create), {status:403});
  await assert.rejects(listBillingPlans('fixture', false), {status:403});
  allowed = true;
  accountMatches = false;
  await assert.rejects(run('create', create), {status:503});
  accountMatches = true;
  mode = true;
  await assert.rejects(run('create', create), {status:409});
  assert.equal((await listBillingPlans('fixture', false)).scope.liveMode, true);
  mode = false;
  await assert.rejects(run('create', {...create, amount:'1.005'}));
  assert.equal(writes.length,0);
  await run('create',create);
  await run('create',create);
  assert.deepEqual(writes,['/v1/products']);
  const [plan] = (await listBillingPlans('fixture', false)).rows;
  const eligible = plan.prices[0];
  assert.equal(eligible.canPublish, true);
  assert.equal(eligible.approved, false);
  const wrongPrice = createPrice('prod_unrelated', 100, 'month');
  await assert.rejects(run('publishPrice', { product: plan.id, price: wrongPrice.id }), {status:409});
  prices.delete(wrongPrice.id);
  assert.equal(approvals.size, 0);
  await run('publishPrice', { product: plan.id, price: eligible.id });
  assert.deepEqual(approvals.get(eligible.id), {
    liveMode: false, stripePriceId: eligible.id, stripeProductId: plan.id,
  });
  assert.equal((await listBillingPlans('fixture', false)).rows[0].prices[0].approved, true);
  await run('unpublishPrice', { product: plan.id, price: eligible.id });
  assert.equal((await listBillingPlans('fixture', false)).rows[0].prices[0].approved, false);
  const item = { product: plan.id };
  assert.equal(plan.prices[0].amount,'1225');
  await run('edit',{...item, previousName:'Creator',previousDescription:'Test', name:'Studio', description:''});
  await assert.rejects(run('edit',{...item,previousName:'Creator', previousDescription:'Test', name:'Changed', description:''}),{status:409});
  await run('addPrice',{...item,amount:'120', interval:'year'});
  const annual = 'price_1';
  assert.equal(prices.get(annual).recurring.interval,'year');
  assert.equal(prices.get(annual).unit_amount_decimal,'12000');
  await assert.rejects(run('archivePrice',{...item,price:plan.defaultPrice}),{status:409});
  await assert.rejects(run('defaultPrice',{...item,price:'price_elsewhere'}),{status:409});
  await run('defaultPrice',{...item,price:annual});
  await run('archivePrice',{...item,price:plan.defaultPrice});
  await run('restorePrice',{...item,price:plan.defaultPrice});
  await run('archive',item);
  assert.equal((await listBillingPlans('fixture',false)).rows.length,0);
  assert.equal((await listBillingPlans('fixture',true)).rows[0].name,'Studio');
  await run('restore',item);
  assert.equal((await listBillingPlans('fixture',false)).rows[0].defaultPrice,annual);
  for (let index = 1; index <= 205; index++) {
    const id = 'prod_extra_' + index;
    products.set(id, { id, name: 'Plan ' + index, active: true, default_price: null });
    createPrice(id, String(index * 100), 'month');
  }
  const catalog = await listBillingPlans('fixture', false);
  assert.equal(catalog.rows.length, 206);
  assert.equal(catalog.rows.find(row => row.id === plan.id).prices.length, 2);
  assert.ok(catalog.rows.some(row => row.name === 'Plan 205'));
  console.log('Passed Stripe Plan and recurring Price management using the installed Stripe SDK and simulated Stripe responses.');
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
