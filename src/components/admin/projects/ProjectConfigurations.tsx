'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Monitor, Ruler, Box, Settings2, Save, RotateCcw, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SceneAppearanceFields } from '@/components/project/SceneAppearanceFields';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { ProjectMeasurementUnits } from '@/components/project/ProjectMeasurementUnits';
import { ProjectMetaTagsFields } from './ProjectMetaTagsFields';
import { readProjectMetaTags } from '@/libraries/config/meta-tags';
import { projectConfigurationStamp, type ProjectConfigurationChanges, type ProjectConfigurationRequest } from '@/libraries/services/project/configuration';
import {
  DEFAULT_SCENE_SUNLIGHT,
  defaultProjectSetup,
  readProjectSetup,
  readThreeDProjectViewStateFromConfig,
  resolveProjectSimulationVisibility,
  type ProjectViewMode,
} from '@/libraries/services/threed/markers/project-view-state-core';

function settings(config: unknown) {
  const savedSetup = readProjectSetup(config);
  const setup = savedSetup ?? defaultProjectSetup();
  const view = readThreeDProjectViewStateFromConfig(config), scene = view?.threeD ?? setup.threeD;
  return {
    metaTags: readProjectMetaTags(config),
    measurementUnits: projectConfigurationStamp(config).measurementUnits,
    viewMode: view?.viewMode ?? setup.viewMode, cameraMode: view?.cameraMode ?? setup.cameraMode,
    environment: scene.environment,
    autoRotate: scene.autoRotate,
    showGrid: scene?.showGrid ?? false, showGizmo: scene?.showGizmo ?? false,
    showSimulations: resolveProjectSimulationVisibility(view?.threeD, savedSetup?.threeD),
    designTransparency: scene?.designTransparency ?? false,
    interiorView: view?.threeD?.interiorView ?? 'off' as const,

    azimuth: String(scene.sunlight?.azimuth ?? DEFAULT_SCENE_SUNLIGHT.azimuth),
    elevation: String(scene.sunlight?.elevation ?? DEFAULT_SCENE_SUNLIGHT.elevation),
    groundEnabled: scene?.ground?.enabled ?? false, groundSize: String(scene?.ground?.size ?? 200), groundHeight: String(scene?.ground?.height ?? -.1),
    activeLayers: scene?.activeLayers ?? [],
  };
}
type Settings = ReturnType<typeof settings>;
function changes(before: Settings, after: Settings): ProjectConfigurationChanges {
  const result: ProjectConfigurationChanges = {}, scene: NonNullable<ProjectConfigurationChanges['threeD']> = {};
  if (JSON.stringify(before.metaTags) !== JSON.stringify(after.metaTags)) result.metaTags = after.metaTags;
  if (before.measurementUnits !== after.measurementUnits) result.measurementUnits = after.measurementUnits;
  if (before.viewMode !== after.viewMode) result.viewMode = after.viewMode;
  if (before.cameraMode !== after.cameraMode) result.cameraMode = after.cameraMode;
  for (const key of ['environment', 'autoRotate', 'showGrid', 'showGizmo', 'showSimulations', 'designTransparency', 'interiorView'] as const) if (before[key] !== after[key]) Object.assign(scene, { [key]: after[key] });
  if (before.azimuth !== after.azimuth || before.elevation !== after.elevation) scene.sunlight = { azimuth: Number(after.azimuth), elevation: Number(after.elevation) };
  if (before.groundEnabled !== after.groundEnabled || before.groundSize !== after.groundSize || before.groundHeight !== after.groundHeight) scene.ground = { enabled: after.groundEnabled, size: Number(after.groundSize), height: Number(after.groundHeight) };
  if (JSON.stringify([...before.activeLayers].sort()) !== JSON.stringify([...after.activeLayers].sort())) scene.activeLayers = after.activeLayers;
  if (Object.keys(scene).length) result.threeD = scene;
  return result;
}

export function ProjectConfigurations({ project, disabled, onSaved, details, detailsDirty, onReset, onSave, rightColumnFooter, calibrationFields }: {
  project: { id: number | null; config?: unknown; metersPerSceneUnit: string; headingDegrees: string; originLatitude: string | null; originLongitude: string | null };
  disabled: boolean; onSaved: (config: unknown) => void;
  calibrationFields?: ReactNode;
  rightColumnFooter?: ReactNode;
  details: ReactNode; detailsDirty: boolean; onReset: () => void;
  onSave: (configuration: ProjectConfigurationRequest | undefined, signal: AbortSignal) => Promise<unknown>;
}) {
  // Keyed by Project in the parent; unrelated identity/module refreshes retain this draft.
  const creating = project.id === null;
  const [baseline, setBaseline] = useState(project.config);
  const [draft, setDraft] = useState(() => settings(project.config));
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  const controller = useRef<AbortController | null>(null);
  const saving = useRef(false);
  useEffect(() => () => controller.current?.abort(), []);
  const view = readThreeDProjectViewStateFromConfig(baseline), scene = view?.threeD;
  const invalidWorkspace = !view && Boolean((baseline as { threeDViewState?: unknown } | null)?.threeDViewState);
  const sceneUnavailable = invalidWorkspace || Boolean(view && !scene);
  const patch = changes(settings(baseline), draft), dirty = Object.keys(patch).length > 0;
  const source = view ? 'Saved view' : readProjectSetup(baseline) ? 'Project Setup' : 'Default';
  const canvasSource = patch.threeD?.environment !== undefined ? 'Unsaved' : source;
  const lightingSource = patch.threeD?.sunlight !== undefined ? 'Unsaved' : scene && !scene.sunlight ? 'Default' : source;
  const cameraSource = patch.cameraMode !== undefined || patch.threeD?.autoRotate !== undefined || patch.threeD?.showGizmo !== undefined
    ? 'Unsaved' : source;
  const projectDirty = dirty || detailsDirty;
  useEffect(() => {
    if (!projectDirty && !busy) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    const navigate = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest('a[href]');
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === '_blank' || anchor.hasAttribute('download') || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (busy || !window.confirm('Discard unsaved Project changes?')) return;
      window.removeEventListener('beforeunload', warn); window.location.assign(anchor.href);
    };
    window.addEventListener('beforeunload', warn); document.addEventListener('click', navigate, true);
    return () => { window.removeEventListener('beforeunload', warn); document.removeEventListener('click', navigate, true); };
  }, [projectDirty, busy]);
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => { setDraft(current => ({ ...current, [key]: value })); setMessage(''); };
  async function save() {
    if (saving.current || busy || disabled || !projectDirty) return;
    saving.current = true;
    setBusy(true); setError(''); setMessage('');
    controller.current = new AbortController();
    try {
      const submitted = creating ? { ...patch, threeD: { ...patch.threeD, showSimulations: draft.showSimulations } } : patch;
      const savedConfig = await onSave(creating || dirty ? { expected: projectConfigurationStamp(baseline), changes: submitted } : undefined, controller.current.signal);
      setBaseline(savedConfig); onSaved(savedConfig);
      // Keep edits made while Save was pending; acknowledge only the submitted values.
      const saved = settings(savedConfig), captured = draft;
      setDraft(current => Object.fromEntries(Object.entries(current).map(([key,value]) => [key, JSON.stringify(value) === JSON.stringify(captured[key as keyof Settings]) ? saved[key as keyof Settings] : value])) as Settings);
      setMessage(creating ? 'Project created.' : 'Project changes saved. Reopen the Project Scene to use updated settings.');
    } catch (reason) { if (!controller.current?.signal.aborted) setError(reason instanceof Error ? reason.message : 'Save failed. Your edits are retained.'); }
    finally { saving.current = false; setBusy(false); }
  }
  async function reload() {
    if (dirty && !window.confirm('Discard unsaved configuration edits and load the latest Project settings?')) return;
    setBusy(true); setError(''); controller.current = new AbortController();
    try {
      const response = await fetch(`/api/project?id=${project.id}`, { signal: controller.current.signal }); const result = await response.json();
      if (!response.ok || !result.success || result.data?.id !== project.id) throw new Error(result.error || 'Could not reload Project settings.');
      setBaseline(result.data.config); setDraft(settings(result.data.config)); onSaved(result.data.config); setMessage('Latest Project settings loaded.');
    } catch(reason) { if (!controller.current?.signal.aborted) setError(reason instanceof Error ? reason.message : 'Reload failed.'); }
    finally { setBusy(false); }
  }
  const selectClass = 'project-setup-field';
  return <form className="grid min-w-0 items-start gap-4 xl:grid-cols-2" onSubmit={event => { event.preventDefault(); void save(); }}>
    <div className="min-w-0 space-y-4">
    {details}
    <Card className="gap-0 overflow-hidden border-t-2 py-0 border-t-cyan-500/60"><CardHeader className="border-b px-4 py-2"><CardTitle className="flex min-h-7 items-center gap-2 text-lg"><Monitor aria-hidden="true" className="size-5 shrink-0 text-cyan-600 dark:text-cyan-400" />Workspace Setup<ModelFieldHelp label="Workspace Setup">Set Project units, coordinates and workspace preferences.</ModelFieldHelp></CardTitle></CardHeader><CardContent className="px-4 py-3"><fieldset disabled={disabled} className="min-w-0 space-y-4">
        <section className="space-y-3 rounded-xl border bg-muted/15 p-4"><h3 className="flex items-center gap-2 text-sm font-semibold"><Ruler aria-hidden="true" className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />Measurements and Coordinates</h3>
          <ProjectMeasurementUnits value={draft.measurementUnits} onChange={value => set('measurementUnits',value)} disabled={disabled} helpText={`Calibration: ${project.metersPerSceneUnit} metres per Scene unit · heading ${project.headingDegrees}°. Origin: ${project.originLatitude ?? 'not set'}, ${project.originLongitude ?? 'not set'}. Measurement preference changes display and inputs, preserving physical size.`} />
          {calibrationFields}
        </section>
        {invalidWorkspace && <p role="status">The saved workspace could not be read. Review it before editing workspace settings.</p>}
        <fieldset disabled={invalidWorkspace} className="grid min-w-0 gap-3 rounded-xl border bg-muted/15 p-4 sm:grid-cols-2">
          <legend className="project-setup-legend">
            <span className="inline-flex items-center gap-1.5">
              <Monitor aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-400" />
              Workspace Preferences
              <ModelFieldHelp label="View Mode">View Mode records the workspace layout. Opening a Scene uses the view in its link or starts in Design.</ModelFieldHelp>
            </span>
          </legend>
          <label className="space-y-1 text-sm">View Mode
            <select aria-label="Saved View Mode" className={selectClass} value={draft.viewMode} onChange={event => set('viewMode', event.target.value as ProjectViewMode)}>
              <option value="3d">3D</option>
              <option value="design">Design</option>
              <option value="2d">2D</option>
              <option value="combined">Combined</option>
            </select>
          </label>
          {view && <p className="self-end pb-2 text-xs text-muted-foreground">Last saved {new Date(view.savedAt).toLocaleString()}</p>}
        </fieldset>

    </fieldset></CardContent></Card>
    </div>
    <div className="min-w-0 space-y-4">
    <Card id="project-configurations" className="project-appearance-card min-w-0 gap-0 overflow-hidden border-t-2 py-0 border-t-violet-500/60">
    <CardHeader className="px-4 pb-1 pt-3">
      <CardTitle className="flex items-center gap-2 text-lg">
        <Settings2 aria-hidden="true" className="size-5 shrink-0 text-violet-600 dark:text-violet-400" />
        Scene Appearance
        <ModelFieldHelp label="Scene Appearance">Badges show the source of each setting. Open Project Scene to edit the graphics label, light levels, Terrain lighting and field of view in Scene Setup.</ModelFieldHelp>
      </CardTitle>
    </CardHeader>
    <CardContent className="space-y-2 px-4 pb-4">
      <fieldset disabled={disabled} className="min-w-0 space-y-3">
        {sceneUnavailable && <p role="status" className="text-sm text-muted-foreground">
          {invalidWorkspace ? 'The saved Scene settings could not be read.' : 'Save a 3D Scene view to configure its environment.'}
        </p>}
        <SceneAppearanceFields
          value={{
            ...draft,
            interiorView: scene ? draft.interiorView : undefined,
          }}
          saved={scene}
          disabled={disabled}
          unavailable={sceneUnavailable}
          invalidWorkspace={invalidWorkspace}
          source={{
            canvas: canvasSource,
            lighting: lightingSource,
            camera: cameraSource,
          }}
          onEnvironment={value => set('environment', value)}
          onAngle={set}
          onCameraMode={value => set('cameraMode', value)}
          onInteriorView={value => set('interiorView', value)}
          toggles={{
            autoRotate: value => set('autoRotate', value),
            showGizmo: value => set('showGizmo', value),
            showGrid: value => set('showGrid', value),
            showSimulations: value => set('showSimulations', value),
            designTransparency: value => set('designTransparency', value),
          }}
          availableLayers={scene?.availableLayers ?? scene?.activeLayers}
          onLayer={(id, enabled) => set('activeLayers', enabled ? [...draft.activeLayers, id] : draft.activeLayers.filter(key => key !== id))}
          ground={{
            enabled: draft.groundEnabled,
            size: draft.groundSize,
            height: draft.groundHeight,
            onDraft: (key, value) => set(key === 'size' ? 'groundSize' : 'groundHeight', value),
            onEnabled: value => set('groundEnabled', value),
            details: scene && <p className="text-xs text-muted-foreground">Manage placement and Level Colors in <a className="underline" href="/admin/threed/terrains">Admin Terrains</a>.</p>,
          }}
        />
      </fieldset>
    </CardContent>
  </Card>
  {rightColumnFooter}
  <ProjectMetaTagsFields value={draft.metaTags} onChange={value => set('metaTags', value)} disabled={disabled || busy} />
  </div>
  <div className="project-setup-actions min-w-0 space-y-3 rounded-xl border p-5 xl:col-span-2">
      {error && <p role="alert" className="project-setup-error">{error}</p>}
      <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{projectDirty ? 'Unsaved Project changes' : message || (creating ? 'Enter Project details to create your Project.' : 'Project unchanged')}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="success" disabled={busy || disabled || !projectDirty}>
          {busy ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <Save aria-hidden="true" className="size-4" />}
          {creating ? 'Create Project' : 'Save Changes'}
        </Button>
        <Button type="button" variant="outline" disabled={busy || disabled || !projectDirty} onClick={() => {
          setDraft(settings(baseline));
          onReset();
          setError('');
          setMessage('');
        }}>
          <RotateCcw aria-hidden="true" className="size-4" />Reset Changes
        </Button>
        {!creating && <>
          <Button type="button" variant="outline" disabled={busy || disabled} onClick={() => void reload()}>Reload Configuration</Button>
          <Button variant="outline" asChild>
            <Link href={`/dashboard/scene?projectId=${project.id}`}><Box aria-hidden="true" className="size-4" />Open Project Scene</Link>
          </Button>
        </>}
      </div>
  </div>
  </form>;
}
