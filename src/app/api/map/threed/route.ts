import { hasProjectGrant } from '@/libraries/services/project/project-grants';
import { threedGroups, threedGroupDesignMembers, threedGroupModelMembers } from '@/libraries/schema/threed/groups';
import { readProjectMeasurementUnits } from '@/libraries/services/project/measurement-units';
import { readProjectArchitecture } from '@/libraries/services/threed/design/project-architecture';
import { sceneTextureResources } from '@/libraries/services/project/scene-texture-resources';
import { sceneCharacterAnimations } from '@/libraries/services/project/scene-character-animations';
import { canRenderAssignedModel } from '@/libraries/services/project/scene-read-policy';
import { retryDisconnectedRead } from '@/libraries/db/read-retry';
import { databaseConnectionDiagnostic } from '@/libraries/db/connection-diagnostics';
import { currentModelAssets, refreshPlantingMarkerData } from '@/libraries/services/threed/models/model-snapshot-assets';
import { modelSelection } from '@/libraries/services/threed/models/model-primary-file';
import { readModelCategories } from '@/libraries/services/threed/models/read-model-categories';
import type { ThreeDModelLibraryCategory } from '@/libraries/services/threed/models/model-library-collections-core';
import { isThreeDModelMaterialChannel } from '@/libraries/services/threed/models/model-material-override-core';
import { getTableColumns } from 'drizzle-orm';
// app/api/map/threed/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { sanitizeFarmBotRecord } from '@/libraries/services/threed/farmbot/sanitize';
import { 
  threed,
  threedPlants,
  threedBeds,
  threedCharacters,
  threedFarmbots,
  threedPlantings,
  threedTasks,
  threedHarvests,
  threedWeatherLogs,
  threedModels,
  threedModelFiles,
  threedModelMaterialAssignments,
  threedModelTextures,
  threedTerrains,
  threedTerrainRevisions,
  projectTerrainPlacements,
} from '@/libraries/schema/threed';
import { 
  trafficChpCadIncidents,
  trafficChpCases,
  trafficChpCenters,
  trafficCaltransLaneClosures,
  trafficCaltransCctvCameras,
  trafficCaltransDistricts,
  trafficBayArea511Events,
  trafficCalfireIncidents,
} from '@/libraries/schema/traffic';
import {
  project,
  projectAssets,
  projectThreed,
  projectThreedMarkers,
  projectTraffic,
} from '@/libraries/schema/project';
import { eq, and, or, desc, sql, inArray } from 'drizzle-orm';
import { readProjectSetup, readThreeDProjectViewStateFromConfig } from '@/libraries/services/threed/markers/project-view-state-core';
import { projectConfigurationStamp } from '@/libraries/services/project/configuration';
import { readThreeDTasks } from '@/libraries/services/threed/tasks/read-scope';

const MARKER_ASSET_TYPE_BY_MODULE = {
  plantings: 'threed_plantings',
  beds: 'threed_beds',
  characters: 'threed_characters',
  farmbots: 'threed_farmbots',
  models: 'threed_models',
} as const;

// ============================================
// GET /api/map/threed - Get ThreeD data for project map
// ============================================
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    const userId = session?.user?.id;

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('projectId');
    let includeInactive = searchParams.get('includeInactive') === 'true';
    const limit = parseInt(searchParams.get('limit') || '100');

    if (!projectId) {
      return NextResponse.json(
        { success: false, error: 'Missing required parameter: projectId' },
        { status: 400 }
      );
    }

    const parsedProjectId = Number(projectId);
    if (!Number.isSafeInteger(parsedProjectId) || parsedProjectId <= 0) {
      return NextResponse.json(
        { success: false, error: 'Invalid projectId' },
        { status: 400 }
      );
    }

    const supportSessionId = searchParams.get('support');
    const support = supportSessionId === null ? null : await (
      await import('@/libraries/services/project/support-view')
    ).readProjectSupportView(userId, supportSessionId, parsedProjectId);
    if (supportSessionId !== null && !support) {
      return NextResponse.json({ success: false, error: 'Support View is unavailable' }, { status: 404 });
    }

    // Verify project exists
    const [projectData] = await db
      .select()
      .from(project)
      .where(
        and(
          eq(project.id, parsedProjectId),
          support ? and(eq(project.userId, support.userId), sql`${project.isPublic} is not true`)
            : or(eq(project.isPublic, true), userId ? or(eq(project.userId, userId), hasProjectGrant(userId)) : sql`false`)
        )
      )
      .limit(1);

    if (!projectData?.userId) {
      return NextResponse.json(
        { success: false, error: 'Project not found or access denied' },
        { status: 404 }
      );
    }

    const canEdit = !support && userId === projectData.userId;
    const sharedGrant = !support && !canEdit && userId
      ? await db.select({ editor: hasProjectGrant(userId, true) }).from(project)
        .where(and(eq(project.id, parsedProjectId), hasProjectGrant(userId))).limit(1)
      : [];
    const canEditModelPlacement = canEdit || sharedGrant[0]?.editor === true;
    includeInactive = canEdit && includeInactive;
    // ✅ Get ThreeD module IDs
    const projectThreeDModules = await db
      .select({
        threedId: projectThreed.threedId,
        name: threed.name,
      })
      .from(projectThreed)
      .innerJoin(threed, and(
        eq(threed.id, projectThreed.threedId),
        eq(threed.isActive, true),
      ))
      .where(
        and(
          eq(projectThreed.projectId, parsedProjectId),
          eq(projectThreed.userId, projectData.userId!),
          eq(projectThreed.isActive, true)
        )
      );

    const threeDModuleIds = projectThreeDModules
      .map(m => m.threedId)
      .filter((id): id is number => id !== null);

    // ✅ Get Traffic module IDs
    const projectTrafficModules = support ? [] : await db
      .select({ trafficId: projectTraffic.trafficId })
      .from(projectTraffic)
      .where(
        and(
          eq(projectTraffic.projectId, parsedProjectId),
          eq(projectTraffic.userId, projectData.userId!),
          eq(projectTraffic.isActive, true)
        )
      );

    const trafficModuleIds = projectTrafficModules
      .map(m => m.trafficId)
      .filter((id): id is number => id !== null);

    // ✅ Initialize response data
    const threedData: Record<string, any[]> = {
      plants: [],
      beds: [],
      characters: [],
      layers: [],
      farmbots: [],
      plantings: [],
      tasks: [],
      harvests: [],
      weatherLogs: [],
      models: [],
    };

    const trafficData: Record<string, any[]> = {
      chpCadIncidents: [],
      chpCases: [],
      chpCenters: [],
      caltransLaneClosures: [],
      caltransCctvCameras: [],
      caltransDistricts: [],
      bayArea511Events: [],
      calfireIncidents: [],
    };

    const counts: Record<string, number> = {};
    const activeThreeDMarkerAssignments = new Set<string>();
    let savedProjectMarkers: (typeof projectThreedMarkers.$inferSelect)[] = [];
    let modelCategoriesById: Record<number, ThreeDModelLibraryCategory[]> = {};

    // ✅ Helper function to fetch items and sanitize/normalize position columns
    const fetchItems = async (table: any, ids: number[], orderField: any, tableName: string) => {
      if (ids.length === 0) {
        return [];
      }

      try {
        const assignedAssetCondition = and(inArray(table.id, ids), table.userId
          ? (tableName === 'threedModels'
            ? or(eq(table.userId, projectData.userId), and(eq(table.isPublic, true), eq(table.isLibraryItem, true), eq(table.isActive, true), eq(table.status, 'active')))
            : canEdit ? sql`true` : eq(table.userId, projectData.userId))
          : sql`true`);
        const read = (selection: Parameters<typeof db.select>[0], scope?: ReturnType<typeof and>) => retryDisconnectedRead(async () => db
          .select(selection ?? {})
          .from(table)
          .where(
            !includeInactive && table.isActive
              ? and(assignedAssetCondition, scope, eq(table.isActive, true))
              : and(assignedAssetCondition, scope)
          )
          .orderBy(desc(orderField))
          .limit(limit));
        const rawItems = tableName === 'threedTasks'
          ? await readThreeDTasks(userId, 'project', (scope, selection) => read(selection, scope))
          : await read(tableName === 'threedModels' ? modelSelection() : getTableColumns(table));

        // ✅ Pre-process: normalize position columns and add metadata fields
        return rawItems.map((item: any) => {
          const processed = tableName === 'threedFarmbots'
            ? sanitizeFarmBotRecord(item)
            : { ...item };

          // Normalize positionX/Y/Z from string to number (DB returns decimal as string)
          if ('positionX' in processed && processed.positionX !== null) {
            processed.positionX = Number(processed.positionX);
          }
          if ('positionY' in processed && processed.positionY !== null) {
            processed.positionY = Number(processed.positionY);
          }
          if ('positionZ' in processed && processed.positionZ !== null) {
            processed.positionZ = Number(processed.positionZ);
          }

          // Normalize lat/lng for traffic records
          if ('latitude' in processed && processed.latitude !== null) {
            processed.latitude = Number(processed.latitude);
          }
          if ('longitude' in processed && processed.longitude !== null) {
            processed.longitude = Number(processed.longitude);
          }

          // ✅ Add position validation metadata
          processed._hasPosition = !(
            (processed.positionX === null || processed.positionX === undefined || isNaN(processed.positionX)) &&
            (processed.positionY === null || processed.positionY === undefined || isNaN(processed.positionY)) &&
            (processed.positionZ === null || processed.positionZ === undefined || isNaN(processed.positionZ))
          );

          return processed;
        });
      } catch (err) {
        // A failed read is not an empty asset collection. Do not publish a
        // successful Project snapshot that silently omits its assigned assets.
        throw new Error(`Failed to fetch ${tableName}`, { cause: err });
      }
    };

    // ✅ Helper to process asset IDs
    const processAssets = async (
      assetIdsByType: Record<string, number[]>,
      typeMap: Record<string, { table: any; orderField: any; key: string; tableName: string }>,
      targetData: Record<string, any[]>
    ) => {
      const fetchPromises: Promise<{ key: string; items: any[] }>[] = [];

      Object.entries(typeMap).forEach(([assetType, { table, orderField, key, tableName }]) => {
        if (assetIdsByType[assetType] && assetIdsByType[assetType].length > 0) {
          fetchPromises.push(
            fetchItems(table, assetIdsByType[assetType], orderField, tableName)
              .then(items => ({ key, items }))
          );
        }
      });

      const results = await Promise.all(fetchPromises);

      results.forEach(({ key, items }) => {
        targetData[key] = items;
        counts[key] = items.length;
      });
    };

    // ✅ Fetch ThreeD assets
    if (threeDModuleIds.length > 0) {
      const threeDAssets = await db
        .select({
          moduleId: projectAssets.moduleId,
          assetType: projectAssets.assetType,
          assetId: projectAssets.assetId,
        })
        .from(projectAssets)
        .where(
          and(
            eq(projectAssets.projectId, parsedProjectId),
            eq(projectAssets.moduleType, 'threed'),
            inArray(projectAssets.moduleId, threeDModuleIds),
            eq(projectAssets.userId, projectData.userId!),
            includeInactive ? sql`1=1` : eq(projectAssets.isActive, true),
            sql`${projectAssets.assetType}::text LIKE 'threed_%'`
          )
        );

      if (threeDAssets.length > 0) {
        const assetIdsByType: Record<string, number[]> = {};
        threeDAssets.forEach((asset) => {
          activeThreeDMarkerAssignments.add(
            `${asset.moduleId}:${asset.assetType}:${asset.assetId}`,
          );
          if (!assetIdsByType[asset.assetType]) {
            assetIdsByType[asset.assetType] = [];
          }
          assetIdsByType[asset.assetType].push(asset.assetId);
        });

        const typeMap: Record<string, { table: any; orderField: any; key: string; tableName: string }> = {
          'threed_plants': { table: threedPlants, orderField: threedPlants.createdAt, key: 'plants', tableName: 'threedPlants' },
          'threed_beds': { table: threedBeds, orderField: threedBeds.createdAt, key: 'beds', tableName: 'threedBeds' },
          'threed_characters': { table: threedCharacters, orderField: threedCharacters.createdAt, key: 'characters', tableName: 'threedCharacters' },
          'threed_farmbots': { table: threedFarmbots, orderField: threedFarmbots.createdAt, key: 'farmbots', tableName: 'threedFarmbots' },
          'threed_plantings': { table: threedPlantings, orderField: threedPlantings.createdAt, key: 'plantings', tableName: 'threedPlantings' },
          'threed_tasks': { table: threedTasks, orderField: threedTasks.createdAt, key: 'tasks', tableName: 'threedTasks' },
          'threed_harvests': { table: threedHarvests, orderField: threedHarvests.createdAt, key: 'harvests', tableName: 'threedHarvests' },
          'threed_weather_logs': { table: threedWeatherLogs, orderField: threedWeatherLogs.createdAt, key: 'weatherLogs', tableName: 'threedWeatherLogs' },
          'threed_models': { table: threedModels, orderField: threedModels.createdAt, key: 'models', tableName: 'threedModels' },
        };

        await processAssets(assetIdsByType, typeMap, threedData);

      }

      // Hydrate assets from current relationships, never from saved Project JSON.
      const plantingPlantIds = [...new Set(threedData.plantings.map((item: any) => item.plantId).filter((id): id is number => Number.isSafeInteger(id) && id > 0))];
      const plantingPlants = plantingPlantIds.length
        ? await db.select().from(threedPlants).where(and(inArray(threedPlants.id, plantingPlantIds), eq(threedPlants.userId, projectData.userId!), eq(threedPlants.isActive, true))) : [];
      const plantingPlantById = new Map(plantingPlants.map((plant) => [plant.id, plant]));
      const referencedModelIds = [...new Set([
        ...threedData.models.map((item: any) => item.id),
        ...threedData.plantings.map((item: any) => item.customModelId),
        ...[...threedData.characters, ...threedData.plants, ...plantingPlants].map((item: any) => item.modelId),
      ].filter((id): id is number => Number.isSafeInteger(id) && id > 0))];
      const currentModels = referencedModelIds.length
        ? await db.select(modelSelection()).from(threedModels).where(and(inArray(threedModels.id, referencedModelIds), or(eq(threedModels.userId, projectData.userId!), and(eq(threedModels.isPublic, true), eq(threedModels.isLibraryItem, true), eq(threedModels.isActive, true), eq(threedModels.status, 'active'))), canEdit ? sql`true` : and(eq(threedModels.isActive, true), eq(threedModels.status, 'active'))))
        : [];
      const currentFiles = referencedModelIds.length
        ? await db.select().from(threedModelFiles).where(inArray(threedModelFiles.modelId, referencedModelIds))
        : [];
      const authorizedModelIds = currentModels.map(model => model.id);
      const assignments = authorizedModelIds.length ? await db.select({
        modelId: threedModelMaterialAssignments.modelId,
        targetKey: threedModelMaterialAssignments.targetKey,
        channel: threedModelMaterialAssignments.channel,
        textureId: threedModelTextures.id,
        textureName: threedModelTextures.textureName,
        textureFileName: threedModelTextures.fileName,
        textureUrl: threedModelTextures.filePath,
        textureOwner: threedModelTextures.userId,
      }).from(threedModelMaterialAssignments).innerJoin(threedModelTextures,
        eq(threedModelTextures.id, threedModelMaterialAssignments.textureId))
        .where(inArray(threedModelMaterialAssignments.modelId, authorizedModelIds)) : [];
      // Project publication authorizes only dependencies of its authorized Models.
      // Resolve the same referenced library textures for owners and visitors.
      const textureOwners = [...new Set(currentModels.map(model => model.userId).filter((id): id is string => Boolean(id)))];
      const libraryTextures = textureOwners.length ? await db.select({ userId: threedModelTextures.userId, fileName: threedModelTextures.fileName, filePath: threedModelTextures.filePath, isActive: threedModelTextures.isActive })
        .from(threedModelTextures).where(and(inArray(threedModelTextures.userId, textureOwners), eq(threedModelTextures.isActive, true))) : [];
      const referencedTextures = new Map<number, Awaited<ReturnType<typeof sceneTextureResources>>>();
      // Keep dependency inspection concurrency bounded for large Projects.
      for (let offset = 0; offset < currentModels.length; offset += 3) {
        await Promise.all(currentModels.slice(offset, offset + 3).map(async model => {
          referencedTextures.set(model.id, await sceneTextureResources(model, libraryTextures));
        }));
      }
      const currentModelById = new Map(currentModels.filter(model => canRenderAssignedModel(model, projectData.userId!, canEdit)).map((model) => {
        const materialAssignments = assignments.filter(item => item.modelId === model.id && item.textureOwner === model.userId && isThreeDModelMaterialChannel(item.channel))
          .map(({ modelId: _model, textureOwner: _owner, ...item }) => item);
        return [model.id, {
          ...model,
          renderingAssetsResolved: true,
          materialAssignments,
          textureFallbacks: [...materialAssignments.filter(item => item.channel === 'baseColor').map(item => ({ fileName: item.textureFileName, filePath: item.textureUrl, isActive: true })), ...(referencedTextures.get(model.id) ?? []).filter(texture => !materialAssignments.some(item => item.channel === 'baseColor' && item.textureFileName.toLowerCase() === texture.fileName.toLowerCase()))],
          files: currentFiles.filter((file) => file.modelId === model.id && file.userId === model.userId && Boolean(file.filePath))
            .map(({ id, fileName, relativePath, filePath, fileType }) => ({ id, fileName, relativePath, filePath, fileType })),
        }];
      }));
      threedData.models = threedData.models.filter((model: any) => currentModelById.has(model.id))
        .map((model: any) => ({ ...model, ...currentModelById.get(model.id) }));
      const placedModelIds = new Set(threedData.models.map((model) => model.id));
      // A published Project can render assigned private Models without opening their owners' taxonomy.
      const categoryModelIds = Array.from(currentModelById.values())
        .filter((model) => placedModelIds.has(model.id)
          && ((userId && model.userId === userId)
            || (model.isPublic === true && model.isLibraryItem === true && model.isActive === true && model.status === 'active')))
        .map((model) => model.id);
      try {
        const categories = await readModelCategories(categoryModelIds, true);
        modelCategoriesById = Object.fromEntries(categoryModelIds.map((modelId) => {
          const model = currentModelById.get(modelId);
          const assigned = categories.get(modelId) ?? [];
          return [modelId, model?.isPublic && model.isLibraryItem ? assigned : assigned.map(
            ({ isStarterCategory: _isStarterCategory, ...category }) => category,
          )];
        }));
      } catch (error) {
        console.warn('Project Model Categories unavailable', databaseConnectionDiagnostic(error));
      }

      for (const key of ['characters', 'plants']) {
        threedData[key] = threedData[key].map((item: any) => ({ ...item, model: currentModelById.get(item.modelId) ?? null }));
      }

      const sceneCharacters = threedData.characters.filter((character: any) => !canEdit
        || (character.model && character.model.userId !== projectData.userId));
      const characterMappings = await sceneCharacterAnimations(projectData.userId!,
        sceneCharacters.map((character: any) => ({ id: character.id, modelId: character.model?.id ?? null })),
        [...currentModelById.values()]);
      threedData.characters = threedData.characters.map((character: any) => ({ ...character, sceneAnimationMapping: characterMappings.get(character.id) }));

      threedData.plantings = threedData.plantings.map((item: any) => {
        const plant = plantingPlantById.get(item.plantId);
        return { ...item, plant: plant ?? null, model: currentModelById.get(item.customModelId ?? plant?.modelId) ?? null };
      });

      savedProjectMarkers = await db
        .select()
        .from(projectThreedMarkers)
        .where(and(
          eq(projectThreedMarkers.projectId, parsedProjectId),
          or(eq(projectThreedMarkers.userId, projectData.userId!), eq(projectThreedMarkers.markerType, 'models')),
          inArray(projectThreedMarkers.threedId, threeDModuleIds),
        ));

      savedProjectMarkers = savedProjectMarkers.filter((marker) => {
        const assetType = MARKER_ASSET_TYPE_BY_MODULE[marker.markerType];
        return (marker.markerType !== 'models' || currentModelById.has(marker.sourceAssetId)) && activeThreeDMarkerAssignments.has(
          `${marker.threedId}:${assetType}:${marker.sourceAssetId}`,
        );
      });

      savedProjectMarkers = savedProjectMarkers.map((marker) => {
        const savedData = marker.data as Record<string, unknown>;
        if (marker.markerType === 'models') {
          const model = currentModelById.get(marker.sourceAssetId);
          const { categories: _savedCategories, ...placementData } = savedData;
          return { ...marker, data: { ...model, ...placementData,
            modelId: marker.sourceAssetId, ...currentModelAssets(model),
          } };
        }
        if (marker.markerType === 'characters' || marker.markerType === 'plantings') {
          const source = threedData[marker.markerType].find((item: any) => item.id === marker.sourceAssetId);
          if (marker.markerType === 'plantings') {
            return {
              ...marker,
              data: refreshPlantingMarkerData(savedData, source?.growthStage, source?.model),
            };
          }
          return { ...marker, data: { ...savedData, model: source?.model ?? null, sceneAnimationMapping: source?.sceneAnimationMapping } };
        }
        return marker;
      });
    }

    // ✅ Fetch Traffic assets
    if (trafficModuleIds.length > 0) {
      const trafficAssets = await db
        .select({
          assetType: projectAssets.assetType,
          assetId: projectAssets.assetId,
        })
        .from(projectAssets)
        .where(
          and(
            eq(projectAssets.projectId, parsedProjectId),
            eq(projectAssets.moduleType, 'traffic'),
            inArray(projectAssets.moduleId, trafficModuleIds),
            eq(projectAssets.userId, projectData.userId!),
            includeInactive ? sql`1=1` : eq(projectAssets.isActive, true),
            sql`${projectAssets.assetType}::text LIKE 'traffic_%'`
          )
        );

      if (trafficAssets.length > 0) {
        const assetIdsByType: Record<string, number[]> = {};
        trafficAssets.forEach((asset) => {
          if (!assetIdsByType[asset.assetType]) {
            assetIdsByType[asset.assetType] = [];
          }
          assetIdsByType[asset.assetType].push(asset.assetId);
        });

        const typeMap: Record<string, { table: any; orderField: any; key: string; tableName: string }> = {
          'traffic_chp_cad_incidents': { table: trafficChpCadIncidents, orderField: trafficChpCadIncidents.createdAt, key: 'chpCadIncidents', tableName: 'trafficChpCadIncidents' },
          'traffic_chp_cases': { table: trafficChpCases, orderField: trafficChpCases.createdAt, key: 'chpCases', tableName: 'trafficChpCases' },
          'traffic_chp_centers': { table: trafficChpCenters, orderField: trafficChpCenters.createdAt, key: 'chpCenters', tableName: 'trafficChpCenters' },
          'traffic_caltrans_lane_closures': { table: trafficCaltransLaneClosures, orderField: trafficCaltransLaneClosures.createdAt, key: 'caltransLaneClosures', tableName: 'trafficCaltransLaneClosures' },
          'traffic_caltrans_cctv_cameras': { table: trafficCaltransCctvCameras, orderField: trafficCaltransCctvCameras.createdAt, key: 'caltransCctvCameras', tableName: 'trafficCaltransCctvCameras' },
          'traffic_caltrans_districts': { table: trafficCaltransDistricts, orderField: trafficCaltransDistricts.createdAt, key: 'caltransDistricts', tableName: 'trafficCaltransDistricts' },
          'traffic_bay_area_511_events': { table: trafficBayArea511Events, orderField: trafficBayArea511Events.createdAt, key: 'bayArea511Events', tableName: 'trafficBayArea511Events' },
          'traffic_calfire_incidents': { table: trafficCalfireIncidents, orderField: trafficCalfireIncidents.createdAt, key: 'calfireIncidents', tableName: 'trafficCalfireIncidents' },
        };

        await processAssets(assetIdsByType, typeMap, trafficData);
      }
    }

    // ✅ Combine all data for response
    const allData = {
      ...threedData,
      ...trafficData,
    };

    const total = Object.values(allData).reduce((sum, items) => sum + items.length, 0);

    // ✅ Add zero counts for missing types
    const allKeys = [
      'plants', 'beds', 'characters', 'layers', 'farmbots', 'plantings', 'tasks', 'harvests', 'weatherLogs', 'models',
      'chpCadIncidents', 'chpCases', 'chpCenters', 'caltransLaneClosures', 'caltransCctvCameras',
      'caltransDistricts', 'bayArea511Events', 'calfireIncidents'
    ];
    allKeys.forEach(key => {
      if (!(key in counts)) {
        counts[key] = 0;
      }
    });

    const [terrainRow] = await db.select({
      placement: projectTerrainPlacements,
      definition: threedTerrainRevisions,
      name: threedTerrains.name,
    }).from(projectTerrainPlacements)
      .innerJoin(threedTerrainRevisions, and(
        eq(threedTerrainRevisions.terrainId, projectTerrainPlacements.terrainId),
        eq(threedTerrainRevisions.revision, projectTerrainPlacements.terrainRevision),
      ))
      .innerJoin(threedTerrains, and(
        eq(threedTerrains.id, projectTerrainPlacements.terrainId),
        eq(threedTerrains.userId, projectData.userId!),
      ))
      .innerJoin(projectThreed, and(
        eq(projectThreed.projectId, projectTerrainPlacements.projectId),
        eq(projectThreed.threedId, projectTerrainPlacements.threedId),
        eq(projectThreed.userId, projectTerrainPlacements.userId),
        eq(projectThreed.isActive, true),
      ))
      .innerJoin(projectAssets, and(
        eq(projectAssets.projectId, projectTerrainPlacements.projectId),
        eq(projectAssets.moduleId, projectTerrainPlacements.threedId),
        eq(projectAssets.userId, projectTerrainPlacements.userId),
        eq(projectAssets.moduleType, 'threed'),
        eq(projectAssets.assetType, 'threed_terrains'),
        eq(projectAssets.assetId, projectTerrainPlacements.terrainId),
        eq(projectAssets.isActive, true),
      ))
      .where(and(
        eq(projectTerrainPlacements.projectId, parsedProjectId),
        eq(projectTerrainPlacements.userId, projectData.userId!),
      )).limit(1);

    const viewState = readThreeDProjectViewStateFromConfig(projectData.config);
    const map = viewState?.threeD?.groundMap;
    const unit = Number(projectData.metersPerSceneUnit);
    const placement = terrainRow?.placement;
    const appearance = terrainRow?.definition.appearance;
    // Older Projects saved an explicit fit alongside the map. Project it into
    // the read response only until an Admin revision supplies its own site.
    const legacySite = placement && map?.groundMapId && unit > 0 && Number.isFinite(unit)
      && Math.abs(map.centerX * unit) <= 100000 && Math.abs(map.centerZ * unit) <= 100000
      && map.width * unit >= .01 && map.width * unit <= 10000
      && map.length * unit >= .01 && map.length * unit <= 10000
      && (map.fitTerrain ?? (map.extendTerrainId === placement.terrainId))
      && appearance && typeof appearance === 'object' && !('site' in appearance)
      ? {
          centerXM: placement.centerXM,
          centerZM: placement.centerZM,
          rotationYDeg: placement.rotationYDeg,
          scale: placement.scale,
          perimeter: {
            centerXM: map.centerX * unit,
            centerZM: map.centerZ * unit,
            rotationYDeg: map.rotationY,
            widthM: map.width * unit,
            lengthM: map.length * unit,
          },
        }
      : undefined;

    return NextResponse.json({
      success: true,
      data: allData,
      projectContext: {
        terrain: terrainRow ? {
          name: terrainRow.name,
          placement: {
            id: terrainRow.placement.id,
            threedId: terrainRow.placement.threedId,
            terrainId: terrainRow.placement.terrainId,
            terrainRevision: terrainRow.placement.terrainRevision,
            centerXM: terrainRow.placement.centerXM,
            centerZM: terrainRow.placement.centerZM,
            rotationYDeg: terrainRow.placement.rotationYDeg,
            scale: terrainRow.placement.scale,
          },
          definition: {
            formatVersion: terrainRow.definition.formatVersion,
            widthM: terrainRow.definition.widthM,
            lengthM: terrainRow.definition.lengthM,
            columns: terrainRow.definition.columns,
            rows: terrainRow.definition.rows,
            heightsM: terrainRow.definition.heightsM,
            appearance: legacySite ? {
              ...terrainRow.definition.appearance,
              site: legacySite,
            } : terrainRow.definition.appearance,
          },
        } : null,
        groups: canEdit ? await readGroups(parsedProjectId) : undefined,
        architecture: readProjectArchitecture(projectData.config),
        measurementUnits: readProjectMeasurementUnits(projectData.config),
        metersPerSceneUnit: Number(projectData.metersPerSceneUnit),
        projectId: projectData.id,
        canEdit,
        canEditModelPlacement,
        sharedModelOptions: sharedGrant.length ? threeDModuleIds.flatMap(threedId =>
          threedData.models.filter((model: { id: number }) => activeThreeDMarkerAssignments.has(
            `${threedId}:threed_models:${model.id}`,
          )).map((model: { id: number; modelName: string }) => ({ threedId, modelId: model.id, name: model.modelName })),
        ) : undefined,
        projectName: projectData.name,
        projectSetup: readProjectSetup(projectData.config),
        viewState,
        configurationStamp: projectConfigurationStamp(projectData.config),
        geographicOrigin: projectData.originLatitude !== null
          && projectData.originLongitude !== null
          ? {
              latitude: Number(projectData.originLatitude),
              longitude: Number(projectData.originLongitude),
              altitude: Number(projectData.originAltitude),
              headingDegrees: Number(projectData.headingDegrees),
              metersPerSceneUnit: Number(projectData.metersPerSceneUnit),
            }
          : null,
        threedModules: projectThreeDModules
          .filter((module) => module.threedId !== null)
          .map((module) => ({ id: module.threedId, name: module.name })),
      },
      markerSnapshot: savedProjectMarkers,
      modelCategoriesById,
      counts,
      total,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('❌ Error fetching ThreeD map data:', error);
    console.error('Database connection diagnostic:', JSON.stringify(databaseConnectionDiagnostic(error)));
    return NextResponse.json(
      { success: false, error: 'Failed to fetch ThreeD data' },
      { status: 500 }
    );
  }
}

async function readGroups(projectId: number) {
  try {
    return await db.select({
      id: threedGroups.id,
      name: threedGroups.name,
      entityIds: sql<string[]>`ARRAY(SELECT entity_id FROM ${threedGroupDesignMembers} WHERE project_id = ${projectId} AND group_id = ${threedGroups.id} ORDER BY entity_id)`,
      markerIds: sql<string[]>`ARRAY(SELECT marker_id FROM ${threedGroupModelMembers} WHERE project_id = ${projectId} AND group_id = ${threedGroups.id} ORDER BY marker_id)`,
    }).from(threedGroups).where(eq(threedGroups.projectId, projectId)).orderBy(threedGroups.id);
  } catch (error) {
    // Projects can still open before the Groups migration has been applied.
    if ([error, (error as Error)?.cause].some(e => (e as {code?: string})?.code === '42P01')) return undefined;
    throw error;
  }
}
