import { notFound, redirect } from 'next/navigation';
import { ProjectShareHeader } from '@/components/admin/projects/ProjectInvitationsHeader';
import { CopyProjectInvitation } from '@/components/project/CopyProjectInvitation';
import { Button } from '@/components/ui/button';
import { auth } from '@/libraries/auth';
import { cancelProjectInvitation, changeProjectCollaborator, closeInvitedSupport, createProjectInvitation, ProjectSharingError, readProjectSharing } from '@/libraries/services/project/sharing';
import {
  projectInvitationPath,
  projectShareId,
  projectSharePath,
  projectShareRoleLabel,
  PROJECT_INVITATION_DAYS,
  PROJECT_INVITATIONS_SIGN_IN_PATH,
  PROJECT_SUPPORT_MINUTES,
} from '@/libraries/services/project/sharing-contract';

export const dynamic = 'force-dynamic';
const field = 'rounded-md border bg-background px-2 py-1.5';
const panel = 'admin-editor-panel space-y-3 rounded-md border p-3';
const date = (value: Date) => value.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

export default async function ShareProjectPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const actor = (await auth())?.user?.id;
  if (!actor) redirect(PROJECT_INVITATIONS_SIGN_IN_PATH);
  const projectId = projectShareId((await params).id);
  if (!projectId) notFound();
  const sharing = await readProjectSharing(actor, projectId);
  if (!sharing) notFound();
  const href = projectSharePath(projectId);
  const sceneHref = '/dashboard/scene?projectId=' + projectId;
  const { status } = await searchParams;
  const { project, pending, collaborators, supportHistory } = sharing;
  const errors: Record<string, string> = {
    invalid: 'Check the invitation email, access choice, and support reason.',
    missing: 'That invitation or collaborator is unavailable.',
    conflict: 'Check for an existing pending invitation. Each Project can have up to 50 pending invitations.',
    failed: 'Unable to update Project sharing. Try again.',
  };

  async function save(form: FormData) {
    'use server';
    const user = (await auth())?.user?.id;
    if (!user) redirect(PROJECT_INVITATIONS_SIGN_IN_PATH);
    const operation = form.get('operation');
    let updated = 'saved';
    try {
      if (operation === 'invite') {
        await createProjectInvitation(user, Number(projectId), form);
        updated = 'invited';
      } else if (operation === 'cancel') {
        await cancelProjectInvitation(user, Number(projectId), form.get('invitation'));
      } else if (operation === 'end-support') {
        await closeInvitedSupport(user, form.get('session'), { projectId: Number(projectId), owner: true });
      } else if (operation === 'collaborator') {
        await changeProjectCollaborator(user, Number(projectId), form.get('collaborator'), form.get('role'));
      } else {
        throw new ProjectSharingError('invalid', 'Choose an action.');
      }
    } catch (error) {
      updated = error instanceof ProjectSharingError ? error.code : 'failed';
    }
    redirect(href + '?status=' + updated);
  }

  return <section className="space-y-2 text-sm">
    <ProjectShareHeader projectName={project.name} sceneHref={sceneHref} />
    {status === 'invited' && <p role="status" className="text-emerald-700 dark:text-emerald-300">Invitation created. The recipient can accept it from Project Invitations.</p>}
    {status === 'saved' && <p role="status">Project access updated.</p>}
    {status && Object.hasOwn(errors, status) && <p role="alert" className="text-destructive">{errors[status]}</p>}
    <section className={panel}>
      <h2 className="font-semibold">Invite Someone</h2>
      <form action={save} className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1">Email
            <input name="email" type="email" maxLength={254} required className={field} />
          </label>
          <label className="grid gap-1">Project Access
            <select name="role" defaultValue="contributor" className={field}>
              {project.isPublic !== true && <option value="support">Temporary Support</option>}
              <option value="contributor">Contributor</option>
              <option value="editor">Editor</option>
            </select>
          </label>
        </div>
        {project.isPublic !== true && <label className="grid gap-1">Support Reason
          <textarea name="reason" maxLength={500} rows={2} className={field} aria-describedby="support-duration" />
          <span id="support-duration" className="text-xs text-muted-foreground">
            Required for Temporary Support. Read-only access lasts {PROJECT_SUPPORT_MINUTES} minutes after acceptance.
          </span>
        </label>}
        <p className="text-xs text-muted-foreground">
          Invites expire after {PROJECT_INVITATION_DAYS} days. Contributor and Editor access lasts until revoked.
        </p>
        <Button type="submit" name="operation" value="invite" size="sm" className="justify-self-start">Create Invitation</Button>
      </form>
    </section>
    <section className={panel}>
      <h2 className="font-semibold">Pending Invitations</h2>
      {pending.length ? <ul className="divide-y">
        {pending.map(invite => {
          const inviteHref = projectInvitationPath(invite.id);
          return <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <p className="break-words">{invite.email} · {projectShareRoleLabel(invite.role)}</p>
              <p className="text-xs text-muted-foreground">Expires {date(invite.expiresAt)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <CopyProjectInvitation href={inviteHref} />
              <form action={save}>
                <input type="hidden" name="invitation" value={invite.id} />
                <Button type="submit" name="operation" value="cancel" variant="outline" size="sm">Cancel Invitation</Button>
              </form>
            </div>
          </li>;
        })}
      </ul> : <p className="text-muted-foreground">No pending invitations.</p>}
    </section>
    <section className={panel}>
      <h2 className="font-semibold">Collaborators</h2>
      {collaborators.length ? <ul className="divide-y">
        {collaborators.map(person => <li key={person.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <div className="min-w-0 break-words">
            <p>{person.name || person.email}</p>
            <p className="text-xs text-muted-foreground">{person.name ? person.email : ''}{person.scope === null ? ' · All Projects' : ''}</p>
          </div>
          <form action={save} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="operation" value="collaborator" />
            <input type="hidden" name="collaborator" value={person.id} />
            <select name="role" defaultValue={person.role} className={field} aria-label={'Project access for ' + (person.name || person.email)}>
              <option value="contributor">Contributor</option><option value="editor">Editor</option><option value="blocked">Revoke Access</option>
            </select>
            <Button type="submit" variant="outline" size="sm">Update Access</Button>
          </form>
        </li>)}
      </ul> : <p className="text-muted-foreground">No collaborators.</p>}
    </section>
    <section className={panel}>
      <h2 className="font-semibold">Support History</h2>
      {supportHistory.length ? <ul className="divide-y">
        {supportHistory.map(view => <li key={view.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <div className="min-w-0">
            <p>{view.name || (view.invitationId ? 'Invited Account' : 'Super Admin')} · {date(view.createdAt)}</p>
            <p className="whitespace-pre-wrap break-words text-muted-foreground">{view.reason}</p>
            <p className="text-xs text-muted-foreground">{view.endedAt || view.revokedAt ? 'Ended' : view.active ? 'Expires ' + date(view.expiresAt) : 'Expired'}</p>
          </div>
          {view.invitationId && view.active && !view.revokedAt && <form action={save}>
            <input type="hidden" name="session" value={view.id} />
            <Button type="submit" name="operation" value="end-support" variant="outline" size="sm">End Temporary Support</Button>
          </form>}
        </li>)}
      </ul> : <p className="text-muted-foreground">No support sessions recorded.</p>}
    </section>
  </section>;
}
