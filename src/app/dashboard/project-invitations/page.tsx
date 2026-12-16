import { redirect } from 'next/navigation';
import { PROJECT_INVITATIONS_PATH, projectInvitationPath } from '@/libraries/services/project/sharing-contract';

export default async function LegacyProjectInvitationsPage({ searchParams }: {
  searchParams: Promise<{ invite?: string; status?: string }>;
}) {
  const { invite, status } = await searchParams;
  redirect(status === 'unavailable' ? PROJECT_INVITATIONS_PATH + '?status=unavailable' : projectInvitationPath(invite));
}
