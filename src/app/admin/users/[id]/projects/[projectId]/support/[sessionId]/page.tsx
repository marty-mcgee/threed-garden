import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ProjectSupportRecords } from '@/components/project/ProjectSupportRecords';
import { ProjectSupportExpiry } from '@/components/project/ProjectSupportExpiry';
import { Button } from '@/components/ui/button';
import { auth } from '@/libraries/auth';
import { endProjectSupportView, readProjectSupportRecords, supportProjectId } from '@/libraries/services/project/support-view';
import { SupportProjectsHeader } from '../../../SupportProjectsHeader';

export const dynamic = 'force-dynamic';
export const metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
} as const;

export default async function ProjectSupportPage({ params, searchParams }: {
  params: Promise<{ id: string; projectId: string; sessionId: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const actorId = (await auth())?.user?.id;
  if (!actorId) redirect('/auth/sign-in');
  const { id, projectId: rawProjectId, sessionId } = await params;
  const projectId = supportProjectId(rawProjectId);
  if (!projectId) notFound();
  const projectsHref = '/admin/users/' + encodeURIComponent(id) + '/projects';
  const { page } = await searchParams;
  const pageNumber = Math.min(1_000_000, supportProjectId(page) ?? 1);
  const records = await readProjectSupportRecords(actorId, sessionId, projectId, id, pageNumber);
  if (!records || records.view.invitationId) notFound();

  const { view } = records;
  const supportHref = projectsHref + '/' + projectId + '/support/' + view.id;

  async function end() {
    'use server';
    const actor = (await auth())?.user?.id;
    if (!actor) redirect('/auth/sign-in');
    await endProjectSupportView(actor, sessionId, Number(rawProjectId), id);
    redirect(projectsHref);
  }

  return <ProjectSupportExpiry key={view.id} projectId={view.projectId} sessionId={view.id} expiresAt={view.expiresAt.toISOString()} returnHref={projectsHref}>
    <div className="space-y-3">
      <SupportProjectsHeader title="Support View" backHref={projectsHref} backLabel="Private Projects" />
      <section className="admin-editor-panel space-y-2 rounded-md border p-3 text-sm">
        <h2 className="font-semibold">{view.projectName} · Read Only</h2>
        <p className="whitespace-pre-wrap break-words text-muted-foreground">{view.reason}</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm"><Link prefetch={false} href={'/dashboard/scene?projectId=' + projectId + '&support=' + view.id}>Open Scene</Link></Button>
          <form action={end}><Button type="submit" variant="outline" size="sm">End Support View</Button></form>
        </div>
      </section>
      <ProjectSupportRecords records={records} supportHref={supportHref} pageNumber={pageNumber} />
    </div>
  </ProjectSupportExpiry>;
}
