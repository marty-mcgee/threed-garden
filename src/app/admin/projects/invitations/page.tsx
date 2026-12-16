import { ProjectInvitationsInbox, projectInvitationsMetadata } from '@/components/admin/projects/ProjectInvitationsInbox';

export const dynamic = 'force-dynamic';
export const metadata = projectInvitationsMetadata;

export default function AdminProjectInvitationsPage({ searchParams }: {
  searchParams: Promise<{ invite?: string; status?: string }>;
}) {
  return <ProjectInvitationsInbox searchParams={searchParams} />;
}
