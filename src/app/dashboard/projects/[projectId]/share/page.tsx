import { notFound, redirect } from 'next/navigation';
import { projectShareId, projectSharePath } from '@/libraries/services/project/sharing-contract';

export default async function LegacyShareProjectPage({ params, searchParams }: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const projectId = projectShareId((await params).projectId);
  if (!projectId) notFound();
  const { status } = await searchParams;
  const href = projectSharePath(projectId);
  redirect(typeof status === 'string' ? href + '?' + new URLSearchParams({ status }) : href);
}
