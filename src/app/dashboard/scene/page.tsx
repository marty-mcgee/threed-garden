import type { Metadata, ResolvingMetadata } from 'next';
import { auth } from '@/libraries/auth';
import { inheritProjectMetadata, readProjectHtmlMetadata } from '@/libraries/services/project/meta-tags';
import { notFound } from 'next/navigation';
import { ProjectSupportExpiry } from '@/components/project/ProjectSupportExpiry';
import { readProjectSupportView, supportProjectId } from '@/libraries/services/project/support-view';
import SceneWorkspace from './SceneWorkspace';

export async function generateMetadata({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}, parent: ResolvingMetadata): Promise<Metadata> {
  const params = await searchParams;
  if (params.support !== undefined) return { robots: { index: false, follow: false }, referrer: 'no-referrer' };
  if (typeof params.projectId !== 'string') return {};
  try {
    const session = await auth();
    const inherited = await parent;
    const overrides = await readProjectHtmlMetadata(params.projectId, session?.user?.id, inherited.openGraph?.url?.toString());
    return inheritProjectMetadata(overrides, inherited);
  } catch {
    console.warn('Project meta tags unavailable; retaining App metadata.');
    return {};
  }
}

export default async function ProjectScenePage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  if (params.support === undefined) return <SceneWorkspace key="regular-scene" />;
  const id = supportProjectId(params.projectId);
  if (!id || typeof params.support !== 'string') notFound();
  const actor = (await auth())?.user?.id;
  const view = await readProjectSupportView(actor, params.support, id);
  if (!view) notFound();
  const returnHref = view.invitationId ? '/admin/projects/invitations' : '/admin/users/' + encodeURIComponent(view.userId) + '/projects';
  const supportHref = view.invitationId
    ? '/dashboard/projects/' + id + '/support/' + view.id
    : returnHref + '/' + id + '/support/' + view.id;
  return <ProjectSupportExpiry key={view.id} projectId={view.projectId} sessionId={view.id} expiresAt={view.expiresAt.toISOString()} returnHref={returnHref}>
    <SceneWorkspace supportView={{ projectId: String(id), sessionId: view.id, returnHref: supportHref }} />
  </ProjectSupportExpiry>;
}
