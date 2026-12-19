const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const jsx = require('react/jsx-runtime');

const offers = [
  { id: 'price_month', name: 'ThreeD Plus Monthly', interval: 'month', count: 1, amount: 2000 },
  { id: 'price_year', name: 'ThreeD Plus Yearly', interval: 'year', count: 1, amount: 18000 },
];
const source = fs.readFileSync(path.resolve(__dirname, '../../app/plans/page.tsx'), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;

async function show({ billing = {}, query = {}, signedIn = false, stripe = {}, priceOffers = offers } = {}) {
  const stages = [];
  const exports = {};
  const placeholder = () => null;
  const bindings = {
    'next/link': { default: props => React.createElement('a', props) },
    'next/image': { default: placeholder },
    'next/navigation': {},
    'lucide-react': { ArrowRight: placeholder },
    'react/jsx-runtime': jsx,
    '@/components/layout/AppHeader': { AppHeader: placeholder },
    '@/components/layout/PublicFooter': { PublicFooter: placeholder },
    '@/components/ui/button': { Button: ({ asChild, ...props }) => asChild ? props.children : React.createElement('button', props) },
    '@/libraries/config/app-links': { APP_DEMO_HREF: '/demo', FIRST_PROJECT_WALKTHROUGH_HREF: '/learn/first-project#walkthrough' },
    '@/libraries/auth': { auth: async () => signedIn ? { user: { id: 'test-user' } } : null },
    '@/libraries/services/billing/checkout': {
      checkoutContext: async () => ({ stripe, scope: { liveMode: true } }),
      ownCustomer: async () => 'cus_example',
      currentOffers: async () => priceOffers,
      currentSubscription: async () => null,
      hasPaidCheckoutReceipt: async () => false,
      logPlansFailure: stage => stages.push(stage),
      ...billing,
    },
  };
  vm.runInNewContext(js, {
    exports,
    require(key) {
      assert.ok(Object.hasOwn(bindings, key), `Missing test stub for ${key}`);
      return bindings[key];
    },
  });
  const html = renderToStaticMarkup(await exports.default({ searchParams: Promise.resolve(query) }));
  return { html, stages };
}

async function main() {
  const fail = async () => { throw new Error('Fixture service unavailable'); };

  const guest = await show({ billing: { ownCustomer: fail } });
  assert.match(guest.html, /ThreeD Plus Monthly/);
  assert.match(guest.html, /Save 25%/);
  assert.deepEqual(guest.stages, []);

  const customerUnavailable = await show({ billing: { ownCustomer: fail }, signedIn: true });
  assert.match(customerUnavailable.html, /ThreeD Plus Monthly/);
  assert.match(customerUnavailable.html, /disabled=""[^>]*>Payment Options Unavailable/);
  assert.doesNotMatch(customerUnavailable.html, /name="price"/);
  assert.deepEqual(customerUnavailable.stages, ['billing-customer']);

  const subscriptionUnavailable = await show({ billing: { currentSubscription: fail }, signedIn: true });
  assert.match(subscriptionUnavailable.html, /ThreeD Plus Monthly/);
  assert.match(subscriptionUnavailable.html, /disabled=""[^>]*>Payment Options Unavailable/);
  assert.doesNotMatch(subscriptionUnavailable.html, /name="price"/);
  assert.deepEqual(subscriptionUnavailable.stages, ['stripe-subscription']);

  const completedSession = { id: 'cs_fixture', customer: 'cus_example', client_reference_id: 'test-user',
    status: 'complete', payment_status: 'paid', subscription: 'sub_fixture' };
  const showReceipt = (session, billing = {}) => show({
    query: { session_id: 'cs_fixture' },
    signedIn: true,
    billing: { currentSubscription: async () => ({ priceIds: ['price_month'] }), ...billing },
    stripe: { checkout: { sessions: { retrieve: async () => session } } },
  });
  const purchased = await showReceipt(completedSession);
  assert.match(purchased.html, /Checkout complete. Payment status: paid./);
  assert.match(purchased.html, /disabled=""[^>]*>Current Plan/);
  assert.doesNotMatch(purchased.html, /Payment receipt saved/);
  assert.deepEqual(purchased.stages, []);

  let checks = 0;
  const saved = await showReceipt(completedSession, { hasPaidCheckoutReceipt: async (context, userId, reference) => {
    checks += 1;
    assert.equal(context.scope.liveMode, true);
    assert.equal(userId, 'test-user');
    assert.deepEqual({ ...reference }, { sessionId: 'cs_fixture', customerId: 'cus_example', subscriptionId: 'sub_fixture' });
    return true;
  } });
  assert.equal(checks, 1);
  assert.match(saved.html, /Payment status: paid. Payment receipt saved./);

  const missingReceipt = await showReceipt(completedSession, { hasPaidCheckoutReceipt: fail });
  assert.match(missingReceipt.html, /Payment status: paid./);
  assert.doesNotMatch(missingReceipt.html, /Payment receipt saved/);
  assert.deepEqual(missingReceipt.stages, ['billing-checkout-receipt']);

  for (const overrides of [{ customer: 'cus_other' }, { client_reference_id: 'other-user' }, { status: 'open' }]) {
    const unconfirmed = await showReceipt({ ...completedSession, ...overrides }, {
      hasPaidCheckoutReceipt: async () => { checks += 1; return true; },
    });
    assert.doesNotMatch(unconfirmed.html, /Checkout complete|Payment status:|Payment receipt saved/);
  }

  assert.equal(checks, 1);

  const receiptUnavailable = await show({
    query: { session_id: 'cs_fixture' },
    signedIn: true,
    stripe: { checkout: { sessions: { retrieve: fail } } },
  });
  assert.match(receiptUnavailable.html, /Checkout status is temporarily unavailable/);
  assert.match(receiptUnavailable.html, /name="price"/);
  assert.deepEqual(receiptUnavailable.stages, ['stripe-checkout-receipt']);

  const catalogUnavailable = await show({ billing: { currentOffers: fail } });
  assert.match(catalogUnavailable.html, /Plan details are temporarily unavailable/);
  assert.match(catalogUnavailable.html, /Retry Plans/);
  assert.doesNotMatch(catalogUnavailable.html, /name="price"|ThreeD Plus Monthly/);
  assert.deepEqual(catalogUnavailable.stages, ['stripe-prices']);

  const unmatched = await show({
    priceOffers: [...offers, { id: 'price_other', name: 'Unmatched Yearly', interval: 'year', count: 1, amount: 12000 }],
  });
  assert.doesNotMatch(unmatched.html, /Save \d+%/);
  console.log('PASS: Plans preserves prices on lookup failures, derives annual savings, and shows Checkout confirmation for the matching owner and completed session.');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
