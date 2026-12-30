// components/map/ThreeDScene.tsx
'use client';
import type { GrowthPreview } from '@/libraries/services/threed/simulations/plant-growth';

import { SceneMultimediaBridge } from './multimedia/SceneMultimediaBridge';
import { FIRST_PROJECT_WALKTHROUGH_HREF } from '@/libraries/config/app-links';
import { modelPlanImage, type ModelPlanImage } from '@/libraries/services/threed/models/model-plan-image';
import type { ModelPlanCapture } from '@/libraries/services/threed/models/model-plan-capture';
import { ProjectMeasurementUnits } from '@/components/project/ProjectMeasurementUnits';
import { DesignSceneObjects } from '@/components/threed/design/DesignSceneObjects';
import { DesignScenePhysics } from '@/components/threed/design/DesignScenePhysics';
import type { DesignDocument } from '@/libraries/services/threed/design/document';

import { PhysicsSensorsPanel, type PhysicsSensorSetupActions } from './panels/PhysicsSensorsPanel';
import { SceneViewPresetDialog } from './panels/SceneViewPresetDialog';
import { SceneViewPresetsMenu } from './panels/SceneViewPresetsMenu';
import { CapturePresentationView } from '@/components/threed/design/PresentationViews';
import { useToolbarMenuBounds } from './header/useToolbarMenuBounds';
import { SceneLayersMenu } from './panels/SceneLayersMenu';
import { SceneContextMenu, SceneContextPointer, type SceneContextAction, type SceneContextRequest, type SceneMarkerContextActions } from './panels/SceneContextMenu';
import type { RuntimeMarker, ThreeDCharacterFocusRequest } from '@/libraries/types/map';
import { entityElevation, entityLevelId, previewInteriorPaint } from '@/libraries/services/threed/design/document';
import { SceneResourceFeedback } from './presentation/SceneResourceFeedback';
import { useNaturalSky } from './presentation/natural-sky';
import { InteractiveGround, SceneBackdrop, SceneLighting } from './presentation/SceneEnvironment';
import { SceneCamera } from './presentation/SceneCamera';
import { SceneAppearanceControls } from './panels/SceneAppearanceControls';
import { BallContactShadow } from './presentation/BallContactShadow';
import { buildTerrainGeometry, ProjectTerrainGround } from './presentation/ProjectTerrainGround';
import { getProjectTourFrame, type ProjectTourFrameRequest, type ProjectTourSceneReadiness } from '@/libraries/services/project/project-tour-core';
import { terrainSpawnFloorY, terrainPlacementLevel, type ProjectTerrainSurface } from '@/libraries/services/threed/terrains/terrain-core';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { useProjectOverlayPosition } from './panels/ProjectOverlayLayout';
import { SceneCompass } from './panels/SceneCompass';
import { SceneOverlay, SceneOverlayPositionActions } from './panels/SceneOverlay';

import type { ScenarioStartRequest, SensorGroupMonitorRequest } from '@/libraries/services/threed/scenario-core';
import { ProjectSimulationLauncher, type ScenarioActor } from './panels/ProjectSimulationLauncher';
import { simulationLaunchParticipants } from '@/libraries/services/threed/simulations/simulation-launch';
import { SceneResourceStatus, useSceneResourceStatus, SceneResourceIssues, useSceneResourceIssueReporter, type SceneResourceIssue, type SceneResourceState } from '@/components/threed/shared/SceneResourceStatus';

import { formatProjectSceneLength } from '@/libraries/services/project/measurement-units';
import { METRES_PER_FOOT } from '@/libraries/services/threed/scene-units';
import { useGroundMapInspector } from '@/components/map/details/GroundMapInspectorWorkspace';
import { placeHoverTitle } from '@/libraries/services/threed/markers/hover-title-placement';
import { SceneHoverTitleContext } from '@/components/threed/shared/SceneHoverTitleContext';
import { useOptionalSceneTransform } from '@/components/threed/transform/SceneTransformWorkspace';
import { SceneTransformGizmo } from '@/components/threed/transform/SceneTransformGizmo';
import { SensorBoxOutline } from '@/components/threed/physics/SensorBoxOutline';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { SensorOccupancySync } from '@/components/threed/shared/SensorOccupancySync';
import { SoccerBallCenterReader } from '@/components/threed/shared/useKickBallCollider';
import type { SoccerBallCenterSource } from '@/libraries/services/threed/physics/soccer-kick-core';
import { acceptsSensorEntry, sensorEntryNormal } from '@/libraries/services/threed/physics/sensor-direction-core';

import { EnvironmentRegionColliders } from '@/components/threed/shared/EnvironmentRegionColliders';
import { resolveBallPhysics } from '@/libraries/services/threed/models/ball-physics';
import { THREED_MODEL_PLACEMENT_EVENT, type ThreeDModelPlacement } from '@/libraries/services/threed/models/project-model-instance-core';
import { soccerKickHoldsBall } from '@/libraries/services/threed/physics/soccer-kick-handoff';
import { findSoccerKickParticipants, planSoccerKickImpulse, validSoccerKickRequest, THREED_SOCCER_KICK_APPLY_EVENT, THREED_SOCCER_KICK_REJECT_EVENT, THREED_SOCCER_KICK_REQUEST_EVENT, THREED_SOCCER_KICK_RESULT_EVENT, THREED_SOCCER_KICK_CANCEL_EVENT, THREED_CHARACTER_ACTION_CANCEL_EVENT, type SoccerKickCancel, type SoccerKickApply, type SoccerKickRequest, type SoccerKickResult } from '@/libraries/services/threed/physics/soccer-kick-core';
import { THREED_ACTION_COLLISION_SAMPLE_EVENT, validThreeDActionCollisionSample } from '@/libraries/services/threed/physics/action-collision-core';
import { kickFootBallGap } from '@/libraries/services/threed/physics/posed-foot-contact';


import {
  createContext,
  useContext,
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useCallback,
  memo,
  Suspense,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useFrame, useThree } from '@react-three/fiber';
import { SceneCanvas as Canvas, StoppedViewport, useRenderFailure } from '@/components/threed/shared/SafeCanvas';
import { Html, GizmoHelper, GizmoViewcube, GizmoViewport, Sphere, Cylinder, Cone, Ring } from '@react-three/drei';
import { Grid } from '@react-three/drei/webgpu';
import {
  CuboidCollider,
  BallCollider,
  TrimeshCollider,
  Physics,
  RigidBody,
  type RapierRigidBody,
  type RigidBodyProps,
  useBeforePhysicsStep,
  useRapier,
} from '@react-three/rapier';
import * as THREE from 'three';
import {
  Blend,
  Settings,
  Gauge,
  ChevronDown,
  ChevronUp,
  X,
  Target,
  RotateCw,
  Grid3X3,
  BoxSelect,
  BrickWall,
  Move3D,
  Siren,
  Crosshair,
  Info,
  Save,
  Compass,
} from 'lucide-react';
import { GardenCharacter } from '@/components/threed/shared/GardenCharacter';
import { EcctrlCharacter } from '@/components/threed/shared/EcctrlCharacter';
import { createGardenColliderMotionSync } from '@/libraries/services/threed/characters/garden-collider-motion';
import { GARDEN_CHARACTER_COLLIDER_HALF_EXTENTS, GARDEN_CHARACTER_COLLIDER_CENTER_Y } from '@/libraries/services/threed/characters/character-controller-dimensions';
import { FadingRing } from '@/components/threed/shared/FadingRing';
import { PulseRing } from '@/components/threed/shared/PulseRing';
import { BedMarker3D } from '@/components/threed/markers/BedMarker3D';
import {
  PlantMarker3D,
  calculatePlantMarkerVisualBounds,
} from '@/components/threed/markers/PlantMarker3D';
import { FarmBotMarker3D } from '@/components/threed/markers/FarmBotMarker3D';
import {
  ModelMarker3D,
  SceneGrassRoughness,
  type ModelCollisionBounds,
  type ModelGeometryAudit,
} from '@/components/threed/markers/ModelMarker3D';
import { WeatherEffects } from '@/components/threed/effects/WeatherEffects';
import type { ThreeDActionTarget } from '@/libraries/types/map';
import type { ThreeDModelLibraryItem } from '@/libraries/types/threed';
import {
  isMatchingThreeDModelLibraryDragPayload,
  THREED_MODEL_LIBRARY_DRAG_MIME,
} from '@/libraries/services/threed/markers/model-library-drag-core';
import { planThreeDTargetRelativeNavigation } from '@/libraries/services/threed/orchestration/interaction-core';
import { isMatchingThreeDActionTarget } from '@/libraries/services/threed/orchestration/action-target-core';
import { calculateThreeDModelInstanceScale } from '@/libraries/services/threed/markers/model-visual-fit-core';
import {
  isProjectModelEnvironment,
  isProjectModelMovableBall,
  isProjectModelStationaryCollisionReady,
  resolveProjectModelCollisionMode,
  resolveProjectModelEffectiveCollisionMode,
} from '@/libraries/services/threed/models/project-model-instance-core';
import type { ThreeDEnvironmentCollisionPreviewPlan } from '@/libraries/services/threed/models/environment-collision-preview-core';
import { createThreeDEnvironmentColliderActivationPlan } from '@/libraries/services/threed/models/environment-collider-activation-core';
import {
  DEFAULT_THREE_D_ENVIRONMENT_PRESET_KEY,
  resolveThreeDEnvironmentPreset,
} from '@/libraries/services/threed/environment-presets';
import {
  DEFAULT_SCENE_CAMERA_FOV,
  DEFAULT_SCENE_SUNLIGHT,
  resolveProjectSimulationVisibility,
  resolveRestoredThreeDActiveLayers,
  sceneVisualControls,
  type SceneVisualSettings,
  type ProjectThreeDViewState,
} from '@/libraries/services/threed/markers/project-view-state-core';
import {
  DEFAULT_PROJECT_GROUND_MAP_TRANSFORM,
  STARTER_GROUND_MAPS,
  type StarterGroundMapRequest,
  type ProjectGroundMapTransform,
} from '@/libraries/services/threed/ground-maps/project-ground-map-core';
import {
  ThreeDPhysicsEventBuffer,
  type ThreeDPhysicsEventV1,
} from '@/libraries/services/threed/physics/physics-event-core';
import { createThreeDRapierPhysicsEventAdapter, type ThreeDRapierPhysicsEventAdapter } from '@/libraries/services/threed/physics/rapier-physics-event-adapter';
import { SensorContactTracker } from '@/libraries/services/threed/physics/sensor-contact-core';
import { restoreProjectSensorState } from '@/libraries/services/threed/physics/sensor-snapshot-core';
import { reduceSensorCounterEvent, reconcileSensorCounters, resetSensorCounts, sensorMemberKey, type SensorMember } from '@/libraries/services/threed/physics/sensor-counter-core';
import { readModelVolumeSensor } from '@/libraries/services/threed/physics/sensor-legacy-compat';
import { findSceneSoccerGoal, soccerGoalColliderName } from '@/libraries/services/threed/physics/soccer-goal-target';
import { readPhysicsSensorCuboids, type PhysicsSensorCuboid } from '@/libraries/services/threed/physics/sensor-cuboid-core';
import { useSensorGroups } from '@/components/threed/physics/SensorGroupsWorkspace';
import {
  alignFarmBotPhysicalPosition,
  readFarmBotLiveAlignmentConfiguration,
} from '@/libraries/services/threed/farmbot/coordinate-alignment-core';
import { useFarmBotLiveState } from './hooks/useFarmBotLiveState';
import { createThreeDRuntimeMarkerKey, normalizeThreeDRuntimeMarkerModuleType, type ThreeDRuntimeMarkerIdentity } from '@/libraries/services/threed/markers/runtime-marker-core';

import { groundPhotoColor, sceneExposure } from './presentation/ground-photo-color';

interface ProjectGroundMapAsset {
  id: number; name: string; fileName: string; filePath: string;
  width: number; height: number; sourceProvider: string | null; attribution: string | null;
}

function GroundMapImagePlane({ asset, transform }: { asset: ProjectGroundMapAsset; transform: ProjectGroundMapTransform }) {
  const reportIssue = useSceneResourceIssueReporter(asset.filePath);
  const [resource, setResource] = useState<{ path: string; texture: THREE.Texture | null; error: boolean } | null>(null);
  const texture = resource?.path === asset.filePath ? resource.texture : null;
  const failed = resource?.path === asset.filePath && resource.error;
  useSceneResourceStatus(!texture && !failed, failed);
  useEffect(() => {
    let cancelled = false;
    let loaded: THREE.Texture | null = null;
    const timer = setTimeout(() => { if (!cancelled) { reportIssue?.(asset.filePath, 'Taking too long to load'); setResource({ path: asset.filePath, texture: null, error: true }); } }, 30000);
    new THREE.TextureLoader().load(asset.filePath, value => {
      clearTimeout(timer);
      if (cancelled) { value.dispose(); return; }
      value.colorSpace = THREE.SRGBColorSpace;
      loaded = value;
      setResource({ path: asset.filePath, texture: value, error: false });
    }, undefined, () => {
      clearTimeout(timer);
      if (!cancelled) { reportIssue?.(asset.filePath, 'Could not load Ground Map image'); setResource({ path: asset.filePath, texture: null, error: true }); }
    });
    return () => { cancelled = true; clearTimeout(timer); loaded?.dispose(); };
  }, [asset.filePath, reportIssue]);
  const { renderer } = useThree();
  useEffect(() => {
    if (!texture) return;
    texture.anisotropy = Math.min(8, renderer.getMaxAnisotropy());
    texture.needsUpdate = true;
  }, [renderer, texture]);
  const exposure = renderer.toneMappingExposure;
  const photoColor = useMemo(() => texture ? groundPhotoColor(texture, exposure) : null, [texture, exposure]);
  if (!texture) return <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
    <planeGeometry args={[transform.width, transform.length]} />
    <meshStandardMaterial key="ground-map-fallback" color="#527b38" roughness={0.9} />
  </mesh>;
  return <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
    <planeGeometry args={[transform.width, transform.length]} />
    <meshBasicNodeMaterial key="ground-map-image" map={texture} colorNode={photoColor} fog={false} toneMapped={false}
      transparent opacity={transform.opacity} />
    <mesh receiveShadow renderOrder={1} raycast={() => {}}>
      <planeGeometry args={[transform.width, transform.length]} />
      <shadowMaterial transparent opacity={0.35 * transform.opacity} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  </mesh>;
}

interface ThreeDSceneProps {
  terrain?: ProjectTerrainSurface | null;
  onModelPlanImage?: (projectId: number, markerId: string, image: ModelPlanImage | null) => void;
  canEditProject?: boolean;
  measurementUnits?: 'imperial' | 'metric';
  onMeasurementUnitsChange?: (units: 'imperial' | 'metric') => void;
  architecture?: DesignDocument;
  metersPerSceneUnit?: number;
  selectedArchitectureId?: string | null;
  onArchitectureSelect?: (id: string | null, side?: 'front' | 'back') => void;
  architectureLevelId?: string | string[];
  architectureShowRoofs?: boolean;

  incidents: any[];
  markers: any[];
  /** Presentation visibility without removing stable marker runtimes. */
  visibleMarkerIds?: ReadonlySet<string>;
  onIncidentClick?: (incident: any) => void;
  onMarkerClick?: (marker: any) => void;
  onOpenMarkerDetails?: (marker: RuntimeMarker) => void;
  onOpenDesignDetailsCard?: (id: string) => void;
  getSceneMarkerContextActions?: (marker: RuntimeMarker) => SceneMarkerContextActions;
  sceneContextBlocked?: boolean;
  onClearSelection?: () => void;
  selectedIncident?: any;
  selectedMarker?: any;
  height?: string;
  autoRotate?: boolean;
  onAutoRotateToggle?: () => void;
  projectAppearance?: import('@/libraries/services/threed/markers/project-view-state-core').ProjectSetup['threeD'];
  initialViewState?: ProjectThreeDViewState;
  onViewStateProviderChange?: (provider: (() => ProjectThreeDViewState) | null) => void;
  projectId?: number;
  supportSessionId?: string;
  /** Clockwise bearing of local Scene -Z from true north. */
  geographicHeadingDegrees?: number;
  /** ID of the ecctrl character currently being controlled by keyboard */
  controlledCharacterId?: number | null;
  /** Called when an ecctrl character's control state changes, with its current world position */
  onControlChange?: (markerId: string, pos: { x: number; y: number; z: number }, characterId?: number) => void;
  ballCenterSource?: SoccerBallCenterSource;
  /** Sends explicit source identity and live physics position to the Runtime Marker mirror. */
  onRuntimeMarkerPositionChange?: (
    moduleType: string,
    assetId: number,
    pos: { x: number; y: number; z: number },
  ) => void;
  /** Resolves the registry-authoritative current position for marker reads. */
  resolveRuntimeMarkerPosition?: (
    moduleType: string,
    assetId: number,
  ) => { x: number; y: number; z: number } | null;
  /** Override camera view mode (selected by user in DetailsCard) */
  cameraMode?: CameraViewMode;
  /** Reports an explicit user-driven camera mode change to the Dashboard owner. */
  onCameraModeChange?: (mode: CameraViewMode) => void;
  /** v0.16.2-beta: increments to request a manual "zoom + center" on the selected marker */
  focusRequest?: number;
  starterGroundMapRequest?: StarterGroundMapRequest;
  characterFocusRequest?: ThreeDCharacterFocusRequest | null;
  /** Increments to focus an explicit Sensor coordinate without changing marker selection. */
  sensorFocusRequest?: number;
  sensorFocusPosition?: { x: number; y: number; z: number } | null;
  /** Persistent client-side target for ThreeD character actions. */
  actionTarget?: ThreeDActionTarget | null;
  /** Increments to request camera focus on the current action target. */
  actionTargetFocusRequest?: number;
  /** Library model selected for one click-to-place operation. */
  placementModel?: ThreeDModelLibraryItem | null;
  /** Called with the ground point selected during placement mode. */
  onModelPlacement?: (position: { x: number; y: number; z: number }) => void;
  /** Existing Project Model currently awaiting a new ground position. */
  movingModelName?: string | null;
  /** Called with the selected replacement position for an existing Project Model. */
  onModelReposition?: (position: { x: number; y: number; z: number }) => void;
  /** Character Library item currently awaiting a ground placement click. */
  placementCharacterName?: string | null;
  /** Called with the ground point selected for a Character. */
  onCharacterPlacement?: (position: { x: number; y: number; z: number }) => void;
  /** Existing FarmBot currently awaiting a Project Scene placement click. */
  placementFarmBotName?: string | null;
  /** Called with the ground point selected for a FarmBot. */
  onFarmBotPlacement?: (position: { x: number; y: number; z: number }) => void;
  /** New Bed currently awaiting a ground placement click. */
  placementBedName?: string | null;
  /** Called with the ground point selected for a new Bed. */
  onBedPlacement?: (position: { x: number; y: number; z: number }) => void;
  /** New Planting currently awaiting a ground placement click. */
  placementPlantingName?: string | null;
  growthPreview?: GrowthPreview | null;
  /** Called with the ground point selected for a new Planting. */
  onPlantingPlacement?: (position: { x: number; y: number; z: number }) => void;
  /** Physics Sensor Cuboid currently awaiting a Scene surface click. */
  selectedSensorId?: string | null;
  placementPhysicsSensor?: { name: string; width: number; height: number; depth: number; rotationY: number } | null;
  /** Called with the selected Scene coordinate for the Sensor Cuboid base. */
  onPhysicsSensorPlacement?: (position: { x: number; y: number; z: number }) => void;
  /** Reports that the loader and Scene introduction have both completed. */
  onPresentationComplete?: () => void;
  onOpen2DView?: () => void;
  tourFrameRequest?: ProjectTourFrameRequest | null;
  onTourSceneReadiness?: (projectId: number, readiness: ProjectTourSceneReadiness) => void;
  onResourceIssuesChange?: (projectId: number | undefined, issues: SceneResourceIssue[]) => void;
  /** Incremented by the Project toolbar when another mutually exclusive menu opens. */
  environmentControlsCloseRequest?: number;
  scenarioStartRequest?: ScenarioStartRequest | null;
  sensorGroupMonitorRequest?: SensorGroupMonitorRequest | null;
  sensorSetupActions?: PhysicsSensorSetupActions;
  canRunSimulations?: boolean;
  saveSimulationResults?: boolean;
  onSimulationParticipantsChange?: (characterId: number, target: ThreeDActionTarget) => void;
  scenarioOverlayLeftOffsetRem?: number;
  scenarioOverlaysObscured?: boolean;
  scenarioInstructionDimmed?: boolean;
  /** Reports user-driven Environment menu visibility to the Project toolbar owner. */
  onEnvironmentControlsOpenChange?: (open: boolean) => void;
  /** Opens the assigned Environment Model in its Project DetailsCard. */
  onOpenEnvironmentDetails?: () => void;
  hasProjectEnvironment?: boolean;
  environmentModelName?: string;
  onOpenTerrainDetails?: () => void;
  savedTerrainPlacement?: ProjectTerrainSurface['placement'] | null;
}

function isRapierFrameError(reason: unknown): boolean {
  const message = reason instanceof Error
    ? reason.message
    : typeof reason === 'string'
      ? reason
      : '';
  return message.includes('unreachable executed')
    || message.includes('recursive use of an object detected which would lead to unsafe aliasing in rust')
    || message.includes('attempted to take ownership of Rust value while it was borrowed');
}

// ✅ View Preset Types
interface ViewPreset {
  id: string;
  name: string;
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  layers: string[];
  createdAt: string;
}

// ✅ Marker colors by type
const getMarkerColor = (type: string): string => {
  const colors: Record<string, string> = {
    plantings: '#22c55e',
    beds: '#f59e0b',
    characters: '#8b5cf6',
    markers: '#ec4899',
    layers: '#06b6d4',
    designs: '#0ea5e9',
    farmbots: '#64748b',
  };
  return colors[type] || '#6b7280';
};

const normalizeSceneLayerType = (type: unknown): string => {
  const normalized = String(type ?? '').trim().toLowerCase();
  const aliases: Record<string, string> = {
    plant: 'plantings',
    plants: 'plantings',
    planting: 'plantings',
    bed: 'beds',
    character: 'characters',
    farmbot: 'farmbots',
    model: 'models',
    layer: 'layers',
    marker: 'markers',
  };
  return aliases[normalized] || normalized;
};

function calculateBounds(positions: { x: number; z: number }[]) {
  // ✅ Filter out NaN/Infinity positions before computing bounds
  const valid = positions.filter(p => isFinite(p.x) && isFinite(p.z));
  if (valid.length === 0) {
    return { minX: -20, maxX: 20, minZ: -20, maxZ: 20, width: 40, height: 40, centerX: 0, centerZ: 0 };
  }
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  valid.forEach(p => {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  });
  const padding = 15;
  return {
    minX: minX - padding,
    maxX: maxX + padding,
    minZ: minZ - padding,
    maxZ: maxZ + padding,
    width: maxX - minX + padding * 2,
    height: maxZ - minZ + padding * 2,
    centerX: (minX + maxX) / 2,
    centerZ: (minZ + maxZ) / 2,
  };
}

// Architecture can extend beyond Model bounds. Restore any finite, non-degenerate saved orbit.
function isSavedCameraCompatibleWithScene(view: ProjectThreeDViewState): boolean {
  const camera = view.cameraPosition, target = view.cameraTarget;
  return [...Object.values(camera), ...Object.values(target)].every(Number.isFinite)
    && Math.hypot(camera.x-target.x, camera.y-target.y, camera.z-target.z) > .001;
}

function SceneFrameReadyNotifier({ onReady }: { onReady: () => void }) {
  const reportedRef = useRef(false);

  useFrame(() => {
    if (reportedRef.current) return;
    reportedRef.current = true;
    onReady();
  });

  return null;
}

// v0.16.1-beta: Camera Controller — supports multiple view modes for selected characters
// v0.16.2-beta: re-added 'orbit' mode
type CameraViewMode = 'follow' | 'topdown' | 'firstperson' | 'orbit' | 'stationary';
type ThreeDScenePresentationPhase = 'pre-production' | 'production' | 'post-production';
type ThreeDSceneIntro = 'fade';

function CameraController({
  controlsRef,
  cameraFollowRef,
  mode,
  enabled,
}: {
  controlsRef: any;
  cameraFollowRef: React.MutableRefObject<THREE.Vector3 | null>;
  mode: CameraViewMode;
  enabled: boolean;
}) {
  const followTarget = useRef(new THREE.Vector3());
  // Track previous position for velocity/direction calculation
  const prevPos = useRef<THREE.Vector3 | null>(null); // null = uninitialized
  const facingDir = useRef(new THREE.Vector3(0, 0, 1)); // default forward
  const orbitElapsed = useRef(0); // accumulated time for orbit mode
  // Store original constraints to restore on unmount/mode change
  const originalConstraints = useRef<{ maxPolarAngle?: number; minDistance?: number; maxDistance?: number; enableDamping?: boolean }>({});

  // Apply and restore orbit constraints for angle-locked modes (topdown, firstperson)
  useEffect(() => {
    if (!controlsRef.current) return;
    const controls = controlsRef.current;

    // Save originals on first run
    if (originalConstraints.current.enableDamping === undefined) {
      originalConstraints.current = {
        maxPolarAngle: controls.maxPolarAngle,
        minDistance: controls.minDistance,
        maxDistance: controls.maxDistance,
        enableDamping: controls.enableDamping,
      };
    }

    if (!enabled) return;

    const orig = originalConstraints.current;

    switch (mode) {
      case 'topdown':
        controls.maxPolarAngle = 0.1;
        break;
      case 'firstperson':
        // Kill damping so manual camera positioning works immediately
        controls.enableDamping = false;
        controls.minDistance = 1;
        controls.maxDistance = 4;
        if (orig.maxPolarAngle !== undefined) controls.maxPolarAngle = orig.maxPolarAngle;
        break;
      default:
        // Restore original constraints for other modes
        if (orig.enableDamping !== undefined) controls.enableDamping = orig.enableDamping;
        if (orig.maxPolarAngle !== undefined) controls.maxPolarAngle = orig.maxPolarAngle;
        if (orig.minDistance !== undefined) controls.minDistance = orig.minDistance;
        if (orig.maxDistance !== undefined) controls.maxDistance = orig.maxDistance;
    }

    return () => {
      if (controlsRef.current) {
        if (orig.enableDamping !== undefined) controlsRef.current.enableDamping = orig.enableDamping;
        if (orig.maxPolarAngle !== undefined) controlsRef.current.maxPolarAngle = orig.maxPolarAngle;
        if (orig.minDistance !== undefined) controlsRef.current.minDistance = orig.minDistance;
        if (orig.maxDistance !== undefined) controlsRef.current.maxDistance = orig.maxDistance;
      }
    };
  }, [mode, enabled]);

  useFrame((_, delta) => {
    if (!enabled || !controlsRef.current || !cameraFollowRef.current) return;

    const controls = controlsRef.current;
    const charPos = cameraFollowRef.current;

    // Initialize/update prevPos for velocity tracking
    if (!prevPos.current) {
      prevPos.current = charPos.clone();
    }
    const dx = charPos.x - prevPos.current.x;
    const dz = charPos.z - prevPos.current.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist > 0.01) {
      // Smoothly blend facing direction toward movement direction
      const rawDir = new THREE.Vector3(dx / dist, 0, dz / dist);
      facingDir.current.lerp(rawDir, 0.15);
      facingDir.current.normalize();
    }
    prevPos.current.copy(charPos);

    switch (mode) {
      case 'follow':
        // Target + camera both track character at constant offset → character stays same size
        performLerp(followTarget.current, charPos, 0.08);
        controls.target.lerp(followTarget.current, 0.08);
        // Maintain camera at constant distance from character
        const camOffset = new THREE.Vector3().subVectors(controls.object.position, charPos);
        camOffset.y = Math.max(camOffset.y, 2); // keep at least 2 units above
        if (camOffset.length() > 1) camOffset.normalize().multiplyScalar(8); // constant 8-unit radius
        controls.object.position.lerp(charPos.clone().add(camOffset), 0.08);
        break;

      case 'topdown':
        // Target follows character, camera positioned directly overhead
        performLerp(followTarget.current, charPos, 0.08);
        controls.target.lerp(followTarget.current, 0.08);
        const overhead = new THREE.Vector3(charPos.x, charPos.y + 15, charPos.z);
        controls.object.position.lerp(overhead, 0.1);
        break;

      case 'orbit':
        // Slow orbit around the character at a fixed radius and height
        orbitElapsed.current += delta;
        performLerp(followTarget.current, charPos, 0.08);
        controls.target.lerp(followTarget.current, 0.08);
        const orbitAng = orbitElapsed.current * 0.3;
        const orbitPos = new THREE.Vector3(
          charPos.x + Math.cos(orbitAng) * 8,
          charPos.y + 5,
          charPos.z + Math.sin(orbitAng) * 8,
        );
        controls.object.position.lerp(orbitPos, 0.08);
        break;

      case 'firstperson':
        // Camera behind character based on smoothed facing direction
        const behindDist = 4.0;
        const camHeight = 1.2; // lower to ground — see beds, plants, and farmbots
        const lookAhead = new THREE.Vector3(
          charPos.x + facingDir.current.x * 3.0,
          charPos.y + 0.8, // look slightly above ground
          charPos.z + facingDir.current.z * 3.0,
        );
        controls.target.lerp(lookAhead, 0.12);
        const behindPos = new THREE.Vector3(
          charPos.x - facingDir.current.x * behindDist,
          charPos.y + camHeight,
          charPos.z - facingDir.current.z * behindDist,
        );
        controls.object.position.lerp(behindPos, 0.12);
        break;

      default:
        // stationary: no target tracking, no camera movement — free-roaming
        break;
    }
  });

  return null;
}

// Simple lerp helper
function performLerp(out: THREE.Vector3, target: THREE.Vector3, factor: number) {
  out.x += (target.x - out.x) * factor;
  out.y += (target.y - out.y) * factor;
  out.z += (target.z - out.z) * factor;
}

// ✅ v0.15.3: Keyboard shortcuts for canvas interaction
function SceneKeyboardControls({
  onEscape, onResetView, onToggleGrid, onFocusSelected,
  hasSelected,
}: {
  onEscape: () => void;
  onResetView: () => void;
  onToggleGrid: () => void;
  onFocusSelected: () => void;
  hasSelected: boolean;
}) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      switch (e.key.toLowerCase()) {
        case 'escape': e.preventDefault(); onEscape(); break;
        case 'r': if (!e.ctrlKey && !e.metaKey) { e.preventDefault(); onResetView(); } break;
        case 'g': if (!e.ctrlKey && !e.metaKey) { e.preventDefault(); onToggleGrid(); } break;
        case 'f': if (!e.ctrlKey && !e.metaKey && hasSelected) { e.preventDefault(); onFocusSelected(); } break;
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onEscape, onResetView, onToggleGrid, onFocusSelected, hasSelected]);
  return null;
}

// ✅ Camera Focus Animation Component
function CameraFocusAnimation({ target, controlsRef, onComplete }: any) {
  const { camera } = useThree();
  const progress = useRef(0);
  const startPos = useRef(new THREE.Vector3());
  const startTarget = useRef(new THREE.Vector3());
  const endPos = useRef(new THREE.Vector3());
  
  useEffect(() => {
    if (!controlsRef.current) return;
    
    startPos.current.copy(camera.position);
    startTarget.current.copy(controlsRef.current.target);
    
    const requestedCameraPosition = target.cameraPosition;
    if (
      requestedCameraPosition
      && [requestedCameraPosition.x, requestedCameraPosition.y, requestedCameraPosition.z]
        .every((value) => Number.isFinite(Number(value)))
    ) {
      endPos.current.set(
        Number(requestedCameraPosition.x),
        Number(requestedCameraPosition.y),
        Number(requestedCameraPosition.z),
      );
    } else {
      endPos.current.set(
        target.x + 4,
        target.y + 3,
        target.z + 4
      );
    }
    
    progress.current = 0;
  }, [target, camera, controlsRef]);
  
  useFrame(() => {
    if (!controlsRef.current) return;
    
    progress.current += 0.025;
    if (progress.current >= 1) {
      progress.current = 1;
      if (onComplete) onComplete();
    }
    
    const ease = 1 - Math.pow(1 - progress.current, 3);
    
    camera.position.lerpVectors(startPos.current, endPos.current, ease);
    controlsRef.current.target.lerpVectors(
      startTarget.current, 
      new THREE.Vector3(target.x, target.y, target.z), 
      ease
    );
    controlsRef.current.update();
  });
  
  return null;
}

function SceneHoverTitlePosition({ markerId, point, labelRef }: {
  markerId: string | undefined;
  point: [number, number, number] | undefined;
  labelRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { scene, camera, renderer } = useThree();
  const anchor = useRef<{ object: THREE.Object3D; local: THREE.Vector3 } | null>(null);
  const obstacleCache = useRef<{ time: number; rectangles: Array<{ x: number; y: number; width: number; height: number }> }>({ time: -Infinity, rectangles: [] });
  useEffect(() => { anchor.current = null; obstacleCache.current.time = -Infinity; }, [markerId, point]);
  useFrame(({ elapsed }) => {
    const label = labelRef.current;
    if (!label || !markerId) return;
    const viewport = renderer.domElement.getBoundingClientRect();
    if (!anchor.current) {
      const object = scene.getObjectByName(`threed-marker-${markerId}`);
      if (!object) return;
      object.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(object);
      if (box.isEmpty()) return;
      const center = box.getCenter(new THREE.Vector3());
      const top = new THREE.Vector3(center.x, box.max.y, center.z);
      const projectedTop = top.clone().project(camera);
      const projectedBottom = new THREE.Vector3(center.x, box.min.y, center.z).project(camera);
      // Large assets use the hovered surface rather than a distant geometry top.
      const world = point && Math.abs(projectedTop.y - projectedBottom.y) * viewport.height / 2 > 200
        ? new THREE.Vector3(...point) : top;
      anchor.current = { object, local: object.worldToLocal(world) };
    }
    const projected = anchor.current.object.localToWorld(anchor.current.local.clone()).project(camera);
    label.style.visibility = projected.z < -1 || projected.z > 1 ? 'hidden' : 'visible';
    if (elapsed - obstacleCache.current.time > 0.15) {
      obstacleCache.current.time = elapsed;
      obstacleCache.current.rectangles = Array.from(document.querySelectorAll<HTMLElement>('.threed-workspace-panel, [data-scene-hover-obstacle], [class*="z-40"]'))
        .filter(element => element !== label && element.getClientRects().length > 0)
        .map(element => { const r = element.getBoundingClientRect(); return { x: r.left - viewport.left, y: r.top - viewport.top, width: r.width, height: r.height }; });
    }
    const position = placeHoverTitle({ x: (projected.x + 1) * viewport.width / 2, y: (1 - projected.y) * viewport.height / 2 }, viewport, { width: label.offsetWidth, height: label.offsetHeight }, obstacleCache.current.rectangles);
    label.style.left = `${position.x}px`;
    label.style.top = `${position.y}px`;
  });
  return null;
}

// ✅ Incident Marker
function IncidentMarker3D({ incident, onClick, isSelected }: any) {
  const [hovered, setHovered] = useState(false);
  const color = incident.severity === 'critical' ? '#ef4444' :
                incident.severity === 'high' ? '#f97316' :
                incident.severity === 'medium' ? '#eab308' : '#22c55e';
  const size = isSelected ? 1.2 : 0.8;

  return (
    <group
      position={[Number(incident.position.x) || 0, Number(incident.position.y) || 0, Number(incident.position.z) || 0]}
      onClick={(e) => { e.stopPropagation(); if (onClick) onClick(); }}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      <mesh castShadow>
        <sphereGeometry args={[size * (hovered ? 1.3 : 1), 16, 16]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={isSelected ? 0.5 : 0.2} roughness={0.3} metalness={0.1} />
      </mesh>
      {isSelected && (
        <mesh>
          <ringGeometry args={[size * 1.5, size * 2, 32]} />
          <meshBasicMaterial color="#3b82f6" transparent opacity={0.6} side={THREE.DoubleSide} />
        </mesh>
      )}
      {hovered && (
        <Html position={[0, size * 2 + 0.5, 0]} distanceFactor={10}>
          <div className="bg-black/80 text-white text-xs px-2 py-1 rounded shadow-lg whitespace-nowrap pointer-events-none">
            {incident.title}
          </div>
        </Html>
      )}
    </group>
  );
}

function SceneMarkerRigidBody({
  sceneEnabled,
  visualMotionRef,
  onLivePosition,
  smoothPosition = false,
  soccerKickTarget,
  soccerKickActorPosition,
  modelPlacementTarget,
  position,
  rotation,
  ...props
}: RigidBodyProps & {
  sceneEnabled: boolean;
  visualMotionRef?: React.RefObject<THREE.Group | null>;
  soccerKickTarget?: { projectId: number; markerId: string };
  soccerKickActorPosition?: (request: SoccerKickRequest) => { x: number; y: number; z: number } | null;
  modelPlacementTarget?: { projectId: number; markerId: string };
  onLivePosition?: (position: { x: number; y: number; z: number }) => void;
  smoothPosition?: boolean;
}) {
  const rigidBodyRef = useRef<RapierRigidBody>(null);
  const syncGardenColliders = useMemo(createGardenColliderMotionSync, []);
  // Capture bounds after commit, then move only this owner's existing colliders
  // before the physics step. The body and rendered hierarchy remain mounted.
  useLayoutEffect(() => {
    if (sceneEnabled && rigidBodyRef.current && visualMotionRef?.current) {
      syncGardenColliders(rigidBodyRef.current, visualMotionRef.current, true);
    }
  });
  useBeforePhysicsStep(() => {
    if (sceneEnabled && rigidBodyRef.current && visualMotionRef?.current) {
      syncGardenColliders(rigidBodyRef.current, visualMotionRef.current);
    }
  });
  const { rapier, colliderStates } = useRapier();
  const pendingSoccerKickRef = useRef<SoccerKickApply | null>(null);
  const pendingActionCollisionRef = useRef<SoccerKickApply[]>([]);
  const pendingModelPlacementRef = useRef<ThreeDModelPlacement | null>(null);
  const consumedSoccerKickIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!soccerKickTarget) return;
    const acceptKick = (event: Event) => {
      const request = (event as CustomEvent<SoccerKickApply>).detail;
      if (!validSoccerKickRequest(request)
        || request.projectId !== soccerKickTarget.projectId
        || request.ballMarkerId !== soccerKickTarget.markerId
        || consumedSoccerKickIdsRef.current.has(request.requestId)) return;
      if (request.timing === 'contact') {
        if (!validThreeDActionCollisionSample(request.collision)) return;
        // One delayed frame can evaluate 15 poses for each of two feet before physics runs.
        const pending = pendingActionCollisionRef.current;
        if (pending.length >= 192) pending.shift();
        pending.push(request);
        return;
      }
      consumedSoccerKickIdsRef.current.add(request.requestId);
      pendingSoccerKickRef.current = request;
    };
    const cancelKick = (event: Event) => {
      const request = (event as CustomEvent<SoccerKickCancel>).detail;
      if (!request || request.projectId !== soccerKickTarget.projectId || request.ballMarkerId !== soccerKickTarget.markerId) return;
      consumedSoccerKickIdsRef.current.add(request.requestId);
      pendingActionCollisionRef.current = pendingActionCollisionRef.current.filter(item => item.requestId !== request.requestId || item.characterMarkerId !== request.characterMarkerId);
      if (pendingSoccerKickRef.current?.requestId === request.requestId && pendingSoccerKickRef.current.characterMarkerId === request.characterMarkerId) pendingSoccerKickRef.current = null;
    };
    window.addEventListener(THREED_SOCCER_KICK_APPLY_EVENT, acceptKick);
    window.addEventListener(THREED_SOCCER_KICK_CANCEL_EVENT, cancelKick);
    return () => { window.removeEventListener(THREED_SOCCER_KICK_APPLY_EVENT, acceptKick); window.removeEventListener(THREED_SOCCER_KICK_CANCEL_EVENT, cancelKick); };
  }, [soccerKickTarget?.projectId, soccerKickTarget?.markerId]);
  useEffect(() => {
    if (!modelPlacementTarget) return;
    const acceptPlacement = (event: Event) => {
      const request = (event as CustomEvent<ThreeDModelPlacement>).detail;
      if (request?.projectId !== modelPlacementTarget.projectId
        || request.markerId !== modelPlacementTarget.markerId
        || !request.position || !Object.values(request.position).every(Number.isFinite)) return;
      pendingModelPlacementRef.current = request;
    };
    window.addEventListener(THREED_MODEL_PLACEMENT_EVENT, acceptPlacement);
    return () => window.removeEventListener(THREED_MODEL_PLACEMENT_EVENT, acceptPlacement);
  }, [modelPlacementTarget?.projectId, modelPlacementTarget?.markerId]);
  useFrame(() => {
    if (!sceneEnabled || !onLivePosition || !rigidBodyRef.current) return;
    const current = rigidBodyRef.current.translation();
    if ([current.x, current.y, current.z].every(Number.isFinite)) onLivePosition({ x: current.x, y: current.y, z: current.z });
  });
  // Match Rapier's initial enabled state so initially hidden Layers synchronize.
  const previousSceneEnabledRef = useRef(true);
  const positionTuple = position as [number, number, number] | undefined;
  const rotationTuple = rotation as [number, number, number] | undefined;
  const positionKey = positionTuple?.join(':') ?? '';
  const rotationKey = rotationTuple?.join(':') ?? '';
  const appliedTransformKeyRef = useRef(`${positionKey}|${rotationKey}`);
  const pendingTransformRef = useRef<{
    position?: [number, number, number];
    rotation?: [number, number, number];
  } | null>(null);
  const liveInterpolationRef = useRef<{
    from: [number, number, number];
    to: [number, number, number];
    startedAt: number;
  } | null>(null);

  useEffect(() => {
    const transformKey = `${positionKey}|${rotationKey}`;
    if (appliedTransformKeyRef.current === transformKey) return;
    appliedTransformKeyRef.current = transformKey;
    pendingTransformRef.current = {
      position: positionTuple ? [...positionTuple] : undefined,
      rotation: rotationTuple ? [...rotationTuple] : undefined,
    };
  }, [positionKey, rotationKey]);

  useBeforePhysicsStep(() => {
    const placement = pendingModelPlacementRef.current;
    if (placement && rigidBodyRef.current) {
      pendingModelPlacementRef.current = null;
      pendingTransformRef.current = null;
      const body = rigidBodyRef.current;
      if (body.isDynamic()) {
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      body.setTranslation(placement.position, true);
    }
    const collisionSamples = pendingActionCollisionRef.current;
    pendingActionCollisionRef.current = [];
    type SphereCollider = ReturnType<RapierRigidBody['collider']>;
    const kicks: { request: SoccerKickApply; sphere?: SphereCollider }[] = [];
    const legacyKick = pendingSoccerKickRef.current;
    pendingSoccerKickRef.current = null;
    if (legacyKick) kicks.push({ request: legacyKick });
    for (const contact of collisionSamples) {
      let kickSphere: SphereCollider | undefined;
      if (consumedSoccerKickIdsRef.current.has(contact.requestId)) continue;
      const body = rigidBodyRef.current;
      if (!body || !sceneEnabled || !body.isEnabled() || !body.isDynamic()
        || !soccerKickActorPosition?.(contact)) continue;
      let hit = false;
      if (!placement && !pendingTransformRef.current && contact.collision) {
        for (let i = 0; i < body.numColliders(); i++) {
          const collider = body.collider(i);
          if (!collider.isEnabled() || collider.isSensor() || collider.shapeType() !== rapier.ShapeType.Ball) continue;
          const gap = kickFootBallGap(contact.collision, collider);
          if (Number.isFinite(gap)) contact.observeGap?.(gap);
          if (gap === 0) {
            kickSphere = collider;
            hit = true;
            break;
          }
        }
      }
      // A miss can keep sampling; an explicit placement cancels this action.
      if (!hit && !placement && !pendingTransformRef.current) continue;
      consumedSoccerKickIdsRef.current.add(contact.requestId);
      kicks.push({ request: contact, sphere: kickSphere });
    }
    for (const { request: kick, sphere } of kicks) {
      let kickSphere = sphere;
      const body = rigidBodyRef.current;
      const actorPosition = soccerKickActorPosition?.(kick);
      if (body && kick.timing !== 'contact') {
        const sphereName = `kick-ball-${kick.ballMarkerId}`;
        for (let i = 0; i < body.numColliders(); i++) {
          const collider = body.collider(i);
          if (colliderStates.get(collider.handle)?.object.name === sphereName && collider.isEnabled()
            && !collider.isSensor() && collider.shapeType() === rapier.ShapeType.Ball) {
            kickSphere = collider;
            break;
          }
        }
      }
      let goal: { x: number; y: number; z: number } | undefined;
      if (kick.goalSensor) {
        const name = soccerGoalColliderName(kick.goalSensor);
        for (const { object, collider } of colliderStates.values()) {
          if (object.name !== name || !collider.isEnabled() || !collider.isSensor()) continue;
          goal = collider.translation();
          break;
        }
      }
      const impulse = sceneEnabled && soccerKickTarget?.markerId === kick.ballMarkerId
        && soccerKickTarget.projectId === kick.projectId
        && body?.isDynamic() && body.isEnabled() && kickSphere && (!kick.goalSensor || goal)
        // Explicit placement takes precedence over an impulse queued for the
        // previous position, including placement consumed earlier this step.
        && !placement && !pendingTransformRef.current && actorPosition
        ? planSoccerKickImpulse({
          actor: actorPosition,
          ball: kickSphere.translation(),
          velocity: body.linvel(),
          mass: body.mass(),
          goal,
          goalDirection: kick.goalDirection,
        }) : null;
      if (impulse && body) body.applyImpulse(impulse, true);
      window.dispatchEvent(new CustomEvent<SoccerKickResult>(THREED_SOCCER_KICK_RESULT_EVENT, {
        detail: { requestId: kick.requestId, projectId: kick.projectId,
          ballMarkerId: kick.ballMarkerId, applied: Boolean(impulse),
          ...(kick.goalSensor && !goal && { reason: 'goal-unavailable' }),
          ...(kick.collision ? { closestGap: 0 } : {}) },
      }));
    }
    const pending = pendingTransformRef.current;
    const body = rigidBodyRef.current;
    if (!body) return;
    if (pending) {
      pendingTransformRef.current = null;
      // An explicit placement starts at rest, independent of prior simulation.
      if (body.isDynamic()) {
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      if (pending.position) {
        if (smoothPosition) {
          const current = body.translation();
          liveInterpolationRef.current = {
            from: [current.x, current.y, current.z],
            to: pending.position,
            startedAt: Date.now(),
          };
        } else {
          body.setTranslation({
            x: pending.position[0],
            y: pending.position[1],
            z: pending.position[2],
          }, true);
        }
      }
      if (pending.rotation) {
        const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(
          pending.rotation[0],
          pending.rotation[1],
          pending.rotation[2],
        ));
        body.setRotation(quaternion, true);
      }
    }
    const interpolation = liveInterpolationRef.current;
    if (smoothPosition && interpolation) {
      const progress = Math.min((Date.now() - interpolation.startedAt) / 350, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = {
        x: THREE.MathUtils.lerp(interpolation.from[0], interpolation.to[0], eased),
        y: THREE.MathUtils.lerp(interpolation.from[1], interpolation.to[1], eased),
        z: THREE.MathUtils.lerp(interpolation.from[2], interpolation.to[2], eased),
      };
      body.setNextKinematicTranslation(next);
      if (progress >= 1) liveInterpolationRef.current = null;
    }
  });

  useEffect(() => () => {
    // @react-three/rapier 2.2.0 does not clear forwarded RigidBody refs when
    // the body is removed. Never retain a wrapper around a freed WASM handle.
    rigidBodyRef.current = null;
  }, []);

  useEffect(() => {
    if (previousSceneEnabledRef.current === sceneEnabled) return;
    const body = rigidBodyRef.current;
    if (!body) return;
    previousSceneEnabledRef.current = sceneEnabled;
    body.setEnabled(sceneEnabled);
  }, [sceneEnabled]);

  return <RigidBody ref={rigidBodyRef} position={position} rotation={rotation} {...props} />;
}

function EnvironmentCollisionPreview({
  boxes,
}: {
  boxes: ThreeDEnvironmentCollisionPreviewPlan['boxes'];
}) {
  const geometry = useMemo(() => {
    const vertices: number[] = [];
    const edgePairs = [
      [0, 1], [1, 3], [3, 2], [2, 0],
      [4, 5], [5, 7], [7, 6], [6, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    for (const box of boxes) {
      const [cx, cy, cz] = box.center;
      const [hx, hy, hz] = box.halfExtents;
      const corners: Array<[number, number, number]> = [
        [cx - hx, cy - hy, cz - hz],
        [cx + hx, cy - hy, cz - hz],
        [cx - hx, cy + hy, cz - hz],
        [cx + hx, cy + hy, cz - hz],
        [cx - hx, cy - hy, cz + hz],
        [cx + hx, cy - hy, cz + hz],
        [cx - hx, cy + hy, cz + hz],
        [cx + hx, cy + hy, cz + hz],
      ];
      for (const [start, end] of edgePairs) vertices.push(...corners[start], ...corners[end]);
    }
    return new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.Float32BufferAttribute(vertices, 3),
    );
  }, [boxes]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <lineSegments
      name="environment-collision-preview"
      geometry={geometry}
      frustumCulled={false}
      renderOrder={1000}
      raycast={() => null}
    >
      <lineBasicMaterial color="#22d3ee" depthTest={false} depthWrite={false} transparent opacity={0.9} />
    </lineSegments>
  );
}

function SensorDirectionArrow({ sensor }: { sensor: PhysicsSensorCuboid }) {
  const ref = useRef<THREE.Group>(null);
  const worldRotation = useRef(new THREE.Quaternion());
  useFrame(() => {
    if (!ref.current) return;
    if (sensor.directionSpace === 'local') {
      ref.current.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), sensor.rotationY * Math.PI / 180);
    } else if (ref.current.parent) {
      ref.current.parent.getWorldQuaternion(worldRotation.current);
      ref.current.quaternion.copy(worldRotation.current).invert();
    }
  });
  const normal = sensorEntryNormal(sensor.entrySide);
  const outward = new THREE.Vector3(normal.x, normal.y, normal.z);
  // Keep the direction marker readable without spanning a wide goal sensor.
  const length = 2.65;
  return <group ref={ref} position={[sensor.position.x, sensor.position.y, sensor.position.z]}>
    <arrowHelper args={[outward.clone().negate(), outward.multiplyScalar(length - 0.25), length, 0x22d3ee, 0.52, 0.32]} />
  </group>;
}

const SceneSensorVisibility = createContext<{
  showAll: boolean;
  ownerId: string | null;
  sensorId: string | null;
}>({ showAll: false, ownerId: null, sensorId: null });

function PhysicsSensorCuboidChildren({
  marker,
  projectId,
  enabled,
  physicsDebug,
  onPhysicsEvent,
}: {
  marker: any;
  projectId?: number;
  enabled: boolean;
  physicsDebug: boolean;
  onPhysicsEvent?: (event: Readonly<ThreeDPhysicsEventV1>) => void;
}) {
  const transform = useOptionalSceneTransform();
  const sensors = useMemo(() => readPhysicsSensorCuboids(marker.metadata), [marker.metadata]);
  const { showAll, ownerId, sensorId } = useContext(SceneSensorVisibility);
  const focusedSensorId = ownerId === marker.id ? sensorId : null;
  const target = useMemo<ThreeDRuntimeMarkerIdentity | null>(() => {
    const assetId = Number(marker.data?.id);
    const moduleType = normalizeThreeDRuntimeMarkerModuleType(marker.type);
    return moduleType && Number.isSafeInteger(assetId) && assetId > 0
      ? { moduleType, assetId }
      : null;
  }, [marker.data?.id, marker.type]);
  const adaptersRef = useRef(new Map<string, ThreeDRapierPhysicsEventAdapter>());
  const contactsRef = useRef(new SensorContactTracker());
  useEffect(() => { if (!enabled) contactsRef.current.clear(); }, [enabled]);

  const emit = useCallback((kind: 'sensor-enter' | 'sensor-exit', payload: any, sensor: PhysicsSensorCuboid) => {
    if (!enabled || !projectId || !target) return;
    if (payload?.other?.collider?.isSensor?.()) return;
    const physicsIdentity = payload?.other?.rigidBodyObject?.userData?.threeDPhysics;
    if (!physicsIdentity || (sensor.detection === 'movable-ball' && !physicsIdentity.isMovableBall)) return;
    const source = physicsIdentity.identity as ThreeDRuntimeMarkerIdentity | undefined;
    if (!source || source.moduleType !== 'models' || !Number.isSafeInteger(source.assetId) || source.assetId <= 0) return;
    const sourceMarkerId = Number(physicsIdentity.projectMarkerId);
    const instanceMarkerId = Number.isSafeInteger(sourceMarkerId) && sourceMarkerId > 0
      ? sourceMarkerId : undefined;
    const sourceKey = instanceMarkerId === undefined
      ? createThreeDRuntimeMarkerKey(source) : `marker:${instanceMarkerId}`;
    if (!contactsRef.current.observe(kind, sensor.id, sourceKey, payload.other.collider?.handle ?? 0)) return;
    if (kind === 'sensor-enter' && sensor.direction === 'unidirectional') {
      const collider = payload.target?.collider;
      const sourceCollider = payload.other?.collider;
      const body = payload.other?.rigidBody;
      if (!collider || !sourceCollider || !body || !acceptsSensorEntry(sensor,
        { position: collider.translation(), rotation: collider.rotation() },
        { position: sourceCollider.translation(), velocity: body.linvel() },
      )) return;
    }
    let adapter = adaptersRef.current.get(sourceKey);
    if (!adapter) {
      adapter = createThreeDRapierPhysicsEventAdapter({ projectId, source, sourceMarkerId: instanceMarkerId });
      adaptersRef.current.set(sourceKey, adapter);
    }

    onPhysicsEvent?.(adapter.observe({
      kind,
      occurredAt: new Date().toISOString(),
      target,
      sensor: { ownerMarkerId: Number(marker.data?.projectMarkerId ?? marker.data?.id), id: sensor.id },
      tags: ['physics_sensor'],

    }));
  }, [enabled, onPhysicsEvent, projectId, target, marker.data?.projectMarkerId, marker.data?.id]);

  return <>
    <group name={`threed-transform-owner:${projectId}:${marker.id}`} />
    {sensors.map((sensor) => <CuboidCollider
      key={`physics-sensor-${sensor.id}`}
      name={`threed-sensor:${Number(marker.data?.projectMarkerId ?? marker.data?.id)}:${sensor.id}`}
      sensor
      args={[sensor.width / 2, sensor.height / 2, sensor.depth / 2]}
      position={[sensor.position.x, sensor.position.y, sensor.position.z]}
      rotation={[0, sensor.rotationY * Math.PI / 180, 0]}
      onIntersectionEnter={(payload) => emit('sensor-enter', payload, sensor)}
      onIntersectionExit={(payload) => emit('sensor-exit', payload, sensor)}
    />)}
    {enabled && sensors.map(sensor => {
      const focused = sensor.id === focusedSensorId;
      const transforming = transform?.session?.objectKey === `${projectId}:${marker.id}:${sensor.id}`;
      if ((!focused && !showAll && !physicsDebug) || transforming) return null;
      return <group key={sensor.id}>
        <SensorBoxOutline
          name={`threed-sensor-outline:${sensor.id}`}
          color={sensor.behavior === 'counter' ? '#22d3ee' : '#fbbf24'}
          position={[sensor.position.x, sensor.position.y, sensor.position.z]}
          rotation={[0, sensor.rotationY * Math.PI / 180, 0]}
          scale={[sensor.width, sensor.height, sensor.depth]}
        />
        {sensor.direction === 'unidirectional' && <SensorDirectionArrow sensor={sensor} />}
      </group>;
    })}
  </>;
}

function LevelBallMarkerRings({ isSelected, isActionTarget }: { isSelected: boolean; isActionTarget: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const parentWorldRotation = useRef(new THREE.Quaternion());
  useFrame(() => {
    const group = groupRef.current;
    if (!group?.parent) return;
    group.parent.getWorldQuaternion(parentWorldRotation.current);
    group.quaternion.copy(parentWorldRotation.current).invert();
  });
  return <group ref={groupRef}>
    {isSelected && <FadingRing position={[0, 0.02, 0]} innerRadius={0.9} outerRadius={1.2} />}
    {isActionTarget && <PulseRing position={[0, 0.025, 0]} color="#10b981" size={1.05} />}
  </group>;
}

function ProjectModelMarkerBody({
  marker,
  onLivePosition,
  soccerKickActorPosition,
  characterLayerEnabled,
  position,
  rotation,
  scale,
  onClick,
  isSelected,
  showModelSelectionOutline,
  isActionTarget,
  groupBallTarget,
  isLayerEnabled,
  physicsDebug,
  placementActive,
  onPlacementHover,
  onPlacementClick,
  onModelRuntimeSettled,
  characterSpawnPositions,
  projectId,
  onSensorPhysicsEvent,
  onModelPlanImage,
}: {
  onModelPlanImage?: (projectId: number, markerId: string, image: ModelPlanImage | null) => void;
  marker: any;
  onLivePosition?: (position: { x: number; y: number; z: number }) => void;
  soccerKickActorPosition?: (request: SoccerKickRequest) => { x: number; y: number; z: number } | null;
  characterLayerEnabled?: boolean;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  onClick?: () => void;
  isSelected: boolean;
  showModelSelectionOutline: boolean;
  isActionTarget: boolean;
  groupBallTarget?: boolean;
  isLayerEnabled: boolean;
  physicsDebug: boolean;
  placementActive: boolean;
  onPlacementHover?: (position: { x: number; y: number; z: number }) => void;
  onPlacementClick?: (position: { x: number; y: number; z: number }) => void;
  onModelRuntimeSettled?: (markerId: string, bounds: ModelCollisionBounds | null) => void;
  characterSpawnPositions: Array<{ x: number; y: number; z: number }>;
  projectId?: number;
  onSensorPhysicsEvent?: (event: Readonly<ThreeDPhysicsEventV1>) => void;
}) {
  const isEnvironment = isProjectModelEnvironment(marker.metadata);
  const isMovableBall = isProjectModelMovableBall(marker.metadata);
  const shadowAnchor = useRef<THREE.Group>(null);
  const hasModelFile = typeof marker.data?.filePath === 'string' && marker.data.filePath.trim().length > 0;
  const requestedCollisionMode = resolveProjectModelCollisionMode(marker.metadata, isEnvironment);
  const wantsSurfaceCollider = requestedCollisionMode === 'triangle-surface' && !isMovableBall;
  const [collisionBounds, setCollisionBounds] = useState<ModelCollisionBounds | null>(null);
  const selectionBox = useMemo(() => collisionBounds ? new THREE.BoxGeometry(
    collisionBounds.halfExtents[0] * 2,
    collisionBounds.halfExtents[1] * 2,
    collisionBounds.halfExtents[2] * 2,
  ) : null, [collisionBounds]);
  useEffect(() => () => selectionBox?.dispose(), [selectionBox]);
  const [modelPlanCapture, setModelPlanCapture] = useState<ModelPlanCapture | null>(null);
  const [regionsReady, setRegionsReady] = useState(false);
  const [geometryAudit, setGeometryAudit] = useState<ModelGeometryAudit | null>(null);
  const [collisionPreview, setCollisionPreview] = useState<ThreeDEnvironmentCollisionPreviewPlan | null>(null);
  const [modelVisualSettled, setModelVisualSettled] = useState(false);
  const [modelLoadFailed, setModelLoadFailed] = useState(false);
  const handleCollisionBoundsChange = useCallback((bounds: ModelCollisionBounds | null) => {
    setCollisionBounds(bounds);
  }, []);
  useEffect(() => () => {
    if (projectId) onModelPlanImage?.(projectId, String(marker.id), null);
  }, [projectId, marker.id, onModelPlanImage]);
  useEffect(() => {
    if (!projectId || !onModelPlanImage) return;
    const url = marker.data?.imageTopViewUrl;
    const planBounds = modelPlanCapture?.bounds ?? collisionBounds;
    if (!isLayerEnabled) {
      onModelPlanImage(projectId, String(marker.id), null); return;
    }
    if (!planBounds) return;
    onModelPlanImage(projectId, String(marker.id), modelPlanImage(String(marker.id), url, planBounds, position, rotation, marker.name, modelPlanCapture?.url));
  }, [collisionBounds, modelPlanCapture, marker.id, marker.name, marker.data?.imageTopViewUrl, projectId, onModelPlanImage, isLayerEnabled, position[0], position[1], position[2], rotation[0], rotation[1], rotation[2]]);
  const handleModelVisualSettled = useCallback(() => setModelVisualSettled(true), []);
  const handleModelRuntimeError = useCallback((message: string | null) => {
    setModelLoadFailed(Boolean(message));
  }, []);

  useEffect(() => {
    if (physicsDebug) {
      console.debug('[ThreeD Model Physics]', {
        markerId: marker.id,
        modelId: marker.data?.modelId,
        scale,
        bounds: collisionBounds,
        ...(isEnvironment ? { geometryAudit: geometryAudit ? {
          ...geometryAudit, surfaceCollider: undefined, regionIndex: undefined,
          surfaceTriangleCount: (geometryAudit.surfaceCollider?.indices.length ?? 0) / 3,
        } : null } : {}),
        ...(isEnvironment && collisionPreview ? {
          collisionPreview: {
            sourceBoxCount: collisionPreview.sourceBoxCount,
            eligibleBoxCount: collisionPreview.eligibleBoxCount,
            previewBoxCount: collisionPreview.previewBoxCount,
            invalidBoxCount: collisionPreview.invalidBoxCount,
            tinyBoxCount: collisionPreview.tinyBoxCount,
            floorLikeBoxCount: collisionPreview.floorLikeBoxCount,
            mergedSourceBoxCount: collisionPreview.mergedSourceBoxCount,
            omittedBoxCount: collisionPreview.omittedBoxCount,
          },
        } : {}),
      });
    }
  }, [collisionBounds, collisionPreview, geometryAudit, isEnvironment, marker.data?.modelId, marker.id, physicsDebug, scale]);

  const ballPhysics = resolveBallPhysics(marker.metadata?.ballPhysics);
  const modelVolumeSensor = !isMovableBall && !isEnvironment
    ? readModelVolumeSensor(marker.metadata)
    : null;
  const markerIdentity = useMemo<ThreeDRuntimeMarkerIdentity | null>(() => {
    const assetId = Number(marker.data?.id);
    return Number.isSafeInteger(assetId) && assetId > 0
      ? { moduleType: 'models', assetId }
      : null;
  }, [marker.data?.id]);
  const projectMarkerId = Number(marker.data?.projectMarkerId);
  const instanceMarkerId = Number.isSafeInteger(projectMarkerId) && projectMarkerId > 0
    ? projectMarkerId : undefined;
  const volumeAdaptersRef = useRef(new Map<string, ThreeDRapierPhysicsEventAdapter>());
  const emitVolumeSensorEvent = useCallback((
    kind: 'sensor-enter' | 'sensor-exit',
    payload: any,

  ) => {
    if (!isLayerEnabled || !projectId || !markerIdentity) return;
    if (payload?.other?.collider?.isSensor?.()) return;
    const physicsIdentity = payload?.other?.rigidBodyObject?.userData?.threeDPhysics;
    if (!physicsIdentity?.isMovableBall) return;
    const source = physicsIdentity.identity as ThreeDRuntimeMarkerIdentity | undefined;
    if (!source || source.moduleType !== 'models' || !Number.isSafeInteger(source.assetId) || source.assetId <= 0) return;
    const sourceMarkerId = Number(physicsIdentity.projectMarkerId);
    const instanceMarkerId = Number.isSafeInteger(sourceMarkerId) && sourceMarkerId > 0
      ? sourceMarkerId : undefined;
    const sourceKey = instanceMarkerId === undefined
      ? createThreeDRuntimeMarkerKey(source) : `marker:${instanceMarkerId}`;
    let adapter = volumeAdaptersRef.current.get(sourceKey);
    if (!adapter) {
      adapter = createThreeDRapierPhysicsEventAdapter({ projectId, source, sourceMarkerId: instanceMarkerId });
      volumeAdaptersRef.current.set(sourceKey, adapter);
    }
    onSensorPhysicsEvent?.(adapter.observe({
      kind,
      occurredAt: new Date().toISOString(),
      target: markerIdentity,
      sensor: { ownerMarkerId: Number(marker.data?.projectMarkerId ?? marker.data?.id), id: 'model-volume' },
      tags: ['physics_sensor'],
    }));
  }, [isLayerEnabled, markerIdentity, onSensorPhysicsEvent, projectId, marker.data?.projectMarkerId, marker.data?.id]);
  const surfaceCollider = wantsSurfaceCollider ? geometryAudit?.surfaceCollider : null;
  const regionIndex = isEnvironment && wantsSurfaceCollider ? geometryAudit?.regionIndex : undefined;
  useEffect(() => { setRegionsReady(false); }, [regionIndex, wantsSurfaceCollider]);
  const effectiveCollisionMode = resolveProjectModelEffectiveCollisionMode({
    requestedMode: requestedCollisionMode,
    isEnvironment,
    isMovableBall,
    surfaceReady: Boolean(surfaceCollider),
    regionsReady,
  });
  const stationaryCollisionReady = isProjectModelStationaryCollisionReady({
    requestedMode: requestedCollisionMode,
    isEnvironment,
    hasModelFile,
    loadFailed: modelLoadFailed,
    visualSettled: modelVisualSettled,
    hasBounds: collisionBounds !== null,
    hasGeometryAudit: geometryAudit !== null,
    hasSurface: Boolean(surfaceCollider),
    hasRegions: regionsReady,
    hasCollisionPreview: collisionPreview !== null,
  });
  useEffect(() => {
    if (isMovableBall) {
      if (modelVisualSettled || modelLoadFailed) onModelRuntimeSettled?.(String(marker.id), collisionBounds);
      return;
    }
    if (stationaryCollisionReady) onModelRuntimeSettled?.(String(marker.id), collisionBounds);
  }, [isMovableBall, marker.id, collisionBounds, modelLoadFailed, modelVisualSettled, onModelRuntimeSettled, stationaryCollisionReady]);
  useEffect(() => {
    if (!physicsDebug) return;
    console.debug('[ThreeD Model Collision]', {
      markerId: marker.id,
      requestedCollisionMode,
      effectiveCollisionMode,
      fallbackActive: effectiveCollisionMode === 'box-fallback',
      surfaceTriangleCount: (surfaceCollider?.indices.length ?? 0) / 3,
      fallbackReason: geometryAudit?.surfaceDiagnostic?.reason,
    });
  }, [effectiveCollisionMode, geometryAudit?.surfaceDiagnostic?.reason, marker.id, physicsDebug, requestedCollisionMode, surfaceCollider]);
  const colliderKey = collisionBounds
    ? [...collisionBounds.center, ...collisionBounds.halfExtents]
        .map((value) => value.toFixed(4))
        .join(':')
    : null;
  const environmentColliderPlan = useMemo(() => {
    if (!isEnvironment || !collisionPreview) return null;
    const inverseRotation = new THREE.Quaternion()
      .setFromEuler(new THREE.Euler(...rotation))
      .invert();
    const localCharacterPositions = characterSpawnPositions.map((spawn) => {
      const local = new THREE.Vector3(
        spawn.x - position[0],
        spawn.y - position[1],
        spawn.z - position[2],
      ).applyQuaternion(inverseRotation);
      return { x: local.x, y: local.y, z: local.z };
    });
    const exclusions = localCharacterPositions.map((local) => {
      return {
        min: [local.x - 1.25, local.y - 1, local.z - 1.25] as [number, number, number],
        max: [local.x + 1.25, local.y + 3, local.z + 1.25] as [number, number, number],
      };
    });
    return createThreeDEnvironmentColliderActivationPlan(
      collisionPreview,
      exclusions,
      localCharacterPositions,
    );
  }, [characterSpawnPositions, collisionPreview, isEnvironment, position, rotation]);

  useEffect(() => {
    if (!physicsDebug || !isEnvironment || !environmentColliderPlan) return;
    console.debug('[ThreeD Environment Colliders]', {
      markerId: marker.id,
      requestedCollisionMode,
      effectiveCollisionMode,
      surfaceDiagnostic: geometryAudit?.surfaceDiagnostic,
      surfaceTriangleCount: (surfaceCollider?.indices.length ?? 0) / 3,
      plannedBoxCount: environmentColliderPlan.plannedBoxCount,
      activeColliderCount: surfaceCollider ? 1 : environmentColliderPlan.activeColliderCount,
      deferredColliderCount: surfaceCollider ? 0 : environmentColliderPlan.deferredColliderCount,
      spawnOverlapDeferredCount: surfaceCollider ? 0 : environmentColliderPlan.spawnOverlapDeferredCount,
      oversizedDeferredCount: environmentColliderPlan.oversizedDeferredCount,
      capacityDeferredCount: environmentColliderPlan.capacityDeferredCount,
      priorityPointCount: environmentColliderPlan.priorityPointCount,
      prioritySelectedCount: environmentColliderPlan.prioritySelectedCount,
      coverageSelectedCount: environmentColliderPlan.coverageSelectedCount,
    });
  }, [effectiveCollisionMode, environmentColliderPlan, geometryAudit, isEnvironment, marker.id, physicsDebug, requestedCollisionMode, surfaceCollider, regionIndex, regionsReady]);

  useEffect(() => {
    if (!physicsDebug || !isEnvironment) return;
    console.debug('[ThreeD Environment Regions]', {
      markerId: marker.id,
      phase: geometryAudit?.regionPreparation?.phase ?? (surfaceCollider ? 'full-surface' : 'waiting-for-audit'),
      reason: geometryAudit?.regionPreparation?.reason,
      batches: geometryAudit?.regionPreparation?.batches,
      totalRegions: regionIndex?.regions.length ?? 0,
      referenceBytes: regionIndex?.referenceBytes ?? 0,
      fallbackActive: !surfaceCollider && !regionsReady,
    });
  }, [physicsDebug, isEnvironment, marker.id, geometryAudit, regionIndex, regionsReady, surfaceCollider]);

  return (
    <>
    <SceneMarkerRigidBody
      sceneEnabled={isLayerEnabled}
      type={isMovableBall && collisionBounds ? 'dynamic' : 'fixed'}
      onLivePosition={isMovableBall ? onLivePosition : undefined}
      soccerKickTarget={isMovableBall && (isActionTarget || groupBallTarget) && characterLayerEnabled && projectId
        ? { projectId, markerId: String(marker.id) } : undefined}
      soccerKickActorPosition={soccerKickActorPosition}
      modelPlacementTarget={projectId ? { projectId, markerId: String(marker.id) } : undefined}
      ccd={isMovableBall}
      gravityScale={isMovableBall ? ballPhysics.gravityScale : 1}
      linearDamping={isMovableBall ? ballPhysics.damping : 0}
      angularDamping={isMovableBall ? ballPhysics.damping : 0}
      colliders={false}
      position={position}
      rotation={rotation}
      userData={markerIdentity ? {
        threeDPhysics: { identity: markerIdentity, projectMarkerId: instanceMarkerId, isMovableBall },
        // Balls remain physical obstacles, not Character suspension platforms.
        ...(isMovableBall ? { ecctrl: { excludeCharacterRay: true } } : {}),
      } : undefined}
    >
      {!isMovableBall && !modelVolumeSensor && collisionBounds && colliderKey && (
        (effectiveCollisionMode === 'box' || (!isEnvironment && effectiveCollisionMode === 'box-fallback')) &&
        <CuboidCollider
          key={colliderKey}
          args={collisionBounds.halfExtents}
          position={collisionBounds.center}
        />
      )}
      {isMovableBall && collisionBounds && (
        <group ref={shadowAnchor} position={collisionBounds.center} />
      )}
      {isMovableBall && collisionBounds && (
        <BallCollider key={colliderKey} name={`kick-ball-${marker.id}`} args={[Math.max(...collisionBounds.halfExtents)]}
          position={collisionBounds.center} mass={ballPhysics.mass} friction={ballPhysics.friction} restitution={ballPhysics.restitution} />
      )}
      {modelVolumeSensor && collisionBounds && (
        <CuboidCollider
          key={`model-volume-${colliderKey}`}
          name={`threed-sensor:${Number(marker.data?.projectMarkerId ?? marker.data?.id)}:model-volume`}
          sensor
          args={collisionBounds.halfExtents}
          position={collisionBounds.center}
          onIntersectionEnter={(payload) => emitVolumeSensorEvent('sensor-enter', payload)}
          onIntersectionExit={(payload) => emitVolumeSensorEvent('sensor-exit', payload)}
        />
      )}
      <PhysicsSensorCuboidChildren
        marker={marker}
        projectId={projectId}
        enabled={isLayerEnabled}
        physicsDebug={physicsDebug}
        onPhysicsEvent={onSensorPhysicsEvent}
      />
      {regionIndex && <EnvironmentRegionColliders index={regionIndex} enabled={isLayerEnabled} physicsDebug={physicsDebug} markerId={String(marker.id)} position={position} rotation={rotation} onReady={setRegionsReady} />}
      {surfaceCollider && <TrimeshCollider args={[surfaceCollider.vertices, surfaceCollider.indices]} />}
      {isEnvironment && effectiveCollisionMode === 'box-fallback' && collisionPreview?.groundBoxes?.map((box, index) => (
        <CuboidCollider key={`environment-ground-${index}`} args={box.halfExtents} position={box.center} />
      ))}
      {isEnvironment && effectiveCollisionMode === 'box-fallback' && environmentColliderPlan?.boxes.map((box, index) => (
        <CuboidCollider
          key={`environment-collider-${index}`}
          args={box.halfExtents}
          position={box.center}
        />
      ))}
      <group
        visible={isLayerEnabled}
        onPointerMove={(event) => {
          if (!isLayerEnabled || !placementActive) return;
          event.stopPropagation();
          onPlacementHover?.({ x: event.point.x, y: event.point.y, z: event.point.z });
        }}
        onClick={(event) => {
          if (!isLayerEnabled || (isEnvironment && !placementActive)) return;
          event.stopPropagation();
          if (placementActive) {
            onPlacementClick?.({ x: event.point.x, y: event.point.y, z: event.point.z });
            return;
          }
          // An Environment/Base Map is the Scene's stationary interaction
          // surface. Direct geometry clicks must not replace the user's active
          // marker selection or open its DetailsCard; deliberate Project and
          // toolbar controls retain authority over Environment management.
          if (isEnvironment) return;
          onClick?.();
        }}
      >
        <ModelMarker3D
          model={marker.data}
          position={[0, 0, 0]}
          scale={scale}
          applyStoredScale={false}
          animationSpeed={marker.data?.animationSpeed || 1}
          onCollisionBoundsChange={handleCollisionBoundsChange}
          onPlanImageChange={onModelPlanImage && !(typeof marker.data?.imageTopViewUrl === 'string' && marker.data.imageTopViewUrl.startsWith('https://')) ? setModelPlanCapture : undefined}
          enableSurfaceCollider={wantsSurfaceCollider}
          onGeometryAuditChange={wantsSurfaceCollider ? setGeometryAudit : undefined}
          onEnvironmentCollisionPreviewChange={isEnvironment && wantsSurfaceCollider ? setCollisionPreview : undefined}
          onRuntimeSettled={handleModelVisualSettled}
          onRuntimeError={handleModelRuntimeError}
        />
        {isSelected && showModelSelectionOutline && !isMovableBall && collisionBounds && selectionBox && (
          <lineSegments position={collisionBounds.center} raycast={() => null}>
            <edgesGeometry args={[selectionBox]} />
            <lineBasicMaterial color="#22d3ee" transparent opacity={0.65} depthTest />
          </lineSegments>
        )}
        {isEnvironment && effectiveCollisionMode === 'box-fallback' && physicsDebug && environmentColliderPlan && (
          <EnvironmentCollisionPreview boxes={environmentColliderPlan.boxes} />
        )}
        {isMovableBall
          ? <LevelBallMarkerRings isSelected={isSelected} isActionTarget={isActionTarget} />
          : <>
            {isSelected && <FadingRing position={[0, 0.02, 0]} innerRadius={0.9} outerRadius={1.2} />}
            {isActionTarget && <PulseRing position={[0, 0.025, 0]} color="#10b981" size={1.05} />}
          </>}
      </group>
    </SceneMarkerRigidBody>
    {isLayerEnabled && isMovableBall && collisionBounds && (
      <BallContactShadow anchor={shadowAnchor} radius={Math.max(...collisionBounds.halfExtents)} />
    )}
    </>
  );
}

function characterSceneSignature(marker: any): string {
  const data = marker?.data ?? {};
  const model = data.model ?? {};
  return JSON.stringify({
    characterPhysics: marker.metadata?.characterPhysics ?? null,
    markerId: String(marker?.id ?? ''),
    sourceId: Number(data.id),
    characterId: String(data.characterId ?? ''),
    name: String(data.name ?? marker?.name ?? ''),
    type: String(data.type ?? ''),
    status: String(data.status ?? 'active'),
    visible: data.visible !== false,
    isMovable: data.isMovable === true,
    movementType: String(data.movementType ?? ''),
    speed: Number(data.speed ?? 0),
    scale: Number(data.scale ?? 1),
    scaleMultiplier: Number(data.scaleMultiplier ?? 1),
    rotation: Number(data.rotation ?? 0),
    model: {
      id: Number(model.id),
      filePath: String(model.filePath ?? ''),
      modelType: String(model.modelType ?? ''),
      modelName: String(model.modelName ?? ''),
      scale: String(model.scale ?? '1'),
      rotationY: String(model.rotationY ?? '0'),
      animationMap: model.metadata?.animationMap ?? null,
      activeSource: model.metadata?.activeSource ?? null,
      fallbackShape: model.metadata?.fallbackShape ?? null,
    },
  });
}

const CharacterSceneInstance = memo(function CharacterSceneInstance({
  marker,
  terrain,
  metersPerSceneUnit,
  isSelected,
  isActionTarget,
  isLayerEnabled,
  placementActive,
  controlledCharacterId,
  scenarioActor,
  canStartScenarioKick,
  actionTarget,
  soccerBallTargeted,
  onClick,
  onControlChange,
  cameraFollowRef,
  livePositionsRef,
  onRuntimeSettled,
}: any) {
  const signature = characterSceneSignature(marker);
  const characterDataRef = useRef(marker.data);
  const characterSignatureRef = useRef(signature);
  if (characterSignatureRef.current !== signature) {
    characterSignatureRef.current = signature;
    characterDataRef.current = marker.data;
  }
  const characterData = useMemo(() => ({
    ...characterDataRef.current,
    // Render the Project instance multiplier without changing the catalog scale.
    // Keep this derived value out of marker data and Project Save snapshots.
    scale: (Number(characterDataRef.current?.scale) || 1) * (Number(characterDataRef.current?.scaleMultiplier) || 1),
    status: characterDataRef.current?.status ?? 'active',
    visible: characterDataRef.current?.visible !== false,
  }), [signature]);
  const gardenGroupRef = useRef<THREE.Group>(null);
  const gardenSceneEnabled = isLayerEnabled && characterData.visible !== false;
  const position: [number, number, number] = [
    Number(marker.position?.x) || 0,
    Number(marker.position?.y) || 0,
    Number(marker.position?.z) || 0,
  ];
  const spawnFloorY = terrainSpawnFloorY(terrain, metersPerSceneUnit, {
    x: position[0],
    y: position[1],
    z: position[2],
  });
  const groundedPosition: [number, number, number] = [position[0], spawnFloorY, position[2]];
  const sourceCharacterId = Number(characterData?.id);
  const isControlled = controlledCharacterId != null
    && controlledCharacterId === sourceCharacterId;
  const selectCharacter = useCallback(() => onClick?.(marker), [marker, onClick]);
  const reportControlChange = useCallback(
    (nextPosition: { x: number; y: number; z: number }) => {
      onControlChange?.(
        marker.id,
        marker.type,
        sourceCharacterId,
        nextPosition,
      );
    },
    [marker.id, marker.type, onControlChange, sourceCharacterId],
  );

  if (characterData?.isMovable === true) {
    return (
      <EcctrlCharacter
        physicsSettings={marker.metadata?.characterPhysics}
        character={characterData}
        runtimePosition={groundedPosition}
        isControlled={isControlled}
        simulationControlled={!!scenarioActor}
        onSimulationNavigationReady={scenarioActor?.onNavigationReady}
        canStartNavigationKick={scenarioActor ? canStartScenarioKick : undefined}
        isSelected={isSelected}
        layerEnabled={isLayerEnabled}
        onClick={selectCharacter}
        onControlChange={reportControlChange}
        cameraFollowRef={cameraFollowRef}
        livePositionsRef={livePositionsRef}
        markerId={marker.id}
        cameraRelativeTargetMovement={soccerBallTargeted}
        navigationTargetMarkerId={scenarioActor?.target.markerId ?? actionTarget?.markerId}
        movementTargetPosition={
          isControlled && actionTarget != null
            ? actionTarget.position
            : undefined
        }
        isActionTarget={isActionTarget}
        onRuntimeSettled={() => onRuntimeSettled?.(String(marker.id))}
      />
    );
  }

  return (
    <SceneMarkerRigidBody sceneEnabled={gardenSceneEnabled} visualMotionRef={gardenGroupRef} type="fixed" colliders={false} position={groundedPosition}>
      <CuboidCollider args={GARDEN_CHARACTER_COLLIDER_HALF_EXTENTS} position={[0, GARDEN_CHARACTER_COLLIDER_CENTER_Y, 0]} />
      <group
        visible={gardenSceneEnabled}
        onClick={(event) => {
          if (!gardenSceneEnabled || placementActive) return;
          event.stopPropagation();
          selectCharacter();
        }}
      >
        <GardenCharacter
          character={characterData}
          positionedByParent
          sceneEnabled={gardenSceneEnabled}
          runtimeGroupRef={gardenGroupRef}
          onRuntimeSettled={() => onRuntimeSettled?.(String(marker.id))}
        >
          {isSelected && <FadingRing position={[0, 0.01, 0]} innerRadius={0.7} outerRadius={1.0} />}
          {isActionTarget && <PulseRing position={[0, 0.025, 0]} color="#10b981" size={0.85} />}
        </GardenCharacter>
      </group>
    </SceneMarkerRigidBody>
  );
}, (previous: any, next: any) => (
  String(previous.marker.id) === String(next.marker.id)
  && characterSceneSignature(previous.marker) === characterSceneSignature(next.marker)
  && Number(previous.marker.position?.x) === Number(next.marker.position?.x)
  && Number(previous.marker.position?.y) === Number(next.marker.position?.y)
  && Number(previous.marker.position?.z) === Number(next.marker.position?.z)
  && previous.terrain === next.terrain
  && previous.metersPerSceneUnit === next.metersPerSceneUnit
  && previous.isSelected === next.isSelected
  && previous.isActionTarget === next.isActionTarget
  && previous.isLayerEnabled === next.isLayerEnabled
  && previous.placementActive === next.placementActive
  && previous.controlledCharacterId === next.controlledCharacterId
  && previous.scenarioActor === next.scenarioActor
  && previous.canStartScenarioKick === next.canStartScenarioKick
  && previous.actionTarget === next.actionTarget
  && previous.soccerBallTargeted === next.soccerBallTargeted
  && previous.onClick === next.onClick
  && previous.onControlChange === next.onControlChange
  && previous.cameraFollowRef === next.cameraFollowRef
  && previous.livePositionsRef === next.livePositionsRef
  && previous.onRuntimeSettled === next.onRuntimeSettled
));

// ✅ ThreeD Marker Component
const ThreeDMarkerComponent = memo(function ThreeDMarkerComponent({ growthStagePreview, growthCue, marker, terrain, metersPerSceneUnit, onClick, isSelected, showModelSelectionOutline, isActionTarget, isLayerEnabled, placementActive, onPlacementHover, onPlacementClick, actionTarget, soccerBallTargeted, controlledCharacterId, scenarioActor, canStartScenarioKick, groupBallTarget, characterLayerEnabled, soccerKickActorPosition, onControlChange, cameraFollowRef, livePositionsRef, physicsDebug, onModelRuntimeSettled, onCharacterRuntimeSettled, characterSpawnPositions, projectId, onSensorPhysicsEvent, onModelPlanImage }: any) {
  const [hovered, setHovered] = useState(false);
  const color = marker.color || getMarkerColor(marker.type);
  const [plantingBounds, setPlantingBounds] = useState<ModelCollisionBounds | null>(null);
  const previewingGrowth = useRef(false);
  useLayoutEffect(() => {
    previewingGrowth.current = !!growthStagePreview;
  }, [growthStagePreview]);
  const reportPlantingBounds = useCallback((bounds: ModelCollisionBounds | null) => {
    if (!previewingGrowth.current) setPlantingBounds(bounds);
  }, []);
  const size = isSelected ? 1.0 : 0.6;
  const selectMarker = useCallback(() => onClick?.(marker), [marker, onClick]);

  // ✅ v0.15.0/15.2: Render rich markers for types that have dedicated components
  const pos: [number, number, number] = [Number(marker.position.x) || 0, Number(marker.position.y) || 0, Number(marker.position.z) || 0];
  const isFarmBotMarker = marker.type === 'farmbot' || marker.type === 'farmbots';
  const farmbotId = isFarmBotMarker && Number.isSafeInteger(Number(marker.data?.id))
    ? Number(marker.data.id)
    : null;
  const farmbotLiveAlignment = useMemo(
    () => readFarmBotLiveAlignmentConfiguration(marker.metadata),
    [marker.metadata],
  );
  const { state: farmbotLiveState } = useFarmBotLiveState({
    projectId,
    farmbotId,
    enabled: isFarmBotMarker && farmbotLiveAlignment?.enabled === true,
  });
  const alignedFarmBotPosition = useMemo(() => {
    if (
      !farmbotLiveAlignment?.enabled
      || !farmbotLiveState
      || farmbotLiveState?.condition === 'unavailable'
      || !farmbotLiveState.position
    ) return null;
    try {
      return alignFarmBotPhysicalPosition({
        alignment: farmbotLiveAlignment.alignment,
        physicalPosition: farmbotLiveState.position,
      });
    } catch {
      return null;
    }
  }, [farmbotLiveAlignment, farmbotLiveState]);
  const lastConfirmedFarmBotPositionRef = useRef<Readonly<{ x: number; y: number; z: number }> | null>(null);
  useEffect(() => {
    lastConfirmedFarmBotPositionRef.current = null;
  }, [marker.id, projectId, farmbotLiveAlignment]);
  useEffect(() => {
    if (alignedFarmBotPosition) lastConfirmedFarmBotPositionRef.current = alignedFarmBotPosition;
  }, [alignedFarmBotPosition]);
  const presentedFarmBotPosition = alignedFarmBotPosition
    ?? lastConfirmedFarmBotPositionRef.current
    ?? { x: pos[0], y: pos[1], z: pos[2] };

  if (marker.type === 'character' || marker.type === 'characters') {
    return (
      <CharacterSceneInstance
        marker={marker}
        terrain={terrain}
        metersPerSceneUnit={metersPerSceneUnit}
        isSelected={isSelected}
        isActionTarget={isActionTarget}
        isLayerEnabled={isLayerEnabled}
        placementActive={placementActive}
        controlledCharacterId={controlledCharacterId}
        scenarioActor={scenarioActor}
        canStartScenarioKick={canStartScenarioKick}
        actionTarget={actionTarget}
        soccerBallTargeted={soccerBallTargeted}
        onClick={onClick}
        onControlChange={onControlChange}
        cameraFollowRef={cameraFollowRef}
        livePositionsRef={livePositionsRef}
        onRuntimeSettled={onCharacterRuntimeSettled}
      />
    );
  }

  // v0.16.2-alpha: Beds — restore click, wrap in RigidBody
  if (marker.type === 'bed' || marker.type === 'beds') {
    const bedRotationDegrees = Number(marker.data?.rotation) || 0;
    const bedRotation = bedRotationDegrees * Math.PI / 180;
    const bedScale = Math.max(Number(marker.data?.scale) || 1, 0.01);
    const bedWidth = Math.max(Number(marker.data?.widthFeet ?? marker.data?.width) || 4, 0.1);
    const bedLength = Math.max(
      Number(marker.data?.lengthFeet ?? marker.data?.length ?? marker.data?.depth) || 8,
      0.1,
    );
    const bedHeight = Math.max(Number(marker.data?.heightFeet) || 0.3, 0.1);
    const bedColliderSize = {
      width: (bedWidth + 0.1) * bedScale,
      height: (bedHeight + 0.15) * bedScale,
      length: (bedLength + 0.1) * bedScale,
    };
    const bedColliderKey = [
      bedColliderSize.width,
      bedColliderSize.height,
      bedColliderSize.length,
    ].map((value) => value.toFixed(4)).join(':');
    return (
      <SceneMarkerRigidBody
        sceneEnabled={isLayerEnabled}
        type="fixed"
        colliders={false}
        position={pos}
        rotation={[0, bedRotation, 0]}
      >
        <CuboidCollider
          key={bedColliderKey}
          args={[
            bedColliderSize.width / 2,
            bedColliderSize.height / 2,
            bedColliderSize.length / 2,
          ]}
          position={[0, bedColliderSize.height / 2, 0]}
        />
        <PhysicsSensorCuboidChildren marker={marker} projectId={projectId} enabled={isLayerEnabled} physicsDebug={physicsDebug} onPhysicsEvent={onSensorPhysicsEvent} />
        <group
          visible={isLayerEnabled}
          scale={[bedScale, bedScale, bedScale]}
          onPointerMove={(e) => {
            if (!isLayerEnabled || !placementActive) return;
            e.stopPropagation();
            onPlacementHover?.({ x: e.point.x, y: e.point.y, z: e.point.z });
          }}
          onClick={(e) => {
            if (!isLayerEnabled) return;
            e.stopPropagation();
            if (placementActive) {
              onPlacementClick?.({ x: e.point.x, y: e.point.y, z: e.point.z });
              return;
            }
            selectMarker();
          }}
        >
          <BedMarker3D bed={{ ...(marker.data || {}), width: bedWidth, depth: bedLength, heightFeet: bedHeight, name: marker.name, soilType: marker.data?.soilType, sunExposure: marker.data?.sunExposure, plantingsCount: marker.data?.plantingsCount ?? marker.data?._plantingsCount ?? 0 }} position={[0, 0, 0]} />
          {isSelected && <FadingRing position={[0, 0.02, 0]} innerRadius={3.2} outerRadius={4.0} segments={48} />}
          {isActionTarget && <PulseRing position={[0, 0.025, 0]} color="#10b981" size={3.5} />}
        </group>
      </SceneMarkerRigidBody>
    );
  }

  // v0.16.2-alpha: Plantings — restore click, wrap in RigidBody
  if (marker.type === 'planting' || marker.type === 'plantings') {
    const plantingModelScale = Math.max(Number(marker.data?.modelScale) || 1, 0.01);
    const plantingVisualBounds = calculatePlantMarkerVisualBounds(marker.data?.growthStage);
    // Loaded bounds already include catalog and stage scale. Apply the instance scale once.
    const bounds = marker.data?.model?.filePath ? plantingBounds : null;
    const center = bounds?.center ?? [0, plantingVisualBounds.height / 2, 0];
    const half = bounds?.halfExtents ?? [
      plantingVisualBounds.radius,
      plantingVisualBounds.height / 2,
      plantingVisualBounds.radius,
    ];
    const extents: [number, number, number] = [
      half[0] * plantingModelScale,
      half[1] * plantingModelScale,
      half[2] * plantingModelScale,
    ];
    return (
      <SceneMarkerRigidBody sceneEnabled={isLayerEnabled} type="fixed" colliders={false} position={pos}>
        <CuboidCollider
          key={extents.join(':')}
          args={extents}
          position={[
            center[0] * plantingModelScale,
            center[1] * plantingModelScale,
            center[2] * plantingModelScale,
          ]}
        />
        <PhysicsSensorCuboidChildren marker={marker} projectId={projectId} enabled={isLayerEnabled} physicsDebug={physicsDebug} onPhysicsEvent={onSensorPhysicsEvent} />
        <group
          visible={isLayerEnabled}
          scale={[plantingModelScale, plantingModelScale, plantingModelScale]}
          onPointerMove={(event) => {
            if (!isLayerEnabled || !placementActive) return;
            event.stopPropagation();
            onPlacementHover?.({ x: event.point.x, y: event.point.y, z: event.point.z });
          }}
          onClick={(event) => {
            if (!isLayerEnabled) return;
            event.stopPropagation();
            if (placementActive) {
              onPlacementClick?.({ x: event.point.x, y: event.point.y, z: event.point.z });
              return;
            }
            selectMarker();
          }}
        >
          <PlantMarker3D
            previewGrowth={!!growthStagePreview}
            growthCue={growthCue}
            plant={{
              ...marker.data,
              growthStage: growthStagePreview ?? marker.data?.growthStage,
              name: marker.name,
              species: marker.data?.plantType || marker.data?.commonName || marker.data?.plantName || '',
              z: marker.position.z,
              x: marker.position.x,
              plantedAt: marker.data?.plantedDate || marker.data?.plantedAt || '',
              quantity: 1,
            }}
            position={[0, 0, 0]}
            modelBounds={bounds}
            onCollisionBoundsChange={reportPlantingBounds}
          />
          {isSelected && <FadingRing position={[0, 0.02, 0]} innerRadius={0.5} outerRadius={0.75} />}
          {isActionTarget && <PulseRing position={[0, 0.025, 0]} color="#10b981" size={0.72} />}
        </group>
      </SceneMarkerRigidBody>
    );
  }

  // Project Models own a fixed body with an explicit collider. Their external
  // geometry loads after mount, so automatic child-derived colliders are not reliable.
  if (marker.type === 'model' || marker.type === 'models') {
    const instanceRotation: [number, number, number] = [
      Number(marker.data?.rotationX ?? 0),
      Number(marker.data?.rotationYInstance ?? 0),
      Number(marker.data?.rotationZ ?? 0),
    ];
    const instanceScale = calculateThreeDModelInstanceScale(
      marker.data?.scale,
      marker.data?.scaleMultiplier,
    );
    const ballFloorY = isProjectModelMovableBall(marker.metadata)
      ? terrainSpawnFloorY(terrain, metersPerSceneUnit, { x: pos[0], y: pos[1], z: pos[2] })
      : pos[1];
    return <ProjectModelMarkerBody
      marker={marker}
      onLivePosition={(position) => onControlChange?.(String(marker.id), 'models', Number(marker.data?.id), position)}
      soccerKickActorPosition={soccerKickActorPosition}
      characterLayerEnabled={characterLayerEnabled}
      position={isProjectModelMovableBall(marker.metadata) ? [
        pos[0],
        ballFloorY > pos[1] ? ballFloorY + 0.75 : pos[1],
        pos[2],
      ] : pos}
      rotation={instanceRotation}
      scale={instanceScale}
      onClick={selectMarker}
      isSelected={isSelected}
      showModelSelectionOutline={showModelSelectionOutline}
      isActionTarget={isActionTarget}
      isLayerEnabled={isLayerEnabled}
      physicsDebug={physicsDebug}
      placementActive={placementActive}
      onPlacementHover={onPlacementHover}
      onPlacementClick={onPlacementClick}
      onModelRuntimeSettled={onModelRuntimeSettled}
      onModelPlanImage={onModelPlanImage}
      characterSpawnPositions={characterSpawnPositions}
      projectId={projectId}
      onSensorPhysicsEvent={onSensorPhysicsEvent}
      groupBallTarget={groupBallTarget}
    />;
  }

  // v0.16.2-alpha: Farmbots get fixed RigidBody cuboid collider
  if (marker.type === 'farmbot' || marker.type === 'farmbots') {
    const fbData = marker.data || {};
    const fbStatus = fbData.status?.toLowerCase() || 'offline';
    const fbStatusColor = ({ online: '#22c55e', offline: '#ef4444', busy: '#f59e0b', maintenance: '#3b82f6', error: '#ef4444' } as Record<string, string>)[fbStatus] || '#6b7280';
    const farmBotScale = Math.max(Number(fbData.scale) || 1, 0.01);
    const farmBotWidth = Math.max(Number(fbData.widthFeet) || 3, 0.1) * farmBotScale;
    const farmBotLength = Math.max(Number(fbData.lengthFeet) || 6, 0.1) * farmBotScale;
    const farmBotHeight = Math.max(Number(fbData.heightFeet) || 3, 0.1) * farmBotScale;
    const farmBotRotation = (Number(fbData.rotation) || 0) * Math.PI / 180;
    const farmBotColor = typeof fbData.color === 'string' ? fbData.color : '#4B5563';
    const farmBotColliderKey = [farmBotWidth, farmBotHeight, farmBotLength]
      .map((value) => value.toFixed(4))
      .join(':');

    return (
      <SceneMarkerRigidBody
        sceneEnabled={isLayerEnabled}
        type={farmbotLiveAlignment?.enabled ? 'kinematicPosition' : 'fixed'}
        smoothPosition={farmbotLiveAlignment?.enabled === true}
        colliders={false}
        position={[presentedFarmBotPosition.x, presentedFarmBotPosition.y, presentedFarmBotPosition.z]}
        rotation={[0, farmBotRotation, 0]}
      >
        <CuboidCollider
          key={farmBotColliderKey}
          args={[farmBotWidth / 2, farmBotHeight / 2, farmBotLength / 2]}
          position={[0, farmBotHeight / 2, 0]}
        />
        <PhysicsSensorCuboidChildren marker={marker} projectId={projectId} enabled={isLayerEnabled} physicsDebug={physicsDebug} onPhysicsEvent={onSensorPhysicsEvent} />
        <group
          visible={isLayerEnabled}
          scale={[farmBotWidth / 0.6, farmBotHeight / 0.58, farmBotLength / 0.4]}
          onPointerMove={(event) => {
            if (!isLayerEnabled || !placementActive) return;
            event.stopPropagation();
            onPlacementHover?.({ x: event.point.x, y: event.point.y, z: event.point.z });
          }}
          onClick={(event) => {
            if (!isLayerEnabled) return;
            event.stopPropagation();
            if (placementActive) {
              onPlacementClick?.({ x: event.point.x, y: event.point.y, z: event.point.z });
              return;
            }
            selectMarker();
          }}
          onPointerEnter={() => { if (isLayerEnabled) setHovered(true); }}
          onPointerLeave={() => setHovered(false)}
        >
          <mesh position={[0, 0.15, 0]} castShadow>
            <boxGeometry args={[0.6, 0.3, 0.4]} />
            <meshStandardMaterial color={farmBotColor} roughness={0.3} metalness={0.6} />
          </mesh>
          <mesh position={[0, 0.27, 0]} castShadow>
            <boxGeometry args={[0.55, 0.04, 0.35]} />
            <meshStandardMaterial color={fbStatusColor} roughness={0.2} metalness={0.4} />
          </mesh>
          <mesh position={[0, 0.4, 0.2]} castShadow>
            <sphereGeometry args={[0.15, 12, 12]} />
            <meshStandardMaterial color={fbStatusColor} roughness={0.2} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0.52, 0.2]} castShadow>
            <cylinderGeometry args={[0.02, 0.02, 0.12]} />
            <meshStandardMaterial color="#9CA3AF" roughness={0.2} metalness={0.8} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.3, 0.05, 0.25]} castShadow>
            <cylinderGeometry args={[0.08, 0.08, 0.04]} />
            <meshStandardMaterial color="#1f2937" roughness={0.8} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[0.3, 0.05, 0.25]} castShadow>
            <cylinderGeometry args={[0.08, 0.08, 0.04]} />
            <meshStandardMaterial color="#1f2937" roughness={0.8} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[-0.3, 0.05, -0.25]} castShadow>
            <cylinderGeometry args={[0.08, 0.08, 0.04]} />
            <meshStandardMaterial color="#1f2937" roughness={0.8} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[0.3, 0.05, -0.25]} castShadow>
            <cylinderGeometry args={[0.08, 0.08, 0.04]} />
            <meshStandardMaterial color="#1f2937" roughness={0.8} />
          </mesh>
          {isSelected && <FadingRing position={[0, 0.02, 0]} innerRadius={0.5} outerRadius={0.75} />}
          {isActionTarget && <PulseRing position={[0, 0.025, 0]} color="#10b981" size={0.72} />}
        </group>
      </SceneMarkerRigidBody>
    );
  }

  const getShape = () => {
    const s = size;
    switch (marker.type) {
      case 'layers':
        return <boxGeometry args={[s * 1.2, s * 0.2, s * 1.2]} />;
      default:
        return <boxGeometry args={[s, s, s]} />;
    }
  };

  return (
    <group
      visible={isLayerEnabled}
      position={[Number(marker.position.x) || 0, Number(marker.position.y) || 0, Number(marker.position.z) || 0]}
      onClick={(e) => { if (!isLayerEnabled) return; e.stopPropagation(); selectMarker(); }}
      onPointerEnter={() => { if (isLayerEnabled) setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
    >
      <mesh>
        {getShape()}
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={isSelected ? 0.4 : 0.05} roughness={0.4} metalness={0.2} />
      </mesh>
      {isSelected && <FadingRing position={[0, 0.02, 0]} innerRadius={size * 1.2} outerRadius={size * 1.5} />}
    </group>
  );
});

function SceneModelDropTarget({
  active,
  expectedModelId,
  size,
  centerX,
  centerZ,
  onDrop,
  terrain,
  metersPerSceneUnit,
}: {
  active: boolean;
  expectedModelId: number | null;
  size: number;
  centerX: number;
  centerZ: number;
  onDrop?: (position: { x: number; y: number; z: number }) => void;
  terrain?: ProjectTerrainSurface | null;
  metersPerSceneUnit: number;
}) {
  const { camera, renderer } = useThree();

  useEffect(() => {
    const canvas = renderer.domElement;
    if (!active || !onDrop) return;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const intersection = new THREE.Vector3();
    const terrainGeometry = terrain ? buildTerrainGeometry(terrain, metersPerSceneUnit).mesh : null;
    const terrainMaterial = terrainGeometry ? new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }) : null;
    const terrainMesh = terrainGeometry && terrainMaterial ? new THREE.Mesh(terrainGeometry, terrainMaterial) : null;

    const setDropFeedback = (valid: boolean | null) => {
      canvas.style.outline = valid === null
        ? ''
        : `2px solid ${valid ? 'rgb(34 211 238)' : 'rgb(239 68 68)'}`;
      canvas.style.outlineOffset = valid === null ? '' : '-2px';
    };

    const handleDragOver = (event: DragEvent) => {
      event.preventDefault();
      const hasExpectedType = Array.from(event.dataTransfer?.types ?? [])
        .includes(THREED_MODEL_LIBRARY_DRAG_MIME);
      setDropFeedback(hasExpectedType);
      if (event.dataTransfer) event.dataTransfer.dropEffect = hasExpectedType ? 'copy' : 'none';
    };
    const handleDragLeave = (event: DragEvent) => {
      if (!canvas.contains(event.relatedTarget as Node | null)) setDropFeedback(null);
    };
    const handleDrop = (event: DragEvent) => {
      event.preventDefault();
      setDropFeedback(null);
      const serialized = event.dataTransfer?.getData(THREED_MODEL_LIBRARY_DRAG_MIME) ?? '';
      if (
        expectedModelId == null
        || !isMatchingThreeDModelLibraryDragPayload(serialized, expectedModelId)
      ) return;
      const bounds = canvas.getBoundingClientRect();
      pointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      const terrainHit = terrainMesh ? raycaster.intersectObject(terrainMesh, false)[0] : null;
      if (terrainHit) intersection.copy(terrainHit.point);
      else if (!raycaster.ray.intersectPlane(groundPlane, intersection)) return;
      const halfSize = size / 2;
      if (
        intersection.x < centerX - halfSize
        || intersection.x > centerX + halfSize
        || intersection.z < centerZ - halfSize
        || intersection.z > centerZ + halfSize
      ) return;
      onDrop({
        x: intersection.x,
        y: intersection.y,
        z: intersection.z,
      });
    };

    canvas.addEventListener('dragover', handleDragOver);
    canvas.addEventListener('dragleave', handleDragLeave);
    canvas.addEventListener('drop', handleDrop);
    return () => {
      terrainGeometry?.dispose();
      terrainMaterial?.dispose();
      setDropFeedback(null);
      canvas.removeEventListener('dragover', handleDragOver);
      canvas.removeEventListener('dragleave', handleDragLeave);
      canvas.removeEventListener('drop', handleDrop);
    };
  }, [active, camera, centerX, centerZ, expectedModelId, renderer, metersPerSceneUnit, onDrop, size, terrain]);

  return null;
}

function GraphicsUsagePanel({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const overlay = useProjectOverlayPosition('graphicsUsage');
  return (
    <SceneOverlay
      overlay={overlay}
      label="Graphics Usage"
      heading="Scene Graphics Usage"
      aria-label="Scene Graphics Usage"
      icon={<Gauge aria-hidden="true" className="size-4 text-cyan-600 dark:text-cyan-300" />}
      close={<button type="button" aria-label="Close Graphics Usage" onClick={onClose}><X aria-hidden="true" className="size-4" /></button>}
      className="threed-workspace-panel threed-scene-panel-surface absolute bottom-10 left-3 z-20 flex w-72 max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-lg border text-xs shadow-xl backdrop-blur-md"
    >
      <div className="min-h-0 overflow-y-auto overscroll-contain px-2 pb-2">{children}</div>
    </SceneOverlay>
  );
}

export function ThreeDScene({
  terrain = null,
  canEditProject = true,
  measurementUnits = 'imperial', onMeasurementUnitsChange,
  architecture, metersPerSceneUnit = 0.3048, selectedArchitectureId, onArchitectureSelect, architectureLevelId, architectureShowRoofs = true,

  incidents,
  markers,
  visibleMarkerIds,
  onIncidentClick,
  onMarkerClick,
  onOpenMarkerDetails,
  onOpenDesignDetailsCard,
  getSceneMarkerContextActions,
  sceneContextBlocked = false,
  onClearSelection,
  selectedIncident,
  selectedMarker,
  height = '100%',
  autoRotate = false,
  onAutoRotateToggle,
  initialViewState,
  projectAppearance,
  onModelPlanImage,
  onViewStateProviderChange,
  projectId,
  supportSessionId,
  geographicHeadingDegrees = 0,
  controlledCharacterId,
  onControlChange,
  onRuntimeMarkerPositionChange,
  ballCenterSource,
  resolveRuntimeMarkerPosition,
  cameraMode,
  onCameraModeChange,
  focusRequest = 0,
  characterFocusRequest,
  starterGroundMapRequest,
  sensorFocusRequest = 0,
  sensorFocusPosition = null,
  actionTarget,
  actionTargetFocusRequest = 0,
  placementModel,
  onModelPlacement,
  movingModelName,
  onModelReposition,
  placementCharacterName,
  onCharacterPlacement,
  placementFarmBotName,
  onFarmBotPlacement,
  placementBedName,
  onBedPlacement,
  placementPlantingName,
  growthPreview,
  onPlantingPlacement,
  selectedSensorId,
  placementPhysicsSensor,
  onPhysicsSensorPlacement,
  onPresentationComplete,
  onOpen2DView,
  tourFrameRequest,
  onTourSceneReadiness,
  onResourceIssuesChange,
  environmentControlsCloseRequest = 0,
  scenarioStartRequest = null,
  sensorGroupMonitorRequest = null,
  sensorSetupActions,
  canRunSimulations = false,
  saveSimulationResults = false,
  onSimulationParticipantsChange,
  scenarioOverlayLeftOffsetRem = 0.75,
  scenarioOverlaysObscured = false,
  scenarioInstructionDimmed = false,
  onEnvironmentControlsOpenChange,
  onOpenEnvironmentDetails,
  hasProjectEnvironment = false,
  environmentModelName,
  onOpenTerrainDetails,
  savedTerrainPlacement,
}: ThreeDSceneProps) {
  const transform = useOptionalSceneTransform();
  const transforming = Boolean(transform?.session);
  const placementLabel = placementPhysicsSensor?.name
    || movingModelName
    || placementCharacterName
    || placementFarmBotName
    || placementPlantingName
    || placementBedName
    || placementModel?.modelName
    || null;
  // v0.16.0-delta: Shared ref for camera follow — character writes position here each frame
  const cameraFollowRef = useRef<THREE.Vector3 | null>(null);
  // Ecctrl retains this internal bridge for its complete runtime unit. Shared
  // position reads are resolved through the Runtime Marker registry instead.
  const livePositionsRef = useRef<Map<string, { x: number; y: number; z: number }>>(new Map());
  const localBallCenterSource = useRef<SoccerBallCenterSource['current']>(null);
  const ballCenters = ballCenterSource ?? localBallCenterSource;
  const controlsRef = useRef<any>(null);
  const restoredProjectViewKeyRef = useRef<string | null>(null);
  const [showCompass, setShowCompass] = useState(true);
  const compassXRef = useRef<HTMLDivElement | null>(null);
  const compassZRef = useRef<HTMLDivElement | null>(null);
  const compassNeedleRef = useRef<HTMLDivElement | null>(null);
  const [showGrid, setShowGrid] = useState(false);
  const [showSensors, setShowSensors] = useState(false);
  const [showModelSelectionOutlines, setShowModelSelectionOutlines] = useState(true);
  const sensorOwnerId = selectedMarker?.id ?? null;
  const sensorVisibility = useMemo(() => ({
    showAll: showSensors,
    ownerId: sensorOwnerId,
    sensorId: selectedSensorId ?? null,
  }), [showSensors, sensorOwnerId, selectedSensorId]);
  const [counterMonitor, setCounterMonitor] = useState<SensorGroupMonitorRequest | null>(null);
  const defaultSimulationVisibility = resolveProjectSimulationVisibility(initialViewState, projectAppearance);
  const [showSimulations, setShowSimulations] = useState(defaultSimulationVisibility);
  useEffect(() => {
    setShowSimulations(defaultSimulationVisibility);
  }, [projectId, defaultSimulationVisibility]);
  const [naturalSky, setNaturalSky] = useState(true);
  const [masonryLevelId, setMasonryLevelId] = useState('');
  const [interiorView, setInteriorView] = useState<'off' | 'cutaway' | 'paint'>(initialViewState?.interiorView ?? 'off');
  const renderedArchitecture = useMemo(() => architecture && interiorView === 'paint'
    ? previewInteriorPaint(architecture) : architecture, [architecture, interiorView]);
  useEffect(() => {
    setInteriorView(initialViewState?.interiorView ?? 'off');
  }, [projectId, initialViewState?.interiorView]);
  useEffect(() => {
    setNaturalSky(true);
    setMasonryLevelId('');
  }, [projectId]);
  const savedDesignTransparencyValue = initialViewState?.designTransparencyValue ?? 50;
  const [designTransparencyValue, setDesignTransparencyValue] = useState(savedDesignTransparencyValue);
  const [designTransparency, setDesignTransparency] = useState(initialViewState?.designTransparency ?? projectAppearance?.designTransparency ?? false);
  useEffect(() => setDesignTransparencyValue(savedDesignTransparencyValue), [projectId, savedDesignTransparencyValue]);
  useEffect(() => setDesignTransparency(initialViewState?.designTransparency ?? projectAppearance?.designTransparency ?? false), [projectId, initialViewState?.designTransparency, projectAppearance?.designTransparency]);
  const sensorsOverlay = useProjectOverlayPosition('sensors');
  const [activeScenario, setActiveScenario] = useState<ScenarioStartRequest | null>(null);
  const [scenarioInstructionVisible, setScenarioInstructionVisible] = useState(false);
  const scenarioInstruction = activeScenario?.projectId === projectId && scenarioInstructionVisible ? activeScenario : null;
  useEffect(() => { setShowSensors(false); setActiveScenario(null); setScenarioInstructionVisible(false); }, [projectId]);
  useEffect(() => {
    if (!scenarioStartRequest || scenarioStartRequest.projectId !== projectId) return;
    setShowSensors(scenarioStartRequest.kind === 'soccer');
    setCounterMonitor(null);
    setActiveScenario(scenarioStartRequest);
    setScenarioInstructionVisible(true);
  }, [scenarioStartRequest, projectId]);
  const hoverTitleRef = useRef<HTMLDivElement>(null);
  const [hoveredSceneMarkerIdentity, setHoveredSceneMarkerIdentity] = useState<{ projectId: typeof projectId; markerId: string; point: [number, number, number] } | null>(null);
  // Start with debug reads disabled even when an old bookmarked URL contains
  // `physicsDebug=1`. The user may enable diagnostics after the Rapier world
  // has mounted successfully through the Controls menu.
  const [physicsDebug, setPhysicsDebug] = useState(false);
  const [physicsFailed, setPhysicsFailed] = useState(false);
  const renderFailure = useRenderFailure();
  const stopCanvasFrameLoopRef = useRef<(() => void) | null>(null);
  const presentationCanvas = useRef<HTMLCanvasElement | null>(null);
  const physicsFailureHandledRef = useRef(false);
  const physicsUnmountTimerRef = useRef<number | null>(null);
  const stopPhysicsFrameLoop = useCallback(() => {
    if (physicsFailureHandledRef.current) return;
    physicsFailureHandledRef.current = true;
    // Stop R3F synchronously, but do not free Rapier values while the failed
    // physics step still holds its WASM borrow. The timer runs only after the
    // current JavaScript/Rapier call stack has fully unwound.
    stopCanvasFrameLoopRef.current?.();
    physicsUnmountTimerRef.current = window.setTimeout(() => {
      physicsUnmountTimerRef.current = null;
      setPhysicsFailed(true);
    }, 0);
  }, []);
  const [physicsIsolation] = useState(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('physicsIsolation');
  });
  const [characterIsolation] = useState(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('characterIsolation');
  });
  const [characterMarkerIsolation] = useState(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('characterMarkerId');
  });
  const groundMapInspector = useGroundMapInspector();
  const [showControls, setShowControls] = useState(false);
  useEffect(() => {
    setShowControls(false);
  }, [environmentControlsCloseRequest]);
  const [environmentControlsHost, setEnvironmentControlsHost] = useState<HTMLElement | null>(null);
  const [showGizmoCube, setShowGizmoCube] = useState(false);
  const [reducedGraphics, setReducedGraphics] = useState(() => {
    if (typeof window === 'undefined') return false;
    const requested = new URLSearchParams(window.location.search).get('graphics');
    if (requested === 'low' || requested === 'standard') return requested === 'low';
    try {
      return window.localStorage.getItem('threed:reduced-graphics') === 'on';
    } catch {
      return false;
    }
  });
  const [showGraphicsUsage, setShowGraphicsUsage] = useState(false);
  const [showGraphicsBackend, setShowGraphicsBackend] = useState(initialViewState?.showGraphicsBackend ?? false);
  useEffect(() => {
    setShowGraphicsBackend(initialViewState?.showGraphicsBackend ?? false);
  }, [projectId, initialViewState?.showGraphicsBackend]);
  const [controlsReady, setControlsReady] = useState(false);
  const [selectedDetails, setSelectedDetails] = useState<any>(null);
  const [placementPreviewPosition, setPlacementPreviewPosition] = useState<{
    x: number;
    y: number;
    z: number;
  } | null>(null);

  const plantingLevel = terrain && placementLabel && placementPreviewPosition
    ? terrainPlacementLevel(terrain, placementPreviewPosition.x * metersPerSceneUnit, placementPreviewPosition.z * metersPerSceneUnit)
    : null;

  useEffect(() => {
    setEnvironmentControlsHost(document.getElementById('project-environment-controls-host'));
    return () => setEnvironmentControlsHost(null);
  }, [projectId]);

  useEffect(() => {
    if (!placementLabel) setPlacementPreviewPosition(null);
  }, [placementLabel]);

  useEffect(() => {
    const handleWindowError = (event: ErrorEvent) => {
      if (!isRapierFrameError(event.error ?? event.message)) return;
      event.preventDefault();
      stopPhysicsFrameLoop();
    };
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      if (!isRapierFrameError(event.reason)) return;
      event.preventDefault();
      stopPhysicsFrameLoop();
    };

    window.addEventListener('error', handleWindowError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => {
      window.removeEventListener('error', handleWindowError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
      if (physicsUnmountTimerRef.current !== null) {
        window.clearTimeout(physicsUnmountTimerRef.current);
        physicsUnmountTimerRef.current = null;
      }
    };
  }, [stopPhysicsFrameLoop]);
  
  // ✅ Camera focus state
  const [focusTarget, setFocusTarget] = useState<any>(null);
  const [isAnimating, setIsAnimating] = useState(false);

  // ✅ Layer visibility state
  const [activeLayers, setActiveLayers] = useState<Set<string>>(new Set(['beds', 'characters', 'farmbots', 'models', 'plantings', 'layers', 'designs']));
  const sceneMarkers = useMemo(() => {
    if (physicsIsolation === 'all-markers') return [];
    const filterCharacterRuntime = (candidateMarkers: typeof markers) => candidateMarkers.filter(
      (marker) => {
        if (normalizeSceneLayerType(marker.type) !== 'characters') return true;
        if (characterIsolation === 'movable' && marker.data?.isMovable !== true) return false;
        if (characterIsolation === 'non-movable' && marker.data?.isMovable === true) return false;
        return characterMarkerIsolation === null || String(marker.id) === characterMarkerIsolation;
      },
    );
    if (physicsIsolation?.startsWith('only-')) {
      const isolatedLayers = new Set(
        physicsIsolation
          .slice('only-'.length)
          .split(',')
          .map((layer) => layer.trim())
          .filter(Boolean),
      );
      return filterCharacterRuntime(markers.filter((marker) => (
        isolatedLayers.has(normalizeSceneLayerType(marker.type))
      )));
    }
    return filterCharacterRuntime(markers);
  }, [characterIsolation, characterMarkerIsolation, markers, physicsIsolation]);
  const sensorGroups = useSensorGroups();
  const sensorMembers = useMemo<SensorMember[]>(() => sceneMarkers.flatMap(marker => {
    const ownerMarkerId = Number(marker.data?.projectMarkerId ?? marker.data?.id);
    if (!Number.isSafeInteger(ownerMarkerId) || ownerMarkerId <= 0) return [];
    const attached = readPhysicsSensorCuboids(marker.metadata).map(sensor => ({ ...sensor, ownerMarkerId }));
    const volume = normalizeSceneLayerType(marker.type) === 'models' && !isProjectModelMovableBall(marker.metadata)
      && marker.metadata?.placementRole !== 'environment' ? readModelVolumeSensor(marker.metadata) : null;
    return volume ? [...attached, { ...volume, ownerMarkerId }] : attached;
  }), [sceneMarkers]);
  const [sensorCounterState, setSensorCounterState] = useState(() => restoreProjectSensorState(initialViewState?.sensorState, projectId));
  const sensorSnapshotKey = JSON.stringify([projectId, initialViewState?.sensorState]);
  const restoredSensorSnapshotRef = useRef(sensorSnapshotKey);
  const sensorCounterStateRef = useRef(sensorCounterState);
  sensorCounterStateRef.current = sensorCounterState;
  const sensorEventBuffer = useRef(new ThreeDPhysicsEventBuffer({ capacity: 256, minimumIntervalMs: 0 }));
  const simulationSensorListeners = useRef(new Set<(event: Readonly<ThreeDPhysicsEventV1>) => void>());
  const subscribeSimulationSensors = useCallback((listener: (event: Readonly<ThreeDPhysicsEventV1>) => void) => {
    simulationSensorListeners.current.add(listener);
    return () => { simulationSensorListeners.current.delete(listener); };
  }, []);

  useEffect(() => {
    if (restoredSensorSnapshotRef.current === sensorSnapshotKey) return;
    restoredSensorSnapshotRef.current = sensorSnapshotKey;
    sensorEventBuffer.current.clear();
    setSensorCounterState(restoreProjectSensorState(initialViewState?.sensorState, projectId));
  }, [projectId, initialViewState?.sensorState, sensorSnapshotKey]);
  useEffect(() => {
    const activeOwners = new Set(sceneMarkers.filter(marker => activeLayers.has(normalizeSceneLayerType(marker.type))
      && (visibleMarkerIds?.has(String(marker.id)) ?? true)).map(marker => Number(marker.data?.projectMarkerId ?? marker.data?.id)));
    const activeSources = new Set(sceneMarkers.filter(marker => activeLayers.has(normalizeSceneLayerType(marker.type))
      && (visibleMarkerIds?.has(String(marker.id)) ?? true)).flatMap(marker => [
        `${normalizeSceneLayerType(marker.type)}:${marker.data?.id}`,
        `marker:${Number(marker.data?.projectMarkerId ?? marker.data?.id)}`,
      ]));
    setSensorCounterState(current => {
      const next = reconcileSensorCounters(current, sensorMembers);
      return { ...next, occupied: next.occupied.filter(key => activeOwners.has(Number(key.split(':')[0])) && activeSources.has(key.split('|')[1])) };
    });
  }, [sensorMembers, sceneMarkers, activeLayers, visibleMarkerIds]);
  const handleSensorPhysicsEvent = useCallback((event: Readonly<ThreeDPhysicsEventV1>) => {
    if (event.projectId !== Number(projectId)) return;
    const buffered = sensorEventBuffer.current.append(event);
    if (buffered.status !== 'accepted') return;
    // A kick result can arrive in the same physics step; expose the accepted counter value to run-window readers immediately.
    sensorCounterStateRef.current = reduceSensorCounterEvent(sensorCounterStateRef.current, buffered.event, Number(projectId), sensorMembers);
    simulationSensorListeners.current.forEach(listener => listener(buffered.event));
    setSensorCounterState(current => reduceSensorCounterEvent(current, buffered.event, Number(projectId), sensorMembers));
  }, [projectId, sensorMembers]);
  const clearSeparatedSensorOccupancy = useCallback((separated: ReadonlySet<string>) => {
    setSensorCounterState(current => {
      const occupied = current.occupied.filter(key => !separated.has(key));
      return occupied.length === current.occupied.length ? current : { ...current, occupied };
    });
  }, []);
  const resetSensorCounterState = useCallback(() => {
    setSensorCounterState(current => resetSensorCounts(current));
  }, []);
  const counterGroups = useMemo(() => {
    const groups = new Map<string, { name: string; members: SensorMember[] }>();
    for (const member of sensorMembers.filter(member => member.behavior === 'counter')) {
      const id = member.groupId ?? '';
      const group = groups.get(id) ?? { name: sensorGroups?.groups.find(group => group.id === id)?.name ?? (id ? 'Unresolved group' : 'Ungrouped sensors'), members: [] };
      group.members.push(member); groups.set(id, group);
    }
    return [...groups.entries()];
  }, [sensorMembers, sensorGroups?.groups]);
  const manualCounterFilter = counterMonitor?.projectId === projectId ? counterMonitor : null;
  const guideCounterGroup = activeScenario?.projectId === projectId && activeScenario?.kind === 'soccer' ? activeScenario : null;
  const counterGroupId = manualCounterFilter?.groupId ?? guideCounterGroup?.groupId;
  const counterGroupName = counterGroupId
    ? sensorGroups?.groups.find(group => group.id === counterGroupId)?.name
      ?? (manualCounterFilter ? 'Unavailable Sensor Group' : guideCounterGroup?.groupName)
    : undefined;
  const visibleCounterGroups = counterGroupId === undefined ? counterGroups : counterGroups.filter(([id]) => id === counterGroupId);
  const requiredModelMarkerIds = useMemo(() => sceneMarkers
    .filter((marker) => normalizeSceneLayerType(marker.type) === 'models'
      && !isProjectModelMovableBall(marker.metadata))
    .map((marker) => String(marker.id))
    .sort(), [sceneMarkers]);
  const requiredModelMarkerKey = requiredModelMarkerIds.join('|');
  const modelSettlementKey = `${projectId ?? 'none'}:${requiredModelMarkerKey}`;
  const [modelSettlement, setModelSettlement] = useState<{
    key: string;
    bounds: Map<string, ModelCollisionBounds | null>;
  }>(() => ({ key: modelSettlementKey, bounds: new Map() }));
  const handleModelRuntimeSettled = useCallback((markerId: string, bounds: ModelCollisionBounds | null) => {
    setModelSettlement((current) => {
      const currentBounds = current.key === modelSettlementKey ? current.bounds : undefined;
      if (currentBounds?.get(markerId) === bounds) return current;
      const nextBounds = new Map(currentBounds);
      nextBounds.set(markerId, bounds);
      return { key: modelSettlementKey, bounds: nextBounds };
    });
  }, [modelSettlementKey]);
  const settledModels = modelSettlement.key === modelSettlementKey
    ? modelSettlement.bounds
    : new Map<string, ModelCollisionBounds | null>();
  const allRequiredModelsSettled = requiredModelMarkerIds.every(
    (markerId) => settledModels.has(markerId),
  );
  const requiredCharacterMarkerIds = useMemo(() => sceneMarkers
    .filter((marker) => normalizeSceneLayerType(marker.type) === 'characters')
    .map((marker) => String(marker.id))
    .sort(), [sceneMarkers]);
  const requiredCharacterMarkerKey = requiredCharacterMarkerIds.join('|');
  const characterSettlementKey = `${projectId ?? 'none'}:${requiredCharacterMarkerKey}`;
  const [characterSettlement, setCharacterSettlement] = useState<{
    key: string;
    markerIds: Set<string>;
  }>(() => ({ key: characterSettlementKey, markerIds: new Set() }));
  const handleCharacterRuntimeSettled = useCallback((markerId: string) => {
    setCharacterSettlement((current) => {
      const currentMarkerIds = current.key === characterSettlementKey
        ? current.markerIds
        : new Set<string>();
      if (currentMarkerIds.has(markerId)) return current;
      const nextMarkerIds = new Set(currentMarkerIds);
      nextMarkerIds.add(markerId);
      return { key: characterSettlementKey, markerIds: nextMarkerIds };
    });
  }, [characterSettlementKey]);
  const settledCharacterMarkerIds = characterSettlement.key === characterSettlementKey
    ? characterSettlement.markerIds
    : new Set<string>();
  const allRequiredCharactersSettled = requiredCharacterMarkerIds.every(
    (markerId) => settledCharacterMarkerIds.has(markerId),
  );
  useEffect(() => {
    if (allRequiredCharactersSettled || !allRequiredModelsSettled) return;
    const timer = setTimeout(() => {
      console.warn('[ThreeD Character Preparation] Still pending', sceneMarkers
        .filter(marker => requiredCharacterMarkerIds.includes(String(marker.id))
          && !settledCharacterMarkerIds.has(String(marker.id)))
        .map(marker => ({ markerId: String(marker.id), characterId: marker.data?.id,
          status: marker.data?.status, visible: marker.data?.visible,
          isMovable: marker.data?.isMovable })));
    }, 15000);
    return () => clearTimeout(timer);
  }, [allRequiredCharactersSettled, allRequiredModelsSettled, characterSettlement, characterSettlementKey, sceneMarkers]);

  const characterEnvironmentReadyRef = useRef({
    projectId,
    ready: false,
  });
  if (characterEnvironmentReadyRef.current.projectId !== projectId) {
    characterEnvironmentReadyRef.current = { projectId, ready: false };
  }
  if (allRequiredModelsSettled) {
    characterEnvironmentReadyRef.current.ready = true;
  }
  // Character introduction is a one-way Project-load gate. Incrementally
  // adding a Model must not remove an already-mounted Character while that
  // new Model settles; a Project change resets the gate.
  const sceneEnvironmentReady = characterEnvironmentReadyRef.current.ready;
  // Presentation is a one-time Project-load boundary. Marker additions after
  // Production must not replay the opaque loader or hide the running Scene.
  const presentationKey = String(projectId ?? 'default');
  const [paintedPresentationKey, setPaintedPresentationKey] = useState<string | null>(null);
  const [productionSceneKey, setProductionSceneKey] = useState<string | null>(null);
  const [postProductionSceneKey, setPostProductionSceneKey] = useState<string | null>(null);
  const [resourceStates, setResourceStates] = useState<{ key: string; states: Record<string, SceneResourceState> }>({ key: presentationKey, states: {} });
  const reportResourceStatus = useCallback((id: string, state: SceneResourceState | null) => {
    setResourceStates(current => {
      const states = current.key === presentationKey ? current.states : {};
      if (states[id] === state || (!state && !(id in states))) return current;
      const next = { ...states };
      if (state) next[id] = state; else delete next[id];
      return { key: presentationKey, states: next };
    });
  }, [presentationKey]);
  const [resourceIssues, setResourceIssues] = useState<{ key: string; issues: Record<string, SceneResourceIssue> }>({ key: presentationKey, issues: {} });
  const reportResourceIssue = useCallback((id: string, issue: SceneResourceIssue | null) => {
    setResourceIssues(current => {
      const issues = current.key === presentationKey ? current.issues : {};
      if (!issue && !(id in issues)) return current;
      if (issue && issues[id]?.fileName === issue.fileName && issues[id]?.message === issue.message && issues[id]?.modelId === issue.modelId && issues[id]?.modelName === issue.modelName) return current;
      const next = { ...issues };
      if (issue) next[id] = issue; else delete next[id];
      return { key: presentationKey, issues: next };
    });
  }, [presentationKey]);
  const visibleResourceIssues = resourceIssues.key === presentationKey
    ? [...new Map(Object.values(resourceIssues.issues).map(issue => [`${issue.modelId ?? "resource"}:${issue.fileName}:${issue.message}`, issue])).values()]
    : [];
  const resourceIssueSignature = JSON.stringify(visibleResourceIssues);
  useEffect(() => {
    onResourceIssuesChange?.(projectId, JSON.parse(resourceIssueSignature) as SceneResourceIssue[]);
  }, [projectId, resourceIssueSignature, onResourceIssuesChange]);
  const [warningsDismissed, setWarningsDismissed] = useState(false);
  useEffect(() => { setWarningsDismissed(false); }, [presentationKey]);
  const resourceValues = resourceStates.key === presentationKey ? Object.values(resourceStates.states) : [];
  const resourceFailed = resourceValues.includes('failed');
  const resourcesPending = resourceValues.includes('loading');
  const sceneFrameReady = paintedPresentationKey === presentationKey;
  const scenePresentationReady = sceneFrameReady
    && controlsReady
    && allRequiredModelsSettled
    && allRequiredCharactersSettled
    && !resourcesPending;
  const sceneProductionStarted = productionSceneKey === presentationKey;
  const scenePostProduction = postProductionSceneKey === presentationKey;
  const sceneMenuBounds = useToolbarMenuBounds(showControls && scenePostProduction, 'end');
  const scenePresentationPhase: ThreeDScenePresentationPhase = !sceneProductionStarted
    ? 'pre-production'
    : scenePostProduction
      ? 'post-production'
      : 'production';
  const sceneIntro: ThreeDSceneIntro = 'fade';
  useEffect(() => {
    if (scenePostProduction) {
      onPresentationComplete?.();
    }
  }, [onPresentationComplete, scenePostProduction]);
  const settledModelCount = requiredModelMarkerIds.filter(
    (markerId) => settledModels.has(markerId),
  ).length;
  const modelProgress = requiredModelMarkerIds.length === 0
    ? 1
    : settledModelCount / requiredModelMarkerIds.length;
  const settledCharacterCount = requiredCharacterMarkerIds.filter(
    (markerId) => settledCharacterMarkerIds.has(markerId),
  ).length;
  const characterProgress = requiredCharacterMarkerIds.length === 0
    ? 1
    : settledCharacterCount / requiredCharacterMarkerIds.length;
  const sceneLoadingProgress = Math.round(
    (sceneFrameReady ? 45 : 35)
    + (controlsReady ? 15 : 0)
    + (modelProgress * 25)
    + (characterProgress * 15),
  );
  const sceneLoadingLabel = !sceneFrameReady
    ? 'Preparing ThreeD Scene…'
    : !allRequiredModelsSettled
      ? `Loading Project Models… ${settledModelCount}/${requiredModelMarkerIds.length}`
      : !allRequiredCharactersSettled
        ? `Preparing Project Characters… ${settledCharacterCount}/${requiredCharacterMarkerIds.length}`
        : !controlsReady
          ? 'Preparing Scene controls…'
          : resourcesPending ? 'Loading Project resources…' : 'Presenting Project…';

  useEffect(() => {
    if (!scenePresentationReady) return;
    const frame = window.requestAnimationFrame(() => {
      setProductionSceneKey(presentationKey);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [presentationKey, scenePresentationReady]);
  const characterSpawnPositions = useMemo(() => sceneMarkers
    .filter((marker) => normalizeSceneLayerType(marker.type) === 'characters')
    .map((marker) => ({
      x: Number(marker.position?.x) || 0,
      y: Number(marker.position?.y) || 0,
      z: Number(marker.position?.z) || 0,
    })), [sceneMarkers]);

  useEffect(() => {
    if (physicsIsolation) {
      console.debug('[ThreeD Physics Isolation]', {
        mode: physicsIsolation,
        characterMode: characterIsolation,
        characterMarkerId: characterMarkerIsolation,
        sourceMarkerCount: markers.length,
        mountedMarkerCount: sceneMarkers.length,
        markers: sceneMarkers.map((marker) => ({
          markerId: String(marker.id),
          type: normalizeSceneLayerType(marker.type),
          position: {
            x: Number(marker.position?.x),
            y: Number(marker.position?.y),
            z: Number(marker.position?.z),
          },
          ...(normalizeSceneLayerType(marker.type) === 'beds' ? {
            dimensions: {
              widthFeet: Number(marker.data?.widthFeet ?? marker.data?.width ?? 4),
              lengthFeet: Number(
                marker.data?.lengthFeet ?? marker.data?.length ?? marker.data?.depth ?? 8,
              ),
              heightFeet: Number(marker.data?.heightFeet ?? 1),
              scale: Number(marker.data?.scale ?? 1),
              rotationDegrees: Number(marker.data?.rotation ?? 0),
            },
          } : {}),
          ...(normalizeSceneLayerType(marker.type) === 'characters' ? {
            character: {
              isMovable: marker.data?.isMovable === true,
              movementType: String(marker.data?.movementType ?? ''),
            },
          } : {}),
        })),
      });
    }
  }, [characterIsolation, characterMarkerIsolation, markers.length, physicsIsolation, sceneMarkers]);

  // ✅ View presets state
  const [viewPresets, setViewPresets] = useState<ViewPreset[]>(initialViewState?.viewPresets ?? []);
  const viewPresetsRef = useRef(viewPresets);
  const [showPresetDialog, setShowPresetDialog] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const projectEnvironment = initialViewState?.environment ?? projectAppearance?.environment ?? DEFAULT_THREE_D_ENVIRONMENT_PRESET_KEY;
  const [envPreset, setEnvPreset] = useState(projectEnvironment);
  const [showIncidents, setShowIncidents] = useState(false);
  const [visualSettings, setVisualSettings] = useState<SceneVisualSettings>(initialViewState?.visualSettings ?? {});
  useEffect(() => setVisualSettings(initialViewState?.visualSettings ?? {}), [projectId, initialViewState?.visualSettings]);
  const [terrainLighting, setTerrainLighting] = useState(initialViewState?.terrainLighting ?? 'scene');
  useEffect(() => {
    setTerrainLighting(initialViewState?.terrainLighting ?? 'scene');
  }, [projectId, initialViewState?.terrainLighting]);
  const visualValue = (key: keyof SceneVisualSettings) => visualSettings[key] ?? sceneVisualControls[key].initial;
  const [cameraAngle, setCameraAngle] = useState(initialViewState?.cameraFov ?? DEFAULT_SCENE_CAMERA_FOV);
  const [sunlight, setSunlight] = useState(initialViewState?.sunlight ?? projectAppearance?.sunlight ?? DEFAULT_SCENE_SUNLIGHT);
  const [groundSizeError, setGroundSizeError] = useState('');
  const [extraGround, setExtraGround] = useState({ enabled: false, size: 200, height: -0.1 });
  const [groundMap, setGroundMap] = useState<ProjectGroundMapTransform>(DEFAULT_PROJECT_GROUND_MAP_TRANSFORM);
  const [groundMapAsset, setGroundMapAsset] = useState<ProjectGroundMapAsset | null>(null);
  const [groundMapBusy, setGroundMapBusy] = useState(false);
  const [groundMapSourceProvider, setGroundMapSourceProvider] = useState('');
  const [groundMapAttribution, setGroundMapAttribution] = useState('');
  const groundMapInputRef = useRef<HTMLInputElement | null>(null);
  const appliedStarterGroundMap = useRef<StarterGroundMapRequest | undefined>(undefined);
  const previousTerrainRef = useRef({ projectId, present: Boolean(terrain) });
  useEffect(() => {
    setSunlight(initialViewState?.sunlight ?? projectAppearance?.sunlight ?? DEFAULT_SCENE_SUNLIGHT);
    setExtraGround(initialViewState?.ground ?? projectAppearance?.ground ?? { enabled: false, size: 200, height: -0.1 });
    setGroundMap(initialViewState?.groundMap ?? DEFAULT_PROJECT_GROUND_MAP_TRANSFORM);
  }, [projectId, initialViewState?.sunlight, initialViewState?.ground, initialViewState?.groundMap, projectAppearance]);
  useEffect(() => {
    if (!starterGroundMapRequest || starterGroundMapRequest.projectId !== projectId
      || appliedStarterGroundMap.current === starterGroundMapRequest) return;
    appliedStarterGroundMap.current = starterGroundMapRequest;
    setGroundMap(current => ({ ...current, visualMode: 'procedural', surface: starterGroundMapRequest.surface }));
  }, [projectId, starterGroundMapRequest]);
  useEffect(() => {
    const previous = previousTerrainRef.current;
    if (previous.projectId === projectId && previous.present && !terrain) {
      setGroundMap(current => current.visualMode === 'hidden'
        ? { ...current, visualMode: 'procedural' }
        : current);
    }
    previousTerrainRef.current = { projectId, present: Boolean(terrain) };
  }, [projectId, terrain]);
  useEffect(() => {
    const controller = new AbortController();
    setGroundMapAsset(null);
    if (!projectId) return () => controller.abort();
    reportResourceStatus('ground-map-record', 'loading');
    const timeout = setTimeout(() => { reportResourceStatus('ground-map-record', 'failed'); controller.abort(); }, 30000);
    const query = new URLSearchParams({ projectId: String(projectId) });
    if (supportSessionId) query.set('support', supportSessionId);
    void fetch(`/api/threed/ground-maps?${query}`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Failed to load Ground Map');
        if (!controller.signal.aborted) {
          clearTimeout(timeout);
          reportResourceStatus('ground-map-record', 'ready');
          setGroundMapAsset(payload.data ?? null);
          setGroundMapSourceProvider(payload.data?.sourceProvider ?? '');
          setGroundMapAttribution(payload.data?.attribution ?? '');
        }
      }).catch(error => {
        clearTimeout(timeout);
        if (!controller.signal.aborted) {
          reportResourceStatus('ground-map-record', 'failed');
          console.error('Failed to load Project Ground Map', { errorName: error instanceof Error ? error.name : 'UnknownError' });
        }
      });
    return () => { clearTimeout(timeout); controller.abort(); reportResourceStatus('ground-map-record', null); };
  }, [projectId, reportResourceStatus, supportSessionId]);
  const uploadGroundMap = useCallback(async (file: File) => {
    if (!projectId) return;
    setGroundMapBusy(true);
    try {
      const form = new FormData(); form.set('projectId', String(projectId)); form.set('file', file);
      if (groundMapSourceProvider.trim()) form.set('sourceProvider', groundMapSourceProvider.trim());
      if (groundMapAttribution.trim()) form.set('attribution', groundMapAttribution.trim());
      const response = await fetch('/api/threed/ground-maps', { method: 'POST', body: form });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Ground Map upload failed');
      const asset = payload.data as ProjectGroundMapAsset;
      setGroundMapAsset(asset);
      const ratio = asset.height / asset.width;
      setGroundMap(value => ({ ...value, visualMode: 'image', groundMapId: asset.id, fitTerrain: undefined, extendTerrainId: undefined, width: 200, length: Math.max(1, 200 * ratio) }));
    } catch (error) { window.alert(error instanceof Error ? error.message : 'Ground Map upload failed'); }
    finally { setGroundMapBusy(false); }
  }, [groundMapAttribution, groundMapSourceProvider, projectId]);
  const deleteGroundMap = useCallback(async () => {
    if (!projectId || !groundMapAsset || !window.confirm('Remove this Ground Map image from the Project?')) return;
    setGroundMapBusy(true);
    try {
      const response = await fetch(`/api/threed/ground-maps?projectId=${projectId}`, { method: 'DELETE' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Ground Map removal failed');
      setGroundMapAsset(null);
      setGroundMap(value => ({ ...value, visualMode: 'procedural', groundMapId: null, fitTerrain: undefined, extendTerrainId: undefined }));
    } catch (error) { window.alert(error instanceof Error ? error.message : 'Ground Map removal failed'); }
    finally { setGroundMapBusy(false); }
  }, [groundMapAsset, projectId]);
  const environmentPreset = resolveThreeDEnvironmentPreset(envPreset);
  const skyAvailable = !reducedGraphics && environmentPreset.lightingPreset === null;
  const sky = useNaturalSky(naturalSky && skyAvailable);

  // Fallback if SceneCamera hasn't reported a frame within one second.
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (controlsRef.current && !controlsReady) {
        setControlsReady(true);
      }
    }, 1000);
    return () => clearTimeout(timeout);
  }, [controlsReady]);

  // Named views belong to this Project snapshot, rather than browser-wide storage.
  useLayoutEffect(() => {
    viewPresetsRef.current = initialViewState?.viewPresets ?? [];
    setViewPresets(viewPresetsRef.current);
  }, [projectId, initialViewState?.viewPresets]);

  // Environment selection is Project-scoped. A Project without saved view
  // state must not inherit another Project's browser-wide environment choice.
  useEffect(() => {
    setEnvPreset(projectEnvironment);
  }, [projectEnvironment, projectId]);

  // Scene visibility controls operate on the marker types that are actually
  // present. Database ThreeD Layer records do not currently assign individual
  // Runtime Markers to a layer record, so they cannot accurately drive this UI.
  const availableLayers = useMemo(() => Array.from(new Set([
    ...markers.map((marker) => normalizeSceneLayerType(marker.type)).filter(Boolean),
    ...(architecture ? ['designs'] : []),
  ])).sort(), [markers, Boolean(architecture)]);

  const visibleMarkers = markers.filter((marker) => {
    if (activeLayers.size === 0) return false;
    return activeLayers.has(normalizeSceneLayerType(marker.type))
      && (visibleMarkerIds?.has(String(marker.id)) ?? true);
  });
  const [groupActors, setGroupActors] = useState<readonly ScenarioActor[]>([]);
  const soccerBallTargeted = actionTarget?.type === 'models' && sceneMarkers.some(candidate =>
    String(candidate.id) === actionTarget.markerId && isProjectModelMovableBall(candidate.metadata));
  // A request belongs to one Scene session and one exact Project ball instance.
  // The animation path stays with Ecctrl; only the ball body changes physics.
  const soccerKickContextRef = useRef({ sceneMarkers, actionTarget, controlledCharacterId,
    activeLayers, visibleMarkerIds, projectId, ballCenters, groupActors });
  soccerKickContextRef.current = { sceneMarkers, actionTarget, controlledCharacterId,
    activeLayers, visibleMarkerIds, projectId, ballCenters, groupActors };
  const getSoccerKickActorPosition = useCallback((request: SoccerKickRequest) => {
    const context = soccerKickContextRef.current;
    const actor = context.groupActors?.find(item => item.markerId === request.characterMarkerId);
    if (request.timing === 'contact') {
      if (!pendingSoccerKickRef.current.has(request.requestId)) return null;
      if (request.goalSensor && !findSceneSoccerGoal(request.goalSensor, context.sceneMarkers, context.activeLayers, context.visibleMarkerIds)) return null;
      return findSoccerKickParticipants({ request, projectId: context.projectId,
        controlledCharacterId: actor?.characterId ?? (context.groupActors?.length ? null : context.controlledCharacterId),
        target: actor?.target ?? context.actionTarget,
        markers: context.sceneMarkers, activeLayers: context.activeLayers,
        visibleMarkerIds: context.visibleMarkerIds,
        positionForMarker: id => id === request.ballMarkerId
          ? context.ballCenters.current?.(id) : livePositionsRef.current.get(id),
      })?.actorPosition ?? null;
    }
    if (context.projectId !== request.projectId
      || context.groupActors?.length
      || context.controlledCharacterId !== request.characterId
      || context.actionTarget?.markerId !== request.ballMarkerId
      || !context.activeLayers.has('models') || !context.activeLayers.has('characters')
      || (context.visibleMarkerIds && (!context.visibleMarkerIds.has(request.characterMarkerId)
        || !context.visibleMarkerIds.has(request.ballMarkerId)))) return null;
    const marker = context.sceneMarkers.find(marker => String(marker.id) === request.characterMarkerId
      && normalizeSceneLayerType(marker.type) === 'characters'
      && Number(marker.data?.id) === request.characterId
      && marker.data?.isMovable === true
      && marker.isActive !== false && marker.isVisible !== false);
    return marker ? livePositionsRef.current.get(request.characterMarkerId) ?? null : null;
  }, []);
  const pendingSoccerKickRef = useRef(new Map<string, {
    request: SoccerKickRequest;
    phase: 'animating' | 'applying' | 'recovering';
    closestGap?: number;
    timer: ReturnType<typeof setTimeout>;
  }>());
  const canStartScenarioKick = useCallback((ballMarkerId: string) =>
    ![...pendingSoccerKickRef.current.values()].some(pending => pending.request.ballMarkerId === ballMarkerId
      && soccerKickHoldsBall(pending.phase, pending.request.kickHandoff)), []);
  useEffect(() => {
    const cancel = (requestId: string, report: boolean, reason: SoccerKickResult['reason'] = 'changed') => {
      const pending = pendingSoccerKickRef.current.get(requestId);
      if (!pending) return;
      clearTimeout(pending.timer);
      pendingSoccerKickRef.current.delete(requestId);
      if (report) window.dispatchEvent(new CustomEvent<SoccerKickResult>(
        THREED_SOCCER_KICK_RESULT_EVENT, { detail: { requestId: pending.request.requestId,
          projectId: pending.request.projectId, ballMarkerId: pending.request.ballMarkerId,
          applied: false, reason, closestGap: pending.closestGap } }));
    };
    const currentMarkers = (request: SoccerKickRequest) => {
      const context = soccerKickContextRef.current;
      const actor = context.groupActors?.find(item => item.markerId === request.characterMarkerId);
      return findSoccerKickParticipants({ request, projectId: context.projectId,
        controlledCharacterId: actor?.characterId ?? (context.groupActors?.length ? null : context.controlledCharacterId),
        target: actor?.target ?? context.actionTarget,
        markers: context.sceneMarkers, activeLayers: context.activeLayers,
        visibleMarkerIds: context.visibleMarkerIds,
        positionForMarker: id => id === request.ballMarkerId
          ? context.ballCenters.current?.(id) : livePositionsRef.current.get(id),
      });
    };
    const onRequest = (event: Event) => {
      const request = (event as CustomEvent<SoccerKickRequest>).detail;
      if (!validSoccerKickRequest(request)) return;
      const positions = currentMarkers(request);
      if (!positions || [...pendingSoccerKickRef.current.values()].some(item => item.request.characterMarkerId === request.characterMarkerId)) {
        window.dispatchEvent(new CustomEvent<SoccerKickResult>(THREED_SOCCER_KICK_RESULT_EVENT,
          { detail: { requestId: request.requestId, projectId: request.projectId,
            ballMarkerId: request.ballMarkerId, applied: false } }));
        return;
      }
      const requestId = request.requestId;
      const timer = setTimeout(() => cancel(requestId, true, 'timeout'), 30_000);
      pendingSoccerKickRef.current.set(requestId, { request, phase: 'animating', timer });
      window.dispatchEvent(new CustomEvent('garden-character-action', { detail: {
        characterId: request.characterId, markerId: request.characterMarkerId, action: request.action,
        target: { ...(soccerKickContextRef.current.groupActors?.find(item => item.markerId === request.characterMarkerId)?.target ?? soccerKickContextRef.current.actionTarget),
          markerId: request.ballMarkerId, position: positions.ballPosition,
          actionRequestId: request.requestId, soccerKickRequest: true,
          collisionRequest: request.timing === 'contact' ? request : undefined },
      } }));
    };
    const onCancel = (event: Event) => {
      const request = (event as CustomEvent<SoccerKickCancel>).detail;
      const pending = request && pendingSoccerKickRef.current.get(request.requestId);
      if (!pending || !request || request.requestId !== pending.request.requestId
        || request.projectId !== pending.request.projectId || request.characterMarkerId !== pending.request.characterMarkerId
        || request.ballMarkerId !== pending.request.ballMarkerId) return;
      // Invalidate contact first, then ask the existing animation owner to cancel its matching task.
      cancel(request.requestId, true);
      window.dispatchEvent(new CustomEvent(THREED_CHARACTER_ACTION_CANCEL_EVENT, { detail: request }));
    };
    const onComplete = (event: Event) => {
      const detail = (event as CustomEvent<{ characterId?: number; action?: string;
        target?: ThreeDActionTarget | null }>).detail;
      const requestId = detail?.target?.actionRequestId ?? '';
      const pending = pendingSoccerKickRef.current.get(requestId);
      if (!pending || pending.phase === 'applying'
        || detail?.characterId !== pending.request.characterId
        || detail.action !== pending.request.action
        || detail.target?.markerId !== pending.request.ballMarkerId
        || detail.target?.actionRequestId !== pending.request.requestId) return;
      if (pending.phase === 'recovering') { cancel(requestId, false); return; }
      if (pending.request.timing === 'contact') { cancel(requestId, true, 'miss'); return; }
      const positions = currentMarkers(pending.request);
      if (!positions) { cancel(requestId, true); return; }
      clearTimeout(pending.timer);
      pending.phase = 'applying';
      pending.timer = setTimeout(() => cancel(requestId, true, 'timeout'), 2_000);
      window.dispatchEvent(new CustomEvent<SoccerKickApply>(THREED_SOCCER_KICK_APPLY_EVENT,
        { detail: { ...pending.request, actorPosition: { ...positions.actorPosition } } }));
    };
    const onCollisionSample = (event: Event) => {
      const sample = (event as CustomEvent).detail;
      const requestId = sample?.requestId;
      const pending = pendingSoccerKickRef.current.get(requestId);
      if (!validThreeDActionCollisionSample(sample) || !pending || pending.phase !== 'animating'
        || pending.request.timing !== 'contact'
        || sample.requestId !== pending.request.requestId
        || sample.projectId !== pending.request.projectId
        || sample.actorMarkerId !== pending.request.characterMarkerId
        || sample.targetMarkerId !== pending.request.ballMarkerId
        || sample.action !== pending.request.action
        || sample.clipName.toLowerCase() !== pending.request.action.toLowerCase()
        || !pending.request.pointIds?.some(id => id === sample.pointId)) return;
      const positions = currentMarkers(pending.request);
      if (!positions) { cancel(requestId, true); return; }
      window.dispatchEvent(new CustomEvent<SoccerKickApply>(THREED_SOCCER_KICK_APPLY_EVENT,
        { detail: { ...pending.request, actorPosition: { ...positions.actorPosition }, collision: sample,
          observeGap: gap => {
            if (pendingSoccerKickRef.current.get(requestId) === pending) pending.closestGap = Math.min(pending.closestGap ?? Infinity, gap);
          },
        } }));
    };
    const onPlacement = (event: Event) => {
      const placement = (event as CustomEvent<ThreeDModelPlacement>).detail;
      for (const [requestId, pending] of pendingSoccerKickRef.current) {
        if (pending.request.timing === 'contact' && placement?.projectId === pending.request.projectId
          && placement.markerId === pending.request.ballMarkerId) cancel(requestId, true);
      }
    };
    const onReject = (event: Event) => {
      const rejected = (event as CustomEvent<{ requestId?: string; reason?: string }>).detail;
      const requestId = rejected?.requestId ?? '';
      if (pendingSoccerKickRef.current.get(requestId)?.phase === 'animating') {
        cancel(requestId, true, rejected.reason === 'collision-unavailable' ? 'collision-unavailable' : 'animation-rejected');
      }
    };
    const onResult = (event: Event) => {
      const result = (event as CustomEvent<SoccerKickResult>).detail;
      const requestId = result?.requestId ?? '';
      const pending = pendingSoccerKickRef.current.get(requestId);
      if (pending && (pending.phase === 'applying' || pending.request.timing === 'contact')
        && result?.requestId === pending.request.requestId
        && result.projectId === pending.request.projectId
        && result.ballMarkerId === pending.request.ballMarkerId) {
        if (result.applied && pending.request.finishInIdle) pending.phase = 'recovering';
        else cancel(requestId, false);
      }
    };
    window.addEventListener(THREED_SOCCER_KICK_REQUEST_EVENT, onRequest);
    window.addEventListener(THREED_SOCCER_KICK_CANCEL_EVENT, onCancel);
    window.addEventListener(THREED_SOCCER_KICK_REJECT_EVENT, onReject);
    window.addEventListener('garden-character-action-complete', onComplete);
    window.addEventListener(THREED_SOCCER_KICK_RESULT_EVENT, onResult);
    window.addEventListener(THREED_ACTION_COLLISION_SAMPLE_EVENT, onCollisionSample);
    window.addEventListener(THREED_MODEL_PLACEMENT_EVENT, onPlacement);
    return () => {
      for (const requestId of pendingSoccerKickRef.current.keys()) cancel(requestId, false);
      window.removeEventListener(THREED_SOCCER_KICK_REQUEST_EVENT, onRequest);
      window.removeEventListener(THREED_SOCCER_KICK_CANCEL_EVENT, onCancel);
      window.removeEventListener(THREED_SOCCER_KICK_REJECT_EVENT, onReject);
      window.removeEventListener('garden-character-action-complete', onComplete);
      window.removeEventListener(THREED_SOCCER_KICK_RESULT_EVENT, onResult);
      window.removeEventListener(THREED_ACTION_COLLISION_SAMPLE_EVENT, onCollisionSample);
      window.removeEventListener(THREED_MODEL_PLACEMENT_EVENT, onPlacement);
    };
  }, [projectId]);
  useEffect(() => {
    const context = soccerKickContextRef.current;
    for (const [requestId, pending] of pendingSoccerKickRef.current) {
      const request = pending.request;
      const actor = context.groupActors.find(item => item.markerId === request.characterMarkerId);
      const currentCharacter = actor?.characterId ?? (context.groupActors.length ? null : context.controlledCharacterId);
      const target = actor?.target ?? context.actionTarget;
      if (currentCharacter === request.characterId && target?.markerId === request.ballMarkerId
        && context.activeLayers.has('models') && context.activeLayers.has('characters')
        && context.sceneMarkers.some(marker => String(marker.id) === request.characterMarkerId)
        && context.sceneMarkers.some(marker => String(marker.id) === request.ballMarkerId)
        && (!context.visibleMarkerIds || (context.visibleMarkerIds.has(request.characterMarkerId)
          && context.visibleMarkerIds.has(request.ballMarkerId)))) continue;
      clearTimeout(pending.timer);
      pendingSoccerKickRef.current.delete(requestId);
      window.dispatchEvent(new CustomEvent<SoccerKickResult>(THREED_SOCCER_KICK_RESULT_EVENT,
        { detail: { requestId, projectId: request.projectId, ballMarkerId: request.ballMarkerId, applied: false } }));
    }
  }, [controlledCharacterId, actionTarget?.markerId, activeLayers, sceneMarkers, visibleMarkerIds, groupActors]);
  const hasVisibleEnvironmentModel = visibleMarkers.some((marker: any) =>
    normalizeSceneLayerType(marker.type) === 'models'
    && marker.isVisible !== false
    && marker.isActive !== false
    && isProjectModelEnvironment(marker.metadata));

  const visibleIncidents = showIncidents ? incidents : [];
  const allPositions = [
    ...visibleIncidents.map((i: any) => ({ x: Number(i.position.x) || 0, z: Number(i.position.z) || 0 })),
    ...markers.map((m: any) => ({ x: Number(m.position.x) || 0, z: Number(m.position.z) || 0 }))
  ];
  const bounds = calculateBounds(allPositions);
  const centerX = isFinite(bounds.centerX) ? bounds.centerX : 0;
  const centerZ = isFinite(bounds.centerZ) ? bounds.centerZ : 0;
  const architectureFade = designTransparency ? designTransparencyValue : 0;
  const shadowLayout = useMemo(() => ({
    resourceStates,
    architecture,
    architectureLevelId,
    architectureShowRoofs,
    interiorView,
    terrain,
    architectureFade,
    metersPerSceneUnit,
    activeLayers,
    visibleMarkerIds,
    markers,
  }), [
    resourceStates,
    architecture,
    architectureLevelId,
    architectureShowRoofs,
    interiorView,
    terrain,
    architectureFade,
    metersPerSceneUnit,
    activeLayers,
    visibleMarkerIds,
    markers,
  ]);
  const maxDimension = Math.min(Math.max(bounds.width, bounds.height), 500);
  const cameraDistance = Math.min(Math.max(maxDimension * 1.5, 20), 750);
  // Bounds changes from marker edits must not overwrite the user's current view.
  const initialCameraRef = useRef<{
    projectId: number | undefined; position: [number, number, number]; target: [number, number, number];
  } | null>(null);
  if (!initialCameraRef.current || initialCameraRef.current.projectId !== projectId) {
    initialCameraRef.current = { projectId,
      position: [centerX + cameraDistance * 0.72, cameraDistance * 0.58, centerZ + cameraDistance * 0.82],
      target: [centerX, 0, centerZ],
    };
  }
  const initialCamera = initialCameraRef.current;
  // Include Ground Map extent without changing marker bounds or physics ownership.
  const maxOrbitDistance = Math.max(5000, Math.hypot(groundMap.width, groundMap.length) * 4);
  const groundCenterX = centerX;
  const groundCenterZ = centerZ;
  const groundSize = hasVisibleEnvironmentModel
    ? 500
    : Math.min(Math.max(maxDimension + 10, 30), 500);
  const hasMatchingGroundMapImage = groundMap.visualMode === 'image'
    && groundMapAsset !== null
    && groundMap.groundMapId === groundMapAsset.id;
  const effectiveGroundVisualMode = groundMap.visualMode === 'image' && !hasMatchingGroundMapImage
    ? 'procedural'
    : groundMap.visualMode;

  const tourMarkers = onTourSceneReadiness ? visibleMarkers.filter(marker =>
    marker.isActive !== false && marker.isVisible !== false && marker.data?.visible !== false
    && (marker.data?.status ?? 'active') === 'active'
  ) : [];
  const tourModel = tourMarkers.find(marker => normalizeSceneLayerType(marker.type) === 'models'
    && !isProjectModelEnvironment(marker.metadata) && settledModels.has(String(marker.id)));
  const tourCharacter = tourMarkers.find(marker => normalizeSceneLayerType(marker.type) === 'characters'
    && settledCharacterMarkerIds.has(String(marker.id)));
  const tourRuntimeReady = scenePostProduction && !physicsFailed && !renderFailure && !resourcesPending && !resourceFailed;
  const tourHasGround = tourRuntimeReady && Boolean(terrain || hasMatchingGroundMapImage
    || effectiveGroundVisualMode === 'procedural' || hasVisibleEnvironmentModel);
  const tourHasModel = tourRuntimeReady && Boolean(tourModel);
  const tourHasCharacter = tourRuntimeReady && Boolean(tourCharacter);
  useEffect(() => {
    if (projectId === undefined) return;
    onTourSceneReadiness?.(projectId, {
      hasGround: tourHasGround,
      hasModel: tourHasModel,
      hasCharacter: tourHasCharacter,
    });
  }, [onTourSceneReadiness, projectId, tourHasGround, tourHasModel, tourHasCharacter]);

  const availableTypeCounts = markers.reduce((acc: Record<string, number>, marker: any) => {
    const type = normalizeSceneLayerType(marker.type);
    if (type) acc[type] = (acc[type] || 0) + 1;
    return acc;
  }, {});

  if (architecture) availableTypeCounts.designs = architecture.walls.length + architecture.floors.length
    + architecture.roofs.length + architecture.openings.length + architecture.roofOpenings.length + (architecture.stairs?.length ?? 0);

  useEffect(() => {
    const session = transform?.session;
    if (session && !visibleMarkers.some(marker => session.ownerKey === `${projectId}:${marker.id}`)) {
      transform?.releaseOwner(session.ownerKey);
    }
  }, [visibleMarkers, projectId, transform?.session?.ownerKey, transform?.releaseOwner]);

  const hoveredSceneMarker = hoveredSceneMarkerIdentity && hoveredSceneMarkerIdentity.projectId === projectId
    ? visibleMarkers.find((marker) => String(marker.id) === hoveredSceneMarkerIdentity.markerId
      && !isProjectModelEnvironment(marker.metadata))
    : undefined;

  const allAvailableLayersVisible = availableLayers.length > 0
    && availableLayers.every((layer) => activeLayers.has(layer));

  const zoomToPosition = (x: number, z: number) => {
    if (controlsRef.current) {
      const zoomDistance = Math.max(maxDimension * 0.7, 8);
      controlsRef.current.object.zoom = 1;
      controlsRef.current.object.updateProjectionMatrix();
      controlsRef.current.target.set(x, 0, z);
      controlsRef.current.object.position.set(
        x + zoomDistance * 0.72,
        zoomDistance * 0.58,
        z + zoomDistance * 0.82,
      );
      controlsRef.current.update();
    }
  };

  const updateGeographicCompass = useCallback(() => {
    const controls = controlsRef.current;
    if (controls?.object?.isPerspectiveCamera) setCameraAngle(controls.object.fov);
    const needle = compassNeedleRef.current;
    if (!controls?.object || !controls?.target || !needle) return;
    // Controls may have changed the initial pose before the first rendered frame.
    controls.object.updateMatrixWorld(true);
    const heading = THREE.MathUtils.degToRad(geographicHeadingDegrees);
    const localNorth = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
    const targetOnScreen = controls.target.clone().project(controls.object);
    const projectArrow = (element: HTMLDivElement | null, direction: THREE.Vector3) => {
      if (!element) return;
      const point = controls.target.clone().add(direction).project(controls.object);
      const x = point.x - targetOnScreen.x;
      const up = point.y - targetOnScreen.y;
      const visible = Number.isFinite(x) && Number.isFinite(up) && Math.hypot(x, up) >= 1e-8;
      element.style.visibility = visible ? 'visible' : 'hidden';
      if (visible) element.style.transform = `rotate(${Math.atan2(x, up)}rad)`;
    };
    projectArrow(needle, localNorth);
    projectArrow(compassXRef.current, new THREE.Vector3(1, 0, 0));
    projectArrow(compassZRef.current, new THREE.Vector3(0, 0, 1));
  }, [geographicHeadingDegrees]);

  useEffect(() => {
    if (!controlsReady) return;
    const frame = requestAnimationFrame(updateGeographicCompass);
    return () => cancelAnimationFrame(frame);
  }, [controlsReady, geographicHeadingDegrees, updateGeographicCompass]);

  useEffect(() => {
    if (!onViewStateProviderChange || !controlsReady) return;
    onViewStateProviderChange(() => {
      const controls = controlsRef.current;
      return {
        cameraZoom: Number(controls?.object?.zoom ?? 1),
        cameraFov: Number(controls?.object?.fov ?? cameraAngle),
        cameraPosition: {
          x: Number(controls?.object?.position?.x ?? 0),
          y: Number(controls?.object?.position?.y ?? 0),
          z: Number(controls?.object?.position?.z ?? 0),
        },
        cameraTarget: {
          x: Number(controls?.target?.x ?? 0),
          y: Number(controls?.target?.y ?? 0),
          z: Number(controls?.target?.z ?? 0),
        },
        activeLayers: Array.from(activeLayers),
        availableLayers,
        environment: envPreset,
        sunlight,
        visualSettings,
        terrainLighting,
        ground: extraGround,
        groundMap,
        interiorView,
        autoRotate: Boolean(autoRotate),
        showGrid,
        showSimulations,
        designTransparency,
        designTransparencyValue,
        showGizmo: showGizmoCube,
        showGraphicsBackend,
        showControls,
        physicsDebug,
        ...(projectId ? { sensorState: { version: 1 as const, projectId,
          counts: { ...sensorCounterStateRef.current.counts },
          occupied: [...sensorCounterStateRef.current.occupied] } } : {}),
        scenarioRuntime: {
          projectId: projectId ?? 0,
          active: activeScenario && activeScenario.projectId === projectId ? {
            projectId: activeScenario.projectId,
            name: activeScenario.name, kind: activeScenario.kind,
            environmentName: activeScenario.environmentName,
            groupId: activeScenario.groupId, groupName: activeScenario.groupName,
            ...(activeScenario.scenarioId ? { scenarioId: activeScenario.scenarioId } : {}),
            ...(activeScenario.threedId ? { threedId: activeScenario.threedId } : {}),
            ...(activeScenario.environmentMarkerId ? { environmentMarkerId: activeScenario.environmentMarkerId } : {}),
          } : null,
          instructionVisible: Boolean(activeScenario?.projectId === projectId && scenarioInstructionVisible),
          sensorsVisible: showSensors,
        },
        viewPresets: viewPresetsRef.current,
      };
    });
    return () => onViewStateProviderChange(null);
  }, [visualSettings, terrainLighting, sunlight, extraGround, groundMap, interiorView, activeLayers, activeScenario, autoRotate, availableLayers, cameraAngle, controlsReady, envPreset, onViewStateProviderChange, physicsDebug, projectId, scenarioInstructionVisible, showControls, showGizmoCube, showGraphicsBackend, showGrid, showSensors, showSimulations, designTransparency, designTransparencyValue, viewPresets]);

  useEffect(() => {
    if (!controlsReady || !controlsRef.current) return;
    const appearance = initialViewState ?? projectAppearance;
    const key = JSON.stringify([projectId, appearance]);
    if (restoredProjectViewKeyRef.current === key) return;
    restoredProjectViewKeyRef.current = key;

    // The same Canvas may display another Project or a legacy view without a lens.
    const camera = controlsRef.current.object;
    if (camera.isPerspectiveCamera) {
      camera.fov = initialViewState?.cameraFov ?? DEFAULT_SCENE_CAMERA_FOV;
      camera.zoom = initialViewState?.cameraZoom ?? 1;
      camera.updateProjectionMatrix();
    }
    setShowGizmoCube(appearance?.showGizmo ?? false);
    if (autoRotate !== (appearance?.autoRotate ?? false)) onAutoRotateToggle?.();
    if (!initialViewState) {
      updateGeographicCompass();
      if (!projectAppearance) return;
      setActiveLayers(new Set(projectAppearance.activeLayers));
      setShowGrid(projectAppearance.showGrid);
      setShowControls(projectAppearance.showControls);
      return;
    }
    if (isSavedCameraCompatibleWithScene(initialViewState)) {
      controlsRef.current.object.position.set(
        initialViewState.cameraPosition.x,
        initialViewState.cameraPosition.y,
        initialViewState.cameraPosition.z,
      );
      controlsRef.current.target.set(
        initialViewState.cameraTarget.x,
        initialViewState.cameraTarget.y,
        initialViewState.cameraTarget.z,
      );
      controlsRef.current.update();
    } else {
      zoomToPosition(centerX, centerZ);
    }
    setActiveLayers(new Set(resolveRestoredThreeDActiveLayers(
      initialViewState.activeLayers,
      initialViewState.availableLayers,
      availableLayers,
    )));
    setEnvPreset(initialViewState.environment);
    setShowGrid(initialViewState.showGrid);
    setShowControls(initialViewState.showControls ?? false);
    setPhysicsDebug(initialViewState.physicsDebug ?? false);
    const savedScenario = initialViewState.scenarioRuntime?.projectId === projectId
      ? initialViewState.scenarioRuntime : null;
    const restoredActive = savedScenario?.active ?? null;
    setActiveScenario(restoredActive ? { ...restoredActive, sequence: 0 } : null);
    setScenarioInstructionVisible(Boolean(restoredActive && savedScenario?.instructionVisible));
    setShowSensors(savedScenario?.sensorsVisible ?? false);
    updateGeographicCompass();
  }, [autoRotate, availableLayers, bounds, maxOrbitDistance, centerX, centerZ, controlsReady, initialViewState, projectAppearance, onAutoRotateToggle, projectId, updateGeographicCompass]);

  useEffect(() => {
    if (!controlsReady || !sensorGroupMonitorRequest || sensorGroupMonitorRequest.projectId !== projectId) return;
    setCounterMonitor(sensorGroupMonitorRequest);
    setShowSensors(true);
  }, [sensorGroupMonitorRequest, projectId, controlsReady]);

  const showNorthUpView = useCallback(() => {
    const controls = controlsRef.current;
    if (!controls?.object || !controls?.target) return;
    if (autoRotate) onAutoRotateToggle?.();
    const heading = THREE.MathUtils.degToRad(geographicHeadingDegrees);
    const localNorth = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
    const target = controls.target.clone();
    const distance = Math.max(controls.object.position.distanceTo(target), 8);
    const horizontalOffset = Math.max(distance * 0.02, 0.1);
    const verticalOffset = Math.sqrt(Math.max(
      (distance * distance) - (horizontalOffset * horizontalOffset),
      1,
    ));
    controls.object.up.set(0, 1, 0);
    controls.object.position.copy(target)
      .addScaledVector(localNorth, -horizontalOffset)
      .add(new THREE.Vector3(0, verticalOffset, 0));
    controls.update();
    updateGeographicCompass();
  }, [autoRotate, geographicHeadingDegrees, onAutoRotateToggle, updateGeographicCompass]);

  // ✅ Focus on marker
  const focusOnMarker = (
    marker: any,
    cameraPosition?: { x: number; y: number; z: number },
  ) => {
    if (!marker || !controlsRef.current) return;
    setFocusTarget({
      x: Number(marker.position.x) || 0,
      y: Number(marker.position.y) || 0,
      z: Number(marker.position.z) || 0,
      cameraPosition,
    });
    setIsAnimating(true);
  };

  useEffect(() => {
    if (transforming) { setFocusTarget(null); setIsAnimating(false); }
  }, [transforming]);

  // ✅ Handle focus complete
  const handleFocusComplete = () => {
    setIsAnimating(false);
    setFocusTarget(null);
  };

  // v0.16.2-beta: Record an ecctrl character's live physics position and forward it up
  // so the parent can keep the DetailsCard coordinates in sync on control changes.
  // useCallback keeps the identity stable so EcctrlCharacter's effect doesn't re-fire endlessly.
  const storeLivePosition = useCallback((
    markerId: string,
    moduleType: string,
    assetId: number,
    pos: { x: number; y: number; z: number },
  ) => {
    livePositionsRef.current.set(markerId, pos);
    onRuntimeMarkerPositionChange?.(moduleType, assetId, pos);
    onControlChange?.(markerId, pos, normalizeSceneLayerType(moduleType) === 'characters' ? assetId : undefined);
  }, [onControlChange, onRuntimeMarkerPositionChange]);

  const framedTourRequest = useRef<typeof tourFrameRequest>(null);
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls || !controlsReady || !scenePostProduction || transforming || placementLabel
      || !tourFrameRequest || tourFrameRequest.projectId !== projectId
      || framedTourRequest.current === tourFrameRequest) return;
    const markerId = tourFrameRequest.markerId;
    const design = tourFrameRequest.design;
    // A Design request can precede its document. Consume it only once the document is available.
    if (design && !architecture) return;
    const placedModel = design ? undefined : markerId ? sceneMarkers.find(marker => String(marker.id) === markerId) : tourModel;
    if ((markerId || tourFrameRequest.modelOnly) && !placedModel) return;
    if (placedModel && !settledModels.has(String(placedModel.id))) return;
    framedTourRequest.current = tourFrameRequest;
    if (markerId && (selectedMarker && String(selectedMarker.id) !== markerId
      || !visibleMarkers.some(marker => String(marker.id) === markerId))) return;

    const proceduralY = !terrain && !hasMatchingGroundMapImage
      ? extraGround.enabled ? extraGround.height : -0.1
      : undefined;
    const modelPosition = placedModel && (livePositionsRef.current.get(String(placedModel.id)) ?? placedModel.position);
    const bounds = placedModel && settledModels.get(String(placedModel.id));
    const points = modelPosition ? [modelPosition] : [];
    if (bounds && modelPosition && placedModel) {
      const rotation = new THREE.Euler(
        Number(placedModel.data?.rotationX ?? 0),
        Number(placedModel.data?.rotationYInstance ?? 0),
        Number(placedModel.data?.rotationZ ?? 0),
      );
      const center = new THREE.Vector3(...bounds.center);
      const halfExtents = new THREE.Vector3(...bounds.halfExtents);
      const modelToWorld = new THREE.Matrix4().makeRotationFromEuler(rotation)
        .setPosition(modelPosition.x, modelPosition.y, modelPosition.z);
      const worldBounds = new THREE.Box3(center.clone().sub(halfExtents), center.add(halfExtents))
        .applyMatrix4(modelToWorld);
      points.push(worldBounds.min, worldBounds.max);
    }
    if (design) {
      if (!architecture || !activeLayers.has('designs')) return;
      const nodes = new Map(architecture.nodes.map(node => [node.id, node]));
      const levels = architectureLevelId === undefined ? null : new Set([architectureLevelId].flat());
      for (const item of [...architecture.walls, ...architecture.floors]) {
        if (levels && !levels.has(item.levelId)) continue;
        const base = entityElevation(architecture, item);
        const ids = 'vertices' in item ? item.vertices : [item.start, item.end];
        for (const id of ids) {
          const node = nodes.get(id);
          if (!node) continue;
          const point = new THREE.Vector3(node.x, base, node.z).divideScalar(metersPerSceneUnit);
          points.push(point);
          if ('height' in item) {
            const height = id === item.start ? item.height : item.endHeight ?? item.height;
            const top = point.clone();
            top.y += height / metersPerSceneUnit;
            points.push(top);
          }
        }
      }
      if (!points.length) return;
      if (design === 'auto' && points.every(point => {
        const { x, y, z } = new THREE.Vector3(point.x, point.y, point.z).project(controls.object);
        return Math.abs(x) < 0.92 && Math.abs(y) < 0.92 && Math.abs(z) <= 1;
      })) return;
    } else if (!markerId && !tourFrameRequest.modelOnly && tourCharacter) {
      points.push(livePositionsRef.current.get(String(tourCharacter.id)) ?? tourCharacter.position);
    }
    const camera = controls.object;
    const frame = getProjectTourFrame(points, metersPerSceneUnit, design ? undefined : proceduralY,
      camera instanceof THREE.PerspectiveCamera ? { fov: camera.fov, aspect: camera.aspect } : undefined, Boolean(design));
    setIsAnimating(false);
    setFocusTarget(null);
    if (!frame) {
      zoomToPosition(centerX, centerZ);
      return;
    }
    controls.object.zoom = 1;
    controls.object.updateProjectionMatrix();
    controls.target.set(frame.target.x, frame.target.y, frame.target.z);
    controls.object.position.set(frame.camera.x, frame.camera.y, frame.camera.z);
    controls.update();
    // The frame uses the latest Scene state and is applied once per explicit request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tourFrameRequest, controlsReady, scenePostProduction, projectId, transforming, placementLabel,
    sceneMarkers, settledModels, visibleMarkers, selectedMarker, architecture]);

  const markerWithCurrentPosition = useCallback((marker: any) => {
    const assetId = Number(marker?.data?.id);
    const currentPosition = Number.isSafeInteger(assetId) && assetId > 0
      ? resolveRuntimeMarkerPosition?.(marker.type, assetId)
      : null;
    return currentPosition
      ? { ...marker, position: { ...currentPosition } }
      : marker;
  }, [resolveRuntimeMarkerPosition]);

  // Marker identity selection belongs to the Dashboard owner. The Scene only
  // forwards a registry-current presentation of that marker.
  const handleMarkerClick = useCallback((marker: any) => {
    const currentMarker = markerWithCurrentPosition(marker);

    if (onMarkerClick && !transforming) onMarkerClick(currentMarker);
  }, [markerWithCurrentPosition, onMarkerClick, transforming]);

  useEffect(() => {
    if (!selectedMarker) {
      if (!selectedIncident) setSelectedDetails(null);
      return;
    }
    const currentMarker = markerWithCurrentPosition(selectedMarker);

    const metadata: any = {
      ...currentMarker.metadata,
      ...(currentMarker.data || {}),
    };
    
    if (currentMarker.type === 'plantings' && currentMarker.data) {
      metadata.plantName = currentMarker.data.plantName || currentMarker.data.commonName || '';
    }
    
    if (currentMarker.type === 'beds' && currentMarker.data) {
      const width = currentMarker.data.widthFeet || currentMarker.data.width;
      const length = currentMarker.data.lengthFeet || currentMarker.data.length;
      if (width && length) {
        metadata.dimensions = `${width}ft × ${length}ft`;
      }
    }
    
    if (currentMarker.type === 'farmbots' && currentMarker.data) {
      metadata.assetCode = currentMarker.data.assetCode || '';
      metadata.farmbotDeviceId = currentMarker.data.farmbotDeviceId || '';
      metadata.brokerDeviceId = currentMarker.data.brokerDeviceId || '';
      metadata.batteryLevel = currentMarker.data.batteryLevel || 0;
      metadata.firmwareVersion = currentMarker.data.firmwareVersion || '';
      metadata.lastSeen = currentMarker.data.lastSeen || '';
    }
    
    if (currentMarker.type === 'characters' && currentMarker.data) {
      metadata.characterType = currentMarker.data.type || '';
      metadata.emote = currentMarker.data.defaultEmote || '';
      metadata.movementType = currentMarker.data.movementType || '';
      metadata.interactable = currentMarker.data.interactable || false;
    }
    
    setSelectedDetails({
      name: currentMarker.name || currentMarker.label || 'Unknown',
      type: currentMarker.type,
      position: currentMarker.position,
      metadata: metadata,
    });
  }, [markerWithCurrentPosition, selectedIncident, selectedMarker]);

  const handleIncidentClick = (incident: any) => {
    if (transforming) return;
    const isAlreadySelected = (selectedIncident as any)?.key === incident.key;
    setSelectedDetails(isAlreadySelected ? null : {
      name: incident.title,
      type: 'incident',
      position: incident.position,
      metadata: { 
        severity: incident.severity, 
        source: incident.source, 
        location: incident.location 
      },
    });
    if (onIncidentClick) onIncidentClick(incident);
  };

  // v0.16.2-beta: Manual zoom + center via DetailsCard button (no auto-zoom on select).
  useEffect(() => {
    if (focusRequest > 0 && selectedDetails?.position) {
      focusOnMarker(selectedDetails);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest]);

  const focusedCharacterRequest = useRef<ThreeDCharacterFocusRequest | null>(null);
  useEffect(() => {
    if (!controlsReady || !sceneEnvironmentReady || transforming
      || !characterFocusRequest || characterFocusRequest.projectId !== projectId
      || focusedCharacterRequest.current === characterFocusRequest) return;
    const marker = sceneMarkers.find(candidate => candidate.type === 'characters'
      && String(candidate.id) === characterFocusRequest.markerId);
    if (!marker) return;

    focusedCharacterRequest.current = characterFocusRequest;
    setActiveLayers(current => current.has('characters') ? current : new Set([...current, 'characters']));
    focusOnMarker(markerWithCurrentPosition(marker));
    // focusOnMarker is recreated per render. Each request is handled once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [characterFocusRequest, controlsReady, markerWithCurrentPosition, projectId, sceneEnvironmentReady, sceneMarkers, transforming]);

  // Sensor focusing is an explicit editor action. It must not replace marker
  // selection or change the camera mode that the user has chosen.
  useEffect(() => {
    if (
      sensorFocusRequest > 0
      && sensorFocusPosition
      && [sensorFocusPosition.x, sensorFocusPosition.y, sensorFocusPosition.z].every(Number.isFinite)
    ) {
      focusOnMarker({ position: sensorFocusPosition });
    }
    // focusOnMarker is intentionally excluded because it is recreated per render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sensorFocusPosition, sensorFocusRequest]);

  // Focus the persistent action target without changing marker selection.
  useEffect(() => {
    const position = actionTarget?.position;
    if (
      actionTargetFocusRequest > 0 &&
      position &&
      [position.x, position.y, position.z].every((value) => Number.isFinite(Number(value)))
    ) {
      const characterPosition = cameraFollowRef.current;
      if (characterPosition) {
        const navigation = planThreeDTargetRelativeNavigation({
          characterPosition,
          targetPosition: position,
        });
        if (navigation.hasDirection) {
          const viewDistance = 6;
          focusOnMarker(
            { position },
            {
              x: characterPosition.x
                - navigation.forwardDirection.x * viewDistance,
              y: characterPosition.y + 3,
              z: characterPosition.z
                - navigation.forwardDirection.z * viewDistance,
            },
          );
          return;
        }
      }
      focusOnMarker({ position });
    }
    // The request counter is the imperative trigger; replacing a target alone must not focus it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionTargetFocusRequest]);

  const clearDetails = () => {
    setSelectedDetails(null);
    onClearSelection?.();
  };

  // ✅ Save current view as preset
  const saveCurrentView = () => {
    if (!controlsRef.current) return;
    if (viewPresetsRef.current.length >= 50) {
      alert('A Project can keep up to 50 saved views.');
      return;
    }
    if (!newPresetName.trim() || newPresetName.trim().length > 120) {
      alert('Please enter a name for this view');
      return;
    }
    
    const preset: ViewPreset = {
      id: `view-${Date.now()}`,
      name: newPresetName.trim(),
      position: {
        x: controlsRef.current.object.position.x,
        y: controlsRef.current.object.position.y,
        z: controlsRef.current.object.position.z,
      },
      target: {
        x: controlsRef.current.target.x,
        y: controlsRef.current.target.y,
        z: controlsRef.current.target.z,
      },
      layers: Array.from(activeLayers),
      createdAt: new Date().toISOString(),
    };
    
    viewPresetsRef.current = [...viewPresetsRef.current, preset];
    setViewPresets(viewPresetsRef.current);
    setNewPresetName('');
    setShowPresetDialog(false);
  };

  // ✅ Load a view preset
  const loadViewPreset = (preset: ViewPreset) => {
    if (!controlsRef.current) return;
    
    const targetPos = new THREE.Vector3(preset.position.x, preset.position.y, preset.position.z);
    const targetTarget = new THREE.Vector3(preset.target.x, preset.target.y, preset.target.z);
    
    controlsRef.current.object.position.copy(targetPos);
    controlsRef.current.target.copy(targetTarget);
    controlsRef.current.update();
    
    setActiveLayers(new Set(preset.layers));
    setSelectedPresetId(preset.id);
    
    setTimeout(() => setSelectedPresetId(null), 2000);
  };

  // ✅ Delete a view preset
  const deleteViewPreset = (id: string) => {
    if (confirm('Delete this saved view?')) {
      viewPresetsRef.current = viewPresetsRef.current.filter(p => p.id !== id);
      setViewPresets(viewPresetsRef.current);
    }
  };

  const groundMapControls = (
    <fieldset data-setup-section="map" tabIndex={-1} className="project-setup-panel">
      <legend className="project-setup-legend">Ground Map</legend>
      <label className="block">Project Ground Map
        <select value={groundMap.visualMode} className="project-setup-field mt-1"
          onChange={event => setGroundMap(value => ({
            ...value,
            visualMode: event.target.value as ProjectGroundMapTransform['visualMode'],
          }))}>
          <option value="procedural">Procedural ground plane</option>
          <option value="image" disabled={!groundMapAsset}>Uploaded Image</option>
          <option value="hidden">Hidden</option>
        </select>
      </label>
      <input ref={groundMapInputRef} className="hidden" type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void uploadGroundMap(file);
      }} />
      <label className="block">Source (optional)
        <input value={groundMapSourceProvider} maxLength={120} onChange={event => setGroundMapSourceProvider(event.target.value)}
          aria-label="Ground Map source" className="project-setup-field mt-1" />
      </label>
      <label className="block">Attribution (optional)
        <input value={groundMapAttribution} maxLength={1000} onChange={event => setGroundMapAttribution(event.target.value)}
          aria-label="Ground Map attribution" className="project-setup-field mt-1" />
      </label>
      <div className="grid gap-2">
        <Button type="button" size="sm" variant="outline" disabled={groundMapBusy || !projectId} onClick={() => groundMapInputRef.current?.click()}>
          {groundMapBusy ? 'Uploading…' : groundMapAsset ? 'Replace Ground Map Image' : 'Upload Ground Map Image'}
        </Button>
        {groundMapAsset && <>
          <Button type="button" size="sm" variant="outline" disabled={groundMapBusy} onClick={() => void deleteGroundMap()}
            className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive">Remove Ground Map Image</Button>
          <p className="text-muted-foreground">{groundMapAsset.fileName} · {groundMapAsset.width} × {groundMapAsset.height}px</p>
        </>}
      </div>
      {groundMap.visualMode === 'image' && groundMapAsset && <div className="grid grid-cols-2 gap-2">
        {([
          ['Width (Scene units)', 'width', 1, 20000, 1],
          ['Length (Scene units)', 'length', 1, 20000, 1],
          ['Center X (Scene units)', 'centerX', -1000000, 1000000, 0.1],
          ['Center Z (Scene units)', 'centerZ', -1000000, 1000000, 0.1],
          ['Elevation (Scene units)', 'height', -1000, 1000, 0.05],
          ['Rotation (degrees)', 'rotationY', -360, 360, 1],
        ] as const).map(([label, key, min, max, step]) => <label key={key} className="flex min-w-0 flex-col justify-between gap-1">{label}
          <input className="project-setup-field px-2 tabular-nums" type="number" min={min} max={max} step={step} value={groundMap[key]} onChange={event => {
            const next = Number(event.target.value);
            if (Number.isFinite(next) && next >= min && next <= max) setGroundMap(value => ({
              ...value,
              [key]: next,
            }));
          }} />
        </label>)}
        <label className="col-span-2 mt-1">Opacity: {Math.round(groundMap.opacity * 100)}%
          <input className="block h-6 w-full accent-cyan-600 dark:accent-cyan-400" type="range" min="0.05" max="1" step="0.05" value={groundMap.opacity}
            onChange={event => setGroundMap(value => ({
              ...value,
              opacity: Number(event.target.value),
            }))} />
        </label>
        <Button type="button" size="sm" variant="outline" className="col-span-2" onClick={() => setGroundMap(value => ({
          ...value,
          centerX,
          centerZ,
          rotationY: -geographicHeadingDegrees,
        }))}>Align North-Up + Center</Button>
      </div>}
      <p className="text-muted-foreground">Save Project to keep alignment settings.</p>
    </fieldset>
  );

  const unitLabel = measurementUnits === 'metric' ? 'm' : 'ft';
  const unitsPerSceneUnit = metersPerSceneUnit / (measurementUnits === 'metric' ? 1 : METRES_PER_FOOT);
  const displayLength = (value: number) => formatProjectSceneLength(value, metersPerSceneUnit, measurementUnits);
  const side = extraGround.enabled ? extraGround.size : groundSize;
  const surface = terrain ? terrain.name : hasMatchingGroundMapImage ? groundMapAsset?.fileName
    : groundMap.surface ? STARTER_GROUND_MAPS[groundMap.surface].name : 'Procedural ground plane';
  const width = terrain ? terrain.definition.widthM * terrain.placement.scale / metersPerSceneUnit : hasMatchingGroundMapImage ? groundMap.width : side;
  const length = terrain ? terrain.definition.lengthM * terrain.placement.scale / metersPerSceneUnit : hasMatchingGroundMapImage ? groundMap.length : side;
  const planeAvailable = !terrain && !hasMatchingGroundMapImage;
  const sceneSetupControls = <fieldset disabled={!canEditProject} className="min-w-0 space-y-3">
    <SceneAppearanceControls
      key={projectId}
      disabled={!canEditProject}
      saved={initialViewState}
      value={{
        environment: environmentPreset.key,
        azimuth: sunlight.azimuth,
        elevation: sunlight.elevation,
        cameraMode: cameraMode ?? 'stationary',
        autoRotate,
        showGizmo: showGizmoCube,
        showGrid,
        showSimulations,
        designTransparency,
        activeLayers: Array.from(activeLayers),
        interiorView: architecture ? interiorView : undefined,
      }}
      onCameraMode={onCameraModeChange}
      toggles={{
        autoRotate: onAutoRotateToggle && (enabled => {
          if (enabled !== autoRotate) onAutoRotateToggle();
        }),
        showGizmo: setShowGizmoCube,
        showGrid: setShowGrid,
        showSimulations: canRunSimulations && onSimulationParticipantsChange ? setShowSimulations : undefined,
        designTransparency: setDesignTransparency,
      }}
      availableLayers={availableLayers}
      onLayer={(id, enabled) => setActiveLayers(current => {
        const next = new Set(current);
        if (enabled) next.add(id);
        else next.delete(id);
        return next;
      })}
      ground={{
        ...extraGround,
        available: planeAvailable,
        unitLabel,
        unitsPerSceneUnit,
        onCommit: (key, value) => {
          setGroundSizeError('');
          setExtraGround(previous => ({
            ...previous,
            [key]: value,
          }));
        },
        onInvalid: (min, max) => setGroundSizeError('Enter a value between ' + displayLength(min) + ' and ' + displayLength(max) + '.'),
        onEnabled: enabled => {
          setGroundSizeError('');
          setExtraGround(previous => ({
            ...previous,
            enabled,
          }));
        },
        details: <>
          {planeAvailable && groundSizeError && <p role="alert" className="project-setup-error">{groundSizeError}</p>}
          <p className="text-xs text-muted-foreground">{surface} · {displayLength(width)} × {displayLength(length)}{effectiveGroundVisualMode === 'hidden' && !terrain ? ' (hidden)' : ''}</p>
        </>,
      }}
      onInteriorView={setInteriorView}
      terrain={terrain}
      terrainLighting={terrainLighting}
      onTerrainLighting={setTerrainLighting}
      onTerrainDetails={onOpenTerrainDetails}
      savedTerrainPlacement={savedTerrainPlacement}
      onEnvironment={setEnvPreset}
      showGraphicsBackend={showGraphicsBackend}
      onShowGraphicsBackend={setShowGraphicsBackend}
      cameraFov={cameraAngle}
      onCameraFov={value => {
        const camera = controlsRef.current?.object;
        if (!camera?.isPerspectiveCamera) return;
        camera.fov = value;
        camera.updateProjectionMatrix();
        setCameraAngle(camera.fov);
      }}
      onSunlight={setSunlight}
      settings={visualSettings}
      setSettings={setVisualSettings}
      reducedGraphics={reducedGraphics}
      proceduralGrass={!terrain && effectiveGroundVisualMode === 'procedural' && groundMap.surface !== 'soil'}
    />
    <fieldset className="project-setup-panel">
      <legend className="project-setup-legend">Measurements</legend>
      <ProjectMeasurementUnits helpText="Display and input units only. Object sizes, calibration and physics stay unchanged. Retained by Save Project." value={measurementUnits} onChange={units => onMeasurementUnitsChange?.(units)} disabled={!onMeasurementUnitsChange} />
    </fieldset>
    {architecture && <details className="project-setup-panel pt-3">
      <summary className="cursor-pointer font-semibold">Exterior finishes</summary>
      <label className="mt-2 block">Masonry level
        <select className="project-setup-field mt-1" value={masonryLevelId} onChange={event => setMasonryLevelId(event.target.value)}>
          <option value="">Off</option>
          {architecture.levels.filter(level => architecture.walls.some(wall => wall.levelId === level.id && !wall.railing)).map(level =>
            <option key={level.id} value={level.id}>{level.name}</option>)}
        </select>
      </label>
      <p className="text-muted-foreground">Visual only for this session. Uploaded textures take priority.</p>
    </details>}
    {groundMapControls}
    <fieldset className="project-setup-panel">
      <legend className="project-setup-legend">Environment Model</legend>
      {environmentModelName && <p>{environmentModelName}</p>}
      <Button type="button" size="sm" variant="outline" disabled={!onOpenEnvironmentDetails} onClick={() => onOpenEnvironmentDetails?.()}>
        {hasProjectEnvironment ? 'Open DetailsCard' : 'Choose Environment Model'}
      </Button>
    </fieldset>
  </fieldset>;

  const [sceneContext, setSceneContext] = useState<SceneContextRequest | null>(null);
  const sceneContextEnabled = Boolean(projectId && scenePostProduction && !sceneContextBlocked
    && !transforming && !placementLabel && !physicsFailed && !renderFailure);
  const contextTarget = sceneContext?.target;
  const contextMarkerId = contextTarget?.kind === 'marker' ? contextTarget.id : null;
  const findVisibleContextMarker = (id: string | null): RuntimeMarker | undefined => id === null ? undefined : sceneMarkers.find(marker =>
    String(marker.id) === id
    && (visibleMarkerIds?.has(id) ?? true)
    && activeLayers.has(normalizeSceneLayerType(marker.type)));
  const contextMarker = findVisibleContextMarker(contextMarkerId);
  const keyboardMarker = findVisibleContextMarker(selectedMarker ? String(selectedMarker.id) : null);
  const contextDesignLevel = contextTarget?.kind === 'design' && architecture ? entityLevelId(architecture, contextTarget.id) : undefined;
  const contextDesign = contextTarget?.kind === 'design' && contextDesignLevel && activeLayers.has('designs')
    && (!architectureLevelId || (Array.isArray(architectureLevelId) ? architectureLevelId.includes(contextDesignLevel) : architectureLevelId === contextDesignLevel))
    ? contextTarget : null;
  const contextTargetAvailable = !contextTarget || Boolean(contextMarker || contextDesign);
  useEffect(() => {
    setSceneContext(null);
  }, [presentationKey, sceneContextEnabled, contextTargetAvailable]);

  const openSceneSetup = () => {
    if (!canEditProject || !groundMapInspector) return;
    groundMapInspector.openSection('appearance');
    setShowControls(false);
    onEnvironmentControlsOpenChange?.(false);
  };
  const contextActions: SceneContextAction[] = [];
  if (contextMarker) {
    if (onOpenMarkerDetails) {
      contextActions.push({ label: 'Open DetailsCard', icon: Info, run: () => onOpenMarkerDetails(markerWithCurrentPosition(contextMarker)) });
    }
    contextActions.push({ label: 'Focus', icon: Crosshair, run: () => focusOnMarker(markerWithCurrentPosition(contextMarker)) });
    const { move, duplicate } = getSceneMarkerContextActions?.(contextMarker) ?? {};
    if (move) contextActions.push(move);
    if (duplicate) contextActions.push(duplicate);
  } else if (contextDesign) {
    if (onOpenDesignDetailsCard) {
      contextActions.push({ label: 'Open DetailsCard', icon: Info, run: () => onOpenDesignDetailsCard(contextDesign.id) });
    }
    contextActions.push({ label: 'Focus', icon: Crosshair, run: () => focusOnMarker({ position: contextDesign.point }) });
  } else if (!contextTarget) {
    if (groundMapInspector && canEditProject) {
      contextActions.push({ label: 'Scene Setup', icon: Settings, run: openSceneSetup });
    }
    contextActions.push(
      { label: showGrid ? 'Hide Grid' : 'Show Grid', icon: Grid3X3, run: () => setShowGrid(current => !current) },
      { label: 'Reset View', icon: Crosshair, run: () => zoomToPosition(centerX, centerZ) },
    );
  }

  return (
    <SceneResourceIssues.Provider value={reportResourceIssue}>
    <SceneResourceStatus.Provider value={reportResourceStatus}>
    <SceneHoverTitleContext.Provider value={true}>
    <div
      className={`relative w-full ${placementLabel ? 'cursor-crosshair' : ''}`}
      style={{ height, minHeight: '300px' }}
      data-threed-presentation-phase={scenePresentationPhase}
      data-threed-scene-intro={sceneIntro}
    >
      {sceneContextEnabled && sceneContext && contextTargetAvailable && (
        <SceneContextMenu request={sceneContext} label={String(contextMarker?.name ?? (contextDesign ? 'Design object' : '3D Scene'))}
          actions={contextActions} onClose={() => setSceneContext(null)} />
      )}
      {placementLabel && (
        <div data-scene-hover-obstacle className="pointer-events-none absolute left-3 top-3 z-10 rounded border border-cyan-300/40 bg-black/70 px-3 py-1.5 text-xs text-white shadow-lg backdrop-blur-sm">
          Click the ground to {movingModelName ? 'move' : 'place'} <span className="font-medium">{placementLabel}</span>
          {plantingLevel && <div className="mt-1 flex items-center gap-1.5">
            <span aria-hidden className="size-3 rounded-sm border border-white/60" style={{ backgroundColor: plantingLevel.color }} />
            {plantingLevel.label} &middot; Ground {plantingLevel.height.toFixed(3)} m
          </div>}
        </div>
      )}
      {groundMap.visualMode === 'image' && groundMapAsset && (groundMapAsset.attribution || groundMapAsset.sourceProvider) && (
        <div data-scene-hover-obstacle className="pointer-events-none absolute bottom-2 right-2 z-10 max-w-[50%] rounded bg-black/55 px-2 py-1 text-[9px] text-white/70 backdrop-blur-sm">
          {groundMapAsset.attribution || groundMapAsset.sourceProvider}
        </div>
      )}
      {projectId && <SceneMultimediaBridge subscribe={subscribeSimulationSensors} context={{
        projectId,
        ready: sceneProductionStarted && !physicsFailed,
        busy: !!placementLabel || transforming,
        markers: sceneMarkers,
        layers: activeLayers,
        visibleMarkerIds,
        controlledCharacterId,
        settledCharacters: settledCharacterMarkerIds,
        position: markerId => livePositionsRef.current.get(markerId),
      }} />}
      {sceneProductionStarted && canRunSimulations && onSimulationParticipantsChange && <ProjectSimulationLauncher key={projectId} visible={showSimulations} onVisibleChange={setShowSimulations} saveResults={saveSimulationResults}
        onOpenGrowth={handleMarkerClick}
        subscribeSensors={subscribeSimulationSensors}
        groupActors={groupActors} onGroupPrepare={setGroupActors}
        context={{ projectId, allowed: canRunSimulations, ready: sceneProductionStarted && !physicsFailed,
          busy: !!placementLabel || transforming, controlledCharacterId, target: actionTarget, markers: sceneMarkers,
          layers: activeLayers, visibleMarkerIds, settledCharacters: settledCharacterMarkerIds, groups: sensorGroups?.groups ?? [], sensorMembers,
          position: markerId => livePositionsRef.current.get(markerId), counts: () => sensorCounterStateRef.current.counts }}
        onPrepare={launch => {
          const participants = simulationLaunchParticipants(launch, { projectId, allowed: canRunSimulations,
            ready: sceneProductionStarted && !physicsFailed, busy: !!placementLabel || transforming, markers: sceneMarkers, layers: activeLayers,
            visibleMarkerIds, settledCharacters: settledCharacterMarkerIds, groups: sensorGroups?.groups ?? [], sensorMembers,
            position: markerId => livePositionsRef.current.get(markerId), counts: () => sensorCounterStateRef.current.counts });
          onSimulationParticipantsChange(participants.characterId, participants.target);
        }} />}
          {sceneProductionStarted && showSensors && (
            <PhysicsSensorsPanel sensorsOverlay={sensorsOverlay} visibleCounterGroups={visibleCounterGroups}
              counterGroupName={counterGroupName} counterGroupId={counterGroupId} setup={sensorSetupActions}
              onClearFilter={manualCounterFilter ? () => setCounterMonitor(null) : undefined}
              clearFilterLabel={guideCounterGroup ? 'Back to Guide' : 'All Sensor Groups'}
              sensorCounterState={sensorCounterState} resetSensorCounterState={resetSensorCounterState} onClose={() => setShowSensors(false)} />
          )}

      {/* Scene-owned controls are presented from the shared Project toolbar. */}
      {groundMapInspector?.host && createPortal(sceneSetupControls, groundMapInspector.host)}
      {environmentControlsHost && createPortal(<div data-scene-hover-obstacle className="relative">
        <Button
          type="button"
          onClick={() => {
            const nextOpen = !showControls;
            setShowControls(nextOpen);
            onEnvironmentControlsOpenChange?.(nextOpen);
          }}
          variant={showControls ? 'secondary' : 'outline'}
          size="sm"
          className="h-7 gap-1 px-2 text-xs"
          aria-expanded={showControls}
          title="Scene Controls"
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Scene</span>
          {showControls ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </Button>

        {showControls && scenePostProduction && (
          <div ref={sceneMenuBounds.ref} style={sceneMenuBounds.style} className="threed-workspace-panel threed-toolbar-dropdown-surface absolute right-0 top-full z-[3000] mt-1 w-56 space-y-0.5 overflow-x-hidden overflow-y-auto overscroll-contain rounded-lg border border-foreground/10 p-1.5 pb-2.5 shadow-xl backdrop-blur-sm [scrollbar-width:thin]">
            <div className="text-[10px] text-foreground/60 px-2 py-0.5">Scene</div>
            <fieldset disabled={!canEditProject} className="min-w-0 border-0 p-0 disabled:opacity-60" title={!canEditProject ? "Only the Project owner can change these settings." : undefined}>
            {groundMapInspector ? <Button type="button" variant="ghost" size="sm" className="h-auto w-full justify-start gap-2 px-2 py-1 text-xs font-normal" onClick={openSceneSetup}><Settings aria-hidden="true" className="size-3.5 shrink-0" />Scene Setup</Button> : <details><summary className="flex cursor-pointer items-center gap-2 px-2 py-1 text-xs"><Settings aria-hidden="true" className="size-3.5 shrink-0" />Scene Setup</summary>{sceneSetupControls}</details>}
            </fieldset>
            <hr className="my-1 border-foreground/10" />
            <button type="button" onClick={() => setShowGraphicsUsage(visible => !visible)}
              aria-pressed={showGraphicsUsage}
              className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-foreground/10">
              <Gauge aria-hidden="true" className="size-3.5" />
              {showGraphicsUsage ? 'Hide Graphics Usage' : 'Show Graphics Usage'}
            </button>
            <label className="flex items-center justify-between gap-2 px-2 py-1 text-xs">
              <span>Natural sky (session only)</span>
              <Switch aria-label="Natural sky" disabled={!skyAvailable} checked={naturalSky && skyAvailable} onCheckedChange={setNaturalSky} />
            </label>
            <label className="flex items-center justify-between gap-2 px-2 py-1 text-xs">
              <span>Reduced Graphics</span>
              <Switch checked={reducedGraphics} onCheckedChange={enabled => {
                setReducedGraphics(enabled);
                try {
                  window.localStorage.setItem('threed:reduced-graphics', enabled ? 'on' : 'off');
                } catch {
                  // The current Scene can still use the chosen setting.
                }
              }} />
            </label>
            <button onClick={onAutoRotateToggle} aria-pressed={autoRotate} className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs transition-colors ${autoRotate ? 'bg-foreground/10 text-foreground' : 'text-foreground/70 hover:bg-foreground/10 hover:text-foreground'}`}>
              <RotateCw className={`h-3.5 w-3.5 ${autoRotate ? 'animate-spin [animation-duration:4s]' : ''}`} />
              {autoRotate ? 'Pause Rotation' : 'Auto-Rotate'}
            </button>
            <button onClick={() => setDesignTransparency(!designTransparency)} aria-pressed={designTransparency} className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs text-foreground/70 hover:bg-foreground/10 hover:text-foreground"><Blend aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />{designTransparency ? 'Hide' : 'Show'} Design Transparency</button>
            <label className="block px-2 py-1 text-xs">Transparency {designTransparencyValue}% <input type="range" min="0" max="100" disabled={!designTransparency} value={designTransparencyValue} onChange={e => setDesignTransparencyValue(Number(e.target.value))} /></label>
            <button onClick={() => setShowGrid(!showGrid)} aria-pressed={showGrid} className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs transition-colors ${showGrid ? 'bg-foreground/10 text-foreground' : 'text-foreground/70 hover:bg-foreground/10 hover:text-foreground'}`}>
              <Grid3X3 className="h-3.5 w-3.5" />
              {showGrid ? 'Hide Grid' : 'Show Grid'}
            </button>
            <button type="button" onClick={() => setShowCompass(value => !value)} aria-pressed={showCompass} className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs text-foreground/70 hover:bg-foreground/10 hover:text-foreground">
              <Compass className="h-3.5 w-3.5" />
              {showCompass ? 'Hide Compass' : 'Show Compass'}
            </button>
            <SceneOverlayPositionActions onReset={() => setShowControls(false)} />
            <button onClick={() => setShowGizmoCube(!showGizmoCube)} aria-pressed={showGizmoCube} className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs text-foreground/70 transition-colors hover:bg-foreground/10 hover:text-foreground">
              <Move3D className="h-3.5 w-3.5" />
              {showGizmoCube ? 'Hide Gizmo' : 'Show Gizmo'}
            </button>
            <button onClick={() => { setShowSensors(value => !value); setShowControls(false); }} aria-pressed={showSensors} className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs transition-colors ${showSensors ? 'bg-foreground/10 text-foreground' : 'text-foreground/70 hover:bg-foreground/10 hover:text-foreground'}`}>
              <Target className="h-3.5 w-3.5" />
              {showSensors ? 'Hide Sensors' : 'Show Sensors'}
            </button>
            <button type="button" onClick={() => setShowModelSelectionOutlines(value => !value)} aria-pressed={showModelSelectionOutlines} className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs text-foreground/70 hover:bg-foreground/10 hover:text-foreground">
              <BoxSelect className="h-3.5 w-3.5" />
              {showModelSelectionOutlines ? 'Hide Model Selection Outlines' : 'Show Model Selection Outlines'}
            </button>
            <button
              onClick={() => setPhysicsDebug(!physicsDebug)}
              className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs transition-colors ${physicsDebug ? 'bg-amber-500/20 text-amber-800 dark:text-amber-100' : 'text-foreground/70 hover:bg-foreground/10 hover:text-foreground'}`}
              aria-pressed={physicsDebug}
            >
              <BrickWall className="h-3.5 w-3.5" />
              {physicsDebug ? 'Hide Physics Debug' : 'Show Physics Debug'}
            </button>
            {incidents.length > 0 && (
              <button onClick={() => setShowIncidents(!showIncidents)} aria-pressed={showIncidents} className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs transition-colors ${showIncidents ? 'bg-foreground/10 text-foreground' : 'text-foreground/70 hover:bg-foreground/10 hover:text-foreground'}`}>
                <Siren className="h-3.5 w-3.5" />
                {showIncidents ? 'Hide Incidents' : 'Show Incidents'}
              </button>
            )}
            <div className="border-t border-foreground/10 my-1" />
            <fieldset disabled={!canEditProject} className="min-w-0 border-0 p-0 disabled:opacity-60" title={!canEditProject ? "Only the Project owner can change these settings." : undefined}>
            {/* ✅ Save View button */}
            <button
              onClick={() => setShowPresetDialog(true)}
              className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs text-foreground/70 transition-colors hover:bg-foreground/10 hover:text-foreground"
            >
              <Save className="h-3.5 w-3.5" />
              Save Current View
            </button>
            
            {/* ✅ View presets list */}
            {viewPresets.length > 0 && (
              <SceneViewPresetsMenu
                viewPresets={viewPresets}
                selectedPresetId={selectedPresetId}
                onLoadPreset={loadViewPreset}
                onDeletePreset={deleteViewPreset}
              />
            )}
            {canEditProject && <CapturePresentationView projectId={projectId} getCanvas={() => presentationCanvas.current} />}
            
            </fieldset>
            {/* Layer controls */}
            {availableLayers.length > 0 && (
              <SceneLayersMenu
                availableLayers={availableLayers}
                activeLayers={activeLayers}
                allAvailableLayersVisible={allAvailableLayersVisible}
                availableTypeCounts={availableTypeCounts}
                getMarkerColor={getMarkerColor}
                onToggleAllLayers={() => {
                  if (allAvailableLayersVisible) {
                    setActiveLayers(new Set());
                  } else {
                    setActiveLayers(new Set(availableLayers));
                  }
                }}
                onToggleLayer={(layer) => {
                  const newSet = new Set(activeLayers);
                  if (newSet.has(layer)) {
                    newSet.delete(layer);
                  } else {
                    newSet.add(layer);
                  }
                  setActiveLayers(newSet);
                }}
              />
            )}
          </div>
        )}
      </div>, environmentControlsHost)}

      {/* ✅ Save View Dialog */}
      {showPresetDialog && (
        <SceneViewPresetDialog newPresetName={newPresetName} onNameChange={setNewPresetName} saveCurrentView={saveCurrentView} onClose={() => setShowPresetDialog(false)} />
      )}

      {hoveredSceneMarker && (
        <div ref={hoverTitleRef} style={{ visibility: 'hidden' }} className="pointer-events-none absolute z-50 max-w-[calc(100%_-_2rem)] rounded-md border border-white/15 bg-slate-950/45 px-3 py-1.5 text-sm font-medium text-white shadow-sm [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
          <span className="block truncate">{hoveredSceneMarker.name || hoveredSceneMarker.data?.name || hoveredSceneMarker.data?.modelName || 'Scene Asset'}</span>
        </div>
      )}

      <SceneCompass
        visible={showCompass && !renderFailure && !physicsFailed}
        showGizmoCube={showGizmoCube}
        heading={geographicHeadingDegrees}
        canEditProject={canEditProject}
      >
        <div ref={compassNeedleRef} className="absolute flex h-16 w-16 flex-col items-center justify-start transition-transform duration-75">
          <span className="text-[9px] font-bold leading-none text-red-300">N</span>
          <span className="text-lg leading-4 text-red-300">↑</span>
        </div>
        <div ref={compassXRef} className="absolute flex h-12 w-12 flex-col items-center justify-start text-rose-200 transition-transform duration-75"><span className="text-[9px] font-bold">+X</span><span className="text-sm leading-3">↑</span></div>
        <div ref={compassZRef} className="absolute flex h-10 w-10 flex-col items-center justify-start text-sky-300 transition-transform duration-75"><span className="text-[9px] font-bold">+Z</span><span className="text-sm leading-3">↑</span></div>
        <span className="absolute bottom-0.5 text-[7px] text-white/45">TRUE</span>
      </SceneCompass>

      {/* Tooltip */}
      {/* <div className="absolute bottom-3 right-3 z-10 text-[10px] text-white/40 bg-black/40 px-2 py-1 rounded">
        Left-click: Select • Right-click: Zoom
      </div> */}

      {renderFailure ? (
        <StoppedViewport>
          <div className="mt-3 flex flex-wrap items-center gap-x-3">
            {onOpen2DView && (
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={onOpen2DView}>
                Open 2D View
              </Button>
            )}
            <a href={FIRST_PROJECT_WALKTHROUGH_HREF} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">
              Watch the First Project Walkthrough (opens in a new tab)
            </a>
          </div>
        </StoppedViewport>
      ) : physicsFailed ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/90 p-4">
          <div className="w-80 rounded border border-red-400/40 bg-black p-4 text-center text-white shadow-xl">
            <div className="text-sm font-semibold text-red-300">ThreeD physics stopped</div>
            <div className="mt-1 text-xs text-white/70">
              Rendering stopped after a physics error. Save any available Project edits before reloading the page.
            </div>
          </div>
        </div>
      ) : (
      <div
        className={`relative h-full w-full transition-opacity duration-700 ease-out ${sceneProductionStarted ? 'opacity-100' : 'opacity-0'}`}
        aria-hidden={!sceneProductionStarted}
        onTransitionEnd={(event) => {
          if (
            event.target === event.currentTarget
            && event.propertyName === 'opacity'
            && sceneProductionStarted
          ) {
            setPostProductionSceneKey(presentationKey);
          }
        }}
      >
      <Canvas
        showGraphicsBackend={showGraphicsBackend}
        showGraphicsUsage={showGraphicsUsage}
        renderGraphicsUsage={metrics => (
          <GraphicsUsagePanel onClose={() => setShowGraphicsUsage(false)}>{metrics}</GraphicsUsagePanel>
        )}
        dpr={reducedGraphics ? 0.75 : undefined}
        onWheel={() => {
          if (cameraMode === 'follow') {
            onCameraModeChange?.('stationary');
          }
        }}
        onCreated={(state) => {
          presentationCanvas.current = state.gl.domElement;
          state.gl.domElement.dataset.projectScene = '';
          stopCanvasFrameLoopRef.current = () => state.setFrameloop('never');
        }}
        camera={{
          position: initialCamera.position,
          fov: DEFAULT_SCENE_CAMERA_FOV,
          far: maxOrbitDistance * 4,
        }}
        renderer={{
          antialias: true,
          alpha: false,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: sceneExposure,
          shadows: { type: THREE.PCFShadowMap },
        }}
      >
        <SceneContextPointer enabled={sceneContextEnabled}
          keyboardTarget={keyboardMarker ? { kind: 'marker', id: String(keyboardMarker.id) } : null}
          onOpen={request => {
            setHoveredSceneMarkerIdentity(null);
            setSceneContext(request);
          }} />
        {projectId && renderedArchitecture && <DesignSceneObjects
          sky={sky} reflections={visualValue('reflections')}
          relief={environmentPreset.lightingPreset === null ? visualValue('relief') : undefined}
          masonryLevelId={masonryLevelId || undefined} transparencyValue={designTransparencyValue} transparent={designTransparency} document={renderedArchitecture} projectId={projectId} metersPerSceneUnit={metersPerSceneUnit} selected={selectedArchitectureId} onSelect={onArchitectureSelect} visibleLevelId={architectureLevelId} showRoofs={architectureShowRoofs && interiorView === 'off'} visible={activeLayers.has('designs')} />}
        <SceneGrassRoughness.Provider value={visualValue('roughness')}>
        <SceneHoverTitlePosition markerId={hoveredSceneMarker ? String(hoveredSceneMarker.id) : undefined} point={hoveredSceneMarkerIdentity?.point} labelRef={hoverTitleRef} />
        <Suspense fallback={null}>
          {sky ? <primitive object={sky} attach="background" /> : <SceneBackdrop preset={environmentPreset} intensity={visualValue('reflections')} />}
          <SceneFrameReadyNotifier
            key={presentationKey}
            onReady={() => setPaintedPresentationKey(presentationKey)}
          />
        </Suspense>
        <SceneLighting
          preset={environmentPreset}
          sunlight={sunlight}
          ambient={visualValue('ambient')}
          settings={visualSettings}
          sun={visualValue('sun')}
          shadows={reducedGraphics ? 0 : visualValue('shadow')}
          layout={shadowLayout}
          centerX={centerX}
          centerZ={centerZ}
        />
        <SceneCamera
          controlsRef={controlsRef}
          maxDistance={maxOrbitDistance}
          autoRotate={autoRotate && !transforming}
          target={initialCamera.target}
          onChange={updateGeographicCompass}
          onReady={() => {
            setControlsReady(true);
            updateGeographicCompass();
          }}
        />
        {transforming && <SceneTransformGizmo key={transform!.session!.objectKey} />}

        {/* v0.16.2-alpha: Camera controller — follows controlled ecctrl character
            Uses user-selected cameraMode from DetailsCard, falls back to DB movementPattern */}
        {controlledCharacterId != null && (() => {
          const controlledMarker = visibleMarkers.find((m) => m.data?.id === controlledCharacterId);
          const pattern = controlledMarker?.data?.movementPattern;
          const validModes: CameraViewMode[] = ['follow', 'topdown', 'firstperson', 'orbit', 'stationary'];
          // Priority: user-selected cameraMode > DB movementPattern > default 'follow'
          const mode: CameraViewMode = (cameraMode && validModes.includes(cameraMode))
            ? cameraMode
            : validModes.includes(pattern as CameraViewMode)
              ? pattern as CameraViewMode
              : 'follow';
          return (
            <CameraController
              controlsRef={controlsRef}
              cameraFollowRef={cameraFollowRef}
              mode={mode}
              enabled={!transforming}
            />
          );
        })()}

        {/* ORBIT CONTROLS GIZMO HELPER */}
        {controlsReady && showGizmoCube && (
          <GizmoHelper
            alignment='bottom-right'
            margin={[54, 54]}
          >
            <group scale={0.7}>
              <GizmoViewcube onClick={(event) => {
                event.stopPropagation();
                const controls = controlsRef.current;
                if (!controls) return null;
                const direction = event.object.position.lengthSq() > 0
                  ? event.object.position.clone().normalize()
                  : event.face?.normal.clone();
                if (!direction) return null;
                const distance = controls.object.position.distanceTo(controls.target);
                controls.object.position.copy(controls.target).addScaledVector(direction, distance);
                controls.object.up.set(0, 1, 0);
                controls.object.lookAt(controls.target);
                controls.update();
                return null;
              }} />
            </group>
            <group
              scale={1.4}
              position={[-24, -24, -24]}
            >
              <GizmoViewport
                labelColor='white'
                axisHeadScale={0.5}
                hideNegativeAxes
              />
            </group>
          </GizmoHelper>
        )}

        {/* ✅ v0.15.3: Keyboard shortcuts for camera navigation */}
        <SceneKeyboardControls
          onEscape={() => { if (transforming) { transform?.cancel(); return; } clearDetails(); setIsAnimating(false); setFocusTarget(null); }}
          onResetView={() => { if (!transforming) zoomToPosition(centerX, centerZ); }}
          onToggleGrid={() => setShowGrid(!showGrid)}
          onFocusSelected={() => { if (!transforming && selectedDetails?.position) focusOnMarker(selectedDetails); }}
          hasSelected={!!selectedDetails}
        />

        <SceneModelDropTarget
          active={Boolean(placementModel)}
          expectedModelId={placementModel?.id ?? null}
          size={groundSize}
          centerX={groundCenterX}
          centerZ={groundCenterZ}
          onDrop={onModelPlacement}
          terrain={terrain}
          metersPerSceneUnit={metersPerSceneUnit}
        />

        <SceneSensorVisibility.Provider value={sensorVisibility}>
        <Physics
          gravity={[0, -9.81, 0]}
          debug={physicsDebug}
          paused={transforming}
        >
          <SoccerBallCenterReader source={ballCenters} />
          <SensorOccupancySync stateRef={sensorCounterStateRef} onSeparated={clearSeparatedSensorOccupancy} />
          {terrain && <ProjectTerrainGround
            sky={sky}
            surface={terrain}
            detailed={environmentPreset.lightingPreset === null && !reducedGraphics}
            architecture={activeLayers.has('designs') && !designTransparency ? renderedArchitecture : undefined}
            visibleLevelId={architectureLevelId}
            shadowStrength={visualValue('shadow')}
            lighting={terrainLighting}
            metersPerSceneUnit={metersPerSceneUnit}
            groundSize={groundSize}
            centerX={groundCenterX}
            centerZ={groundCenterZ}
            onHover={position => { if (placementLabel) setPlacementPreviewPosition(position); }}
            onLeave={() => setPlacementPreviewPosition(null)}
            onClick={position => {
              if (!placementLabel) return;
              const place = placementPhysicsSensor ? onPhysicsSensorPlacement : movingModelName ? onModelReposition : placementCharacterName ? onCharacterPlacement : placementFarmBotName ? onFarmBotPlacement : placementPlantingName ? onPlantingPlacement : placementBedName ? onBedPlacement : onModelPlacement;
              place?.(position);
            }}
          />}
          {projectId && architecture && <DesignScenePhysics document={architecture} projectId={projectId} metersPerSceneUnit={metersPerSceneUnit} />}
          {/* Physics Debug renders the active Rapier colliders as well as
              each owner's focused Sensor and Environment guides. */}
          {!terrain && hasMatchingGroundMapImage && groundMapAsset && <RigidBody
            type="fixed" colliders={false}
            position={[groundMap.centerX, groundMap.height, groundMap.centerZ]}
            rotation={[0, groundMap.rotationY * Math.PI / 180, 0]}
          >
            <CuboidCollider args={[groundMap.width / 2, 0.1, groundMap.length / 2]} position={[0, -0.1, 0]} />
            <group onPointerMove={event => { if (placementLabel) setPlacementPreviewPosition({ x: event.point.x, y: event.point.y, z: event.point.z }); }}
              onPointerLeave={() => setPlacementPreviewPosition(null)}
              onClick={event => {
                if (!placementLabel) return;
                event.stopPropagation();
                const place = placementPhysicsSensor ? onPhysicsSensorPlacement : movingModelName ? onModelReposition : placementCharacterName ? onCharacterPlacement : placementFarmBotName ? onFarmBotPlacement : placementPlantingName ? onPlantingPlacement : placementBedName ? onBedPlacement : onModelPlacement;
                place?.({ x: event.point.x, y: event.point.y, z: event.point.z });
              }}>
              <Suspense fallback={<mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[groundMap.width, groundMap.length]} /><meshStandardMaterial color="#334155" /></mesh>}>
                <GroundMapImagePlane asset={groundMapAsset} transform={groundMap} />
              </Suspense>
            </group>
          </RigidBody>}
          {!terrain && !hasMatchingGroundMapImage && <RigidBody type="fixed" colliders={false}
            position={extraGround.enabled ? [centerX, extraGround.height, centerZ] : [groundCenterX, -0.1, groundCenterZ]}>
            <CuboidCollider args={[side / 2, 0.1, side / 2]} position={[0, -0.1, 0]} />
            <InteractiveGround
              tileSize={visualValue('grassScale') / metersPerSceneUnit}
              roughness={visualValue('roughness')}
              size={side}
              placementActive={Boolean(placementLabel)}
              onPlacementHover={setPlacementPreviewPosition}
              onPlacementLeave={() => setPlacementPreviewPosition(null)}
              onPlacementClick={placementPhysicsSensor
                ? onPhysicsSensorPlacement
                : movingModelName
                ? onModelReposition
                : placementCharacterName
                ? onCharacterPlacement
                : placementFarmBotName
                  ? onFarmBotPlacement
                : placementPlantingName
                  ? onPlantingPlacement
                  : placementBedName
                    ? onBedPlacement
                    : onModelPlacement}
              showVisualGround={effectiveGroundVisualMode === 'procedural'}
              surface={groundMap.surface}
            />
          </RigidBody>}

          {placementLabel && placementPreviewPosition && (
            <group position={[
              placementPreviewPosition.x,
              placementPreviewPosition.y + (placementPhysicsSensor?.height ?? 0.5) / 2,
              placementPreviewPosition.z,
            ]} rotation={[0, (placementPhysicsSensor?.rotationY ?? 0) * Math.PI / 180, 0]}>
              {placementPhysicsSensor ? <SensorBoxOutline
                name="threed-sensor-placement-outline"
                scale={[placementPhysicsSensor.width, placementPhysicsSensor.height, placementPhysicsSensor.depth]}
              /> : <mesh raycast={() => null}>
                <boxGeometry args={[0.5, 0.5, 0.5]} />
                <meshBasicMaterial color="#22d3ee" wireframe transparent opacity={0.9} depthTest={false} />
              </mesh>}
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -(placementPhysicsSensor?.height ?? 0.5) / 2 + 0.01, 0]} raycast={() => null}>
                <ringGeometry args={[0.45, 0.6, 32]} />
                <meshBasicMaterial color="#22d3ee" transparent opacity={0.8} side={THREE.DoubleSide} />
              </mesh>
              {placementPhysicsSensor && <>
                <group position={[0, 0, placementPhysicsSensor.depth / 2 + 0.28]} raycast={() => null}>
                  <mesh rotation={[Math.PI / 2, 0, 0]}>
                    <coneGeometry args={[0.14, 0.38, 8]} />
                    <meshBasicMaterial color="#fbbf24" transparent opacity={0.95} depthTest={false} />
                  </mesh>
                </group>
                <Html position={[0, placementPhysicsSensor.height / 2 + 0.32, 0]} center distanceFactor={12}>
                  <div className="pointer-events-none whitespace-nowrap rounded border border-amber-300/40 bg-slate-950/90 px-2 py-1 text-[10px] font-medium text-amber-100 shadow">
                    Y rotation {Math.round(placementPhysicsSensor.rotationY)}°
                  </div>
                </Html>
              </>}
            </group>
          )}

          {showGrid && (
            <Grid
              args={[groundSize, Math.floor(groundSize / 0.5)]}
              position={[centerX, -0.05, centerZ]}
              cellColor="#4a7c43"
              sectionColor="#3a6a34"
              fadeDistance={groundSize * 1.2}
              fadeStrength={0.8}
              cellSize={0.5}
              sectionSize={2.5}
            />
          )}

          {/* Camera focus animation */}
          {focusTarget && !transforming && (
            <CameraFocusAnimation 
              target={focusTarget}
              controlsRef={controlsRef}
              onComplete={handleFocusComplete}
            />
          )}

          {/* Focus glow indicator */}
          {focusTarget && (
            <mesh position={[Number(focusTarget.x) || 0, (Number(focusTarget.y) || 0) + 0.5, Number(focusTarget.z) || 0]}>
              <ringGeometry args={[0.8, 1.2, 32]} />
              <meshBasicMaterial color="#FFD700" transparent opacity={0.4} side={THREE.DoubleSide} />
            </mesh>
          )}

          {visibleIncidents.map((incident, idx) => (
            <IncidentMarker3D
              key={`incident_${idx}_${(incident as any).key || incident.id || ''}`}
              incident={incident}
              onClick={() => handleIncidentClick(incident)}
              isSelected={(selectedIncident as any)?.key === (incident as any).key}
            />
          ))}

          {sceneMarkers.filter((marker) => {
            if (sceneEnvironmentReady) return true;
            const layerType = normalizeSceneLayerType(marker.type);
            if (layerType === 'characters') return false;
            return layerType !== 'models' || !isProjectModelMovableBall(marker.metadata);
          }).map((marker, idx) => {
            const markerMatchesPresentationFilter = visibleMarkerIds?.has(String(marker.id)) ?? true;
            return (
              <group
                key={`threed-marker-${marker.id ?? `${marker.type}-${idx}`}`}
                name={`threed-marker-${marker.id}`}
                userData={{
                  sceneContextMarkerId: String(marker.id),
                  shadowLayoutAnchor: normalizeSceneLayerType(marker.type) === 'characters' || isProjectModelMovableBall(marker.metadata)
                    ? [Number(marker.position.x) || 0, Math.max(0, Number(marker.position.y) || 0), Number(marker.position.z) || 0]
                    : undefined,
                }}
                onPointerOver={(event) => {
                  if (!markerMatchesPresentationFilter
                    || !activeLayers.has(normalizeSceneLayerType(marker.type))
                    || isProjectModelEnvironment(marker.metadata)) return;
                  setHoveredSceneMarkerIdentity(current => current && current.projectId === projectId && current.markerId === String(marker.id) ? current : { projectId, markerId: String(marker.id), point: [event.point.x, event.point.y, event.point.z] });
                }}
                onPointerOut={() => setHoveredSceneMarkerIdentity((current) =>
                  current?.markerId === String(marker.id) ? null : current)}
                visible={markerMatchesPresentationFilter && activeLayers.has(normalizeSceneLayerType(marker.type))}
              >
                <ThreeDMarkerComponent
                  marker={marker}
                  growthCue={growthPreview?.markerId === marker.id && growthPreview?.modelId === (marker.data?.model?.id ?? null)
                    ? growthPreview?.cue : undefined}
                  growthStagePreview={growthPreview && growthPreview.markerId === marker.id
                    && growthPreview.modelId === (marker.data?.model?.id ?? null) ? growthPreview.stage : undefined}
                  terrain={terrain}
                  metersPerSceneUnit={metersPerSceneUnit}
                  onClick={handleMarkerClick}
                  isSelected={selectedMarker?.id === marker.id && selectedMarker?.type === marker.type}
                  showModelSelectionOutline={showModelSelectionOutlines && !selectedSensorId}
                  isLayerEnabled={activeLayers.has(normalizeSceneLayerType(marker.type))}
                  placementActive={Boolean(placementLabel)}
                  onPlacementHover={setPlacementPreviewPosition}
                  onPlacementClick={placementPhysicsSensor
                    ? onPhysicsSensorPlacement
                    : movingModelName
                    ? onModelReposition
                    : placementCharacterName
                    ? onCharacterPlacement
                    : placementFarmBotName
                      ? onFarmBotPlacement
                    : placementPlantingName
                      ? onPlantingPlacement
                      : placementBedName
                        ? onBedPlacement
                        : onModelPlacement}
                  isActionTarget={
                    actionTarget != null &&
                    isMatchingThreeDActionTarget(actionTarget, {
                      markerType: String(marker.type ?? ''),
                      assetId: Number(marker.data?.id),
                      markerId: String(marker.id),
                    })
                  }
                  actionTarget={actionTarget}
                  soccerBallTargeted={soccerBallTargeted}
                  controlledCharacterId={groupActors.length ? null : controlledCharacterId}
                  scenarioActor={groupActors.find(actor => actor.markerId === String(marker.id))}
                  canStartScenarioKick={canStartScenarioKick}
                  groupBallTarget={groupActors.some(actor => actor.target.markerId === String(marker.id))}
                  characterLayerEnabled={activeLayers.has('characters')}
                  soccerKickActorPosition={getSoccerKickActorPosition}
                  onControlChange={storeLivePosition}
                  cameraFollowRef={cameraFollowRef}
                  livePositionsRef={livePositionsRef}
                  physicsDebug={physicsDebug}
                  onModelRuntimeSettled={handleModelRuntimeSettled}
                  onModelPlanImage={onModelPlanImage}
                  onCharacterRuntimeSettled={handleCharacterRuntimeSettled}
                  characterSpawnPositions={characterSpawnPositions}
                  projectId={projectId}
                  onSensorPhysicsEvent={handleSensorPhysicsEvent}
                />
              </group>
            );
          })}
        </Physics>
        </SceneSensorVisibility.Provider>

        </SceneGrassRoughness.Provider>
      </Canvas>
      </div>
      )}

      <SceneResourceFeedback physicsFailed={physicsFailed || Boolean(renderFailure)} warningsDismissed={warningsDismissed} resourceFailed={resourceFailed} visibleResourceIssues={visibleResourceIssues} onDismissWarnings={() => setWarningsDismissed(true)} scenePostProduction={scenePostProduction} sceneLoadingProgress={sceneLoadingProgress} sceneLoadingLabel={sceneLoadingLabel} sceneProductionStarted={sceneProductionStarted} resourcesPending={resourcesPending} />
    </div>
    </SceneHoverTitleContext.Provider>
    </SceneResourceStatus.Provider>
    </SceneResourceIssues.Provider>
  );
}
