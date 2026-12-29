'use client';

import { useParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { ProjectComments, useCommentNotifications } from '@/components/project/ProjectComments';

function Discussion({ id }: { id: number }) {
  const notifications = useCommentNotifications(String(id));
  return (
    <section className="max-w-3xl space-y-2">
      <h1 className="text-sm font-semibold">Project #{id}</h1>
      <ProjectComments initiallyOpen projectId={id} unread={notifications.counts[id] ?? 0} refresh={notifications.refresh} />
    </section>
  );
}

export default function ProjectDiscussionPage() {
  const { id } = useParams<{ id: string }>();
  const { data } = useSession();
  if (!data?.user?.id) return null;
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) return <p>Invalid Project number.</p>;
  return <Discussion key={data.user.id + ':' + id} id={Number(id)} />;
}
