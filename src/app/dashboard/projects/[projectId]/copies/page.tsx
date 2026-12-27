import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { and, desc, eq, lt } from 'drizzle-orm';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { User } from '@/libraries/schema/auth';
import { project } from '@/libraries/schema/project';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Project copies | ThreeD Garden' };

const fields = {
  id: project.id,
  name: project.name,
  createdAt: project.createdAt,
  updatedAt: project.updatedAt,
};

function projectNumber(value: string) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,9}$/.test(value) || Number(value) > 2147483647) notFound();
  return Number(value);
}

export default async function ProjectCopies({ params, searchParams }: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ before?: string }>;
}) {
  const viewer = (await auth())?.user?.id;
  if (!viewer) redirect('/auth/sign-in');
  const id = projectNumber((await params).projectId);
  const cursor = (await searchParams).before;
  const before = cursor === undefined ? undefined : projectNumber(cursor);
  const owned = and(eq(project.userId, viewer), eq(project.isActive, true));
  const [current] = await db.select({
    ...fields,
    source: project.sourceProjectId,
  }).from(project).innerJoin(User, eq(User.id, project.userId))
    .where(and(owned, eq(project.id, id), eq(User.isActive, true), eq(User.isDeleted, false)));
  if (!current) notFound();
  const [source] = current.source ? await db.select(fields).from(project)
    .where(and(owned, eq(project.id, current.source))) : [];
  const copies = await db.select(fields).from(project)
    .where(and(owned, eq(project.sourceProjectId, id), before ? lt(project.id, before) : undefined))
    .orderBy(desc(project.id)).limit(21);

  function card(item: (typeof copies)[number]) {
    return <article className="space-y-2 rounded-xl border bg-card p-4">
      <h3 className="break-words font-semibold">{item.name} · #{item.id}</h3>
      <p className="text-sm text-muted-foreground">
        {item.createdAt && <>Created {item.createdAt.toLocaleString('en-US', { timeZone: 'UTC' })} UTC </>}
        {item.updatedAt && <>· Updated {item.updatedAt.toLocaleString('en-US', { timeZone: 'UTC' })} UTC</>}
      </p>
      <div className="flex flex-wrap gap-x-5 text-sm underline">
        <Link className="py-3" href={`/dashboard/scene?projectId=${item.id}`}>Open Project</Link>
        <Link className="py-3" href={`/dashboard/scene?projectId=${item.id}&saveAs=1`}>Save As in Scene</Link>
        {item.id !== id && <Link className="py-3" href={`/dashboard/projects/${item.id}/copies`}>View related copies</Link>}
      </div>
    </article>;
  }
  return <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
    <Link className="text-sm underline" href="/dashboard">Dashboard</Link>
    <h1 className="text-3xl font-bold">Project copies</h1>
    <p>Each copy is an editable Project. To recover an earlier design, choose Save As in Scene on the version you want, review the name and confirm the new copy. The source stays unchanged.</p>
    <p className="text-sm text-muted-foreground">Only active Projects you own appear here. Estimate revisions record estimate details separately. They cannot restore a Scene.</p>
    <section className="space-y-2"><h2 className="text-lg font-semibold">Selected Project</h2>{card(current)}</section>
    {source && <section className="space-y-2"><h2 className="text-lg font-semibold">Copied from</h2>{card(source)}</section>}
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Direct copies</h2>
      {copies.length ? copies.slice(0, 20).map(item => <div key={item.id}>{card(item)}</div>)
        : <p>{before ? 'No older copies.' : 'No direct copies yet.'}</p>}
      <nav className="flex flex-wrap gap-4 underline" aria-label="Copy history">
        {before && <Link href={`/dashboard/projects/${id}/copies`}>Newest copies</Link>}
        {copies.length > 20 && <Link href={`?before=${copies[19].id}`}>Older copies</Link>}
      </nav>
    </section>
  </main>;
}
