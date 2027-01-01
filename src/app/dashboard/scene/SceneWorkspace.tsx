// dashboard/scene/page
'use client';
import { useProjectPageTitle } from '@/components/layout/AppPageTitle';
import { confirmsProjectMarkerSnapshot } from '@/libraries/services/threed/markers/project-marker-snapshot-core';
import type { ProjectTourFrameRequest, ProjectTourSceneReadiness } from '@/libraries/services/project/project-tour-core';
import type { ProjectConfigurationStamp } from '@/libraries/services/project/configuration';
import { useWorkspaceSaveFeedback } from '@/components/map/hooks/useWorkspaceSaveFeedback';
import { guardProjectNavigation } from '@/components/map/hooks/projectNavigation';
import { ProjectWeatherOverlay } from '@/components/map/panels/ProjectWeatherOverlay';
import { ProjectMultimediaOverlay } from '@/components/map/panels/ProjectMultimediaOverlay';
import { ProjectOverlayLayoutContext } from '@/components/map/panels/ProjectOverlayLayout';
import type { SceneMarkerContextActions } from '@/components/map/panels/SceneContextMenu';
import type { SceneResourceIssue } from '@/components/threed/shared/SceneResourceStatus';
import { SceneSurfaceModeContext, useSceneSurfaceMode } from '@/components/threed/shared/SceneSurfaceViewport';
import { GroundMapInspectorWorkspace, GroundMapInspector, useGroundMapInspector } from '@/components/map/details/GroundMapInspectorWorkspace';
import { ProjectSensorPicker } from '@/components/map/panels/ProjectSensorPicker';
import { SensorGroupInspector } from '@/components/map/details/SensorGroupInspector';

import { useState, useEffect, useEffectEvent, useCallback, useMemo, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { PROJECT_INVITATIONS_PATH } from '@/libraries/services/project/sharing-contract';
import { useSession } from 'next-auth/react';
import type { ModelPlanImage } from '@/libraries/services/threed/models/model-plan-image';
import { DesignWorkspace } from '@/components/threed/design/DesignWorkspace';
import { ScenePanelDivider } from '@/components/map/panels/ScenePanelDivider';
import { DesignEditor } from '@/components/threed/design/DesignEditor';
import { acknowledgeArchitecture, reconcileArchitectureSelection, architectureIsDirty, hydrateArchitectureDraft, parseProjectArchitecture, projectArchitectureDraft, type ProjectArchitectureDraft } from '@/libraries/services/threed/design/project-architecture';
import { architectureAssets } from '@/libraries/services/threed/design/asset-inventory';
import { parseEstimate } from '@/libraries/services/threed/design/estimate-contract';
import { EstimateDialog } from '@/components/threed/design/EstimateDialog';
import { PresentationViews } from '@/components/threed/design/PresentationViews';
import { entityLevelId } from '@/libraries/services/threed/design/document';
import type { DesignDocument } from '@/libraries/services/threed/design/document';
import { 
  MapPin, 
  Settings,
  ChevronLeft,
  Plus,
  Trash2,
  User,
  Sprout,
  Crosshair,
  Copy,
  Move3D,
  Gamepad2,
  Pause,
} from 'lucide-react';
import { useToast } from '@/components/ui/toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DetailsCard } from '@/components/map/details/DetailsCard';
import { SceneMultimediaProvider, type ProjectMultimediaCapture } from '@/components/map/multimedia/SceneMultimediaProvider';
import { ProjectAssetsPanel } from '@/components/map/panels/ProjectAssetsPanel';
import { ProjectSelectorDialog } from '@/components/map/panels/ProjectSelectorDialog';
import { ProjectTemplateDialog } from '@/components/map/panels/ProjectTemplateDialog';
import { ProjectDuplicateDialog, type ProjectDuplicateAttempt } from '@/components/map/panels/ProjectDuplicateDialog';
import { ProjectAssetCopyDialog, type ProjectAssetCopyAttempt } from '@/components/map/panels/ProjectAssetCopyDialog';
import { ProjectHeaderMenu } from '@/components/map/header/ProjectHeaderMenu';
import { captureDesignView } from '@/components/threed/design/capture-featured-image';
import { FeaturedImageCapture } from '@/components/threed/design/FeaturedImageCapture';
import { ProjectSceneToolbar } from '@/components/map/header/ProjectSceneToolbar';
import { BuildingStandardsMenu } from './BuildingStandardsMenu';
import { WorkspaceSearch } from '@/components/map/header/WorkspaceSearch';
import { AddShapeDialog } from '@/components/map/panels/AddShapeDialog';
import { AssemblyPlacementDialog } from '@/components/map/panels/AssemblyPlacementDialog';
import { ProjectTerrainDialog } from '@/components/map/panels/ProjectTerrainDialog';
import { TerrainDetailsCard } from '@/components/map/details/TerrainDetailsCard';
import { calibratedThreeDModelPlacementMultiplier } from '@/libraries/services/threed/markers/model-visual-fit-core';
import type { ModelFallbackShape } from '@/libraries/services/threed/models/model-fallback-core';
import { useThreeDLibraryWorkspace } from '@/components/map/hooks/useThreeDLibraryWorkspace';
import { useCombinedMapPanelResize } from '@/components/map/hooks/useCombinedMapPanelResize';
import { useDataFreshness } from '@/components/map/hooks/useDataFreshness';
import {
  isModelCategorySelection,
  MAPS_MODEL_CATEGORY_SLUG,
  NATURALISTIC_LIBRARY_SLUG,
  STARTER_OBJECTS_CATEGORY_SLUG,
} from '@/libraries/services/threed/models/model-library-collections-core';
import { useThreeDModelLibraryCategories } from '@/components/map/hooks/useThreeDModelLibraryCollection';
import { useThreeDPlacedLibraryAssets } from '@/components/map/hooks/useThreeDPlacedLibraryAssets';
import { useProjectAssetCatalogCategories, useProjectAssetCollection } from '@/components/map/hooks/useProjectAssetCollection';
import { useThreeDProjectSessionLoader } from '@/components/map/hooks/useThreeDProjectSessionLoader';
import { ThreeDCharacterLibraryPanel } from '@/components/map/panels/ThreeDCharacterLibraryPanel';
import {
  ThreeDFarmBotLibraryPanel,
  type ThreeDFarmBotLibraryItem,
} from '@/components/map/panels/ThreeDFarmBotLibraryPanel';
import { readActiveFarmBots } from '@/libraries/project-assets/module-library';
import {
  ThreeDBedPlacementPanel,
  type ThreeDBedPlacementDraft,
} from '@/components/map/panels/ThreeDBedPlacementPanel';
import type { GrowthPreview } from '@/libraries/services/threed/simulations/plant-growth';
import { readPlantingOptions } from '@/libraries/services/threed/plantings/plant-options';
import { ThreeDModelLibraryPanel } from '@/components/map/panels/ThreeDModelLibraryPanel';
import {
  ThreeDPlantingPlacementPanel,
  type ThreeDPlantingOption,
  type ThreeDPlantingPlacementDraft,
} from '@/components/map/panels/ThreeDPlantingPlacementPanel';
import { ScenarioRunSlotProvider } from '@/components/map/panels/ScenarioRunSlot';
import { ProjectScenariosPanel } from '@/components/map/panels/ProjectScenariosPanel';
import type { ScenarioStartRequest, SensorGroupMonitorRequest } from '@/libraries/services/threed/scenario-core';
import { THREED_SOCCER_KICK_RESULT_EVENT, type SoccerKickResult, type SoccerBallCenterSource } from '@/libraries/services/threed/physics/soccer-kick-core';
import { ProjectSetupPanel } from '@/components/map/panels/ProjectSetupPanel';
import { ThreeDProjectLoadingPresentation } from '@/components/map/presentation/ThreeDProjectLoadingPresentation';
import { ProjectPresentationBoundary } from '@/components/map/presentation/ProjectPresentationBoundary';
import { getDefaultMapData, getDefaultLayers } from '@/libraries/services/map/DefaultMapData';
import {
  UnifiedMapView,
  type ProjectMapViewStateProvider,
  type ProjectThreeDMarkerSnapshotProvider,
  type ProjectThreeDViewStateProvider,
  type ThreeDRuntimeMarkerPositionResolver,
} from '@/components/map/UnifiedMapView';
import {
  MapLayerConfig,
  type MapViewMode,
  ProjectThreeDMarkerRecord,
  RuntimeMarker,
  ThreeDCharacterFocusRequest,
  ThreeDActionTarget,
  ThreeDCharacterOrchestrationRequest,
  UnifiedMapData,
} from '@/libraries/types/map';
import type {
  ThreeDCharacterLibraryItem,
  ThreeDModelLibraryItem,
} from '@/libraries/types/threed';
import {
  resolveThreeDCharacterLibraryAccess,
  type ThreeDCharacterLibraryCandidate,
  type ThreeDCharacterModelCandidate,
} from '@/libraries/services/threed/characters/character-library-access-core';
import {
  createThreeDOrchestrationLifecycleState,
  createThreeDCharacterOrchestrationRequest,
  planThreeDInteractionApproach,
  THREED_CHARACTER_ORCHESTRATION_REQUEST_EVENT,
  transitionThreeDOrchestrationLifecycleState,
  type ThreeDOrchestrationLifecycleState,
} from '@/libraries/services/threed/orchestration/interaction-core';
import {
  THREED_GENERIC_TARGET_ACTIONS,
  createThreeDActionTarget,
  getThreeDActionTargetCapabilities,
  isMatchingThreeDActionTarget,
} from '@/libraries/services/threed/orchestration/action-target-core';
import { applyThreeDProjectClientTransaction } from '@/libraries/services/threed/markers/project-marker-client-state-core';
import { THREED_MODEL_PLACEMENT_EVENT, createProjectModelCopyRequest, isProjectModelCanvasLocked, isProjectModelEnvironment, type ThreeDModelPlacement, type UpdateProjectModelInstanceInput } from '@/libraries/services/threed/models/project-model-instance-core';
import { currentModelAssets, refreshModelMarkerData } from '@/libraries/services/threed/models/model-snapshot-assets';
import { ProjectDetailsSections } from '@/components/map/details/PersistentDetails';
import { SensorGroupsWorkspace, useSensorGroups } from '@/components/threed/physics/SensorGroupsWorkspace';
import { SceneTransformWorkspace, useSceneTransform } from '@/components/threed/transform/SceneTransformWorkspace';
import { sceneOwnerPose, sceneLocalToWorld, sceneWorldToLocal } from '@/libraries/services/threed/transforms/scene-transform-core';
import { readPhysicsSensorCuboids, validatePhysicsSensorCuboids, type PhysicsSensorCuboid, type PhysicsSensorDraftOptions } from '@/libraries/services/threed/physics/sensor-cuboid-core';
import type { PhysicsSensorPlacementResult } from '@/components/map/details/PhysicsSensorCuboidsEditor';
import {
  createProjectCharacterLibraryPlacementRequest,
  createProjectFarmBotLibraryPlacementRequest,
  createProjectModelLibraryPlacementRequest,
  type ThreeDScenePlacementPosition,
} from '@/libraries/services/threed/markers/library-placement-client-core';
import { ThreeDRuntimeMarkerRegistry } from '@/libraries/services/threed/markers/runtime-marker-core';
import { buildThreeDRuntimeMarkerResult } from '@/libraries/services/threed/markers/runtime-marker-builder';
import type { ThreeDGeographicOrigin } from '@/libraries/services/threed/markers/map-coordinate-core';
import type { StarterGroundMapRequest } from '@/libraries/services/threed/ground-maps/project-ground-map-core';
import { savedTerrainSurface, confirmsTerrainPlacement, type ProjectTerrainSurface } from '@/libraries/services/threed/terrains/terrain-core';
import {
  PROJECT_VIEW_STATE_VERSION,
  defaultDesignWorkspace,
  emptyProjectScenarioPanelState,
  resolveSceneViewMode,
  type ProjectScenarioGuideState,
  type ProjectScenarioSelection,
  type ProjectOverlayPositions,
  type ProjectTourPreferences,
  type ThreeDProjectViewState,
} from '@/libraries/services/threed/markers/project-view-state-core';

interface CharacterCopyPlacement {
  projectId: string;
  copyFromMarkerId: number;
}

interface CharacterCopySource {
  id: number;
  name: string;
  threedId?: number;
  placement: CharacterCopyPlacement;
}

// ✅ v0.16.0-centaur: Polished Details Card — key-value grid, position coords, clear controls
function selectedProjectMarkerRecordId(selected: any): number | null {
  const id = Number(selected?.data?.projectMarkerId ?? selected?.data?.instanceId);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function reconcileSelectedProjectMarker(
  selected: any,
  recordId: number,
  record: ProjectThreeDMarkerRecord,
): any {
  if (selectedProjectMarkerRecordId(selected) !== recordId) return selected;
  const position = {
    x: Number(record.positionX),
    y: Number(record.positionY),
    z: Number(record.positionZ),
  };
  const hasPosition = Object.values(position).every(Number.isFinite);
  return {
    ...selected,
    name: record.name ?? selected.name,
    label: record.label ?? selected.label,
    color: record.color ?? selected.color,
    position: hasPosition ? position : selected.position,
    data: {
      ...(selected.data ?? {}),
      ...(record.data ?? {}),
      projectMarkerId: recordId,
      // Successful CRUD responses reset only this instance's placement form.
      placementRevision: Number(selected.data?.placementRevision ?? 0) + 1,
      ...(hasPosition ? {
        positionX: position.x,
        positionY: position.y,
        positionZ: position.z,
      } : {}),
    },
    metadata: {
      ...(selected.metadata ?? {}),
      ...(record.metadata ?? {}),
    },
  };
}

function notifyModelPlacement(record: ProjectThreeDMarkerRecord, projectId: number): void {
  const position = { x: Number(record.positionX), y: Number(record.positionY), z: Number(record.positionZ) };
  const markerId = String(record.markerId ?? '');
  if (!Number.isSafeInteger(projectId) || projectId <= 0 || !markerId || !Object.values(position).every(Number.isFinite)) return;
  window.dispatchEvent(new CustomEvent<ThreeDModelPlacement>(THREED_MODEL_PLACEMENT_EVENT, {
    detail: { projectId, markerId, position },
  }));
}

function clearSelectedProjectMarker(selected: any, recordId: number): any {
  return selectedProjectMarkerRecordId(selected) === recordId ? null : selected;
}

type SupportSceneView = {
  projectId: string;
  sessionId: string;
  returnHref: string;
};

export default function UnifiedMapPage({ supportView }: { supportView?: SupportSceneView }) {
  return (
    <Suspense fallback={
      <ThreeDProjectLoadingPresentation
        progress={5}
        label="Starting Project workspace…"
        className="threed-scene-height"
      />
    }>
      <SensorGroupsWorkspace><SceneTransformWorkspace><GroundMapInspectorWorkspace><UnifiedMapPageInner supportView={supportView} /></GroundMapInspectorWorkspace></SceneTransformWorkspace></SensorGroupsWorkspace>
    </Suspense>
  );
}

function UnifiedMapPageInner({ supportView }: { supportView?: SupportSceneView }) {
  const { data: session } = useSession();
  const [projectAccess, setProjectAccess] = useState<{ projectId: string; canEdit: boolean; canEditModelPlacement?: boolean; sharedModelOptions?: { threedId: number; modelId: number; name: string }[] } | null>(null);
  const { showToast, ToastComponent } = useToast();
  const transform = useSceneTransform();
  const groundMapInspector = useGroundMapInspector();
  const sensorGroupsWorkspace = useSensorGroups();
  const searchParams = useSearchParams();
  const projectIdParam = supportView?.projectId ?? searchParams.get('projectId');
  const projectRuntimeMarkerRegistryRef = useRef<ThreeDRuntimeMarkerRegistry | null>(null);
  const ballCenterSource = useRef<SoccerBallCenterSource['current']>(null);
  if (!projectRuntimeMarkerRegistryRef.current) {
    projectRuntimeMarkerRegistryRef.current = new ThreeDRuntimeMarkerRegistry();
  }
  useEffect(() => () => {
    projectRuntimeMarkerRegistryRef.current?.clear();
  }, []);
  
  // ✅ State
  const [weatherProjectId, setWeatherProjectId] = useState<string | null>(null);
  const weatherTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [multimediaProjectId, setMultimediaProjectId] = useState<string | null>(null);
  const multimediaTriggerRef = useRef<HTMLButtonElement | null>(null);
  const multimediaWorkspaceProviderRef = useRef<(() => ProjectMultimediaCapture) | null>(null);
  const registerMultimediaWorkspace = useCallback((capture: (() => ProjectMultimediaCapture) | null) => {
    multimediaWorkspaceProviderRef.current = capture;
  }, []);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(projectIdParam);
  const [unavailableProjectId, setUnavailableProjectId] = useState<string | null>(null);
  const canEditProject = projectAccess?.projectId === String(selectedProjectId) && projectAccess.canEdit;
  const {
    loading,
    beginProjectTransition,
    loadProjectSession,
  } = useThreeDProjectSessionLoader(supportView?.sessionId);
  const [isProjectSelectorOpen, setIsProjectSelectorOpen] = useState(!projectIdParam);
  const [isProjectTemplateDialogOpen, setIsProjectTemplateDialogOpen] = useState(false);
  const [duplicateDialogProject, setDuplicateDialogProject] = useState<string | null>(null);
  const duplicateAttempts = useRef(new Map<number, ProjectDuplicateAttempt>());
  const [characterCopy, setCharacterCopy] = useState<CharacterCopySource | null>(null);
  const assetCopyAttempts = useRef(new Map<string, ProjectAssetCopyAttempt>());
  const [libraryCopy, setLibraryCopy] = useState<{ kind: 'model' | 'character'; id: number; name: string; projectId: string } | null>(null);
  const copiedCharacterPlacements = useRef(new Map<number, CharacterCopyPlacement>());
  const [isProjectSummaryOpen, setIsProjectSummaryOpen] = useState(false);
  const dismissProjectSummary = useCallback(() => setIsProjectSummaryOpen(false), []);
  const [data, setData] = useState<UnifiedMapData>(getDefaultMapData());
  const [projectTerrain, setProjectTerrain] = useState<ProjectTerrainSurface | null>(null);
  const latestTerrain = useRef(projectTerrain);
  useEffect(() => { latestTerrain.current = projectTerrain; }, [projectTerrain]);
  const [metersPerSceneUnit, setMetersPerSceneUnit] = useState(0.3048);
  const displayTerrain = useMemo(() => projectTerrain && savedTerrainSurface(projectTerrain), [projectTerrain]);
  const [savedProjectTerrain, setSavedProjectTerrain] = useState<ProjectTerrainSurface | null>(null);
  const [isDefaultView, setIsDefaultView] = useState(!projectIdParam);
  const [savingProjectMarkers, setSavingProjectMarkers] = useState(false);
  const [overlayPositions, setOverlayPositions] = useState<ProjectOverlayPositions>({});
  const saveRequestRef = useRef(0);
  const unconfirmedModelCopies = useRef(new Set<string>());
  useEffect(() => {
    setDuplicateDialogProject(null);
    setCharacterCopy(null);
    setOverlayPositions({});
    saveRequestRef.current += 1;
    setSavingProjectMarkers(false);
    setScenarioPanelState(emptyProjectScenarioPanelState());
    setScenarioStartRequest(null);
    setSensorGroupMonitorRequest(null);
    setSensorPicker(null);
    setIsScenariosOpen(false);
  }, [selectedProjectId]);
  const [projectInfo, setProjectInfo] = useState<{ name: string; hasData: boolean } | null>(null);
  useProjectPageTitle(
    !loading && !isDefaultView && projectAccess?.projectId === selectedProjectId ? selectedProjectId : null,
    projectInfo?.name,
  );
  const [projectThreeDModules, setProjectThreeDModules] = useState<Array<{
    id: number;
    name: string;
  }>>([]);
  const [projectGeographicOrigin, setProjectGeographicOrigin] = useState<ThreeDGeographicOrigin | null>(null);
  const {
    isModelLibraryOpen,
    isCharacterLibraryOpen,
    isFarmBotLibraryOpen,
    setIsModelLibraryOpen,
    setIsCharacterLibraryOpen,
    setIsFarmBotLibraryOpen,
  } = useThreeDLibraryWorkspace();
  const [sceneResourceIssues, setSceneResourceIssues] = useState<{ projectId: string; issues: SceneResourceIssue[] } | null>(null);
  const handleResourceIssuesChange = useCallback((projectId: number | undefined, issues: SceneResourceIssue[]) => {
    setSceneResourceIssues({ projectId: String(projectId ?? ''), issues });
  }, []);
  const [isProjectAssetsOpen, setIsProjectAssetsOpen] = useState(false);
  const [designAssetsCollapsed, setDesignAssetsCollapsed] = useState(false);
  const [isProjectSetupOpen, setIsProjectSetupOpen] = useState(false);
  const [tourDraft, setTourDraft] = useState<ProjectTourPreferences | null>(null);
  const [tourScene, setTourScene] = useState<{ projectId: number; readiness: ProjectTourSceneReadiness } | null>(null);
  const [tourFrameRequest, setTourFrameRequest] = useState<ProjectTourFrameRequest | null>(null);
  const handleTourSceneReadiness = useCallback((projectId: number, readiness: ProjectTourSceneReadiness) => {
    setTourScene({ projectId, readiness });
  }, []);
  const [isScenariosOpen, setIsScenariosOpen] = useState(false);
  const [scenarioPanelState, setScenarioPanelState] = useState(emptyProjectScenarioPanelState);
  const [scenarioStartRequest, setScenarioStartRequest] = useState<ScenarioStartRequest | null>(null);
  const [sensorGroupMonitorRequest, setSensorGroupMonitorRequest] = useState<SensorGroupMonitorRequest | null>(null);
  const [isSetupMenuOpen, setIsSetupMenuOpen] = useState(false);
  const handledProjectTourAutoOpen = useRef<string | null>(null);
  const [projectTourLibrary, setProjectTourLibrary] = useState<'models' | 'characters' | null>(null);
  const [isThreeDPresentationComplete, setIsThreeDPresentationComplete] = useState(false);
  const [projectAssetSearch, setProjectAssetSearch] = useState('');
  const [projectAssetType, setProjectAssetType] = useState('all');
  const projectAssetsTriggerRef = useRef<HTMLButtonElement>(null);
  const [isBedPlacementOpen, setIsBedPlacementOpen] = useState(false);
  const [isPlantingPlacementOpen, setIsPlantingPlacementOpen] = useState(false);
  const [isSceneAddMenuOpen, setIsSceneAddMenuOpen] = useState(false);
  const [isAddShapeOpen, setIsAddShapeOpen] = useState(false);
  const [isAssemblyPlacementOpen, setIsAssemblyPlacementOpen] = useState(false);
  const [isTerrainOpen, setIsTerrainOpen] = useState(false);
  const [isTerrainDetailsOpen, setIsTerrainDetailsOpen] = useState(false);
  const assemblyProjectScope = useRef(selectedProjectId);
  assemblyProjectScope.current = selectedProjectId;
  const [environmentControlsCloseRequest, setEnvironmentControlsCloseRequest] = useState(0);
  const planImageProjectRef = useRef(selectedProjectId); planImageProjectRef.current = selectedProjectId;
  const [planModelImages, setPlanModelImages] = useState<{ projectId: number; images: Record<string, ModelPlanImage> }>({ projectId: 0, images: {} });
  const handleModelPlanImage = useCallback((projectId: number, markerId: string, image: ModelPlanImage | null) => {
    if (String(projectId) !== planImageProjectRef.current) return;
    setPlanModelImages(current => {
      const images = current.projectId === projectId ? { ...current.images } : {};
      if (image) images[markerId] = image; else delete images[markerId];
      return { projectId, images };
    });
  }, []);
  const [libraryModels, setLibraryModels] = useState<ThreeDModelLibraryItem[]>([]);
  const [modelLibraryFromAssets, setModelLibraryFromAssets] = useState(false);
  const [characterLibraryFromAssets, setCharacterLibraryFromAssets] = useState(false);
  const [characterLibraryLoadFailed, setCharacterLibraryLoadFailed] = useState(false);
  const [libraryCategorySlug, setLibraryCategorySlug] = useState<string>(NATURALISTIC_LIBRARY_SLUG);
  const [libraryModelSearch, setLibraryModelSearch] = useState('');
  const [inspectedLibraryModelId, setInspectedLibraryModelId] = useState<number | null>(null);
  const [libraryCharacters, setLibraryCharacters] = useState<ThreeDCharacterLibraryItem[]>([]);
  const characterLibraryNeedsRefresh = useRef(false);
  const [libraryFarmBots, setLibraryFarmBots] = useState<ThreeDFarmBotLibraryItem[]>([]);
  const [loadingLibraryModels, setLoadingLibraryModels] = useState(false);
  const [loadingLibraryCharacters, setLoadingLibraryCharacters] = useState(false);
  const [loadingLibraryFarmBots, setLoadingLibraryFarmBots] = useState(false);
  const [placementModel, setPlacementModel] = useState<ThreeDModelLibraryItem | null>(null);
  const [placementCharacter, setPlacementCharacter] = useState<ThreeDCharacterLibraryItem | null>(null);
  const [placementFarmBot, setPlacementFarmBot] = useState<ThreeDFarmBotLibraryItem | null>(null);
  const [placementThreedId, setPlacementThreedId] = useState<number | null>(null);
  const [modelPlacementDraft, setModelPlacementDraft] = useState({ x: '0', y: '0', z: '0', rotationY: '0' });
  const [placementScaleMultiplier, setPlacementScaleMultiplier] = useState('1');

  const [placementModelRole, setPlacementModelRole] = useState<'object' | 'environment'>('object');
  const [placingModel, setPlacingModel] = useState(false);
  const [placingCharacter, setPlacingCharacter] = useState(false);
  const [placingFarmBot, setPlacingFarmBot] = useState(false);
  const [placingBed, setPlacingBed] = useState(false);
  const [placingPlanting, setPlacingPlanting] = useState(false);
  const [bedPlacementActive, setBedPlacementActive] = useState(false);
  const [bedPlacementDraft, setBedPlacementDraft] = useState<ThreeDBedPlacementDraft>({
    name: 'New Garden Bed',
    shape: 'rectangle',
    widthFeet: '4',
    lengthFeet: '8',
    heightFeet: '1',
    color: '#8B5E3C',
    rotation: '0',
    scale: '1',
  });
  const [growthPreview, setGrowthPreview] = useState<GrowthPreview | null>(null);
  const [plantingSource, setPlantingSource] = useState<{ id: number; name: string }>();
  const [plantLoadFailed, setPlantLoadFailed] = useState(false);
  const plantRequest = useRef<AbortController | null>(null);
  useEffect(() => () => plantRequest.current?.abort(), [selectedProjectId]);
  const [plantingOptions, setPlantingOptions] = useState<ThreeDPlantingOption[]>([]);
  const [loadingPlantingOptions, setLoadingPlantingOptions] = useState(false);
  const [plantingPlacementActive, setPlantingPlacementActive] = useState(false);
  const [plantingPlacementDraft, setPlantingPlacementDraft] = useState<ThreeDPlantingPlacementDraft>({
    plantId: '',
    bedId: '',
    quantity: '1',
    spacingInches: '',
    modelScale: '1',
  });
  const [farmBotPlacementDraft, setFarmBotPlacementDraft] = useState({
    widthFeet: '3',
    lengthFeet: '6',
    heightFeet: '3',
    color: '#4B5563',
    rotation: '0',
    scale: '1',
  });
  const [updatingModelInstanceId, setUpdatingModelInstanceId] = useState<number | null>(null);
  const [deletingModelInstanceId, setDeletingModelInstanceId] = useState<number | null>(null);
  const [movingModelInstance, setMovingModelInstance] = useState<{
    id: number;
    name: string;
    planting?: {bedId:number|null;modelScale:number};
    module?: 'beds' | 'farmbots' | 'characters';
  } | null>(null);
  const [updatingBedMarkerId, setUpdatingBedMarkerId] = useState<number | null>(null);
  const [deletingBedMarkerId, setDeletingBedMarkerId] = useState<number | null>(null);
  const [updatingFarmBotMarkerId, setUpdatingFarmBotMarkerId] = useState<number | null>(null);
  const [deletingFarmBotMarkerId, setDeletingFarmBotMarkerId] = useState<number | null>(null);
  const [updatingPlantingMarkerId, setUpdatingPlantingMarkerId] = useState<number | null>(null);
  const [deletingPlantingMarkerId, setDeletingPlantingMarkerId] = useState<number | null>(null);
  const [updatingCharacterMarkerId, setUpdatingCharacterMarkerId] = useState<number | null>(null);
  const [deletingCharacterMarkerId, setDeletingCharacterMarkerId] = useState<number | null>(null);
  const [updatingPhysicsSensorMarkerId, setUpdatingPhysicsSensorMarkerId] = useState<number | null>(null);
  const physicsSensorSaveBusy = useRef(false);
  const pendingPhysicsSensorSave = useRef<(() => Promise<boolean>) | null>(null);
  const registerPendingPhysicsSensorSave = useCallback((save: (() => Promise<boolean>) | null) => {
    pendingPhysicsSensorSave.current = save;
  }, []);
  const [placingPhysicsSensor, setPlacingPhysicsSensor] = useState<{
    marker: RuntimeMarker;
    markerId: number;
    sensor: PhysicsSensorCuboid;
    operation: 'place' | 'move';
  } | null>(null);
  const sensorPlacementRequestId = useRef(0);
  const [physicsSensorPlacementResult, setPhysicsSensorPlacementResult] = useState<PhysicsSensorPlacementResult | null>(null);
  const [sensorFocusRequest, setSensorFocusRequest] = useState(0);
  const [sensorFocusPosition, setSensorFocusPosition] = useState<{ x: number; y: number; z: number } | null>(null);
  const placementPhysicsSensorPreview = useMemo(() => {
    if (!placingPhysicsSensor) return null;
    const owner = placingPhysicsSensor.marker;
    const ownerRotationY = owner.type === 'models'
      ? Number(owner.data?.rotationYInstance) || 0
      : (Number(owner.data?.rotation) || 0) * Math.PI / 180;
    return {
      ...placingPhysicsSensor.sensor,
      rotationY: placingPhysicsSensor.sensor.rotationY + ownerRotationY * 180 / Math.PI,
    };
  }, [placingPhysicsSensor]);
  useEffect(() => {
    if (!transform.session) return;
    setPlacingPhysicsSensor(null);
    setMovingModelInstance(null);
    setPlacementModel(null);
    setPlacementCharacter(null);
    setPlacementFarmBot(null);
    setBedPlacementActive(false);
    setPlantingPlacementActive(false);
    setEnvironmentControlsCloseRequest(value => value + 1);
    setIsSceneAddMenuOpen(false);
    setIsProjectSetupOpen(false);
    setIsScenariosOpen(false);
    setIsSetupMenuOpen(false);
    setViewMode(current => current === '2d' ? '3d' : current);
    // Only begin once; pointer updates must not reopen or reset the Scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transform.session?.objectKey]);

  const transformOperationKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const key = transform.session?.objectKey ?? null;
    if (key !== transformOperationKeyRef.current) {
      transformOperationKeyRef.current = key;
      return; // The begin effect clears any previous placement operation.
    }
    if (key && (movingModelInstance || placementModel || placementCharacter || placementFarmBot
      || bedPlacementActive || plantingPlacementActive || placingPhysicsSensor)) transform.cancel();
  }, [transform.session?.objectKey, transform.cancel, movingModelInstance, placementModel,
    placementCharacter, placementFarmBot, bedPlacementActive, plantingPlacementActive, placingPhysicsSensor]);

  const placingModelRef = useRef(false);
  const placingCharacterRef = useRef(false);
  const projectPlacementScopeRef = useRef({ projectId: selectedProjectId });
  if (projectPlacementScopeRef.current.projectId !== selectedProjectId) {
    projectPlacementScopeRef.current = { projectId: selectedProjectId };
  }
  useEffect(() => {
    // Restore the current session during React's development setup replay.
    if (projectPlacementScopeRef.current.projectId !== selectedProjectId) {
      projectPlacementScopeRef.current = { projectId: selectedProjectId };
    }
    const scope = projectPlacementScopeRef.current;
    return () => {
      if (projectPlacementScopeRef.current === scope) {
        projectPlacementScopeRef.current = { projectId: null };
      }
    };
  }, [selectedProjectId]);
  const placingFarmBotRef = useRef(false);
  const placingBedRef = useRef(false);
  const placingPlantingRef = useRef(false);
  const activeSceneOperation = useMemo(() => {
    const pendingOperation = [
      deletingModelInstanceId != null && 'Deleting Model',
      deletingCharacterMarkerId != null && 'Deleting Character',
      deletingFarmBotMarkerId != null && 'Deleting FarmBot',
      deletingBedMarkerId != null && 'Deleting Bed',
      deletingPlantingMarkerId != null && 'Deleting Planting',
      updatingModelInstanceId != null && (movingModelInstance
        ? `Moving ${movingModelInstance.name}`
        : 'Updating Model'),
      updatingCharacterMarkerId != null && 'Updating Character',
      updatingFarmBotMarkerId != null && 'Updating FarmBot',
      updatingBedMarkerId != null && 'Updating Bed',
      updatingPlantingMarkerId != null && 'Updating Planting',
      updatingPhysicsSensorMarkerId != null && 'Updating Physics Sensors',
      placingModel && `Placing ${placementModel?.modelName ?? 'Model'}`,
      placingCharacter && `Placing ${placementCharacter?.name ?? 'Character'}`,
      placingFarmBot && `Placing ${placementFarmBot?.name ?? 'FarmBot'}`,
      placingBed && `Placing ${bedPlacementDraft.name || 'Bed'}`,
      placingPlanting && `Placing ${plantingOptions.find(
        (plant) => String(plant.id) === plantingPlacementDraft.plantId,
      )?.commonName ?? 'Planting'}`,
    ].find((operation): operation is string => Boolean(operation));

    if (pendingOperation) {
      return {
        phase: 'pending' as const,
        label: pendingOperation,
        instruction: 'Applying the Project change…',
        cancellable: false,
      };
    }

    const readyOperation = movingModelInstance
      ? `Moving ${movingModelInstance.name}`
      : placingPhysicsSensor
        ? `${placingPhysicsSensor.operation === 'move' ? 'Moving' : 'Placing'} ${placingPhysicsSensor.sensor.name}`
      : placementModel
        ? `Placing ${placementModel.modelName}`
        : placementCharacter
          ? `Placing ${placementCharacter.name}`
          : placementFarmBot
            ? `Placing ${placementFarmBot.name}`
            : bedPlacementActive
              ? `Placing ${bedPlacementDraft.name || 'Bed'}`
              : plantingPlacementActive
                ? `Placing ${plantingOptions.find(
                    (plant) => String(plant.id) === plantingPlacementDraft.plantId,
                  )?.commonName ?? 'Planting'}`
                : null;

    return readyOperation
      ? {
          phase: 'ready' as const,
          label: readyOperation,
          instruction: placingPhysicsSensor
            ? placingPhysicsSensor.operation === 'move'
              ? 'Click a Scene surface to move this Sensor Cuboid. Its Y rotation stays visible in the guide.'
              : 'Click a Scene surface to place the base of this vertical Sensor Cuboid. Its Y rotation stays visible in the guide.'
            : placementModel
            ? 'Choose a destination in the active 3D Scene or 2D Map.'
            : 'Click the 3D Scene ground to choose its position.',
          cancellable: true,
        }
      : null;
  }, [
    bedPlacementActive,
    bedPlacementDraft.name,
    deletingBedMarkerId,
    deletingCharacterMarkerId,
    deletingFarmBotMarkerId,
    deletingModelInstanceId,
    deletingPlantingMarkerId,
    movingModelInstance,
    placingPhysicsSensor,
    placementCharacter,
    placementFarmBot,
    placementModel,
    placingBed,
    placingCharacter,
    placingFarmBot,
    placingModel,
    placingPlanting,
    plantingOptions,
    plantingPlacementActive,
    plantingPlacementDraft.plantId,
    updatingBedMarkerId,
    updatingCharacterMarkerId,
    updatingFarmBotMarkerId,
    updatingModelInstanceId,
    updatingPlantingMarkerId,
    updatingPhysicsSensorMarkerId,
  ]);

  const cancelActiveSceneOperation = useCallback(() => {
    if (!activeSceneOperation?.cancellable) return;
    setMovingModelInstance(null);
    setPlacementModel(null);
    setPlacementScaleMultiplier(String(calibratedThreeDModelPlacementMultiplier(placementModel, metersPerSceneUnit) ?? 1));
    if (projectTourLibrary !== 'models') setPlacementModelRole('object');
    setPlacementCharacter(null);
    setPlacementFarmBot(null);
    setBedPlacementActive(false);
    setPlantingPlacementActive(false);
    setPlacingPhysicsSensor(null);
  }, [activeSceneOperation, metersPerSceneUnit, placementModel, projectTourLibrary]);
  
  // ✅ Live Data Status Indicator
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const { dataAge, isStale } = useDataFreshness(lastUpdated);
  
  // All four views share the same active Project and retained Scene owners.
  const routeViewMode = resolveSceneViewMode(searchParams.get('view'));
  const { viewMode, setViewMode, surface: sceneSurfaceRef, presentation: sceneSurfacePresentation } = useSceneSurfaceMode(routeViewMode);
  useEffect(() => { setViewMode(routeViewMode); }, [projectIdParam, routeViewMode, setViewMode]);

  const [designHistoryHost, setDesignHistoryHost] = useState<HTMLDivElement | null>(null);
  const [designAssetsHost, setDesignAssetsHost] = useState<HTMLDivElement | null>(null);
  const [designDetailsHost, setDesignDetailsHost] = useState<HTMLDivElement | null>(null);
  const [designDetailsSelection, setDesignDetailsSelection] = useState<{ projectId: string; id: string; side?: 'front' | 'back' } | null>(null);
  const [designActionsBusy, setDesignActionsBusy] = useState(false);
  // Editable client drafts are keyed by Project. They are hydrated from the API's
  // projectContext.architecture, backed by project.config JSONB on the server.
  const architectureDrafts = useRef(new Map<string, ProjectArchitectureDraft>());
  const [estimateProjectId, setEstimateProjectId] = useState<string | null>(null);
  const openEstimate = canEditProject && !loading ? () => setEstimateProjectId(selectedProjectId) : undefined;
  const [, renderArchitecture] = useState(0);
  const [architectureFrame, setArchitectureFrame] = useState<{ projectId: string; id: string; sequence: number } | null>(null);
  const [architecturePreview, setArchitecturePreview] = useState<DesignDocument | null>(null);
  const [architectureVisibility, setArchitectureVisibility] = useState<{ levelId?: string | string[]; showRoofs: boolean }>({ showRoofs: true });
  const [architectureSaveError, setArchitectureSaveError] = useState('');
  const [lastProjectSaveId, setLastProjectSaveId] = useState<string | null>(null);
  const projectSaveBusy = useRef(false);
  const architectureKey = selectedProjectId ?? '';
  if (!architectureDrafts.current.has(architectureKey)) architectureDrafts.current.set(architectureKey, projectArchitectureDraft());
  const architectureDraft = architectureDrafts.current.get(architectureKey)!;
  const pendingMaterialFocus = useRef<{
    projectId: string;
    id: string;
  } | null>(null);
  useEffect(() => {
    const pending = pendingMaterialFocus.current;
    if (!pending) return;
    if (pending.projectId !== selectedProjectId || pending.id !== architectureDraft.selected || viewMode !== '3d') {
      pendingMaterialFocus.current = null;
      return;
    }
    if (!isThreeDPresentationComplete) return;
    pendingMaterialFocus.current = null;
    const asset = architectureAssets(architectureDraft.history.present).find(item => item.id === pending.id);
    if (!asset) return;
    setSensorFocusPosition({
      x: asset.position.x / metersPerSceneUnit,
      y: asset.position.y / metersPerSceneUnit,
      z: asset.position.z / metersPerSceneUnit,
    });
    setSensorFocusRequest(value => value + 1);
  }, [architectureDraft.selected, architectureDraft.history.present, selectedProjectId, viewMode, isThreeDPresentationComplete, metersPerSceneUnit]);
  const designWorkspace = architectureDraft.workspace ?? defaultDesignWorkspace();
  const changeArchitecture = useCallback((update: (draft: ProjectArchitectureDraft) => ProjectArchitectureDraft) => {
    if (!canEditProject || !selectedProjectId || loading) return;
    const current = architectureDrafts.current.get(selectedProjectId)!;
    const next = reconcileArchitectureSelection(update(current));
    architectureDrafts.current.set(selectedProjectId, next);
    const before = current.history.present;
    const after = next.history.present;
    if (viewMode === 'design' && after !== before &&
        !current.history.future.includes(after) && !current.history.past.includes(after) &&
        (after.walls.length > before.walls.length || after.floors.length > before.floors.length)) {
      setTourFrameRequest({
        projectId: Number(selectedProjectId),
        design: 'auto',
      });
    }
    renderArchitecture(value => value + 1);
  }, [selectedProjectId, canEditProject, loading, viewMode]);
  const selectArchitecture = useCallback((selected: string | null) => {
    if (typeof window !== 'undefined' && !window.dispatchEvent(new Event('threed:design:model-selection', { cancelable: true }))) return false;
    if (!selectedProjectId) return;
    const current = architectureDrafts.current.get(selectedProjectId)!;
    if (selected) {
      const levelId = entityLevelId(current.history.present, selected);
      if (!levelId || current.workspace?.lockedLevelIds?.includes(levelId)) return false;
    }
    setSelectedMarker(null);
    if (selected) setIsTerrainDetailsOpen(false);
    setSelectedIncident(null);
    setSensorInspector(null);
    setGroupInspector(null);
    groundMapInspector?.setOpen(false);
    architectureDrafts.current.set(selectedProjectId, { ...current, selected, workspace: { ...(current.workspace ?? defaultDesignWorkspace()), selectedEntityId: selected, ...(selected ? { sections: { ...(current.workspace ?? defaultDesignWorkspace()).sections, [`threed:details:v1:design:${selectedProjectId}:selected-properties`]: true } } : {}) } }); renderArchitecture(value => value + 1);
    return true;
  }, [selectedProjectId, groundMapInspector?.setOpen]);
  useEffect(() => {
    setDesignDetailsSelection(current => current && (current.id !== architectureDraft.selected || current.projectId !== selectedProjectId) ? null : current);
  }, [selectedProjectId, architectureDraft.selected]);
  const showArchitecture = useCallback((levelId: string | string[] | undefined, showRoofs: boolean) => setArchitectureVisibility(current => current.levelId === levelId && current.showRoofs === showRoofs ? current : { levelId, showRoofs }), []);
  useEffect(() => { setArchitectureFrame(null); setArchitecturePreview(null); setArchitectureSaveError(''); setLastProjectSaveId(null); projectSaveBusy.current = false; }, [selectedProjectId]);
  const [designVisited, setDesignVisited] = useState(routeViewMode === 'design');
  function openDesignDetailsCard(id: string, side?: 'front' | 'back') {
    if (!selectedProjectId || loading || transform.session || activeSceneOperation || selectArchitecture(id) !== true) return;
    setDesignVisited(true);
    setDesignDetailsSelection({
      projectId: selectedProjectId,
      id,
      side,
    });
  }
  const sceneViewMode = viewMode === 'design' ? '3d' : viewMode;
  const [hasOpenedThreeD, setHasOpenedThreeD] = useState(false);
  useEffect(() => {
    if (!loading && selectedProjectId && sceneViewMode !== '2d') setHasOpenedThreeD(true);
  }, [loading, selectedProjectId, sceneViewMode]);
  useEffect(() => { if (viewMode === 'design') setDesignVisited(true); }, [viewMode]);
  const {
    containerRef,
    panelHeight,
    setPanelHeight,
  } = useCombinedMapPanelResize();

  useEffect(() => {
    if (!activeSceneOperation?.cancellable) return;
    const cancelWithEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      cancelActiveSceneOperation();
    };
    document.addEventListener('keydown', cancelWithEscape);
    return () => document.removeEventListener('keydown', cancelWithEscape);
  }, [activeSceneOperation, cancelActiveSceneOperation]);

  const [selectedIncident, setSelectedIncident] = useState<any>(null);
  const [selectedMarker, setSelectedMarker] = useState<any>(null);
  const [groupInspector, setGroupInspector] = useState<string | null>(null);
  const [sensorInspector, setSensorInspector] = useState<{ ownerId: string; sensorId: string; draftOptions?: PhysicsSensorDraftOptions } | null>(null);
  const [sensorPicker, setSensorPicker] = useState<{ projectId: string; groupId: string } | null>(null);
  useEffect(() => { setSensorInspector(null); setGroupInspector(null); setIsTerrainDetailsOpen(false); setIsTerrainOpen(false); groundMapInspector?.setOpen(false); }, [selectedProjectId, groundMapInspector?.setOpen]);

  const [controlledCharacterId, setControlledCharacterId] = useState<number | null>(null);
  const [liveControlledCharacterPosition, setLiveControlledCharacterPosition] =
    useState<{
      characterId: number;
      position: { x: number; y: number; z: number };
    } | null>(null);
  const [cameraMode, setCameraMode] = useState<string>('stationary');
  const [focusRequest, setFocusRequest] = useState(0);
  const [starterGroundMapRequest, setStarterGroundMapRequest] = useState<StarterGroundMapRequest>();
  const [characterFocusRequest, setCharacterFocusRequest] = useState<ThreeDCharacterFocusRequest | null>(null);
  const [actionTarget, setActionTarget] = useState<ThreeDActionTarget | null>(null);
  const [actionTargetFocusRequest, setActionTargetFocusRequest] = useState(0);
  const [orchestrationStatus, setOrchestrationStatus] =
    useState<ThreeDOrchestrationLifecycleState | null>(null);
  const [layers] = useState<MapLayerConfig>(getDefaultLayers());
  const projectMarkerSnapshotProviderRef =
    useRef<ProjectThreeDMarkerSnapshotProvider | null>(null);
  const projectThreeDViewStateProviderRef = useRef<ProjectThreeDViewStateProvider | null>(null);
  const projectMapViewStateProviderRef = useRef<ProjectMapViewStateProvider | null>(null);
  const lastProjectThreeDViewStateRef = useRef<ReturnType<ProjectThreeDViewStateProvider> | undefined>(undefined);
  const lastProjectMapViewStateRef = useRef<ReturnType<ProjectMapViewStateProvider> | undefined>(undefined);
  const [projectSetup, setProjectSetup] = useState<import('@/libraries/services/threed/markers/project-view-state-core').ProjectSetup>();
  const [initialProjectViewState, setInitialProjectViewState] =
    useState<ThreeDProjectViewState | null>(null);
  const projectConfigurationRef = useRef<{ projectId: string; stamp: ProjectConfigurationStamp } | null>(null);
  const savedMultimediaWorkspace = projectConfigurationRef.current?.projectId === selectedProjectId
    ? initialProjectViewState?.multimedia
    : undefined;
  const runtimeMarkerPositionResolverRef =
    useRef<ThreeDRuntimeMarkerPositionResolver | null>(null);

  useEffect(() => {
    if (!initialProjectViewState) return;
    lastProjectThreeDViewStateRef.current = initialProjectViewState.threeD;
    lastProjectMapViewStateRef.current = initialProjectViewState.map;
  }, [initialProjectViewState]);

  const handleRejectedProjectMarkerDelete = useCallback(async (recordId: number) => {
    try {
      const response = await fetch(
        `/api/project/threed-markers?id=${recordId}&snapshotOnly=1`,
        { method: 'DELETE' },
      );
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `Saved marker removal failed (${response.status})`);
      }
      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { removeRecordIds: [recordId] },
      }));
      showToastRef.current('Invalid saved ThreeD marker removed; source asset preserved', 'success');
    } catch (error) {
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to remove saved ThreeD marker',
        'error',
      );
    }
  }, []);

  const handleRejectedCharacterMarkerRepair = useCallback(async (recordId: number) => {
    const raw = data.threed.raw;
    const marker = raw?.projectThreedMarkers?.find(
      (candidate) => Number(candidate.id) === recordId && candidate.markerType === 'characters',
    );
    const character = raw?.characters?.find(
      (candidate: Record<string, unknown>) => Number(candidate.id) === Number(marker?.sourceAssetId),
    ) as Record<string, unknown> | undefined;
    if (!marker || !character) {
      showToastRef.current('Character source position is unavailable', 'error');
      return;
    }

    try {
      const response = await fetch(`/api/project/threed-markers?id=${recordId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          markerType: 'characters',
          positionX: Number(character.positionX ?? 0),
          positionY: Number(character.positionY ?? 0),
          positionZ: Number(character.positionZ ?? 0),
          rotation: Number(marker.data?.rotation ?? character.rotation ?? 0),
          scaleMultiplier: Number(marker.data?.scaleMultiplier ?? 1),
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `Character position repair failed (${response.status})`);
      }
      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { upsert: [result.data as ProjectThreeDMarkerRecord] },
      }));
      showToastRef.current('Character restored to its source position', 'success');
    } catch (error) {
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to restore Character position',
        'error',
      );
    }
  }, [data.threed.raw]);

  const handleProjectMarkerSnapshotProviderChange = useCallback((
    provider: ProjectThreeDMarkerSnapshotProvider | null,
  ) => {
    projectMarkerSnapshotProviderRef.current = provider;
  }, []);

  const handleProjectThreeDViewStateProviderChange = useCallback((
    provider: ProjectThreeDViewStateProvider | null,
  ) => {
    if (!provider && projectThreeDViewStateProviderRef.current) {
      lastProjectThreeDViewStateRef.current = projectThreeDViewStateProviderRef.current();
    }
    projectThreeDViewStateProviderRef.current = provider;
  }, []);

  const handleProjectMapViewStateProviderChange = useCallback((
    provider: ProjectMapViewStateProvider | null,
  ) => {
    if (!provider && projectMapViewStateProviderRef.current) {
      lastProjectMapViewStateRef.current = projectMapViewStateProviderRef.current();
    }
    projectMapViewStateProviderRef.current = provider;
  }, []);

  const handleRuntimeMarkerPositionResolverChange = useCallback((
    resolver: ThreeDRuntimeMarkerPositionResolver | null,
  ) => {
    runtimeMarkerPositionResolverRef.current = resolver;
  }, []);

  const resolveRuntimeMarkerPosition = useCallback<ThreeDRuntimeMarkerPositionResolver>((
    moduleType,
    assetId,
  ) => runtimeMarkerPositionResolverRef.current?.(moduleType, assetId) ?? null, []);

  const openModelLibrary = useCallback(async (
    initialRole: 'object' | 'environment' = 'object',
    selectModelId?: number,
    { fromProjectTour = false, fromProjectAssets = false, categorySlug }: {
      fromProjectTour?: boolean;
      fromProjectAssets?: boolean;
      categorySlug?: string;
    } = {},
  ) => {
    setModelLibraryFromAssets(fromProjectAssets);
    setProjectTourLibrary(fromProjectTour ? 'models' : null);
    const initialCategory = initialRole === 'environment'
      ? MAPS_MODEL_CATEGORY_SLUG
      : fromProjectAssets ? STARTER_OBJECTS_CATEGORY_SLUG
      : selectModelId !== undefined ? 'all'
      : NATURALISTIC_LIBRARY_SLUG;
    // Project Assets sends "all" for its generic Add Model action.
    const genericAdd = fromProjectAssets && categorySlug === 'all' && selectModelId === undefined;
    setLibraryCategorySlug(genericAdd ? NATURALISTIC_LIBRARY_SLUG : categorySlug ?? initialCategory);
    if (fromProjectTour || fromProjectAssets || initialCategory === NATURALISTIC_LIBRARY_SLUG) {
      setLibraryModelSearch('');
      setInspectedLibraryModelId(null);
    }
    setIsProjectAssetsOpen(false);
    setIsSetupMenuOpen(false);
    setIsSceneAddMenuOpen(false);
    setIsFarmBotLibraryOpen(false);
    setPlacementFarmBot(null);
    setIsCharacterLibraryOpen(false);
    setPlacementCharacter(null);
    setIsBedPlacementOpen(false);
    setBedPlacementActive(false);
    setIsPlantingPlacementOpen(false);
    setPlantingPlacementActive(false);
    setIsModelLibraryOpen(true);
    setPlacementModelRole(initialRole);
    setIsProjectSummaryOpen(false);
    if (loadingLibraryModels) return false;

    setLoadingLibraryModels(true);
    try {
      const models: ThreeDModelLibraryItem[] = [];
      let offset = 0;
      let total = Infinity;
      while (offset < total) {
        const response = await fetch(`/api/threed/models?scope=library&limit=100&offset=${offset}`, {
          cache: 'no-store',
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.success || !Array.isArray(result.data)) {
          throw new Error(result?.error || `Model Library failed (${response.status})`);
        }
        const pageTotal = result.pagination?.total;
        if (!Number.isSafeInteger(pageTotal) || pageTotal < 0) {
          throw new Error('Model Library pagination is unavailable. Please retry.');
        }
        total = pageTotal;
        if (result.data.length === 0) {
          if (offset < total) throw new Error('Model Library changed while loading. Please reopen it.');
          break;
        }
        models.push(...result.data);
        offset += result.data.length;
      }
      const uniqueModels = Array.from(new Map(models.map(model => [model.id, model])).values());
      setLibraryModels(uniqueModels);
      let selectedReady = selectModelId === undefined;
      if (selectModelId !== undefined) {
        const created = uniqueModels.find(model => model.id === selectModelId);
        if (created && created.libraryReadiness.status === 'ready') {
          setInspectedLibraryModelId(created.id);
          setPlacementScaleMultiplier(String(calibratedThreeDModelPlacementMultiplier(created, metersPerSceneUnit) ?? 1));
          setPlacementModel(created);
          selectedReady = true;
        }
      }
      return selectedReady;
    } catch (error) {
      console.error('Failed to load ThreeD Model Library', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to load ThreeD Model Library',
        'error',
      );
      return false;
    } finally {
      setLoadingLibraryModels(false);
    }
  }, [loadingLibraryModels, metersPerSceneUnit]);

  const createSceneShape = useCallback(async (name: string, shape: ModelFallbackShape) => {
    if (!selectedProjectId || !placementThreedId) throw new Error('Choose a Project with a ThreeD module.');
    const response = await fetch('/api/threed/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        modelName: name,
        modelType: 'procedural',
        filePath: '',
        isActive: true,
        status: 'active',
        isLibraryItem: true,
        isPublic: false,
        isDefault: false,
        scale: '1.0',
        metadata: { fallbackShape: shape },
      }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success || !Number.isSafeInteger(result.data?.id)) {
      throw new Error(result?.error || 'Could not save the Shape Model.');
    }
    const readyToPlace = await openModelLibrary('object', result.data.id);
    showToastRef.current(readyToPlace
      ? 'Shape Model saved. Click the Scene to place it.'
      : 'Shape Model saved. Open Models to place it when the Library is ready.', 'success');
  }, [openModelLibrary, placementThreedId, selectedProjectId]);

  const beginModelLibraryPlacement = useCallback((model: ThreeDModelLibraryItem) => {
    if (!placementThreedId || placingModel) return;
    if (model.libraryReadiness.status !== 'ready') {
      showToastRef.current('Configure this Model before placing it in a Project.', 'error');
      setInspectedLibraryModelId(model.id);
      return;
    }
    if (inspectedLibraryModelId !== model.id) {
      setPlacementScaleMultiplier(String(calibratedThreeDModelPlacementMultiplier(model, metersPerSceneUnit) ?? 1));
    }
    setInspectedLibraryModelId(model.id);
    setPlacementModel(model);
  }, [inspectedLibraryModelId, metersPerSceneUnit, placementThreedId, placingModel]);

  const inspectModelLibraryItem = useCallback((modelId: number | null) => {
    if (modelId !== inspectedLibraryModelId) {
      const model = libraryModels.find(item => item.id === modelId);
      setPlacementScaleMultiplier(String(calibratedThreeDModelPlacementMultiplier(model, metersPerSceneUnit) ?? 1));
    }
    setInspectedLibraryModelId(modelId);
  }, [inspectedLibraryModelId, libraryModels, metersPerSceneUnit]);

  const beginCharacterLibraryPlacement = useCallback((character: ThreeDCharacterLibraryItem) => {
    setPlacementCharacter(character);
    setViewMode(current => current === '2d' ? '3d' : current);
  }, [setViewMode]);

  const openCharacterLibrary = useCallback(async (
    copy?: ThreeDCharacterLibraryItem,
    { fromProjectTour = false, fromProjectAssets = false }: {
      fromProjectTour?: boolean;
      fromProjectAssets?: boolean;
    } = {},
  ) => {
    setCharacterLibraryFromAssets(fromProjectAssets);
    setProjectTourLibrary(fromProjectTour ? 'characters' : null);
    setIsProjectAssetsOpen(false);
    setIsSetupMenuOpen(false);
    setIsSceneAddMenuOpen(false);
    setIsFarmBotLibraryOpen(false);
    setPlacementFarmBot(null);
    setIsModelLibraryOpen(false);
    setPlacementModel(null);
    if (copy) beginCharacterLibraryPlacement(copy);
    else setPlacementCharacter(null);
    setIsBedPlacementOpen(false);
    setBedPlacementActive(false);
    setIsPlantingPlacementOpen(false);
    setPlantingPlacementActive(false);
    setIsCharacterLibraryOpen(true);
    setIsProjectSummaryOpen(false);
    if (copy || loadingLibraryCharacters || (libraryCharacters.length > 0 && !characterLibraryNeedsRefresh.current)) return;

    setLoadingLibraryCharacters(true);
    setCharacterLibraryLoadFailed(false);
    characterLibraryNeedsRefresh.current = false;
    try {
      const characters = new Map<number, ThreeDCharacterLibraryItem>();
      let offset = 0;
      let total = Infinity;
      while (offset < total) {
        const response = await fetch(`/api/threed/characters?scope=library&limit=100&offset=${offset}`, { cache: 'no-store' });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.success || !Array.isArray(result.data)) {
          throw new Error(result?.error || `Character Library failed (${response.status})`);
        }
        total = result.pagination?.total;
        if (!Number.isSafeInteger(total) || total < 0 || (!result.data.length && offset < total)) {
          throw new Error('Character Library changed while loading. Please reopen it.');
        }
        for (const character of result.data as ThreeDCharacterLibraryItem[]) characters.set(character.id, character);
        offset += result.data.length;
      }
      setLibraryCharacters(Array.from(characters.values()));
    } catch (error) {
      characterLibraryNeedsRefresh.current = true;
      setCharacterLibraryLoadFailed(true);
      console.error('Failed to load ThreeD Character Library', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to load ThreeD Character Library',
        'error',
      );
    } finally {
      setLoadingLibraryCharacters(false);
    }
  }, [beginCharacterLibraryPlacement, libraryCharacters.length, loadingLibraryCharacters]);

  const openFarmBotLibrary = useCallback(async () => {
    setIsProjectAssetsOpen(false);
    setIsSetupMenuOpen(false);
    setIsSceneAddMenuOpen(false);
    setIsModelLibraryOpen(false);
    setPlacementModel(null);
    setIsCharacterLibraryOpen(false);
    setPlacementCharacter(null);
    setIsBedPlacementOpen(false);
    setBedPlacementActive(false);
    setIsPlantingPlacementOpen(false);
    setPlantingPlacementActive(false);
    setIsFarmBotLibraryOpen(true);
    setIsProjectSummaryOpen(false);
    if (libraryFarmBots.length > 0 || loadingLibraryFarmBots) return;

    setLoadingLibraryFarmBots(true);
    try {
      setLibraryFarmBots(await readActiveFarmBots());
    } catch (error) {
      console.error('Failed to load ThreeD FarmBot Library', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to load ThreeD FarmBot Library',
        'error',
      );
    } finally {
      setLoadingLibraryFarmBots(false);
    }
  }, [libraryFarmBots.length, loadingLibraryFarmBots]);

  const openPlantingPlacement = useCallback(async (source?: { id: number; name: string; instanceId: number }) => {
    if (placingPlantingRef.current) return;
    if (source) {
      const marker = data.threed.raw?.projectThreedMarkers?.find(row =>
        row.id === source.instanceId && row.markerType === 'models' && row.sourceAssetId === source.id);
      if (!marker) return;
      setPlacementThreedId(Number(marker.threedId));
      setSelectedMarker(null);
      setPlantingPlacementDraft({
        plantId: '',
        bedId: '',
        quantity: '1',
        spacingInches: '',
        modelScale: '1',
      });
    }
    setPlantingSource(source);
    setPlantingPlacementActive(false);
    setPlantingOptions([]);
    setPlantLoadFailed(false);
    plantRequest.current?.abort();
    const request = new AbortController();
    plantRequest.current = request;
    setIsProjectAssetsOpen(false);
    setIsSetupMenuOpen(false);
    setIsSceneAddMenuOpen(false);
    setIsFarmBotLibraryOpen(false);
    setPlacementFarmBot(null);
    setIsCharacterLibraryOpen(false);
    setPlacementCharacter(null);
    setIsModelLibraryOpen(false);
    setPlacementModel(null);
    setIsBedPlacementOpen(false);
    setBedPlacementActive(false);
    setIsPlantingPlacementOpen(true);
    setIsProjectSummaryOpen(false);
    setLoadingPlantingOptions(true);
    try {
      const plants = await readPlantingOptions(request.signal, source?.id);
      if (request.signal.aborted) return;
      setPlantingOptions(plants);
      setPlantingPlacementDraft(current => ({
        ...current,
        plantId: !source && plants.some(plant => String(plant.id) === current.plantId)
          ? current.plantId
          : source && plants.length !== 1 ? '' : String(plants[0]?.id ?? ''),
      }));
    } catch {
      if (request.signal.aborted) return;
      setPlantLoadFailed(true);
      showToastRef.current('Unable to load active Plants. Reopen placement to retry.', 'error');
    } finally {
      if (!request.signal.aborted) setLoadingPlantingOptions(false);
    }
  }, [data.threed.raw]);

  const openBedPlacement = useCallback(() => {
    setIsProjectAssetsOpen(false);
    setIsSetupMenuOpen(false);
    setIsSceneAddMenuOpen(false);
    setIsFarmBotLibraryOpen(false);
    setPlacementFarmBot(null);
    setIsCharacterLibraryOpen(false);
    setPlacementCharacter(null);
    setIsModelLibraryOpen(false);
    setPlacementModel(null);
    setIsPlantingPlacementOpen(false);
    setPlantingPlacementActive(false);
    setIsBedPlacementOpen(true);
    setIsProjectSummaryOpen(false);
  }, []);

  const startHomeTour = projectIdParam === selectedProjectId && searchParams.get('start') === 'Home Design';
  const projectTour = useMemo<ProjectTourPreferences>(() => tourDraft ?? initialProjectViewState?.projectTour ?? {
    guide: startHomeTour ? 'home' : 'scene',
    stepIndex: 0,
    showPointers: true,
  }, [tourDraft, initialProjectViewState, startHomeTour]);

  const captureProjectWorkspace = useCallback((): ThreeDProjectViewState => {
      const currentThreeDView = projectThreeDViewStateProviderRef.current?.()
        ?? lastProjectThreeDViewStateRef.current
        ?? initialProjectViewState?.threeD;
      const currentMapView = projectMapViewStateProviderRef.current?.()
        ?? lastProjectMapViewStateRef.current
        ?? initialProjectViewState?.map;
      if (currentThreeDView) lastProjectThreeDViewStateRef.current = currentThreeDView;
      if (currentMapView) lastProjectMapViewStateRef.current = currentMapView;
      return {
        version: PROJECT_VIEW_STATE_VERSION,
        savedAt: new Date().toISOString(),
        multimedia: {
          open: !!selectedProjectId && multimediaProjectId === selectedProjectId,
          ...(multimediaWorkspaceProviderRef.current?.() ?? { albumId: null, trackId: null }),
        },
        viewMode,
        design: architectureDrafts.current.get(selectedProjectId ?? '')?.workspace ?? defaultDesignWorkspace(),
        panelHeight,
        cameraMode: cameraMode as ThreeDProjectViewState['cameraMode'],
        ...(currentThreeDView ? { threeD: currentThreeDView } : {}),
        ...(currentMapView ? { map: currentMapView } : {}),
        workspace: {
          selectedMarkerId: selectedMarker?.id ?? null,
          inspector: groundMapInspector?.open ? { kind: 'ground', id: null } : groupInspector ? { kind: 'group', id: groupInspector } : sensorInspector && sensorInspector.sensorId !== '__new__' ? { kind: 'sensor', id: sensorInspector.sensorId } : { kind: 'asset', id: selectedMarker?.id ?? null },
          // Persist the open workspace independently of transient toolbar dropdowns.
          panel: isProjectAssetsOpen ? 'assets' : isModelLibraryOpen ? 'models' : 'none',
          assetSearch: projectAssetSearch,
          assetType: projectAssetType,
        },
        projectTourOpen: isProjectSetupOpen,
        projectTour,
        overlayPositions,
        scenario: { ...scenarioPanelState, panelOpen: isScenariosOpen },
      };
  }, [cameraMode, initialProjectViewState, panelHeight, selectedProjectId, viewMode, selectedMarker, sensorInspector, groupInspector, groundMapInspector?.open, isProjectAssetsOpen, isModelLibraryOpen, projectAssetSearch, projectAssetType, scenarioPanelState, isScenariosOpen, isProjectSetupOpen, projectTour, overlayPositions, multimediaProjectId]);
  const workspaceFeedback = useWorkspaceSaveFeedback(
    `${selectedProjectId}:${initialProjectViewState?.savedAt ?? 'new'}`,
    Boolean(selectedProjectId && canEditProject && !loading && (viewMode === '2d' || isThreeDPresentationComplete) && !sensorGroupsWorkspace?.loading),
    captureProjectWorkspace,
    () => {
      const pending: ('map' | 'threeD' | 'multimedia')[] = [];
      if (viewMode !== '2d' && !projectThreeDViewStateProviderRef.current) pending.push('threeD');
      if ((viewMode === '2d' || viewMode === 'combined') && !projectMapViewStateProviderRef.current) pending.push('map');
      if (!multimediaWorkspaceProviderRef.current) pending.push('multimedia');
      return pending;
    },
  );

  const captureProjectSnapshot = useCallback((includeDormantMembers = false) => {
    if (!selectedProjectId || loading) throw new Error('Project data is still loading. Wait for it to finish before saving.');
    const provider = projectMarkerSnapshotProviderRef.current;
    if (!provider) throw new Error('Project Scene data is not ready. Wait for loading to finish before saving.');
    const configuration = projectConfigurationRef.current;
    if (configuration?.projectId !== selectedProjectId) throw new Error('Project settings are still loading. Wait before saving.');
    const capturedDraft = architectureDrafts.current.get(selectedProjectId)!;
    if (capturedDraft.estimateConflict) throw new Error('Review the newer saved estimate in Project Assets → Materials & Estimates before saving.');
    const document = capturedDraft.history.present;
    const markers = provider().map(marker => {
      const moved = capturedDraft.modelPositions?.[marker.markerId];
      return moved && marker.moduleType === 'models' ? {
        ...marker,
        position: { ...marker.position, x: moved.x, z: moved.z },
        positionSource: 'runtime' as const,
        data: { ...marker.data, positionX: moved.x, positionZ: moved.z },
      } : marker;
    });
    const currentEntities = new Set([...document.walls, ...document.floors, ...document.roofs, ...document.openings, ...document.roofOpenings, ...(document.stairs ?? [])].map(entity => entity.id));
    const currentModels = new Set(markers.filter(marker => marker.moduleType === 'models').map(marker => marker.markerId));
    const groups = (capturedDraft.groups ?? []).map(group => ({
      ...group,
      entityIds: group.entityIds.filter(id => currentEntities.has(id)),
      markerIds: includeDormantMembers ? group.markerIds : group.markerIds.filter(id => currentModels.has(id)),
    })).filter(group => group.entityIds.length + group.markerIds.length > 0);
    const groupsChanged = JSON.stringify(groups) !== (capturedDraft.savedGroups ?? '[]');
    return {
      capturedDraft,
      groups,
      snapshot: {
        markers,
        architecture: { version: 1 as const, document },
        ...(capturedDraft.estimate && (includeDormantMembers || JSON.stringify(capturedDraft.estimate) !== capturedDraft.savedEstimate)
          ? { estimate: parseEstimate(capturedDraft.estimate) } : {}),
        viewState: captureProjectWorkspace(),
        ...(groupsChanged ? { groups } : {}),
        terrain: projectTerrain?.placement ?? null,
        expectedConfiguration: configuration.stamp,
      },
    };
  }, [captureProjectWorkspace, loading, projectTerrain, selectedProjectId]);

  const handleSaveThreeDProject = useCallback(async () => {
    if (!selectedProjectId || !canEditProject || savingProjectMarkers || projectSaveBusy.current || placingModelRef.current || placingCharacterRef.current) return;
    if (physicsSensorSaveBusy.current || placingPhysicsSensor) {
      showToastRef.current('Finish placing or saving the Sensor before saving the Project.', 'error');
      return;
    }
    if (unconfirmedModelCopies.current.has(selectedProjectId)) {
      showToastRef.current('Reload this Project before saving so the Model copy can be confirmed.', 'error');
      return;
    }
    const requestId = ++saveRequestRef.current;
    projectSaveBusy.current = true; setArchitectureSaveError('');
    setSavingProjectMarkers(true);
    try {
      const saveSensor = pendingPhysicsSensorSave.current;
      if (saveSensor && !await saveSensor()) {
        throw new Error('The Sensor edit could not be saved. Your draft is still open.');
      }
      if (saveRequestRef.current !== requestId) return;
      const { capturedDraft, groups, snapshot } = captureProjectSnapshot();
      const { architecture, viewState } = snapshot;
      const unconfirmed = 'Save unconfirmed. Keep this tab open and check the Project in another tab before retrying.';
      const response = await fetch('/api/project/threed-markers', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: Number(selectedProjectId),
          ...snapshot,
        }),
      }).catch(() => {
        throw new Error(typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'You appear offline. Keep this tab open. Reconnect and check the saved Project before retrying.'
          : unconfirmed);
      });
      const result = await response.json().catch(() => null);
      if (saveRequestRef.current !== requestId) return;
      if (response.status === 401) {
        throw new Error('Sign in again in another tab with the same account. Keep this draft open, then retry Save Project.');
      }
      if (response.status === 403 || response.status === 404) {
        throw new Error('Project access unavailable. Keep this draft open and check your account and Project access before retrying.');
      }
      if (!result || (response.ok && typeof result.success !== 'boolean')) throw new Error(unconfirmed);
      if (!response.ok || !result.success) {
        throw new Error(result?.error || `Project save failed (${response.status})`);
      }
      if (result.data?.projectId !== Number(selectedProjectId) || !result.data?.architecture
        || JSON.stringify(parseProjectArchitecture(result.data.architecture)) !== JSON.stringify(parseProjectArchitecture(architecture))) {
        throw new Error('Project Save did not confirm the architectural content. Keep this draft open and compare the saved Project in another tab.');
      }
      if (!confirmsProjectMarkerSnapshot(snapshot.markers, result.data.markers)) {
        throw new Error('Project Save could not confirm the saved placements. Keep this draft open and compare placements in another tab.');
      }
      if (snapshot.groups && JSON.stringify(result.data.groups) !== JSON.stringify(groups)) throw new Error('Project Save did not confirm ThreeD Groups.');
      if (snapshot.estimate && JSON.stringify(parseEstimate(result.data.estimate)) !== JSON.stringify(snapshot.estimate)) {
        throw new Error('Project Save did not confirm the estimate. Your draft is retained.');
      }
      if (!confirmsTerrainPlacement(projectTerrain?.placement ?? null, result.data?.terrain)) {
        throw new Error('Project Save did not confirm the Terrain placement. Your draft is retained.');
      }
      const confirmed = projectTerrain && !projectTerrain.placement.id ? {
        ...projectTerrain,
        placement: {
          ...projectTerrain.placement,
          id: result.data.terrain.id,
        },
      } : projectTerrain;
      setSavedProjectTerrain(confirmed);
      if (confirmed && confirmed !== projectTerrain) {
        // Adopt the new ID without replacing placement edits made during Save.
        setProjectTerrain(active => {
          if (active === projectTerrain) return confirmed;
          if (!active || active.placement.id
            || active.placement.threedId !== confirmed.placement.threedId
            || active.placement.terrainId !== confirmed.placement.terrainId
            || active.placement.terrainRevision !== confirmed.placement.terrainRevision) return active;
          return {
            ...active,
            placement: {
              ...active.placement,
              id: confirmed.placement.id,
            },
          };
        });
      }

      setData(current => applyThreeDProjectClientTransaction(current, {
        markers: {upsert: result.data.markers as ProjectThreeDMarkerRecord[]},
      }));
      projectConfigurationRef.current = { projectId: selectedProjectId, stamp: { savedAt: viewState.savedAt, measurementUnits: viewState.design?.measurementUnits ?? snapshot.expectedConfiguration.measurementUnits } };
      const current = architectureDrafts.current.get(selectedProjectId)!;
      const acknowledgedDraft = {
        ...acknowledgeArchitecture(current, result.data.architecture, viewState.design),
        savedEstimate: JSON.stringify(capturedDraft.estimate),
        modelPositions: current.modelPositions === capturedDraft.modelPositions ? undefined : current.modelPositions,
        groups: current.groups === capturedDraft.groups ? groups : current.groups,
        savedGroups: JSON.stringify(groups),
      };
      architectureDrafts.current.set(selectedProjectId, acknowledgedDraft);
      renderArchitecture(value => value + 1);
      const workspaceChanged = workspaceFeedback.acknowledge(viewState);
      const laterEdits = workspaceChanged || architectureIsDirty(acknowledgedDraft)
        || JSON.stringify(latestTerrain.current?.placement ?? null) !== JSON.stringify(projectTerrain?.placement ?? null);
      setLastProjectSaveId(selectedProjectId);
      setLastUpdated(new Date());
      showToastRef.current(
        laterEdits ? 'Project saved. Save again to include newer edits.' : 'ThreeD Project saved',
        laterEdits ? 'info' : 'success',
      );
    } catch (error) {
      if (saveRequestRef.current !== requestId) return;
      console.error('Failed to save ThreeD Project marker snapshot', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      setArchitectureSaveError(error instanceof Error ? error.message : 'Failed to save ThreeD Project');
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to save ThreeD Project',
        'error',
      );
    } finally {
      if (saveRequestRef.current === requestId) { projectSaveBusy.current = false; setSavingProjectMarkers(false); }
    }
  }, [captureProjectSnapshot, workspaceFeedback.acknowledge, canEditProject, savingProjectMarkers, selectedProjectId, projectTerrain, placingPhysicsSensor]);

  // Phase 5A compatibility bridge: establish the orchestration request
  // lifecycle while preserving immediate animation until proximity is gated.
  useEffect(() => {
    const handleOrchestrationRequest = (event: Event) => {
      const request = (event as CustomEvent<ThreeDCharacterOrchestrationRequest>).detail;
      if (!request || request.version !== 1) return;
      setOrchestrationStatus(createThreeDOrchestrationLifecycleState(request, Date.now()));
      window.dispatchEvent(new CustomEvent('garden-character-action', {
        detail: {
          characterId: request.characterId,
          action: request.action,
          target: request.target,
        },
      }));
    };

    window.addEventListener(
      THREED_CHARACTER_ORCHESTRATION_REQUEST_EVENT,
      handleOrchestrationRequest,
    );
    return () => window.removeEventListener(
      THREED_CHARACTER_ORCHESTRATION_REQUEST_EVENT,
      handleOrchestrationRequest,
    );
  }, []);

  useEffect(() => {
    if (!orchestrationStatus || orchestrationStatus.phase !== 'interacting') return;
    const timeout = window.setTimeout(() => {
      setOrchestrationStatus((current) => {
        if (
          !current
          || current.requestId !== orchestrationStatus.requestId
          || current.phase !== 'interacting'
        ) return current;
        return transitionThreeDOrchestrationLifecycleState(current, {
          requestId: orchestrationStatus.requestId,
          phase: 'cancelled',
          changedAt: Date.now(),
        });
      });
    }, 30000);
    return () => window.clearTimeout(timeout);
  }, [orchestrationStatus]);

  // v0.16.2-beta: Manual "zoom + center" request (button in DetailsCard).
  // Set the camera to stationary so any active character camera-follow stops
  // interfering with the requested focus of the newly selected marker.
  const focusCharacter = useCallback((markerId: string) => {
    if (!selectedProjectId) return;
    setCameraMode('stationary');
    setCharacterFocusRequest({ projectId: Number(selectedProjectId), markerId });
  }, [selectedProjectId]);

  const handleZoomCenter = useCallback(() => {
    if (selectedMarker?.type === 'characters') {
      focusCharacter(String(selectedMarker.id));
      return;
    }
    setCameraMode('stationary');
    setFocusRequest((n) => n + 1);
  }, [focusCharacter, selectedMarker?.id, selectedMarker?.type]);

  const handleFocusActionTarget = useCallback(() => {
    if (!actionTarget) return;
    setCameraMode('stationary');
    setActionTargetFocusRequest((n) => n + 1);
  }, [actionTarget]);

  // v0.16.0-delta: Sync RuntimeMarker position when ecctrl character moves
  const handleControlChange = useCallback((_markerId: string, pos: { x: number; y: number; z: number; rotation?: number }, sourceCharacterId?: number) => {
    // Project marker IDs identify instances, not reusable Character records.
    if (typeof sourceCharacterId !== 'number' || !Number.isSafeInteger(sourceCharacterId) || sourceCharacterId <= 0 || sourceCharacterId !== controlledCharacterId
      || ![pos.x, pos.y, pos.z].every(Number.isFinite)) return;
    setSelectedMarker((prev: any) => {
      if (!prev) return prev;
      const isControlledCharacterSelection = (
        prev.type === 'characters' || prev.type === 'character'
      ) && controlledCharacterId != null
        && prev.id === _markerId;
      if (!isControlledCharacterSelection) return prev;
      return { ...prev, position: { ...prev.position, x: pos.x, y: pos.y, z: pos.z },
        data: pos.rotation != null && Number.isFinite(pos.rotation)
          ? { ...prev.data, rotation: pos.rotation } : prev.data };
    });
    setLiveControlledCharacterPosition({
      characterId: sourceCharacterId,
      position: { x: pos.x, y: pos.y, z: pos.z },
    });
  }, [controlledCharacterId]);

  // ✅ Asset type visibility state
  const [visibleAssetTypes] = useState<Set<string>>(
    new Set(['plantings', 'beds', 'characters', 'farmbots', 'models'])
  );

  // ✅ Handle project selection
  const workspaceDirty = architectureIsDirty(architectureDraft) || workspaceFeedback.dirty
    || JSON.stringify(projectTerrain?.placement ?? null) !== JSON.stringify(savedProjectTerrain?.placement ?? null);
  const hasPendingProject = () => (canEditProject && (workspaceDirty || workspaceFeedback.hasPendingChanges()))
    || [...architectureDrafts.current.values()].some(architectureIsDirty);
  const allowProjectExit = () => {
    if (projectSaveBusy.current) {
      showToastRef.current('Wait for Save Project to finish before leaving.', 'info');
      return false;
    }
    if (!window.dispatchEvent(new Event('threed:design:transition', { cancelable: true }))) return false;
    return !hasPendingProject() || window.confirm('Leave with unsaved Project edits? Choose Cancel to stay and use Save Project.');
  };
  const selectProject = (projectId: string | null) => {
    // Enter the load boundary in the same React event transaction as the
    // Project identity change. Otherwise a transient Canvas can mount with
    // the new Project ID and previous Project data, then unmount when the
    // load effect starts. R3F may still be asynchronously connecting that
    // Canvas's DOM events after its target has been removed.
    beginProjectTransition();
    // Selection, Character control, and ready-to-place operations belong to
    // the current Project. Clear them before changing identity so no
    // DetailsCard or Scene operation can carry into the incoming Project.
    setSelectedMarker(null);
    setSelectedIncident(null);
    setControlledCharacterId(null);
    setMovingModelInstance(null);
    setCameraMode('stationary');
    setWeatherProjectId(null);
    setMultimediaProjectId(null);
    setSelectedProjectId(projectId);
    setIsProjectSummaryOpen(false);
    setIsDefaultView(false);
    setActionTarget(null); // Action targets are scoped to the current project.
    setOrchestrationStatus(null);
    setLiveControlledCharacterPosition(null);
    setProjectThreeDModules([]);
    setProjectGeographicOrigin(null);
    setInitialProjectViewState(null);
    setStarterGroundMapRequest(undefined);
    setTourScene(null);
    setTourFrameRequest(null);
    setProjectSetup(undefined);
    setPlacementThreedId(null);
    setPlacementModel(null);
    setPlacementCharacter(null);
    setPlacementFarmBot(null);
    setPlacementScaleMultiplier('1');
    setPlacementModelRole('object');
    setIsProjectAssetsOpen(false);
    setDesignAssetsCollapsed(false);
    setIsProjectSetupOpen(false);
    setIsScenariosOpen(false);
    setIsSetupMenuOpen(false);
    setTourDraft(null);
    handledProjectTourAutoOpen.current = null;
    setProjectTourLibrary(null);
    setHasOpenedThreeD(false);
    setIsThreeDPresentationComplete(false);
    setProjectAssetSearch('');
    setProjectAssetType('all');
    setIsModelLibraryOpen(false);
    setIsCharacterLibraryOpen(false);
    setIsFarmBotLibraryOpen(false);
    setIsSceneAddMenuOpen(false);
    setBedPlacementActive(false);
    setIsAssemblyPlacementOpen(false);
    setIsBedPlacementOpen(false);
    setPlantingPlacementActive(false);
    setIsPlantingPlacementOpen(false);
  };
  const handleProjectSelect = (projectId: string, initialView?: 'design' | '3d', purpose?: string) => {
    if (supportView) return false;
    if (projectId === selectedProjectId) return true;
    if (!allowProjectExit()) return false;
    selectProject(projectId);
    const url = new URL(window.location.href);
    url.searchParams.set('projectId', projectId);
    if (initialView) url.searchParams.set('view', initialView);
    else url.searchParams.delete('view');
    if (purpose) url.searchParams.set('start', purpose);
    else url.searchParams.delete('start');
    url.searchParams.delete('designId');
    url.searchParams.delete('saveAs');
    window.history.pushState({}, '', url.toString());
    return true;
  };

  const pendingOnExit = useEffectEvent(() => projectSaveBusy.current || hasPendingProject());
  const confirmExit = useEffectEvent(allowProjectExit);
  const restoreHistoryProject = useEffectEvent((id: string | null) => {
    if (supportView || id === selectedProjectId) return;
    selectProject(id);
    setIsProjectSelectorOpen(!id);
  });
  useEffect(() => guardProjectNavigation(pendingOnExit, confirmExit, restoreHistoryProject),
    [selectedProjectId, projectIdParam, routeViewMode]);

  const openDuplicatedProject = (id: number, capturedDraft?: ProjectArchitectureDraft) => {
    if (!selectedProjectId || !handleProjectSelect(String(id))) return false;
    // This draft now lives in the copy. Returning to the source should load
    // its saved wall positions. Keep edits made during creation or navigation.
    if (capturedDraft && architectureDrafts.current.get(selectedProjectId) === capturedDraft) {
      architectureDrafts.current.delete(selectedProjectId);
    }
    return true;
  };

  // ✅ Handle focus on marker
  const handleFocusMarker = useCallback((marker: any) => {
    setSelectedMarker(marker);
  }, []);

  // ✅ Stabilize showToast via ref to prevent re-render loops
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  // Keep the client-side action target aligned with refreshed project data.
  // Keep action targeting aligned with the unfiltered Project asset authority.
  useEffect(() => {
    if (!actionTarget || loading) return;
    const targetStillExists = buildThreeDRuntimeMarkerResult(data.threed.raw).markers.some((marker) =>
      marker.id === actionTarget.markerId && isMatchingThreeDActionTarget(actionTarget, {
        markerType: marker.type,
        assetId: Number(marker.data?.id),
      }));

    if (!targetStillExists) {
      setActionTarget(null);
      setOrchestrationStatus(null);
      showToastRef.current(
        `Action target cleared: ${actionTarget.name} is no longer available`,
        'info',
      );
    }
  }, [
    actionTarget,
    data.threed.raw,
    loading,
  ]);

  // Persist supported targeted world actions only after the one-shot animation
  // reports completion. Animation-only actions still use the fallback below.
  // The write happens only AFTER GardenCharacter/EcctrlCharacter reports that
  // the requested one-shot animation actually finished.
  useEffect(() => {
    const handleActionComplete = async (event: Event) => {
      const customEvent = event as CustomEvent<{
        characterId?: number;
        characterName?: string;
        action?: string;
        target?: ThreeDActionTarget | null;
      }>;

      const detail = customEvent.detail;
      if (!detail?.action || detail.target?.soccerKickRequest) return;

      if (
        detail.target != null &&
        detail.target.actionRequestId
      ) {
        const completionId = detail.target.actionRequestId;
        setOrchestrationStatus((current) => {
          if (
            !current
            || current.requestId !== completionId
            || current.phase !== 'interacting'
          ) return current;
          return transitionThreeDOrchestrationLifecycleState(current, {
            requestId: completionId,
            phase: 'completed',
            changedAt: Date.now(),
          });
        });
      }

      const actor = detail.characterName || `Character #${detail.characterId ?? '?'}`;
      const actionLabel = detail.action.replace(/([a-z])([A-Z])/g, '$1 $2');
      const isHarvestAction = ['pickFruit', 'pickFruit2', 'pickFruit3'].includes(detail.action);

      // ----------------------------------------------------
      // FIRST PERSISTED WORLD ACTION: TARGETED WATERING
      // ----------------------------------------------------
      if (
        detail.action === 'watering' &&
        detail.target?.type === 'plantings' &&
        Number.isFinite(Number(detail.characterId)) &&
        Number.isFinite(Number(detail.target.id))
      ) {
        try {
          const response = await fetch('/api/threed/world-actions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              action: detail.action,
              characterId: Number(detail.characterId),
              target: {
                type: 'planting',
                id: Number(detail.target.id),
              },
            }),
          });

          const result = await response.json().catch(() => null);

          if (!response.ok || !result?.success) {
            throw new Error(
              result?.error || `Watering persistence failed (${response.status})`,
            );
          }

          showToastRef.current(
            `${actor} watered ${detail.target.name} — watering recorded`,
            'success',
          );

          console.info('[WorldAction] Persisted targeted watering', {
            completion: detail,
            persistence: result,
          });
        } catch (error) {
          console.error('[WorldAction] Watering animation completed but persistence failed:', error);

          showToastRef.current(
            `${actor} completed watering, but the watering record could not be saved`,
            'error',
          );
        }

        return;
      }

      // ----------------------------------------------------
      // TARGETED FRUIT PICKING → PROJECT HARVEST RECORD
      // ----------------------------------------------------
      if (
        isHarvestAction &&
        selectedProjectId &&
        detail.target?.type === 'plantings' &&
        Number.isFinite(Number(detail.characterId)) &&
        Number.isFinite(Number(detail.target.id))
      ) {
        try {
          const response = await fetch('/api/threed/world-actions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              action: detail.action,
              characterId: Number(detail.characterId),
              projectId: Number(selectedProjectId),
              completionId: detail.target.actionRequestId,
              target: {
                type: 'planting',
                id: Number(detail.target.id),
              },
            }),
          });

          const result = await response.json().catch(() => null);

          if (!response.ok || !result?.success) {
            throw new Error(
              result?.error || `Harvest persistence failed (${response.status})`,
            );
          }

          showToastRef.current(
            `${actor} picked fruit from ${detail.target.name} — harvest recorded`,
            'success',
          );

          console.info('[WorldAction] Persisted targeted harvest', {
            completion: detail,
            persistence: result,
          });
        } catch (error) {
          console.error('[WorldAction] Pick Fruit animation completed but persistence failed:', error);

          showToastRef.current(
            `${actor} completed ${actionLabel}, but the harvest record could not be saved`,
            'error',
          );
        }

        return;
      }

      // ----------------------------------------------------
      // ALL OTHER ACTIONS REMAIN ANIMATION-ONLY
      // ----------------------------------------------------
      if (detail.target) {
        showToastRef.current(
          `${actor} completed ${actionLabel} on ${detail.target.name} (${detail.target.type} #${detail.target.id})`,
          'success',
        );
        console.info('[WorldAction] Completed targeted animation-only action', detail);
      } else {
        showToastRef.current(`${actor} completed ${actionLabel}`, 'success');
        console.info('[WorldAction] Completed animation-only action', detail);
      }
    };

    window.addEventListener('garden-character-action-complete', handleActionComplete);
    return () => window.removeEventListener('garden-character-action-complete', handleActionComplete);
  }, [selectedProjectId]);

  useEffect(() => {
    const onSoccerKickResult = (event: Event) => {
      const result = (event as CustomEvent<SoccerKickResult>).detail;
      if (!result || result.projectId !== Number(selectedProjectId)) return;
      showToastRef.current(result.applied
        ? 'Kick applied to the selected ball. Watch the goal sensor for an entry count.'
        : result.reason === 'miss'
          ? `Kick missed. ${result.closestGap === undefined ? 'No foot contact was registered.' : `Closest gap: ${result.closestGap.toFixed(3)} Scene units.`}`
        : result.reason === 'animation-rejected'
          ? 'Kick could not start. Wait for the current Character action to finish and check the mapped kick animation.'
          : result.reason === 'timeout'
            ? 'Kick timed out waiting for the Character animation or ball response.'
            : 'Kick cancelled. Check Character control and the selected ball’s current range, then try again.',
      result.applied ? 'success' : 'info');
    };
    window.addEventListener(THREED_SOCCER_KICK_RESULT_EVENT, onSoccerKickResult);
    return () => window.removeEventListener(THREED_SOCCER_KICK_RESULT_EVENT, onSoccerKickResult);
  }, [selectedProjectId]);

  // ✅ Load the active Project through the sequenced session boundary.
  const loadData = useCallback(async () => {
    await loadProjectSession(selectedProjectId, (outcome) => {
      setUnavailableProjectId(outcome.status === 'unavailable' ? selectedProjectId : null);
      if (projectConfigurationRef.current?.projectId !== selectedProjectId) {
        // Never show the last Project's Terrain when the next session fails to load.
        setProjectTerrain(null);
        setSavedProjectTerrain(null);
      }
      try {
      if (outcome.status === 'default') {

        projectConfigurationRef.current = null;
        setInitialProjectViewState(null);
        setProjectSetup(undefined);
        setScenarioPanelState(emptyProjectScenarioPanelState());
        setScenarioStartRequest(null);
        setIsScenariosOpen(false);
        setData(getDefaultMapData());
        setProjectInfo({ name: 'No Project Selected', hasData: false });
        setIsDefaultView(true);
        return;
      }

      if (outcome.status === 'loaded') {
        const { session } = outcome;
        unconfirmedModelCopies.current.delete(String(selectedProjectId));
        setProjectTerrain(session.terrain);
        setSavedProjectTerrain(session.terrain);
        projectConfigurationRef.current = { projectId: String(selectedProjectId), stamp: session.configurationStamp };
        setProjectAccess({ projectId: String(selectedProjectId), canEdit: session.canEdit, canEditModelPlacement: session.canEditModelPlacement, sharedModelOptions: session.sharedModelOptions });
        const cachedArchitecture = architectureDrafts.current.get(String(selectedProjectId));
        architectureDrafts.current.set(String(selectedProjectId), hydrateArchitectureDraft(cachedArchitecture, session.architecture, {
          ...(session.savedViewState?.design ?? defaultDesignWorkspace()),
          measurementUnits: session.measurementUnits ?? 'imperial',
        }, session.estimate));
        if (session.groups && !(cachedArchitecture && architectureIsDirty(cachedArchitecture))) {
          const draft = architectureDrafts.current.get(String(selectedProjectId))!;
          draft.groups = session.groups;
          draft.savedGroups = JSON.stringify(session.groups);
        }
        setMetersPerSceneUnit(session.metersPerSceneUnit); renderArchitecture(value => value + 1);

        setInitialProjectViewState(session.savedViewState);
        setIsProjectSetupOpen(session.canEdit && session.savedViewState?.projectTourOpen === true);
        setProjectSetup(session.projectSetup);
        setMultimediaProjectId(!supportView && session.savedViewState?.multimedia?.open ? String(selectedProjectId) : null);
        if (session.savedViewState?.multimedia?.open) setWeatherProjectId(null);
        setOverlayPositions(session.savedViewState?.overlayPositions ?? {});
        setScenarioPanelState(session.savedViewState?.scenario ?? emptyProjectScenarioPanelState());
        setScenarioStartRequest(null);
        if (session.savedViewState) {
          setPanelHeight(session.savedViewState.panelHeight);
          setCameraMode(session.savedViewState.cameraMode);
          lastProjectThreeDViewStateRef.current = session.savedViewState.threeD;
          lastProjectMapViewStateRef.current = session.savedViewState.map;
        } else {
          if (session.projectSetup) setCameraMode(session.projectSetup.cameraMode);
          lastProjectThreeDViewStateRef.current = undefined;
          lastProjectMapViewStateRef.current = undefined;
        }

        setProjectThreeDModules(session.threedModules);
        setProjectGeographicOrigin(session.geographicOrigin);
        setPlacementThreedId((current) => (
          current && session.threedModules.some((module) => module.id === current)
            ? current
            : session.threedModules[0]?.id ?? null
        ));
        const restoredPositions = cachedArchitecture?.modelPositions;
        const movedModels = restoredPositions && session.data.threed.raw?.projectThreedMarkers?.flatMap(record => {
          const moved = restoredPositions[record.markerId];
          return moved && record.markerType === 'models' ? [{ ...record, positionX: moved.x, positionZ: moved.z, data: { ...record.data, positionX: moved.x, positionZ: moved.z } }] : [];
        });
        setData(movedModels?.length ? applyThreeDProjectClientTransaction(session.data, { markers: { upsert: movedModels } }) : session.data);
        setLastUpdated(new Date());
        setProjectInfo({ name: session.projectName, hasData: session.hasData });
        setIsDefaultView(false);
        return;
      }

      if (outcome.status === 'network-error') {
        console.warn('API fetch failed:', outcome.error);
      }
      setData(getDefaultMapData());
      setProjectAccess(null);
      setProjectInfo(outcome.status === 'unavailable' ? null : { name: 'Error Loading Data', hasData: false });
      setIsDefaultView(true);
      if (outcome.status === 'unavailable') return;
      showToastRef.current(
        outcome.status === 'api-error' ? outcome.error : 'Failed to load data',
        'error',
      );
      } catch (error) {
        console.error('Failed to apply map data:', error);
        setData(getDefaultMapData());
        setProjectAccess(null);
        showToastRef.current('Failed to load data', 'error');
      }
    });
  }, [loadProjectSession, selectedProjectId, supportView]);

  const selectProjectAsset = useCallback((marker: RuntimeMarker) => {
    if (selectArchitecture(null) === false) return false;
    groundMapInspector?.setOpen(false);
    setIsTerrainDetailsOpen(false);
    setSensorInspector(null);
    setGroupInspector(null);
    const sourceAssetId = Number(marker.data?.id);
    const currentPosition = Number.isSafeInteger(sourceAssetId) && sourceAssetId > 0
      ? resolveRuntimeMarkerPosition(marker.type, sourceAssetId)
      : null;
    setSelectedIncident(null);
    setSelectedMarker(currentPosition ? { ...marker, position: currentPosition } : marker);
    return true;
  }, [resolveRuntimeMarkerPosition, groundMapInspector?.setOpen, selectArchitecture]);

  const handleModelPlacement = useCallback(async (
    position: ThreeDScenePlacementPosition,
    selectedModel = placementModel,
  ) => {
    const placementModel = selectedModel;
    if (![position.x, position.y, position.z, Number(modelPlacementDraft.rotationY)].every(Number.isFinite) || !modelPlacementDraft.rotationY.trim()) {
      showToastRef.current('Enter valid position and rotation values.', 'error');
      return;
    }
    const scaleMultiplier = inspectedLibraryModelId === placementModel?.id
      ? Number(placementScaleMultiplier)
      : calibratedThreeDModelPlacementMultiplier(placementModel, metersPerSceneUnit) ?? 1;
    if (
      !selectedProjectId
      || !placementModel
      || !placementThreedId
      || placingModelRef.current
    ) return;
    if (
      !Number.isFinite(scaleMultiplier)
      || scaleMultiplier < 0.0001
      || scaleMultiplier > 10_000
    ) {
      showToastRef.current(
        'Instance scale must be between 0.0001 and 10,000',
        'error',
      );
      return;
    }

    placingModelRef.current = true;
    setPlacingModel(true);
    const placementScope = projectPlacementScopeRef.current;
    try {
      const response = await fetch('/api/project/threed-markers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createProjectModelLibraryPlacementRequest({
          projectId: selectedProjectId,
          threedId: placementThreedId,
          model: placementModel,
          position,
          scaleMultiplier,
          placementRole: placementModelRole,
          rotationY: Number(modelPlacementDraft.rotationY) * Math.PI / 180,
        })),
      });
      const result = await response.json().catch(() => null);
      if (projectPlacementScopeRef.current !== placementScope) return;
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `Model placement failed (${response.status})`);
      }

      const { categories, ...modelData } = placementModel;
      const createdMarker: ProjectThreeDMarkerRecord = {
        ...result.data,
        data: {
          ...modelData,
          ...(result.data?.data ?? {}),
          modelId: placementModel.id,
        },
      };
      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { upsert: [createdMarker] },
        modelCategoriesById: { [placementModel.id]: categories },
      }));

      setPlacementModel(null);
      setPlacementScaleMultiplier('1');
      setPlacementModelRole('object');
      // Select the saved Project instance using the same runtime representation as Scene/Assets.
      const placedMarker = data.threed.raw
        ? buildThreeDRuntimeMarkerResult({ ...data.threed.raw, projectThreedMarkers: [createdMarker] })
          .markers.find(marker => marker.id === createdMarker.markerId)
        : null;
      if (placedMarker) {
        selectArchitecture(null);
        groundMapInspector?.setOpen(false);
        setSensorInspector(null);
        setGroupInspector(null);
        setSelectedIncident(null);
        if (projectTourLibrary === 'models' && placementModelRole === 'object') {
          setSelectedMarker(null);
          setCameraMode('stationary');
          setTourFrameRequest({ projectId: Number(selectedProjectId), markerId: String(placedMarker.id) });
        } else {
          setSelectedMarker(placedMarker);
        }
      }
      setInspectedLibraryModelId(null);
      setIsModelLibraryOpen(false);
      setIsProjectAssetsOpen(true);
      setIsScenariosOpen(false);
      setIsSetupMenuOpen(false);
      if (projectTourLibrary !== 'models') setIsProjectSetupOpen(false);
      setProjectTourLibrary(null);
      showToastRef.current(`${placementModel.modelName} placed in the ThreeD Scene`, 'success');
    } catch (error) {
      if (projectPlacementScopeRef.current !== placementScope) return;
      console.error('Failed to place ThreeD Model Library item', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to place ThreeD model',
        'error',
      );
    } finally {
      placingModelRef.current = false;
      setPlacingModel(false);
    }
  }, [
    modelPlacementDraft.rotationY,
    inspectedLibraryModelId,
    placementModel,
    placementScaleMultiplier,
    metersPerSceneUnit,
    placementModelRole,
    placementThreedId,
    projectTourLibrary,
    data.threed.raw,
    groundMapInspector?.setOpen,
    selectArchitecture,
    selectedProjectId,
  ]);

  const handleCharacterPlacement = useCallback(async (
    position: ThreeDScenePlacementPosition,
  ) => {
    if (
      !selectedProjectId
      || !placementCharacter
      || !placementThreedId
      || placingCharacterRef.current
    ) return;

    placingCharacterRef.current = true;
    setPlacingCharacter(true);
    const placementScope = projectPlacementScopeRef.current;
    try {
      const copiedPlacement = copiedCharacterPlacements.current.get(placementCharacter.id);
      const copyFromMarkerId = copiedPlacement?.projectId === selectedProjectId
        ? copiedPlacement.copyFromMarkerId : undefined;
      const response = await fetch('/api/project/threed-markers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createProjectCharacterLibraryPlacementRequest({
          projectId: selectedProjectId,
          threedId: placementThreedId,
          character: placementCharacter,
          position,
          copyFromMarkerId,
        })),
      });
      const result = await response.json().catch(() => null);
      if (projectPlacementScopeRef.current !== placementScope) return;
      if (!response.ok || !result?.success || !result.data?.marker) {
        throw new Error(result?.error || `Character placement failed (${response.status})`);
      }

      const savedMarker: ProjectThreeDMarkerRecord = result.data.marker;
      const character = result.data.character;
      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { upsert: [savedMarker] },
        sources: { characters: { upsert: [character] } },
      }));
      if (copyFromMarkerId !== undefined) copiedCharacterPlacements.current.delete(placementCharacter.id);
      setPlacementCharacter(null);
      setIsCharacterLibraryOpen(false);
      setIsProjectAssetsOpen(true);
      if (projectTourLibrary === 'characters') setProjectTourLibrary(null);

      const placedMarker = data.threed.raw && buildThreeDRuntimeMarkerResult({
        ...data.threed.raw,
        characters: [character],
        projectThreedMarkers: [savedMarker],
      }).markers.find(marker => marker.id === savedMarker.markerId && marker.type === 'characters');
      if (placedMarker && selectProjectAsset(placedMarker)) focusCharacter(placedMarker.id);

      showToastRef.current(`${savedMarker.name} placement saved`, 'success');
    } catch (error) {
      if (projectPlacementScopeRef.current !== placementScope) return;
      console.error('Failed to place ThreeD Character Library item', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to place ThreeD Character',
        'error',
      );
    } finally {
      placingCharacterRef.current = false;
      setPlacingCharacter(false);
    }
  }, [
    data.threed.raw,
    focusCharacter,
    placementCharacter,
    placementThreedId,
    projectTourLibrary,
    selectedProjectId,
    selectProjectAsset,
  ]);

  const handleFarmBotPlacement = useCallback(async (
    position: ThreeDScenePlacementPosition,
  ) => {
    if (
      !selectedProjectId
      || !placementFarmBot
      || !placementThreedId
      || placingFarmBotRef.current
    ) return;

    placingFarmBotRef.current = true;
    setPlacingFarmBot(true);
    try {
      const response = await fetch('/api/project/threed-markers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createProjectFarmBotLibraryPlacementRequest({
          projectId: selectedProjectId,
          threedId: placementThreedId,
          farmBot: placementFarmBot,
          draft: farmBotPlacementDraft,
          position,
        })),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success || !result.data?.farmbot || !result.data?.marker) {
        throw new Error(result?.error || `FarmBot placement failed (${response.status})`);
      }

      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { upsert: [result.data.marker as ProjectThreeDMarkerRecord] },
        sources: { farmbots: { upsert: [result.data.farmbot] } },
      }));
      setPlacementFarmBot(null);
      setIsFarmBotLibraryOpen(false);
      showToastRef.current(`${placementFarmBot.name} placed in the ThreeD Scene`, 'success');
    } catch (error) {
      console.error('Failed to place ThreeD FarmBot Library item', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to place ThreeD FarmBot',
        'error',
      );
    } finally {
      placingFarmBotRef.current = false;
      setPlacingFarmBot(false);
    }
  }, [
    farmBotPlacementDraft,
    placementFarmBot,
    placementThreedId,
    selectedProjectId,
  ]);

  const handleBedPlacement = useCallback(async (
    position: { x: number; y: number; z: number },
  ) => {
    if (
      !selectedProjectId
      || !placementThreedId
      || !bedPlacementActive
      || placingBedRef.current
    ) return;

    placingBedRef.current = true;
    setPlacingBed(true);
    try {
      const response = await fetch('/api/project/threed-markers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          markerType: 'beds',
          projectId: Number(selectedProjectId),
          threedId: placementThreedId,
          ...bedPlacementDraft,
          positionX: position.x,
          positionY: position.y,
          positionZ: position.z,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success || !result.data?.bed || !result.data?.marker) {
        throw new Error(result?.error || `Bed placement failed (${response.status})`);
      }

      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { upsert: [result.data.marker as ProjectThreeDMarkerRecord] },
        sources: { beds: { upsert: [result.data.bed] } },
      }));

      setBedPlacementActive(false);
      setIsBedPlacementOpen(false);
      showToastRef.current(`${bedPlacementDraft.name.trim()} placed in the ThreeD Scene`, 'success');
    } catch (error) {
      console.error('Failed to place ThreeD Bed', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to place ThreeD Bed',
        'error',
      );
    } finally {
      placingBedRef.current = false;
      setPlacingBed(false);
    }
  }, [
    bedPlacementActive,
    bedPlacementDraft,
    placementThreedId,
    selectedProjectId,
  ]);

  const handlePlantingPlacement = useCallback(async (
    position: { x: number; y: number; z: number },
  ) => {
    if (
      !selectedProjectId
      || !placementThreedId
      || !plantingPlacementActive
      || !plantingPlacementDraft.plantId
      || placingPlantingRef.current
    ) return;

    placingPlantingRef.current = true;
    setPlacingPlanting(true);
    try {
      const response = await fetch('/api/project/threed-markers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          markerType: 'plantings',
          projectId: Number(selectedProjectId),
          threedId: placementThreedId,
          plantId: Number(plantingPlacementDraft.plantId),
          expectedModelId: plantingSource?.id,
          bedId: plantingPlacementDraft.bedId
            ? Number(plantingPlacementDraft.bedId)
            : null,
          quantity: Number(plantingPlacementDraft.quantity),
          spacingInches: plantingPlacementDraft.spacingInches
            ? Number(plantingPlacementDraft.spacingInches)
            : null,
          modelScale: Number(plantingPlacementDraft.modelScale),
          positionX: position.x,
          positionY: position.y,
          positionZ: position.z,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success || !Array.isArray(result.data?.plantings) || !Array.isArray(result.data?.markers)) {
        throw new Error(result?.error || `Planting placement failed (${response.status})`);
      }

      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: {
          upsert: result.data.markers as ProjectThreeDMarkerRecord[],
        },
        sources: {
          plantings: {
            upsert: result.data.plantings,
          },
        },
      }));

      const plantName = plantingOptions.find(
        (plant) => Number(plant.id) === Number(plantingPlacementDraft.plantId),
      )?.commonName ?? 'Planting';
      setPlantingPlacementActive(false);
      setIsPlantingPlacementOpen(false);
      showToastRef.current(
        `${result.data.plantings.length} ${plantName} Planting${result.data.plantings.length === 1 ? '' : 's'} added to the ThreeD Scene`,
        'success',
      );
    } catch (error) {
      console.error('Failed to place ThreeD Planting', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to place ThreeD Planting',
        'error',
      );
    } finally {
      placingPlantingRef.current = false;
      setPlacingPlanting(false);
    }
  }, [
    placementThreedId,
    plantingOptions,
    plantingSource,
    plantingPlacementActive,
    plantingPlacementDraft,
    selectedProjectId,
  ]);

  const handleUpdateModelInstance = useCallback(async (
    instanceId: number,
    input: UpdateProjectModelInstanceInput,
  ) => {
    if (loading || updatingModelInstanceId != null || deletingModelInstanceId != null) return;
    if (input.transformLocked !== undefined && !window.dispatchEvent(new Event('threed:design:model-selection', { cancelable: true }))) return;
    const saved = data.threed.raw?.projectThreedMarkers?.find((record) => record.id === instanceId);
    if (!saved) return;
    const canEditShared = projectAccess?.projectId === String(selectedProjectId) &&
      (projectAccess?.canEditModelPlacement || (projectAccess?.sharedModelOptions && session?.user?.id && saved.userId === session?.user?.id));
    if (!canEditProject && !canEditShared) return;
    const placementChanged = (['positionX', 'positionY', 'positionZ'] as const)
      .some(key => input[key] !== undefined && Number(saved[key]) !== input[key]);
    setUpdatingModelInstanceId(instanceId);
    try {
      const response = await fetch(
        `/api/project/threed-markers?id=${instanceId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
      );
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `Model placement update failed (${response.status})`);
      }
      if (planImageProjectRef.current !== selectedProjectId) return;
      if (isProjectModelCanvasLocked(result.data?.metadata)) setMovingModelInstance(current => current?.id === instanceId ? null : current);

      if (placementChanged) notifyModelPlacement(result.data as ProjectThreeDMarkerRecord, Number(selectedProjectId));
      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { upsert: [result.data as ProjectThreeDMarkerRecord] },
      }));

      setSelectedMarker((current: any) => reconcileSelectedProjectMarker(
        current,
        instanceId,
        result.data as ProjectThreeDMarkerRecord,
      ));
      setActionTarget((current) => current
        && isMatchingThreeDActionTarget(current, {
          markerType: 'models',
          assetId: instanceId,
        })
        ? null
        : current);
      setOrchestrationStatus(null);
      showToastRef.current(
        input.transformLocked === undefined ? `${input.instanceName || 'Model placement'} updated`
          : input.transformLocked ? 'Model locked' : 'Model unlocked',
        'success',
      );
    } catch (error) {
      console.error('Failed to update Project ThreeD Model instance', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to update ThreeD Model placement',
        'error',
      );
    } finally {
      setUpdatingModelInstanceId(null);
    }
  }, [canEditProject, projectAccess, session?.user?.id, loading, data.threed.raw, deletingModelInstanceId, updatingModelInstanceId, selectedProjectId]);

  const handleMoveModelInstance = useCallback(async (
    instanceId: number,
    position: { x: number; y: number; z: number; scaleMultiplier?: number },
  ): Promise<boolean> => {
    if (!canEditProject || loading || updatingModelInstanceId != null || deletingModelInstanceId != null) return false;
    const saved = data.threed.raw?.projectThreedMarkers?.find(record => record.id === instanceId);
    if (!saved || isProjectModelCanvasLocked(saved.metadata)) return false;
    setUpdatingModelInstanceId(instanceId);
    try {
      const response = await fetch(`/api/project/threed-markers?id=${instanceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          canvasEdit: true,
          positionX: position.x,
          positionY: position.y,
          positionZ: position.z,
          ...(position.scaleMultiplier !== undefined ? { scaleMultiplier: position.scaleMultiplier } : {}),
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `Model position update failed (${response.status})`);
      }

      if (planImageProjectRef.current !== selectedProjectId) return false;
      changeArchitecture(draft => {
        if (!draft.modelPositions?.[saved.markerId]) return draft;
        const modelPositions = { ...draft.modelPositions };
        delete modelPositions[saved.markerId];
        return { ...draft, modelPositions };
      });

      notifyModelPlacement(result.data as ProjectThreeDMarkerRecord, Number(selectedProjectId));
      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { upsert: [result.data as ProjectThreeDMarkerRecord] },
      }));
      setSelectedMarker((current: any) => reconcileSelectedProjectMarker(
        current,
        instanceId,
        result.data as ProjectThreeDMarkerRecord,
      ));
      showToastRef.current('Model position updated', 'success');
      return true;
    } catch (error) {
      console.error('Failed to move Project ThreeD Model instance', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to move ThreeD Model',
        'error',
      );
      return false;
    } finally {
      setUpdatingModelInstanceId(null);
    }
  }, [canEditProject, loading, data.threed.raw, deletingModelInstanceId, updatingModelInstanceId, selectedProjectId]);

  const handleMoveModelToggle = useCallback((instanceId: number, name: string) => {
    const saved = data.threed.raw?.projectThreedMarkers?.find(record => record.id === instanceId);
    if (!saved || isProjectModelCanvasLocked(saved.metadata)) {
      setMovingModelInstance(current => current?.id === instanceId ? null : current);
      return;
    }
    setMovingModelInstance((current) => (
      current?.id === instanceId ? null : { id: instanceId, name }
    ));
    setPlacementModel(null);
    setPlacementCharacter(null);
    setPlacementFarmBot(null);
    setBedPlacementActive(false);
    setPlantingPlacementActive(false);
  }, [data.threed.raw]);

  const handleUpdateCharacterPosition = useCallback(async (
    markerId: number,
    position: { positionX: number; positionY: number; positionZ: number; rotation?: number; scaleMultiplier?: number; characterPhysics?: import("@/libraries/services/threed/characters/character-physics").CharacterPhysicsSettings },
  ) => {
    if (updatingCharacterMarkerId != null || controlledCharacterId != null) return false;
    const sourceId = data.threed.raw?.projectThreedMarkers?.find((marker) => marker.id === markerId)?.sourceAssetId;
    const rotation = position.rotation ?? (sourceId == null ? null
      : projectRuntimeMarkerRegistryRef.current?.resolve('characters', sourceId)?.liveRotation);
    setUpdatingCharacterMarkerId(markerId);
    try {
      const response = await fetch(`/api/project/threed-markers?id=${markerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markerType: 'characters', ...position, ...(rotation != null ? { rotation } : {}) }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `Character position update failed (${response.status})`);
      }
      // A successful explicit edit supersedes any pre-edit WASD position.
      // Project Save reads this same registry, so it must see the saved values.
      const savedMarker = result.data as ProjectThreeDMarkerRecord;
      const savedRotation = Number(savedMarker.data?.rotation ?? rotation);
      if (Number.isFinite(savedRotation)) projectRuntimeMarkerRegistryRef.current?.updateLiveRotation(
        'characters', savedMarker.sourceAssetId, savedRotation);
      projectRuntimeMarkerRegistryRef.current?.updateLivePosition('characters', savedMarker.sourceAssetId, {
        x: Number(savedMarker.positionX),
        y: Number(savedMarker.positionY),
        z: Number(savedMarker.positionZ),
      });
      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { upsert: [result.data as ProjectThreeDMarkerRecord] },
      }));
      setSelectedMarker((current: any) => reconcileSelectedProjectMarker(
        current,
        markerId,
        result.data as ProjectThreeDMarkerRecord,
      ));
      showToastRef.current('Character position updated', 'success');
      return true;
    } catch (error) {
      console.error('Failed to update Project Character position', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to update Character position',
        'error',
      );
      return false;
    } finally {
      setUpdatingCharacterMarkerId(null);
    }
  }, [controlledCharacterId, updatingCharacterMarkerId, data.threed.raw?.projectThreedMarkers]);

  const handleDeleteCharacterInstance = useCallback(async (
    markerId: number,
    name: string,
  ) => {
    if (
      deletingCharacterMarkerId != null
      || updatingCharacterMarkerId != null
      || controlledCharacterId != null
    ) return;
    setDeletingCharacterMarkerId(markerId);
    try {
      const response = await fetch(`/api/project/threed-markers?id=${markerId}`, {
        method: 'DELETE',
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `Character deletion failed (${response.status})`);
      }
      const sourceAssetId = Number(result.data?.sourceAssetId);
      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { removeRecordIds: [markerId] },
        sources: Number.isSafeInteger(sourceAssetId) && sourceAssetId > 0
          ? { characters: { removeIds: [sourceAssetId] } }
          : undefined,
      }));
      setSelectedMarker((current: any) => clearSelectedProjectMarker(current, markerId));
      setActionTarget((current) => current
        && isMatchingThreeDActionTarget(current, {
          markerType: 'characters',
          assetId: sourceAssetId,
        })
        ? null
        : current);
      setOrchestrationStatus(null);
      showToastRef.current(`${name} removed from the ThreeD Project`, 'success');
    } catch (error) {
      console.error('Failed to delete Project Character instance', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to delete Project Character',
        'error',
      );
    } finally {
      setDeletingCharacterMarkerId(null);
    }
  }, [controlledCharacterId, deletingCharacterMarkerId, updatingCharacterMarkerId]);

  const handleUpdateBedInstance = useCallback(async (
    markerId: number,
    input: {
      widthFeet: number;
      lengthFeet: number;
      heightFeet: number;
      scale: number;
      color: string;
      positionX: number;
      positionY: number;
      positionZ: number;
      rotation: number;
    },
  ) => {
    if (updatingBedMarkerId != null || deletingBedMarkerId != null) return false;
    setUpdatingBedMarkerId(markerId);
    try {
      const response = await fetch(`/api/project/threed-markers?id=${markerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markerType: 'beds', ...input }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `Bed instance update failed (${response.status})`);
      }

      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { upsert: [result.data as ProjectThreeDMarkerRecord, ...(result.affectedMarkers ?? [])] },
      }));
      setSelectedMarker((current: any) => reconcileSelectedProjectMarker(
        current,
        markerId,
        result.data as ProjectThreeDMarkerRecord,
      ));
      showToastRef.current('Project Bed instance updated', 'success');
      return true;
    } catch (error) {
      console.error('Failed to update Project Bed instance', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to update Project Bed instance',
        'error',
      );
      return false;
    } finally {
      setUpdatingBedMarkerId(null);
    }
  }, [deletingBedMarkerId, updatingBedMarkerId]);

  const handleUpdatePhysicsSensors = useCallback(async (
    markerId: number,
    sensors: readonly PhysicsSensorCuboid[],
  ) => {
    if (physicsSensorSaveBusy.current) return false;
    const validation = validatePhysicsSensorCuboids(sensors);
    if (!validation.success) {
      showToastRef.current(validation.error, 'error');
      return false;
    }
    physicsSensorSaveBusy.current = true;
    setPhysicsSensorPlacementResult(null);
    setUpdatingPhysicsSensorMarkerId(markerId);
    try {
      const response = await fetch(`/api/project/threed-markers?id=${markerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          operation: 'update-physics-sensors',
          physicsSensorCuboids: validation.sensors,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `Physics Sensor update failed (${response.status})`);
      }
      if (Number(result.data?.id) !== markerId
        || !Array.isArray(result.data?.metadata?.physicsSensorCuboids)
        || JSON.stringify(readPhysicsSensorCuboids(result.data?.metadata)) !== JSON.stringify(validation.sensors)) {
        throw new Error('The server did not confirm the Sensor settings. Your draft is retained.');
      }
      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { upsert: [result.data as ProjectThreeDMarkerRecord] },
      }));
      setSelectedMarker((current: any) => reconcileSelectedProjectMarker(
        current,
        markerId,
        result.data as ProjectThreeDMarkerRecord,
      ));
      setPlacingPhysicsSensor(null);
      showToastRef.current('Physics Sensor Cuboids updated', 'success');
      return true;
    } catch (error) {
      console.error('Failed to update Physics Sensor Cuboids', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to update Physics Sensor Cuboids',
        'error',
      );
      return false;
    } finally {
      physicsSensorSaveBusy.current = false;
      setUpdatingPhysicsSensorMarkerId(null);
    }
  }, []);

  const handleZoomToPhysicsSensor = useCallback((owner: RuntimeMarker, sensor: PhysicsSensorCuboid) => {
    const ownerAssetId = Number(owner.data?.id);
    const currentOwnerPosition = Number.isSafeInteger(ownerAssetId) && ownerAssetId > 0
      ? resolveRuntimeMarkerPosition(owner.type, ownerAssetId) ?? owner.position
      : owner.position;
    setSensorFocusPosition(sceneLocalToWorld(sensor.position, sceneOwnerPose(owner, currentOwnerPosition)));
    setSensorFocusRequest((request) => request + 1);
  }, [resolveRuntimeMarkerPosition]);

  const handlePhysicsSensorPlacement = useCallback((world: { x: number; y: number; z: number }) => {
    if (!placingPhysicsSensor) return;
    const owner = placingPhysicsSensor.marker;
    const ownerAssetId = Number(owner.data?.id);
    const currentOwnerPosition = Number.isSafeInteger(ownerAssetId) && ownerAssetId > 0
      ? resolveRuntimeMarkerPosition(owner.type, ownerAssetId) ?? owner.position
      : owner.position;
    const local = sceneWorldToLocal(world, sceneOwnerPose(owner, currentOwnerPosition));
    setPhysicsSensorPlacementResult({
      requestId: ++sensorPlacementRequestId.current,
      markerId: placingPhysicsSensor.markerId,
      sensorId: placingPhysicsSensor.sensor.id,
      position: {
        x: Number(local.x.toFixed(3)),
        y: Number((local.y + placingPhysicsSensor.sensor.height / 2).toFixed(3)),
        z: Number(local.z.toFixed(3)),
      },
    });
    setPlacingPhysicsSensor(null);
  }, [placingPhysicsSensor, resolveRuntimeMarkerPosition]);

  const handleDeleteBedInstance = useCallback(async (
    markerId: number,
    name: string,
  ) => {
    if (deletingBedMarkerId != null || updatingBedMarkerId != null) return;
    setDeletingBedMarkerId(markerId);
    try {
      const response = await fetch(`/api/project/threed-markers?id=${markerId}`, {
        method: 'DELETE',
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `Bed deletion failed (${response.status})`);
      }
      const deletedBedId = Number(result.data?.sourceAssetId);
      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { removeRecordIds: [markerId] },
        sources: Number.isSafeInteger(deletedBedId) && deletedBedId > 0
          ? { beds: { removeIds: [deletedBedId] } }
          : undefined,
      }));
      setSelectedMarker((current: any) => clearSelectedProjectMarker(current, markerId));
      setActionTarget((current) => current
        && isMatchingThreeDActionTarget(current, {
          markerType: 'beds',
          assetId: Number(result.data?.sourceAssetId),
        })
        ? null
        : current);
      setOrchestrationStatus(null);
      showToastRef.current(`${name} removed from the ThreeD Project`, 'success');
    } catch (error) {
      console.error('Failed to delete Project Bed instance', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to delete Project Bed instance',
        'error',
      );
    } finally {
      setDeletingBedMarkerId(null);
    }
  }, [deletingBedMarkerId, updatingBedMarkerId]);

  const handleUpdateFarmBotInstance = useCallback(async (
    markerId: number,
    input: {
      widthFeet: number;
      lengthFeet: number;
      heightFeet: number;
      scale: number;
      color: string;
      positionX: number;
      positionY: number;
      positionZ: number;
      rotation: number;
      farmbotLiveAlignment?: import('@/libraries/services/threed/farmbot/coordinate-alignment-core').FarmBotLiveAlignmentConfiguration;
    },
  ) => {
    if (updatingFarmBotMarkerId != null || deletingFarmBotMarkerId != null) return false;
    setUpdatingFarmBotMarkerId(markerId);
    try {
      const response = await fetch(`/api/project/threed-markers?id=${markerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markerType: 'farmbots', ...input }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `FarmBot instance update failed (${response.status})`);
      }
      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { upsert: [result.data as ProjectThreeDMarkerRecord] },
      }));
      setSelectedMarker((current: any) => reconcileSelectedProjectMarker(
        current,
        markerId,
        result.data as ProjectThreeDMarkerRecord,
      ));
      showToastRef.current('Project FarmBot instance updated', 'success');
      return true;
    } catch (error) {
      console.error('Failed to update Project FarmBot instance', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to update Project FarmBot instance',
        'error',
      );
      return false;
    } finally {
      setUpdatingFarmBotMarkerId(null);
    }
  }, [deletingFarmBotMarkerId, updatingFarmBotMarkerId]);

  const handleDeleteFarmBotInstance = useCallback(async (
    markerId: number,
    name: string,
  ) => {
    if (deletingFarmBotMarkerId != null || updatingFarmBotMarkerId != null) return;
    setDeletingFarmBotMarkerId(markerId);
    try {
      const response = await fetch(`/api/project/threed-markers?id=${markerId}`, {
        method: 'DELETE',
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `FarmBot removal failed (${response.status})`);
      }
      const sourceAssetId = Number(result.data?.sourceAssetId);
      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { removeRecordIds: [markerId] },
        sources: Number.isSafeInteger(sourceAssetId) && sourceAssetId > 0
          ? { farmbots: { removeIds: [sourceAssetId] } }
          : undefined,
      }));
      setSelectedMarker((current: any) => clearSelectedProjectMarker(current, markerId));
      setActionTarget((current) => current
        && isMatchingThreeDActionTarget(current, {
          markerType: 'farmbots',
          assetId: sourceAssetId,
        })
        ? null
        : current);
      setOrchestrationStatus(null);
      showToastRef.current(`${name} removed from the ThreeD Project`, 'success');
    } catch (error) {
      console.error('Failed to remove Project FarmBot instance', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to remove Project FarmBot instance',
        'error',
      );
    } finally {
      setDeletingFarmBotMarkerId(null);
    }
  }, [deletingFarmBotMarkerId, updatingFarmBotMarkerId]);

  const handleUpdatePlantingInstance = useCallback(async (
    markerId: number,
    input: {
      bedId?: number | null;
      modelScale: number;
      positionX: number;
      positionY: number;
      positionZ: number;
    },
  ) => {
    if (updatingPlantingMarkerId != null || deletingPlantingMarkerId != null) return false;
    setUpdatingPlantingMarkerId(markerId);
    try {
      const response = await fetch(`/api/project/threed-markers?id=${markerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markerType: 'plantings', ...input }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `Planting instance update failed (${response.status})`);
      }
      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: {
          upsert: [result.data as ProjectThreeDMarkerRecord],
        },
      }));
      setSelectedMarker((current: any) => reconcileSelectedProjectMarker(
        current,
        markerId,
        result.data as ProjectThreeDMarkerRecord,
      ));
      showToastRef.current('Project Planting instance updated', 'success');
      return true;
    } catch (error) {
      console.error('Failed to update Project Planting instance', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to update Project Planting instance',
        'error',
      );
      return false;
    } finally {
      setUpdatingPlantingMarkerId(null);
    }
  }, [deletingPlantingMarkerId, updatingPlantingMarkerId]);

  const handleMovePlantingToggle = useCallback((markerId:number, input:{bedId:number|null;modelScale:number}) => {
    const marker = data.threed.raw?.projectThreedMarkers?.find(record=>record.id===markerId && record.markerType==='plantings');
    if (!marker) return;
    setMovingModelInstance(current=>current?.id===markerId && current.planting ? null : {id:markerId,name:marker.name || 'Planting',planting:input});
    setViewMode(current => current === '2d' ? '3d' : current);
    setPlacementModel(null); setPlacementCharacter(null); setPlacementFarmBot(null);
    setBedPlacementActive(false); setPlantingPlacementActive(false);
  }, [data.threed.raw]);

  const handleMoveModuleToggle = useCallback((markerId:number) => {
    const marker = data.threed.raw?.projectThreedMarkers?.find(record=>record.id===markerId);
    if (!marker || !['beds','farmbots','characters'].includes(marker.markerType)) return;
    if (marker.markerType === 'characters' && controlledCharacterId != null) return;
    setMovingModelInstance(current=>current?.id===markerId && current.module ? null : {id:markerId,name:marker.name,module:marker.markerType as 'beds'|'farmbots'|'characters'});
    setViewMode(current => current === '2d' ? '3d' : current); setPlacementModel(null); setPlacementCharacter(null); setPlacementFarmBot(null);
    setBedPlacementActive(false); setPlantingPlacementActive(false);
  }, [data.threed.raw,controlledCharacterId]);

  const handleThreeDModelReposition = useCallback(async (position:{x:number;y:number;z:number}) => {
    if (!movingModelInstance) return;
    const point = {positionX:position.x,positionY:position.y,positionZ:position.z};
    let moved = false;
    if (movingModelInstance.module) {
      const marker = buildThreeDRuntimeMarkerResult(data.threed.raw).markers.find(marker=>Number(marker.data?.projectMarkerId)===movingModelInstance.id);
      if (!marker) return;
      if (movingModelInstance.module === 'characters') {
        moved = await handleUpdateCharacterPosition(movingModelInstance.id,point);
        if (moved) focusCharacter(marker.id);
      } else {
        const d = marker.data ?? {};
        const farmbot = movingModelInstance.module === 'farmbots';
        const input = {...point,widthFeet:Number(d.widthFeet ?? d.width ?? (farmbot?3:4)),lengthFeet:Number(d.lengthFeet ?? d.length ?? d.depth ?? (farmbot?6:8)),heightFeet:Number(d.heightFeet ?? (farmbot?3:1)),scale:Number(d.scale ?? 1),color:String(d.color ?? marker.color ?? (farmbot?'#4B5563':'#8B5E3C')),rotation:Number(d.rotation ?? 0)};
        moved = farmbot ? await handleUpdateFarmBotInstance(movingModelInstance.id,input) : await handleUpdateBedInstance(movingModelInstance.id,input);
      }
    } else {
      moved = movingModelInstance.planting
        ? await handleUpdatePlantingInstance(movingModelInstance.id,{...movingModelInstance.planting,...point})
        : await handleMoveModelInstance(movingModelInstance.id,position);
    }
    if (moved) setMovingModelInstance(null);
  }, [movingModelInstance,data.threed.raw,focusCharacter,handleUpdatePlantingInstance,handleMoveModelInstance,handleUpdateCharacterPosition,handleUpdateBedInstance,handleUpdateFarmBotInstance]);

  const handleDeletePlantingInstance = useCallback(async (
    markerId: number,
    name: string,
  ) => {
    if (deletingPlantingMarkerId != null || updatingPlantingMarkerId != null) return;
    setDeletingPlantingMarkerId(markerId);
    try {
      const response = await fetch(`/api/project/threed-markers?id=${markerId}`, {
        method: 'DELETE',
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `Planting deletion failed (${response.status})`);
      }
      const deletedPlantingId = Number(result.data?.id);
      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { removeRecordIds: [markerId] },
        sources: Number.isSafeInteger(deletedPlantingId) && deletedPlantingId > 0
          ? { plantings: { removeIds: [deletedPlantingId] } }
          : undefined,
      }));
      setSelectedMarker((current: any) => clearSelectedProjectMarker(current, markerId));
      setActionTarget((current) => current
        && isMatchingThreeDActionTarget(current, {
          markerType: 'plantings',
          assetId: deletedPlantingId,
        })
        ? null
        : current);
      setOrchestrationStatus(null);
      showToastRef.current(`${name} removed from the ThreeD Project`, 'success');
    } catch (error) {
      console.error('Failed to delete Project ThreeD Planting instance', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
        errorMessage: error instanceof Error ? error.message : 'Unknown deletion error',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to delete ThreeD Planting',
        'error',
      );
    } finally {
      setDeletingPlantingMarkerId(null);
    }
  }, [deletingPlantingMarkerId, updatingPlantingMarkerId]);

  const handleDeleteModelInstance = useCallback(async (
    instanceId: number,
    name: string,
  ) => {
    if (deletingModelInstanceId != null) return;
    setDeletingModelInstanceId(instanceId);
    try {
      const response = await fetch(
        `/api/project/threed-markers?id=${instanceId}`,
        { method: 'DELETE' },
      );
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || `Model deletion failed (${response.status})`);
      }

      setData((current) => applyThreeDProjectClientTransaction(current, {
        markers: { removeRecordIds: [instanceId] },
      }));

      setSelectedMarker((current: any) => clearSelectedProjectMarker(current, instanceId));
      setActionTarget((current) => current
        && isMatchingThreeDActionTarget(current, {
          markerType: 'models',
          assetId: instanceId,
        })
        ? null
        : current);
      setOrchestrationStatus(null);
      showToastRef.current(`${name} removed from the ThreeD Project`, 'success');
    } catch (error) {
      console.error('Failed to delete Project ThreeD Model instance', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      showToastRef.current(
        error instanceof Error ? error.message : 'Failed to delete ThreeD Model placement',
        'error',
      );
    } finally {
      setDeletingModelInstanceId(null);
    }
  }, [deletingModelInstanceId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const projectRuntimeMarkers = useMemo(
    () => buildThreeDRuntimeMarkerResult(data.threed.raw).markers,
    [data.threed.raw],
  );
  const growthMarkers = useMemo(() => {
    const scenario = scenarioPanelState.selected;
    if (!scenario) return projectRuntimeMarkers;
    if (!scenario.threedId || scenario.projectId !== Number(selectedProjectId)) return [];
    const ids = new Set(data.threed.raw?.projectThreedMarkers
      ?.filter(row => row.threedId === scenario.threedId).map(row => row.markerId));
    return projectRuntimeMarkers.filter(marker => ids.has(marker.id));
  }, [data.threed.raw, projectRuntimeMarkers, scenarioPanelState.selected, selectedProjectId]);
  const restoredWorkspaceRef = useRef<ThreeDProjectViewState | null>(null);
  useEffect(() => {
    if (loading || (sensorGroupsWorkspace?.loading && !sensorGroupsWorkspace.error) || !canEditProject || (viewMode !== '2d' && !isThreeDPresentationComplete) || !initialProjectViewState || restoredWorkspaceRef.current === initialProjectViewState) return;
    restoredWorkspaceRef.current = initialProjectViewState;
    const workspace = initialProjectViewState.workspace;
    setSelectedMarker(workspace?.selectedMarkerId
      ? projectRuntimeMarkers.find(marker => marker.id === workspace.selectedMarkerId) ?? null
      : null);
    const inspector = workspace?.inspector;
    const owner = projectRuntimeMarkers.find(marker => marker.id === workspace?.selectedMarkerId);
    setSensorInspector(inspector?.kind === 'sensor' && owner && readPhysicsSensorCuboids(owner.metadata).some(sensor => sensor.id === inspector.id)
      ? { ownerId: owner.id, sensorId: inspector.id! } : null);
    setGroupInspector(inspector?.kind === 'group' && sensorGroupsWorkspace?.groups.some(group => group.id === inspector.id) ? inspector.id : null);
    groundMapInspector?.setOpen(inspector?.kind === 'ground' && viewMode !== '2d');
    setIsProjectSummaryOpen(workspace?.panel === 'summary');
    setIsProjectAssetsOpen(workspace?.panel === 'assets');
    if (workspace?.panel === 'models') void openModelLibrary();
    setProjectAssetSearch(workspace?.assetSearch ?? '');
    const assetType = workspace?.assetType;
    setProjectAssetType(assetType && (
      ['environment-maps', 'characters', 'models', 'farmbots', 'beds', 'plantings', 'architecture', 'multimedia'].includes(assetType)
      || isModelCategorySelection(assetType)
      || projectRuntimeMarkers.some(marker => marker.type === assetType)
    ) ? assetType : 'all');
    setIsScenariosOpen(initialProjectViewState.scenario?.panelOpen ?? false);
  }, [loading, sensorGroupsWorkspace?.error, sensorGroupsWorkspace?.loading, sensorGroupsWorkspace?.groups, groundMapInspector?.setOpen, canEditProject, initialProjectViewState, isThreeDPresentationComplete, openModelLibrary, projectRuntimeMarkers, viewMode]);
  useEffect(() => {
    if (!canEditProject || !selectedProjectId) {
      setIsProjectSetupOpen(false);
      setIsScenariosOpen(false);
      setIsSetupMenuOpen(false);
      return;
    }
    if (!isThreeDPresentationComplete) return;
    if (loading || handledProjectTourAutoOpen.current === selectedProjectId) return;
    handledProjectTourAutoOpen.current = selectedProjectId;
    if (initialProjectViewState?.projectTourOpen !== undefined || initialProjectViewState?.scenario?.panelOpen) return;
    if (projectRuntimeMarkers.length === 0) {
      setIsProjectAssetsOpen(true);
      setIsProjectSetupOpen(true);
    }
  }, [canEditProject, isThreeDPresentationComplete, loading, initialProjectViewState, projectRuntimeMarkers.length, selectedProjectId]);
  const handleThreeDPresentationComplete = useCallback(() => {
    setIsThreeDPresentationComplete(true);
  }, []);
  const projectEnvironmentMarkers = useMemo(
    () => projectRuntimeMarkers.filter(
      (marker) => marker.type === 'models'
        && marker.metadata?.placementRole === 'environment',
    ),
    [projectRuntimeMarkers],
  );
  const canBrowseAssetLibraries = canEditProject && projectThreeDModules.length > 0;
  const [featuredCapture, setFeaturedCapture] = useState<{ projectId: string; file: Blob } | null>(null);
  const [capturingWorkspace, setCapturingWorkspace] = useState(false);
  const captureRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    setFeaturedCapture(null);
    setCapturingWorkspace(false);
    return () => {
      captureRequest.current?.abort();
      captureRequest.current = null;
    };
  }, [selectedProjectId, viewMode, canEditProject, session?.user?.id]);

  async function captureWorkspace() {
    if (captureRequest.current || !selectedProjectId || !canEditProject || supportView || viewMode !== 'design') return;
    const request = new AbortController();
    captureRequest.current = request;
    setCapturingWorkspace(true);
    try {
      const file = await captureDesignView(request.signal);
      if (!request.signal.aborted) setFeaturedCapture({ projectId: selectedProjectId, file });
    } catch (error) {
      if (!request.signal.aborted) {
        showToast(error instanceof Error ? error.message : 'Workspace capture failed.', 'error');
      }
    } finally {
      if (captureRequest.current === request) {
        captureRequest.current = null;
        setCapturingWorkspace(false);
      }
    }
  }
  const showDesignAssets = viewMode === 'design';
  const isAssetPickerOpen = canEditProject && (isModelLibraryOpen || isCharacterLibraryOpen
    || isFarmBotLibraryOpen || isBedPlacementOpen || isPlantingPlacementOpen);
  const projectAssetsExpanded = showDesignAssets
    ? !designAssetsCollapsed && !isAssetPickerOpen
    : isProjectAssetsOpen;
  const loadCatalogCategories = Boolean(selectedProjectId && projectAssetsExpanded && canBrowseAssetLibraries);
  const modelCategoryCatalog = useProjectAssetCatalogCategories(session?.user?.id, loadCatalogCategories);
  const {
    assetTypes: projectAssetTypes,
    modelCategories: projectModelCategories,
    selectedCategory: selectedProjectAssetCategory,
    visibleAssets: visibleProjectAssets,
  } = useProjectAssetCollection(
    projectRuntimeMarkers, projectAssetSearch, projectAssetType, data.threed.modelCategoriesById, modelCategoryCatalog.categories,
  );
  const {
    categories: libraryCategories,
    selectedCategorySlug: selectedLibraryCategorySlug,
    inspectedModel: inspectedLibraryModel,
    visibleModels: visibleLibraryModels,
  } = useThreeDModelLibraryCategories(
    libraryModels,
    libraryCategorySlug,
    inspectedLibraryModelId,
    libraryModelSearch,
  );
  const { placedCharacterIds, placedFarmBotIds } = useThreeDPlacedLibraryAssets(data.threed.raw);
  const openEnvironmentDetails = useCallback((marker = projectEnvironmentMarkers[0]) => {
    if (!marker) return;
    setSensorInspector(null);
    setGroupInspector(null);
    setSelectedIncident(null);
    setSelectedMarker(marker);
    groundMapInspector?.setOpen(false);
    setIsProjectSummaryOpen(false);
    setIsSceneAddMenuOpen(false);
    setIsProjectSetupOpen(false);
    setIsScenariosOpen(false);
    setIsSetupMenuOpen(false);
    setIsProjectAssetsOpen(true);
  }, [projectEnvironmentMarkers, groundMapInspector?.setOpen]);

  function openTerrainDetails() {
    if (!projectTerrain || transform.session) return;
    if (selectArchitecture(null) === false) return;
    setSelectedMarker(null);
    setSelectedIncident(null);
    setSensorInspector(null);
    setGroupInspector(null);
    groundMapInspector?.setOpen(false);
    setIsTerrainDetailsOpen(true);
  }

  const openProjectAssets = useCallback(() => {
    setIsModelLibraryOpen(false);
    setPlacementModel(null);
    setIsCharacterLibraryOpen(false);
    setPlacementCharacter(null);
    setIsFarmBotLibraryOpen(false);
    setPlacementFarmBot(null);
    setIsBedPlacementOpen(false);
    setBedPlacementActive(false);
    setIsPlantingPlacementOpen(false);
    setPlantingPlacementActive(false);
    setIsProjectSummaryOpen(false);
    setIsProjectAssetsOpen(true);
    setDesignAssetsCollapsed(false);
  }, []);

  const openProjectSetup = useCallback(() => {
    setTourDraft(current => {
      const entry = current?.progress?.start;
      if (!current || current.guide !== 'start' || !entry || entry.stepIndex !== 2
        || entry.completed.includes(2)) return current;
      return {
        ...current,
        progress: {
          ...current.progress,
          start: {
            ...entry,
            completed: [...entry.completed, 2],
          },
        },
      };
    });
    setProjectTourLibrary(null);
    setEnvironmentControlsCloseRequest((request) => request + 1);
    setIsModelLibraryOpen(false);
    setPlacementModel(null);
    setIsCharacterLibraryOpen(false);
    setPlacementCharacter(null);
    setIsFarmBotLibraryOpen(false);
    setPlacementFarmBot(null);
    setIsBedPlacementOpen(false);
    setBedPlacementActive(false);
    setIsPlantingPlacementOpen(false);
    setPlantingPlacementActive(false);
    setIsSceneAddMenuOpen(false);
    setIsProjectSummaryOpen(false);
    setIsSetupMenuOpen(false);
    setIsProjectAssetsOpen(true);
    setDesignAssetsCollapsed(false);
    setIsProjectSetupOpen(true);
  }, []);

  const handleEnvironmentControlsOpenChange = useCallback((open: boolean) => {
    if (!open) return;
    setIsProjectSummaryOpen(false);
    setIsSceneAddMenuOpen(false);
    setIsSetupMenuOpen(false);
    handledProjectTourAutoOpen.current = selectedProjectId;
  }, [selectedProjectId]);

  const closeProjectAssets = useCallback((restoreTriggerFocus = false) => {
    setIsProjectAssetsOpen(false);
    if (restoreTriggerFocus) {
      window.requestAnimationFrame(() => projectAssetsTriggerRef.current?.focus());
    }
  }, []);
  const dismissProjectAssets = useCallback(() => closeProjectAssets(true), [closeProjectAssets]);
  function toggleDesignAssets() {
    if (projectAssetsExpanded) setDesignAssetsCollapsed(true);
    else if (isAssetPickerOpen) openProjectAssets();
    else setDesignAssetsCollapsed(false);
  }

  const designModelSaveBusy = useRef(false);
  const saveDesignModel = async (id: string, transform: import('@/components/threed/design/DesignModelProperties').DesignModelTransform) => {
    const marker = projectRuntimeMarkers.find(item => String(item.id) === id && item.type === 'models');
    const instanceId = Number(marker?.data?.id);
    const saved = data.threed.raw?.projectThreedMarkers?.find(item => item.id === instanceId);
    if (designModelSaveBusy.current || !canEditProject || loading || !saved || saved.markerId !== id || marker?.metadata?.source !== 'project-marker') return false;
    if (isProjectModelCanvasLocked(saved.metadata)) return false;
    if (![transform.positionX, transform.positionY, transform.positionZ].every(value => Number.isFinite(value) && Math.abs(value) <= 1000000)
      || !Number.isFinite(transform.scaleMultiplier) || transform.scaleMultiplier < .0001 || transform.scaleMultiplier > 10000) return false;
    designModelSaveBusy.current = true;
    try {
      return await handleMoveModelInstance(instanceId, {
        x: transform.positionX,
        y: transform.positionY,
        z: transform.positionZ,
        scaleMultiplier: transform.scaleMultiplier,
      });
    } finally { designModelSaveBusy.current = false; }
  };

  function moveDesignModels(ids: string[], dx: number, dz: number) {
    if (projectSaveBusy.current || updatingModelInstanceId != null || deletingModelInstanceId != null || !canEditProject) throw new Error('Wait for the current Project or Model edit to finish.');
    const records = data.threed.raw?.projectThreedMarkers ?? [];
    const moved = ids.map(id => {
      const record = records.find(row => row.markerId === id && row.markerType === 'models');
      if (!record || isProjectModelCanvasLocked(record.metadata)) throw new Error('The selection contains an unavailable or locked Model.');
      const positionX = Number(record.positionX) + dx;
      const positionZ = Number(record.positionZ) + dz;
      return { ...record, positionX, positionZ, positionSource: 'runtime' as const, data: { ...record.data, positionX, positionZ } };
    });
    changeArchitecture(draft => ({
      ...draft,
      modelPositions: { ...draft.modelPositions, ...Object.fromEntries(moved.map(record => [record.markerId, { x: record.positionX, z: record.positionZ }])) },
    }));
    for (const record of moved) notifyModelPlacement(record, Number(selectedProjectId));
    setData(current => applyThreeDProjectClientTransaction(current, { markers: { upsert: moved } }));
  }

  const designModel = !architectureDraft.selected && selectedMarker?.type === 'models' && selectedMarker.metadata?.source === 'project-marker' ? {
    id: String(selectedMarker.id),
    name: String(selectedMarker.name ?? 'Model'),
    locked: isProjectModelCanvasLocked(selectedMarker.metadata),
    environment: isProjectModelEnvironment(selectedMarker.metadata),
    positionX: Number(selectedMarker.position?.x ?? selectedMarker.data?.positionX ?? 0),
    positionY: Number(selectedMarker.position?.y ?? selectedMarker.data?.positionY ?? 0),
    positionZ: Number(selectedMarker.position?.z ?? selectedMarker.data?.positionZ ?? 0),
    scaleMultiplier: Number(selectedMarker.data?.scaleMultiplier ?? 1),
  } : null;

  const openSensorGroup = (groupId: string) => {
    if (!canEditProject || transform.session) return;
    groundMapInspector?.setOpen(false);
    setIsTerrainDetailsOpen(false);
    setGroupInspector(groupId);
    setSensorInspector(null);
  };

  const openProjectSensor = (marker: RuntimeMarker, sensorId: string | null, draftOptions?: PhysicsSensorDraftOptions) => {
    if (!canEditProject || transform.session || !selectProjectAsset(marker)) return;
    if (sensorId) setSensorInspector({ ownerId: marker.id, sensorId, draftOptions });
  };

  const goalGuide = scenarioPanelState.guide.kind === 'soccer' ? scenarioPanelState.guide : null;
  const sensorSetupDisabled = Boolean(transform.session || activeSceneOperation);
  const openSensorPicker = (groupId?: string) => {
    if (!canEditProject || !selectedProjectId || sensorSetupDisabled) return;
    setIsSceneAddMenuOpen(false);
    setSensorPicker({ projectId: selectedProjectId, groupId: groupId ?? goalGuide?.groupId ?? '' });
  };
  const openNewSensorGroup = () => {
    if (!canEditProject || sensorSetupDisabled) return;
    setIsSceneAddMenuOpen(false);
    openSensorGroup('');
  };

  const watchSensorGroup = (groupId: string) => {
    if (!selectedProjectId) return;
    setViewMode(current => current === '2d' ? '3d' : current);
    setSensorGroupMonitorRequest({ projectId: Number(selectedProjectId), groupId });
  };

  const modelCopyBusy = placingModel || savingProjectMarkers || updatingModelInstanceId != null
    || deletingModelInstanceId != null || Boolean(transform.session || movingModelInstance);
  const placedMarkers = data.threed.raw?.projectThreedMarkers;
  const modelCopySource = canEditProject && selectedMarker?.metadata?.source === 'project-marker'
    ? placedMarkers?.find(marker => marker.markerId === selectedMarker.id && marker.markerType === 'models' && marker.threedId)
    : undefined;
  const characterCopySource = canEditProject && selectedMarker?.type === 'characters'
    ? placedMarkers?.find(marker => marker.markerId === selectedMarker.id && marker.markerType === 'characters' && marker.sourceAssetId > 0)
    : undefined;
  const characterCopyBusy = savingProjectMarkers || loadingLibraryCharacters || Boolean(transform.session || activeSceneOperation);

  function openDuplicateCharacter(source: ProjectThreeDMarkerRecord) {
    if (!selectedProjectId || !source.id || characterCopyBusy || projectSaveBusy.current) return;
    setCharacterCopy({
      id: source.sourceAssetId,
      name: source.name,
      threedId: source.threedId,
      placement: {
        projectId: selectedProjectId,
        copyFromMarkerId: source.id,
      },
    });
  }

  function getSceneMarkerContextActions(marker: RuntimeMarker): SceneMarkerContextActions {
    if (!canEditProject) return {};
    const source = placedMarkers?.find(record => record.markerId === marker.id && record.markerType === marker.type);
    const recordId = source?.id;
    if (!source || !recordId) return {};
    const actions: SceneMarkerContextActions = {};
    const move = (run: () => void) => ({
      label: 'Move',
      icon: Move3D,
      run: () => {
        if (selectProjectAsset(marker)) run();
      },
    });
    switch (source.markerType) {
      case 'models':
        if (marker.metadata?.source !== 'project-marker') break;
        if (!isProjectModelCanvasLocked(marker.metadata)) {
          actions.move = move(() => handleMoveModelToggle(recordId, source.name));
        }
        if (source.threedId) {
          actions.duplicate = { label: 'Duplicate Model', icon: Copy, disabled: modelCopyBusy, run: () => void duplicateModelInstance(source) };
        }
        break;
      case 'characters':
        if (controlledCharacterId == null) actions.move = move(() => handleMoveModuleToggle(recordId));
        if (source.sourceAssetId > 0) {
          actions.duplicate = { label: 'Duplicate Character', icon: Copy, disabled: characterCopyBusy, run: () => openDuplicateCharacter(source) };
        }
        break;
      case 'beds':
      case 'farmbots':
        actions.move = move(() => handleMoveModuleToggle(recordId));
        break;
      case 'plantings':
        actions.move = move(() => handleMovePlantingToggle(recordId, {
          bedId: marker.data?.bedId == null ? null : Number(marker.data.bedId),
          modelScale: Number(marker.data?.modelScale ?? 1),
        }));
        break;
    }
    return actions;
  }

  async function placeCharacterCopy(id: number, fromLibrary = false) {
    const session = projectPlacementScopeRef.current;
    const sourceProjectId = fromLibrary ? libraryCopy?.projectId : characterCopy?.placement.projectId;
    if (!canEditProject || !selectedProjectId || sourceProjectId !== selectedProjectId
      || session.projectId !== selectedProjectId || characterCopyBusy || projectSaveBusy.current) {
      throw new Error('Finish the current Project operation before placing the saved Character copy.');
    }
    const desiredModuleId = fromLibrary ? placementThreedId : characterCopy?.threedId;
    const moduleId = projectThreeDModules.find(module => module.id === desiredModuleId)?.id
      ?? projectThreeDModules[0]?.id;
    if (!moduleId) throw new Error('Assign an active ThreeD module to this Project before placing the saved Character copy.');

    const response = await fetch(`/api/threed/characters?id=${id}`, { cache: 'no-store' });
    const result = await response.json().catch(() => null);
    if (projectPlacementScopeRef.current !== session || projectSaveBusy.current) {
      throw new Error('Reopen the Project to place the saved Character copy.');
    }
    const character: (Omit<ThreeDCharacterLibraryItem, 'model' | 'libraryAccess' | 'canManage'> & ThreeDCharacterLibraryCandidate & {
      model: (ThreeDCharacterLibraryItem['model'] & ThreeDCharacterModelCandidate) | null;
    }) | undefined = result?.data;
    if (!response.ok || !result?.success || character?.id !== id) {
      throw new Error(result?.error || 'Could not load the saved Character copy. Try Place Copy again.');
    }
    const libraryAccess = resolveThreeDCharacterLibraryAccess(character, character.model);
    if (!libraryAccess.eligible || !character.model) {
      throw new Error('The copy is saved. Review its Character status and Model in Admin before placement.');
    }
    const copy: ThreeDCharacterLibraryItem = {
      ...character,
      model: character.model,
      canManage: true,
      libraryAccess: { eligible: true, runtime: libraryAccess.runtime, issues: [] },
    };
    if (!fromLibrary && characterCopy) copiedCharacterPlacements.current.set(id, characterCopy.placement);
    setLibraryCharacters(current => [copy, ...current.filter(item => item.id !== id)]);
    setPlacementThreedId(moduleId);
    await openCharacterLibrary(copy, {
      fromProjectTour: fromLibrary && projectTourLibrary === 'characters',
      fromProjectAssets: fromLibrary && characterLibraryFromAssets,
    });
  }

  async function duplicateModelInstance(source = modelCopySource) {
    if (!selectedProjectId || !source || !placedMarkers || loading || modelCopyBusy
      || projectSaveBusy.current || placingModelRef.current || designModelSaveBusy.current) return;
    const unconfirmed = 'Could not confirm the Model copy. Reload this Project before saving or trying again.';
    if (unconfirmedModelCopies.current.has(selectedProjectId)) {
      showToastRef.current(unconfirmed, 'error');
      return;
    }
    const revision = saveRequestRef.current;
    const isCurrentProject = () => planImageProjectRef.current === selectedProjectId && saveRequestRef.current === revision;
    const corners = planModelImages.projectId === Number(selectedProjectId) ? planModelImages.images[source.markerId]?.corners : undefined;
    const width = corners ? Math.abs(corners[1].x - corners[0].x) + Math.abs(corners[2].x - corners[0].x) : 2.5;
    placingModelRef.current = true;
    setPlacingModel(true);
    try {
      const input = createProjectModelCopyRequest(Number(selectedProjectId), source, placedMarkers, width);
      const response = await fetch('/api/project/threed-markers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      }).catch(() => null);
      const result = await response?.json().catch(() => null);
      if (!isCurrentProject()) {
        if (planImageProjectRef.current === selectedProjectId) unconfirmedModelCopies.current.add(selectedProjectId);
        return;
      }
      const record: (ProjectThreeDMarkerRecord & { projectId: number }) | undefined = result?.data;
      if (!response?.ok || !result?.success || record?.projectId !== input.projectId
        || record.markerType !== 'models' || record.sourceAssetId !== source.sourceAssetId
        || !Number.isSafeInteger(record.id) || record.id === source.id || !record.markerId || record.markerId === source.markerId) {
        if (response && response.status >= 400 && response.status < 500) throw new Error(result?.error || 'Model copy failed.');
        unconfirmedModelCopies.current.add(selectedProjectId);
        throw new Error(unconfirmed);
      }
      setData(current => {
        const model = current.threed.raw?.models.find(item => item.id === record.sourceAssetId)
          ?? libraryModels.find(item => item.id === record.sourceAssetId)
          ?? {
            ...currentModelAssets(source.data),
            metadata: source.data.metadata,
            modelName: source.data.modelName,
          };
        const created = {
          ...record,
          data: refreshModelMarkerData(record.data, record.sourceAssetId, model),
        };
        return applyThreeDProjectClientTransaction(current, { markers: { upsert: [created] } });
      });
      showToastRef.current(`${record.name} added to the Project`, 'success');
    } catch (error) {
      if (!isCurrentProject()) return;
      showToastRef.current(error instanceof Error ? error.message : 'Model copy failed.', 'error');
    } finally {
      placingModelRef.current = false;
      setPlacingModel(false);
    }
  }

  function handleViewModeChange(mode: MapViewMode) {
    if (!window.dispatchEvent(new Event('threed:design:transition', { cancelable: true }))) return false;
    if (mode === 'design') {
      cancelActiveSceneOperation();
      setControlledCharacterId(null);
      setLiveControlledCharacterPosition(null);
      window.dispatchEvent(new Event('threed:design:entered'));
    }
    const url = new URL(window.location.href);
    url.searchParams.set('view', mode);
    window.history.replaceState(window.history.state, '', url);
    groundMapInspector?.setOpen(false);
    transform.cancel();
    if (mode === '2d') setIsSceneAddMenuOpen(false);
    setViewMode(mode);
    return true;
  }

  function locateArchitecture(id: string, requested?: 'design' | '3d') {
    if (transform.session || !selectedProjectId || (requested && (activeSceneOperation || loading))) return false;
    const target = requested ?? viewMode;
    const asset = architectureAssets(architectureDraft.history.present).find(item => item.id === id);
    if (!asset) return false;
    const selected = selectArchitecture(id);
    if (requested && !selected) return false;
    if (target !== viewMode && !handleViewModeChange(target)) return false;
    if (requested === '3d' && !isThreeDPresentationComplete) {
      pendingMaterialFocus.current = {
        projectId: selectedProjectId,
        id,
      };
    } else if (target === 'design' || target === '2d') {
      setArchitectureFrame(current => ({
        projectId: selectedProjectId,
        id,
        sequence: (current?.sequence ?? 0) + 1,
      }));
    } else {
      setSensorFocusPosition({
        x: asset.position.x / metersPerSceneUnit,
        y: asset.position.y / metersPerSceneUnit,
        z: asset.position.z / metersPerSceneUnit,
      });
      setSensorFocusRequest(value => value + 1);
    }
    return true;
  }

  const duplicateDisabled = loading || isDefaultView || savingProjectMarkers || placingModel || designActionsBusy
    || (viewMode !== '2d' && !isThreeDPresentationComplete) || !!sensorGroupsWorkspace?.loading
    || updatingModelInstanceId != null || deletingModelInstanceId != null;
  const openDuplicateDialog = () => {
    if (!selectedProjectId || !canEditProject || duplicateDisabled) return;
    setIsProjectSummaryOpen(false);
    setDuplicateDialogProject(selectedProjectId);
  };
  useEffect(() => {
    if (searchParams.get('saveAs') !== '1' || !selectedProjectId || selectedProjectId !== projectIdParam ||
      supportView || !canEditProject || duplicateDisabled || duplicateDialogProject || transform.session ||
      activeSceneOperation || movingModelInstance || architecturePreview) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('saveAs') !== '1' || url.searchParams.get('projectId') !== selectedProjectId) return;
    url.searchParams.delete('saveAs');
    window.history.replaceState({}, '', url);
    setIsProjectSummaryOpen(false);
    setDuplicateDialogProject(selectedProjectId);
  }, [searchParams, selectedProjectId, projectIdParam, supportView, canEditProject, duplicateDisabled,
    duplicateDialogProject, transform.session, activeSceneOperation, movingModelInstance, architecturePreview]);

  // Keep Project data loading visually continuous with the ThreeD Scene
  // presentation that follows it.
  if (loading) {
    return (
      <ThreeDProjectLoadingPresentation
        progress={20}
        label="Loading Project data…"
        className="threed-scene-height"
      />
    );
  }

  const hasRealData = data ? (data.traffic.total > 0 || data.threed.total > 0) : false;
  const isLeftSceneWorkspaceOpen = showDesignAssets || isProjectAssetsOpen || isAssetPickerOpen;
  const scenarioOverlayLeftOffsetRem = (isLeftSceneWorkspaceOpen ? 18.75 : 0.75)
    + (selectedMarker || selectedIncident || groupInspector !== null || groundMapInspector?.open ? 18.75 : 0);
  const showProjectTour = isProjectSetupOpen
    && !(projectTourLibrary === 'models' && isModelLibraryOpen && !modelLibraryFromAssets)
    && !(projectTourLibrary === 'characters' && isCharacterLibraryOpen);
  const hasSavedWorkspace = Boolean(lastProjectSaveId && lastProjectSaveId === selectedProjectId)
    || Boolean(initialProjectViewState?.savedAt);
  const tourEvidence = {
    design: architectureDraft.history.present,
    designing: viewMode === 'design',
    assets: (showDesignAssets && !designAssetsCollapsed) || isProjectAssetsOpen,
    assigned: !!architectureDraft.estimate?.rules.some(rule => rule.sources.length > 0),
    priced: !!architectureDraft.estimate?.rules.some(rule => rule.sources.length > 0 && Number(rule.price) > 0),
    saved: hasSavedWorkspace,
    savedDesign: hasSavedWorkspace && !architectureIsDirty(architectureDraft),
  };
  const workspaceSaveMessage = architectureSaveError || (workspaceDirty ? 'Unsaved changes'
    : hasSavedWorkspace ? 'Project saved'
    : 'Save Project to keep your Scene');
  const scenarioOverlaysObscured = isScenariosOpen || showProjectTour || isSetupMenuOpen || isSceneAddMenuOpen || isProjectSummaryOpen;
  const sharedModelOptions = !loading && projectAccess?.projectId === String(selectedProjectId)
    ? projectAccess?.sharedModelOptions : undefined;
  const canInspectProjectAssets = !loading && projectAccess?.projectId === selectedProjectId
    && (canEditProject || supportView?.projectId === selectedProjectId || sharedModelOptions !== undefined);
  async function addSharedModel(fields: FormData) {
    if (!selectedProjectId || placingModelRef.current) return;
    const option = sharedModelOptions?.find(item => item.threedId + ':' + item.modelId === fields.get('model'));
    if (!option) return;
    placingModelRef.current = true;
    setPlacingModel(true);
    try {
      const response = await fetch('/api/project/threed-markers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: Number(selectedProjectId), threedId: option.threedId, modelId: option.modelId,
          positionX: Number(fields.get('x')), positionY: Number(fields.get('y')), positionZ: Number(fields.get('z')),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to place the model.');
      if (planImageProjectRef.current === selectedProjectId) {
        await loadData();
        showToastRef.current('Model placement added', 'success');
      }
    } catch (error) {
      showToastRef.current(error instanceof Error ? error.message : 'Unable to place the model.', 'error');
    } finally {
      placingModelRef.current = false;
      setPlacingModel(false);
    }
  }
  const sharedPlacement = !canEditProject && projectAccess?.projectId === String(selectedProjectId) &&
    !loading && selectedMarker?.type === 'models'
    ? data.threed.raw?.projectThreedMarkers?.find(marker => marker.id === Number(selectedMarker.id) && marker.markerType === 'models' && (projectAccess?.canEditModelPlacement || (projectAccess?.sharedModelOptions && session?.user?.id && marker.userId === session?.user?.id)))
    : undefined;
  const sharedCharacter = !canEditProject && !loading && projectAccess?.projectId === String(selectedProjectId) &&
    projectAccess?.canEditModelPlacement && selectedMarker?.type === 'characters'
    ? data.threed.raw?.projectThreedMarkers?.find(marker => marker.id === Number(selectedMarker.id) && marker.markerType === 'characters')
    : undefined;
  const sharedTransform = sharedPlacement ? [
    { name: 'positionX', label: 'X', value: Number(sharedPlacement.positionX ?? 0) },
    { name: 'positionY', label: 'Y', value: Number(sharedPlacement.positionY ?? 0) },
    { name: 'positionZ', label: 'Z', value: Number(sharedPlacement.positionZ ?? 0) },
    { name: 'rotationX', label: 'Rotate X (°)', value: Number(selectedMarker?.data?.rotationX ?? 0) * 180 / Math.PI },
    { name: 'rotationY', label: 'Rotate Y (°)', value: Number(selectedMarker?.data?.rotationYInstance ?? 0) * 180 / Math.PI },
    { name: 'rotationZ', label: 'Rotate Z (°)', value: Number(selectedMarker?.data?.rotationZ ?? 0) * 180 / Math.PI },
    { name: 'scaleMultiplier', label: 'Scale', value: Number(selectedMarker?.data?.scaleMultiplier ?? 1), min: 0.0001, max: 10000 },
  ] as const : [];
  if (!loading && unavailableProjectId !== null && unavailableProjectId === selectedProjectId) {
    return <section aria-labelledby="project-unavailable-title" className="mx-auto max-w-3xl px-4 py-10">
      <div className="threed-workspace-panel space-y-3 rounded-xl border p-6">
        <h1 id="project-unavailable-title" className="text-xl font-semibold">Project Unavailable</h1>
        <p className="text-sm text-muted-foreground">
          Check the Project link and make sure you have access.
          {session?.user?.id && ' If you received an invitation, open it from Project Invitations.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link href="/dashboard">Back to Dashboard</Link></Button>
          {session?.user?.id && <Button asChild><Link href={PROJECT_INVITATIONS_PATH}>Project Invitations</Link></Button>}
        </div>
      </div>
    </section>;
  }

  return (
    <ProjectPresentationBoundary projectId={selectedProjectId} mapOnly={viewMode === '2d'}>
    <PresentationViews projectId={canEditProject && !supportView ? Number(selectedProjectId) : null} viewer={session?.user?.id}>
    <SceneMultimediaProvider projectId={selectedProjectId} initialWorkspace={savedMultimediaWorkspace} workspaceSavedAt={savedMultimediaWorkspace ? initialProjectViewState?.savedAt : undefined} onRegisterWorkspace={registerMultimediaWorkspace} onOpenProjectPreview={() => { setWeatherProjectId(null); setMultimediaProjectId(selectedProjectId); }}>
    <ScenarioRunSlotProvider>
    <ProjectDetailsSections.Provider value={canEditProject ? { sections: designWorkspace.sections, change: (key, open) => changeArchitecture(draft => { const workspace = draft.workspace ?? defaultDesignWorkspace(); return { ...draft, workspace: { ...workspace, sections: { ...workspace.sections, [key]: open } } }; }) } : null}>
    <ProjectOverlayLayoutContext.Provider value={{
      positions: overlayPositions,
      canEditProject,
      projectKey: String(selectedProjectId),
      resetAll: () => setOverlayPositions({}),
      move: (id, position) => setOverlayPositions(current => {
        const next = { ...current };
        if (position) next[id] = position;
        else delete next[id];
        return next;
      }),
    }}>
      {ToastComponent}
      {!!sharedModelOptions?.length && (
        <details className="border-b bg-card px-3 py-2 text-xs">
          <summary className="cursor-pointer font-medium">Place an assigned model</summary>
          <form action={addSharedModel} className="mt-2 flex flex-wrap items-end gap-2">
            <label className="grid gap-1">Model
              <select name="model" className="h-8 rounded-md border bg-background px-2">
                {sharedModelOptions.map(item => (
                  <option key={item.threedId + ':' + item.modelId} value={item.threedId + ':' + item.modelId}>
                    {item.name} · {projectThreeDModules.find(module => module.id === item.threedId)?.name ?? item.threedId}
                  </option>
                ))}
              </select>
            </label>
            {['x', 'y', 'z'].map(axis => (
              <label key={axis} className="grid gap-1 uppercase">{axis}
                <input type="number" name={axis} defaultValue={0} step="any" required className="h-8 w-24 rounded-md border bg-background px-2" />
              </label>
            ))}
            <button type="submit" disabled={placingModel} className="h-8 rounded-md border px-3 disabled:opacity-50">Add placement</button>
          </form>
        </details>
      )}
      {sharedPlacement?.id !== undefined && !isProjectModelCanvasLocked(sharedPlacement.metadata) && (
        <form key={sharedPlacement.id + ':' + sharedTransform.map(field => field.value).join(',')}
          className="flex flex-wrap items-end gap-2 border-b bg-card p-2 text-xs"
          onSubmit={event => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            void handleUpdateModelInstance(Number(sharedPlacement.id), {
              positionX: Number(fields.get('positionX')),
              positionY: Number(fields.get('positionY')),
              positionZ: Number(fields.get('positionZ')),
              rotationX: Number(fields.get('rotationX')) * Math.PI / 180,
              rotationY: Number(fields.get('rotationY')) * Math.PI / 180,
              rotationZ: Number(fields.get('rotationZ')) * Math.PI / 180,
              scaleMultiplier: Number(fields.get('scaleMultiplier')),
            });
          }}>
          <span className="self-center font-medium">Model placement · {sharedPlacement.name}</span>
          {sharedTransform.map(field => (
            <label key={field.name} className="grid gap-1">{field.label}
              <input name={field.name} type="number" step="any" required defaultValue={field.value}
                min={'min' in field ? field.min : undefined} max={'max' in field ? field.max : undefined}
                className="h-8 w-24 rounded-md border bg-background px-2" />
            </label>
          ))}
          <button type="submit" disabled={updatingModelInstanceId != null} className="h-8 rounded-md border px-3 disabled:opacity-50">Save placement</button>
          <button type="button" disabled={updatingModelInstanceId != null || deletingModelInstanceId != null}
            className="h-8 rounded-md border px-3 text-destructive disabled:opacity-50"
            onClick={() => {
              if (window.confirm('Remove this model placement from the Project?')) {
                void handleDeleteModelInstance(Number(sharedPlacement.id), sharedPlacement.name || 'Model placement');
              }
            }}>Remove placement</button>
        </form>
      )}

      {sharedCharacter?.id !== undefined && (
        <form key={sharedCharacter.id + ':' + [sharedCharacter.positionX, sharedCharacter.positionY, sharedCharacter.positionZ].join(',')}
          className="flex flex-wrap items-end gap-2 border-b bg-card p-2 text-xs"
          onSubmit={event => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            void handleUpdateCharacterPosition(Number(sharedCharacter.id), {
              positionX: Number(fields.get('positionX')),
              positionY: Number(fields.get('positionY')),
              positionZ: Number(fields.get('positionZ')),
            });
          }}>
          <span className="self-center font-medium">Character position · {sharedCharacter.name}</span>
          {(['positionX', 'positionY', 'positionZ'] as const).map(axis => (
            <label key={axis} className="grid gap-1">{axis.slice(-1)}
              <input name={axis} type="number" step="any" required defaultValue={Number(sharedCharacter[axis])}
                className="h-8 w-24 rounded-md border bg-background px-2" />
            </label>
          ))}
          <button type="submit" disabled={updatingCharacterMarkerId != null || controlledCharacterId != null}
            className="h-8 rounded-md border px-3 disabled:opacity-50">Save position</button>
        </form>
      )}

      {/* Project Selector Dialog */}
      <ProjectSelectorDialog
        open={isProjectSelectorOpen}
        onOpenChange={setIsProjectSelectorOpen}
        onSelect={handleProjectSelect}
        onCreateNew={() => setIsProjectTemplateDialogOpen(true)}
      />
      {canEditProject && characterCopy && characterCopy.placement.projectId === selectedProjectId && <ProjectAssetCopyDialog
        key={characterCopy.id}
        kind="character"
        sourceId={characterCopy.id}
        sourceName={characterCopy.name}
        description={`Create a Character from the saved settings for ${characterCopy.name}. Then choose its spawn location in the Scene.`}
        attempts={assetCopyAttempts.current}
        primaryResultLabel="Place Copy"
        onSaved={id => {
          characterLibraryNeedsRefresh.current = true;
          copiedCharacterPlacements.current.set(id, characterCopy.placement);
        }}
        onCreated={id => placeCharacterCopy(id)}
        onClose={() => setCharacterCopy(null)}
      />}
      {canEditProject && libraryCopy && libraryCopy.projectId === selectedProjectId && <ProjectAssetCopyDialog
        key={`library-${libraryCopy.kind}-${libraryCopy.id}`}
        kind={libraryCopy.kind}
        sourceId={libraryCopy.id}
        sourceName={libraryCopy.name}
        description={`Save your own copy of ${libraryCopy.name}.`}
        attempts={assetCopyAttempts.current}
        primaryResultLabel="Place Copy"
        onSaved={() => {
          if (libraryCopy.kind === 'character') characterLibraryNeedsRefresh.current = true;
        }}
        onCreated={async id => {
          if (libraryCopy.kind === 'character') {
            await placeCharacterCopy(id, true);
          } else if (!await openModelLibrary(placementModelRole, id, {
            categorySlug: modelLibraryFromAssets ? libraryCategorySlug : undefined,
            fromProjectTour: projectTourLibrary === 'models',
            fromProjectAssets: modelLibraryFromAssets,
          })) {
            throw new Error('The Model copy is saved. Review its files in Admin before placing it.');
          }
        }}
        onClose={() => setLibraryCopy(null)}
      />}
      <AddShapeDialog open={isAddShapeOpen} onOpenChange={setIsAddShapeOpen} onCreate={createSceneShape} />
      {!loading && canEditProject && selectedProjectId && <AssemblyPlacementDialog
        key={selectedProjectId}
        open={isAssemblyPlacementOpen}
        projectId={Number(selectedProjectId)}
        modules={projectThreeDModules}
        initialModuleId={placementThreedId}
        onOpenChange={setIsAssemblyPlacementOpen}
        onPlaced={(markers, name, modelCategoriesById) => {
          if (assemblyProjectScope.current !== selectedProjectId) return;
          setData(current => applyThreeDProjectClientTransaction(current, {
            markers: {
              upsert: markers,
            },
            modelCategoriesById,
          }));
          const placedMarker = data.threed.raw
            ? buildThreeDRuntimeMarkerResult({
              ...data.threed.raw,
              projectThreedMarkers: markers,
            }).markers.find(marker => marker.id === markers[0]?.markerId)
            : null;
          if (placedMarker) {
            selectArchitecture(null);
            groundMapInspector?.setOpen(false);
            setSensorInspector(null);
            setGroupInspector(null);
            setSelectedIncident(null);
            setSelectedMarker(placedMarker);
          }
          setIsModelLibraryOpen(false);
          setIsProjectAssetsOpen(true);
          showToastRef.current(`${name}: ${markers.length} Models placed`, 'success');
        }}
      />}
      {!loading && canEditProject && selectedProjectId && <ProjectTerrainDialog
        open={isTerrainOpen}
        projectId={Number(selectedProjectId)}
        modules={projectThreeDModules}
        surface={projectTerrain}
        savedSurface={savedProjectTerrain}
        groundMap={initialProjectViewState?.threeD?.groundMap}
        metersPerSceneUnit={metersPerSceneUnit}
        saving={savingProjectMarkers}
        onChange={surface => {
          setProjectTerrain(surface);
          setIsTerrainDetailsOpen(Boolean(surface));
          if (surface) {
            setSelectedMarker(null);
            setSelectedIncident(null);
            setSensorInspector(null);
            setGroupInspector(null);
            groundMapInspector?.setOpen(false);
          }
        }}
        onClose={() => setIsTerrainOpen(false)}
      />}
      <ProjectTemplateDialog
        open={isProjectTemplateDialogOpen}
        onOpenChange={setIsProjectTemplateDialogOpen}
        onCreated={handleProjectSelect}
      />
      {selectedProjectId && canEditProject && duplicateDialogProject === selectedProjectId && <ProjectDuplicateDialog
        key={selectedProjectId}
        sourceProjectId={Number(selectedProjectId)}
        sourceName={projectInfo?.name || `Project #${selectedProjectId}`}
        attempts={duplicateAttempts.current}
        capture={() => {
          if (initialProjectViewState && restoredWorkspaceRef.current !== initialProjectViewState
            || viewMode !== '2d' && !projectThreeDViewStateProviderRef.current
            || (viewMode === '2d' || viewMode === 'combined') && !projectMapViewStateProviderRef.current
            || !multimediaWorkspaceProviderRef.current) {
            throw new Error('Wait for the Project workspace to finish loading before creating a version.');
          }
          // Save As also copies dormant Model placements held only by the server.
          return captureProjectSnapshot(true);
        }}
        begin={() => {
          if (duplicateDisabled || projectSaveBusy.current || placingModelRef.current || designModelSaveBusy.current) throw new Error('Wait for the current Project edit to finish.');
          if (unconfirmedModelCopies.current.has(selectedProjectId)) throw new Error('Reload this Project to confirm the Model copy before using Save As.');
          const requestId = ++saveRequestRef.current;
          projectSaveBusy.current = true;
          return () => {
            if (saveRequestRef.current === requestId) projectSaveBusy.current = false;
          };
        }}
        onOpenProject={openDuplicatedProject}
        onClose={() => setDuplicateDialogProject(null)}
      />}

      {!supportView && !loading && selectedProjectId && weatherProjectId === selectedProjectId && <ProjectWeatherOverlay key={`weather:${selectedProjectId}`} canEdit={canEditProject} projectId={selectedProjectId} onClose={() => { setWeatherProjectId(null); weatherTriggerRef.current?.focus(); }} />}
      {!supportView && !loading && selectedProjectId && <ProjectMultimediaOverlay key={`multimedia:${selectedProjectId}`} canEdit={canEditProject} projectId={selectedProjectId} open={multimediaProjectId === selectedProjectId} onClose={() => { setMultimediaProjectId(null); multimediaTriggerRef.current?.focus(); }} />}

      {/* Keep toolbar dropdowns above workspace panels in the Project stacking context. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[70]">
      <div inert={viewMode !== 'design' && viewMode !== '2d' && !isThreeDPresentationComplete}
        style={{ ...(viewMode !== 'design' && viewMode !== '2d' && !isThreeDPresentationComplete ? { visibility: 'hidden' as const, height: 37, overflow: 'hidden' } : {}) }}
        className="threed-project-toolbar pointer-events-auto m-0 flex flex-wrap items-center justify-between gap-2 px-1 py-1">
        
        {supportView ? <div className="flex flex-wrap items-center gap-2 px-2 text-xs">
          <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-amber-700 dark:text-amber-300">Support View · Read Only</span>
          <span>{projectInfo?.name}</span>
          <a href={supportView.returnHref} className="underline">Back to Support View</a>
        </div> : <ProjectHeaderMenu
          canEditProject={canEditProject}
          selectedProjectId={selectedProjectId}
          projectName={projectInfo?.name}
          isOpen={isProjectSummaryOpen}
          trafficItemCount={data.traffic.total || 0}
          threeDItemCount={data.threed.total || 0}
          hasRealData={hasRealData}
          isStale={isStale}
          dataAge={dataAge}
          lastUpdated={lastUpdated}
          savingProject={savingProjectMarkers}
          projectAssetCount={projectRuntimeMarkers.length}
          projectAssetsOpen={projectAssetsExpanded}
          environments={projectEnvironmentMarkers.map((marker) => ({
            id: marker.id,
            name: marker.name,
          }))}
          onTrigger={() => {
            setIsSetupMenuOpen(false);
            setEnvironmentControlsCloseRequest((request) => request + 1);
            setIsSceneAddMenuOpen(false);
            if (selectedProjectId) {
              setIsProjectSummaryOpen((open) => !open);
            } else {
              setIsProjectSelectorOpen(true);
            }
          }}
          onDismiss={dismissProjectSummary}
          onChooseProject={() => {
            setIsProjectSummaryOpen(false);
            setIsProjectSelectorOpen(true);
          }}
          onCreateProject={() => {
            setIsProjectSummaryOpen(false);
            setIsProjectTemplateDialogOpen(true);
          }}
          onSaveProject={handleSaveThreeDProject}
          duplicateDisabled={duplicateDisabled}
          onDuplicateProject={openDuplicateDialog}
          onOpenProjectAssets={openProjectAssets}
          onOpenEnvironment={(markerId) => {
            const marker = projectEnvironmentMarkers.find((item) => item.id === markerId);
            if (marker) openEnvironmentDetails(marker);
          }}
          onOpenProjectTour={openProjectSetup}
          shareHref={canEditProject && selectedProjectId ? `/admin/projects/${selectedProjectId}/share` : undefined}
          onOpenProjectSettings={() => window.open(
            `/admin/projects/${selectedProjectId}`,
            '_blank',
            'noopener,noreferrer',
          )}
        />}
        
        {featuredCapture && featuredCapture.projectId === selectedProjectId && canEditProject && !supportView && viewMode === 'design' && (
          <FeaturedImageCapture projectId={featuredCapture.projectId} file={featuredCapture.file} onClose={saved => {
            setFeaturedCapture(null);
            if (saved) showToast('Project Featured Image saved.', 'success');
          }} />
        )}
        <ProjectSceneToolbar
          buildingStandardsMenu={!loading && !supportView && canEditProject && selectedProjectId && session?.user?.id ? (
            <BuildingStandardsMenu key={JSON.stringify([session.user.id, selectedProjectId])}
              projectId={Number(selectedProjectId)}
              disabled={Boolean(activeSceneOperation || savingProjectMarkers || placingModel || designActionsBusy ||
                transform.session || movingModelInstance || architecturePreview)}
              onOpen={() => {
                setEnvironmentControlsCloseRequest(request => request + 1);
                setIsSceneAddMenuOpen(false);
                setIsSetupMenuOpen(false);
                setIsProjectSummaryOpen(false);
              }} />
          ) : null}
          onCaptureFeaturedImage={captureWorkspace}
          commandPalette={selectedProjectId && !supportView && (
            <WorkspaceSearch
              initialPurpose={canEditProject && projectIdParam === selectedProjectId ? searchParams.get('start') : null}
              showChecklist={canEditProject}
              key={JSON.stringify([session?.user?.id, selectedProjectId, canInspectProjectAssets, canEditProject])}
              disabled={Boolean(activeSceneOperation || savingProjectMarkers || loading || placingModel ||
                designActionsBusy || transform.session || movingModelInstance || architecturePreview)}
              projectId={selectedProjectId}
              onProject={session?.user?.id ? handleProjectSelect : undefined}
              entries={() => [
                ...([
                  ['design', 'Design'],
                  ['3d', '3D'],
                  ['2d', '2D'],
                  ['combined', 'Combined'],
                ] as const).map(([mode, label]) => ({
                  label: 'View · ' + label,
                  run: () => handleViewModeChange(mode),
                })),
                ...(openEstimate ? [{
                  label: 'Materials & Estimates',
                  run: openEstimate,
                }] : []),
                ...(canInspectProjectAssets ? architectureAssets(architectureDraft.history.present).map(asset => ({
                  label: 'Architecture · ' + asset.label + ' · ' + asset.levelName,
                  run: () => locateArchitecture(asset.id),
                })) : []),
                ...(canInspectProjectAssets ? projectRuntimeMarkers.filter(marker => marker.isVisible).map(marker => ({
                  label: 'Asset · ' + (marker.name || marker.type) + ' · ' + marker.id,
                  run: () => selectProjectAsset(marker),
                })) : []),
              ]}
            />
          )}
          onOpenEstimate={openEstimate}
          canEditProject={canEditProject}
          supportReadOnly={Boolean(supportView)}
          multimediaOpen={multimediaProjectId === selectedProjectId}
          multimediaTriggerRef={multimediaTriggerRef}
          onToggleMultimedia={supportView ? undefined : () => { setWeatherProjectId(null); setMultimediaProjectId(current => current === selectedProjectId ? null : selectedProjectId); }}
          weatherOpen={weatherProjectId === selectedProjectId}
          weatherTriggerRef={weatherTriggerRef}
          onToggleWeather={supportView ? undefined : () => { setMultimediaProjectId(null); setWeatherProjectId(current => current === selectedProjectId ? null : selectedProjectId); }}
          measurementUnits={designWorkspace.measurementUnits ?? 'imperial'}
          onMeasurementUnitsChange={canEditProject ? measurementUnits => changeArchitecture(draft => ({ ...draft, workspace: { ...(draft.workspace ?? defaultDesignWorkspace()), measurementUnits } })) : undefined}
          workspaceSaveMessage={workspaceSaveMessage}
          workspaceDirty={workspaceDirty}
          designHistoryHostRef={setDesignHistoryHost}
          capturingWorkspace={capturingWorkspace}
          saveDisabled={loading || !canEditProject || placingModel || (viewMode === 'design' && designActionsBusy)}
          selectedProjectId={selectedProjectId}
          viewMode={viewMode}
          onViewModeChange={handleViewModeChange}
          presentationComplete={isThreeDPresentationComplete}

          sceneAddMenuOpen={isSceneAddMenuOpen}
          hasThreeDModule={projectThreeDModules.length > 0}
          onToggleSceneAddMenu={() => {
            setIsProjectSummaryOpen(false);
            const nextOpen = !isSceneAddMenuOpen;
            if (nextOpen) {
              setEnvironmentControlsCloseRequest((request) => request + 1);
              setIsSetupMenuOpen(false);
              handledProjectTourAutoOpen.current = selectedProjectId;
            }
            setIsSceneAddMenuOpen(nextOpen);
          }}
          onOpenModelLibrary={() => void openModelLibrary()}
          onOpenAddShape={() => { setIsSceneAddMenuOpen(false); setIsAddShapeOpen(true); }}
          onOpenSensorPicker={() => openSensorPicker()}
          onOpenSensorGroup={openNewSensorGroup}
          sensorSetupDisabled={sensorSetupDisabled}
          onOpenAssemblyPlacement={() => {
            if (!canEditProject || !selectedProjectId) return;
            cancelActiveSceneOperation();
            setIsSceneAddMenuOpen(false);
            setIsSetupMenuOpen(false);
            setIsAssemblyPlacementOpen(true);
            setViewMode(current => current === '2d' ? '3d' : current);
          }}
          onOpenTerrain={() => {
            if (!canEditProject || !selectedProjectId) return;
            setIsSceneAddMenuOpen(false);
            setIsTerrainOpen(true);
          }}
          onOpenCharacterLibrary={() => void openCharacterLibrary()}
          onOpenFarmBotLibrary={() => void openFarmBotLibrary()}
          onOpenBedPlacement={openBedPlacement}
          onOpenPlantingPlacement={() => void openPlantingPlacement()}
          activeOperation={activeSceneOperation}
          onCancelOperation={cancelActiveSceneOperation}
          projectAssetsTriggerRef={projectAssetsTriggerRef}
          projectAssetsOpen={projectAssetsExpanded}
          projectAssetCount={projectRuntimeMarkers.length}
          onToggleProjectAssets={() => {
            if (showDesignAssets) {
              toggleDesignAssets();
              if (!projectAssetsExpanded) window.requestAnimationFrame(() => {
                designAssetsHost?.querySelector<HTMLInputElement>('.threed-project-assets-search')?.focus();
              });
            } else if (isProjectAssetsOpen) closeProjectAssets(false);
            else openProjectAssets();
          }}
          setupMenuOpen={isSetupMenuOpen}
          scenariosOpen={isScenariosOpen}
          onSetupMenuOpenChange={(open) => {
            if (open) {
              setEnvironmentControlsCloseRequest(request => request + 1);
              setIsSceneAddMenuOpen(false);
              setIsProjectSummaryOpen(false);
            }
            setIsSetupMenuOpen(open);
          }}
          onOpenScenarios={() => {
            setIsSetupMenuOpen(false);
            setIsScenariosOpen(true);
            handledProjectTourAutoOpen.current = selectedProjectId;
          }}
          projectTourOpen={isProjectSetupOpen}
          onOpenProjectTour={() => {
            handledProjectTourAutoOpen.current = selectedProjectId;
            openProjectSetup();
          }}
          savingProject={savingProjectMarkers}
          onSaveProject={handleSaveThreeDProject}
        />


      </div>

      </div>

      <div>
      {/* Project Assets is independent of toolbar menu visibility. */}
      <div>
      {selectedProjectId && canEditProject && estimateProjectId === selectedProjectId && <EstimateDialog
        key={selectedProjectId}
        projectId={Number(selectedProjectId)}
        name={projectInfo?.name ?? 'Project ' + selectedProjectId}
        design={architectureDraft.history.present}
        units={designWorkspace.measurementUnits ?? 'imperial'}
        estimate={architectureDraft.estimate}
        onResolve={architectureDraft.estimateConflict ? keep => changeArchitecture(current => ({
          ...current,
          estimate: keep ? current.estimate : current.savedEstimate ? parseEstimate(JSON.parse(current.savedEstimate)) : undefined,
          estimateConflict: false,
        })) : undefined}
        onChange={estimate => changeArchitecture(current => ({
          ...current,
          estimate,
        }))}
        onClose={() => setEstimateProjectId(null)}
        onInspect={(id, target) => {
          if (target && !locateArchitecture(id, target)) {
            showToastRef.current('Check the level lock and finish any active operation before locating this object.', 'error');
            return;
          }
          setEstimateProjectId(null);
          if (!target) openDesignDetailsCard(id);
        }}
      />}
      <ProjectAssetsPanel
        libraryUserId={supportView ? undefined : session?.user?.id}
        onOpenEstimate={openEstimate}
        canEditProject={canEditProject}
        measurementUnits={designWorkspace.measurementUnits ?? 'imperial'}
        metersPerSceneUnit={metersPerSceneUnit}
        architecture={architectureDraft.history.present}
        selectedArchitectureId={architectureDraft.selected}
        onSelectArchitecture={openDesignDetailsCard}
        architectureLocateAvailable={!transform.session}
        onLocateArchitecture={id => locateArchitecture(id)}
        dockHost={designAssetsHost}
        resourceIssues={sceneResourceIssues?.projectId === selectedProjectId ? sceneResourceIssues.issues : []}
        selectedProjectId={selectedProjectId}
        isOpen={projectAssetsExpanded}
        onToggleExpanded={showDesignAssets ? toggleDesignAssets : undefined}
        search={projectAssetSearch}
        setSearch={setProjectAssetSearch}
        typeFilter={selectedProjectAssetCategory}
        setTypeFilter={setProjectAssetType}
        onOpenStarterObjects={canBrowseAssetLibraries
          ? () => void openModelLibrary('object', undefined, { fromProjectTour: showProjectTour, fromProjectAssets: true })
          : undefined}
        addAssetActions={canBrowseAssetLibraries ? {
          characters: { label: 'Add Character', onClick: () => void openCharacterLibrary(undefined, { fromProjectAssets: true }) },
          farmbots: { label: 'Add FarmBot', onClick: () => void openFarmBotLibrary() },
          beds: { label: 'Add Bed', onClick: openBedPlacement },
          plantings: { label: 'Add Planting', onClick: () => void openPlantingPlacement() },
        } : undefined}
        onBrowseModelCategory={canBrowseAssetLibraries ? (categorySlug) => {
          const isMaps = projectModelCategories.find(category => category.slug === categorySlug)?.isMaps;
          void openModelLibrary(isMaps ? 'environment' : 'object', undefined, {
            categorySlug,
            fromProjectTour: showProjectTour,
            fromProjectAssets: true,
          });
        } : undefined}
        catalogCategoriesStatus={modelCategoryCatalog.failed ? 'unavailable'
          : modelCategoryCatalog.categories ? 'ready' : loadCatalogCategories ? 'loading' : undefined}
        onRetryCatalogCategories={modelCategoryCatalog.retry}
        projectAssetTypes={projectAssetTypes}
        modelCategories={projectModelCategories}
        showTourCategories={showProjectTour && projectThreeDModules.length > 0}
        visibleProjectAssets={visibleProjectAssets}
        selectedMarker={selectedMarker}
        resolveRuntimeMarkerPosition={resolveRuntimeMarkerPosition}
        onDismiss={dismissProjectAssets}
        groundMapSelected={groundMapInspector?.open ?? false}
        onOpenGroundMap={canEditProject && viewMode !== '2d' ? () => { setIsTerrainDetailsOpen(false); groundMapInspector?.openSection('map'); } : undefined}
        terrain={projectTerrain}
        terrainSelected={isTerrainDetailsOpen && Boolean(projectTerrain)}
        onSelectTerrain={openTerrainDetails}
        onChooseTerrain={canEditProject ? () => setIsTerrainOpen(true) : undefined}
        selectedGroupId={groupInspector}
        onSelectGroup={openSensorGroup}
        onSelectAsset={selectProjectAsset}
        onLocateCharacter={transform.session || movingModelInstance ? undefined : marker => {
          if (!selectProjectAsset(marker)) return;
          setViewMode(current => current === '2d' ? '3d' : current);
          focusCharacter(marker.id);
        }}
        selectedSensorId={sensorInspector?.ownerId === selectedMarker?.id ? sensorInspector?.sensorId : null}
        onSelectSensor={openProjectSensor}
        onOpenSensorPicker={() => openSensorPicker()}
      />
      </div>
      {canEditProject && sensorPicker && sensorPicker.projectId === selectedProjectId && <ProjectSensorPicker
        markers={projectRuntimeMarkers}
        preferredIds={[selectedMarker?.id ?? '', goalGuide?.environmentId ?? '']}
        initialGroupId={sensorPicker.groupId}
        disabled={sensorSetupDisabled}
        onClose={() => setSensorPicker(null)}
        onConfigure={(marker, groupId) => {
          if (sensorSetupDisabled) return;
          setSensorPicker(null);
          openProjectSensor(marker, '__new__', { groupId: groupId || undefined, goal: marker.id === goalGuide?.environmentId });
        }}
      />}
      <ProjectScenariosPanel
        key={selectedProjectId ?? 'none'}
        isOpen={canEditProject && Boolean(selectedProjectId) && isThreeDPresentationComplete && isScenariosOpen}
        projectId={String(selectedProjectId ?? '')}
        markers={projectRuntimeMarkers}
        growthMarkers={growthMarkers}
        onOpenGrowth={marker => {
          if (!selectProjectAsset(marker)) return;
          setViewMode(current => current === '2d' ? '3d' : current);
          setIsScenariosOpen(false);
        }}
        selected={scenarioPanelState.selected}
        guide={scenarioPanelState.guide}
        goalTools={{
          editingDisabled: Boolean(transform.session),
          onOpenGroup: openSensorGroup,
          onOpenSensor: (marker, sensorId, groupId) => openProjectSensor(marker, sensorId, groupId ? { groupId, goal: true } : undefined),
          onWatchGroup: watchSensorGroup,
        }}
        startedScenarioName={scenarioStartRequest?.projectId === Number(selectedProjectId) ? scenarioStartRequest.name
          : initialProjectViewState?.threeD?.scenarioRuntime?.active?.projectId === Number(selectedProjectId)
            ? initialProjectViewState.threeD.scenarioRuntime.active.name : null}
        onSelectedChange={(selected: ProjectScenarioSelection | null) => setScenarioPanelState(current => ({ ...current, selected }))}
        onGuideChange={(guide: ProjectScenarioGuideState) => setScenarioPanelState(current => ({ ...current, guide }))}
        onClose={() => setIsScenariosOpen(false)}
        onStartScenario={scenario => {
          setViewMode(current => current === '2d' ? '3d' : current);
          setScenarioStartRequest(current => ({ ...scenario, sequence: (current?.sequence ?? 0) + 1 }));
        }}
      />
      <div id="project-setup-panel">
        <ProjectSetupPanel
          key={selectedProjectId}
          onFrameDesign={viewMode !== '2d' && (architectureDraft.history.present.walls.length || architectureDraft.history.present.floors.length)
            ? () => setTourFrameRequest({
              projectId: Number(selectedProjectId),
              design: 'fit',
            })
            : undefined}
          evidence={tourEvidence}
          projectId={Number(selectedProjectId)}
          preferences={projectTour}
          onPreferencesChange={setTourDraft}
          isOpen={canEditProject && Boolean(selectedProjectId) && isThreeDPresentationComplete && showProjectTour}
          hasThreeDModule={projectThreeDModules.length > 0}
          hasEnvironment={projectEnvironmentMarkers.length > 0
            || projectTerrain !== null
            || starterGroundMapRequest?.projectId === Number(selectedProjectId)
            || Boolean(initialProjectViewState?.threeD?.groundMap?.visualMode === 'image'
              || (initialProjectViewState?.threeD?.groundMap?.visualMode === 'procedural'
                && initialProjectViewState.threeD.groundMap.surface))}
          canChooseStarterGround={!projectTerrain && projectEnvironmentMarkers.length === 0}
          onChooseStarterGround={surface => {
            if (!selectedProjectId || !projectThreeDModules.length || projectTerrain || projectEnvironmentMarkers.length) return;
            setViewMode(current => current === '2d' ? '3d' : current);
            setStarterGroundMapRequest({ projectId: Number(selectedProjectId), surface });
          }}
          onChooseTerrain={() => setIsTerrainOpen(true)}
          hasCharacter={projectRuntimeMarkers.some((marker) => marker.type === 'characters')}
          hasSceneModel={projectRuntimeMarkers.some(
            (marker) => marker.type === 'models'
              && marker.metadata?.placementRole !== 'environment',
          )}
          onClose={() => {
            setIsProjectSetupOpen(false);
            setIsSetupMenuOpen(false);
            handledProjectTourAutoOpen.current = selectedProjectId;
          }}
          onAddEnvironment={() => void openModelLibrary('environment', undefined, { fromProjectTour: true })}
          onAddCharacter={() => void openCharacterLibrary(undefined, { fromProjectTour: true })}
          sceneReadiness={tourScene?.projectId === Number(selectedProjectId) ? tourScene.readiness : undefined}
          saveMessage={savingProjectMarkers ? 'Saving Project…' : workspaceSaveMessage}
          saveFailed={Boolean(architectureSaveError)}
          controlsBusy={Boolean(activeSceneOperation || transform.session || savingProjectMarkers || loading)}
          onFrameScene={() => {
            setViewMode(current => current === '2d' ? '3d' : current);
            setCameraMode('stationary');
            setTourFrameRequest({ projectId: Number(selectedProjectId) });
          }}
          onFrameModel={() => {
            setSelectedMarker(null);
            setSelectedIncident(null);
            setViewMode(current => current === '2d' ? '3d' : current);
            setCameraMode('stationary');
            setTourFrameRequest({ projectId: Number(selectedProjectId), modelOnly: true });
          }}
          onSaveProject={handleSaveThreeDProject}
          onOpenModelLibrary={() => void openModelLibrary('object', undefined, { fromProjectTour: true })}
          onOpenProjectSettings={() => {
            setIsProjectSetupOpen(false);
            setIsScenariosOpen(false);
            setIsSetupMenuOpen(false);
            window.open(
              `/admin/projects/${selectedProjectId}`,
              '_blank',
              'noopener,noreferrer',
            );
          }}
        />
      </div>
      <div>
      <ThreeDModelLibraryPanel
        dockHost={designAssetsHost}
        isOpen={canEditProject && Boolean(selectedProjectId) && isModelLibraryOpen}
        viewMode={viewMode}
        projectModules={projectThreeDModules}
        selectedModuleId={placementThreedId}
        onSelectedModuleChange={setPlacementThreedId}
        categories={libraryCategories}
        selectedCategorySlug={selectedLibraryCategorySlug}
        onSelectedCategoryChange={(slug) => {
          setLibraryCategorySlug(slug);
          setInspectedLibraryModelId(null);
          setPlacementModelRole(libraryCategories.find(category => category.slug === slug)?.isMaps ? 'environment' : 'object');
        }}
        search={libraryModelSearch}
        onSearchChange={(value) => {
          setLibraryModelSearch(value);
          setInspectedLibraryModelId(null);
        }}
        allModelCount={libraryModels.length}
        visibleModels={visibleLibraryModels}
        inspectedModel={inspectedLibraryModel}
        inspectedModelId={inspectedLibraryModelId}
        onInspectModel={inspectModelLibraryItem}
        placementModel={placementModel}
        placementDraft={modelPlacementDraft}
        onPlacementDraftChange={(field, value) => setModelPlacementDraft(current => ({ ...current, [field]: value }))}
        onPlaceAtCoordinates={(model) => {
          if (![modelPlacementDraft.x, modelPlacementDraft.y, modelPlacementDraft.z].every(value => value.trim() && Number.isFinite(Number(value)))) return;
          void handleModelPlacement({ x: Number(modelPlacementDraft.x), y: Number(modelPlacementDraft.y), z: Number(modelPlacementDraft.z) }, model);
        }}
        placementScaleMultiplier={placementScaleMultiplier}
        onPlacementScaleMultiplierChange={setPlacementScaleMultiplier}
        placementRole={placementModelRole}
        onPlacementRoleChange={setPlacementModelRole}
        loading={loadingLibraryModels}
        placing={placingModel}
        fromProjectTour={projectTourLibrary === 'models' && isProjectSetupOpen}
        fromProjectAssets={modelLibraryFromAssets}
        onBeginPlacement={beginModelLibraryPlacement}
        onDuplicateModel={model => {
          if (selectedProjectId) setLibraryCopy({ kind: 'model', id: model.id, name: model.modelName, projectId: selectedProjectId });
        }}
        onCancelPlacement={() => {
          setPlacementModel(null);
          setPlacementScaleMultiplier(String(calibratedThreeDModelPlacementMultiplier(inspectedLibraryModel, metersPerSceneUnit) ?? 1));
          if (projectTourLibrary !== 'models') setPlacementModelRole('object');
        }}
        onClose={() => {
          setPlacementModel(null);
          setPlacementScaleMultiplier('1');
          setInspectedLibraryModelId(null);
          setIsModelLibraryOpen(false);
          if (projectTourLibrary === 'models' || modelLibraryFromAssets) setIsProjectAssetsOpen(true);
          if (projectTourLibrary === 'models') setProjectTourLibrary(null);
          setModelLibraryFromAssets(false);
        }}
      />
      </div>

      <div>
      <ThreeDCharacterLibraryPanel
        dockHost={designAssetsHost}
        isOpen={canEditProject && Boolean(selectedProjectId) && isCharacterLibraryOpen}
        projectModules={projectThreeDModules}
        selectedModuleId={placementThreedId}
        onSelectedModuleChange={setPlacementThreedId}
        characters={libraryCharacters}
        placedCharacterIds={placedCharacterIds}
        loading={loadingLibraryCharacters}
        placing={placingCharacter}
        fromProjectTour={projectTourLibrary === 'characters' && isProjectSetupOpen}
        fromProjectAssets={characterLibraryFromAssets}
        onRetry={characterLibraryLoadFailed ? () => void openCharacterLibrary(undefined, {
          fromProjectTour: projectTourLibrary === 'characters',
          fromProjectAssets: characterLibraryFromAssets,
        }) : undefined}
        placementCharacter={placementCharacter}
        onSelectCharacter={beginCharacterLibraryPlacement}
        onDuplicateCharacter={character => {
          if (selectedProjectId) setLibraryCopy({ kind: 'character', id: character.id, name: character.name, projectId: selectedProjectId });
        }}
        onCancelPlacement={() => setPlacementCharacter(null)}
        onClose={() => {
          setPlacementCharacter(null);
          setIsCharacterLibraryOpen(false);
          if (characterLibraryFromAssets) setIsProjectAssetsOpen(true);
          setCharacterLibraryFromAssets(false);
          if (projectTourLibrary === 'characters') setProjectTourLibrary(null);
        }}
      />
      </div>

      <div>
      <ThreeDFarmBotLibraryPanel
        dockHost={designAssetsHost}
        isOpen={canEditProject && Boolean(selectedProjectId) && isFarmBotLibraryOpen}
        projectModules={projectThreeDModules}
        selectedModuleId={placementThreedId}
        onSelectedModuleChange={setPlacementThreedId}
        farmBots={libraryFarmBots}
        placedFarmBotIds={placedFarmBotIds}
        loading={loadingLibraryFarmBots}
        placing={placingFarmBot}
        placementFarmBot={placementFarmBot}
        placementDraft={farmBotPlacementDraft}
        onPlacementDraftChange={(field, value) => {
          setFarmBotPlacementDraft((current) => ({ ...current, [field]: value }));
        }}
        onSelectFarmBot={(farmBot) => {
          setPlacementFarmBot(farmBot);
          setViewMode(current => current === '2d' ? '3d' : current);
        }}
        onCancelPlacement={() => setPlacementFarmBot(null)}
        onClose={() => {
          setPlacementFarmBot(null);
          setIsFarmBotLibraryOpen(false);
        }}
      />
      </div>

      <ThreeDBedPlacementPanel
        dockHost={designAssetsHost}
        isOpen={canEditProject && Boolean(selectedProjectId) && isBedPlacementOpen}
        projectModules={projectThreeDModules}
        selectedModuleId={placementThreedId}
        draft={bedPlacementDraft}
        placementActive={bedPlacementActive}
        placing={placingBed}
        onSelectedModuleChange={setPlacementThreedId}
        onDraftChange={(field, value) => {
          setBedPlacementDraft((current) => ({ ...current, [field]: value }));
        }}
        onBeginPlacement={() => {
          setBedPlacementActive(true);
          setViewMode(current => current === '2d' ? '3d' : current);
        }}
        onCancelPlacement={() => setBedPlacementActive(false)}
        onClose={() => {
          setBedPlacementActive(false);
          setIsBedPlacementOpen(false);
        }}
      />

      <ThreeDPlantingPlacementPanel
        dockHost={designAssetsHost}
        isOpen={canEditProject && Boolean(selectedProjectId) && isPlantingPlacementOpen}
        projectModules={projectThreeDModules}
        selectedModuleId={placementThreedId}
        plants={plantingOptions}
        sourceModelName={plantingSource?.name}
        loadFailed={plantLoadFailed}
        beds={(data.threed.raw?.beds ?? []).map((bed: any) => ({
          id: Number(bed.id),
          name: typeof bed.name === 'string' ? bed.name : null,
        }))}
        draft={plantingPlacementDraft}
        loadingPlants={loadingPlantingOptions}
        placementActive={plantingPlacementActive}
        placing={placingPlanting}
        onSelectedModuleChange={setPlacementThreedId}
        onDraftChange={(field, value) => {
          setPlantingPlacementDraft((current) => ({ ...current, [field]: value }));
        }}
        onBeginPlacement={() => {
          setViewMode(current => current === '2d' ? '3d' : current);
          setPlantingPlacementActive(true);
        }}
        onCancelPlacement={() => setPlantingPlacementActive(false)}
        onClose={() => {
          setPlantingPlacementActive(false);
          setIsPlantingPlacementOpen(false);
        }}
      />
      {/* ✅ Map Container */}
      <div ref={sceneSurfaceRef} className="absolute inset-0" data-threed-surface-mode={viewMode}>
      <DesignWorkspace reserveToolbar={viewMode === '2d'} split={designWorkspace.split} onSplitChange={split => changeArchitecture(draft => ({ ...draft, workspace: { ...(draft.workspace ?? defaultDesignWorkspace()), split } }))} assetsHostRef={setDesignAssetsHost} active={viewMode === 'design'} editor={designVisited && selectedProjectId ? <DesignEditor selectedModel={designModel} onSaveModel={saveDesignModel} modelBusy={updatingModelInstanceId != null || deletingModelInstanceId != null} selectedModelId={!architectureDraft.selected && selectedMarker?.type === 'models' ? String(selectedMarker.id) : null} modelImages={planModelImages.projectId === Number(selectedProjectId) ? Object.values(planModelImages.images) : []}
        characters={projectRuntimeMarkers.filter(marker => marker.type === 'characters'
          && marker.isActive !== false && marker.isVisible !== false
          && marker.data?.visible !== false && (marker.data?.status ?? 'active') === 'active')}
        selectedCharacterId={selectedMarker?.type === 'characters' ? selectedMarker.id : null}
        terrain={displayTerrain} metersPerSceneUnit={metersPerSceneUnit} onModelSelect={id => { const marker = projectRuntimeMarkers.find(marker => String(marker.id) === id); if (marker) selectProjectAsset(marker); }} key={selectedProjectId} frameRequest={architectureFrame?.projectId === selectedProjectId ? architectureFrame : null} active={viewMode === 'design'} historyHost={designHistoryHost} onActionsBusyChange={setDesignActionsBusy} canSave={canEditProject && !loading}
        paletteUserId={session?.user?.id}
        detailsCard={designDetailsHost && designDetailsSelection?.projectId === selectedProjectId && designDetailsSelection.id === architectureDraft.selected
          && !selectedMarker && !selectedIncident && !isTerrainDetailsOpen && groupInspector === null && !groundMapInspector?.open ? {
            host: designDetailsHost,
            faceRequest: designDetailsSelection,
            leftOffsetRem: isLeftSceneWorkspaceOpen ? 18 : 0,
            onClose: () => setDesignDetailsSelection(null),
          } : undefined}
        scene={{
          projectId: Number(selectedProjectId),
          projectName: projectInfo?.name ?? `Project #${selectedProjectId}`,
          draft: architectureDraft,
          onChange: changeArchitecture,
          placedModelIds: data.threed.raw?.projectThreedMarkers?.filter(row => row.markerType === 'models').map(row => row.markerId),
          onMoveModels: moveDesignModels,
          onSelect: selectArchitecture,
          onOpenDetailsCard: openDesignDetailsCard,
          getElevationCamera: sceneViewMode === '2d' ? undefined : () => projectThreeDViewStateProviderRef.current?.(),
          onEditInPlan: () => setViewMode('design'),
          onSave: handleSaveThreeDProject,
          saving: savingProjectMarkers,
          onPreview: setArchitecturePreview,
          onVisibility: showArchitecture,
          error: architectureSaveError,
        }} /> : null}>
      <Card data-project-canvas className="h-full gap-0 rounded-none border-0 py-0 shadow-none">
        <CardContent className="h-full p-0 overflow-hidden">
          <div className="h-full">
            
            {/* Pass cameraMode to combined view's 3D UnifiedMapView */}
            <div ref={containerRef} className="relative flex h-full w-full flex-col">
              <div hidden={sceneViewMode === '2d'} className="min-h-0 flex-shrink-0" style={{ height: sceneViewMode === 'combined' ? panelHeight + '%' : '100%' }}>
              {(sceneViewMode !== '2d' || hasOpenedThreeD) && <SceneSurfaceModeContext.Provider value={sceneSurfacePresentation}>
              <UnifiedMapView canEditProject={canEditProject} architectureFrameRequest={viewMode === '2d' && architectureFrame?.projectId === selectedProjectId ? architectureFrame : null} architecture={architecturePreview ?? architectureDraft.history.present}
                sceneContextBlocked={sceneViewMode === '2d' || Boolean(activeSceneOperation || savingProjectMarkers || loading || architecturePreview)}
                getSceneMarkerContextActions={getSceneMarkerContextActions}
                onOpenDesignDetailsCard={openDesignDetailsCard}

                terrain={displayTerrain}

                measurementUnits={designWorkspace.measurementUnits ?? 'imperial'}
                onMeasurementUnitsChange={canEditProject ? measurementUnits => changeArchitecture(draft => ({ ...draft, workspace: { ...(draft.workspace ?? defaultDesignWorkspace()), measurementUnits } })) : undefined}
                metersPerSceneUnit={metersPerSceneUnit}
                onModelPlanImage={handleModelPlanImage}
                selectedArchitectureId={architectureDraft.selected}
                onArchitectureSelect={(id, side) => id && side ? openDesignDetailsCard(id, side) : selectArchitecture(id)}
                architectureLevelId={designWorkspace.visibleLevelIds ?? (designWorkspace.showAllLevels ? undefined : designWorkspace.levelId)}
                architectureShowRoofs={viewMode !== 'design' || architectureVisibility.showRoofs}
                onResourceIssuesChange={handleResourceIssuesChange}
                projectId={selectedProjectId ? Number(selectedProjectId) : null}
                supportSessionId={supportView?.sessionId}
                onThreeDPresentationComplete={handleThreeDPresentationComplete}
                onOpen2DView={() => handleViewModeChange('2d')}
                environmentControlsCloseRequest={environmentControlsCloseRequest}
                scenarioStartRequest={scenarioStartRequest}
                sensorGroupMonitorRequest={sensorGroupMonitorRequest}
                sensorSetupActions={canEditProject ? {
                  disabled: sensorSetupDisabled,
                  addSensor: openSensorPicker,
                  newGroup: openNewSensorGroup,
                  openScenarios: () => setIsScenariosOpen(true),
                } : undefined}
                canRunSimulations={!supportView && projectAccess?.projectId === String(selectedProjectId)}
                saveSimulationResults={canEditProject}
                onSimulationParticipantsChange={(id, target) => {
                  setLiveControlledCharacterPosition(null); setCameraMode('stationary'); setControlledCharacterId(id);
                  setActionTarget(target); setOrchestrationStatus(null);
                }}
                scenarioOverlayLeftOffsetRem={scenarioOverlayLeftOffsetRem}
                scenarioOverlaysObscured={scenarioOverlaysObscured}
                scenarioInstructionDimmed={projectAssetsExpanded}
                onEnvironmentControlsOpenChange={handleEnvironmentControlsOpenChange}
                onOpenEnvironmentDetails={canEditProject && selectedProjectId ? () => {
                  if (projectEnvironmentMarkers.length) {
                    openEnvironmentDetails();
                  } else {
                    setIsProjectSetupOpen(false);
                    void openModelLibrary('environment');
                  }
                } : undefined}
                onOpenTerrainDetails={openTerrainDetails}
                savedTerrainPlacement={savedProjectTerrain?.placement ?? null}
                environmentModelName={projectEnvironmentMarkers[0]?.name}
                hasProjectEnvironment={projectEnvironmentMarkers.length > 0}
                runtimeMarkerRegistry={projectRuntimeMarkerRegistryRef.current}
                ballCenterSource={ballCenterSource}
                geographicOrigin={projectGeographicOrigin}
                data={data}
                layers={layers}
                viewMode="3d"
                onIncidentSelect={(incident) => setSelectedIncident(incident)}
                onMarkerSelect={marker => { if (marker) selectProjectAsset(marker); else selectArchitecture(null); }}
                onFocusMarker={handleFocusMarker}
                selectedIncident={selectedIncident}
                selectedMarker={selectedMarker}
                height="100%"
                visibleAssetTypes={visibleAssetTypes}
                controlledCharacterId={controlledCharacterId}
                onControlChange={handleControlChange}
                cameraMode={cameraMode}
                onCameraModeChange={setCameraMode}
                focusRequest={focusRequest}
                characterFocusRequest={characterFocusRequest}
                starterGroundMapRequest={starterGroundMapRequest}
                tourFrameRequest={tourFrameRequest}
                onTourSceneReadiness={showProjectTour ? handleTourSceneReadiness : undefined}
                sensorFocusRequest={sensorFocusRequest}
                sensorFocusPosition={sensorFocusPosition}
                actionTarget={actionTarget}
                actionTargetFocusRequest={actionTargetFocusRequest}
                placementModel={placementModel}
                onModelPlacement={handleModelPlacement}
                movingModelName={movingModelInstance?.name ?? null}
                onModelReposition={handleThreeDModelReposition}
                placementCharacterName={placementCharacter?.name ?? null}
                onCharacterPlacement={handleCharacterPlacement}
                placementFarmBotName={placementFarmBot?.name ?? null}
                onFarmBotPlacement={handleFarmBotPlacement}
                placementBedName={bedPlacementActive ? bedPlacementDraft.name : null}
                onBedPlacement={handleBedPlacement}
                growthPreview={growthPreview?.projectId === selectedProjectId && growthPreview?.markerId === selectedMarker?.id
                  ? growthPreview : null}
                placementPlantingName={plantingPlacementActive
                  ? plantingOptions.find((plant) => String(plant.id) === plantingPlacementDraft.plantId)?.commonName ?? 'Planting'
                  : null}
                onPlantingPlacement={handlePlantingPlacement}
                selectedSensorId={sensorInspector?.ownerId === selectedMarker?.id ? sensorInspector?.sensorId : null}
                placementPhysicsSensor={placementPhysicsSensorPreview}
                onPhysicsSensorPlacement={handlePhysicsSensorPlacement}
                onProjectMarkerSnapshotProviderChange={handleProjectMarkerSnapshotProviderChange}
                projectAppearance={projectSetup?.threeD}
                initialProjectViewState={initialProjectViewState}
                onProjectThreeDViewStateProviderChange={handleProjectThreeDViewStateProviderChange}
                onRuntimeMarkerPositionResolverChange={handleRuntimeMarkerPositionResolverChange}
                onRejectedProjectMarkerDelete={handleRejectedProjectMarkerDelete}
                onRejectedCharacterMarkerRepair={handleRejectedCharacterMarkerRepair}
              />
              </SceneSurfaceModeContext.Provider>}
              </div>
              <ScenePanelDivider hidden={sceneViewMode !== 'combined'} containerRef={containerRef} value={panelHeight} onChange={setPanelHeight} axis="vertical" label="Resize 3D and 2D panels" />
              <div hidden={sceneViewMode !== '2d' && sceneViewMode !== 'combined'} className="relative isolate min-h-0 flex-1">
              <UnifiedMapView canEditProject={canEditProject} architectureFrameRequest={viewMode === '2d' && architectureFrame?.projectId === selectedProjectId ? architectureFrame : null} architecture={architecturePreview ?? architectureDraft.history.present}
                terrain={displayTerrain}
                metersPerSceneUnit={metersPerSceneUnit}
                selectedArchitectureId={architectureDraft.selected}
                onArchitectureSelect={selectArchitecture}
                architectureLevelId={designWorkspace.visibleLevelIds ?? (designWorkspace.showAllLevels ? undefined : designWorkspace.levelId)}
                architectureShowRoofs={viewMode !== 'design' || architectureVisibility.showRoofs}
                onResourceIssuesChange={handleResourceIssuesChange}
                projectId={selectedProjectId ? Number(selectedProjectId) : null}
                runtimeMarkerRegistry={projectRuntimeMarkerRegistryRef.current}
                ballCenterSource={ballCenterSource}
                geographicOrigin={projectGeographicOrigin}
                data={data}
                layers={layers}
                viewMode="2d"
                onIncidentSelect={(incident) => setSelectedIncident(incident)}
                onMarkerSelect={marker => { if (marker) selectProjectAsset(marker); else selectArchitecture(null); }}
                onFocusMarker={handleFocusMarker}
                selectedIncident={selectedIncident}
                selectedMarker={selectedMarker}
                height="100%"
                visibleAssetTypes={visibleAssetTypes}
                controlledCharacterId={controlledCharacterId}
                onControlChange={handleControlChange}
                placementModel={placementModel}
                onModelPlacement={handleModelPlacement}
                onModelMove={handleMoveModelInstance}
                projectAppearance={projectSetup?.threeD}
                initialProjectViewState={initialProjectViewState}
                onProjectMapViewStateProviderChange={handleProjectMapViewStateProviderChange}
              /></div>
            </div>
          </div>
        </CardContent>
      </Card>
      </DesignWorkspace>
      </div>

      {/* ✅ v0.15.2: Details Card — rendered outside map to avoid Leaflet interference */}
      <div
        hidden={viewMode !== '2d' && !isThreeDPresentationComplete}
        inert={viewMode !== '2d' && !isThreeDPresentationComplete}
      >
      <div ref={setDesignDetailsHost} />
      {projectTerrain && isTerrainDetailsOpen && !groundMapInspector?.open && groupInspector === null && <TerrainDetailsCard
        surface={projectTerrain}
        projectId={selectedProjectId ?? ''}
        canEdit={canEditProject}
        leftOffsetRem={isLeftSceneWorkspaceOpen ? 18 : 0}
        fitted={displayTerrain ?? undefined}
        savedPlacement={savedProjectTerrain?.placement ?? null}
        onChange={setProjectTerrain}
        onChoose={() => setIsTerrainOpen(true)}
        onClose={() => setIsTerrainDetailsOpen(false)}
        onSave={handleSaveThreeDProject}
        saving={savingProjectMarkers}
      />}
      {canEditProject && <>
      <GroundMapInspector available={viewMode !== '2d' && isThreeDPresentationComplete} onSave={handleSaveThreeDProject} saving={savingProjectMarkers} />
      {groupInspector !== null && !groundMapInspector?.open && <SensorGroupInspector
        key={`${selectedProjectId}:${groupInspector}`}
        groupId={groupInspector} markers={projectRuntimeMarkers}
        leftOffsetRem={isLeftSceneWorkspaceOpen ? 18.75 : 0.75}
        onClose={() => setGroupInspector(null)}
        onSelectGroup={setGroupInspector}
        onSelectSensor={openProjectSensor}
        onWatchGroup={watchSensorGroup}
        editingDisabled={Boolean(transform.session)}
      />}
      </>}
      {canInspectProjectAssets && <div hidden={groupInspector !== null || Boolean(groundMapInspector?.open && viewMode !== '2d')}>
      <DetailsCard
        readOnly={!canEditProject}
        ballCenterSource={ballCenterSource}
        metersPerSceneUnit={metersPerSceneUnit}
        selected={selectedMarker || selectedIncident}
        projectMarkers={projectRuntimeMarkers}
        onSelectProjectMarker={selectProjectAsset}
        selectedSensorId={sensorInspector?.ownerId === selectedMarker?.id ? sensorInspector?.sensorId : null}
        sensorDraftOptions={sensorInspector?.ownerId === selectedMarker?.id ? sensorInspector?.draftOptions : undefined}
        onSelectSensor={(sensorId) => setSensorInspector(sensorId && selectedMarker ? { ownerId: selectedMarker.id, sensorId } : null)}
        onOpenSensorGroup={openSensorGroup}
        projectId={selectedProjectId}
        leftOffsetRem={isLeftSceneWorkspaceOpen ? 18 : 0}
        onClose={() => { setSelectedMarker(null); setSelectedIncident(null); }}
        sceneAvailable={viewMode !== '2d' && isThreeDPresentationComplete}
        controlledCharacterId={controlledCharacterId}
        liveControlledCharacterPosition={liveControlledCharacterPosition}
        liveCharacterRotation={selectedMarker && ['characters', 'character'].includes(selectedMarker.type)
          ? projectRuntimeMarkerRegistryRef.current?.resolve('characters', Number(selectedMarker.data?.id))?.liveRotation
          : undefined}
        onTakeControl={(id) => {
          setLiveControlledCharacterPosition(null);
          setCameraMode('stationary');
          setControlledCharacterId(id);
        }}
        onReleaseControl={() => {
          setControlledCharacterId(null);
          setLiveControlledCharacterPosition(null);
        }}
        cameraMode={cameraMode}
        onCameraModeChange={(mode) => setCameraMode(mode)}
        onZoomCenter={handleZoomCenter}
        actionTarget={actionTarget}
        orchestrationStatus={orchestrationStatus}
        onSetActionTarget={(target) => {
          setActionTarget(target);
          setOrchestrationStatus(null);
          showToast(`Action target set: ${target.name}`, 'success');
        }}
        onClearActionTarget={() => {
          setActionTarget(null);
          setOrchestrationStatus(null);
          showToast('Action target cleared', 'info');
        }}
        onFocusActionTarget={handleFocusActionTarget}
        resolveRuntimeMarkerPosition={resolveRuntimeMarkerPosition}
        onUpdateModelInstance={handleUpdateModelInstance}
        updatingModelInstanceId={updatingModelInstanceId}
        onDeleteModelInstance={handleDeleteModelInstance}
        deletingModelInstanceId={deletingModelInstanceId}
        onDuplicateModel={modelCopySource ? duplicateModelInstance : undefined}
        modelCopyBusy={modelCopyBusy}
        onDuplicateCharacter={characterCopySource?.id && selectedProjectId ? () => openDuplicateCharacter(characterCopySource) : undefined}
        characterCopyBusy={characterCopyBusy}
        movingModelInstanceId={(movingModelInstance?.planting || movingModelInstance?.module) ? null : movingModelInstance?.id ?? null}
        onMoveModelToggle={handleMoveModelToggle}
        onUpdateBedInstance={handleUpdateBedInstance}
        updatingBedMarkerId={updatingBedMarkerId}
        onDeleteBedInstance={handleDeleteBedInstance}
        deletingBedMarkerId={deletingBedMarkerId}
        onUpdateFarmBotInstance={handleUpdateFarmBotInstance}
        updatingFarmBotMarkerId={updatingFarmBotMarkerId}
        onDeleteFarmBotInstance={handleDeleteFarmBotInstance}
        deletingFarmBotMarkerId={deletingFarmBotMarkerId}
        movingModuleMarkerId={movingModelInstance?.module ? movingModelInstance.id : null}
        onMoveModuleToggle={handleMoveModuleToggle}
        movingPlantingMarkerId={movingModelInstance?.planting ? movingModelInstance.id : null}
        onMovePlantingToggle={handleMovePlantingToggle}
        plantingSource={selectedMarker?.type === 'plantings'
          ? data.threed.raw?.plantings?.find(item => item.id === selectedMarker.data?.id)
          : undefined}
        onGrowthPreview={setGrowthPreview}
        growthScenarioName={scenarioPanelState.selected?.setup?.kind === 'farming'
          && scenarioPanelState.selected.projectId === Number(selectedProjectId)
          && data.threed.raw?.projectThreedMarkers?.some(row => row.markerId === selectedMarker?.id
            && row.threedId === scenarioPanelState.selected?.threedId)
          ? scenarioPanelState.selected.name : undefined}
        onPlantModel={canEditProject && !placingPlanting ? openPlantingPlacement : undefined}
        onUpdatePlantingInstance={handleUpdatePlantingInstance}
        updatingPlantingMarkerId={updatingPlantingMarkerId}
        onDeletePlantingInstance={handleDeletePlantingInstance}
        deletingPlantingMarkerId={deletingPlantingMarkerId}
        onUpdatePhysicsSensors={handleUpdatePhysicsSensors}
        onRegisterPendingPhysicsSensorSave={registerPendingPhysicsSensorSave}
        savingProjectSensors={savingProjectMarkers}
        updatingPhysicsSensorMarkerId={updatingPhysicsSensorMarkerId}
        placingPhysicsSensor={placingPhysicsSensor ? {
          markerId: placingPhysicsSensor.markerId,
          sensorId: placingPhysicsSensor.sensor.id,
        } : null}
        physicsSensorPlacementResult={physicsSensorPlacementResult}
        onBeginPhysicsSensorPlacement={(marker, markerId, sensor, operation) => {
          setEnvironmentControlsCloseRequest((request) => request + 1);
          setIsProjectSummaryOpen(false);
          setIsSceneAddMenuOpen(false);
          setIsProjectSetupOpen(false);
          setIsScenariosOpen(false);
          setIsSetupMenuOpen(false);
          setMovingModelInstance(null);
          setPlacementModel(null);
          setPlacementCharacter(null);
          setPlacementFarmBot(null);
          setBedPlacementActive(false);
          setPlantingPlacementActive(false);
          setPlacingPhysicsSensor({ marker, markerId, sensor, operation });
          setViewMode(current => current === '2d' ? '3d' : current);
        }}
        onCancelPhysicsSensorPlacement={() => setPlacingPhysicsSensor(null)}
        onZoomToPhysicsSensor={handleZoomToPhysicsSensor}
        onUpdateCharacterPosition={handleUpdateCharacterPosition}
        updatingCharacterMarkerId={updatingCharacterMarkerId}
        onDeleteCharacterInstance={handleDeleteCharacterInstance}
        deletingCharacterMarkerId={deletingCharacterMarkerId}
      />
      </div>}
      </div>
      </div>
      
    </ProjectOverlayLayoutContext.Provider>
    </ProjectDetailsSections.Provider>
    </ScenarioRunSlotProvider>
    </SceneMultimediaProvider>
    </PresentationViews>
    </ProjectPresentationBoundary>
  );
}
