import { PageHeadingText } from '@/components/layout/AppPageTitle';
import Link from 'next/link';
import { Suspense } from 'react';
import { AccountSubscription } from './AccountSubscription';
import { ResearchHistory } from './ResearchHistory';
import { notFound, redirect } from 'next/navigation';
import { canManageAppSettings } from '@/libraries/config/user-roles';
import { auth } from '@/libraries/auth';
import { accountCollections, readAccountUsage, type AccountCollection } from '@/libraries/services/account/usage';

export const dynamic = 'force-dynamic';

const collectionColors = [
  'border-emerald-500/35 from-emerald-100/90 dark:from-emerald-950/70',
  'border-sky-500/35 from-sky-100/90 dark:from-sky-950/70',
  'border-violet-500/35 from-violet-100/90 dark:from-violet-950/70',
  'border-amber-500/40 from-amber-100/90 dark:from-amber-950/70',
  'border-rose-500/35 from-rose-100/90 dark:from-rose-950/70',
];

type SearchParams = Promise<{ collection?: string | string[]; before?: string | string[]; notice?: string }>;

export default async function AccountPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await auth();
  if (!session?.user?.id) redirect('/auth/sign-in');
  const { collection = 'projects', before, notice } = await searchParams;
  if (typeof collection !== 'string' || !Object.hasOwn(accountCollections, collection)) notFound();
  if (before !== undefined && (typeof before !== 'string' || !/^[1-9]\d{0,9}$/.test(before) || Number(before) > 2147483647)) notFound();

  const selected = collection as AccountCollection;
  const usage = await readAccountUsage(session.user.id, selected, before ? Number(before) : undefined);
  if (!usage) notFound();
  const selectedIndex = Object.keys(accountCollections).indexOf(selected);
  const listUrl = `/dashboard/account?collection=${selected}`;

  return (
    <main className="mx-auto max-w-screen-2xl space-y-6 px-4 py-6 sm:px-8">
      <header className="threed-presentation-surface threed-presentation-featured flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-4 py-3">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h1 className="text-3xl font-bold tracking-tight"><PageHeadingText>My Account</PageHeadingText></h1>
          <p className="mt-1 text-sm text-muted-foreground">{session.user.email}</p>
        </div>
        {canManageAppSettings(session.user.role) && (
          <Link className="rounded-xl border bg-card px-4 py-2 text-sm font-medium hover:bg-muted" href="/admin/settings#workspace-theme">
            Personal Preferences
          </Link>
        )}
      </header>
      {notice === 'environment-changed' && <p role="alert">The billing environment changed. Review your subscription before continuing.</p>}
      {notice === 'portal-unavailable' && <p role="alert">The billing portal is temporarily unavailable. Please try again later.</p>}
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] xl:gap-8">
        <div className="min-w-0 space-y-5 [overflow-wrap:anywhere]">
          <section aria-labelledby="billing" className="space-y-3">
            <h2 id="billing" className="font-semibold">Subscription and Billing</h2>
            <div className="space-y-3 rounded-xl border border-t-4 border-t-sky-600/60 bg-card bg-gradient-to-b from-sky-500/10 to-card p-4">
              <Suspense fallback={<p role="status">Checking subscription…</p>}>
                <AccountSubscription userId={session.user.id} ownedProjects={usage.totals.projects} />
              </Suspense>
              <nav aria-label="Account actions" className="flex flex-wrap gap-2">
                <Link href="/plans" className="rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800">Plans and Subscription</Link>
                <Link href="/dashboard/billing" className="rounded-xl border bg-card px-3 py-2 text-sm font-medium hover:bg-muted">Billing Reports</Link>
                <Link href="/dashboard/billing#files" className="rounded-xl border bg-card px-3 py-2 text-sm font-medium hover:bg-muted">Review Storage</Link>
              </nav>
            </div>
          </section>
          <Suspense fallback={null}>
            <ResearchHistory actor={session.user.id} />
          </Suspense>
        </div>
        <div className="min-w-0 space-y-5">
          <section aria-labelledby="saved-work" className="space-y-3">
            <h2 id="saved-work" className="font-semibold">My Saved Work</h2>
            <nav aria-label="Saved work collections" className="grid auto-rows-fr grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-3 xl:grid-cols-5">
              {Object.entries(accountCollections).map(([key, label], index) => (
                <Link key={key} href={`/dashboard/account?collection=${key}`} aria-current={selected === key ? 'page' : undefined}
                  className={`flex min-w-0 flex-col gap-2 rounded-xl border border-t-4 bg-card bg-gradient-to-b to-card p-3 transition-shadow hover:shadow-md aria-[current=page]:ring-2 aria-[current=page]:ring-primary ${collectionColors[index % collectionColors.length]}`}>
                  <span className="block text-sm [overflow-wrap:anywhere]">{key === 'results' ? 'Results' : label}</span>
                  <strong className="mt-auto text-3xl font-bold tabular-nums">{usage.totals[key as AccountCollection]}</strong>
                </Link>
              ))}
            </nav>
          </section>
          <section aria-labelledby="collection" className={`rounded-xl border border-t-4 bg-card bg-gradient-to-b to-card ${collectionColors[selectedIndex % collectionColors.length]}`}>
            <h2 id="collection" className="border-b px-4 py-3 font-semibold">{accountCollections[selected]}</h2>
            {usage.rows.length ? (
              <ul className="divide-y">
                {usage.rows.map(row => <li key={row.id}><Link className="block break-words px-4 py-3 text-sm underline-offset-4 hover:underline" href={row.href}>{row.name}</Link></li>)}
              </ul>
            ) : <p className="p-4 text-sm text-muted-foreground">{before ? 'No older records.' : `You have no saved ${accountCollections[selected]}.`}</p>}
            {(before || usage.next) && (
              <nav aria-label="Record pages" className="flex flex-wrap gap-5 border-t px-4 py-3 text-sm underline">
                {before && <Link href={listUrl}>Newest Records</Link>}
                {usage.next && <Link href={`${listUrl}&before=${usage.next}`}>Older Records</Link>}
              </nav>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
