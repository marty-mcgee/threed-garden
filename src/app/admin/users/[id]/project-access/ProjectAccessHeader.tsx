'use client';

import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { AdminWorkspaceHeader } from '@/components/admin/layout/AdminWorkspaceHeader';
import { Button } from '@/components/ui/button';

export function ProjectAccessHeader({ userHref }: { userHref: string }) {
  return <AdminWorkspaceHeader moduleKey="users" icon={ShieldCheck} title="Project access"
    description="Manage Project grants for this User." showModuleAlbums={false}>
    <Button asChild variant="outline" size="sm"><Link href={userHref}>Edit User</Link></Button>
  </AdminWorkspaceHeader>;
}
