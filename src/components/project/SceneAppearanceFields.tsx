'use client';

import { useId, useState, type ChangeEvent, type FocusEvent, type ReactNode } from 'react';
import { Camera, Globe, Layers, LockKeyhole, RotateCcw, Sun } from 'lucide-react';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { resolveThreeDEnvironmentPreset, THREE_D_ENVIRONMENT_PRESETS } from '@/libraries/services/threed/environment-presets';
import {
  DEFAULT_SCENE_CAMERA_FOV,
  sceneVisualControls,
  type ProjectCameraMode,
  type ProjectThreeDViewState,
  type ProjectVector3,
  type SceneVisualSettings,
} from '@/libraries/services/threed/markers/project-view-state-core';

type TerrainLighting = NonNullable<ProjectThreeDViewState['terrainLighting']>;
type Section = 'canvas' | 'lighting' | 'camera';
type Toggle = 'autoRotate' | 'showGizmo' | 'showGrid' | 'showSimulations' | 'designTransparency';
type Appearance = Record<Toggle, boolean> & {
  environment: string;
  cameraMode: ProjectCameraMode;
  azimuth: string | number;
  elevation: string | number;
  interiorView?: ProjectThreeDViewState['interiorView'];
  activeLayers: readonly string[];
};

// Only the Scene has a renderer and the full snapshot Save. Admin can inspect
// these values without introducing them into the Project configuration draft.
interface LiveControls {
  exteriorOptions: ReactNode;
  settings: SceneVisualSettings;
  onAdjustment: (key: keyof SceneVisualSettings, value: number) => void;
  reducedGraphics: boolean;
  showGraphicsBackend: boolean;
  onShowGraphicsBackend: (value: boolean) => void;
  cameraFov: number;
  onCameraFov: (value: number) => void;
  terrainLighting: TerrainLighting;
  onTerrainLighting?: (mode: TerrainLighting) => void;
  reset: Record<Section, () => void>;
}

type Dimension = 'size' | 'height';
type GroundControls = {
  enabled: boolean;
  onEnabled: (enabled: boolean) => void;
  details: ReactNode;
} & ({
  size: string;
  height: string;
  onDraft: (key: Dimension, text: string) => void;
} | {
  size: number;
  height: number;
  available: boolean;
  unitLabel: string;
  unitsPerSceneUnit: number;
  onCommit: (key: Dimension, amount: number) => void;
  onInvalid: (min: number, max: number) => void;
});

export interface SceneAppearanceProps {
  value: Appearance;
  saved?: ProjectThreeDViewState;
  live?: LiveControls;
  compactAdmin?: boolean;
  source?: Record<Section, string>;
  disabled: boolean;
  unavailable?: boolean;
  invalidWorkspace?: boolean;
  availableLayers?: readonly string[];
  onEnvironment: (key: string) => void;
  onAngle: (key: 'azimuth' | 'elevation', input: string) => void;
  onCameraMode?: (mode: ProjectCameraMode) => void;
  toggles: Partial<Record<Toggle, (checked: boolean) => void>>;
  onLayer: (id: string, enabled: boolean) => void;
  onInteriorView: (value: NonNullable<Appearance['interiorView']>) => void;
  ground: GroundControls;
}

const layers = [
  ['beds', 'Beds'],
  ['characters', 'Characters'],
  ['farmbots', 'FarmBots'],
  ['models', 'Models'],
  ['plantings', 'Plantings'],
  ['designs', 'Designs'],
] as const;

function coordinates(point: ProjectVector3) {
  const format = (number: number) => Number(number.toFixed(4));
  return `X ${format(point.x)} · Y ${format(point.y)} · Z ${format(point.z)}`;
}

function Origin({ name, section, inactive, sceneOnly }: {
  name?: string;
  section?: string;
  inactive?: boolean;
  sceneOnly?: boolean;
}) {
  return <>
    {sceneOnly && <span className="inline-flex self-center text-muted-foreground" title="Edit in Dashboard Scene Setup">
      <LockKeyhole className="size-3" aria-hidden="true" />
      <span className="sr-only">Edit in Dashboard Scene Setup</span>
    </span>}
    {name && name !== section && <span className="text-xs font-normal text-muted-foreground">{name}</span>}
    {inactive && <span className="text-xs font-normal text-muted-foreground">Inactive</span>}
  </>;
}

export function SceneAdjustment({ label, value, min, max, step = 0.05, disabled, onChange, onDraft, origin, section, inactive }: {
  label: string;
  value: number | string;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  onChange?: (value: number) => void;
  onDraft?: (text: string) => void;
  origin?: string;
  section?: string;
  inactive?: boolean;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  // Admin retains the exact input string for native form validation. Scene
  // previews accept finite numbers only, reverting an invalid draft on blur.
  const input = onDraft ? value : draft ?? value;
  const invalid = input === '' || !Number.isFinite(Number(input)) || Number(input) < min || Number(input) > max;
  const locked = disabled || inactive || (!onChange && !onDraft);
  return <div data-appearance-field={label.replace(/ \(°\)$/, '')} data-origin={origin} data-inactive={inactive}>
    <div className="project-setup-adjustment">
      <label className="flex flex-wrap items-baseline gap-x-2" htmlFor={id}>
        {label}<Origin name={origin} section={section} inactive={inactive} sceneOnly={!onChange && !onDraft} />
      </label>
      <Slider min={min} max={max} step={step} value={[Math.min(max, Math.max(min, Number(value) || 0))]} disabled={locked}
        onValueChange={([amount]) => onDraft ? onDraft(String(amount)) : onChange?.(amount)}
        className="h-6 min-w-0 cursor-pointer data-disabled:cursor-default"
        trackClassName="bg-foreground/20" rangeClassName="bg-cyan-600 dark:bg-cyan-400"
        thumbProps={{
          'aria-label': label + ' slider',
          'aria-disabled': locked,
          className: 'size-3.5 border-2 border-cyan-600 dark:border-cyan-300',
        }} />
      <input id={id} type="number" aria-label={label} min={min} max={max} step="any" required={Boolean(onDraft)}
        disabled={locked} className="project-setup-field h-8 px-1.5 text-right tabular-nums aria-invalid:border-amber-500"
        aria-invalid={invalid} value={input}
        onChange={event => {
          if (onDraft) return onDraft(event.target.value);
          const { value: text, valueAsNumber: n } = event.currentTarget;
          setDraft(text);
          if (Number.isFinite(n) && n >= min && n <= max) onChange?.(n);
        }}
        onKeyDown={event => {
          if (!onDraft && event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        onBlur={() => setDraft(null)} />
    </div>
    {invalid && <p role="alert" className="text-right text-xs text-amber-700 dark:text-amber-300">Enter {min} to {max}.</p>}
  </div>;
}

function SceneToggle({ label, checked, onChange, disabled, origin, section }: {
  label: string;
  checked: boolean;
  onChange?: (value: boolean) => void;
  disabled?: boolean;
  origin?: string;
  section?: string;
}) {
  return <label className="project-setup-toggle" data-appearance-field={label} data-origin={origin}>
    <input type="checkbox" className="size-4 shrink-0 accent-cyan-600" disabled={disabled || !onChange}
      aria-label={label} checked={checked} onChange={event => onChange?.(event.target.checked)} />
    {label}
    <Origin name={origin} section={section} sceneOnly={origin !== undefined && !onChange} />
  </label>;
}

function GroundFields({ ground, disabled }: { ground: GroundControls; disabled: boolean }) {
  // Admin validates raw strings with the rest of its form. The live Scene
  // converts display units only on blur so intermediate edits never resize it.
  const draft = 'onDraft' in ground;
  const editable = !disabled && (draft || ground.available);
  const unit = draft ? 'Scene Units' : ground.unitLabel;
  const scale = draft ? 1 : ground.unitsPerSceneUnit;
  function dimension(key: Dimension, label: string, min: number, max: number) {
    const initial = draft ? undefined : Number((ground[key] * scale).toFixed(6));
    return <label className="flex min-w-0 flex-col justify-between gap-1">{label} ({unit})
      <input type="number" step="any" className="project-setup-field" min={min * scale} max={max * scale}
        key={draft ? key : [key, ground[key], scale].join(':')}
        disabled={!editable || (!draft && !ground.enabled)}
        {...(draft ? {
          required: true,
          value: ground[key],
          onChange: (event: ChangeEvent<HTMLInputElement>) => ground.onDraft(key, event.target.value),
        } : {
          defaultValue: initial,
          onBlur: (event: FocusEvent<HTMLInputElement>) => {
            const value = event.currentTarget.valueAsNumber / scale;
            if (Number.isFinite(value) && value >= min && value <= max) {
              ground.onCommit(key, value);
            } else {
              event.currentTarget.value = String(initial);
              ground.onInvalid(min, max);
            }
          },
        })} />
    </label>;
  }
  return <>
    <div className="project-setup-pair">
      {dimension('size', 'Ground Size', 10, 2000)}
      {dimension('height', 'Ground Height', -1000, 1000)}
    </div>
    <SceneToggle label="Extra Ground Plane" checked={ground.enabled} disabled={!editable} onChange={ground.onEnabled} />
    {ground.details}
  </>;
}

export function SceneAppearanceFields(props: SceneAppearanceProps) {
  const { value, saved, live, source, disabled, unavailable } = props;
  const visual = live?.settings ?? saved?.visualSettings;
  const sun = visual?.sun ?? sceneVisualControls.sun.initial;
  const ambient = visual?.ambient ?? sceneVisualControls.ambient.initial;
  const imageLighting = resolveThreeDEnvironmentPreset(value.environment).lightingPreset !== null;
  const terrainLighting = live?.terrainLighting ?? saved?.terrainLighting ?? 'scene';
  const origin = (field: unknown) => live ? undefined : field === undefined ? 'Default' : 'Saved view';
  const section = (id: Section, name: string, icon: ReactNode, help: string) => {
    const badge = id === 'camera' ? !props.invalidWorkspace : !unavailable;
    const status = badge && source?.[id];
    return <legend className="project-setup-legend flex flex-wrap items-center gap-1.5">
      {icon}
      <h3>{name}</h3>
      <ModelFieldHelp label={name}>{help}</ModelFieldHelp>
      {status && <span className={`inline-flex min-h-6 items-center rounded-md px-2 text-xs font-normal ${status === 'Unsaved'
        ? 'bg-amber-500/10 text-amber-800 dark:text-amber-200'
        : 'bg-muted text-muted-foreground'}`}>{status}</span>}
      {live && <Button type="button" size="xs" variant="outline" disabled={disabled} onClick={live.reset[id]}>
        <RotateCcw aria-hidden="true" className="size-3" />Reset {id}
      </Button>}
    </legend>;
  };
  function toggle(key: Toggle, label: string) {
    return <SceneToggle label={label} checked={value[key]} onChange={props.toggles[key]} disabled={disabled || unavailable} />;
  }
  function angle(key: 'azimuth' | 'elevation', label: string, min: number, max: number) {
    return <SceneAdjustment label={label} value={value[key]} min={min} max={max} step={1}
      disabled={disabled || unavailable}
      onDraft={live ? undefined : input => props.onAngle(key, input)}
      onChange={amount => props.onAngle(key, String(amount))} />;
  }
  function light(key: Exclude<keyof SceneVisualSettings, 'grassScale' | 'roughness'>, label: string, inactive = false) {
    const control = sceneVisualControls[key];
    return <SceneAdjustment label={label} value={visual?.[key] ?? control.initial} min={control.min} max={control.max}
      step={key === 'accentDirection' ? 1 : 0.05}
      origin={origin(visual?.[key])} section={source?.lighting} inactive={inactive} disabled={disabled}
      onChange={live && (amount => live.onAdjustment(key, amount))} />;
  }
  const panel = 'admin-editor-panel project-setup-panel';
  return <div className="project-scene-appearance min-w-0 space-y-3">
    <fieldset className={panel} disabled={unavailable} aria-label="Canvas" data-setup-section="appearance" tabIndex={-1}>
      {section('canvas', 'Canvas', <Globe aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-400" />,
        'ThreeD Default uses a plain background. Image presets also supply environment lighting. Reset canvas restores ThreeD Default and hides the graphics label.')}
      <label className="project-setup-choice flex flex-wrap items-center gap-x-3 gap-y-1">Environment preset
        <select aria-label="Scene Environment" className="project-setup-field flex-1 basis-40" disabled={disabled || unavailable}
          value={value.environment} onChange={event => props.onEnvironment(event.target.value)}>
          {THREE_D_ENVIRONMENT_PRESETS.map(preset => <option key={preset.key} value={preset.key}>{preset.label}</option>)}
        </select>
      </label>
      {!unavailable && !props.compactAdmin && <SceneToggle label="Graphics backend label" checked={live?.showGraphicsBackend ?? saved?.showGraphicsBackend ?? false}
        origin={origin(saved?.showGraphicsBackend)} section={source?.canvas} disabled={disabled} onChange={live?.onShowGraphicsBackend} />}
    </fieldset>
    <fieldset className={panel} disabled={unavailable} aria-label="Lighting">
      {section('lighting', 'Lighting', <Sun aria-hidden="true" className="size-4 text-amber-600 dark:text-amber-400" />,
        'Sun direction and elevation set the light angle. Shadows need sunlight. Image presets supply environment light. Terrain lighting applies to an assigned Terrain. Reset lighting keeps the preset, camera and Terrain.')}
      {live && !unavailable && <>
        {live.exteriorOptions}
        <p className="text-xs text-muted-foreground">Choose a starting point for sun angle, intensity, ambient light and shadows. Lower sun angles cast longer shadows and warm the light.</p>
      </>}
      {angle('azimuth', 'Sun Direction (°)', 0, 360)}
      {angle('elevation', 'Sun Elevation (°)', 5, 90)}
      {!unavailable && <>
        {!props.compactAdmin && <>
          {light('sun', 'Sun intensity')}
          {light('ambient', 'Ambient light')}
          {(imageLighting || visual?.reflections !== undefined) && light('reflections', 'Environment light', !imageLighting)}
          {light('shadow', 'Sun shadows', sun === 0 || live?.reducedGraphics)}
          <details open className="space-y-2 border-t pt-2">
            <summary className="cursor-pointer font-semibold">Architectural lighting</summary>
            <p className="text-xs text-muted-foreground">{imageLighting
              ? 'Choose ThreeD Default to use these settings.'
              : ambient === 0
                ? 'Raise Ambient light to use sky fill and the accent light.'
                : 'Sky fill softens shaded walls. Aim the accent across fascia and stone. Relief adds depth to built-in textures.'}</p>
            {light('skyFill', sceneVisualControls.skyFill.label, imageLighting || ambient === 0)}
            {light('accent', sceneVisualControls.accent.label, imageLighting || ambient === 0)}
            {light('accentDirection', sceneVisualControls.accentDirection.label, imageLighting || ambient === 0 || visual?.accent === 0)}
            {light('relief', sceneVisualControls.relief.label, imageLighting)}
          </details>
          <div className="project-setup-choice flex flex-wrap items-center gap-2" data-appearance-field="Terrain lighting" data-origin={origin(saved?.terrainLighting)}>
            <span>Terrain lighting</span>
            <Origin name={origin(saved?.terrainLighting)} section={source?.lighting} sceneOnly={!live} />
            <div role="group" aria-label="Terrain lighting" className="grid flex-1 basis-56 grid-cols-2 gap-1 rounded-lg bg-muted/70 p-1">
              {(['scene', 'palette'] as const).map(mode => <button type="button" key={mode}
                disabled={disabled || !live?.onTerrainLighting} aria-pressed={mode === terrainLighting} onClick={() => live?.onTerrainLighting?.(mode)}
                className="rounded-md border border-transparent p-1.5 text-xs font-medium enabled:hover:bg-foreground/10 aria-pressed:border-cyan-500/40 aria-pressed:bg-cyan-500/15 aria-pressed:text-cyan-800 dark:aria-pressed:text-cyan-200">
                {mode === 'scene' ? 'Scene lighting' : 'Saved colors'}
              </button>)}
            </div>
          </div>
        </>}
        {!imageLighting && sun === 0 && ambient === 0
          ? <p role="status" className="project-setup-warning">Both lights are off. {live
            ? 'Raise Sun intensity or Ambient light, or choose Reset lighting.'
            : 'Save any changes, then open Scene Setup to raise Sun intensity or Ambient light.'}</p>
          : (live?.reducedGraphics || sun === 0) && <p className="text-xs text-muted-foreground">{live?.reducedGraphics
            ? 'Reduced Graphics turns off sun shadows.'
            : 'Increase Sun intensity to see shadows.'}</p>}
        {Number(value.elevation) === 90 && <p className="text-xs text-muted-foreground">Lower the overhead sun to see its direction.</p>}
      </>}
    </fieldset>
    <fieldset className={panel} disabled={props.invalidWorkspace} aria-label="Camera">
      {section('camera', 'Camera', <Camera aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-400" />,
        'Camera Mode applies when controlling a Character. Reset camera restores a 45° field of view and turns off Auto-Rotate and Orientation Gizmo. It keeps the camera mode, position and target.')}
      <label className="project-setup-choice flex flex-wrap items-center gap-x-3 gap-y-1">Camera Mode
        <select className="project-setup-field flex-1 basis-40" aria-label="Saved Camera Mode" value={value.cameraMode}
          disabled={disabled || props.invalidWorkspace || !props.onCameraMode} onChange={event => props.onCameraMode?.(event.target.value as ProjectCameraMode)}>
          <option value="stationary">Stationary</option>
          <option value="orbit">Orbit</option>
          <option value="follow">Follow</option>
          <option value="topdown">Top Down</option>
          <option value="firstperson">First Person</option>
        </select>
      </label>
      <div className="project-setup-pair">
        {toggle('autoRotate', 'Auto-Rotate')}
        {toggle('showGizmo', 'Orientation Gizmo')}
      </div>
      {!unavailable && <>
        {!props.compactAdmin && <SceneAdjustment label="Field of view (°)" value={live?.cameraFov ?? saved?.cameraFov ?? DEFAULT_SCENE_CAMERA_FOV}
          min={1} max={179} step={1} disabled={disabled} onChange={live?.onCameraFov}
          origin={origin(saved?.cameraFov)} section={source?.camera} />}
        <div className="flex items-baseline gap-2" data-appearance-field="Zoom" data-origin={saved?.cameraZoom === undefined ? 'Default' : 'Saved view'}>
          <span>Zoom</span>
          <Origin name={saved?.cameraZoom === undefined ? 'Default' : 'Saved view'} section={source?.camera} />
          <span className="ml-auto font-medium tabular-nums">{`${saved?.cameraZoom ?? 1}×`}</span>
        </div>
        {saved && <details className="border-t pt-2 text-xs">
          <summary className="cursor-pointer font-medium">Saved position and target</summary>
          <dl className="mt-2 space-y-1 tabular-nums">
            <div className="flex flex-wrap justify-between gap-x-2"><dt className="text-muted-foreground">Position</dt><dd>{coordinates(saved.cameraPosition)}</dd></div>
            <div className="flex flex-wrap justify-between gap-x-2"><dt className="text-muted-foreground">Target</dt><dd>{coordinates(saved.cameraTarget)}</dd></div>
          </dl>
        </details>}
      </>}
    </fieldset>
    <fieldset disabled={unavailable} className={panel} data-setup-section="ground" tabIndex={-1}>
      <legend className="project-setup-legend">Ground</legend>
      <GroundFields ground={props.ground} disabled={disabled || Boolean(unavailable)} />
    </fieldset>
    {value.interiorView !== undefined && !unavailable && <fieldset className={panel}>
      <legend className="project-setup-legend">Interior view</legend>
      <label className="project-setup-choice flex flex-wrap items-center gap-x-3 gap-y-1">Interior view
        <select aria-label="Interior view" className="project-setup-field flex-1 basis-40" value={value.interiorView} disabled={disabled}
          onChange={event => props.onInteriorView(event.target.value as NonNullable<Appearance['interiorView']>)}>
          <option value="off">Normal view</option>
          <option value="cutaway">Hide roofs</option>
          <option value="paint">Hide roofs + sample paint</option>
        </select>
      </label>
      <p className="text-xs text-muted-foreground">The view preference leaves saved surface finishes unchanged.</p>
    </fieldset>}
    <fieldset disabled={unavailable} className={panel}>
      <legend className="project-setup-legend">
        <Layers aria-hidden="true" className="mr-1 inline size-4 text-cyan-600 dark:text-cyan-400" />Scene Visibility
      </legend>
      <div className="project-setup-pair">
        {toggle('showGrid', 'Grid')}
        {toggle('showSimulations', 'Simulations Panel')}
        {toggle('designTransparency', 'Transparent Design Objects')}
      </div>
      <div className="project-setup-layers flex flex-wrap gap-x-5 gap-y-2 border-t pt-2">
        {layers.map(([id, label]) => {
          const available = !props.availableLayers || props.availableLayers.includes(id);
          return <label key={id} className="flex min-h-9 items-center gap-2">
            <input type="checkbox" className="size-4 shrink-0 accent-cyan-600" disabled={disabled || unavailable || !available}
              checked={value.activeLayers.includes(id)} onChange={event => props.onLayer(id, event.target.checked)} />
            {label}{!available && <span className="text-xs text-muted-foreground">{live ? '(unavailable)' : '(not in saved view)'}</span>}
          </label>;
        })}
      </div>
    </fieldset>
  </div>;
}
