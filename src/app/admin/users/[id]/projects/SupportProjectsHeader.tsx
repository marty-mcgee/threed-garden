'use client';

import { FolderOpen } from 'lucide-react';
import Link from 'next/link';
import { AdminWorkspaceHeader } from '@/components/admin/layout/AdminWorkspaceHeader';
import { Button } from '@/components/ui/button';

export function SupportProjectsHeader({ backHref, title = 'Projects', backLabel = 'Edit User' }: {
  backHref: string;
  title?: string;
  backLabel?: string;
}) {
  return <AdminWorkspaceHeader moduleKey="users" icon={FolderOpen} title={title}
    description="Inspect a User’s private Project for support." showModuleAlbums={false}>
    <Button asChild variant="outline" size="sm"><Link href={backHref}>{backLabel}</Link></Button>
  </AdminWorkspaceHeader>;
}
