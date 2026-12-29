'use client';

import type { ReactNode } from 'react';
import { Monitor, Settings2, Search } from 'lucide-react';
import { SceneAppearanceFields } from '@/components/project/SceneAppearanceFields';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { ProjectMetaTagsFields } from './ProjectMetaTagsFields';
import { readProjectSetup, readThreeDProjectViewStateFromConfig, type ProjectViewMode } from '@/libraries/services/threed/markers/project-view-state-core';
import { configurationChanges, type Settings, type EditorProject } from './project-editor-draft';

export function ProjectConfigurations({
  project, disabled, weatherFields, calibrationFields, terrainSummary, architectureSummary,
  saved, draft, onChange, onSave,
}: {
  project: EditorProject;
  disabled: boolean;
  weatherFields: ReactNode;
  calibrationFields: ReactNode;
  terrainSummary?: ReactNode;
  architectureSummary?: ReactNode;
  saved: Settings;
  draft: Settings;
  onChange: (changes: Partial<Settings>) => void;
  onSave: () => void;
}) {
  const creating = project.id === null;
  const baseline = project.config;
  const patch = configurationChanges(saved, draft);
  const view = readThreeDProjectViewStateFromConfig(baseline);
  const scene = view?.threeD;
  const invalidWorkspace = !view && Boolean((baseline as { threeDViewState?: unknown } | null)?.threeDViewState);
  const sceneUnavailable = invalidWorkspace || Boolean(view && !scene);
  const source = view ? 'Saved view' : readProjectSetup(baseline) ? 'Project Setup' : 'Default';
  const canvasSource = patch.threeD?.environment !== undefined ? 'Unsaved' : source;
  const lightingSource = patch.threeD?.sunlight !== undefined ? 'Unsaved' : scene && !scene.sunlight ? 'Default' : source;
  const cameraSource = patch.cameraMode !== undefined || patch.threeD?.autoRotate !== undefined || patch.threeD?.showGizmo !== undefined
    ? 'Unsaved' : source;
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => onChange({ [key]: value });
  const selectClass = 'project-setup-field';
  return <form className="project-edit-advanced grid min-w-0 items-start gap-2 lg:grid-cols-2" noValidate
    onSubmit={event => {
      event.preventDefault();
      onSave();
    }}>
    <div className="min-w-0 space-y-2">
      <details open={invalidWorkspace} className="rounded-lg border">
        <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">
          <Monitor aria-hidden="true" className="mr-2 inline size-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
          Workspace Preferences
          <ModelFieldHelp label="View Mode">View Mode records the workspace layout. Opening a Scene uses the view in its link or starts in Design.</ModelFieldHelp>
        </summary>
        {invalidWorkspace && <p role="status" className="px-3 pb-2 text-xs">The saved workspace could not be read. Review it before editing workspace settings.</p>}
        <fieldset disabled={disabled || invalidWorkspace} className="grid min-w-0 gap-3 px-3 pb-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">View Mode
            <select aria-label="Saved View Mode" className={selectClass} value={draft.viewMode} onChange={event => set('viewMode', event.target.value as ProjectViewMode)}>
              <option value="design">Design</option>
              <option value="3d">3D</option>
              <option value="2d">2D</option>
              <option value="combined">Combined</option>
            </select>
          </label>
          {view && <p className="self-end pb-2 text-xs text-muted-foreground">Last saved {new Date(view.savedAt).toLocaleString()}</p>}
        </fieldset>
      </details>
      {weatherFields}
      {calibrationFields}
    </div>
    <div className="min-w-0 space-y-2">
      <details id="project-configurations" className="project-appearance-card min-w-0 rounded-lg border">
        <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">
          <Settings2 aria-hidden="true" className="mr-2 inline size-4 shrink-0 text-violet-600 dark:text-violet-400" />
          Scene Appearance
          <ModelFieldHelp label="Scene Appearance">Badges show the source of each setting. Open Project Scene to edit the graphics label, light levels, Terrain lighting and field of view in Scene Setup.</ModelFieldHelp>
        </summary>
        <fieldset disabled={disabled} className="min-w-0 space-y-2 px-2 pb-2">
          {sceneUnavailable && <p role="status" className="text-sm text-muted-foreground">
            {invalidWorkspace ? 'The saved Scene settings could not be read.' : 'Save a 3D Scene view to configure its environment.'}
          </p>}
          {!creating && !sceneUnavailable && (
            <p className="text-xs text-muted-foreground">
              For lighting intensity, graphics and field of view, <a className="underline" href={`/dashboard/scene?projectId=${project.id}`}>open the Project Scene</a> and choose Scene &gt; Scene Setup.
            </p>
          )}
          <SceneAppearanceFields
            compactAdmin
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
              details: <>
                {!sceneUnavailable && terrainSummary}
                {scene && <p className="text-xs text-muted-foreground">Manage placement and Level Colors in <a className="underline" href="/admin/threed/terrains">Admin Terrains</a>.</p>}
              </>,
            }}
          />
          {/* Keep the read-only assignment reachable when the saved view disables Ground controls. */}
          {sceneUnavailable && terrainSummary}
          {architectureSummary}
        </fieldset>
      </details>
      <details className="rounded-lg border">
        <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">
          <Search aria-hidden="true" className="mr-2 inline size-4 text-teal-600 dark:text-teal-400" />
          Search and Social Sharing
        </summary>
        <ProjectMetaTagsFields value={draft.metaTags} onChange={value => set('metaTags', value)} disabled={disabled} />
      </details>
    </div>
  </form>;
}
