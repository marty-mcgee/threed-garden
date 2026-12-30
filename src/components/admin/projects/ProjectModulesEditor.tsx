'use client';

import { useState } from 'react';
import { Box, Car, ChevronDown, ChevronRight, ExternalLink, Layers, MoreHorizontal, Music, Plus, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/toast';
import { adminListButtonClass } from '@/components/admin/shared/AdminListControls';
import { PROJECT_MODULE_TYPES, type ProjectTemplateModuleType as ModuleType } from '@/libraries/services/project/project-templates';
import { ProjectAssetManager } from '@/components/admin/projects/ProjectAssetManager';

export interface ProjectModuleRecord {
  id: number;
  name: string;
  description: string | null;
  isActive: boolean;
}

interface ModuleAddition {
  type: ModuleType;
  name: string;
  description: string;
}

export interface ProjectModuleChanges {
  moduleAdditions: ModuleAddition[];
  moduleRemovals: {
    type: ModuleType;
    moduleId: number;
  }[];
}

export function emptyProjectModuleChanges(): ProjectModuleChanges {
  return {
    moduleAdditions: [],
    moduleRemovals: [],
  };
}

interface ProjectModulesEditorProps {
  projectId: number;
  userId: string;
  modules: Record<ModuleType, ProjectModuleRecord[]>;
  enabled: Record<ModuleType, boolean>;
  moduleChanges: Partial<Record<ModuleType, boolean>>;
  changes: ProjectModuleChanges;
  disabled: boolean;
  onChange: (changes: ProjectModuleChanges) => void;
  onStatusChange: (type: ModuleType, id: number, isActive: boolean) => void;
  onStatusBusyChange: (busy: boolean) => void;
}

const moduleConfig: Record<ModuleType, {
  icon: LucideIcon;
  color: string;
  label: string;
  catalogs: Record<string, string>;
}> = {
  threed: {
    icon: Box,
    color: 'text-green-700 dark:text-green-400',
    label: 'ThreeD',
    catalogs: {
      plants: 'Plants',
      plantings: 'Plantings',
      beds: 'Beds',
      models: 'Models',
      characters: 'Characters',
      tasks: 'Tasks',
      harvests: 'Harvests',
      'watering-schedules': 'Watering Schedules',
      farmbots: 'FarmBots',
    },
  },
  traffic: {
    icon: Car,
    color: 'text-blue-700 dark:text-blue-400',
    label: 'Traffic',
    catalogs: {
      'chp-cad': 'CHP-CAD Incidents',
      'chp-centers': 'CHP Centers',
      'chp-cases': 'CHP Cases',
      caltrans: 'Caltrans Closures',
      'caltrans-districts': 'Caltrans Districts',
      'caltrans-cctv': 'CCTV Cameras',
      'bay-area-511': 'Bay Area 511',
      calfire: 'CalFire Incidents',
    },
  },
  multimedia: {
    icon: Music,
    color: 'text-purple-700 dark:text-purple-400',
    label: 'Multimedia',
    catalogs: {
      albums: 'Albums',
      tracks: 'Tracks',
      media: 'Media',
      links: 'Links',
    },
  },
};

const EXPANDED_KEY = 'project_module_expanded';

function expandedModules(): Record<string, boolean> {
  try {
    return JSON.parse(sessionStorage.getItem(EXPANDED_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

function remember(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // The editor still works when session storage is unavailable.
  }
}

function ModuleAssets({ type, moduleId, projectId, userId }: {
  type: ModuleType;
  moduleId: number;
  projectId: number;
  userId: string;
}) {
  const { catalogs, label } = moduleConfig[type];

  // Returning to Assigned Assets remounts only the assignment list.
  return (
    <Tabs defaultValue="assets" className="min-w-0 border-t p-2">
      <TabsList variant="line" className="project-edit-tabs" aria-label={`${label} Module #${moduleId} assets`}>
        <TabsTrigger value="assets"><Layers aria-hidden="true" />Assigned Assets</TabsTrigger>
        <TabsTrigger value="manage"><ExternalLink aria-hidden="true" />Manage Assets</TabsTrigger>
      </TabsList>
      <TabsContent value="assets" className="min-w-0 space-y-2 overflow-x-auto">
        <p className="text-xs text-muted-foreground">Adding or removing an asset updates this Module immediately. Reset Changes cannot undo asset assignments.</p>
        <ProjectAssetManager projectId={projectId} userId={userId} moduleType={type} moduleId={moduleId} />
      </TabsContent>
      <TabsContent value="manage" className="min-w-0 space-y-2">
        <p className="text-xs text-muted-foreground">
          Create or edit assets in a new tab. Return to Assigned Assets to refresh the list.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(catalogs).map(([path, title]) => (
            <Button key={path} asChild variant="outline" size="sm" className={adminListButtonClass}>
              <a href={`/admin/${type}/${path}`} target="_blank" rel="noopener noreferrer">
                {title}<ExternalLink aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span>
              </a>
            </Button>
          ))}
        </div>
      </TabsContent>
    </Tabs>
  );
}

function AddModule({ disabled, moduleChanges, onAdd }: {
  disabled: boolean;
  moduleChanges: ProjectModulesEditorProps['moduleChanges'];
  onAdd: (addition: ModuleAddition) => void;
}) {
  const [open, setOpen] = useState(false);
  const availableTypes = PROJECT_MODULE_TYPES.filter(type => moduleChanges[type] === undefined);
  const unavailable = disabled || !availableTypes.length;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="success" disabled={unavailable} className={adminListButtonClass}>
          <Plus aria-hidden="true" />Add Module
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md gap-3 p-4">
        <DialogHeader>
          <DialogTitle className="text-sm">Add Module</DialogTitle>
          <DialogDescription className="text-xs">
            Save Changes will create this Module and assign it to this Project.
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-2" onSubmit={event => {
          event.preventDefault();
          event.stopPropagation();
          const data = new FormData(event.currentTarget);
          const type = availableTypes.find(item => item === data.get('type'));
          const name = String(data.get('name') ?? '').trim();
          const description = String(data.get('description') ?? '').trim();
          if (unavailable || !type || !name || name.length > 255 || description.length > 5000) return;
          onAdd({
            type,
            name,
            description,
          });
          setOpen(false);
        }}>
          <Label className="text-xs" htmlFor="new-module-type">Module Type</Label>
          <select className="h-8 rounded-md border bg-background px-2 text-xs" id="new-module-type" name="type" disabled={unavailable}>
            {availableTypes.map(type => <option value={type} key={type}>{moduleConfig[type].label}</option>)}
          </select>
          <Label className="text-xs" htmlFor="new-module-name">Name</Label>
          <Input className="h-8 text-xs" id="new-module-name" name="name" maxLength={255} required
            pattern=".*\S.*" title="Enter a Module name." disabled={unavailable} />
          <Label className="text-xs" htmlFor="new-module-description">Description</Label>
          <Textarea className="text-xs" id="new-module-description" name="description" rows={3}
            maxLength={5000} disabled={unavailable} />
          <div className="admin-editor-actions">
            <Button type="submit" variant="success" size="sm" className={adminListButtonClass} disabled={unavailable}>Add to Project</Button>
            <Button type="button" variant="outline" size="sm" className={adminListButtonClass} onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ProjectModulesEditor({
  projectId,
  userId,
  modules,
  enabled,
  moduleChanges,
  changes,
  disabled,
  onChange,
  onStatusChange,
  onStatusBusyChange,
}: ProjectModulesEditorProps) {
  const { showToast, ToastComponent } = useToast();
  const [expanded, setExpanded] = useState(expandedModules);
  const { moduleAdditions, moduleRemovals } = changes;
  const records = PROJECT_MODULE_TYPES.flatMap(type => modules[type].map(module => ({
    type,
    module,
  })));

  const toggleStatus = async (type: ModuleType, module: ProjectModuleRecord) => {
    const action = module.isActive ? 'Deactivate' : 'Activate';
    const warning = module.isActive ? ' Only active Modules appear after reload.' : '';
    if (disabled || !window.confirm(`${action} “${module.name}” immediately for every Project that uses it? Reset Changes cannot undo this action.${warning}`)) return;
    onStatusBusyChange(true);
    try {
      const response = await fetch(`/api/${type}?id=${module.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !module.isActive }),
      });
      if (!response.ok) {
        showToast(response.status === 401 ? 'Sign in again to change Module status.' : 'Could not change Module status.', 'error');
        return;
      }
      const result = await response.json();
      if (!result?.success || result.data?.id !== module.id || result.data.isActive !== !module.isActive) {
        throw new Error('Unconfirmed Module status');
      }
      onStatusChange(type, module.id, result.data.isActive);
      showToast(`Module ${module.isActive ? 'deactivated' : 'activated'} for all Projects.`, 'success');
    } catch {
      showToast('Module status could not be confirmed. Check its current status before trying again.', 'error');
    } finally {
      onStatusBusyChange(false);
    }
  };

  return (
    <section className="min-w-0 space-y-2" aria-label="Module assignments">
      {ToastComponent}
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto flex items-center gap-2 text-sm font-semibold">
          <Layers aria-hidden="true" className="size-4 text-cyan-700 dark:text-cyan-400" />
          Module Assignments
        </h2>
        <AddModule disabled={disabled || moduleAdditions.length >= 100} moduleChanges={moduleChanges}
          onAdd={addition => onChange({
            ...changes,
            moduleAdditions: [
              ...moduleAdditions,
              addition,
            ],
          })} />
      </div>
      <p className="text-xs text-muted-foreground">
        {!records.length && !moduleAdditions.length && 'No Modules assigned. '}
        Removing an assignment keeps the Module and its assets.
      </p>
      {Object.keys(moduleChanges).length > 0 && (
        <p className="text-xs text-amber-800 dark:text-amber-300">
          Save Changes or undo the switch in Setup before editing assignments for the same Module type.
        </p>
      )}
      {records.map(({ type, module }) => {
        const key = `${type}_module_${module.id}`;
        const { icon: Icon, color, label } = moduleConfig[type];
        const removed = moduleRemovals.find(item => item.type === type && item.moduleId === module.id);
        const switching = moduleChanges[type] !== undefined;
        const expandable = !removed && enabled[type] && module.isActive;
        const isExpanded = expandable && Boolean(expanded[key]);
        const Chevron = isExpanded ? ChevronDown : ChevronRight;
        return (
          <div key={key} className="admin-editor-panel min-w-0 rounded-xl border">
            <div className="flex flex-wrap items-center gap-2 p-2 text-xs">
              <button type="button" aria-expanded={isExpanded} disabled={!expandable}
                className="flex min-h-7 min-w-0 flex-1 items-center gap-2 rounded-md text-left hover:enabled:bg-muted/50 [@media(pointer:coarse)]:min-h-11"
                onClick={() => {
                  const next = {
                    ...expanded,
                    [key]: !isExpanded,
                  };
                  setExpanded(next);
                  remember(EXPANDED_KEY, JSON.stringify(next));
                }}>
                <Chevron className="size-4 shrink-0" aria-hidden="true" />
                <Icon className={`size-4 shrink-0 ${color}`} aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{module.name}</span>
                  {module.description && <span className="block truncate text-muted-foreground">{module.description}</span>}
                </span>
              </button>
              <Badge variant="outline">{label} #{module.id}</Badge>
              {removed ? (
                <>
                  <span className="text-amber-800 dark:text-amber-300">Pending removal</span>
                  <Button type="button" variant="outline" size="sm" className={adminListButtonClass}
                    disabled={disabled} aria-label={`Undo removing ${module.name}`} onClick={() => onChange({
                      ...changes,
                      moduleRemovals: moduleRemovals.filter(item => item !== removed),
                    })}>Undo</Button>
                </>
              ) : (
                <>
                  {switching ? <span className="text-amber-800 dark:text-amber-300">Pending {enabled[type] ? 'activation' : 'deactivation'}</span>
                    : module.isActive ? <span className="text-emerald-700 dark:text-emerald-400">Active</span>
                    : <span className="text-muted-foreground">Inactive</span>}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Actions for ${module.name}`}
                        disabled={disabled || switching}>
                        <MoreHorizontal aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem disabled={disabled || switching || !module.isActive || moduleRemovals.length >= 100}
                        onSelect={() => onChange({
                          ...changes,
                          moduleRemovals: [
                            ...moduleRemovals,
                            {
                              type,
                              moduleId: module.id,
                            },
                          ],
                        })}>
                        Remove from Project
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel className="text-xs text-muted-foreground">Immediate change</DropdownMenuLabel>
                      <DropdownMenuItem disabled={disabled || switching} onSelect={() => void toggleStatus(type, module)}>
                        {module.isActive ? 'Deactivate' : 'Activate'} for All Projects
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              )}
            </div>
            {expanded[key] && (
              <div hidden={!isExpanded}>
                <ModuleAssets projectId={projectId} userId={userId} type={type} moduleId={module.id} />
              </div>
            )}
          </div>
        );
      })}
      {moduleAdditions.map(({ type, name, description }, index) => (
        <div key={index} className="admin-editor-panel flex flex-wrap items-center gap-2 rounded-xl border p-2 text-xs">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{name}</p>
            <p className="truncate text-muted-foreground">{moduleConfig[type].label}{description && ` · ${description}`}</p>
          </div>
          <span className="text-amber-800 dark:text-amber-300">Pending addition</span>
          <Button type="button" variant="outline" size="sm" className={adminListButtonClass}
            disabled={disabled} aria-label={`Undo adding ${name}`} onClick={() => onChange({
              ...changes,
              moduleAdditions: moduleAdditions.filter((_, i) => i !== index),
            })}>Undo</Button>
        </div>
      ))}
    </section>
  );
}
