// Run with the isolated billing fixture's @electric-sql/pglite on NODE_PATH.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const ts = require('typescript');
require('tsx/cjs');

function load(file, mocks) {
  const filename = path.resolve(file);
  const localRequire = createRequire(filename);
  const js = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  new Function('exports', 'require', js)(exports, name => Object.hasOwn(mocks, name) ? mocks[name] : localRequire(name));
  return exports;
}

async function verify(pg) {
  await pg.exec(`
    CREATE TABLE settings (
      id serial PRIMARY KEY, key text UNIQUE, scope text, value jsonb, type text, label text,
      description text, "group" text, category text, is_required boolean, is_sensitive boolean,
      is_enabled boolean, validation jsonb, default_value jsonb, created_at timestamp, updated_at timestamp
    );
    CREATE TABLE settings_audit_logs (
      id serial PRIMARY KEY, setting_id integer REFERENCES settings, user_id text, action text,
      old_value jsonb, new_value jsonb, ip_address text, user_agent text, created_at timestamp
    );
    CREATE TABLE "user" (
      id text PRIMARY KEY, name text, email text NOT NULL, role text NOT NULL,
      is_active boolean DEFAULT true, is_deleted boolean DEFAULT false, updated_at timestamptz, email_verified timestamp
    );
    INSERT INTO "user"(id,name,email,role) VALUES
      ('root','Root','root@example.test','super_admin'),
      ('admin','Admin','admin@example.test','admin'),
      ('a','Alice','a@example.test','user'),('b','Zed','b@example.test','user'),
      ('c','Percent %','c@example.test','user');
    INSERT INTO "user"(id,name,email,role,is_active,is_deleted,updated_at) VALUES
      ('disabled',null,'off@example.test','super_admin',false,false,null),
      ('deleted',null,'deleted@example.test','super_admin',true,true,null);
    UPDATE "user" SET email_verified = CURRENT_TIMESTAMP WHERE id IN ('root','disabled','deleted');
  `);
  await pg.exec(fs.readFileSync('docs/developers/sql/billing.sql', 'utf8'));
  const upgrade = fs.readFileSync('docs/developers/sql/billing-unique-owner.sql', 'utf8');
  await pg.exec("INSERT INTO billing(user_id) VALUES ('a'), ('a')");
  await assert.rejects(pg.exec(upgrade), {code: '23505'});
  await pg.exec('ROLLBACK');
  assert.deepEqual((await pg.query('SELECT id FROM billing ORDER BY id')).rows, [{id: 1}, {id: 2}]);
  await pg.exec("UPDATE billing SET user_id = 'b' WHERE id = 2");
  await pg.exec(upgrade);
  await pg.exec(fs.readFileSync('docs/developers/sql/billing-stripe-customers.sql', 'utf8'));
  await pg.exec(fs.readFileSync('docs/developers/sql/billing-stripe-customers-environment-scope.sql', 'utf8'));
  assert.deepEqual((await pg.query('SELECT user_id FROM billing ORDER BY id')).rows, [{user_id: 'a'}, {user_id: 'b'}]);
  await pg.exec('DELETE FROM billing');
  let viewer = null;
  const config = load('src/libraries/services/billing/stripe-config.ts', { 'server-only': {} });
  for (const name of ['STRIPE_TEST_SECRET_KEY', 'STRIPE_LIVE_SECRET_KEY', 'STRIPE_TEST_ACCOUNT_ID', 'STRIPE_LIVE_ACCOUNT_ID']) delete process.env[name];
  process.env.STRIPE_SECRET_KEY = 'rk_test_fixture';
  for (const accountId of ['acct_fixture', 'FixtureCompany21']) {
    process.env.STRIPE_ACCOUNT_ID = accountId;
    assert.deepEqual(config.stripeCustomerConfig(false).scope, { accountId, liveMode: false });
  }
  assert.equal(config.stripeCustomerConfig(true), null);
  process.env.STRIPE_TEST_SECRET_KEY = 'rk_test_explicit';
  process.env.STRIPE_TEST_ACCOUNT_ID = 'acct_testFixture';
  process.env.STRIPE_LIVE_ACCOUNT_ID = 'acct_liveFixture';
  let scope = config.stripeCustomerConfig(false).scope;
  const mocks = {
    'server-only': {},
    '@/libraries/db/client': {db: drizzle(pg)},
    '@/libraries/auth': {auth: async () => viewer && {user: {id: viewer}}},
    '@/libraries/auth/register': {},
    './content': {},
    './stripe-config': config,
  };
  mocks['@/libraries/auth/super-admin'] = load('src/libraries/auth/super-admin.ts', mocks);
  const users = load('src/libraries/services/users/admin.ts', mocks);
  mocks['@/libraries/services/users/admin'] = users;
  const mode = load('src/libraries/services/billing/stripe-mode.ts', mocks);
  mocks['./stripe-mode'] = mode;
  mocks['@/libraries/services/billing/stripe-mode'] = mode;
  mocks['@/libraries/services/users/http'] = load('src/libraries/services/users/http.ts', {...mocks, './admin': users});
  mocks['@/libraries/services/billing/admin'] = load('src/libraries/services/billing/admin.ts', mocks);
  const route = load('src/app/api/admin/billing/route.ts', mocks);
  const page = load('src/app/admin/billing/page.tsx', {
    ...mocks,
    'next/navigation': {redirect(url) { throw Error('Redirect ' + url); }, notFound() { throw Error('404'); }},
    '@/components/admin/users/billing/BillingWorkspace': {BillingWorkspace: 'billing-workspace'},
  }).default;
  const renderPage = params => page({searchParams: Promise.resolve(params)});
  const origin = 'http://fixture.test';
  const modeRoute = load('src/app/api/admin/billing/settings/route.ts', mocks);
  async function setMode(liveMode, status, requestOrigin = origin) {
    const response = await modeRoute.PUT(new Request(origin + '/api/admin/billing/settings', {
      method: 'PUT', headers: { origin: requestOrigin }, body: JSON.stringify({ liveMode }),
    }));
    assert.equal(response.status, status, JSON.stringify(await response.json()));
  }
  async function call(method, status, body, search = '', requestOrigin = origin) {
    const response = await route[method](new Request(origin + '/api/admin/billing' + search, {
      method, headers: {origin: requestOrigin}, body: body === undefined ? undefined : JSON.stringify(body),
    }));
    const json = await response.json();
    assert.equal(response.status, status, JSON.stringify(json));
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    return json;
  }
  await assert.rejects(renderPage({}), /Redirect \/auth\/sign-in/);
  await call('GET', 401);
  await setMode(true, 401);
  await call('POST', 401, {userId: 'a'});
  for (viewer of ['admin', 'a', 'disabled', 'deleted', 'unknown']) {
    assert.equal((await renderPage({})).props.role, 'alert');
    await call('GET', 403);
    await setMode(true, 403);
    await call('GET', 403, undefined, '?view=available-owners');
    await call('POST', 403, {userId: 'a'});
    await call('PATCH', 403, {});
    await call('DELETE', 403, {});
  }
  viewer = 'root';
  await pg.exec('UPDATE "user" SET email_verified = NULL WHERE id = \'root\'');
  await call('GET', 403);
  await call('POST', 403, { userId: 'a' });
  await setMode(true, 403);
  await pg.exec('UPDATE "user" SET email_verified = CURRENT_TIMESTAMP WHERE id = \'root\'');
  await setMode(true, 403, 'http://other.test');
  await setMode('true', 400);
  await setMode(true, 409);
  process.env.STRIPE_LIVE_SECRET_KEY = 'rk_test_wrongMode';
  await setMode(true, 409);
  process.env.STRIPE_LIVE_SECRET_KEY = 'rk_live_explicit';
  assert.equal((await renderPage({})).props.stripeLiveMode, false);
  assert.equal((await renderPage({})).props.total, 0);
  await assert.rejects(renderPage({sort: 'role'}), /404/);
  await call('POST', 403, {userId: 'a'}, '', 'http://unrelated.test');
  await call('POST', 404, {userId: 'deleted'});
  await call('POST', 404, {userId: 'missing'});
  await call('POST', 400, {userId: 'a', price: 5});
  const picker = async (search, status = 200) =>
    call('GET', status, undefined, '?view=available-owners&search=' + encodeURIComponent(search));
  assert.deepEqual((await picker('Alice')).data.map(row => row.id), ['a']);
  const create = async userId => ({...(await call('POST', 201, {userId})).data[0], userId});
  const first = await create('a');
  const customers = new Map();
  let loseResponse = true;
  let createCalls = 0;
  let accountReads = 0;
  let allowAccountRead = false;
  class FixtureStripe {
    constructor(key) {
      assert.equal(key, scope.liveMode ? 'rk_live_explicit' : 'rk_test_explicit');
    }
    static errors = require('stripe').errors;
    accounts = { retrieve: async () => {
      accountReads++;
      if (!allowAccountRead) throw new FixtureStripe.errors.StripePermissionError({ code: 'more_permissions_required' });
      return { id: scope.liveMode ? 'acct_liveFixture' : 'acct_testFixture' };
    } };
    customers = {
      create: async (params, options) => {
        createCalls++;
        const key = options.idempotencyKey;
        const previous = customers.get(key);
        if (previous) assert.deepEqual(params, previous.params);
        const data = previous?.data ?? { id: 'cus_' + (customers.size + 1), livemode: scope.liveMode, metadata: params.metadata };
        customers.set(key, { data, params });
        if (loseResponse) { loseResponse = false; throw Error('Fixture lost response'); }
        return data;
      },
      search: async ({ query }) => ({
        data: [...customers.values()].map(item => item.data).filter(item => query.includes(item.metadata.threed_request_id)),
        has_more: false,
      }),
    };
  }
  const customerService = load('src/libraries/services/billing/stripe-customers.ts', { ...mocks, stripe: FixtureStripe });
  const customerRoute = load('src/app/api/admin/billing/stripe-customer/route.ts', {
    ...mocks, '@/libraries/services/billing/stripe-customers': customerService,
  });
  async function provision(status, selection = first, source = origin) {
    const response = await customerRoute.POST(new Request(origin + '/api/admin/billing/stripe-customer', {
      method: 'POST', headers: { origin: source }, body: JSON.stringify({ ...scope, ...selection }),
    }));
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return result;
  }
  viewer = null;
  await provision(401);
  viewer = 'admin';
  await provision(403);
  viewer = 'root';
  await provision(403, first, 'http://unrelated.test');
  await provision(400, { ...first, email: 'other@example.test' });
  await provision(409, { ...first, userId: 'b' });
  await provision(409, { ...first, liveMode: true });
  assert.equal(accountReads, 0);
  assert.match((await provision(503)).error, /Accounts → Read \(connected_account_read\)/);
  assert.equal(createCalls, 0);
  allowAccountRead = true;
  await provision(503);
  await pg.exec("UPDATE \"user\" SET name='Changed', email='updated@example.test' WHERE id='a'");
  const retries = await Promise.all([provision(200), provision(200)]);
  assert.equal(customers.size, 1);
  assert.equal(customers.values().next().value.params.email, 'a@example.test');
  assert.equal(customers.values().next().value.params.name, 'Alice');
  assert.equal(retries[0].customerId, retries[1].customerId);
  const callsBeforeRead = createCalls;
  await provision(200);
  assert.equal(createCalls, callsBeforeRead);
  assert.equal((await call('GET', 200)).rows[0].stripeCustomer.customerId, retries[0].customerId);
  await setMode(true, 200);
  await provision(409);
  const liveList = await call('GET', 200);
  assert.equal(JSON.stringify(liveList).includes('rk_'), false);
  assert.equal(liveList.stripeLiveMode, true);
  assert.deepEqual(liveList.stripeScope, { liveMode: true, accountId: 'acct_liveFixture' });
  scope = liveList.stripeScope;
  assert.equal(liveList.rows[0].stripeCustomer, undefined);
  loseResponse = true;
  await provision(503);
  await pg.exec("UPDATE billing_stripe_customers SET requested_at=now()-interval '2 days' WHERE live_mode");
  const live = await provision(200);
  assert.equal(live.liveMode, true);
  assert.notEqual(live.customerId, retries[0].customerId);
  assert.equal(createCalls, callsBeforeRead + 1);
  await setMode(false, 200);
  await provision(409);
  const testList = await call('GET', 200);
  scope = testList.stripeScope;
  assert.equal(testList.rows[0].stripeCustomer.customerId, retries[0].customerId);
  assert.deepEqual((await pg.query('SELECT new_value FROM settings_audit_logs ORDER BY id')).rows, [{new_value: true}, {new_value: false}]);
  await pg.exec("UPDATE \"user\" SET name='Alice', email='a@example.test' WHERE id='a'");
  assert.equal((await picker('Alice')).total, 0);
  assert.match((await call('POST', 409, {userId: 'a'})).error, /already has a Paid Account/);
  const second = await create('b');
  await call('PATCH', 409, {selection: [first], userId: 'b'});
  await call('PATCH', 400, {selection: [first, second], userId: 'c'});
  await call('PATCH', 404, {selection: [first], userId: 'missing'});
  assert.equal((await call('GET', 200, undefined, '?search=%23' + first.id)).rows[0].userId, 'a');
  await call('PATCH', 200, {selection: [first], userId: 'c'});
  assert.equal((await pg.query('SELECT count(*) AS n FROM billing_stripe_customers')).rows[0].n, 0);
  await provision(409);
  assert.equal(customers.size, 2);
  assert.equal((await picker('Alice')).total, 1);
  assert.deepEqual((await call('GET', 200, undefined, '?search=%25')).rows.map(row => row.id), [first.id]);
  await call('DELETE', 409, {selection: [second, first]});
  await call('DELETE', 400, {selection: [second, second]});
  await call('DELETE', 400, {selection: []});
  assert.equal((await call('GET', 200)).total, 2);

  const simultaneous = await Promise.all([1, 2].map(() => route.POST(new Request(origin + '/api/admin/billing', {
    method: 'POST', headers: {origin}, body: JSON.stringify({userId: 'a'}),
  }))));
  assert.deepEqual(simultaneous.map(response => response.status).sort(), [201, 409]);
  await assert.rejects(pg.exec("INSERT INTO billing(user_id) VALUES ('a')"), {code: '23505', constraint: 'billing_user_id_unique'});
  await assert.rejects(pg.exec("UPDATE billing SET user_id = 'a' WHERE user_id = 'b'"), {code: '23505'});

  await pg.exec(`
    INSERT INTO "user"(id,name,email,role)
      SELECT 'fixture-' || i, 'Alice', lpad(i::text, 3, '0') || '@fixture.test', 'user' FROM generate_series(1,52) i;
    INSERT INTO billing(user_id) SELECT id FROM "user" WHERE id LIKE 'fixture-%';
  `);
  const result = await call('GET', 200, undefined, '?sort=name&direction=desc&size=10');
  assert.equal(result.rows[0].userId, 'b');
  assert.equal(result.total, 55);
  const last = await renderPage({search: 'fixture.test', sort: 'email', page: '999', size: '10'});
  assert.equal(last.props.query.page, 6);
  assert.deepEqual(last.props.rows.map(row => row.userId), ['fixture-51','fixture-52']);
  await call('DELETE', 200, {selection: [{...first, userId: 'c'}, second]});
  assert.equal((await picker('Percent')).total, 1);
  const later = await create('c');
  // Exercise the installed SDK's wire format with a local fetch implementation.
  const Stripe = require('stripe');
  const paths = [];
  const transport = Stripe.createFetchHttpClient(async (url, init) => {
    const path = new URL(url).pathname;
    paths.push([init.method, path]);
    if (path === '/v1/account') return Response.json({ id: scope.accountId, object: 'account' });
    assert.equal(path, '/v1/customers');
    const form = new URLSearchParams(init.body);
    const requestId = form.get('metadata[threed_request_id]');
    assert.equal(new Headers(init.headers).get('Idempotency-Key'), 'threed-billing-' + requestId);
    assert.equal(form.get('email'), 'c@example.test');
    return Response.json({
      id: 'cus_transport', object: 'customer', livemode: false,
      metadata: { threed_request_id: requestId, threed_billing_id: String(later.id), threed_user_id: later.userId },
    });
  });
  class LocalStripe extends Stripe {
    constructor(_key, config) { super('fixture', { ...config, httpClient: transport, maxNetworkRetries: 0 }); }
  }
  const sdkService = load('src/libraries/services/billing/stripe-customers.ts', { ...mocks, stripe: LocalStripe });
  assert.equal((await sdkService.createBillingCustomer(viewer, { ...scope, ...later })).customerId, 'cus_transport');
  assert.deepEqual(paths, [['GET','/v1/account'], ['POST','/v1/customers']]);
  assert.equal((await call('GET', 200)).total, 54);
  assert.equal((await pg.query('SELECT count(*) AS n FROM "user"')).rows[0].n, 59);
  await pg.exec("UPDATE \"user\" SET role='admin' WHERE id='root'");
  await call('DELETE', 403, {selection: [{id: 53, userId: 'a'}]});
  await pg.exec(fs.readFileSync('docs/developers/sql/billing-checkout-receipts.sql', 'utf8'));
  await pg.exec(fs.readFileSync('docs/developers/sql/billing-plans.sql', 'utf8'));
  await pg.exec(fs.readFileSync('docs/developers/sql/billing-plans-stripe-ids.sql', 'utf8'));
  await pg.query('INSERT INTO billing_plans VALUES ($1, true, $2, $3)', [scope.accountId, 'price_month', 'garden-monthly']);
  await pg.exec(fs.readFileSync('docs/developers/sql/billing-plans-environment-scope.sql', 'utf8'));
  assert.deepEqual((await pg.query('SELECT * FROM billing_plans')).rows, [
    { live_mode: true, stripe_price_id: 'price_month', stripe_product_id: 'garden-monthly' },
  ]);
  await assert.rejects(customerService.ensureOwnCustomer('disabled', scope));
  const stripe = new Stripe('sk_test_fixture');
  const checkout = load('src/libraries/services/billing/checkout.ts', {
    ...mocks, './stripe-customers': sdkService,
  });
  const ctx = { stripe, scope };
  assert.equal(await checkout.ownCustomer(ctx, 'c'), 'cus_transport');
  assert.notEqual(await checkout.ownCustomer(ctx, 'a'), 'cus_transport');
  const rate = { id: 'price_month', livemode: false, active: true, currency: 'usd', unit_amount: 1200, billing_scheme: 'per_unit',
    recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' }, product: { id: 'garden-monthly', active: true, name: 'Garden' } };
  let openSession;
  let subscribed = false;
  class CheckoutStripe {
    accounts = { retrieve: async () => ({ id: scope.accountId }) };
    prices = { retrieve: async (id) => {
      assert.ok([rate.id, 'price_wrong_product'].includes(id), 'Only approved prices reach Stripe');
      return { ...rate, id };
    } };
    products = { retrieve: async id => { assert.equal(id, 'garden-monthly'); return rate.product; } };
    billingPortal = { sessions: { create: async params => {
      assert.equal(params.customer, 'cus_transport');
      if (!params.flow_data) {
        assert.equal(params.return_url, 'https://fixture.example/dashboard/account');
        return { url: 'https://billing.stripe.test/account' };
      }
      assert.equal(params.flow_data.type, 'subscription_update_confirm');
      assert.equal(params.flow_data.subscription_update_confirm.subscription, 'sub_fixture');
      assert.deepEqual(params.flow_data.subscription_update_confirm.items, [{ id: 'si_fixture', price: rate.id, quantity: 2 }]);
      return { url: 'https://billing.stripe.test/confirm' };
    } } };
    subscriptions = { list: async function*(params) { assert.equal(params.expand, undefined); if (subscribed) yield { id: 'sub_fixture', customer: 'cus_transport', status: 'active', items: { data: [{ id: 'si_fixture', quantity: 2, price: { ...rate, id: 'price_current', product: 'garden-monthly' } }] } }; } };
    checkout = { sessions: {
      list: async function*() { if (openSession) yield openSession; },
      create: async (params, opts) => {
        assert.equal(params.customer, 'cus_transport');
        assert.equal(params.client_reference_id, 'c');
        assert.deepEqual(params.line_items, [{ price: 'price_month', quantity: 1 }]);
        assert.match(params.success_url, /\/plans\?session_id=\{CHECKOUT_SESSION_ID\}$/);
        assert.match(opts.idempotencyKey, /^threed-checkout-/);
        openSession = { ...params, status: 'open', url: 'https://checkout.stripe.test/example' };
        return openSession;
      },
    } };
  }
  const flow = load('src/libraries/services/billing/checkout.ts', { ...mocks, stripe: CheckoutStripe, './stripe-customers': sdkService });
  await pg.query('UPDATE "user" SET role = $1 WHERE id = $2', ['super_admin', 'root']);
  const planService = load('src/libraries/services/billing/plans.ts', {
    ...mocks, stripe: CheckoutStripe,
  });
  const planForm = new FormData();
  Object.entries({ action: 'publishPrice', mode: 'test', accountId: scope.accountId,
    requestId: require('node:crypto').randomUUID(), product: rate.product.id, price: rate.id })
    .forEach(([key, value]) => planForm.set(key, value));
  await planService.changeBillingPlan('root', planForm);
  await planService.changeBillingPlan('root', planForm);
  assert.equal((await flow.currentOffers(await flow.checkoutContext())).length, 1);
  planForm.set('action', 'unpublishPrice');
  await planService.changeBillingPlan('root', planForm);
  process.env.AUTH_URL = 'https://fixture.example';
  const catalogContext = await flow.checkoutContext();
  assert.deepEqual(await flow.currentOffers(catalogContext), []);
  assert.equal(await flow.checkoutURL('c', rate.id, 'test'), '/plans?notice=changed');

  await pg.query('INSERT INTO billing_plans VALUES (false, $1, $2), (false, $3, $4)', [
    rate.id, rate.product.id, 'price_wrong_product', 'prod_other',
  ]);
  assert.deepEqual((await flow.currentOffers(catalogContext)).map(offer => offer.id), [rate.id]);
  assert.equal(await flow.checkoutURL('c', 'price_wrong_product', 'test'), '/plans?notice=changed');
  assert.equal(await flow.checkoutURL('c', 'price_unrelated', 'test'), '/plans?notice=changed');
  assert.equal(await flow.checkoutURL('c', rate.id, 'live'), '/plans?notice=changed');
  assert.equal(await flow.checkoutURL('c', rate.id, 'test'), 'https://checkout.stripe.test/example');
  assert.equal(await flow.checkoutURL('c', rate.id, 'test'), openSession.url);
  subscribed = true;
  const current = await flow.currentSubscription(new CheckoutStripe(), 'cus_transport');
  assert.equal(current.name, 'Garden');
  assert.equal(current.productId, 'garden-monthly');
  assert.deepEqual(current.priceIds, ['price_current']);
  const history = new CheckoutStripe();
  history.subscriptions.list = async function* () {
    for (const status of ['canceled', 'incomplete_expired']) {
      yield {
        customer: 'cus_transport',
        status,
      };
    }
    yield {
      customer: 'cus_other',
      status: 'active',
    };
  };
  assert.equal(await flow.currentSubscription(history, 'cus_transport'), null);
  const previous = history.subscriptions.list;
  history.subscriptions.list = async function* () {
    yield* previous();
    yield* new CheckoutStripe().subscriptions.list({});
  };
  assert.equal((await flow.currentSubscription(history, 'cus_transport')).id, 'sub_fixture');
  assert.equal(await flow.accountPortalURL('c', 'live'), '/dashboard/account?notice=environment-changed');
  assert.equal(await flow.accountPortalURL('no-mapping', 'test'), '/dashboard/account?notice=portal-unavailable');
  assert.equal(await flow.accountPortalURL('c', 'test'), 'https://billing.stripe.test/account');
  assert.equal(await flow.changePlanURL('c', 'price_current', 'test'), '/plans');
  assert.equal(await flow.changePlanURL('c', rate.id, 'live'), '/plans?notice=changed');
  assert.equal(await flow.changePlanURL('c', 'price_unrelated', 'test'), '/plans?notice=changed');
  assert.equal(await flow.changePlanURL('c', rate.id, 'test'), 'https://billing.stripe.test/confirm');
  assert.equal(await flow.checkoutURL('c', rate.id, 'test'), '/plans');
  process.env.STRIPE_TEST_WEBHOOK_SECRET = 'whsec_fixture';
  const webhook = load('src/app/api/billing/webhook/route.ts', {
    ...mocks, '@/libraries/services/billing/stripe-config': config,
  });
  async function notify(owner, type, status, created, secret = 'whsec_fixture') {
    const payload = JSON.stringify({ id: 'evt_fixture', type, created, livemode: false,
      data: { object: { id: 'cs_fixture', customer: 'cus_transport', subscription: 'sub_fixture',
        mode: 'subscription', client_reference_id: owner, payment_status: status } } });
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
    return webhook.POST(new Request('http://localhost/api/billing/webhook', {
      method: 'POST', headers: { 'stripe-signature': signature }, body: payload,
    }));
  }
  assert.equal((await notify('c', 'checkout.session.completed', 'paid', 1, 'wrong')).status, 400);
  await notify('a', 'checkout.session.completed', 'paid', 1);
  assert.equal((await pg.query('select * from billing_checkout_receipts')).rows.length, 0);
  const receipt = { sessionId: 'cs_fixture', customerId: 'cus_transport', subscriptionId: 'sub_fixture' };
  await notify('c', 'checkout.session.completed', 'unpaid', 1);
  assert.equal(await flow.hasPaidCheckoutReceipt(catalogContext, 'c', receipt), false);
  await notify('c', 'checkout.session.async_payment_succeeded', 'paid', 2);
  await notify('c', 'checkout.session.completed', 'unpaid', 1);
  assert.deepEqual((await pg.query('select payment_status from billing_checkout_receipts')).rows, [{ payment_status: 'paid' }]);
  assert.equal(await flow.hasPaidCheckoutReceipt(catalogContext, 'c', receipt), true);
  assert.equal(await flow.hasPaidCheckoutReceipt(catalogContext, 'a', receipt), false);
  const liveContext = { ...catalogContext, scope: { ...catalogContext.scope, liveMode: true } };
  assert.equal(await flow.hasPaidCheckoutReceipt(liveContext, 'c', receipt), false);
  for (const key of Object.keys(receipt)) {
    assert.equal(await flow.hasPaidCheckoutReceipt(catalogContext, 'c', { ...receipt, [key]: 'other' }), false);
  }
  console.log('Passed Billing Admin CRUD and Stripe Customer creation, owner checks, concurrent retries, scope isolation and recovery (mock Stripe, isolated PostgreSQL).');
}

(async () => {
  const pg = new PGlite();
  try { await verify(pg); } finally { await pg.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
