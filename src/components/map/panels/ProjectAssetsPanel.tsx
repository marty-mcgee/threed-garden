'use client';

import { ArchitectureAssetsSection } from './ArchitectureAssetsSection';
import { MaterialQuantities } from './MaterialQuantities';
import { PublicMaterialLibrary } from '@/components/threed/design/MaterialLibrary';
import { ProjectMultimediaAssets } from './ProjectMultimediaAssets';
import { formatProjectSceneLength } from '@/libraries/services/project/measurement-units';
import { architectureAssets } from '@/libraries/services/threed/design/asset-inventory';
import type { DesignDocument } from '@/libraries/services/threed/design/document';
import type { SceneResourceIssue } from '@/components/threed/shared/SceneResourceStatus';
import { DetailsSectionScope, PersistentDetails } from '@/components/map/details/PersistentDetails';
import { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Boxes, ChevronDown, ChevronRight, Radio, ExternalLink, Crosshair, Mountain, Search, X } from 'lucide-react';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ProjectAssetCategorySelect, modelAssetCategoryChoices } from './ProjectAssetCategorySelect';
import type { RuntimeMarker } from '@/libraries/types/map';
import type { ThreeDRuntimeMarkerPositionResolver } from '@/components/map/UnifiedMapView';
import { physicsSensorOwnerId } from '../details/physics-sensor-owner';
import { MAX_SENSOR_COUNT, readPhysicsSensorCuboids } from '@/libraries/services/threed/physics/sensor-cuboid-core';
import { useSceneTransform } from '@/components/threed/transform/SceneTransformWorkspace';
import { useSensorGroups } from '@/components/threed/physics/SensorGroupsWorkspace';
import { getThreeDIcon, getThreeDLabel } from '@/libraries/utils/map-helpers';
import {
  isModelCategorySelection,
  STARTER_OBJECTS_CATEGORY_SLUG,
  type ThreeDModelCategoryOption,
} from '@/libraries/services/threed/models/model-library-collections-core';
import type { ProjectTerrainSurface } from '@/libraries/services/threed/terrains/terrain-core';

export function ProjectAssetsPanel({
  libraryUserId,
  onOpenEstimate,
  canEditProject = false,
  measurementUnits = 'imperial', metersPerSceneUnit = 0.3048,
  architecture, selectedArchitectureId, onSelectArchitecture, onLocateArchitecture, architectureLocateAvailable = true,
  dockHost,
  selectedProjectId,
  resourceIssues = [],
  isOpen: isProjectAssetsOpen,
  onToggleExpanded,
  search: projectAssetSearch,
  setSearch: setProjectAssetSearch,
  typeFilter: projectAssetType,
  setTypeFilter: setProjectAssetType,
  onOpenStarterObjects,
  addAssetActions,
  onBrowseModelCategory,
  catalogCategoriesStatus,
  onRetryCatalogCategories,
  projectAssetTypes,
  modelCategories = [],
  showTourCategories = false,
  visibleProjectAssets,
  selectedMarker,
  resolveRuntimeMarkerPosition,
  onDismiss,
  onSelectAsset,
  onLocateCharacter,
  selectedSensorId,
  selectedGroupId,
  onSelectGroup,
  onSelectSensor,
  onOpenSensorPicker,
  groundMapSelected = false,
  onOpenGroundMap,
  terrain,
  terrainSelected = false,
  onSelectTerrain,
  onChooseTerrain,
}: {
  canEditProject?: boolean;
  measurementUnits?: 'imperial' | 'metric';
  metersPerSceneUnit?: number;
  architecture?: DesignDocument;
  onOpenEstimate?: () => void;
  libraryUserId?: string;
  selectedArchitectureId?: string | null;
  onSelectArchitecture?: (id: string) => void;
  onLocateArchitecture?: (id: string) => void;
  architectureLocateAvailable?: boolean;
  dockHost?: HTMLDivElement | null;
  resourceIssues?: SceneResourceIssue[];
  groundMapSelected?: boolean;
  onOpenGroundMap?: () => void;
  terrain?: ProjectTerrainSurface | null;
  terrainSelected?: boolean;
  onSelectTerrain?: () => void;
  onChooseTerrain?: () => void;
  selectedProjectId: string | null;
  isOpen: boolean;
  onToggleExpanded?: () => void;
  search: string;
  setSearch: (value: string) => void;
  typeFilter: string;
  setTypeFilter: (value: string) => void;
  onOpenStarterObjects?: () => void;
  addAssetActions?: Partial<Record<string, { label: string; onClick: () => void }>>;
  onBrowseModelCategory?: (category: string) => void;
  catalogCategoriesStatus?: 'ready' | 'loading' | 'unavailable';
  onRetryCatalogCategories?: () => void;
  projectAssetTypes: string[];
  modelCategories?: readonly ThreeDModelCategoryOption[];
  showTourCategories?: boolean;
  visibleProjectAssets: RuntimeMarker[];
  selectedMarker: RuntimeMarker | null;
  resolveRuntimeMarkerPosition: ThreeDRuntimeMarkerPositionResolver;
  onDismiss: () => void;
  onSelectAsset: (marker: RuntimeMarker) => void;
  onLocateCharacter?: (marker: RuntimeMarker) => void;
  selectedSensorId?: string | null;
  selectedGroupId?: string | null;
  onSelectGroup: (id: string) => void;
  onSelectSensor: (marker: RuntimeMarker, sensorId: string) => void;
  onOpenSensorPicker?: () => void;
}) {
  const selectedSensorOwner = !groundMapSelected && selectedMarker && physicsSensorOwnerId(selectedMarker) !== null
    && readPhysicsSensorCuboids(selectedMarker.metadata).length < MAX_SENSOR_COUNT ? selectedMarker : null;
  const groups = useSensorGroups();
  const transform = useSceneTransform();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isDockedDisclosure = Boolean(onToggleExpanded);
  const isVisible = Boolean(selectedProjectId) && (isProjectAssetsOpen || isDockedDisclosure);
  const ToggleIcon = isDockedDisclosure ? (isProjectAssetsOpen ? ChevronDown : ChevronRight) : X;
  const toggleLabel = isDockedDisclosure ? (isProjectAssetsOpen ? 'Collapse Project Assets' : 'Expand Project Assets') : 'Close Project Assets';

  useEffect(() => {
    if (!isVisible || isDockedDisclosure) return;
    const focusFrame = window.requestAnimationFrame(() => searchInputRef.current?.focus());
    const dismissWithEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (dockHost && !dockHost.contains(event.target as Node)) return;
      event.preventDefault();
      onDismiss();
    };

    document.addEventListener('keydown', dismissWithEscape);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', dismissWithEscape);
    };
  }, [isVisible, isDockedDisclosure, onDismiss, dockHost]);

  const assetTypes = new Set(['characters', 'models', ...projectAssetTypes, ...Object.keys(addAssetActions ?? {})]);
  if (!isModelCategorySelection(projectAssetType) && !['all', 'environment-maps', 'architecture', 'multimedia'].includes(projectAssetType)) {
    assetTypes.add(projectAssetType);
  }
  const assetCategoryOptions = [
    { value: 'all', label: 'All Asset Categories' },
    ...(onOpenStarterObjects ? [{ value: STARTER_OBJECTS_CATEGORY_SLUG, label: 'Starter Objects' }] : []),
    { value: 'environment-maps', label: 'Environment Maps' },
    ...[...assetTypes].sort((left, right) => getThreeDLabel(left).localeCompare(getThreeDLabel(right))).map(type => ({
      value: type,
      label: getThreeDLabel(type),
    })),
    { value: 'architecture', label: 'Architecture' },
    { value: 'multimedia', label: 'Multimedia' },
  ];
  const assetCategoryLabels = new Set(assetCategoryOptions.map(option => option.label.toLowerCase()));
  const modelChoices = modelAssetCategoryChoices(modelCategories.map(category => {
    const label = category.label ?? category.name;
    return assetCategoryLabels.has(label.toLowerCase()) ? { ...category, label: `${getThreeDLabel('models')} › ${label}` } : category;
  }), 1, catalogCategoriesStatus === 'ready');
  const categoryOptions = assetCategoryOptions.flatMap(option => option.value === 'models'
    ? [option, ...modelChoices]
    : [option]);
  const assetsSectionScope = `assets:${selectedProjectId}`;
  const matchesCategory = (type: string) => projectAssetType === 'all' || projectAssetType === type;
  const modelCategorySelected = isModelCategorySelection(projectAssetType);
  const addAction = onBrowseModelCategory && (modelCategorySelected || projectAssetType === 'models')
    ? { label: 'Add Model', onClick: () => onBrowseModelCategory(modelCategorySelected ? projectAssetType : 'all') }
    : addAssetActions?.[projectAssetType];
  const searchQuery = projectAssetSearch.trim().toLowerCase();
  const showEnvironment = matchesCategory('environment-maps')
    && `ground map procedural ground terrain environment maps ${terrain?.name ?? ''}`.toLowerCase().includes(searchQuery);
  const showArchitecture = matchesCategory('architecture');
  const showMultimedia = matchesCategory('multimedia');
  const visibleArchitecture = useMemo(
    () => showArchitecture && architecture ? architectureAssets(architecture, projectAssetSearch, measurementUnits) : [],
    [showArchitecture, architecture, projectAssetSearch, measurementUnits],
  );
  const assetGroups = new Map<string, RuntimeMarker[]>();
  if (!searchQuery) {
    if (projectAssetType === 'characters' || (showTourCategories && matchesCategory('characters'))) assetGroups.set('characters', []);
    if (showTourCategories && matchesCategory('models')) assetGroups.set('models', []);
  }
  for (const marker of visibleProjectAssets) {
    const group = assetGroups.get(marker.type) ?? [];
    group.push(marker);
    assetGroups.set(marker.type, group);
  }
  const panel = isVisible && (
        <div
          id="project-assets-panel"
          role="region"
          aria-label="Project Assets"
          data-collapsed={isDockedDisclosure && !isProjectAssetsOpen ? 'true' : undefined}
          className="threed-workspace-panel threed-scene-panel-surface threed-scene-sidebar-size threed-compact-sidebar absolute bottom-0 left-0 top-[38px] z-40 flex flex-col overflow-hidden rounded-md border p-3 shadow-xl backdrop-blur-md"
        >
          <div className="threed-sidebar-heading flex min-w-0 shrink-0 items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2"><h2 className="flex items-center gap-2 text-sm font-semibold"><Boxes aria-hidden="true" className="h-4 w-4 text-cyan-600 dark:text-cyan-300" />Project Assets</h2><ModelFieldHelp label="Project Assets">Browse and search assets assigned to this Project. Select an asset to inspect it, or use its target icon to locate it in the Scene. {catalogCategoriesStatus === 'ready' && 'Model Category counts show the Models available in the Library. The asset list shows placed instances.'} {canEditProject && 'Sensor tools manage this Project’s Sensor Groups.'}</ModelFieldHelp></div>

            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="threed-sidebar-close size-8 shrink-0"
              aria-label={toggleLabel}
              title={toggleLabel}
              aria-expanded={isDockedDisclosure ? isProjectAssetsOpen : undefined}
              aria-controls={isDockedDisclosure ? 'project-assets-content' : undefined}
              onClick={onToggleExpanded ?? onDismiss}
            >
              <ToggleIcon aria-hidden="true" className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div id="project-assets-content" hidden={!isProjectAssetsOpen} className="threed-sidebar-scroll threed-project-assets-content min-h-0 space-y-2 overflow-y-auto overscroll-contain">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                value={projectAssetSearch}
                onChange={(event) => setProjectAssetSearch(event.target.value)}
                placeholder="Search name or type"
                className="threed-project-assets-filter threed-project-assets-search text-xs"
                aria-label="Search Project Assets"
              />
              {projectAssetSearch && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="threed-sidebar-clear absolute right-1 top-1/2 size-6 -translate-y-1/2"
                  aria-label="Clear Project Asset search"
                  title="Clear search"
                  onClick={() => setProjectAssetSearch('')}
                >
                  <X className="h-3 w-3" />
                </Button>
              )}
            </div>

            <ProjectAssetCategorySelect
              value={projectAssetType}
              options={categoryOptions}
              onValueChange={category => {
                if (category === STARTER_OBJECTS_CATEGORY_SLUG) onOpenStarterObjects?.();
                else setProjectAssetType(category);
              }}
            />
            {catalogCategoriesStatus === 'loading' && <p role="status" className="text-xs text-muted-foreground">Loading Model Categories…</p>}
            {catalogCategoriesStatus === 'unavailable' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <p role="status">Model Library categories unavailable.</p>
                <Button type="button" size="sm" variant="outline" onClick={onRetryCatalogCategories}>Retry</Button>
              </div>
            )}
            {canEditProject && addAction && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-start text-xs"
                onClick={addAction.onClick}
              >
                {addAction.label}
              </Button>
            )}

            <div className="threed-project-assets-sections space-y-2">
              <DetailsSectionScope.Provider key={`${assetsSectionScope}:${projectAssetType}`} value={projectAssetType === 'all' ? assetsSectionScope : null}>
              {showEnvironment && <PersistentDetails storageId="environment-maps" open={projectAssetType === 'environment-maps'} className="rounded-lg border border-border bg-card p-2">
                <summary className="cursor-pointer rounded px-1 py-1 text-xs font-semibold hover:bg-muted"><Mountain aria-hidden="true" className="mr-1 inline h-3.5 w-3.5" />Environment Maps</summary>
                <div className="mt-2 space-y-1">
                  {canEditProject && onOpenGroundMap && <Button type="button" variant="outline" className="h-auto w-full justify-start whitespace-normal text-left text-xs" aria-pressed={groundMapSelected} onClick={onOpenGroundMap}>Ground Map · Procedural / Image / Hidden</Button>}
                  {terrain ? <button type="button" className={`w-full rounded-md border px-2 py-1 text-left text-xs hover:border-cyan-500/60 ${terrainSelected ? 'border-cyan-500 bg-cyan-500/15 ring-1 ring-cyan-500/40' : 'bg-card'}`} aria-pressed={terrainSelected} onClick={onSelectTerrain}>
                    <span className="flex items-center gap-2"><Mountain aria-hidden="true" className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1 break-words">Terrain · {terrain.name}</span><Crosshair aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /></span>
                    <span className="ml-6 block text-[10px] text-muted-foreground">Revision {terrain.placement.terrainRevision} · X {terrain.placement.centerXM.toFixed(2)} m · Z {terrain.placement.centerZM.toFixed(2)} m</span>
                  </button> : <p className="px-2 py-1 text-xs text-muted-foreground">No active Terrain</p>}
                  {canEditProject && onChooseTerrain && <Button type="button" variant="outline" className="h-8 w-full justify-start text-xs" onClick={onChooseTerrain}>{terrain ? 'Change Terrain' : 'Add Terrain'}</Button>}
                </div>
              </PersistentDetails>}
              {assetGroups.size === 0 && visibleArchitecture.length === 0 && !showEnvironment && projectAssetType !== 'multimedia' && (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  {searchQuery ? 'No Project Assets match this search.' : 'No Project Assets in this category.'}
                </p>
              )}
              {[...assetGroups].map(([type, assets]) => (
                <PersistentDetails storageId={`type:${type}`} key={type} open={projectAssetType === type || (type === 'models' && modelCategorySelected)} className="rounded-lg border border-border bg-card p-2">
                  <summary className="cursor-pointer rounded px-1 py-1 text-xs font-semibold hover:bg-muted">
                    {getThreeDIcon(type)} {getThreeDLabel(type)} · {assets.length}
                  </summary>
                  <div className="mt-2 space-y-1">
                  {assets.length === 0 && <p className="px-2 py-1 text-xs text-muted-foreground">
                    {type === 'models' ? 'No Models placed yet' : 'No Characters placed yet'}
                  </p>}
                  {assets.map(marker => {
                const isSelected = !selectedArchitectureId && selectedMarker?.id === marker.id && !selectedSensorId && selectedGroupId == null && !groundMapSelected;
                const sourceAssetId = Number(marker.data?.id);
                const currentPosition = Number.isSafeInteger(sourceAssetId) && sourceAssetId > 0
                  ? resolveRuntimeMarkerPosition(marker.type, sourceAssetId) ?? marker.position
                  : marker.position;
                const modelId = Number(marker.data?.model?.id ?? marker.data?.modelId ?? (['model', 'models'].includes(marker.type) ? marker.data?.id : null));
                const modelIssues = resourceIssues.filter(issue => issue.modelId === modelId);
                const physicsSensors = readPhysicsSensorCuboids(marker.metadata);
                return (
                  <div key={marker.id}>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className={`min-w-0 flex-1 rounded-md border px-2 py-1 text-left transition-colors hover:border-cyan-500/60 hover:bg-cyan-500/5 ${
                          isSelected ? 'border-cyan-500 bg-cyan-500/15 ring-1 ring-cyan-500/40' : modelIssues.length ? 'border-amber-400/60 bg-amber-500/10' : 'bg-card'
                        }`}
                        aria-pressed={isSelected}
                        onClick={() => onSelectAsset(marker)}
                      >
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-muted text-xs">
                            {getThreeDIcon(marker.type)}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs font-medium">
                              <span className="min-w-0 break-words [overflow-wrap:anywhere]">{marker.name}</span>
                              {modelIssues.length > 0 && <span className="text-[9px] font-semibold text-amber-700 dark:text-amber-300">⚠ File warnings</span>}
                              {isSelected && <span className="shrink-0 text-[9px] font-semibold uppercase text-cyan-500">Selected</span>}
                            </span>
                            <span className="block break-words text-[10px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                              X {formatProjectSceneLength(currentPosition.x, metersPerSceneUnit, measurementUnits)} Y {formatProjectSceneLength(currentPosition.y, metersPerSceneUnit, measurementUnits)} Z {formatProjectSceneLength(currentPosition.z, metersPerSceneUnit, measurementUnits)} · {formatProjectSceneLength(Math.hypot(currentPosition.x, currentPosition.z), metersPerSceneUnit, measurementUnits)} from origin
                            </span>
                          </span>
                          {marker.type !== 'characters' && <Crosshair aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-cyan-500' : 'text-muted-foreground'}`} />}
                        </div>
                      </button>
                      {marker.type === 'characters' && <button
                        type="button"
                        className="shrink-0 rounded p-1 text-muted-foreground hover:bg-cyan-500/10 hover:text-foreground disabled:opacity-40"
                        aria-label={'Zoom + Center on ' + marker.name}
                        title={'Zoom + Center on ' + marker.name}
                        disabled={!onLocateCharacter}
                        onClick={() => onLocateCharacter?.(marker)}
                      >
                        <Crosshair aria-hidden="true" className="size-3.5" />
                      </button>}
                    </div>
                    {modelIssues.length > 0 && <div className="text-[10px] text-amber-800 dark:text-amber-200">
                      <ul>{modelIssues.map(issue => <li key={`${issue.fileName}:${issue.message}`} className="break-words">{issue.fileName} — {issue.message}</li>)}</ul>
                      {canEditProject && <a href={`/admin/threed/models/${modelId}?tab=files`} target="_blank" rel="noopener noreferrer" className="mx-2 my-1 inline-flex items-center gap-1 underline">Fix in Admin · Model Files <ExternalLink className="h-3 w-3" /><span className="sr-only"> (opens in a new tab)</span></a>}
                    </div>}
                    {canEditProject && physicsSensors.length > 0 && (
                      <div className="ml-4 mt-1 space-y-1 border-l border-foreground/10 pl-2" aria-label={`${marker.name} Physics Sensors`}>
                        <div className="px-1 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Physics Sensors {physicsSensors.length}
                        </div>
                        {physicsSensors.map((sensor) => (
                          (() => {
                            const isSelectedSensor = selectedMarker?.id === marker.id && selectedSensorId === sensor.id && !groundMapSelected;
                            return <button
                              key={sensor.id}
                              type="button"
                              aria-pressed={isSelectedSensor}
                              className={`w-full rounded border px-2 py-1 text-left transition-colors hover:border-cyan-500/50 ${isSelectedSensor ? 'border-cyan-300 bg-cyan-500/20 ring-1 ring-cyan-400/40' : 'border-foreground/10 bg-black/10'}`}
                              disabled={Boolean(transform.session)}
                              title={`Edit ${sensor.name}`}
                              onClick={() => onSelectSensor(marker, sensor.id)}
                            >
                              <span className="flex items-center gap-2">
                                <span className={`h-2 w-2 shrink-0 rounded-sm ${sensor.behavior === 'counter' ? 'bg-cyan-400' : 'bg-amber-400'}`} aria-hidden="true" />
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-center gap-1">
                                    <span className="block truncate text-[10px] font-medium">{sensor.name}</span>
                                    {isSelectedSensor && <span className="shrink-0 text-[8px] font-semibold uppercase tracking-wide text-cyan-200">Editing</span>}
                                  </span>
                                  <span className="block text-[9px] capitalize text-muted-foreground">
                                    {sensor.behavior === 'counter' ? 'Entry counter' : 'Trigger'} · {sensor.width.toFixed(2)} × {sensor.height.toFixed(2)} × {sensor.depth.toFixed(2)}
                                  </span>
                                </span>
                                <Crosshair className={`h-3 w-3 shrink-0 ${isSelectedSensor ? 'text-cyan-200' : 'text-muted-foreground'}`} />
                              </span>
                            </button>;
                          })()
                        ))}
                      </div>
                    )}
                  </div>
                );
                  })}
                  </div>
                </PersistentDetails>
              ))}
              {showArchitecture && architecture && <MaterialQuantities key={selectedProjectId} document={architecture} units={measurementUnits} />}
              {showArchitecture && !canEditProject && <PublicMaterialLibrary key={libraryUserId} signedIn={!!libraryUserId} />}
              {showArchitecture && architecture && canEditProject && onOpenEstimate && (
                <Button type="button" variant="outline" size="sm" className="w-full justify-start text-xs" onClick={onOpenEstimate}>
                  Materials &amp; Estimates
                </Button>
              )}
              {showArchitecture && onSelectArchitecture && onLocateArchitecture && <ArchitectureAssetsSection defaultOpen={projectAssetType === 'architecture'} assets={visibleArchitecture} selectedId={selectedArchitectureId} onSelect={onSelectArchitecture} onLocate={onLocateArchitecture} locateAvailable={architectureLocateAvailable} />}
              <DetailsSectionScope.Provider value={assetsSectionScope}>
              {resourceIssues.length > 0 && <PersistentDetails storageId="file-loading-warnings" aria-label="Project file loading warnings" className="rounded-lg border border-amber-400/40 bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-200">
                <summary className="cursor-pointer rounded px-1 py-1 text-xs font-semibold hover:bg-muted"><AlertTriangle className="mr-1 inline h-3.5 w-3.5" />Some files could not be loaded · {resourceIssues.length}</summary>
                <p className="mt-2">You can continue using this Project.</p>
                <ul className="mt-2">{resourceIssues.map((issue, index) => <li key={`${issue.modelId}:${issue.fileName}:${index}`} className="break-words">
                  <span className="font-mono">{issue.fileName}</span> — {issue.message}
                  {canEditProject && issue.modelId && <a className="mt-1 flex items-center gap-1 underline" href={`/admin/threed/models/${issue.modelId}?tab=files`} target="_blank" rel="noopener noreferrer">{issue.modelName || `Model #${issue.modelId}`} · Model Files <ExternalLink className="h-3 w-3 shrink-0" /><span className="sr-only"> (opens in a new tab)</span></a>}
                </li>)}</ul>
              </PersistentDetails>}
              </DetailsSectionScope.Provider>
              {showMultimedia && <ProjectMultimediaAssets defaultOpen={projectAssetType === 'multimedia'} canEdit={canEditProject} key={`${selectedProjectId}:${projectAssetSearch}`} projectId={selectedProjectId!} search={projectAssetSearch} />}
              </DetailsSectionScope.Provider>
            </div>
            {canEditProject && <PersistentDetails storageId="sensor-tools" className="rounded-lg border border-border bg-card p-2" aria-label="Sensor Tools">
              <summary className="cursor-pointer rounded px-1 py-1 text-xs font-semibold hover:bg-muted"><Radio aria-hidden="true" className="mr-1 inline h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />Sensor Tools<ModelFieldHelp label="Sensor Tools">Select a Sensor Group to inspect its members, or create a new group. Select a Project asset to add and configure its Sensors.</ModelFieldHelp></summary><div className="mt-2 space-y-2">
              {selectedSensorOwner ? (
                <Button disabled={Boolean(transform.session)} variant="outline" size="sm" className="w-full text-xs truncate" onClick={() => onSelectSensor(selectedSensorOwner, '__new__')}>
                  + Add Sensor to {selectedSensorOwner.name}
                </Button>
              ) : onOpenSensorPicker && (
                <Button disabled={Boolean(transform.session)} variant="outline" size="sm" className="w-full text-xs" onClick={onOpenSensorPicker}>+ Add Physics Sensor</Button>
              )}
              <PersistentDetails storageId="sensor-groups" className="threed-sidebar-inset-section rounded-md border border-foreground/10 p-1">
                <summary className="cursor-pointer px-1 py-2 text-xs font-semibold">Sensor Groups · {groups?.groups.length ?? 0}</summary>
                <div className="space-y-1">
                  {groups?.groups.map(group => <button key={group.id} type="button" disabled={Boolean(transform.session)} aria-pressed={selectedGroupId === group.id} onClick={() => onSelectGroup(group.id)} className="block w-full rounded border border-foreground/15 px-2 py-1 text-left text-xs hover:bg-foreground/10 aria-pressed:border-cyan-400">{group.name}</button>)}
                </div>
              </PersistentDetails>
              <Button variant="outline" size="sm" className="w-full text-xs" disabled={Boolean(transform.session)} onClick={() => onSelectGroup('')}>+ New Sensor Group</Button>
            </div></PersistentDetails>}
          </div>
        </div>
      );
  return <DetailsSectionScope.Provider value={assetsSectionScope}>
    {dockHost ? createPortal(panel, dockHost) : panel}
  </DetailsSectionScope.Provider>;
}
