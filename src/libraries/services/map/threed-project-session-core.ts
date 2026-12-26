import type { ThreeDGroup } from '../threed/design/groups';
import { parseEstimate, type ProjectEstimate } from '../threed/design/estimate-contract';
import { parseProjectArchitecture, type ProjectArchitecture } from '../threed/design/project-architecture';
import type { ProjectSetup, ThreeDProjectViewState } from '@/libraries/services/threed/markers/project-view-state-core';
import type { ThreeDGeographicOrigin } from '@/libraries/services/threed/markers/map-coordinate-core';
import type { UnifiedMapData } from '@/libraries/types/map';
import { parseProjectTerrainSurface, type ProjectTerrainSurface } from '@/libraries/services/threed/terrains/terrain-core';
import type { ProjectConfigurationStamp } from '@/libraries/services/project/configuration';

export interface ThreeDProjectModuleSummary {
  id: number;
  name: string;
}

export interface ThreeDProjectSessionData {
  data: UnifiedMapData;
  projectName: string;
  canEdit: boolean;
  canEditModelPlacement?: boolean;
  sharedModelOptions?: { threedId: number; modelId: number; name: string }[];
  hasData: boolean;
  threedModules: ThreeDProjectModuleSummary[];
  geographicOrigin: ThreeDGeographicOrigin | null;
  projectSetup?: ProjectSetup;
  savedViewState: ThreeDProjectViewState | null;
  configurationStamp: ProjectConfigurationStamp;
  groups?: ThreeDGroup[];
  architecture?: ProjectArchitecture;
  estimate?: ProjectEstimate;
  metersPerSceneUnit: number;
  measurementUnits?: 'imperial' | 'metric';
  terrain: ProjectTerrainSurface | null;
}

export type ThreeDProjectSessionResult =
  | { success: true; session: ThreeDProjectSessionData }
  | { success: false; error: string; unavailable?: true };

function normalizePositions<T extends Record<string, any[]>>(records: T): T {
  const normalized: Record<string, any[]> = {};
  for (const [key, items] of Object.entries(records)) {
    normalized[key] = items.map((item: any) => {
      const next = { ...item };
      if ('latitude' in next && next.latitude !== null) next.latitude = Number(next.latitude);
      if ('longitude' in next && next.longitude !== null) next.longitude = Number(next.longitude);
      if ('lat' in next && next.lat !== null) next.lat = Number(next.lat);
      if ('lng' in next && next.lng !== null) next.lng = Number(next.lng);
      if ('positionX' in next && next.positionX !== null) next.positionX = Number(next.positionX);
      if ('positionY' in next && next.positionY !== null) next.positionY = Number(next.positionY);
      if ('positionZ' in next && next.positionZ !== null) next.positionZ = Number(next.positionZ);
      return next;
    });
  }
  return normalized as T;
}

function parseGeographicOrigin(rawOrigin: any): ThreeDGeographicOrigin | null {
  return rawOrigin
    && Number.isFinite(Number(rawOrigin.latitude))
    && Number.isFinite(Number(rawOrigin.longitude))
    && Number.isFinite(Number(rawOrigin.altitude))
    && Number.isFinite(Number(rawOrigin.headingDegrees))
    && Number.isFinite(Number(rawOrigin.metersPerSceneUnit))
    ? {
        latitude: Number(rawOrigin.latitude),
        longitude: Number(rawOrigin.longitude),
        altitude: Number(rawOrigin.altitude),
        headingDegrees: Number(rawOrigin.headingDegrees),
        metersPerSceneUnit: Number(rawOrigin.metersPerSceneUnit),
      }
    : null;
}

export function buildThreeDProjectSession(
  result: any,
  projectId: string,
): ThreeDProjectSessionResult {
  if (!result?.success) {
    return {
      success: false,
      error: typeof result?.error === 'string' ? result.error : 'Failed to load data',
    };
  }

  if (result.projectContext?.projectId !== undefined && String(result.projectContext.projectId) !== projectId) {
    return { success: false, error: 'Project response belongs to another Project. Reload the selected Project.' };
  }

  let architecture: ProjectArchitecture | undefined;
  let estimate: ProjectEstimate | undefined;
  if (result.projectContext?.canEdit === true && result.projectContext.estimate !== undefined) {
    try { estimate = parseEstimate(result.projectContext.estimate); }
    catch { return { success: false, error: 'Invalid Project estimate. Loading stopped to protect saved data.' }; }
  }
  try { if (result.projectContext?.architecture !== undefined) architecture = parseProjectArchitecture(result.projectContext.architecture); }
  catch { return { success: false, error: 'Project architectural content is invalid. Loading stopped to protect the saved content.' }; }
  let terrain: ProjectTerrainSurface | null;
  try { terrain = parseProjectTerrainSurface(result.projectContext?.terrain); }
  catch { return { success: false, error: 'Project Terrain content is invalid. Loading stopped to protect the saved content.' }; }
  const resultData = result.data || {};
  const threedModules = Array.isArray(result.projectContext?.threedModules)
    ? result.projectContext.threedModules.filter((module: any) => (
        Number.isSafeInteger(Number(module?.id))
        && Number(module.id) > 0
        && typeof module?.name === 'string'
      )).map((module: any) => ({
        id: Number(module.id),
        name: module.name,
      }))
    : [];

  const trafficRaw = normalizePositions({
    chpCadIncidents: (resultData.chpCadIncidents || []) as any[],
    chpCases: (resultData.chpCases || []) as any[],
    chpCenters: (resultData.chpCenters || []) as any[],
    caltransLaneClosures: (resultData.caltransLaneClosures || []) as any[],
    caltransCctvCameras: (resultData.caltransCctvCameras || []) as any[],
    caltransDistricts: (resultData.caltransDistricts || []) as any[],
    bayArea511Events: (resultData.bayArea511Events || []) as any[],
    calfireIncidents: (resultData.calfireIncidents || []) as any[],
  });
  const threedRaw = normalizePositions({
    plants: (resultData.plants || []) as any[],
    beds: (resultData.beds || []) as any[],
    characters: (resultData.characters || []) as any[],
    layers: (resultData.layers || []) as any[],
    farmbots: (resultData.farmbots || []) as any[],
    plantings: (resultData.plantings || []) as any[],
    tasks: (resultData.tasks || []) as any[],
    harvests: (resultData.harvests || []) as any[],
    weatherLogs: (resultData.weatherLogs || []) as any[],
    models: (resultData.models || []) as any[],
    projectThreedMarkers: (result.markerSnapshot || []) as any[],
  });
  const trafficTotal = Object.values(trafficRaw).reduce((sum, records) => sum + records.length, 0);
  const threedTotal = Object.values(threedRaw).reduce((sum, records) => sum + records.length, 0);

  return {
    success: true,
    session: {
      data: {
        traffic: {
          raw: trafficRaw,
          total: trafficTotal,
          chpCadCount: trafficRaw.chpCadIncidents.length,
          chpCasesCount: trafficRaw.chpCases.length,
          chpCentersCount: trafficRaw.chpCenters.length,
          caltransClosuresCount: trafficRaw.caltransLaneClosures.length,
          caltransCctvCount: trafficRaw.caltransCctvCameras.length,
          caltransDistrictsCount: trafficRaw.caltransDistricts.length,
          bayArea511Count: trafficRaw.bayArea511Events.length,
          calfireIncidentsCount: trafficRaw.calfireIncidents.length,
        },
        threed: {
          raw: threedRaw,
          modelCategoriesById: result.modelCategoriesById,
          total: threedTotal,
          plantsCount: threedRaw.plants.length,
          bedsCount: threedRaw.beds.length,
          charactersCount: threedRaw.characters.length,
          markersCount: 0,
          layersCount: threedRaw.layers.length,
          farmbotsCount: threedRaw.farmbots.length,
          plantingsCount: threedRaw.plantings.length,
          tasksCount: threedRaw.tasks.length,
          harvestsCount: threedRaw.harvests.length,
          weatherLogsCount: threedRaw.weatherLogs.length,
          layers: [],
        },
      },
      canEdit: result.projectContext?.canEdit === true,
      canEditModelPlacement: result.projectContext?.canEditModelPlacement === true,
      sharedModelOptions: result.projectContext?.sharedModelOptions,
      projectName: result.projectContext?.projectName || `Project #${projectId}`,
      hasData: result.total > 0,
      threedModules,
      groups: result.projectContext?.groups,
      architecture,
      estimate,
      terrain,
      metersPerSceneUnit: Number(result.projectContext?.metersPerSceneUnit) > 0 && Number.isFinite(Number(result.projectContext?.metersPerSceneUnit)) ? Number(result.projectContext.metersPerSceneUnit) : 0.3048,
      measurementUnits: result.projectContext?.measurementUnits === 'metric' ? 'metric' : result.projectContext?.measurementUnits === 'imperial' ? 'imperial' : result.projectContext?.viewState?.design?.measurementUnits ?? 'imperial',
      geographicOrigin: parseGeographicOrigin(result.projectContext?.geographicOrigin),
      projectSetup: result.projectContext?.projectSetup,
      savedViewState: (result.projectContext?.viewState as ThreeDProjectViewState | null) ?? null,
      configurationStamp: {
        savedAt: typeof result.projectContext?.configurationStamp?.savedAt === 'string'
          ? result.projectContext.configurationStamp.savedAt
          : result.projectContext?.viewState?.savedAt ?? null,
        measurementUnits: result.projectContext?.configurationStamp?.measurementUnits === 'metric'
          || result.projectContext?.measurementUnits === 'metric' ? 'metric' : 'imperial',
      },
    },
  };
}

export async function fetchThreeDProjectSession(
  projectId: string,
  signal: AbortSignal,
  supportSessionId?: string,
): Promise<ThreeDProjectSessionResult> {
  const query = new URLSearchParams({ projectId });
  if (supportSessionId) query.set('support', supportSessionId);
  const response = await fetch(`/api/map/threed?${query}`, { signal, cache: 'no-store' });
  if (response.status === 404) {
    return { success: false, error: 'Project Unavailable', unavailable: true };
  }
  const result = await response.json();
  return buildThreeDProjectSession(result, projectId);
}
