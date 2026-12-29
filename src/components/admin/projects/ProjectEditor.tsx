'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Box, CircleHelp, FolderOpen, Layers, Loader2, Trash2 } from 'lucide-react';
import { AdminWorkspaceHeader, AdminWorkspaceLink } from '@/components/admin/layout/AdminWorkspaceHeader';
import { ProjectOptions } from '@/app/admin/projects/[id]/ProjectOptions';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ConfirmAction, FormNotice, SaveDiscardActions } from '@/components/threed/shared/FormControls';
import { guardProjectNavigation } from '@/components/map/hooks/projectNavigation';
import { validId } from '@/libraries/services/project/organization';
import { PROJECT_MODULE_TITLES, PROJECT_MODULE_TYPES, type ProjectTemplateModuleType } from '@/libraries/services/project/project-templates';
import { ProjectTerrainSummary } from './ProjectTerrainSummary';
import { ProjectArchitectureSummary } from './ProjectArchitectureSummary';
import { ProjectWeatherSettings } from './ProjectWeatherSettings';
import { ProjectCalibration } from './ProjectCalibrationPoints';
import { ProjectConfigurations } from './ProjectConfigurations';
import { ProjectMeasurementUnits } from '@/components/project/ProjectMeasurementUnits';
import { ProjectDetailsCard, ProjectDetailsFields, ProjectFeaturedImage, ProjectModuleFields } from './ProjectDetailsFields';
import { ProjectEditTabs } from './ProjectEditTabs';
import { ProjectModulesEditor } from './ProjectModulesEditor';
import { ProjectOrganizationFields } from './ProjectOrganizationFields';
import {
  assignedIds,
  dirtyTabs,
  EditorValidationError,
  newProject,
  projectDraft,
  projectRequest,
  retainNewerEdits,
  type EditorData,
  type EditorProject,
  type EditorTab,
  type ProjectDraft,
} from './project-editor-draft';
import { loadOrganization, loadProject, ProjectSaveError, saveProject } from './project-editor-requests';

function EditorHeader({ project }: { project: EditorProject }) {
  const [help, setHelp] = useState(false);
  return (
    <AdminWorkspaceHeader icon={FolderOpen} iconColor="blue" showModuleAlbums={false}
      title={project.id === null ? 'Add Project' : project.name} description="Manage Project details, access, Modules and settings.">
      {project.id !== null && <>
        <span className="text-xs text-muted-foreground">#{project.id}</span>
        <Badge variant={project.isActive ? 'default' : 'secondary'}>{project.isActive ? 'Active' : 'Inactive'}</Badge>
        <Badge variant="outline">{project.isPublic ? 'Public' : 'Private'}</Badge>
        <TooltipProvider delayDuration={200}><Tooltip open={help} onOpenChange={setHelp}>
          <TooltipTrigger asChild>
            <Button type="button" variant="ghost" size="icon" className="threed-field-help size-6 shrink-0 text-muted-foreground"
              aria-label="Project Information" onClick={() => setHelp(open => !open)}>
              <CircleHelp aria-hidden="true" className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent className="space-y-2 break-words font-normal">
            <p>{project.description || 'No description provided'}</p>
            <dl className="space-y-1">
              <div><dt className="inline font-semibold">ID: </dt><dd className="inline">{project.id}</dd></div>
              <div><dt className="inline font-semibold">Slug: </dt><dd className="inline">{project.slug}</dd></div>
              {project.createdAt && <div><dt className="inline font-semibold">Created: </dt><dd className="inline">{new Date(project.createdAt).toLocaleDateString()}</dd></div>}
            </dl>
          </TooltipContent>
        </Tooltip></TooltipProvider>
      </>}
      <div className="ml-auto flex flex-wrap gap-1.5">
        <AdminWorkspaceLink href="/admin/projects" icon={FolderOpen}>All Projects</AdminWorkspaceLink>
        {project.id !== null && <AdminWorkspaceLink href={`/dashboard/scene?projectId=${project.id}`} icon={Box}>Open Project Scene</AdminWorkspaceLink>}
      </div>
    </AdminWorkspaceHeader>
  );
}

export function ProjectEditor({ projectId }: { projectId?: number }) {
  const { data: session, status } = useSession();
  const owner = session?.user?.id;
  const router = useRouter();
  useEffect(() => {
    if (status === 'unauthenticated') router.push('/auth/sign-in');
  }, [status, router]);
  if (!owner) return <p role="status">{status === 'loading' ? 'Loading account…' : 'Sign in to manage Projects.'}</p>;
  if (projectId === undefined) return <ProjectEditorForm key={owner} initial={newProject(owner)} />;
  if (!validId(projectId)) return <p role="alert">Invalid Project number.</p>;
  return <OwnedProject key={owner + ':' + projectId} id={projectId} owner={owner} />;
}

function OwnedProject({ id, owner }: { id: number; owner: string }) {
  const [data, setData] = useState<EditorData>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    setError('');
    void loadProject(id, owner, request.signal).then(value => {
      if (!request.signal.aborted) setData(value);
    }).catch(reason => {
      if (!request.signal.aborted) setError(reason instanceof Error ? reason.message : 'Could not load the Project.');
    });
    return () => request.abort();
  }, [id, owner, attempt]);
  if (error) return <div className="space-y-2">
    <p role="alert">{error}</p>
    <div className="flex gap-2">
      <Button variant="outline" size="sm" onClick={() => setAttempt(value => value + 1)}>Retry</Button>
      <AdminWorkspaceLink href="/admin/projects" icon={FolderOpen}>All Projects</AdminWorkspaceLink>
    </div>
  </div>;
  if (!data) return <p role="status" className="flex gap-2 text-sm"><Loader2 className="size-4 animate-spin" />Loading Project…</p>;
  return <ProjectEditorForm initial={data} />;
}

export function ProjectEditorForm({ initial }: { initial: EditorData }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const { project, modules, organization } = data;
  const creating = project.id === null;
  const prefix = creating ? 'new-project' : 'edit';
  const saved = useMemo(() => projectDraft(data), [data]);
  const [draft, setDraft] = useState(saved);
  const [tab, setTab] = useState('setup');
  const [optionsVisited, setOptionsVisited] = useState(false);
  const [modulesVisited, setModulesVisited] = useState(false);
  const [operation, setOperation] = useState<'save' | 'reload' | 'delete' | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [conflict, setConflict] = useState<NonNullable<EditorData['organization']>>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const leaving = useRef(false);
  const changed = dirtyTabs(saved, draft);
  const dirty = Object.values(changed).some(Boolean);
  const busy = operation !== null || statusBusy;
  const calibrationChanged = JSON.stringify(draft.calibration) !== JSON.stringify(saved.calibration);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    function openWeather() {
      if (window.location.hash !== '#weather-settings') return;
      const weather = document.getElementById('weather-settings');
      if (!(weather instanceof HTMLDetailsElement)) return;
      setTab('advanced');
      weather.open = true;
      requestAnimationFrame(() => weather.scrollIntoView({ block: 'center' }));
    }
    openWeather();
    window.addEventListener('hashchange', openWeather);
    return () => window.removeEventListener('hashchange', openWeather);
  }, []);
  useEffect(() => {
    if (!dirty && !busy) return;
    return guardProjectNavigation(
      () => !leaving.current,
      () => leaving.current || (!busy && window.confirm('Discard unsaved Project changes?')),
      () => {},
    );
  }, [dirty, busy]);

  function selectTab(value: string) {
    setTab(value);
    if (value === 'options') setOptionsVisited(true);
    if (value === 'modules') setModulesVisited(true);
  }

  function change<K extends keyof ProjectDraft>(key: K, value: ProjectDraft[K] | ((previous: ProjectDraft[K]) => ProjectDraft[K])) {
    setDraft(current => ({
      ...current,
      [key]: typeof value === 'function' ? value(current[key]) : value,
    }));
    setMessage('');
    setError('');
  }

  function reveal(tab: EditorTab, field?: HTMLElement | null) {
    selectTab(tab);
    if (!field) return;
    let details = field.closest('details');
    while (details) {
      details.open = true;
      details = details.parentElement?.closest('details') ?? null;
    }
    requestAnimationFrame(() => {
      field.focus();
      field.scrollIntoView({ block: 'center' });
    });
  }

  async function run(action: NonNullable<typeof operation>) {
    if (busy || request.current || leaving.current) return;
    if (action === 'reload' && dirty && !window.confirm('Discard all unsaved changes and reload the Project?')) return;
    if (action === 'save') {
      if (!dirty || conflict) return;
      const invalid = root.current?.querySelector<HTMLInputElement>(':is(.project-edit-setup, .project-edit-advanced) :is(input, select, textarea):invalid');
      if (invalid) {
        reveal(invalid.closest('.project-edit-advanced') ? 'advanced' : 'setup', invalid);
        setError(invalid.validationMessage);
        return;
      }
    }
    const controller = new AbortController();
    const { signal } = controller;
    request.current = controller;
    setError('');
    setMessage('');
    setOperation(action);
    try {
      if (action === 'delete' && project.id !== null) {
        const response = await fetch('/api/project?id=' + project.id, {
          method: 'DELETE',
          signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.success || result.data?.id !== project.id) {
          throw new Error(result?.error || 'Deletion could not be confirmed. Check All Projects.');
        }
        if (!signal.aborted) {
          leaving.current = true;
          router.replace('/admin/projects');
        }
        return;
      }
      if (action === 'reload' && project.id !== null) {
        const latest = await loadProject(project.id, project.userId, signal);
        const modulesChanged = changed.modules || Object.keys(draft.moduleChanges).length > 0;
        if ((!latest.modules && modulesChanged) || (!latest.weather && data.weather && changed.advanced) ||
          (!latest.organization && changed.options)) throw new Error('Could not reload all edited sections. Your draft is retained.');
        setData(latest);
        setDraft(projectDraft(latest));
        setConflict(undefined);
        setMessage('Latest Project loaded.');
        return;
      }
      const body = projectRequest(data, saved, draft);
      const result = await saveProject(data, body, signal);
      if (signal.aborted) return;
      if (creating) {
        leaving.current = true;
        router.push('/admin/projects/' + result.project.id);
        return;
      }
      const { markerCount, ...confirmed } = result;
      setData(confirmed);
      setDraft(current => retainNewerEdits(current, draft, projectDraft(confirmed)));
      setMessage(markerCount === undefined ? 'Project changes saved.'
        : `Project saved. GPS coordinates updated for ${markerCount} ${markerCount === 1 ? 'marker' : 'markers'}.`);
    } catch (reason) {
      if (signal.aborted) return;
      if (reason instanceof EditorValidationError) {
        reveal(reason.tab, root.current?.querySelector<HTMLElement>(reason.selector));
      }
      if (reason instanceof ProjectSaveError && reason.status === 409 && changed.options && organization && project.id !== null) {
        const latest = await loadOrganization(project.id, signal).catch(() => null);
        if (signal.aborted) return;
        if (latest && latest.revision > organization.revision) {
          setConflict(latest);
          selectTab('options');
          setError('No changes saved. Compare the organization details in Management to continue.');
          return;
        }
      }
      setError(reason instanceof Error ? reason.message : 'Could not complete the request. Your edits are retained.');
    } finally {
      request.current = null;
      if (!signal.aborted && !leaving.current) {
        setOperation(null);
        setConfirmDelete(false);
      }
    }
  }

  const locked = (type: ProjectTemplateModuleType) => draft.assignments.moduleAdditions.some(item => item.type === type) ||
    draft.assignments.moduleRemovals.some(item => item.type === type);
  const initiallyEnabled = (type: ProjectTemplateModuleType) => creating ? type === 'threed' : assignedIds(data, type).length > 0;
  const enabled = (type: ProjectTemplateModuleType) => draft.moduleChanges[type] ?? (creating ? initiallyEnabled(type) :
    draft.assignments.moduleAdditions.some(item => item.type === type) ||
    assignedIds(data, type).some(id => !draft.assignments.moduleRemovals.some(item => item.type === type && item.moduleId === id)));
  const moduleSummary = creating || modules
    ? PROJECT_MODULE_TYPES.filter(enabled).map(type => PROJECT_MODULE_TITLES[type]).join(', ') || 'None selected'
    : 'Modules unavailable';
  const status = operation === 'save' ? (creating ? 'Creating Project…' : 'Saving Project…')
    : operation === 'reload' ? 'Reloading Project…' : operation === 'delete' ? 'Deleting Project…'
    : dirty ? 'Unsaved Project changes' : message || (creating ? 'Enter Project details to create your Project.' : 'Project unchanged');

  return <div ref={root} className="project-editor min-w-0 space-y-2">
    <EditorHeader project={project} />
    <Tabs value={tab} onValueChange={selectTab} className="gap-2">
      <ProjectEditTabs owner changed={changed} />
      <TabsContent value="setup" forceMount className="data-[state=inactive]:hidden">
        <form className="project-edit-setup grid min-w-0 items-start gap-2 lg:grid-cols-2" noValidate
          onSubmit={event => {
            event.preventDefault();
            void run('save');
          }}>
          <div className="min-w-0 [&_[data-slot=card-content]]:px-3 [&_[data-slot=card-header]]:px-3">
            <ProjectDetailsCard>
              <ProjectDetailsFields value={draft.details} onChange={value => change('details', value)} disabled={busy} idPrefix={prefix}>
                <ProjectMeasurementUnits value={draft.configuration.measurementUnits} disabled={busy}
                  onChange={measurementUnits => change('configuration', previous => ({
                    ...previous,
                    measurementUnits,
                  }))} />
              </ProjectDetailsFields>
              {creating || modules ? <div className="project-module-switches text-xs">
                <ProjectModuleFields idPrefix={prefix} disabled={busy} isEnabled={enabled} isLocked={locked}
                  onChange={(type, checked) => {
                    const next = { ...draft.moduleChanges };
                    if (checked === initiallyEnabled(type)) delete next[type];
                    else next[type] = checked;
                    change('moduleChanges', next);
                  }} />
                {PROJECT_MODULE_TYPES.some(locked) && <p className="mt-1 text-muted-foreground">
                  Save or undo pending assignments in Modules and Assets to unlock the affected switches.
                </p>}
              </div> : <p role="alert" className="text-xs">Modules unavailable. Reload Project to try again.</p>}
            </ProjectDetailsCard>
          </div>
          <ProjectFeaturedImage value={draft.details.featured_image} disabled={busy} idPrefix={prefix}
            onChange={featured_image => change('details', previous => ({
              ...previous,
              featured_image,
            }))} />
        </form>
      </TabsContent>
      <TabsContent value="modules" forceMount className="min-w-0 space-y-2 data-[state=inactive]:hidden">
        {creating || modules ? <>
          {creating && <div className="space-y-2 rounded-lg border bg-card p-3 text-xs">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Layers aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-400" />Project Modules
            </h2>
            <p>{moduleSummary}</p>
            <p className="text-muted-foreground">Create the Project to assign Assets.</p>
            <Button type="button" variant="outline" size="sm" className="project-secondary-action h-7 text-xs" onClick={() => {
              selectTab('setup');
              requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('[role="tab"][data-state="active"]')?.focus());
            }}>Choose Modules in Setup</Button>
          </div>}
          {modulesVisited && modules && project.id !== null && <ProjectModulesEditor key={project.id}
            projectId={project.id} userId={project.userId} modules={modules} moduleChanges={draft.moduleChanges}
            changes={draft.assignments} disabled={busy} onChange={value => change('assignments', value)}
            enabled={{
              threed: enabled('threed'),
              multimedia: enabled('multimedia'),
              traffic: enabled('traffic'),
            }}
            onStatusBusyChange={setStatusBusy}
            onStatusChange={(type, id, isActive) => setData(current => ({
              ...current,
              modules: current.modules && {
                ...current.modules,
                [type]: current.modules[type].map(row => row.id === id ? {
                  ...row,
                  isActive,
                } : row),
              },
            }))} />}
        </> : <p role="alert" className="text-xs">Modules unavailable. Reload Project to try again.</p>}
      </TabsContent>
      <TabsContent value="options" forceMount className="min-w-0 space-y-2 data-[state=inactive]:hidden">
        <div className={creating || !project.isActive ? 'min-w-0' : 'grid min-w-0 items-start gap-2 lg:grid-cols-2'}>
          {optionsVisited && project.id !== null && project.isActive !== false && <ProjectOptions preserveDraft={dirty || busy} project={{
            id: project.id,
            name: project.name,
          }} />}
          {organization ? <ProjectOrganizationFields draft={draft.organization} disabled={busy}
            onChange={value => change('organization', value)} conflict={conflict?.details}
            resolve={keep => {
              if (!conflict) return;
              const latest = {
                ...data,
                organization: conflict,
              };
              setData(latest);
              if (!keep) change('organization', projectDraft(latest).organization);
              setConflict(undefined);
              setError('');
            }} /> : <p className="text-xs">{project.isActive === false
              ? 'Activate and save this Project to edit its organization.'
              : 'Organization unavailable. Reload Project to try again.'}</p>}
        </div>
        {creating && <p className="text-xs text-muted-foreground">Sharing, comments and history are available after you create the Project.</p>}
        {project.id !== null && <div className="flex flex-wrap items-center gap-2 border-t pt-2">
          <Button type="button" variant="outline" size="sm" disabled={busy || dirty}
            className="project-secondary-action h-7 text-xs text-destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2 aria-hidden="true" className="size-3.5" />Delete Project
          </Button>
          {dirty && <p className="text-xs text-muted-foreground">Save or reset changes before deleting this Project.</p>}
        </div>}
      </TabsContent>
      <TabsContent value="advanced" forceMount className="min-w-0 data-[state=inactive]:hidden">
        <ProjectConfigurations project={project} saved={saved.configuration} draft={draft.configuration}
          disabled={busy} onChange={value => change('configuration', previous => ({
            ...previous,
            ...value,
          }))} onSave={() => void run('save')}
          calibrationFields={<ProjectCalibration value={draft.calibration} altitude={project.originAltitude}
            changed={calibrationChanged} disabled={busy} onChange={value => change('calibration', value)} />}
          terrainSummary={project.id !== null && <ProjectTerrainSummary projectId={project.id} />}
          architectureSummary={project.id !== null && <ProjectArchitectureSummary projectId={project.id} config={project.config} />}
          weatherFields={<ProjectWeatherSettings creating={creating} saved={data.weather} draft={draft.weather}
            disabled={busy} onChange={value => change('weather', value)} />} />
      </TabsContent>
    </Tabs>
    <div className="project-setup-actions min-w-0 rounded-lg border p-2">
      <div className="min-w-0 flex-1 basis-40 [&_p]:text-xs">
        <FormNotice error={error} status={status} />
      </div>
      <SaveDiscardActions busy={operation === 'save'} disabled={busy || !dirty || Boolean(conflict)}
        discardDisabled={busy || !dirty} saveLabel={creating ? 'Create Project' : 'Save Changes'}
        onSave={() => void run('save')} discardLabel="Reset Changes" onDiscard={() => {
          const latest = conflict ? {
            ...data,
            organization: conflict,
          } : data;
          setData(latest);
          setDraft(projectDraft(latest));
          setConflict(undefined);
          setError('');
          setMessage('');
        }}>
        {!creating && <Button type="button" variant="outline" disabled={busy} onClick={() => void run('reload')}>Reload Project</Button>}
      </SaveDiscardActions>
    </div>
    {confirmDelete && <ConfirmAction title={`Delete Project #${project.id}?`} confirmLabel="Delete Project"
      busy={busy} onConfirm={() => void run('delete')} onCancel={() => setConfirmDelete(false)}>
      This permanently deletes “{project.name}” and its Project-owned content.
    </ConfirmAction>}
  </div>;
}
