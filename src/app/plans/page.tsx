import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import { AppHeader } from '@/components/layout/AppHeader';
import { Button } from '@/components/ui/button';
import { APP_DEMO_HREF } from '@/libraries/config/app-links';
import { redirect } from 'next/navigation';
import { auth } from '@/libraries/auth';
import { checkoutContext, checkoutURL, currentOffers, currentSubscription, ownCustomer } from '@/libraries/services/billing/checkout';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Plans and pricing | ThreeD Garden' };

async function choose(form: FormData) {
  'use server';
  const user = (await auth())?.user;
  if (!user?.id) redirect('/auth/sign-in?from=plans');
  let url: string;
  try {
    url = await checkoutURL(user.id, String(form.get('price')), String(form.get('environment')));
  } catch {
    redirect('/plans?notice=unavailable');
  }
  redirect(url);
}

const planCardColors = [
  'border-emerald-500/35 from-emerald-100/90 dark:from-emerald-950/70',
  'border-sky-500/35 from-sky-100/90 dark:from-sky-950/70',
  'border-violet-500/35 from-violet-100/90 dark:from-violet-950/70',
  'border-amber-500/40 from-amber-100/90 dark:from-amber-950/70',
];

const messages: Record<string,string> = {
  cancelled: 'Checkout cancelled. You can resume checkout by choosing the same rate.',
  open: 'Another rate already has an open checkout. Resume that rate or wait for checkout to expire.',
  changed: 'Pricing has changed. Review the available rates before continuing.',
  unavailable: 'Checkout is temporarily unavailable. Please try again.',
};

export default async function Plans({ searchParams }: { searchParams: Promise<{ notice?: string; session_id?: string; billing?: string }> }) {
  const user = (await auth())?.user;
  const query = await searchParams;
  let content;
  try {
    const ctx = await checkoutContext();
    const offers = await currentOffers(ctx);
    const intervals = [...new Set(offers.map(rate => rate.interval))];
    const selectedInterval = intervals.find(interval => interval === query.billing) ??
      intervals.find(interval => interval === 'month') ?? intervals[0];
    const visibleOffers = offers.filter(rate => rate.interval === selectedInterval);
    const customer = user?.id && await ownCustomer(ctx, user.id);
    const subscription = customer && await currentSubscription(ctx.stripe, customer);
    let receipt;
    if (customer && query.session_id && /^cs_[A-Za-z0-9_]{1,240}$/.test(query.session_id)) {
      const session = await ctx.stripe.checkout.sessions.retrieve(query.session_id);
      if (session.customer === customer && session.client_reference_id === user?.id && session.status === 'complete')
        receipt = 'Checkout complete. Payment status: ' + session.payment_status.replaceAll('_', ' ') + '.';
    }
    content = <>
      {!ctx.scope.liveMode && <p className="text-sm text-amber-600">Test mode · No real charges</p>}
      {receipt && <p role="status">{receipt}</p>}
      {subscription && <p className="rounded-lg border p-4">Your subscription · {subscription.name} · {subscription.status}</p>}
      {intervals.length > 1 && (
        <nav aria-label="Billing interval" className="mx-auto flex w-fit flex-wrap justify-center gap-1 rounded-xl border bg-muted p-1">
          {intervals.map(interval => (
            <Link key={interval} href={`/plans?billing=${interval}#rates`}
              aria-current={interval === selectedInterval ? 'true' : undefined}
              className="rounded-lg px-4 py-2 text-sm font-medium capitalize aria-[current=true]:bg-background aria-[current=true]:shadow-sm">
              {interval === 'day' ? 'Daily' : interval === 'semi_year' ? 'Semiannual' : interval + 'ly'}
            </Link>
          ))}
        </nav>
      )}
      {!offers.length && <p>There are no plans available for signup.</p>}
      <div className="grid justify-center gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),22rem))]">{visibleOffers.map((rate, index) => <article key={rate.id} className={`flex min-w-0 flex-col gap-4 rounded-2xl border border-t-4 bg-card bg-gradient-to-b to-card p-6 shadow-sm ${planCardColors[index % planCardColors.length]}`}>
        <h3 className="text-xl font-semibold tracking-tight">{rate.name}</h3>{rate.description && <p className="text-sm leading-relaxed text-muted-foreground">{rate.description}</p>}
        <p className="mt-auto border-t pt-4 text-4xl font-bold tabular-nums">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(rate.amount / 100)} <span className="text-sm font-normal text-muted-foreground">USD / {rate.count === 1 ? rate.interval : rate.count + ' ' + rate.interval + 's'}</span></p>
        {user?.id ? !subscription && <form action={choose}>
          <input type="hidden" name="price" value={rate.id}/><input type="hidden" name="environment" value={ctx.scope.liveMode ? 'live' : 'test'}/>
          <Button type="submit" variant="success" className="min-h-11 w-full rounded-xl">Choose plan <ArrowRight aria-hidden="true" /></Button>
        </form> : <Button asChild variant="success" className="min-h-11 w-full rounded-xl"><Link href="/auth/sign-in?from=plans">Sign in to choose a plan <ArrowRight aria-hidden="true" /></Link></Button>}
      </article>)}</div>
    </>;
  } catch {
    content = <p role="alert">Plan details are temporarily unavailable. Please try again.</p>;
  }
  return (
    <div className="threed-presentation min-h-screen">
      <AppHeader surface="dashboard" />
      <main>
        <section id="rates" aria-labelledby="rates-title" className="mx-auto max-w-7xl scroll-mt-20 space-y-6 px-6 py-12 sm:py-16">
          <div className="space-y-3 text-center">
            <h1 id="rates-title" className="text-4xl font-bold tracking-tight sm:text-6xl">Plans and pricing</h1>
            {user?.id && <Link href="/dashboard/account" className="text-sm font-medium underline underline-offset-4">My account</Link>}
          </div>
          {!user?.id && <p className="mx-auto max-w-lg text-center text-muted-foreground">Bring your garden or home design from a 2D plan into an interactive 3D Scene. Choose a subscription to get started.</p>}
          {query.notice && Object.hasOwn(messages, query.notice) && <p role="status" className="rounded-lg border p-3">{messages[query.notice]}</p>}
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
    </div>
  );
}
