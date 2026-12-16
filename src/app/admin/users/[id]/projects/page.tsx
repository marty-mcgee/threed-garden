import { notFound, redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { auth } from '@/libraries/auth';
import { listProjectsForSupport, PROJECT_SUPPORT_MINUTES, startProjectSupportView, supportProjectId } from '@/libraries/services/project/support-view';
import { UserAdminError } from '@/libraries/services/users/admin';
import { SupportProjectsHeader } from './SupportProjectsHeader';

export const dynamic = 'force-dynamic';

export default async function UserProjectsPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const actor = (await auth())?.user?.id;
  if (!actor) redirect('/auth/sign-in');
  const { id } = await params;
  const userHref = '/admin/users/' + encodeURIComponent(id);
  const projectsHref = userHref + '/projects';
  const records = await listProjectsForSupport(actor, id).catch(error => {
    if (error instanceof UserAdminError && (error.status === 403 || error.status === 404)) notFound();
    throw error;
  });
  if (!records) notFound();

  async function open(form: FormData) {
    'use server';
    const actorId = (await auth())?.user?.id;
    if (!actorId) redirect('/auth/sign-in');
    const projectId = supportProjectId(form.get('project'));
    if (!projectId) redirect(projectsHref + '?status=invalid');
    let sessionId: string;
    try {
      sessionId = await startProjectSupportView(actorId, id, projectId, form.get('reason'));
    } catch (error) {
      if (error instanceof UserAdminError && error.status === 403) notFound();
      redirect(projectsHref + (error instanceof UserAdminError && error.status === 400 ? '?status=invalid' : '?status=failed'));
    }
    redirect(projectsHref + '/' + projectId + '/support/' + sessionId);
  }

  const { owner, projects, history } = records;
  const { status } = await searchParams;
  return <div className="space-y-3">
    <SupportProjectsHeader backHref={userHref} />
    <section className="admin-editor-panel space-y-3 rounded-md border p-3 text-sm">
      <h2 className="font-semibold">Private Projects · {owner.name || owner.email}</h2>
      {projects.length ? <form action={open} className="grid max-w-xl gap-3">
        <label className="grid gap-1">Project
          <select name="project" defaultValue="" required className="h-8 rounded-md border bg-background px-2">
            <option value="" disabled>Choose a Private Project</option>
            {projects.map(item => <option key={item.id} value={item.id}>
              {item.name} (#{item.id}){item.isActive === true ? '' : ' · Inactive'}
            </option>)}
          </select>
        </label>
        <label className="grid gap-1">Support Reason
          <textarea name="reason" required maxLength={500} rows={3} className="rounded-md border bg-background p-2" />
        </label>
        <p className="text-muted-foreground">Access lasts {PROJECT_SUPPORT_MINUTES} minutes. Your reason is recorded in Support History.</p>
        {status === 'invalid' && <p role="alert">Choose a Project and enter a support reason.</p>}
        {status === 'failed' && <p role="alert">Unable to Open Support View. Refresh and try again.</p>}
        <Button type="submit" size="sm" className="justify-self-start">View for Support</Button>
      </form> : <p className="text-muted-foreground">This User has no private Projects.</p>}
    </section>
    <section className="admin-editor-panel space-y-2 rounded-md border p-3 text-sm">
      <h2 className="font-semibold">Support History</h2>
      {history.length ? <ul className="divide-y">
        {history.map(item => <li key={item.id} className="space-y-1 py-2">
          <p>Project #{item.projectId} · {item.actorName || item.actorUserId} · {item.createdAt.toISOString()}</p>
          <p className="whitespace-pre-wrap break-words text-muted-foreground">{item.reason}</p>
        </li>)}
      </ul> : <p className="text-muted-foreground">No support views recorded.</p>}
    </section>
  </div>;
}
