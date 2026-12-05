import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@/libraries/auth';
import { accountCollections, readAccountUsage, type AccountCollection } from '@/libraries/services/account/usage';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My account | ThreeD Garden' };

type SearchParams = Promise<{ collection?: string | string[]; before?: string | string[] }>;

export default async function AccountPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await auth();
  if (!session?.user?.id) redirect('/auth/sign-in');
  const { collection = 'projects', before } = await searchParams;
  if (typeof collection !== 'string' || !Object.hasOwn(accountCollections, collection)) notFound();
  if (before !== undefined && (typeof before !== 'string' || !/^[1-9]\d{0,9}$/.test(before) || Number(before) > 2147483647)) notFound();

  const selected = collection as AccountCollection;
  const usage = await readAccountUsage(session.user.id, selected, before ? Number(before) : undefined);
  if (!usage) notFound();
  const listUrl = `/dashboard/account?collection=${selected}`;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">My account</h1>
          <p className="mt-1 text-sm text-muted-foreground">{session.user.email}</p>
        </div>
        <Link className="rounded-md border px-4 py-2 text-sm font-medium hover:bg-muted" href="/admin/settings#workspace-theme">
          Personal preferences
        </Link>
      </header>
      <Link href="/plans" className="mr-5 inline-block text-sm font-medium underline">Plans and subscription</Link>
      <Link href="/dashboard/billing" className="inline-block text-sm font-medium underline">Billing reports</Link>
      <section aria-labelledby="saved-work" className="space-y-3">
        <h2 id="saved-work" className="font-semibold">My saved work</h2>
        <nav aria-label="Saved work collections" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {Object.entries(accountCollections).map(([key, label]) => (
            <Link key={key} href={`/dashboard/account?collection=${key}`} aria-current={selected === key ? 'page' : undefined}
              className="rounded-lg border p-3 hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-muted">
              <span className="block text-sm">{label}</span>
              <strong className="text-2xl tabular-nums">{usage.totals[key as AccountCollection]}</strong>
            </Link>
          ))}
        </nav>
      </section>
      <section aria-labelledby="collection" className="rounded-lg border bg-card">
        <h2 id="collection" className="border-b px-4 py-3 font-semibold">{accountCollections[selected]}</h2>
        {usage.rows.length ? (
          <ul className="divide-y">
            {usage.rows.map(row => <li key={row.id}><Link className="block break-words px-4 py-3 text-sm underline-offset-4 hover:underline" href={row.href}>{row.name}</Link></li>)}
          </ul>
        ) : <p className="p-4 text-sm text-muted-foreground">{before ? 'No older records.' : `You have no saved ${accountCollections[selected]}.`}</p>}
        {(before || usage.next) && (
          <nav aria-label="Record pages" className="flex gap-5 border-t px-4 py-3 text-sm underline">
            {before && <Link href={listUrl}>Newest records</Link>}
            {usage.next && <Link href={`${listUrl}&before=${usage.next}`}>Older records</Link>}
          </nav>
        )}
      </section>
    </main>
  );
}
