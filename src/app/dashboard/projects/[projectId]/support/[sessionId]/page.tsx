import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ProjectSupportExpiry } from '@/components/project/ProjectSupportExpiry';
import { ProjectSupportRecords } from '@/components/project/ProjectSupportRecords';
import { Button } from '@/components/ui/button';
import { auth } from '@/libraries/auth';
import { closeInvitedSupport } from '@/libraries/services/project/sharing';
import { PROJECT_INVITATIONS_PATH, PROJECT_INVITATIONS_SIGN_IN_PATH, projectShareId } from '@/libraries/services/project/sharing-contract';
import { readProjectSupportRecords } from '@/libraries/services/project/support-view';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Support View', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function InvitedProjectSupportPage({ params, searchParams }: {
  params: Promise<{ projectId: string; sessionId: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const actor = (await auth())?.user?.id;
  if (!actor) redirect(PROJECT_INVITATIONS_SIGN_IN_PATH);
  const { projectId: rawProjectId, sessionId } = await params;
  const projectId = projectShareId(rawProjectId);
  if (!projectId) notFound();
  const pageNumber = Math.min(1_000_000, projectShareId((await searchParams).page) ?? 1);
  const records = await readProjectSupportRecords(actor, sessionId, projectId, undefined, pageNumber);
  if (!records?.view.invitationId) notFound();
  const { view } = records;
  const href = '/dashboard/projects/' + projectId + '/support/' + view.id;

  async function end() {
    'use server';
    const user = (await auth())?.user?.id;
    if (!user) redirect(PROJECT_INVITATIONS_SIGN_IN_PATH);
    await closeInvitedSupport(user, sessionId, { projectId: Number(rawProjectId) });
    redirect(PROJECT_INVITATIONS_PATH);
  }

  return <ProjectSupportExpiry key={view.id} projectId={view.projectId} sessionId={view.id} expiresAt={view.expiresAt.toISOString()} returnHref={PROJECT_INVITATIONS_PATH}>
    <main className="mx-auto max-w-4xl space-y-3 p-4 text-sm">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Support View</h1>
        <Button asChild variant="outline" size="sm"><Link href={PROJECT_INVITATIONS_PATH}>Project Invitations</Link></Button>
      </header>
      <section className="threed-workspace-panel space-y-2 rounded-lg border p-3">
        <h2 className="font-semibold">{view.projectName} · Read Only</h2>
        <p className="whitespace-pre-wrap break-words text-muted-foreground">{view.reason}</p>
        <p className="text-xs text-muted-foreground">Expires <time dateTime={view.expiresAt.toISOString()}>{view.expiresAt.toISOString().slice(11, 16)} UTC</time></p>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm"><Link prefetch={false} href={'/dashboard/scene?projectId=' + projectId + '&support=' + view.id}>Open Scene</Link></Button>
          <form action={end}><Button type="submit" variant="outline" size="sm">End Support View</Button></form>
        </div>
      </section>
      <ProjectSupportRecords records={records} supportHref={href} pageNumber={pageNumber} />
    </main>
  </ProjectSupportExpiry>;
}
