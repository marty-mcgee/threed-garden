'use client';

import { useParams } from 'next/navigation';
import { ProjectEditor } from '@/components/admin/projects/ProjectEditor';

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <ProjectEditor projectId={/^[1-9]\d*$/.test(id) ? Number(id) : NaN} />;
}
