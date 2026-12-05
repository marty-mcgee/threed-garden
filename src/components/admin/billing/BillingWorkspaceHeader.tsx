import type { ReactNode } from 'react';
import { Plus, RefreshCw, type LucideIcon } from 'lucide-react';
import { AdminWorkspaceHeader } from '@/components/admin/layout/AdminWorkspaceHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type Props = {
  title: string;
  description: string;
  icon: LucideIcon;
  count: number;
  children: ReactNode;
  addLabel: string;
  onAdd: () => void;
  onRefresh: () => void;
  disabled?: boolean;
};

export function BillingWorkspaceHeader({ title, description, icon, count, children, addLabel, onAdd, onRefresh, disabled }: Props) {
  return <AdminWorkspaceHeader title={title} description={description} icon={icon} showModuleAlbums={false} className="shrink-0">
    <Badge variant="secondary" className="text-xs">{count}</Badge>
    {children}
    <Button variant="success" size="sm" className="h-7 px-2 text-xs" disabled={disabled} onClick={onAdd}>
      <Plus className="w-3 h-3 mr-1" />{addLabel}
    </Button>
    <Button variant="outline" size="sm" className="h-7 text-xs" disabled={disabled} onClick={onRefresh}>
      <RefreshCw className="mr-1 size-3" />Refresh
    </Button>
  </AdminWorkspaceHeader>;
}
