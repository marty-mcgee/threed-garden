'use client';

import { BookOpen } from 'lucide-react';
import { AdminWorkspaceHeader } from '@/components/admin/layout/AdminWorkspaceHeader';
import { WalkthroughsCRUD } from '@/components/threed/tours/WalkthroughsCRUD';

export default function WalkthroughsPage() {
  return (
    <WalkthroughsCRUD header={controls => (
      <AdminWorkspaceHeader icon={BookOpen} iconColor="blue" title="Project Walkthroughs" showModuleAlbums={false}
        description="Manage walkthroughs for Project Tour.">
        {controls}
      </AdminWorkspaceHeader>
    )} />
  );
}
