// components/map/UnifiedMapView.tsx
'use client';
import type { GrowthPreview } from '@/libraries/services/threed/simulations/plant-growth';
import { isProjectModelCanvasLocked } from '@/libraries/services/threed/models/project-model-instance-core';
import type { ModelPlanImage } from '@/libraries/services/threed/models/model-plan-image';
import type { SoccerBallCenterSource } from '@/libraries/services/threed/physics/soccer-kick-core';
import type { StarterGroundMapRequest } from '@/libraries/services/threed/ground-maps/project-ground-map-core';
import type { ProjectTerrainSurface, TerrainElevationColors } from '@/libraries/services/threed/terrains/terrain-core';

import { entityPoints } from '@/libraries/services/threed/design/object-properties';
import { stairFootprint, type PlanPoint, type DesignDocument } from '@/libraries/services/threed/design/document';
import type { ArchitectureMapLine } from '@/components/map/LeafletMap';
import type { PhysicsSensorSetupActions } from './panels/PhysicsSensorsPanel';
import type { ScenarioStartRequest, SensorGroupMonitorRequest } from '@/libraries/services/threed/scenario-core';
import type { SceneResourceIssue } from '@/components/threed/shared/SceneResourceStatus';
import type { SceneMarkerContextActions } from '@/components/map/panels/SceneContextMenu';
import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { AlertTriangle } from 'lucide-react';
import { UnifiedMapData, MapViewMode, MapLayerConfig, TrafficIncident, RuntimeMarker, ThreeDActionTarget, type ThreeDCharacterFocusRequest } from '@/libraries/types/map';
import { LeafletMap } from '@/components/map/LeafletMap';
import {
  geographicPositionToProjectLocalPosition,
  mapPositionToProjectPlanPosition,
  projectLocalPositionToGeographicPosition,
  projectPlanPositionToMapPosition,
  type ThreeDGeographicOrigin,
} from '@/libraries/services/threed/markers/map-coordinate-core';
import {
  buildThreeDRuntimeMarkerResult,
  createThreeDRuntimeMarkerRegistrations,
} from '@/libraries/services/threed/markers/runtime-marker-builder';
import { ThreeDRuntimeMarkerRegistry } from '@/libraries/services/threed/markers/runtime-marker-core';
import { modelMarkerSnapshotData } from '@/libraries/services/threed/models/model-snapshot-assets';
import type { ProjectThreeDMarkerSnapshotInput } from '@/libraries/services/threed/markers/project-marker-snapshot-core';
import type { ThreeDModelLibraryItem } from '@/libraries/types/threed';
import type {
  ProjectMapViewState,
  ProjectThreeDViewState,
  ThreeDProjectViewState,
} from '@/libraries/services/threed/markers/project-view-state-core';
import { ThreeDProjectLoadingPresentation } from '@/components/map/presentation/ThreeDProjectLoadingPresentation';

export type ProjectThreeDMarkerSnapshotProvider = () => ProjectThreeDMarkerSnapshotInput[];
import type { ProjectTourFrameRequest, ProjectTourSceneReadiness } from '@/libraries/services/project/project-tour-core';

export type ProjectThreeDViewStateProvider = () => ProjectThreeDViewState;
export type ProjectMapViewStateProvider = () => ProjectMapViewState;
export type ThreeDRuntimeMarkerPositionResolver = (
  moduleType: string,
  assetId: number,
) => { x: number; y: number; z: number } | null;

// ✅ Dynamically import ThreeD Scene (3D) to avoid SSR issues
const ThreeDScene = dynamic(
  () => import('@/components/map/ThreeDScene').then((mod) => mod.ThreeDScene),
  {
    ssr: false,
    loading: () => (
      <ThreeDProjectLoadingPresentation
        progress={30}
        label="Loading ThreeD Scene runtime…"
        className="h-full"
      />
    ),
  }
);

interface UnifiedMapViewProps {
  terrain?: ProjectTerrainSurface | null;
  terrainColors?: TerrainElevationColors;
  architectureFrameRequest?: { id: string; sequence: number } | null;
  onModelPlanImage?: (projectId: number, markerId: string, image: ModelPlanImage | null) => void;
  canEditProject?: boolean;
  measurementUnits?: 'imperial' | 'metric';
  onMeasurementUnitsChange?: (units: 'imperial' | 'metric') => void;
  architecture?: DesignDocument;
  metersPerSceneUnit?: number;
  selectedArchitectureId?: string | null;
  onArchitectureSelect?: (id: string | null) => void;
  architectureLevelId?: string | string[];
  architectureShowRoofs?: boolean;

  /** Active Project identity; changing it starts a separate marker collection. */
  projectId?: number | null;
  supportSessionId?: string;
  /** Shared Project-session registry; required when 2D and 3D mount separately. */
  runtimeMarkerRegistry?: ThreeDRuntimeMarkerRegistry;
  ballCenterSource?: SoccerBallCenterSource;
  data: UnifiedMapData;
  layers: MapLayerConfig;
  viewMode: MapViewMode;
  onIncidentSelect?: (incident: TrafficIncident | null) => void;
  onMarkerSelect?: (marker: RuntimeMarker | null) => void;
  onOpenDesignDetailsCard?: (id: string) => void;
  getSceneMarkerContextActions?: (marker: RuntimeMarker) => SceneMarkerContextActions;
  sceneContextBlocked?: boolean;
  onFocusMarker?: (marker: RuntimeMarker) => void;
  selectedIncident?: TrafficIncident | null;
  selectedMarker?: RuntimeMarker | null;
  height?: string;
  gpsCenter?: { lat: number; lng: number };
  /** Project-owned WGS84 anchor used by both the ThreeD Scene and Leaflet. */
  geographicOrigin?: ThreeDGeographicOrigin | null;
  visibleAssetTypes?: Set<string>;
  /** ID of the ecctrl character currently being controlled */
  controlledCharacterId?: number | null;
  /** Called when an ecctrl character's control state changes */
  onControlChange?: (markerId: string, pos: { x: number; y: number; z: number }, characterId?: number) => void;
  /** Camera mode override (selected by user in DetailsCard) */
  cameraMode?: string;
  /** Reports a user-driven ThreeD camera mode change. */
  onCameraModeChange?: (mode: string) => void;
  /** v0.16.2-beta: increments to request a manual "zoom + center" on the selected marker */
  focusRequest?: number;
  starterGroundMapRequest?: StarterGroundMapRequest;
  characterFocusRequest?: ThreeDCharacterFocusRequest | null;
  /** Increments to focus an explicit Scene coordinate without changing marker selection. */
  sensorFocusRequest?: number;
  sensorFocusPosition?: { x: number; y: number; z: number } | null;
  /** Persistent client-side target for ThreeD character actions. */
  actionTarget?: ThreeDActionTarget | null;
  /** Increments to request camera focus on the current action target. */
  actionTargetFocusRequest?: number;
  /** Registers an on-demand provider for an explicit ThreeD Project save. */
  onProjectMarkerSnapshotProviderChange?: (
    provider: ProjectThreeDMarkerSnapshotProvider | null,
  ) => void;
  projectAppearance?: import('@/libraries/services/threed/markers/project-view-state-core').ProjectSetup['threeD'];
  initialProjectViewState?: ThreeDProjectViewState | null;
  onProjectThreeDViewStateProviderChange?: (
    provider: ProjectThreeDViewStateProvider | null,
  ) => void;
  onProjectMapViewStateProviderChange?: (
    provider: ProjectMapViewStateProvider | null,
  ) => void;
  /** Registers an on-demand reader for a marker's current registry position. */
  onRuntimeMarkerPositionResolverChange?: (
    resolver: ThreeDRuntimeMarkerPositionResolver | null,
  ) => void;
  /** Library model currently awaiting a ground placement click. */
  placementModel?: ThreeDModelLibraryItem | null;
  /** Receives the selected ThreeD ground coordinate. */
  onModelPlacement?: (position: { x: number; y: number; z: number }) => void;
  /** Persists an existing Project Model at a new Project-plan position. */
  onModelMove?: (
    instanceId: number,
    position: { x: number; y: number; z: number },
  ) => Promise<boolean>;
  /** Existing Project Model currently awaiting a new ThreeD ground position. */
  movingModelName?: string | null;
  /** Persists the selected ThreeD replacement position. */
  onModelReposition?: (position: { x: number; y: number; z: number }) => void;
  /** Character Library item currently awaiting a ground placement click. */
  placementCharacterName?: string | null;
  /** Receives the selected ThreeD ground coordinate for a Character. */
  onCharacterPlacement?: (position: { x: number; y: number; z: number }) => void;
  /** Existing FarmBot currently awaiting a Project Scene placement click. */
  placementFarmBotName?: string | null;
  /** Receives the selected ThreeD ground coordinate for a FarmBot. */
  onFarmBotPlacement?: (position: { x: number; y: number; z: number }) => void;
  /** New Bed currently awaiting a ground placement click. */
  placementBedName?: string | null;
  /** Receives the selected ThreeD ground coordinate for a new Bed. */
  onBedPlacement?: (position: { x: number; y: number; z: number }) => void;
  /** New Planting currently awaiting a ground placement click. */
  placementPlantingName?: string | null;
  growthPreview?: GrowthPreview | null;
  /** Receives the selected ThreeD ground coordinate for a new Planting. */
  onPlantingPlacement?: (position: { x: number; y: number; z: number }) => void;
  /** Physics Sensor Cuboid currently awaiting a Scene surface click. */
  selectedSensorId?: string | null;
  placementPhysicsSensor?: { name: string; width: number; height: number; depth: number; rotationY: number } | null;
  /** Receives the selected Scene coordinate for the Sensor Cuboid base. */
  onPhysicsSensorPlacement?: (position: { x: number; y: number; z: number }) => void;
  /** Removes only a rejected saved Project marker row after user confirmation. */
  onRejectedProjectMarkerDelete?: (recordId: number) => Promise<void>;
  /** Restores a rejected Character snapshot to its source Character position. */
  onRejectedCharacterMarkerRepair?: (recordId: number) => Promise<void>;
  /** Reports that the ThreeD loader and Scene introduction have completed. */
  onThreeDPresentationComplete?: () => void;
  onOpen2DView?: () => void;
  tourFrameRequest?: ProjectTourFrameRequest | null;
  onTourSceneReadiness?: (projectId: number, readiness: ProjectTourSceneReadiness) => void;
  onResourceIssuesChange?: (projectId: number | undefined, issues: SceneResourceIssue[]) => void;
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
  onEnvironmentControlsOpenChange?: (open: boolean) => void;
  onOpenEnvironmentDetails?: () => void;
  hasProjectEnvironment?: boolean;
  environmentModelName?: string;
  onOpenTerrainDetails?: () => void;
}

function isTrafficIncident(m: RuntimeMarker | TrafficIncident): m is TrafficIncident {
  return 'source' in m;
}

function shallowEqualRecord(
  left: Record<string, unknown> | null | undefined,
  right: Record<string, unknown> | null | undefined,
  ignoredKeys: ReadonlySet<string> = new Set(),
): boolean {
  const leftRecord = left ?? {};
  const rightRecord = right ?? {};
  const leftKeys = Object.keys(leftRecord).filter((key) => !ignoredKeys.has(key));
  const rightKeys = Object.keys(rightRecord).filter((key) => !ignoredKeys.has(key));
  return leftKeys.length === rightKeys.length
    && leftKeys.every((key) => Object.prototype.hasOwnProperty.call(rightRecord, key)
      && Object.is(leftRecord[key], rightRecord[key]));
}

const GENERATED_METADATA_KEYS = new Set(['generatedAt']);

function isSameRuntimeMarker(left: RuntimeMarker, right: RuntimeMarker): boolean {
  return left.id === right.id
    && left.name === right.name
    && left.type === right.type
    && left.position.x === right.position.x
    && left.position.y === right.position.y
    && left.position.z === right.position.z
    && left.color === right.color
    && left.icon === right.icon
    && left.label === right.label
    && left.isVisible === right.isVisible
    && left.isActive === right.isActive
    && shallowEqualRecord(left.data, right.data)
    && shallowEqualRecord(left.metadata, right.metadata, GENERATED_METADATA_KEYS);
}

export function UnifiedMapView({
  terrain = null,
  terrainColors,
  canEditProject = true,
  measurementUnits = 'imperial', onMeasurementUnitsChange, onModelPlanImage, architectureFrameRequest, architecture, metersPerSceneUnit = 0.3048, selectedArchitectureId, onArchitectureSelect, architectureLevelId, architectureShowRoofs = true,

  projectId,
  supportSessionId,
  runtimeMarkerRegistry,
  ballCenterSource,
  data,
  layers,
  viewMode,
  onIncidentSelect,
  onMarkerSelect,
  onOpenDesignDetailsCard,
  getSceneMarkerContextActions,
  sceneContextBlocked,
  onFocusMarker,
  selectedIncident,
  selectedMarker,
  height = '100%',
  gpsCenter = { lat: 39.514719, lng: -123.760382 },
  geographicOrigin = null,
  visibleAssetTypes,
  controlledCharacterId,
  onControlChange,
  cameraMode,
  onCameraModeChange,
  focusRequest = 0,
  characterFocusRequest,
  starterGroundMapRequest,
  sensorFocusRequest = 0,
  sensorFocusPosition = null,
  actionTarget,
  actionTargetFocusRequest = 0,
  onProjectMarkerSnapshotProviderChange,
  initialProjectViewState,
  projectAppearance,
  onProjectThreeDViewStateProviderChange,
  onProjectMapViewStateProviderChange,
  onRuntimeMarkerPositionResolverChange,
  placementModel,
  onModelPlacement,
  onModelMove,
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
  onRejectedProjectMarkerDelete,
  onRejectedCharacterMarkerRepair,
  onThreeDPresentationComplete,
  onOpen2DView,
  tourFrameRequest,
  onTourSceneReadiness,
  onResourceIssuesChange,
  environmentControlsCloseRequest,
  scenarioStartRequest,
  sensorGroupMonitorRequest,
  sensorSetupActions,
  canRunSimulations = false,
  saveSimulationResults = false,
  onSimulationParticipantsChange,
  scenarioOverlayLeftOffsetRem,
  scenarioOverlaysObscured,
  scenarioInstructionDimmed,
  onEnvironmentControlsOpenChange,
  onOpenEnvironmentDetails,
  hasProjectEnvironment,
  environmentModelName,
  onOpenTerrainDetails,
}: UnifiedMapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedMarkerRef = useRef<RuntimeMarker | null | undefined>(selectedMarker);
  selectedMarkerRef.current = selectedMarker;
  const stableMarkersRef = useRef<Map<string, RuntimeMarker>>(new Map());
  const markerProjectIdRef = useRef<number | null | undefined>(projectId);
  const ownsRuntimeMarkerRegistryRef = useRef(!runtimeMarkerRegistry);
  const runtimeMarkerRegistryRef = useRef<ThreeDRuntimeMarkerRegistry | null>(null);
  if (!runtimeMarkerRegistryRef.current) {
    runtimeMarkerRegistryRef.current = runtimeMarkerRegistry ?? new ThreeDRuntimeMarkerRegistry();
  }
  const [autoRotate, setAutoRotate] = useState(false);
  const [runtimePositionRevision, setRuntimePositionRevision] = useState(0);
  const lastMapRuntimeRevisionAtRef = useRef(0);
  const pendingMapRuntimeRevisionTimerRef = useRef<number | null>(null);
  const [deletingRejectedMarkerId, setDeletingRejectedMarkerId] = useState<number | null>(null);
  const [repairingRejectedMarkerId, setRepairingRejectedMarkerId] = useState<number | null>(null);

  const markerBuildResult = useMemo(
    () => buildThreeDRuntimeMarkerResult(data.threed.raw),
    [data.threed.raw],
  );
  const recoveredMarkerCount = markerBuildResult.issues.filter(
    (issue) => issue.outcome === 'recovered',
  ).length;
  const reviewMarkerCount = markerBuildResult.issues.filter(issue => issue.outcome === 'review').length;
  const skippedMarkerCount = markerBuildResult.issues.length - recoveredMarkerCount - reviewMarkerCount;

  const runtimeMarkers = useMemo(() => {
    if (markerProjectIdRef.current !== projectId) {
      stableMarkersRef.current.clear();
      runtimeMarkerRegistryRef.current?.clear();
      markerProjectIdRef.current = projectId;
    }

    const previous = stableMarkersRef.current;
    const next = new Map<string, RuntimeMarker>();
    const markers = markerBuildResult.markers.map((marker) => {
      const existing = previous.get(marker.id);
      const stableMarker = existing && isSameRuntimeMarker(existing, marker)
        ? existing
        : marker;
      next.set(marker.id, stableMarker);
      return stableMarker;
    });
    stableMarkersRef.current = next;
    return markers;
  }, [markerBuildResult.markers, projectId]);

  // Keep the complete Project-scoped marker set in the registry. Layer and UI
  // filters below remain presentation-only and do not remove marker identity.
  useEffect(() => {
    const registry = runtimeMarkerRegistryRef.current;
    if (!registry) return;
    try {
      registry.replaceAssetMarkers(
        createThreeDRuntimeMarkerRegistrations(runtimeMarkers),
      );
    } catch (error) {
      registry.clear();
      console.error('Failed to synchronize ThreeD Runtime Marker registry', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
    }
  }, [runtimeMarkers]);

  useEffect(() => () => {
    if (ownsRuntimeMarkerRegistryRef.current) {
      runtimeMarkerRegistryRef.current?.clear();
    }
    if (pendingMapRuntimeRevisionTimerRef.current !== null) {
      window.clearTimeout(pendingMapRuntimeRevisionTimerRef.current);
      pendingMapRuntimeRevisionTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const registry = runtimeMarkerRegistryRef.current;
    if (!registry || viewMode === '3d') return;
    return registry.subscribe(() => {
      const now = Date.now();
      const elapsed = now - lastMapRuntimeRevisionAtRef.current;
      const publishRevision = () => {
        pendingMapRuntimeRevisionTimerRef.current = null;
        lastMapRuntimeRevisionAtRef.current = Date.now();
        setRuntimePositionRevision((current) => current + 1);
      };
      if (elapsed >= 250) {
        if (pendingMapRuntimeRevisionTimerRef.current !== null) {
          window.clearTimeout(pendingMapRuntimeRevisionTimerRef.current);
        }
        publishRevision();
        return;
      }
      if (pendingMapRuntimeRevisionTimerRef.current !== null) {
        window.clearTimeout(pendingMapRuntimeRevisionTimerRef.current);
      }
      pendingMapRuntimeRevisionTimerRef.current = window.setTimeout(
        publishRevision,
        250 - elapsed,
      );
    });
  }, [viewMode]);

  const handleRuntimeMarkerPositionChange = useCallback((
    moduleType: string,
    assetId: number,
    position: { x: number; y: number; z: number; rotation?: number },
  ) => {
    if (position.rotation !== undefined) {
      runtimeMarkerRegistryRef.current?.updateLiveRotation(moduleType, assetId, position.rotation);
    }
    const updated = runtimeMarkerRegistryRef.current?.updateLivePosition(
      moduleType,
      assetId,
      position,
    );
    if (!updated) {
      console.debug('[ThreeD Runtime Position] Registry identity was unavailable', {
        moduleType,
        assetId,
      });
      return;
    }
  }, []);

  const getProjectMarkerSnapshot = useCallback((): ProjectThreeDMarkerSnapshotInput[] => {
    const registry = runtimeMarkerRegistryRef.current;
    if (!registry) return [];

    return runtimeMarkers.map((marker) => {
      const assetId = Number(marker.data?.id);
      const registered = registry.resolve(marker.type, assetId);
      if (!registered) {
        throw new Error('Runtime Marker registry is not synchronized');
      }
      return {
        markerId: marker.id,
        moduleType: registered.identity.moduleType,
        assetId: marker.type === 'models'
          ? Number(marker.data?.modelId)
          : registered.identity.assetId,
        name: marker.name,
        position: registered.currentPosition,
        positionSource: registered.positionSource === 'runtime'
          || marker.metadata?.positionSource === 'runtime'
          ? 'runtime'
          : 'asset',
        color: marker.color,
        icon: marker.icon,
        label: marker.label,
        isVisible: marker.isVisible,
        isActive: marker.isActive,
        data: marker.type === 'models'
          ? modelMarkerSnapshotData(marker.data ?? {})
          : marker.type === 'characters' && registered.liveRotation !== null
          ? { ...marker.data, rotation: registered.liveRotation }
          : marker.data,
        metadata: marker.metadata,
      };
    });
  }, [runtimeMarkers]);

  const resolveRuntimeMarkerPosition = useCallback<ThreeDRuntimeMarkerPositionResolver>((
    moduleType,
    assetId,
  ) => {
    const position = runtimeMarkerRegistryRef.current
      ?.resolve(moduleType, assetId)
      ?.currentPosition;
    return position ? { ...position } : null;
  }, []);

  const actionTargetWithCurrentPosition = useMemo(() => {
    if (!actionTarget) return actionTarget;
    const position = resolveRuntimeMarkerPosition(actionTarget.type, actionTarget.id);
    return position ? { ...actionTarget, position } : actionTarget;
  }, [
    actionTarget,
    actionTargetFocusRequest,
    resolveRuntimeMarkerPosition,
    runtimePositionRevision,
  ]);

  useEffect(() => {
    if (!onProjectMarkerSnapshotProviderChange) return;
    onProjectMarkerSnapshotProviderChange(getProjectMarkerSnapshot);
    return () => onProjectMarkerSnapshotProviderChange(null);
  }, [getProjectMarkerSnapshot, onProjectMarkerSnapshotProviderChange]);

  useEffect(() => {
    if (!onRuntimeMarkerPositionResolverChange) return;
    onRuntimeMarkerPositionResolverChange(resolveRuntimeMarkerPosition);
    return () => onRuntimeMarkerPositionResolverChange(null);
  }, [onRuntimeMarkerPositionResolverChange, resolveRuntimeMarkerPosition]);

  // Apply current Layer and module-visibility presentation rules.
  const filteredMarkers = useMemo(() => {
    return runtimeMarkers.filter((marker) => {
      const layerConfig = layers.threed[marker.type as keyof typeof layers.threed];
      if (!layerConfig?.enabled || !layerConfig?.visible) return false;
      if (visibleAssetTypes && visibleAssetTypes.size > 0 && !visibleAssetTypes.has(marker.type)) return false;
      return true;
    });
  }, [runtimeMarkers, layers, visibleAssetTypes]);

  // ✅ v0.15.2: Normalize GPS column names and assign unique composite keys
  // Traffic tables use serial IDs that collide across collections (CHP CAD id=3 ≠ Caltrans id=3)
  const filteredIncidents = useMemo(() => {
    if (!data.traffic.raw) return [];
    const allIncidents = Object.entries(data.traffic.raw).flatMap(([collection, items]) =>
      (items || []).map((item: any) => ({
        ...item,
        lat: item.lat ?? item.latitude ?? null,
        lng: item.lng ?? item.longitude ?? null,
        key: `${collection}_${item.id}`,
      }))
    );

    return allIncidents;
  }, [data.traffic.raw]);

  const handleIncidentClick = useCallback((incident: TrafficIncident) => {
    // Use composite key for uniqueness across traffic collections
    if (onIncidentSelect) onIncidentSelect((selectedIncident as any)?.key === (incident as any).key ? null : incident);
  }, [onIncidentSelect, selectedIncident]);

  const handleMarkerClick = useCallback((marker: RuntimeMarker) => {
    if (onMarkerSelect) {
      onMarkerSelect(selectedMarkerRef.current?.id === marker.id ? null : marker);
    }
  }, [onMarkerSelect]);

  // ✅ Type-safe focus marker handler
  const handleFocusMarker = useCallback((marker: RuntimeMarker | TrafficIncident) => {
    if (!onFocusMarker) return;
    let result: RuntimeMarker;
    if (isTrafficIncident(marker)) {
      result = {
        id: marker.id,
        name: marker.title,
        type: marker.source || 'incident',
        position: { x: marker.lat, y: 0, z: marker.lng },
        color: '#3b82f6',
        icon: '📍',
        label: marker.title,
        isVisible: true,
        isActive: true,
        data: marker,
        metadata: { source: 'sub-module' as const, generatedAt: new Date().toISOString() },
      };
    } else {
      result = marker;
    }
    onFocusMarker(result);
  }, [onFocusMarker]);

  const leafletIncidents = filteredIncidents
    .filter((incident: any) => incident.lat && incident.lng && incident.lat !== 0 && incident.lng !== 0)
    .map((incident: any) => ({ ...incident, lat: incident.lat, lng: incident.lng }));

  // ThreeD markers use the shared Project-plan ↔ map projection so the 2D
  // placement path can later reverse the exact display calculation.
  const leafletMarkers = useMemo(() => {
    return filteredMarkers
      .filter((m) => m.position && m.position.x !== undefined && m.position.z !== undefined)
      .map((m) => {
        const assetId = Number((m.data as Record<string, unknown>)?.id);
        const runtimePosition = Number.isSafeInteger(assetId) && assetId > 0
          ? resolveRuntimeMarkerPosition(m.type, assetId)
          : null;
        const currentPosition = runtimePosition ?? m.position;
        const rawLatitude = (m.data as Record<string, unknown>)?.latitude;
        const rawLongitude = (m.data as Record<string, unknown>)?.longitude;
        const rawAltitude = (m.data as Record<string, unknown>)?.altitude;
        const storedLatitude = rawLatitude === null || rawLatitude === undefined
          ? null
          : Number(rawLatitude);
        const storedLongitude = rawLongitude === null || rawLongitude === undefined
          ? null
          : Number(rawLongitude);
        // Local XYZ is authoritative. A configured Project origin therefore
        // always derives the Map position, avoiding stale persisted GPS after
        // an origin, heading, or physical-scale correction.
        const geographic = geographicOrigin
          ? projectLocalPositionToGeographicPosition(currentPosition, geographicOrigin)
          : storedLatitude !== null
            && storedLongitude !== null
            && Number.isFinite(storedLatitude)
            && Number.isFinite(storedLongitude)
            ? { latitude: storedLatitude, longitude: storedLongitude }
            : null;
        const fallback = geographic
          ? { lat: geographic.latitude, lng: geographic.longitude }
          : projectPlanPositionToMapPosition(currentPosition, gpsCenter);
        const storedAltitude = rawAltitude === null || rawAltitude === undefined
          ? null
          : Number(rawAltitude);
        const altitude = geographicOrigin
          ? geographicOrigin.altitude + (currentPosition.y * geographicOrigin.metersPerSceneUnit)
          : storedAltitude !== null && Number.isFinite(storedAltitude)
            ? storedAltitude
            : null;
        return {
          id: m.id, name: m.name, type: m.type,
          lat: fallback.lat, lng: fallback.lng,
          color: m.color, size: 'medium',
          metadata: {
            ...m.metadata,
            position: currentPosition,
            data: m.data,
            geographicPosition: {
              latitude: fallback.lat,
              longitude: fallback.lng,
              altitude,
            },
          },
        };
      });
  }, [
    filteredMarkers,
    geographicOrigin,
    gpsCenter,
    resolveRuntimeMarkerPosition,
    runtimePositionRevision,
    viewMode,
  ]);

  // The persistent ThreeD Scene receives every validated Project marker.
  // Presentation filters are passed separately so hiding one marker suspends
  // its existing Sub-Module runtime instead of unmounting its React/Rapier owner.
  const threeDMarkers = useMemo(() => runtimeMarkers
    .filter((m) => m.position && m.position.x !== undefined), [runtimeMarkers]);
  const visibleThreeDMarkerIds = useMemo(
    () => new Set(filteredMarkers.map((marker) => String(marker.id))),
    [filteredMarkers],
  );

  const handleMapModelPlacement = useCallback((position: { lat: number; lng: number }) => {
    if (!placementModel || !onModelPlacement) return;
    onModelPlacement(geographicOrigin
      ? geographicPositionToProjectLocalPosition({
          latitude: position.lat,
          longitude: position.lng,
          altitude: geographicOrigin.altitude,
        }, geographicOrigin)
      : mapPositionToProjectPlanPosition(position, gpsCenter));
  }, [geographicOrigin, gpsCenter, onModelPlacement, placementModel]);

  const handleMapModelMove = useCallback((
    instanceId: number,
    position: { lat: number; lng: number },
  ) => {
    const currentMarker = filteredMarkers.find((marker) => (
      Number((marker.data as Record<string, unknown>)?.instanceId) === instanceId
      || Number((marker.data as Record<string, unknown>)?.projectMarkerId) === instanceId
    ));
    const currentY = currentMarker?.position.y ?? 0;
    if (!currentMarker || isProjectModelCanvasLocked(currentMarker.metadata)) return Promise.resolve(false);
    return onModelMove?.(
      instanceId,
      geographicOrigin
        ? geographicPositionToProjectLocalPosition({
            latitude: position.lat,
            longitude: position.lng,
            altitude: geographicOrigin.altitude
              + (currentY * geographicOrigin.metersPerSceneUnit),
          }, geographicOrigin)
        : mapPositionToProjectPlanPosition(position, gpsCenter),
    ) ?? Promise.resolve(false);
  }, [filteredMarkers, geographicOrigin, gpsCenter, onModelMove]);

  const architectureLines = useMemo<ArchitectureMapLine[]>(() => {
    if (!architecture) return [];
    const nodes = new Map(architecture.nodes.map(node => [node.id, node]));
    const mapPoint = (node: PlanPoint): [number, number] => {
      const local = { x: node.x / metersPerSceneUnit, y: 0, z: node.z / metersPerSceneUnit };
      if (geographicOrigin) { const geo = projectLocalPositionToGeographicPosition(local, geographicOrigin); return [geo.latitude, geo.longitude]; }
      const geo = projectPlanPositionToMapPosition(local, gpsCenter); return [geo.lat, geo.lng];
    };
    const point = (id: string) => mapPoint(nodes.get(id)!);
    return [...architecture.walls.map(wall => ({ id: wall.id, positions: [point(wall.start), point(wall.end)], closed: false })),
      ...[...architecture.floors, ...architecture.roofs].map(entity => ({ id: entity.id, positions: entity.vertices.map(point), closed: true })),
      ...(architecture.stairs ?? []).map(stair => ({ id: stair.id, positions: stairFootprint(architecture, stair).map(mapPoint), closed: true }))];
  }, [architecture, metersPerSceneUnit, geographicOrigin, gpsCenter]);
  const architectureFocus = useMemo(() => {
    if (!architecture || !architectureFrameRequest) return null;
    const positions = entityPoints(architecture, architectureFrameRequest.id).map(point => {
      const local = { x: point.x / metersPerSceneUnit, y: 0, z: point.z / metersPerSceneUnit };
      if (geographicOrigin) { const geo = projectLocalPositionToGeographicPosition(local, geographicOrigin); return [geo.latitude, geo.longitude] as [number, number]; }
      const geo = projectPlanPositionToMapPosition(local, gpsCenter); return [geo.lat, geo.lng] as [number, number];
    });
    return { sequence: architectureFrameRequest.sequence, positions };
  }, [architectureFrameRequest, architecture, metersPerSceneUnit, geographicOrigin, gpsCenter]);
  const render2DView = () => (
    <LeafletMap
      architectureFocus={architectureFocus}
      architectureLines={architectureLines}
      selectedArchitectureId={selectedArchitectureId}
      onArchitectureSelect={onArchitectureSelect}
      incidents={leafletIncidents}
      markers={leafletMarkers}
      onIncidentClick={handleIncidentClick}
      onMarkerClick={handleMarkerClick}
      onFocusMarker={handleFocusMarker}
      selectedIncident={selectedIncident}
      selectedMarker={selectedMarker}
      height="100%"
      gpsCenter={gpsCenter}
      center={[gpsCenter.lat, gpsCenter.lng]}
      zoom={12}
      initialViewState={initialProjectViewState?.map}
      onViewStateProviderChange={onProjectMapViewStateProviderChange}
      placementActive={Boolean(placementModel)}
      placementModelId={placementModel?.id ?? null}
      onPlacement={handleMapModelPlacement}
      onModelMove={canEditProject ? handleMapModelMove : undefined}
    />
  );

  const render3DView = () => {
    const sceneIncidents = filteredIncidents
      .filter((incident: any) => incident.lat && incident.lng)
      .map((incident: any) => ({
        ...incident,
        position: { x: (incident.lng - (-119.5)) * 2.0, y: 0, z: (incident.lat - 37.5) * 2.0 },
      }));
    return (
      <ThreeDScene
        terrain={terrain}
        terrainColors={terrainColors}
        measurementUnits={measurementUnits}
        canEditProject={canEditProject}
        onMeasurementUnitsChange={onMeasurementUnitsChange}
        onModelPlanImage={onModelPlanImage}
        architecture={architecture}
        metersPerSceneUnit={metersPerSceneUnit}
        selectedArchitectureId={selectedArchitectureId}
        onArchitectureSelect={onArchitectureSelect}
        architectureLevelId={architectureLevelId}
        architectureShowRoofs={architectureShowRoofs}
        projectId={projectId ?? undefined}
        supportSessionId={supportSessionId}
        geographicHeadingDegrees={geographicOrigin?.headingDegrees ?? 0}
        incidents={sceneIncidents}
        markers={threeDMarkers}
        visibleMarkerIds={visibleThreeDMarkerIds}
        onIncidentClick={handleIncidentClick}
        onMarkerClick={handleMarkerClick}
        onOpenMarkerDetails={onMarkerSelect}
        onOpenDesignDetailsCard={onOpenDesignDetailsCard}
        getSceneMarkerContextActions={getSceneMarkerContextActions}
        sceneContextBlocked={sceneContextBlocked}
        onClearSelection={() => {
          onIncidentSelect?.(null);
          onMarkerSelect?.(null);
        }}
        selectedIncident={selectedIncident}
        selectedMarker={selectedMarker}
        height="100%"
        autoRotate={autoRotate}
        onAutoRotateToggle={() => setAutoRotate(!autoRotate)}
        projectAppearance={initialProjectViewState?.threeD ? undefined : projectAppearance}
        initialViewState={initialProjectViewState?.threeD}
        onViewStateProviderChange={onProjectThreeDViewStateProviderChange}
        controlledCharacterId={controlledCharacterId}
        onControlChange={onControlChange}
        onRuntimeMarkerPositionChange={handleRuntimeMarkerPositionChange}
        ballCenterSource={ballCenterSource}
        resolveRuntimeMarkerPosition={resolveRuntimeMarkerPosition}
        cameraMode={cameraMode as any}
        onCameraModeChange={onCameraModeChange}
        focusRequest={focusRequest}
        characterFocusRequest={characterFocusRequest}
        starterGroundMapRequest={starterGroundMapRequest}
        sensorFocusRequest={sensorFocusRequest}
        sensorFocusPosition={sensorFocusPosition}
        actionTarget={actionTargetWithCurrentPosition}
        actionTargetFocusRequest={actionTargetFocusRequest}
        placementModel={placementModel}
        onModelPlacement={onModelPlacement}
        movingModelName={movingModelName}
        onModelReposition={onModelReposition}
        placementCharacterName={placementCharacterName}
        onCharacterPlacement={onCharacterPlacement}
        placementFarmBotName={placementFarmBotName}
        onFarmBotPlacement={onFarmBotPlacement}
        placementBedName={placementBedName}
        onBedPlacement={onBedPlacement}
        growthPreview={growthPreview}
        placementPlantingName={placementPlantingName}
        onPlantingPlacement={onPlantingPlacement}
        selectedSensorId={selectedSensorId}
        placementPhysicsSensor={placementPhysicsSensor}
        onPhysicsSensorPlacement={onPhysicsSensorPlacement}
        onPresentationComplete={onThreeDPresentationComplete}
        onOpen2DView={onOpen2DView}
        tourFrameRequest={tourFrameRequest}
        onTourSceneReadiness={onTourSceneReadiness}
        onResourceIssuesChange={onResourceIssuesChange}
        environmentControlsCloseRequest={environmentControlsCloseRequest}
        scenarioStartRequest={scenarioStartRequest}
        sensorGroupMonitorRequest={sensorGroupMonitorRequest}
        sensorSetupActions={sensorSetupActions}
        canRunSimulations={canRunSimulations}
        saveSimulationResults={saveSimulationResults}
        onSimulationParticipantsChange={onSimulationParticipantsChange}
        scenarioOverlayLeftOffsetRem={scenarioOverlayLeftOffsetRem}
        scenarioOverlaysObscured={scenarioOverlaysObscured}
        scenarioInstructionDimmed={scenarioInstructionDimmed}
        onEnvironmentControlsOpenChange={onEnvironmentControlsOpenChange}
        onOpenEnvironmentDetails={onOpenEnvironmentDetails}
        onOpenTerrainDetails={onOpenTerrainDetails}
        environmentModelName={environmentModelName}
        hasProjectEnvironment={hasProjectEnvironment}
      />
    );
  };

  const renderMap = () => {
    switch (viewMode) {
      case '2d': return render2DView();
      case '3d': return render3DView();
      default: return null;
    }
  };

  return (
    <div ref={containerRef} className="relative h-full w-full">
      {markerBuildResult.issues.length > 0 && (
        <details className="absolute left-3 top-3 z-40 max-w-lg rounded border border-amber-400/40 bg-black/90 text-white shadow-xl">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs font-medium text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {reviewMarkerCount > 0
              ? `${reviewMarkerCount} Bed layout${reviewMarkerCount === 1 ? '' : 's'} need review`
              : skippedMarkerCount === 0
              ? `${recoveredMarkerCount} ThreeD marker snapshot${recoveredMarkerCount === 1 ? '' : 's'} recovered safely`
              : `${skippedMarkerCount} ThreeD marker record${skippedMarkerCount === 1 ? '' : 's'} skipped for safety${recoveredMarkerCount > 0 ? `; ${recoveredMarkerCount} recovered` : ''}`}
          </summary>
          <div className="max-h-72 space-y-2 overflow-y-auto border-t border-white/10 px-3 py-2 text-[11px]">
            <p className="text-white/65">
              {markerBuildResult.issues.some(issue => issue.markerType === 'plantings' || issue.outcome === 'review')
                ? 'Assigned Planting positions are checked against their Beds. See the details below for corrections and layouts that need review before saving.'
                : skippedMarkerCount === 0
                ? 'Unsafe saved transforms were kept out of Rapier. The affected marker was loaded at its valid source position.'
                : 'Skipped records were not sent to the ThreeD Scene or Rapier. Correct or delete the listed records in Admin.'}
            </p>
            {markerBuildResult.issues.some((issue) => (
              issue.source === 'threed_sub_module' && issue.markerType === 'characters'
            )) && (
              <a
                href="/admin/threed/characters"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex rounded border border-amber-300/30 bg-amber-500/15 px-2 py-1 text-[10px] font-medium text-amber-100 hover:bg-amber-500/30"
              >
                Edit ThreeD Characters
              </a>
            )}
            {markerBuildResult.issues.slice(0, 10).map((issue, index) => (
              <div
                key={`${issue.source}-${issue.recordId ?? issue.markerId}-${index}`}
                className="rounded bg-amber-500/10 px-2 py-1.5"
              >
                <div className="font-medium text-amber-100">
                  {issue.source} row {issue.recordId ?? 'unknown'} · {issue.markerType} · {issue.markerId}
                </div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-white/70">
                  {issue.reasons.map((reason) => <li key={reason}>{reason}</li>)}
                </ul>
                {issue.source === 'project_threed_markers'
                  && issue.markerType === 'characters'
                  && issue.recordId != null
                  && onRejectedCharacterMarkerRepair && (
                    <button
                      type="button"
                      disabled={repairingRejectedMarkerId != null}
                      onClick={async () => {
                        if (issue.recordId == null) return;
                        setRepairingRejectedMarkerId(issue.recordId);
                        try {
                          await onRejectedCharacterMarkerRepair(issue.recordId);
                        } finally {
                          setRepairingRejectedMarkerId(null);
                        }
                      }}
                      className="mr-2 mt-2 rounded border border-emerald-300/30 bg-emerald-500/15 px-2 py-1 text-[10px] font-medium text-emerald-100 hover:bg-emerald-500/30 disabled:opacity-50"
                    >
                      {repairingRejectedMarkerId === issue.recordId
                        ? 'Restoring…'
                        : 'Restore Source Position'}
                    </button>
                  )}
                {issue.source === 'project_threed_markers'
                  && issue.recordId != null
                  && onRejectedProjectMarkerDelete && (
                    <button
                      type="button"
                      disabled={deletingRejectedMarkerId != null}
                      onClick={async () => {
                        if (issue.recordId == null) return;
                        if (!window.confirm(
                          `Remove saved ThreeD marker row ${issue.recordId}? The reusable source asset will remain.`,
                        )) return;
                        setDeletingRejectedMarkerId(issue.recordId);
                        try {
                          await onRejectedProjectMarkerDelete(issue.recordId);
                        } finally {
                          setDeletingRejectedMarkerId(null);
                        }
                      }}
                      className="mt-2 rounded border border-red-300/30 bg-red-500/15 px-2 py-1 text-[10px] font-medium text-red-100 hover:bg-red-500/30 disabled:opacity-50"
                    >
                      {deletingRejectedMarkerId === issue.recordId
                        ? 'Removing…'
                        : 'Remove Saved Marker'}
                    </button>
                  )}
              </div>
            ))}
            {markerBuildResult.issues.length > 10 && (
              <p className="text-white/55">
                Plus {markerBuildResult.issues.length - 10} additional rejected records.
              </p>
            )}
          </div>
        </details>
      )}
      {renderMap()}
    </div>
  );
}
