const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const jsx = require('react/jsx-runtime');
function component(file, bindings, env = {}) {
  const exports = {};
  const source = fs.readFileSync(path.join(__dirname, '../../', file), 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
  } });
  vm.runInNewContext(output.outputText, {
    exports,
    process: { env },
    require(key) {
      if (key === 'react/jsx-runtime') return jsx;
      assert(Object.hasOwn(bindings, key), key);
      return bindings[key];
    },
  });
  return exports;
}
const options = component('libraries/services/billing/subscription-options.ts', {});
const benefits = component('libraries/services/billing/plan-benefits.ts', {});
const scope = {
  accountId: 'acct_fixture',
  liveMode: false,
};
const binding = {
  ...scope,
  productId: 'prod_fixture',
  priceId: 'price_month',
  benefits: {
    ownedProjects: 7,
    modelFileBytes: 1024,
    includes: ['Custom branding'],
  },
};
const active = {
  productId: binding.productId,
  liveMode: false,
  priceIds: [binding.priceId],
  status: 'active',
};
const lookup = (sub, rules = [binding], environment = scope) => benefits.subscriptionBenefits(environment, sub, rules);
assert.equal(benefits.subscriptionBenefits(scope, active), null);
assert.equal(lookup(active), binding.benefits);
assert.equal(lookup({ ...active, cancelAtPeriodEnd: true }), binding.benefits);
assert.equal(lookup(active, [binding, binding]), null);
assert.equal(lookup(active, [binding], { ...scope, accountId: 'other' }), null);
assert.equal(lookup(active, [binding], { ...scope, liveMode: true }), null);
assert.equal(lookup({ ...active, liveMode: true }), null);
assert.equal(lookup({ ...active, productId: 'other' }), null);
assert.equal(lookup({ ...active, priceIds: ['archived'] }), null);
assert.equal(lookup({ ...active, priceIds: [binding.priceId, 'additional'] }), null);
assert.equal(lookup(undefined), null);
assert.equal(lookup(null), null);
for (const status of ['trialing', 'past_due', 'unpaid', 'incomplete', 'incomplete_expired', 'canceled', 'paused']) {
  assert.equal(lookup({ ...active, status }), null);
}
const trialBenefits = {
  ownedProjects: 3,
  includes: [],
};
assert.equal(lookup({ ...active, status: 'trialing' }, [{ ...binding, trialBenefits }]), trialBenefits);
assert.equal(lookup(active, [{ ...binding, benefits: { ...trialBenefits, ownedProjects: -1 } }]), null);
for (const [used, remaining, over] of [
  [6, 1, 0],
  [7, 0, 0],
  [8, 0, 1],
]) {
  const result = benefits.projectCapacity(lookup(active), used);
  assert.equal(result.remaining, remaining);
  assert.equal(result.over, over);
}
assert.equal(benefits.projectCapacity(null, 2), null);
assert.equal(benefits.projectCapacity(lookup(active), undefined), null);
const summary = component('components/billing/SubscriptionSummary.tsx', {
  '@/libraries/services/billing/subscription-options': options,
});

const offers = [
  { id: 'price_month', productId: 'prod_fixture', name: 'ThreeD Plus Monthly', interval: 'month', count: 1, amount: 2000 },
  { id: 'price_year', productId: 'prod_fixture', name: 'ThreeD Plus Yearly', interval: 'year', count: 1, amount: 18000 },
];
const source = fs.readFileSync(path.resolve(__dirname, '../../app/plans/page.tsx'), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;

async function show({ billing = {}, query = {}, signedIn = false, stripe = {}, priceOffers = offers, totals, rules } = {}) {
  const stages = [];
  const exports = {};
  const placeholder = () => null;
  const bindings = {
    '@/components/layout/AppPageTitle': { PageHeadingText: ({ children }) => children },
    '@/libraries/services/billing/plan-benefits': {
      compareBenefits: benefits.compareBenefits,
      subscriptionBenefits: (environment, current) => benefits.subscriptionBenefits(environment, current, rules),
      offerBenefits: (environment, product, price) => benefits.offerBenefits(environment, product, price, rules),
    },
    '@/libraries/services/account/usage': { readAccountTotals: totals },
    '@/libraries/services/billing/subscription-options': options,
    '@/components/billing/SubscriptionSummary': summary,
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
      standardsPurchasable: () => true,
      standardsReview: async () => null,
      checkoutContext: async () => ({ stripe, scope: { ...scope, liveMode: true } }),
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
  const env = { THREED_BUILDING_STANDARDS: 'active' };
  const policy = component('libraries/services/billing/module-access.ts', {});
  const access = component('libraries/services/building-standards/access.ts', {
    '../billing/module-access': policy,
  });
  const period = {
    startsAt: 1,
    endsAt: Date.now() + 86400000,
  };
  const facts = {
    module: 'building-standards',
    plan: 'pro',
    current: 'verified',
    historicalAccess: true,
    base: period,
    addon: period,
  };
  const gate = component('libraries/services/building-standards/instance-access.ts', {
    'server-only': {},
    '../billing/module-access': policy,
    './access': access,
    '../billing/standards-access': {
      standardsAccessEvidence: async () => facts,
    },
  }, env);
  let reads = 0;
  const helpFixture = {
    AccountHelp: ({ label, children }) => React.createElement('button', {
      type: 'button',
      'aria-label': label + ' help',
    }, React.createElement('span', { hidden: true }, children)),
  };
  const history = component('app/dashboard/account/ResearchHistory.tsx', {
    './AccountHelp': helpFixture,
    '@/libraries/db/client': { db: {} },
    '@/libraries/services/building-standards/instance-access': gate,
    '@/libraries/services/building-standards/sessions': {
      myResearch: async (_, actor) => {
        assert.equal(actor, 'owner');
        reads++;
        return {
          projects: [
            { id: 7, name: 'Linked garden' },
            { id: 8, name: 'Unlinked garden' },
          ],
          sessions: [{
            id: 1,
            title: 'Saved test session',
            updated: '2027-01-02',
            tags: ['Energy'],
            projects: [7],
            answers: { state: 'Oregon' },
          }],
        };
      },
    },
    '@/libraries/services/building-standards/plans': { steps: [{ key: 'state', title: 'State' }] },
    'next/link': { default: 'a' },
    '@/components/ui/button': { Button: props => props.children },
  });
  const renderHistory = async () => renderToStaticMarkup(await history.ResearchHistory({ actor: 'owner' }));
  assert.match(await renderHistory(), /Test billing preview/);
  assert.match(await renderHistory(), /Building Standards help/);
  assert.match(await renderHistory(), /Optional Modules.*Building Standards.*Full access.*Verified payment/);
  assert.equal(reads, 0);
  env.THREED_RESEARCH_ENFORCEMENT = 'enabled';
  // Exercise the actual server actions with isolated auth, evidence and resource services.
  let actor = 'owner';
  let calls = 0;
  const resource = async (_, user) => {
    assert.equal(user, 'owner');
    calls++;
    return {
      projects: [{ id: 7 }],
      sessions: [],
      revision: 3,
      status: 'ready',
    };
  };
  const bindings = {
    '@/libraries/auth': { auth: async () => ({ user: { id: actor } }) },
    '@/libraries/db/client': { db: {} },
    '@/libraries/services/building-standards/instance-access': gate,
    '@/libraries/services/building-standards/library': { advisorSources: async () => [] },
    '@/libraries/services/building-standards/sessions': {
      myResearch: resource,
      ownsResearchProject: async (_, user, id) => user === 'owner' && id === 7,
      hasLegacyResearch: async (_, user) => user === 'owner',
      saveResearch: resource,
      SessionError: Error,
    },
    '@/libraries/services/building-standards/object-links': {
      changeObjectLink: resource,
      projectObjectLinks: resource,
    },
    '@/libraries/services/threed/design/inspect-saved-design': { inspectSavedDesign: resource },
  };
  const actions = component('app/dashboard/building-standards/actions.ts', bindings);
  const design = component('app/dashboard/projects/[projectId]/research/inspect.ts', bindings);
  const pages = {
    ...bindings,
    'next/navigation': {
      redirect(destination) { throw new Error(destination); },
    },
    './Advisor': { default: 'advisor-fixture' },
    './ProjectResearch': { ProjectResearch: 'project-fixture' },
  };
  const advisor = component('app/dashboard/building-standards/page.tsx', pages).default;
  const project = component('app/dashboard/projects/[projectId]/research/page.tsx', pages).default;
  const openProject = () => project({ params: Promise.resolve({ projectId: '7' }) });
  const pending = {
    id: 1,
    revision: 2,
  };
  const denied = async () => {
    const before = calls;
    const message = actor ? '/dashboard/account#research-history' : '/auth/sign-in';
    await assert.rejects(advisor(), { message });
    await assert.rejects(openProject(), { message });
    assert.equal(await actions.loadResearch(), null);
    assert.equal(await actions.loadSceneResearch(7), null);
    assert.ok((await actions.saveProgress({}, pending)).error);
    assert.ok((await actions.saveProgress({}, null)).error);
    assert.equal((await design.inspect(7, 'window')).status, 'unavailable');
    assert.equal(await design.updateObjectLink({ projectId: 7 }), null);
    assert.equal(calls, before);
  };
  assert.equal((await actions.loadSceneResearch(7)).project.id, 7);
  assert.equal(await actions.researchNavigation(), 'full');
  assert.equal(await actions.researchNavigation(7), 'full');
  assert.equal(await actions.researchNavigation(8), 'none');
  assert.equal((await advisor()).type, 'advisor-fixture');
  assert.equal((await openProject()).props.project.id, 7);
  actor = undefined;
  assert.equal(await actions.researchNavigation(), 'none');
  await denied();
  actor = 'owner';
  facts.addon = { ...period, endsAt: Date.now() };
  assert.equal(await actions.researchNavigation(7), 'read');
  await denied();
  facts.historicalAccess = false;
  assert.equal(await actions.researchNavigation(), 'none');
  env.THREED_RESEARCH_LAUNCH_UTC = '2025-01-01T00:00:00.000Z';
  assert.equal(await actions.researchNavigation(), 'read');
  delete env.THREED_RESEARCH_LAUNCH_UTC;
  await denied();
  const beforeHistory = reads;
  const noAccess = await renderHistory();
  assert.match(noAccess, /No verified paid access/);
  assert.doesNotMatch(noAccess, /Saved test session|Open Advisor/);
  assert.equal(reads, beforeHistory);
  facts.historicalAccess = true;
  facts.addon = period;
  env.THREED_BUILDING_STANDARDS = 'disabled';
  assert.equal(await actions.researchNavigation(), 'none');
  await denied();
  env.THREED_BUILDING_STANDARDS = 'active';
  env.THREED_RESEARCH_ENFORCEMENT = 'invalid';
  await denied();
  env.THREED_RESEARCH_ENFORCEMENT = 'enabled';
  assert.equal((await actions.saveProgress({}, pending)).revision, 3);
  assert.equal(calls, 3);
  console.log('PASS: simulated none, read and full access across Account, Advisor, Project and Scene actions.');
  facts.cancellationScheduled = true;
  assert.match(await renderHistory(), /Cancellation scheduled/);
  assert.match(await renderHistory(), />Saved Research<\/p>/);
  assert.equal(await gate.canUseAdvisor('owner', 'discuss'), true);
  facts.addon = null;
  const expired = await renderHistory();
  assert.match(expired, /Saved Research · Read-only/);
  assert.match(expired, /Energy.*Linked garden.*Oregon/);
  assert.doesNotMatch(expired, /Unlinked garden|Save Progress|Edit Session/);
  assert.match(expired, /Read-only history/);
  assert.match(expired, /Saved test session/);
  assert.match(expired, /Review subscription options/);
  assert.doesNotMatch(expired, /Open Advisor/);
  assert.equal(await gate.canUseAdvisor('owner', 'discuss'), false);
  facts.current = 'unavailable';
  assert.match(await renderHistory(), /could not be verified/);
  facts.current = 'verified';
  facts.cancellationScheduled = false;
  facts.addon = period;
  assert.match(await renderHistory(), /Open Advisor/);
  assert.equal(await gate.canUseAdvisor('owner', 'discuss'), true);
  env.THREED_BUILDING_STANDARDS = 'disabled';
  assert.match(await renderHistory(), /Read-only history/);
  assert.equal(await gate.canUseAdvisor('owner', 'discuss'), false);
  env.THREED_BUILDING_STANDARDS = 'invalid';
  assert.doesNotMatch(await renderHistory(), /Saved test session|Open Advisor/);
  const fail = async () => { throw new Error('Fixture service unavailable'); };
  const projectContext = { from: 'create-project' };
  let usageReads = 0;
  const totals = async id => {
    usageReads++;
    assert.equal(id, 'test-user');
    return { projects: 17 };
  };
  await show({ signedIn: true, totals });
  const publicPlans = await show({ query: projectContext, totals });
  assert.doesNotMatch(publicPlans.html, /name="standards"/);
  const testPlans = await show({
    signedIn: true,
    billing: {
      checkoutContext: async () => ({
        stripe: {},
        scope: {
          ...scope,
          liveMode: false,
        },
      }),
      moduleOffer: async () => ({
        amount: 1000,
        interval: 'month',
      }),
    },
  });
  assert.match(testPlans.html, /name="standards"/);
  let offerReads = 0;
  const unavailable = await show({
    signedIn: true,
    billing: {
      checkoutContext: async () => ({
        stripe: {},
        scope: {
          ...scope,
          liveMode: false,
        },
      }),
      standardsPurchasable: () => false,
      moduleOffer: async () => { offerReads++; },
    },
  });
  assert.equal(offerReads, 0);
  assert.doesNotMatch(unavailable.html, /name="standards"|With add-on|Add Building Standards/);
  assert.match(unavailable.html, /Get Started/);
  assert.doesNotMatch(testPlans.html, /checked=""/);
  assert.match(testPlans.html, /With add-on · \$30 USD \/ month/);
  const subscriberView = async (annual = false, attached = false) => show({
    signedIn: true,
    billing: {
      standardsReview: async () => ({
        name: 'ThreeD Pro',
        amount: annual ? 27000 : 3000,
        extra: annual ? 9000 : 1000,
        interval: annual ? 'year' : 'month',
        token: 'fixture',
        renewal: 1800000000,
      }),
      checkoutContext: async () => ({
        stripe: {},
        scope: {
          ...scope,
          liveMode: false,
        },
      }),
      currentSubscription: async () => ({
        status: 'active',
        name: 'ThreeD Pro',
        hasStandards: attached,
        standardsPriceId: attached ? 'price_addon' : undefined,
        item: attached ? null : { id: 'si_paid' },
        priceIds: attached ? ['price_month', 'price_addon'] : ['price_month'],
      }),
    },
  });
  const existing = await subscriberView();
  assert.match(existing.html, /Add Building Standards/);
  assert.match(existing.html, /name="consent"/);
  assert.match(existing.html, /No prorated charge today/);
  assert.match(existing.html, /40\.00 USD/);
  assert.match((await subscriberView(true)).html, /360\.00 USD/);
  const attached = await subscriberView(false, true);
  assert.match(attached.html, /is on your Test subscription/);
  assert.doesNotMatch(attached.html, /outside the signup catalog/);
  assert.match(attached.html, /Direct plan changes are unavailable/);
  assert.doesNotMatch(attached.html, /name="consent"|Add Building Standards/);
  assert.doesNotMatch(existing.html, /name="standards"/);
  assert.equal(usageReads, 0);
  assert.doesNotMatch(publicPlans.html, /Owned Projects|Review storage/);
  const contextual = await show({ signedIn: true, query: projectContext, totals });
  assert.equal(usageReads, 1);
  assert.match(contextual.html, /Owned Projects · 17/);
  assert.match(contextual.html, /billing=year&amp;from=create-project/);
  assert.match(contextual.html, /dashboard\/account\?collection=projects/);
  assert.match(contextual.html, /\$20\.00.*USD \/ month/);
  const missingUsage = await show({ signedIn: true, query: projectContext, totals: fail });
  assert.match(missingUsage.html, /Project count temporarily unavailable/);
  assert.match(missingUsage.html, /ThreeD Plus Monthly/);
  const missingCatalog = await show({
    signedIn: true,
    query: projectContext,
    totals,
    billing: { currentOffers: fail },
  });
  assert.match(missingCatalog.html, /Owned Projects · 17/);
  assert.match(missingCatalog.html, /from=create-project">Retry Plans/);
  const pricing = component('app/dashboard/pricing/page.tsx', {
    'next/navigation': { redirect: url => { throw Error(url); } },
  });
  assert.throws(pricing.default, /^Error: \/plans$/);
  const legacy = {
    name: 'Legacy annual',
    priceIds: ['price_archived'],
    status: 'active',
    periodEnd: Date.UTC(2027, 1, 2) / 1000,
    cancelAtPeriodEnd: true,
  };
  const archived = await show({
    signedIn: true,
    priceOffers: [],
    billing: { currentSubscription: async () => legacy },
  });
  assert.match(archived.html, /Legacy annual/);
  assert.match(archived.html, /outside the signup catalog/);
  for (const status of ['incomplete', 'unpaid', 'past_due', 'paused']) {
    const restricted = await show({
      signedIn: true,
      billing: {
        currentSubscription: async () => ({
          ...legacy,
          status,
          item: null,
        }),
      },
    });
    assert.match(restricted.html, /Review Billing Options/);
    assert.doesNotMatch(restricted.html, /name="price"/);
  }
  for (const status of ['active', 'trialing']) {
    const eligible = await show({
      signedIn: true,
      billing: {
        currentSubscription: async () => ({
          ...legacy,
          priceIds: ['price_year'],
          item: { id: 'item' },
          status,
        }),
      },
    });
    assert.match(eligible.html, /Review Plan Change/);
    assert.match(eligible.html, /effective date, credits/);
    assert.doesNotMatch(eligible.html, /outside the signup catalog/);
  }
  assert.match(archived.html, /Scheduled end.*Feb 2, 2027/);
  assert.doesNotMatch(archived.html, /name="price"/);
  let subscription = legacy;
  let customer = 'owned';
  let accountRules;
  let storage = {
    knownBytes: '1023',
    unknownSizes: 0,
  };
  const { AccountSubscription } = component('app/dashboard/account/AccountSubscription.tsx', {
    './AccountHelp': helpFixture,
    '@/libraries/services/billing/reports': {
      readOwnedFileStorage: async id => {
        assert.equal(id, 'owner');
        return storage === undefined ? fail() : storage;
      },
    },
    '@/libraries/services/billing/plan-benefits': {
      projectCapacity: benefits.projectCapacity,
      subscriptionBenefits: (environment, current) => benefits.subscriptionBenefits(environment, current, accountRules),
    },
    'next/navigation': {},
    '@/libraries/auth': {},
    '@/components/billing/SubscriptionSummary': summary,
    '@/libraries/services/billing/checkout': {
      checkoutContext: async () => ({ scope }),
      ownCustomer: async (ctx, id) => {
        assert.equal(id, 'owner');
        return customer;
      },
      currentSubscription: async (_, id) => {
        assert.equal(id, 'owned');
        if (subscription === undefined) return fail();
        return subscription;
      },
      logPlansFailure: () => {},
    },
  });
  const account = async (ownedProjects = 6) => renderToStaticMarkup(await AccountSubscription({
    userId: 'owner',
    ownedProjects,
  }));
  assert.match(await account(), /Test subscription.*Legacy annual/);
  assert.match(await account(), /Specific benefits for this subscription are unconfirmed/);
  subscription = {
    ...legacy,
    hasStandards: true,
    item: null,
  };
  const combinedAccount = await account();
  assert.match(combinedAccount, /Subscription help/);
  assert.match(combinedAccount, /Manage Billing in Stripe help/);
  assert.doesNotMatch(combinedAccount, /<p[^>]*>Base Plan benefits|<p[^>]*>Plan comparisons/);
  assert.match(combinedAccount, /Base Plan benefits are unconfirmed.*Building Standards access separately/);
  assert.doesNotMatch(combinedAccount, /Open My Account|Specific benefits for this subscription/);
  subscription = { ...legacy, ...active };
  assert.doesNotMatch(await account(), /remaining|above plan capacity/);
  accountRules = [binding];
  assert.match(await account(), /Current plan benefits.*Custom branding/);
  assert.match(await account(8), /open and recover your saved Projects/);
  assert.match(await account(), /6 of 7 · 1 remaining/);
  assert.match(await account(7), /7 of 7 · 0 remaining/);
  assert.match(await account(8), /8 of 7 · 1 above plan capacity/);
  assert.match(await account(), /1 byte remaining/);
  storage.knownBytes = '1024';
  assert.match(await account(), /0 bytes remaining/);
  storage.knownBytes = '1026';
  assert.match(await account(), /2 bytes above plan capacity/);
  storage.unknownSizes = 1;
  assert.match(await account(), /1 File has an unknown size/);
  assert.doesNotMatch(await account(), /bytes remaining|bytes above plan capacity/);
  storage = undefined;
  assert.match(await account(), /Model File storage is temporarily unavailable/);
  assert.match(await account(), /Manage Billing in Stripe/);
  storage = {
    knownBytes: '9007199254740993',
    unknownSizes: 0,
  };
  accountRules = undefined;
  subscription = {
    ...legacy,
    cancelAtPeriodEnd: false,
    status: 'trialing',
    trialEnd: Date.UTC(2027, 0, 17) / 1000,
  };
  assert.match(await account(), /Trial ends.*Jan 17, 2027/);
  assert.match(await account(), /Manage Billing in Stripe/);
  subscription = {
    ...legacy,
    status: 'past_due',
    cancelAtPeriodEnd: false,
  };
  assert.match(await account(), /past due.*Check your payment/);
  subscription = undefined;
  assert.match(await account(), /temporarily unavailable/);
  assert.match(await account(), /9,007,199,254,740,993 bytes recorded/);
  assert.doesNotMatch(await account(), /bytes remaining|bytes above plan capacity/);
  customer = null;
  assert.match(await account(), /No current subscription/);
  assert.doesNotMatch(await account(), /Manage Billing in Stripe/);

  const guest = await show({ billing: { ownCustomer: fail } });
  assert.match(guest.html, /ThreeD Plus Monthly/);
  assert.match(guest.html, /Save 25%/);
  const differentProducts = await show({
    priceOffers: [
      offers[0],
      {
        ...offers[1],
        productId: 'prod_other',
      },
    ],
  });
  assert.doesNotMatch(differentProducts.html, /Save \d+%/);
  assert.doesNotMatch(guest.html, /Owned Projects ·|Estimate revisions per Project/);
  const mapped = await show({ rules: [{ ...binding, liveMode: true }] });
  assert.match(mapped.html, /Owned Projects · 7/);
  assert.match(mapped.html, /Custom branding/);
  assert.doesNotMatch(mapped.html, /Suggested workflows/);
  const synthetic = {
    ...binding,
    liveMode: true,
    trialBenefits,
  };
  const compare = async (status, price, rules) => show({
    signedIn: true,
    rules,
    billing: {
      currentSubscription: async () => ({
        ...active,
        status,
        liveMode: true,
        priceIds: [price],
        cancelAtPeriodEnd: false,
      }),
    },
  });
  const trial = await compare('trialing', 'price_month', [synthetic]);
  assert.match(trial.html, /Compared with your current trial/);
  assert.match(trial.html, /Owned Projects from 3 to 7/);
  assert.doesNotMatch(trial.html, /Model File storage in bytes from/);
  const larger = {
    ...synthetic,
    priceId: 'price_year',
    benefits: {
      ownedProjects: 20,
      includes: ['Collaboration'],
    },
  };
  const downgrade = await compare('active', 'price_year', [synthetic, larger]);
  assert.match(downgrade.html, /Owned Projects from 20 to 7/);
  assert.match(downgrade.html, /Collaboration is absent/);
  assert.match(downgrade.html, /recovery remain available/);
  for (const status of ['canceled', 'unpaid', 'past_due']) {
    assert.doesNotMatch((await compare(status, 'price_year', [synthetic, larger])).html, /Compared with your current/);
  }
  assert.doesNotMatch((await compare('active', 'price_year', [binding, larger])).html, /Compared with your current/);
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
    billing: { currentSubscription: async () => ({ ...legacy, priceIds: ['price_month'] }), ...billing },
    stripe: { checkout: { sessions: { retrieve: async () => session } } },
  });
  const purchased = await showReceipt(completedSession);
  assert.match(purchased.html, /Checkout complete. Payment status: paid./);
  assert.match(purchased.html, /disabled=""[^>]*>Current Plan/);
  assert.doesNotMatch(purchased.html, /Payment receipt saved/);
  assert.deepEqual(purchased.stages, []);
  const delayed = await showReceipt(completedSession, { currentSubscription: async () => null });
  assert.match(delayed.html, /Waiting for subscription confirmation/);
  assert.match(delayed.html, /Recheck checkout status/);
  assert.doesNotMatch(purchased.html, /Recheck checkout status/);
  assert.match(delayed.html, /billing=year&amp;session_id=cs_fixture#rates/);
  const yearLink = delayed.html.match(/href="([^"]*billing=year[^"]*)"/)[1];
  const yearQuery = new URL(yearLink.replaceAll('&amp;', '&'), 'https://example.invalid').searchParams;
  const switched = await show({
    signedIn: true,
    query: Object.fromEntries(yearQuery),
    stripe: {
      checkout: {
        sessions: {
          retrieve: async id => {
            assert.equal(id, completedSession.id);
            return completedSession;
          },
        },
      },
    },
  });
  assert.match(switched.html, /ThreeD Plus Yearly/);
  assert.match(switched.html, /Confirmation pending/);
  assert.doesNotMatch(switched.html, /name="price"/);
  assert.doesNotMatch(delayed.html, /No current subscription|name="price"/);
  const unrelated = await showReceipt({ ...completedSession, customer: 'cus_other' }, { currentSubscription: async () => null });
  assert.doesNotMatch(unrelated.html, /Waiting for subscription confirmation/);
  assert.doesNotMatch(unrelated.html, /session_id=cs_fixture/);
  assert.doesNotMatch(unrelated.html, /Recheck checkout status/);
  assert.match(unrelated.html, /name="price"/);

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
    totals: async () => null,
    query: {
      session_id: 'cs_fixture',
      billing: 'year',
      from: 'create-project',
    },
    signedIn: true,
    stripe: { checkout: { sessions: { retrieve: fail } } },
  });
  assert.match(receiptUnavailable.html, /Checkout status is temporarily unavailable/);
  const retry = receiptUnavailable.html.match(/<form[^>]*action="\/plans#rates"[^>]*>.*?<\/form>/s)?.[0];
  assert.ok(retry);
  assert.match(retry, /method="get"/);
  assert.match(retry, /Recheck checkout status/);
  assert.match(retry, /name="session_id" value="cs_fixture"/);
  assert.match(retry, /name="billing" value="year"/);
  assert.match(retry, /name="from" value="create-project"/);
  assert.doesNotMatch(retry, /name="price"/);
  assert.match(receiptUnavailable.html, /billing=month&amp;from=create-project&amp;session_id=cs_fixture#rates/);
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
