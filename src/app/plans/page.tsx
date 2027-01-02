import { PageHeadingText } from '@/components/layout/AppPageTitle';
import Link from 'next/link';
import { SubscriptionSummary } from '@/components/billing/SubscriptionSummary';
import { subscriptionOptions } from '@/libraries/services/billing/subscription-options';
import { compareBenefits, offerBenefits, subscriptionBenefits } from '@/libraries/services/billing/plan-benefits';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import { AppHeader } from '@/components/layout/AppHeader';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { Button } from '@/components/ui/button';
import { APP_DEMO_HREF, FIRST_PROJECT_WALKTHROUGH_HREF } from '@/libraries/config/app-links';
import { redirect } from 'next/navigation';
import { auth } from '@/libraries/auth';
import { readAccountTotals } from '@/libraries/services/account/usage';
import { addStandards, standardsReview } from '@/libraries/services/billing/checkout';
import { changePlanURL, checkoutContext, checkoutURL, currentOffers, currentSubscription, hasPaidCheckoutReceipt, logPlansFailure, moduleOffer, ownCustomer, standardsPurchasable } from '@/libraries/services/billing/checkout';

export const dynamic = 'force-dynamic';

async function confirmStandards(form: FormData) {
  'use server';
  const actor = (await auth())?.user?.id;
  if (!actor) redirect('/auth/sign-in?from=plans');
  if (form.get('consent') !== 'yes') redirect('/plans?notice=review-again');
  let confirmed = false;
  try {
    confirmed = await addStandards(actor, String(form.get('quote') ?? ''));
  } catch (error) {
    logPlansFailure('stripe-add-standards', error);
  }
  redirect(confirmed ? '/plans#optional-modules' : '/plans?notice=review-again');
}

async function choose(form: FormData) {
  'use server';
  const user = (await auth())?.user;
  if (!user?.id) redirect('/auth/sign-in?from=plans');
  const changing = form.get('intent') === 'change';
  let url: string;
  try {
    const price = String(form.get('price'));
    const environment = String(form.get('environment'));
    url = await (changing ? changePlanURL(user.id, price, environment)
      : checkoutURL(user.id, price, environment, form.get('standards') === 'yes'));
  } catch (error) {
    logPlansFailure(changing ? 'stripe-plan-change' : 'stripe-checkout', error);
    redirect(changing ? '/plans?notice=change-unavailable' : '/plans?notice=unavailable');
  }
  redirect(url);
}

const tierHighlights = {
  plus: {
    summary: 'For personal projects and hands-on planning.',
    features: ['Draw garden layouts and floor plans in 2D', 'Explore your designs in an interactive 3D Scene', 'Save Projects and pick up where you left off'],
  },
  pro: {
    summary: 'For designers developing and presenting detailed spaces.',
    features: ['Build multi-level architectural designs', 'Furnish Scenes with reusable models and materials', 'Use saved camera views to revisit key viewpoints'],
  },
  ultra: {
    summary: 'For teams exploring complex, interactive Projects.',
    features: ['Share Projects with Contributors and Editors', 'Stage Characters and physics-enabled objects', 'Build and replay multi-step Scenarios'],
  },
};

function highlightsForPlan(name: string) {
  const tier = /^threed (plus|pro|ultra)(?: (?:monthly|yearly|annual|annually))?$/i.exec(name.trim())?.[1]?.toLowerCase();
  return tier === 'plus' || tier === 'pro' || tier === 'ultra' ? tierHighlights[tier] : undefined;
}

function sharedYearlySavings(offers: Awaited<ReturnType<typeof currentOffers>>) {
  const yearlyOffers = offers.filter(rate => rate.interval === 'year');
  if (yearlyOffers.length === 0) return null;
  const savings = new Set<number>();
  for (const yearly of yearlyOffers) {
    const monthly = offers.filter(rate => rate.interval === 'month'
      && yearly.productId && rate.productId === yearly.productId);
    if (yearly.count !== 1 || monthly.length !== 1 || monthly[0].count !== 1 || monthly[0].amount <= 0) return null;
    savings.add(Math.floor((monthly[0].amount * 12 - yearly.amount) * 100 / (monthly[0].amount * 12)));
  }
  const [percentage] = savings;
  return savings.size === 1 && percentage > 0 ? percentage : null;
}

const planCardColors = [
  'border-emerald-500/35 from-emerald-100/90 dark:from-emerald-950/70',
  'border-sky-500/35 from-sky-100/90 dark:from-sky-950/70',
  'border-violet-500/35 from-violet-100/90 dark:from-violet-950/70',
  'border-amber-500/40 from-amber-100/90 dark:from-amber-950/70',
];

const messages: Record<string,string> = {
  'review-again': 'Change not confirmed. Check your subscription and review the latest terms before retrying.',
  'standards-unavailable': 'Building Standards is unavailable for purchase. Review your Base Plan before continuing.',
  'standards-open': 'An earlier checkout includes Building Standards, which is now unavailable. Leave that checkout unpaid and wait for it to expire before starting a new purchase.',
  'change-unavailable': 'This plan change is unavailable.',
  cancelled: 'Checkout cancelled. You can resume checkout by choosing the same rate.',
  open: 'A different selection has an open checkout. Choose the same plan and options to resume it or wait for checkout to expire.',
  changed: 'Pricing has changed. Review the available rates before continuing.',
  unavailable: 'Payment Options are temporarily unavailable. We will turn these features on soon.',
};

export default async function Plans({ searchParams }: { searchParams: Promise<{ notice?: string; session_id?: string; billing?: string; from?: string }> }) {
  const user = (await auth())?.user;
  const query = await searchParams;
  const comparingProjects = Boolean(user?.id && query.from === 'create-project');
  const usageRequest = comparingProjects && user?.id
    ? readAccountTotals(user.id).catch(() => null)
    : null;
  const notice = query.notice && Object.hasOwn(messages, query.notice) ? (
    <p role="status" className="mx-auto w-fit max-w-full rounded-lg border px-4 py-2 text-center text-sm text-red-700 dark:text-red-300">{messages[query.notice]}</p>
  ) : null;
  let content;
  let stage = 'billing-context';
  try {
    const ctx = await checkoutContext();
    stage = 'stripe-prices';
    const offers = await currentOffers(ctx);
    const intervals = [...new Set(offers.map(rate => rate.interval))];
    const selectedInterval = intervals.find(interval => interval === query.billing) ??
      intervals.find(interval => interval === 'month') ?? intervals[0];
    const visibleOffers = offers.filter(rate => rate.interval === selectedInterval);
    const yearlySavings = sharedYearlySavings(offers);
    let customer: string | null = null;
    let subscription: Awaited<ReturnType<typeof currentSubscription>> = null;
    let subscriptionUnavailable = false;
    if (user?.id) {
      try {
        stage = 'billing-customer';
        customer = await ownCustomer(ctx, user.id);
        stage = 'stripe-subscription';
        if (customer) subscription = await currentSubscription(ctx.stripe, customer);
      } catch (error) {
        logPlansFailure(stage, error);
        subscriptionUnavailable = true;
      }
    }
    let receipt;
    let receiptUnavailable = false;
    let awaitingSubscription = false;
    let savedReceipt = false;
    if (customer && user?.id && query.session_id && /^cs_[A-Za-z0-9_]{1,240}$/.test(query.session_id)) {
      try {
        const session = await ctx.stripe.checkout.sessions.retrieve(query.session_id);
        if (session.customer === customer && session.client_reference_id === user.id && session.status === 'complete') {
          awaitingSubscription = !subscription && !subscriptionUnavailable;
          receipt = 'Checkout complete. Payment status: ' + session.payment_status.replaceAll('_', ' ') + '.';
          if (session.payment_status === 'paid' && typeof session.subscription === 'string') {
            savedReceipt = await hasPaidCheckoutReceipt(ctx, user.id, {
              sessionId: session.id,
              customerId: customer,
              subscriptionId: session.subscription,
            }).catch(error => {
              logPlansFailure('billing-checkout-receipt', error);
              return false;
            });
          }
        }
      } catch (error) {
        logPlansFailure('stripe-checkout-receipt', error);
        receiptUnavailable = true;
        receipt = 'Checkout status is temporarily unavailable.';
      }
    }
    const offerIds = offers.map(rate => rate.id);
    const currentBenefits = subscriptionBenefits(ctx.scope, subscription);
    const options = subscriptionOptions(subscription, {
      unavailable: subscriptionUnavailable,
      awaitingConfirmation: awaitingSubscription,
      offerIds,
    });
    const showStandards = !ctx.scope.liveMode && standardsPurchasable();
    const review = showStandards && user?.id && options.action === 'change'
      ? await standardsReview(ctx, user.id).catch(() => null) : null;
    const addons = showStandards && options.action === 'signup'
      ? await Promise.all(visibleOffers.map(rate => moduleOffer(ctx.stripe, ctx.scope, rate).catch(() => null)))
      : [];
    const confirmation = (options.action === 'pending' || receiptUnavailable) && query.session_id
      ? '&session_id=' + encodeURIComponent(query.session_id) : '';
    content = <>
      {intervals.length > 1 && (
        <nav aria-label="Billing interval" className="mx-auto flex w-fit flex-wrap justify-center gap-1 rounded-xl border bg-muted p-1">
          {intervals.map(interval => (
            <Link key={interval} href={`/plans?billing=${interval}${comparingProjects ? '&from=create-project' : ''}${confirmation}#rates`}
              aria-current={interval === selectedInterval ? 'true' : undefined}
              className="rounded-lg px-4 py-2 text-sm font-medium capitalize aria-[current=true]:bg-background aria-[current=true]:shadow-sm">
              {interval === 'year' ? (
                <>Yearly {yearlySavings !== null && <span className="font-semibold text-amber-700 dark:text-amber-300">(Save {yearlySavings}%)</span>}</>
              ) : interval === 'day' ? 'Daily' : interval === 'semi_year' ? 'Semiannual' : interval + 'ly'}
            </Link>
          ))}
        </nav>
      )}
      {notice}
      {receipt && <p role="status">{receipt}{savedReceipt && ' Payment receipt saved.'}</p>}
      {(receiptUnavailable || awaitingSubscription) && query.session_id && (
        <form method="get" action="/plans#rates" className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="session_id" value={query.session_id} />
          {selectedInterval && <input type="hidden" name="billing" value={selectedInterval} />}
          {comparingProjects && <input type="hidden" name="from" value="create-project" />}
          <Button type="submit" variant="outline" className="min-h-11">Recheck checkout status</Button>
          <span className="text-sm">Rechecking does not start another checkout.</span>
        </form>
      )}
      {subscriptionUnavailable && <p role="alert">{messages.unavailable}</p>}
      {awaitingSubscription && <p role="status">Waiting for subscription confirmation. <Link className="underline" href="/dashboard/account">Check My Account</Link> before starting another checkout.</p>}
      {user?.id && !subscriptionUnavailable && !awaitingSubscription && <SubscriptionSummary subscription={subscription} liveMode={ctx.scope.liveMode} offerIds={offerIds} />}
      {subscription?.hasStandards && (
        <p id="optional-modules" role="status" className="rounded-xl border bg-card p-4 text-sm">
          <strong>Building Standards</strong> is on your Test subscription. Paid access requires a verified combined payment.
        </p>
      )}
      {review && !subscription?.hasStandards && (
        <section className="space-y-3 rounded-xl border bg-card p-5 text-sm" aria-labelledby="optional-modules">
          <h2 id="optional-modules" className="font-semibold">Optional Modules</h2>
          <p><strong>Building Standards</strong> · ${(review.extra / 100).toFixed(2)} USD / {review.interval}</p>
          <details className="group">
            <Button asChild variant="success">
              <summary className="cursor-pointer group-open:bg-muted group-open:text-foreground">Review Building Standards</summary>
            </Button>
            <form action={confirmStandards} className="mt-4 space-y-3 border-t pt-4">
              <input type="hidden" name="quote" value={review.token} />
              <p>{review.name} · ${(review.amount / 100).toFixed(2)} + Building Standards · ${(review.extra / 100).toFixed(2)}</p>
              <p className="text-lg font-semibold">Combined subscription · ${((review.amount + review.extra) / 100).toFixed(2)} USD / {review.interval}</p>
              <p>No prorated charge today. The add-on renews with your plan starting {new Date(review.renewal * 1000).toISOString().slice(0, 10)} UTC. Paid access requires a verified combined payment.</p>
              <label className="flex items-start gap-2">
                <input required type="checkbox" name="consent" value="yes" className="mt-1 accent-emerald-600" />
                Add this recurring Module to my existing Test subscription.
              </label>
              <Button type="submit" variant="success">Add Building Standards</Button>
            </form>
          </details>
        </section>
      )}
      {!ctx.scope.liveMode && <p className="text-center text-sm text-amber-600">Test mode · No real charges</p>}
      {!offers.length && <p>There are no plans available for signup.</p>}
      <div className="grid justify-center gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),22rem))]">{visibleOffers.map((rate, index) => {
        const highlights = highlightsForPlan(rate.name);
        const addon = addons[index];
        const benefits = offerBenefits(ctx.scope, rate.productId, rate.id);
        const isCurrent = subscription && subscription.priceIds.includes(rate.id);
        const changes = compareBenefits(currentBenefits, benefits);
        return <article key={rate.id} className={`flex min-w-0 flex-col gap-4 rounded-2xl border border-t-4 bg-card bg-gradient-to-b to-card p-6 shadow-sm ${planCardColors[index % planCardColors.length]}`}>
        <h3 className="text-xl font-semibold tracking-tight">{rate.name}</h3>{(highlights?.summary || rate.description) && <p className="text-sm leading-relaxed text-muted-foreground">{highlights?.summary || rate.description}</p>}
        {benefits && <p className="font-medium">Paid plan benefits</p>}
        {benefits && <ul className="space-y-1 text-sm">
          {benefits.ownedProjects !== undefined && <li>Owned Projects · {benefits.ownedProjects}</li>}
          {benefits.modelFileBytes !== undefined && <li>Model File storage · {benefits.modelFileBytes.toLocaleString('en-US')} bytes</li>}
          {benefits.revisionsPerProject !== undefined && <li>Estimate revisions per Project · {benefits.revisionsPerProject}</li>}
          {benefits.includes.map(feature => <li key={feature}>{feature}</li>)}
        </ul>}
        {changes.length > 0 && <div className="space-y-2 border-t pt-3 text-sm">
          <p className="font-medium">Compared with your current {subscription?.status === 'trialing' ? 'trial' : 'plan'}</p>
          <ul className="list-disc space-y-1 pl-5">{changes.map(change => <li key={change}>{change}</li>)}</ul>
          <p>Check the effective date before confirming. Saved Projects and recovery remain available.</p>
        </div>}
        {!benefits && highlights && <div className="space-y-2 text-sm">
          <p className="font-medium">Suggested workflows</p>
          <p className="text-muted-foreground">These examples describe ways to use ThreeD. Specific plan limits are unconfirmed.</p>
          <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
            {highlights.features.map(feature => <li key={feature}>{feature}</li>)}
          </ul>
        </div>}
        <p className="mt-auto border-t pt-4 text-4xl font-bold tabular-nums">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(rate.amount / 100)} <span className="text-sm font-normal text-muted-foreground">USD / {rate.count === 1 ? rate.interval : rate.count + ' ' + rate.interval + 's'}</span></p>
        {!user?.id && addon && <p className="mb-3 rounded-xl border bg-muted/40 p-3 text-sm">
          Sign in to add Building Standards for ${addon.amount / 100} USD / {addon.interval}.
        </p>}
        {options.action === 'pending' ? (
          <Button type="button" variant="outline" className="min-h-11 w-full rounded-xl" disabled>Confirmation pending</Button>
        ) : options.action === 'unavailable' ? (
          <Button type="button" variant="outline" className="min-h-11 w-full rounded-xl" disabled>Payment Options Unavailable</Button>
        ) : user?.id ? isCurrent ? (
          <Button type="button" variant="outline" className="min-h-11 w-full rounded-xl" disabled>Current Plan</Button>
        ) : options.action === 'manage' ? (
          <Button asChild variant="outline" className="min-h-11 w-full rounded-xl"><Link href="/dashboard/account">Review Billing Options</Link></Button>
        ) : <form action={choose}>
          {addon && <label className="mb-3 flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border bg-muted/40 p-3 text-sm">
            <input type="checkbox" name="standards" value="yes" className="mt-1 size-4 shrink-0 accent-emerald-600" />
            <span className="min-w-0">
              <strong className="block">Add Building Standards</strong>
              Optional · +${addon.amount / 100} USD / {addon.interval}
              <span className="mt-1 block text-muted-foreground">With add-on · ${(rate.amount + addon.amount) / 100} USD / {addon.interval}</span>
            </span>
          </label>}
          {subscription && <input type="hidden" name="intent" value="change" />}
          <input type="hidden" name="price" value={rate.id}/><input type="hidden" name="environment" value={ctx.scope.liveMode ? 'live' : 'test'}/>
          <Button type="submit" variant="success" className="min-h-11 w-full rounded-xl" disabled={!!subscription && !subscription.item}>{subscription ? 'Review Plan Change' : 'Get Started'} <ArrowRight aria-hidden="true" /></Button>
        </form> : <Button asChild variant="success" className="min-h-11 w-full rounded-xl"><Link href="/auth/sign-in?from=plans">Get Started <ArrowRight aria-hidden="true" /></Link></Button>}
      </article>; })}</div>
    </>;
  } catch (error) {
    logPlansFailure(stage, error);
    content = <div className="mx-auto max-w-xl space-y-3 rounded-xl border bg-card p-5 text-center">
      {notice}
      <p role="alert">Plan details are temporarily unavailable. Please try again.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild variant="outline"><Link href={comparingProjects ? '/plans?from=create-project' : '/plans'}>Retry Plans</Link></Button>
        <Button asChild variant="outline"><Link href={FIRST_PROJECT_WALKTHROUGH_HREF}>Watch the First Project Video</Link></Button>
      </div>
    </div>;
  }
  const usage = await usageRequest;
  return (
    <div className="threed-presentation flex min-h-dvh flex-col">
      <AppHeader surface="dashboard" />
      <main className="flex-1">
        <section id="rates" aria-labelledby="rates-title" className="mx-auto max-w-7xl scroll-mt-20 space-y-6 px-6 py-12 sm:py-16">
          <div className="space-y-3 text-center">
            <h1 id="rates-title" className="text-4xl font-bold tracking-tight sm:text-6xl"><PageHeadingText>Plans + Pricing</PageHeadingText></h1>
          </div>
          {!user?.id && <p className="mx-auto max-w-lg text-center text-muted-foreground">Bring your garden or home design from a 2D plan into an interactive 3D Scene. Choose a subscription to get started.</p>}
          {comparingProjects && <section aria-label="Project usage" className="mx-auto max-w-2xl space-y-2 rounded-xl border bg-card p-4 text-sm">
            <h2 className="font-semibold">{usage ? `Owned Projects · ${usage.projects.toLocaleString('en-US')}` : 'Project count temporarily unavailable'}</h2>
            <p>Shared Projects are excluded. You can return to the original tab to continue creating your Project without changing plans.</p>
            <div className="flex flex-wrap gap-x-5 underline">
              <Link className="py-3" href="/dashboard/account?collection=projects">Review owned Projects</Link>
              <Link className="py-3" href="/dashboard/billing#files">Review storage</Link>
            </div>
          </section>}
          {content}
        </section>
        <section aria-labelledby="checkout-questions" className="mx-auto max-w-3xl space-y-4 px-6 pb-12">
          <h2 id="checkout-questions" className="text-2xl font-bold tracking-tight">Before you subscribe</h2>
          <details className="rounded-xl border bg-card p-4">
            <summary className="cursor-pointer font-medium">How will I be billed?</summary>
            <p className="mt-3 text-sm text-muted-foreground">Each card shows the amount charged per billing period in USD. Review your order in Stripe Checkout before paying.</p>
          </details>
          <details className="rounded-xl border bg-card p-4">
            <summary className="cursor-pointer font-medium">Where can I see my subscription?</summary>
            <p className="mt-3 text-sm text-muted-foreground">After checkout, ThreeD brings you back here to see your payment status and subscription.</p>
          </details>
        </section>
        <section aria-labelledby="demo-title" className="threed-presentation-surface threed-presentation-featured border-b">
          <div className="mx-auto grid max-w-7xl items-center gap-8 px-6 py-10 lg:grid-cols-2 lg:gap-14 lg:py-14">
            <div>
              <h2 id="demo-title" className="text-4xl font-bold tracking-tight sm:text-5xl">See ThreeD in action</h2>
              <p className="mt-4 max-w-xl text-lg leading-relaxed text-foreground/85">
                Draw a garden or home in 2D, then step inside its 3D Scene. Explore the Inglenook design to see how a floor plan becomes a space you can walk through.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">

                <Button asChild variant="outline" className="min-h-12 rounded-xl px-5"><Link href={APP_DEMO_HREF}>Explore the demo</Link></Button>
              </div>
            </div>
            <figure className="overflow-hidden rounded-2xl border bg-card shadow-sm">
              <div className="relative aspect-[16/8]">
                <Image src="/home/showcase/inglenook-project-20.webp" alt="Inglenook home design in the ThreeD workspace"
                  fill sizes="(min-width: 1024px) 48vw, 100vw" className="object-cover" />
              </div>
              <figcaption className="border-t px-4 py-2 text-sm text-muted-foreground">Inglenook Home Design · Public Project</figcaption>
            </figure>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
