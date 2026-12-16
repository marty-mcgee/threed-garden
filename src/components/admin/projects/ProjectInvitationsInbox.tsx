import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ProjectInvitationsHeader } from '@/components/admin/projects/ProjectInvitationsHeader';
import { Button } from '@/components/ui/button';
import { auth } from '@/libraries/auth';
import { acceptProjectInvitation, readProjectInvitations, readSentProjectInvitations } from '@/libraries/services/project/sharing';
import {
  isProjectInvitationId,
  projectSharePath,
  projectShareRoleLabel,
  PROJECT_INVITATIONS_PATH,
  PROJECT_INVITATIONS_SIGN_IN_PATH,
  PROJECT_SUPPORT_MINUTES,
} from '@/libraries/services/project/sharing-contract';

export const projectInvitationsMetadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
} as const;

export async function ProjectInvitationsInbox({ searchParams }: {
  searchParams: Promise<{ invite?: string; status?: string }>;
}) {
  const { invite, status } = await searchParams;
  const signIn = isProjectInvitationId(invite)
    ? PROJECT_INVITATIONS_SIGN_IN_PATH + '&invite=' + invite
    : PROJECT_INVITATIONS_SIGN_IN_PATH;
  const actor = (await auth())?.user?.id;
  if (!actor) redirect(signIn);
  const [received, sent] = await Promise.all([
    readProjectInvitations(actor),
    readSentProjectInvitations(actor),
  ]);

  async function accept(form: FormData) {
    'use server';
    const user = (await auth())?.user?.id;
    if (!user) redirect(signIn);
    let result;
    try {
      result = await acceptProjectInvitation(user, form.get('invitation'));
    } catch {
      redirect(PROJECT_INVITATIONS_PATH + '?status=unavailable');
    }
    redirect(result.sessionId
      ? '/dashboard/projects/' + result.projectId + '/support/' + result.sessionId
      : '/dashboard/scene?projectId=' + result.projectId);
  }

  const matchingLink = isProjectInvitationId(invite) && received.some(item => item.id === invite);
  const card = 'admin-editor-panel flex flex-wrap items-center justify-between gap-3 rounded-md border p-3';
  return <section className="space-y-2 text-sm">
    <ProjectInvitationsHeader count={received.length + sent.length} />
    {(status === 'unavailable' || (invite !== undefined && !matchingLink)) &&
      <p role="alert" className="text-destructive">This invitation is unavailable for the signed-in account.</p>}
    <section aria-labelledby="received-invitations" className="space-y-2">
      <h2 id="received-invitations" className="font-semibold">Received Invitations</h2>
      {received.length ? <ul className="space-y-2">
        {received.map(item => {
          const invitationStatus = item.supportId ? 'Active' : item.acceptedAt ? 'Accepted' : 'Pending';
          const scene = '/dashboard/scene?projectId=' + item.projectId;
          const supportView = '/dashboard/projects/' + item.projectId + '/support/' + item.supportId;
          return <li key={item.id} id={'invite-' + item.id}
            className={card + (item.id === invite ? ' border-emerald-500/60' : '')}>
            <div className="min-w-0 space-y-1">
              <h3 className="break-words font-semibold">{item.projectName}</h3>
              <p className="break-words text-muted-foreground">From {item.senderDisplayName?.trim() || item.senderName?.trim() || 'Project Owner'}</p>
              <p>{projectShareRoleLabel(item.role)} · <span>{invitationStatus}</span></p>
              {item.reason && <p className="whitespace-pre-wrap break-words text-muted-foreground">{item.reason}</p>}
              {item.role === 'support' && !item.acceptedAt && <p className="text-xs text-muted-foreground">{PROJECT_SUPPORT_MINUTES} minutes of read-only access after acceptance.</p>}
            </div>
            {item.acceptedAt ? <Button asChild size="sm">
              <Link prefetch={false} href={item.supportId ? supportView : scene}>{item.supportId ? 'Open Support View' : 'Open Project'}</Link>
            </Button> : <form action={accept}>
              <input type="hidden" name="invitation" value={item.id} />
              <Button type="submit" size="sm">Accept Invitation</Button>
            </form>}
          </li>;
        })}
      </ul> : <p className="text-muted-foreground">No received invitations for your verified email.</p>}
    </section>
    <section aria-labelledby="sent-invitations" className="space-y-2">
      <h2 id="sent-invitations" className="font-semibold">Sent Invitations</h2>
      {sent.length ? <ul className="space-y-2">
        {sent.map(item => {
          const sentAt = item.createdAt.toISOString();
          const expiry = item.expiresAt.toISOString();
          return <li key={item.id} className={card}>
            <div className="min-w-0 space-y-1 break-words">
              <h3 className="font-semibold">{item.projectName}</h3>
              <p className="text-muted-foreground">To {item.email}</p>
              <p>{projectShareRoleLabel(item.role)} · <span className="capitalize">{item.status}</span></p>
              <p className="text-xs text-muted-foreground">
                Sent <time dateTime={sentAt}>{sentAt.slice(0, 16).replace('T', ' ')} UTC</time>
                {item.status === 'pending' && <> · Expires <time dateTime={expiry}>{expiry.slice(0, 16).replace('T', ' ')} UTC</time></>}
              </p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link prefetch={false} href={projectSharePath(item.projectId)}>Manage Invitations</Link>
            </Button>
          </li>;
        })}
      </ul> : <p className="text-muted-foreground">No invitations sent from your Projects.</p>}
    </section>
  </section>;
}
