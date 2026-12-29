import { notFound, redirect } from 'next/navigation';

export default async function LegacyProjectCopies({ params, searchParams }: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ before?: string }>;
}) {
  const { projectId } = await params;
  if (!/^[1-9]\d{0,9}$/.test(projectId)) notFound();
  const { before } = await searchParams;
  redirect('/admin/projects/' + projectId + '/copies' + (before === undefined ? '' : '?before=' + encodeURIComponent(before)));
}
