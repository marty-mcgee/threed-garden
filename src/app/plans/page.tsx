import Link from 'next/link';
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

const messages: Record<string,string> = {
  cancelled: 'Checkout cancelled. You can resume checkout by choosing the same rate.',
  open: 'Another rate already has an open checkout. Resume that rate or wait for checkout to expire.',
  changed: 'Pricing has changed. Review the available rates before continuing.',
  unavailable: 'Checkout is temporarily unavailable. Please try again.',
};

export default async function Plans({ searchParams }: { searchParams: Promise<{ notice?: string; session_id?: string }> }) {
  const user = (await auth())?.user;
  const query = await searchParams;
  let content;
  try {
    const ctx = await checkoutContext();
    const offers = await currentOffers(ctx);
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
      {!offers.length && <p>There are no plans available for signup.</p>}
      <div className="grid gap-4 sm:grid-cols-2">{offers.map(rate => <article key={rate.id} className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-semibold">{rate.name}</h2>{rate.description && <p>{rate.description}</p>}
        <p className="font-medium">{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(rate.amount / 100)} / {rate.count === 1 ? rate.interval : rate.count + ' ' + rate.interval + 's'}</p>
        {user?.id ? !subscription && <form action={choose}>
          <input type="hidden" name="price" value={rate.id}/><input type="hidden" name="environment" value={ctx.scope.liveMode ? 'live' : 'test'}/>
          <button className="rounded-md bg-primary px-4 py-2 text-primary-foreground">Choose plan</button>
        </form> : <Link href="/auth/sign-in?from=plans" className="underline">Sign in to choose a plan</Link>}
      </article>)}</div>
    </>;
  } catch {
    content = <p role="alert">Plan details are temporarily unavailable. Please try again.</p>;
  }
  return <main className="mx-auto max-w-4xl space-y-5 px-4 py-8">
    <Link href={user?.id ? '/dashboard/account' : '/'} className="text-sm underline">{user?.id ? 'My account' : 'ThreeD Garden'}</Link>
    <h1 className="text-3xl font-semibold">Plans and pricing</h1>
    {query.notice && Object.hasOwn(messages, query.notice) && <p role="status">{messages[query.notice]}</p>}
    {content}
  </main>;
}
