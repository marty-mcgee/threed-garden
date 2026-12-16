'use client';

import { Box, Folder, Mail, Share2 } from 'lucide-react';
import { AdminWorkspaceHeader, AdminWorkspaceLink } from '@/components/admin/layout/AdminWorkspaceHeader';
import { Badge } from '@/components/ui/badge';
import { PROJECT_INVITATIONS_PATH } from '@/libraries/services/project/sharing-contract';

export function ProjectInvitationsHeader({ count }: { count: number }) {
  return (
    <AdminWorkspaceHeader
      icon={Mail}
      iconColor="blue"
      title="Project Invitations"
      description="Review received and sent Project invitations and active Temporary Support sessions."
      showModuleAlbums={false}
    >
      <Badge variant="secondary" className="text-xs">{count}</Badge>
      <div className="ml-auto">
        <AdminWorkspaceLink href="/admin/projects" icon={Folder}>All Projects</AdminWorkspaceLink>
      </div>
    </AdminWorkspaceHeader>
  );
}

export function ProjectShareHeader({ projectName, sceneHref }: { projectName: string; sceneHref: string }) {
  return (
    <AdminWorkspaceHeader
      icon={Share2}
      title="Share Project"
      description="Manage invitations, collaborators and Temporary Support for this Project."
      showModuleAlbums={false}
    >
      <span className="text-xs text-muted-foreground">{projectName}</span>
      <div className="ml-auto flex flex-wrap gap-2">
        <AdminWorkspaceLink href={PROJECT_INVITATIONS_PATH} icon={Mail}>Project Invitations</AdminWorkspaceLink>
        <AdminWorkspaceLink href={sceneHref} icon={Box}>Open Project Scene</AdminWorkspaceLink>
      </div>
    </AdminWorkspaceHeader>
  );
}
