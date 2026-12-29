// @ts-expect-error Native validation requires the TypeScript extension.
import { defaultDesignWorkspace, parseDesignWorkspace, type ProjectDesignWorkspaceState } from '../design/workspace-state.ts';
export { defaultDesignWorkspace, parseDesignWorkspace };
export type { ProjectDesignWorkspaceState };
// @ts-expect-error Node's native TypeScript runner requires the explicit extension.
import { parseProjectSensorSnapshot, type ProjectSensorSnapshot } from '../physics/sensor-snapshot-core.ts';
import {
  DEFAULT_THREE_D_ENVIRONMENT_PRESET_KEY,
  THREE_D_ENVIRONMENT_PRESET_KEYS,
// @ts-expect-error Node's native TypeScript runner requires the explicit extension.
} from '../environment-presets.ts';
// @ts-expect-error Node's native TypeScript runner requires the explicit extension.
import { parseProjectGroundMapTransform, type ProjectGroundMapTransform } from '../ground-maps/project-ground-map-core.ts';

export const PROJECT_VIEW_STATE_VERSION = 1 as const;

export type ProjectViewMode = '2d' | '3d' | 'combined' | 'design';
export type ProjectCameraMode = 'follow' | 'topdown' | 'firstperson' | 'orbit' | 'stationary';

const PROJECT_OVERLAY_IDS = [
  'simulations',
  'scenarios',
  'tour',
  'sceneSetup',
  'sensorGroup',
  'sensors',
  'details',
  'multimedia',
  'compass',
  'weather',
  'graphicsUsage',
] as const;

export type ProjectOverlayPositions = Partial<Record<typeof PROJECT_OVERLAY_IDS[number], {
  x: number;
  y: number;
}>>;

export interface ProjectVector3 {
  x: number;
  y: number;
  z: number;
}

export type ProjectScenarioKind = 'soccer' | 'farming';
export interface ProjectScenarioSelection {
  id: number;
  projectId: number;
  threedId?: number;
  name: string;
  threedName: string;
  setup: { version: 1; kind: ProjectScenarioKind | 'outline'; environmentMarkerId: string | null; sensorGroupId: string | null } | null;
}
export interface ProjectScenarioGuideState {
  kind: ProjectScenarioKind;
  environmentId: string;
  groupId: string;
  farmbotId: string;
}
export interface ProjectScenarioPanelState {
  panelOpen: boolean;
  selected: ProjectScenarioSelection | null;
  guide: ProjectScenarioGuideState;
}
export function emptyProjectScenarioPanelState(): ProjectScenarioPanelState {
  return { panelOpen: false, selected: null, guide: { kind: 'soccer', environmentId: '', groupId: '', farmbotId: '' } };
}

export interface ProjectScenarioRuntimeState {
  projectId: number;
  active: { projectId: number; name: string; kind: ProjectScenarioKind; environmentName: string; groupId: string; groupName: string;
    scenarioId?: number; threedId?: number; environmentMarkerId?: string } | null;
  instructionVisible: boolean;
  sensorsVisible: boolean;
}

export const DEFAULT_SCENE_CAMERA_FOV = 45;
export const DEFAULT_SCENE_SUNLIGHT = {
  azimuth: 0,
  elevation: 45,
} as const;

export const sceneVisualControls = {
  sun: { label: 'Sun intensity', min: 0, max: 4, initial: 1.2 },
  ambient: { label: 'Ambient light', min: 0, max: 3, initial: 1 },
  reflections: { label: 'Environment lighting on materials', min: 0, max: 3, initial: 1 },
  shadow: { label: 'Sun shadow strength', min: 0, max: 1, initial: 1 },
  skyFill: {
    label: 'Sky fill',
    min: 0,
    max: 1,
    initial: 0.45,
  },
  accent: {
    label: 'Accent light',
    min: 0,
    max: 1,
    initial: 0.55,
  },
  accentDirection: {
    label: 'Accent direction (°)',
    min: 0,
    max: 360,
    initial: 120,
  },
  relief: {
    label: 'Surface relief',
    min: 0,
    max: 3,
    initial: 1.6,
  },
  grassScale: { label: 'Procedural grass tile size (m)', min: 1, max: 16, initial: 4 },
  roughness: { label: 'Grass material roughness', min: 0, max: 1, initial: 0.85 },
} as const;

export type SceneVisualSettings = Partial<Record<keyof typeof sceneVisualControls, number>>;

function parseSceneVisualSettings(value: unknown): SceneVisualSettings {
  const values = record(value);
  if (!values) throw new ProjectViewStateError();
  const settings: SceneVisualSettings = {};
  for (const [name, amount] of Object.entries(values)) {
    if (!Object.hasOwn(sceneVisualControls, name) || typeof amount !== 'number') throw new ProjectViewStateError();
    const key = name as keyof typeof sceneVisualControls;
    const { min, max } = sceneVisualControls[key];
    settings[key] = finite(amount, min, max);
  }
  return settings;
}

export interface ProjectThreeDViewState {
  visualSettings?: SceneVisualSettings;
  /** Project presentation only. The assigned Terrain revision owns the palette. */
  terrainLighting?: 'scene' | 'palette';
  cameraZoom?: number;
  cameraFov?: number;
  cameraPosition: ProjectVector3;
  cameraTarget: ProjectVector3;
  activeLayers: string[];
  /** Layers that existed when this view was saved; absent on legacy saves. */
  availableLayers?: string[];
  environment: string;
  autoRotate: boolean;
  showGrid: boolean;
  showGizmo: boolean;
  showGraphicsBackend?: boolean;
  showControls?: boolean;
  showSimulations?: boolean;
  interiorView?: 'off' | 'cutaway' | 'paint';
  designTransparency?: boolean;
  designTransparencyValue?: number;
  physicsDebug?: boolean;
  scenarioRuntime?: ProjectScenarioRuntimeState;
  sensorState?: ProjectSensorSnapshot;
  viewPresets?: Array<{
    id: string; name: string; position: ProjectVector3; target: ProjectVector3;
    layers: string[]; createdAt: string;
  }>;
  sunlight?: { azimuth: number; elevation: number };
  ground?: { enabled: boolean; size: number; height: number };
  groundMap?: ProjectGroundMapTransform;
}

export interface ProjectMapViewState {
  center: { lat: number; lng: number };
  zoom: number;
}

export interface ProjectMediaViewerState {
  left: number;
  top: number;
  width: number;
  height: number;
  zoom: number;
}

export interface ProjectReferenceMediaWorkspaceState {
  mediaId: number;
  library?: true;
  view?: ProjectMediaViewerState;
}

export interface ProjectMultimediaWorkspaceState {
  open: boolean;
  albumId: number | null;
  trackId: number | null;
  reference?: ProjectReferenceMediaWorkspaceState;
}

export const walkthroughLengths = {
  start: 3,
  home: 4,
  connected: 3,
  scene: 4,
  interior: 3,
  landscape: 3,
  materials: 3,
  versions: 4,
} as const;

export type WalkthroughId = keyof typeof walkthroughLengths;
export type TourProgress = Partial<Record<WalkthroughId, {
  stepIndex: number;
  completed: number[];
}>>;

export interface ProjectTourPreferences {
  guide: WalkthroughId;
  progress?: TourProgress;
  stepIndex: number;
  showPointers: boolean;
}

export interface ThreeDProjectViewState {
  multimedia?: ProjectMultimediaWorkspaceState;
  design?: ProjectDesignWorkspaceState;
  projectTourOpen?: boolean;
  projectTour?: ProjectTourPreferences;
  overlayPositions?: ProjectOverlayPositions;
  version: typeof PROJECT_VIEW_STATE_VERSION;
  savedAt: string;
  viewMode: ProjectViewMode;
  panelHeight: number;
  cameraMode: ProjectCameraMode;
  threeD?: ProjectThreeDViewState;
  map?: ProjectMapViewState;
  scenario?: ProjectScenarioPanelState;
  workspace?: {
    selectedMarkerId: string | null;
    panel: 'none' | 'summary' | 'assets' | 'models';
    assetSearch: string;
    assetType: string;
    inspector?: { kind: 'asset' | 'sensor' | 'group' | 'ground'; id: string | null };
  };
}

export class ProjectViewStateError extends Error {
  constructor() {
    super('invalid_project_view_state');
    this.name = 'ProjectViewStateError';
  }
}

const CAMERA_MODES = new Set<ProjectCameraMode>([
  'follow', 'topdown', 'firstperson', 'orbit', 'stationary',
]);
const VIEW_MODES = new Set<ProjectViewMode>(['2d', '3d', 'combined', 'design']);

export function resolveSceneViewMode(view: string | null): ProjectViewMode {
  return view === '2d' || view === '3d' || view === 'combined' ? view : 'design';
}
const SCENE_LAYERS = new Set(['beds', 'characters', 'farmbots', 'models', 'plantings', 'layers', 'designs']);
const ENVIRONMENTS = new Set(THREE_D_ENVIRONMENT_PRESET_KEYS);

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function finite(value: unknown, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) throw new ProjectViewStateError();
  return parsed;
}

function vector(value: unknown): ProjectVector3 {
  const item = record(value);
  if (!item) throw new ProjectViewStateError();
  return {
    x: finite(item.x, -1_000_000, 1_000_000),
    y: finite(item.y, -1_000_000, 1_000_000),
    z: finite(item.z, -1_000_000, 1_000_000),
  };
}

function boolean(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new ProjectViewStateError();
  return value;
}

function scenarioBindingId(value: unknown): number {
  if (!Number.isSafeInteger(value) || Number(value) <= 0 || Number(value) > 2_147_483_647) throw new ProjectViewStateError();
  return Number(value);
}

function referenceMediaWorkspace(value: unknown): ProjectReferenceMediaWorkspaceState {
  const item = record(value);
  if (!item || Object.keys(item).some(key => !['mediaId', 'library', 'view'].includes(key))
    || (item.library !== undefined && item.library !== true)) throw new ProjectViewStateError();
  const result: ProjectReferenceMediaWorkspaceState = { mediaId: scenarioBindingId(item.mediaId) };
  if (item.library === true) result.library = true;
  if (item.view !== undefined) {
    const view = record(item.view);
    if (!view || Object.keys(view).some(key => !['left', 'top', 'width', 'height', 'zoom'].includes(key))
      || Object.values(view).some(number => typeof number !== 'number')) throw new ProjectViewStateError();
    result.view = {
      left: finite(view.left, 0, 100_000),
      top: finite(view.top, 0, 100_000),
      width: finite(view.width, Number.MIN_VALUE, 100_000),
      height: finite(view.height, Number.MIN_VALUE, 100_000),
      zoom: finite(view.zoom, 25, 400),
    };
  }
  return result;
}

function sceneLayers(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > SCENE_LAYERS.size) throw new ProjectViewStateError();
  const layers = value.map((layer) => {
    if (typeof layer !== 'string' || !SCENE_LAYERS.has(layer)) throw new ProjectViewStateError();
    return layer;
  });
  if (new Set(layers).size !== layers.length) throw new ProjectViewStateError();
  return layers;
}

/** Editable Project settings do not contain camera poses or Scene content. */
export function parseProjectSetup(value: unknown) {
  const input = record(value);
  if (!input || Object.keys(input).some(key => !['viewMode', 'cameraMode', 'threeD'].includes(key))) throw new ProjectViewStateError();
  const viewMode = input.viewMode as ProjectViewMode;
  const cameraMode = input.cameraMode as ProjectCameraMode;
  if (!VIEW_MODES.has(viewMode) || !CAMERA_MODES.has(cameraMode)) throw new ProjectViewStateError();
  const scene = record(input.threeD);
  if (!scene || Object.keys(scene).some(key => !['environment', 'activeLayers', 'showGrid', 'autoRotate', 'showGizmo', 'showSimulations', 'showControls', 'designTransparency', 'sunlight', 'ground'].includes(key))) throw new ProjectViewStateError();
  if (typeof scene.environment !== 'string' || !ENVIRONMENTS.has(scene.environment)) throw new ProjectViewStateError();
  const sunlight = record(scene.sunlight);
  const ground = record(scene.ground);
  if (!sunlight || !ground
    || Object.keys(sunlight).some(key => !['azimuth', 'elevation'].includes(key))
    || Object.keys(ground).some(key => !['enabled', 'size', 'height'].includes(key))
    || [sunlight.azimuth, sunlight.elevation, ground.size, ground.height].some(number => typeof number !== 'number')) {
    throw new ProjectViewStateError();
  }
  return {
    viewMode,
    cameraMode,
    threeD: {
      environment: scene.environment,
      activeLayers: sceneLayers(scene.activeLayers),
      autoRotate: boolean(scene.autoRotate),
      showGrid: boolean(scene.showGrid),
      showGizmo: boolean(scene.showGizmo),
      showSimulations: boolean(scene.showSimulations),
      showControls: boolean(scene.showControls),
      designTransparency: boolean(scene.designTransparency),
      sunlight: {
        azimuth: finite(sunlight.azimuth, 0, 360),
        elevation: finite(sunlight.elevation, 5, 90),
      },
      ground: {
        enabled: boolean(ground.enabled),
        size: finite(ground.size, 10, 2000),
        height: finite(ground.height, -1000, 1000),
      },
    },
  };
}
export type ProjectSetup = ReturnType<typeof parseProjectSetup>;

export function readProjectSetup(config: unknown): ProjectSetup | undefined {
  const setup = record(config)?.projectSetup;
  if (!setup) return undefined;
  try { return parseProjectSetup(setup); } catch { return undefined; }
}

const DEFAULT_SHOW_SIMULATIONS = false;

export function resolveProjectSimulationVisibility(
  savedView: Pick<ProjectThreeDViewState, 'showSimulations'> | undefined,
  setup: Pick<ProjectSetup['threeD'], 'showSimulations'> | undefined,
): boolean {
  // Older Scene snapshots predate the visibility setting and opened the overlay.
  return savedView ? savedView.showSimulations ?? true : setup?.showSimulations ?? DEFAULT_SHOW_SIMULATIONS;
}

export function defaultProjectSetup(): ProjectSetup {
  return {
    viewMode: '3d',
    cameraMode: 'stationary',
    threeD: {
      environment: DEFAULT_THREE_D_ENVIRONMENT_PRESET_KEY,
      activeLayers: [...SCENE_LAYERS],
      autoRotate: false,
      showGrid: false,
      showGizmo: false,
      showSimulations: DEFAULT_SHOW_SIMULATIONS,
      showControls: false,
      designTransparency: false,
      sunlight: { ...DEFAULT_SCENE_SUNLIGHT },
      ground: { enabled: false, size: 200, height: -0.1 },
    },
  };
}

export function resolveRestoredThreeDActiveLayers(
  savedActiveLayers: readonly string[],
  savedAvailableLayers: readonly string[] | undefined,
  currentAvailableLayers: readonly string[],
): string[] {
  const active = new Set(savedActiveLayers);
  const knownWhenSaved = savedAvailableLayers ? new Set(savedAvailableLayers) : null;
  for (const layer of currentAvailableLayers) {
    if (!knownWhenSaved || !knownWhenSaved.has(layer)) active.add(layer);
  }
  return Array.from(active);
}

export function parseProjectViewPresets(value: unknown): NonNullable<ProjectThreeDViewState['viewPresets']> {
  if (!Array.isArray(value) || value.length > 50) throw new ProjectViewStateError();
  const ids = new Set<string>();
  return value.map(candidate => {
    const preset = record(candidate);
    if (!preset || typeof preset.id !== 'string' || !preset.id || preset.id.length > 200
      || ids.has(preset.id) || typeof preset.name !== 'string' || !preset.name.trim() || preset.name.length > 120
      || typeof preset.createdAt !== 'string' || !Number.isFinite(Date.parse(preset.createdAt))) throw new ProjectViewStateError();
    ids.add(preset.id);
    return { id: preset.id, name: preset.name, position: vector(preset.position), target: vector(preset.target),
      layers: sceneLayers(preset.layers), createdAt: preset.createdAt };
  });
}

function boundedText(value: unknown, max: number): string {
  if (typeof value !== 'string' || value.length > max) throw new ProjectViewStateError();
  return value;
}

function scenarioKind(value: unknown): ProjectScenarioKind {
  if (value !== 'soccer' && value !== 'farming') throw new ProjectViewStateError();
  return value;
}

function scenarioPanel(value: unknown): ProjectScenarioPanelState {
  const input = record(value);
  const guide = record(input?.guide);
  if (!input || !guide) throw new ProjectViewStateError();
  let selected: ProjectScenarioSelection | null = null;
  if (input.selected !== null) {
    const source = record(input.selected);
    if (!source || !Number.isSafeInteger(source.id) || Number(source.id) <= 0) throw new ProjectViewStateError();
    let setup: ProjectScenarioSelection['setup'] = null;
    if (source.setup !== null) {
      const details = record(source.setup);
      if (!details || details.version !== 1) throw new ProjectViewStateError();
      setup = {
        version: 1,
        kind: details.kind === 'outline' ? 'outline' : scenarioKind(details.kind),
        environmentMarkerId: details.environmentMarkerId === null ? null : boundedText(details.environmentMarkerId, 200),
        sensorGroupId: details.sensorGroupId === null ? null : boundedText(details.sensorGroupId, 200),
      };
    }
    if (!Number.isSafeInteger(source.projectId) || Number(source.projectId) <= 0) throw new ProjectViewStateError();
    selected = { id: Number(source.id), projectId: Number(source.projectId),
      ...(source.threedId === undefined ? {} : { threedId: scenarioBindingId(source.threedId) }), name: boundedText(source.name, 120),
      threedName: boundedText(source.threedName, 120), setup };
  }
  return { panelOpen: boolean(input.panelOpen), selected, guide: {
    kind: scenarioKind(guide.kind), environmentId: boundedText(guide.environmentId, 200),
    groupId: boundedText(guide.groupId, 200), farmbotId: boundedText(guide.farmbotId, 200),
  } };
}

function scenarioRuntime(value: unknown): ProjectScenarioRuntimeState {
  const input = record(value);
  if (!input) throw new ProjectViewStateError();
  let active: ProjectScenarioRuntimeState['active'] = null;
  if (input.active !== null) {
    const source = record(input.active);
    if (!source) throw new ProjectViewStateError();
    if (!Number.isSafeInteger(source.projectId) || Number(source.projectId) <= 0) throw new ProjectViewStateError();
    active = { projectId: Number(source.projectId), name: boundedText(source.name, 120), kind: scenarioKind(source.kind),
      ...(source.scenarioId === undefined ? {} : { scenarioId: scenarioBindingId(source.scenarioId) }),
      ...(source.threedId === undefined ? {} : { threedId: scenarioBindingId(source.threedId) }),
      ...(source.environmentMarkerId === undefined ? {} : { environmentMarkerId: boundedText(source.environmentMarkerId, 200) }),
      environmentName: boundedText(source.environmentName, 200), groupId: boundedText(source.groupId, 200),
      groupName: boundedText(source.groupName, 120) };
  }
  if (!Number.isSafeInteger(input.projectId) || Number(input.projectId) <= 0) throw new ProjectViewStateError();
  const projectId = Number(input.projectId);
  const instructionVisible = boolean(input.instructionVisible);
  const sensorsVisible = boolean(input.sensorsVisible);
  if ((instructionVisible && !active) || (active && active.projectId !== projectId)) throw new ProjectViewStateError();
  return { projectId, active, instructionVisible, sensorsVisible };
}

function sensorSnapshot(value: unknown): ProjectSensorSnapshot {
  try { return parseProjectSensorSnapshot(value); } catch { throw new ProjectViewStateError(); }
}

export function parseThreeDProjectViewState(value: unknown): ThreeDProjectViewState {
  const input = record(value);
  if (!input || input.version !== PROJECT_VIEW_STATE_VERSION) throw new ProjectViewStateError();
  if (typeof input.savedAt !== 'string' || !Number.isFinite(Date.parse(input.savedAt))) {
    throw new ProjectViewStateError();
  }
  if (typeof input.viewMode !== 'string' || !VIEW_MODES.has(input.viewMode as ProjectViewMode)) {
    throw new ProjectViewStateError();
  }
  if (typeof input.cameraMode !== 'string' || !CAMERA_MODES.has(input.cameraMode as ProjectCameraMode)) {
    throw new ProjectViewStateError();
  }

  const result: ThreeDProjectViewState = {
    version: PROJECT_VIEW_STATE_VERSION,
    savedAt: input.savedAt,
    viewMode: input.viewMode as ProjectViewMode,
    panelHeight: finite(input.panelHeight, 20, 80),
    cameraMode: input.cameraMode as ProjectCameraMode,
  };

  if (input.projectTourOpen !== undefined) result.projectTourOpen = boolean(input.projectTourOpen);
  if (input.projectTour !== undefined) {
    const tour = record(input.projectTour);
    if (!tour || Object.keys(tour).some(key => !['guide', 'stepIndex', 'showPointers', 'progress'].includes(key))
      || typeof tour.guide !== 'string' || !Object.hasOwn(walkthroughLengths, tour.guide)) throw new ProjectViewStateError();
    const guide = tour.guide as WalkthroughId;
    const legacy = tour.progress === undefined;
    const limit = legacy ? 7 : walkthroughLengths[guide];
    if ((legacy && guide !== 'home' && guide !== 'scene')
      || typeof tour.stepIndex !== 'number' || !Number.isInteger(tour.stepIndex)
      || tour.stepIndex < 0 || tour.stepIndex >= limit) throw new ProjectViewStateError();
    const progress: TourProgress = {};
    if (!legacy) {
      const entries = record(tour.progress);
      if (!entries) throw new ProjectViewStateError();
      for (const [key, value] of Object.entries(entries)) {
        if (!Object.hasOwn(walkthroughLengths, key)) throw new ProjectViewStateError();
        const id = key as WalkthroughId;
        const item = record(value);
        const valid = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n)
          && n >= 0 && n < walkthroughLengths[id];
        if (!item || Object.keys(item).some(k => k !== 'stepIndex' && k !== 'completed')
          || !valid(item.stepIndex) || !Array.isArray(item.completed)
          || item.completed.length > walkthroughLengths[id] || !item.completed.every(valid)
          || new Set(item.completed).size !== item.completed.length) throw new ProjectViewStateError();
        progress[id] = {
          stepIndex: item.stepIndex,
          completed: [...item.completed],
        };
      }
      if (progress[guide]?.stepIndex !== tour.stepIndex) throw new ProjectViewStateError();
    }
    result.projectTour = {
      guide,
      ...(legacy ? {} : { progress }),
      stepIndex: tour.stepIndex,
      showPointers: boolean(tour.showPointers),
    };
  }
  if (input.multimedia !== undefined) {
    const multimedia = record(input.multimedia);
    if (!multimedia || Object.keys(multimedia).some(key => !['open', 'albumId', 'trackId', 'reference'].includes(key))) throw new ProjectViewStateError();
    const albumId = multimedia.albumId === null ? null : scenarioBindingId(multimedia.albumId);
    const trackId = multimedia.trackId === null ? null : scenarioBindingId(multimedia.trackId);
    if (trackId !== null && albumId === null) throw new ProjectViewStateError();
    result.multimedia = {
      open: boolean(multimedia.open),
      albumId,
      trackId,
      ...(multimedia.reference === undefined ? {} : { reference: referenceMediaWorkspace(multimedia.reference) }),
    };
  }
  if (input.design !== undefined) { try { result.design = parseDesignWorkspace(input.design); } catch { throw new ProjectViewStateError(); } }
  if (input.overlayPositions !== undefined) {
    const positions = record(input.overlayPositions);
    if (!positions || Object.keys(positions).some(key => !PROJECT_OVERLAY_IDS.some(id => id === key))) throw new ProjectViewStateError();
    result.overlayPositions = {};
    for (const key of PROJECT_OVERLAY_IDS) {
      if (positions[key] === undefined) continue;
      const position = record(positions[key]);
      if (!position || typeof position.x !== 'number' || typeof position.y !== 'number') throw new ProjectViewStateError();
      result.overlayPositions[key] = { x: finite(position.x, 0, 1), y: finite(position.y, 0, 1) };
    }
  }
  if (input.scenario !== undefined) result.scenario = scenarioPanel(input.scenario);

  if (input.workspace !== undefined) {
    const workspace = record(input.workspace);
    if (!workspace || !['none', 'summary', 'assets', 'models'].includes(String(workspace.panel))) throw new ProjectViewStateError();
    const text = (value: unknown, limit: number): string => {
      if (typeof value !== 'string' || value.length > limit) throw new ProjectViewStateError();
      return value;
    };
    result.workspace = {
      selectedMarkerId: workspace.selectedMarkerId === null ? null : text(workspace.selectedMarkerId, 200),
      panel: workspace.panel as 'none' | 'summary' | 'assets' | 'models',
      assetSearch: text(workspace.assetSearch, 200),
      assetType: text(workspace.assetType, 80),
    };
    if (workspace.inspector !== undefined) {
      const inspector = record(workspace.inspector);
      if (!inspector || !['asset', 'sensor', 'group', 'ground'].includes(String(inspector.kind))) throw new ProjectViewStateError();
      result.workspace.inspector = { kind: inspector.kind as 'asset' | 'sensor' | 'group' | 'ground', id: inspector.id === null ? null : text(inspector.id, 200) };
    }
  }

  if (input.threeD !== undefined) {
    const threeD = record(input.threeD);
    if (!threeD) throw new ProjectViewStateError();
    const activeLayers = sceneLayers(threeD.activeLayers);
    const availableLayers = threeD.availableLayers === undefined
      ? undefined
      : sceneLayers(threeD.availableLayers);
    if (typeof threeD.environment !== 'string' || !ENVIRONMENTS.has(threeD.environment)) {
      throw new ProjectViewStateError();
    }
    const interiorView = threeD.interiorView;
    if (interiorView !== undefined && interiorView !== 'off' && interiorView !== 'cutaway' && interiorView !== 'paint') throw new ProjectViewStateError();
    const terrainLighting = threeD.terrainLighting;
    if (terrainLighting !== undefined && terrainLighting !== 'scene' && terrainLighting !== 'palette') throw new ProjectViewStateError();
    const transparency = threeD.designTransparencyValue;
    if (transparency !== undefined && (typeof transparency !== 'number' || !Number.isInteger(transparency))) {
      throw new ProjectViewStateError();
    }
    result.threeD = {
      ...(threeD.cameraZoom !== undefined ? { cameraZoom: finite(threeD.cameraZoom, .001, 1000) } : {}),
      ...(threeD.visualSettings === undefined ? {} : { visualSettings: parseSceneVisualSettings(threeD.visualSettings) }),
      ...(terrainLighting === undefined ? {} : { terrainLighting }),
      ...(threeD.cameraFov !== undefined ? { cameraFov: finite(threeD.cameraFov, 1, 179) } : {}),
      cameraPosition: vector(threeD.cameraPosition),
      cameraTarget: vector(threeD.cameraTarget),
      activeLayers,
      ...(availableLayers ? { availableLayers } : {}),
      environment: threeD.environment,
      autoRotate: boolean(threeD.autoRotate),
      showGrid: boolean(threeD.showGrid),
      showGizmo: boolean(threeD.showGizmo),
      ...(threeD.showGraphicsBackend === undefined ? {} : { showGraphicsBackend: boolean(threeD.showGraphicsBackend) }),
      ...(interiorView === undefined ? {} : { interiorView }),
      ...(threeD.designTransparency === undefined ? {} : { designTransparency: boolean(threeD.designTransparency) }),
      ...(transparency === undefined ? {} : { designTransparencyValue: finite(transparency, 0, 100) }),
      ...(threeD.showSimulations === undefined ? {} : { showSimulations: boolean(threeD.showSimulations) }),
      ...(threeD.showControls === undefined ? {} : { showControls: boolean(threeD.showControls) }),
      ...(threeD.physicsDebug === undefined ? {} : { physicsDebug: boolean(threeD.physicsDebug) }),
      ...(threeD.scenarioRuntime === undefined ? {} : { scenarioRuntime: scenarioRuntime(threeD.scenarioRuntime) }),
      ...(threeD.sensorState === undefined ? {} : { sensorState: sensorSnapshot(threeD.sensorState) }),
      ...(threeD.viewPresets === undefined ? {} : { viewPresets: parseProjectViewPresets(threeD.viewPresets) }),
      ...(threeD.sunlight === undefined ? {} : { sunlight: {
        azimuth: finite(record(threeD.sunlight)?.azimuth, 0, 360),
        elevation: finite(record(threeD.sunlight)?.elevation, 5, 90),
      } }),
      ...(threeD.ground === undefined ? {} : { ground: {
        enabled: boolean(record(threeD.ground)?.enabled),
        size: finite(record(threeD.ground)?.size, 10, 2000),
        height: finite(record(threeD.ground)?.height, -1000, 1000),
      } }),
      ...(threeD.groundMap === undefined ? {} : { groundMap: parseProjectGroundMapTransform(threeD.groundMap) }),
    };
  }

  if (input.map !== undefined) {
    const map = record(input.map);
    const center = record(map?.center);
    if (!map || !center) throw new ProjectViewStateError();
    result.map = {
      center: {
        lat: finite(center.lat, -90, 90),
        lng: finite(center.lng, -180, 180),
      },
      zoom: finite(map.zoom, 1, 22),
    };
  }

  return result;
}

export function readThreeDProjectViewStateFromConfig(config: unknown): ThreeDProjectViewState | null {
  const source = record(config);
  if (!source?.threeDViewState) return null;
  try {
    return parseThreeDProjectViewState(source.threeDViewState);
  } catch {
    return null;
  }
}
