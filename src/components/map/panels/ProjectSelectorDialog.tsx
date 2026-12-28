'use client';

import { useEffect, useState } from 'react';
import { FolderOpen, Loader2, Plus } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ListFilter, ListToolbar } from '@/components/threed/shared/ListToolbar';
import { FormNotice } from '@/components/threed/shared/FormControls';
import { AdminListPageControls as PageControls } from '@/components/admin/shared/AdminListControls';

interface ProjectSelectorItem {
  id: number | string;
  name: string;
  slug?: string | null;
  description?: string | null;
  assetCount?: number | null;
}

interface ProjectSelectorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (projectId: string) => boolean | void;
  onCreateNew: () => void;
}

export function ProjectSelectorDialog({
  open,
  onOpenChange,
  onSelect,
  onCreateNew,
}: ProjectSelectorDialogProps) {
  const [projects, setProjects] = useState<ProjectSelectorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const [failure, setFailure] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setFailure('');
    const loadProjects = async () => {
      try {
        const response = await fetch('/api/map/projects', {
          signal,
          cache: 'no-store',
        });
        const data = await response.json();
        if (!response.ok || !Array.isArray(data?.projects)) throw new Error();
        if (!signal.aborted) setProjects(data.projects);
      } catch {
        if (!signal.aborted) {
          setProjects([]);
          setFailure('Could not load Projects.');
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    };
    void loadProjects();
    return () => controller.abort();
  }, [open, retry]);

  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const filteredProjects = projects.filter(project =>
    (!filter || ((project.assetCount ?? 0) > 0) === (filter === 'assets'))
    && (project.name.toLowerCase().includes(normalizedSearchQuery)
      || project.slug?.toLowerCase().includes(normalizedSearchQuery))
  );
  const pages = Math.max(1, Math.ceil(filteredProjects.length / size));
  const index = Math.min(page, pages - 1);

  const handleSelect = (projectId: string) => {
    if (onSelect(projectId) === false) return;
    onOpenChange(false);
    setSearchQuery('');
    setFilter('');
    setPage(0);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent layerClassName="z-[5100]" className="project-setup-dialog flex max-h-[90dvh] flex-col overflow-y-auto overscroll-contain p-4 sm:max-w-md sm:p-6">
        <DialogHeader className="shrink-0 pr-7 text-left">
          <DialogTitle className="leading-tight">Select a Project</DialogTitle>
        </DialogHeader>
        <div className="shrink-0 space-y-2">
          <ListToolbar label="Search projects" placeholder="Search projects..." value={searchQuery}
            onChange={value => { setSearchQuery(value); setPage(0); }}>
            <ListFilter label="Project assets" value={filter} onChange={value => { setFilter(value); setPage(0); }} options={[
              { value: '', label: 'All Projects' },
              { value: 'assets', label: 'With assets' },
              { value: 'empty', label: 'Without assets' },
            ]} />
          </ListToolbar>
          {!loading && filteredProjects.length > 25 && <PageControls pageSizeLabel="Projects per page"
            pageSize={size} pageIndex={index} pages={pages} onPageSizeChange={value => { setSize(value); setPage(0); }}
            setPage={change => setPage(typeof change === 'function' ? change(index) : change)} />}
        </div>
        <div key={JSON.stringify([index, size, searchQuery, filter])} className="project-setup-panel min-h-20 space-y-1 overflow-y-auto overscroll-contain p-1 sm:px-1">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : failure ? (
            <div className="space-y-2 p-2">
              <FormNotice error={failure} />
              <Button type="button" variant="outline" size="sm" onClick={() => setRetry(value => value + 1)}>Try again</Button>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              <FolderOpen className="mx-auto mb-3 h-12 w-12 opacity-50" />
              <p className="text-sm font-medium">
                {searchQuery || filter ? 'No matching projects' : 'No projects found'}
              </p>
            </div>
          ) : (
            filteredProjects.slice(index * size, (index + 1) * size).map((project) => (
              <Button
                key={project.id}
                variant="ghost"
                className="h-auto min-h-11 w-full justify-start rounded-lg px-3 py-2 text-left hover:bg-violet-500/10"
                onClick={() => handleSelect(String(project.id))}
              >
                <div className="flex w-full min-w-0 items-center gap-3">
                  <FolderOpen className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-300" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{project.name}</div>
                    {project.description && (
                      <div className="truncate text-xs text-muted-foreground">
                        {project.description}
                      </div>
                    )}
                  </div>
                  <Badge variant="secondary" className="text-[10px]">
                    {project.assetCount || 0}
                  </Badge>
                </div>
              </Button>
            ))
          )}
        </div>
        <div className="shrink-0 border-t pt-4">
          <Button
            variant="success"
            className="w-full"
            onClick={() => {
              onOpenChange(false);
              onCreateNew();
            }}
          >
            <Plus className="h-4 w-4" />
            Create New Project
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
