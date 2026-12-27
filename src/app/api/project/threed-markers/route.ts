import { canManageProjectModelPlacement, hasProjectGrant } from '@/libraries/services/project/project-grants';
import { BedHasProjectPlantings, removeProjectGardenPlacement } from '@/libraries/services/threed/beds/remove-project-garden-placement';
import { threedGroups, threedGroupDesignMembers, threedGroupModelMembers } from '@/libraries/schema/threed/groups';
import { parseThreeDGroups } from '@/libraries/services/threed/design/groups';
import { recordProjectVersion } from '@/libraries/services/project/version-history';
import { parseMeasurementUnits, MeasurementUnitsError } from '@/libraries/services/project/measurement-units';
import { parseProjectArchitecture, ProjectArchitectureError } from '@/libraries/services/threed/design/project-architecture';
import { EstimateError, parseEstimate } from '@/libraries/services/threed/design/estimate-contract';
import { assertProjectConfigurationCurrent, ProjectConfigurationConflict, ProjectConfigurationError } from '@/libraries/services/project/configuration';
import { saveProjectDesignProjection, ProjectDesignProjectionError } from '@/libraries/services/threed/design/project-design-projection';
import { retryDisconnectedRead } from '@/libraries/db/read-retry';
import { databaseConnectionDiagnostic } from '@/libraries/db/connection-diagnostics';
import { bedPlantingGeometry, bedLocalPoint, bedWorldPoint } from '@/libraries/services/threed/beds/bed-planting-bounds';
import { characterPhysicsForCopy, parseCharacterPhysicsSettings, CharacterPhysicsInputError } from '@/libraries/services/threed/characters/character-physics';
import { CHARACTER_SPAWN_CLEARANCE } from '@/libraries/services/threed/characters/character-controller-dimensions';
import { refreshModelMarkerData, currentPlantingModelId, refreshPlantingMarkerData } from '@/libraries/services/threed/models/model-snapshot-assets';
import { modelSelection } from '@/libraries/services/threed/models/model-primary-file';
import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, notInArray, or, sql } from 'drizzle-orm';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { ensureTableSequence } from '@/libraries/db/sequence';
import {
  project,
  projectAssets,
  projectThreed,
  projectThreedMarkers,
} from '@/libraries/schema/project';
import {
  threed,
  threedBeds,
  threedCharacters,
  threedFarmbots,
  threedModels,
  threedModelFiles,
  threedPlantings,
  threedPlants,
} from '@/libraries/schema/threed';
import {
  parseCreateProjectBedPlacement,
  parseUpdateProjectBedPlacement,
  ProjectBedPlacementInputError,
} from '@/libraries/services/threed/beds/project-bed-placement-core';
import {
  parseCreateProjectCharacterPlacement,
  parseUpdateProjectCharacterPlacement,
  ProjectCharacterPlacementInputError,
} from '@/libraries/services/threed/characters/project-character-placement-core';
import {
  resolveThreeDCharacterLibraryAccess,
} from '@/libraries/services/threed/characters/character-library-access-core';
import {
  parseCreateProjectFarmBotPlacement,
  parseUpdateProjectFarmBotPlacement,
  ProjectFarmBotPlacementInputError,
} from '@/libraries/services/threed/farmbot/project-farmbot-placement-core';
import { sanitizeFarmBotRecord } from '@/libraries/services/threed/farmbot/sanitize';
import {
  calculateProjectPlantingVisualPositions,
  parseCreateProjectPlantingPlacement,
  parseUpdateProjectPlantingPlacement,
  ProjectPlantingPlacementInputError,
} from '@/libraries/services/threed/plantings/project-planting-placement-core';
import {
  parseProjectThreeDMarkerSnapshot,
  ProjectMarkerSnapshotError,
} from '@/libraries/services/threed/markers/project-marker-snapshot-core';
import {
  parseThreeDProjectViewState,
  ProjectViewStateError,
} from '@/libraries/services/threed/markers/project-view-state-core';
import {
  buildProjectSnapshotMarkers,
  constrainAssignedPlantings,
  getMarkerGeographicValues,
  readAssignedBedGeometry,
  requireAssignedBed,
  resolveProjectPlantingBedId,
  resolveSnapshotPlacements,
} from '@/libraries/services/project/project-snapshot-markers';
import {
  parseCreateProjectModelInstance,
  parseUpdateProjectModelInstance,
  readProjectModelCopySettings,
  ProjectModelInstanceInputError,
  assertProjectModelTransformUpdate,
  ProjectModelTransformLockedError,
} from '@/libraries/services/threed/models/project-model-instance-core';
import { IMPORTED_SENSOR_GROUP, removeLegacyAttachedSensors } from '@/libraries/services/threed/physics/sensor-legacy-compat';
import { readSensorGroups } from '@/libraries/services/threed/physics/sensor-group-core';
import { validatePhysicsSensorCuboids } from '@/libraries/services/threed/physics/sensor-cuboid-core';
import { parseTerrainPlacement, parseTerrainSite, TerrainInputError } from '@/libraries/services/threed/terrains/terrain-core';
import { projectTerrainPlacements, threedDuplicateReceipts, threedTerrainRevisions, threedTerrains } from '@/libraries/schema/threed';

const MAX_REQUEST_BYTES = 1_048_576;


function parsePositiveId(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function getSafeDatabaseError(error: unknown) {
  if (typeof error !== 'object' || error === null) return {};
  const candidate = error as { code?: unknown; constraint?: unknown };
  return {
    errorCode: typeof candidate.code === 'string' ? candidate.code : undefined,
    constraint: typeof candidate.constraint === 'string' ? candidate.constraint : undefined,
  };
}

async function requireOwnedProject(userId: string, projectId: number) {
  const [ownedProject] = await db
    .select({
      id: project.id,
      originLatitude: project.originLatitude,
      originLongitude: project.originLongitude,
      originAltitude: project.originAltitude,
      headingDegrees: project.headingDegrees,
      metersPerSceneUnit: project.metersPerSceneUnit,
      config: project.config,
      metadata: project.metadata,
    })
    .from(project)
    .where(and(eq(project.id, projectId), eq(project.userId, userId)))
    .limit(1);
  return ownedProject ?? null;
}

async function requireActiveThreeDAssignment(
  userId: string,
  projectId: number,
  threedId: number,
) {
  const [assignment] = await db
    .select({ id: projectThreed.id })
    .from(projectThreed)
    .innerJoin(threed, and(
      eq(threed.id, projectThreed.threedId),
      eq(threed.userId, userId),
      eq(threed.isActive, true),
    ))
    .where(and(
      eq(projectThreed.projectId, projectId),
      eq(projectThreed.threedId, threedId),
      eq(projectThreed.userId, userId),
      eq(projectThreed.isActive, true),
    ))
    .limit(1);
  return assignment ?? null;
}


async function readEligibleModel(userId: string, modelId: number) {
  const [model] = await db
    .select(modelSelection())
    .from(threedModels)
    .where(and(
      eq(threedModels.id, modelId),
      eq(threedModels.isActive, true),
      eq(threedModels.status, 'active'),
      sql`${threedModels.usedByCharacters} IS NOT TRUE`,
      or(
        eq(threedModels.userId, userId),
        and(eq(threedModels.isPublic, true), eq(threedModels.isLibraryItem, true)),
      ),
    ))
    .limit(1);
  return model && (model.filePath || model.modelType === 'procedural') ? model : null;
}

async function readEligibleCharacter(userId: string, characterId: number) {
  const [result] = await db
    .select({ character: threedCharacters, model: modelSelection() })
    .from(threedCharacters)
    .innerJoin(threedModels, eq(threedModels.id, threedCharacters.modelId))
    .where(and(
      eq(threedCharacters.id, characterId),
      eq(threedCharacters.userId, userId),
      or(
        eq(threedModels.userId, userId),
        and(
          eq(threedModels.isPublic, true),
          eq(threedModels.isLibraryItem, true),
        ),
      ),
    ))
    .limit(1);
  if (!result) return null;
  const libraryAccess = resolveThreeDCharacterLibraryAccess(
    result.character,
    result.model,
  );
  return libraryAccess.eligible
    ? { ...result, libraryAccess }
    : null;
}

async function readOwnedActivePlant(userId: string, plantId: number) {
  const [plant] = await db.select().from(threedPlants).where(and(
    eq(threedPlants.id, plantId),
    eq(threedPlants.userId, userId),
    eq(threedPlants.isActive, true),
    eq(threedPlants.status, 'active'),
  )).limit(1);
  return plant ?? null;
}


async function readOwnedModelMarker(userId: string, id: number) {
  const [marker] = await db
    .select()
    .from(projectThreedMarkers)
    .innerJoin(project, and(
      eq(project.id, projectThreedMarkers.projectId),
      eq(project.userId, userId),
    ))
    .where(and(
      eq(projectThreedMarkers.id, id),
      eq(projectThreedMarkers.userId, userId),
      eq(projectThreedMarkers.markerType, 'models'),
    ))
    .limit(1);
  return marker?.project_threed_markers ?? null;
}

async function readOwnedProjectMarker(userId: string, id: number) {
  const [marker] = await db
    .select()
    .from(projectThreedMarkers)
    .innerJoin(project, and(
      eq(project.id, projectThreedMarkers.projectId),
      eq(project.userId, userId),
    ))
    .where(and(
      eq(projectThreedMarkers.id, id),
      eq(projectThreedMarkers.userId, userId),
    ))
    .limit(1);
  return marker?.project_threed_markers ?? null;
}

async function readJsonBody(request: NextRequest): Promise<unknown> {
  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_REQUEST_BYTES) {
    throw new ProjectModelInstanceInputError('Request body is too large');
  }
  try {
    return JSON.parse(rawBody);
  } catch {
    throw new ProjectModelInstanceInputError('Invalid JSON');
  }
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const userId = session.user.id;

  const projectId = parsePositiveId(new URL(request.url).searchParams.get('projectId'));
  if (!projectId) {
    return NextResponse.json({ success: false, error: 'Invalid project ID' }, { status: 400 });
  }

  if (!await requireOwnedProject(userId, projectId)) {
    return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
  }

  const markers = await db
    .select()
    .from(projectThreedMarkers)
    .where(and(
      eq(projectThreedMarkers.projectId, projectId),
      eq(projectThreedMarkers.userId, userId),
    ));

  return NextResponse.json({ success: true, data: markers });
}

async function saveSnapshot(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const userId = session.user.id;

  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_REQUEST_BYTES) {
      return NextResponse.json({ success: false, error: 'Snapshot is too large' }, { status: 413 });
    }

    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ success: false, error: 'Invalid JSON' }, { status: 400 });
    }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return NextResponse.json({ success: false, error: 'Invalid snapshot' }, { status: 400 });
    }

    const requestBody = body as Record<string, unknown>;
    const projectId = parsePositiveId(requestBody.projectId);
    if (!projectId) {
      return NextResponse.json({ success: false, error: 'Invalid project ID' }, { status: 400 });
    }
    const markers = parseProjectThreeDMarkerSnapshot(requestBody.markers);
    const viewState = parseThreeDProjectViewState(requestBody.viewState);
    const rawUnits = (requestBody.viewState as {design?: {measurementUnits?: unknown}})?.design?.measurementUnits;
    const measurementPatch = rawUnits === undefined ? {} : { measurementUnits: parseMeasurementUnits(rawUnits) };
    let groups: ReturnType<typeof parseThreeDGroups> | undefined;
    try { if (requestBody.groups !== undefined) groups = parseThreeDGroups(requestBody.groups); }
    catch (error) { return NextResponse.json({ success: false, error: (error as Error).message }, { status: 400 }); }
    const architecture = requestBody.architecture === undefined ? undefined : parseProjectArchitecture(requestBody.architecture);
    const estimate = requestBody.estimate === undefined ? undefined : parseEstimate(requestBody.estimate);
    if (estimate && (!architecture || !requestBody.expectedConfiguration)) {
      throw new ProjectArchitectureError('Estimates require a version-checked Project Save with architecture.');
    }
    const terrain = requestBody.terrain === undefined ? undefined : parseTerrainPlacement(requestBody.terrain);
    if (viewState.threeD?.sensorState && viewState.threeD.sensorState.projectId !== projectId) {
      return NextResponse.json({ success: false, error: 'Sensor state belongs to another Project' }, { status: 400 });
    }

    const ownedProject = await requireOwnedProject(userId, projectId);
    if (!ownedProject) {
      return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
    }

    const rows = await buildProjectSnapshotMarkers(db, userId, ownedProject, markers);

    const saved = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`project-threed-markers:${projectId}`}))`,
      );
      // Sensor PATCH and Project Save both lock the Project before editing its markers.
      const [locked] = await tx.select({
        config: project.config,
        metersPerSceneUnit: project.metersPerSceneUnit,
      }).from(project)
        .where(and(eq(project.id, projectId), eq(project.userId, userId))).limit(1).for('update');
      if (!locked) throw new ProjectConfigurationConflict();
      if (requestBody.expectedConfiguration !== undefined) {
        assertProjectConfigurationCurrent(locked.config, requestBody.expectedConfiguration);
      }
      let savedTerrain: typeof projectTerrainPlacements.$inferSelect | null | undefined;
      if (terrain !== undefined) {
        const [currentTerrain] = await tx.select().from(projectTerrainPlacements)
          .where(and(eq(projectTerrainPlacements.projectId, projectId), eq(projectTerrainPlacements.userId, userId)))
          .limit(1).for('update');
        if (terrain === null) {
          await tx.delete(projectTerrainPlacements).where(and(eq(projectTerrainPlacements.projectId, projectId), eq(projectTerrainPlacements.userId, userId)));
          savedTerrain = null;
        } else {
          if (terrain.id !== (currentTerrain?.id ?? null)) throw new ProjectConfigurationConflict('Terrain placement changed since this Scene loaded. Your edits are retained. Review the latest Terrain before saving again.');
          const [source] = await tx.select({
            id: threedTerrains.id,
            appearance: threedTerrainRevisions.appearance,
          }).from(threedTerrains)
            .innerJoin(threedTerrainRevisions, and(
              eq(threedTerrainRevisions.terrainId, threedTerrains.id),
              eq(threedTerrainRevisions.revision, terrain.terrainRevision),
            ))
            .where(and(eq(threedTerrains.id, terrain.terrainId), eq(threedTerrains.userId, userId))).limit(1);
          const [assignment] = await tx.select({ id: projectAssets.id }).from(projectAssets)
            .innerJoin(projectThreed, and(
              eq(projectThreed.projectId, projectAssets.projectId),
              eq(projectThreed.threedId, projectAssets.moduleId),
              eq(projectThreed.userId, projectAssets.userId),
              eq(projectThreed.isActive, true),
            ))
            .where(and(
              eq(projectAssets.projectId, projectId),
              eq(projectAssets.userId, userId),
              eq(projectAssets.moduleType, 'threed'),
              eq(projectAssets.moduleId, terrain.threedId),
              eq(projectAssets.assetType, 'threed_terrains'),
              eq(projectAssets.assetId, terrain.terrainId),
              eq(projectAssets.isActive, true),
            )).limit(1);
          if (!source || !assignment) throw new TerrainInputError('Terrain revision must be actively assigned to this Project and ThreeD Module.');
          const site = (source.appearance as { site?: unknown } | null)?.site;
          if (site !== undefined) {
            const saved = parseTerrainSite(site);
            if (terrain.centerXM !== saved.centerXM || terrain.centerZM !== saved.centerZM ||
                terrain.rotationYDeg !== saved.rotationYDeg || terrain.scale !== saved.scale) {
              throw new TerrainInputError('Select the saved Terrain revision again to use its Admin placement.');
            }
          }
          const values = {
            userId,
            projectId,
            threedId: terrain.threedId,
            terrainId: terrain.terrainId,
            terrainRevision: terrain.terrainRevision,
            centerXM: terrain.centerXM,
            centerZM: terrain.centerZM,
            rotationYDeg: terrain.rotationYDeg,
            scale: terrain.scale,
            savedAt: new Date(),
          };
          [savedTerrain] = currentTerrain
            ? await tx.update(projectTerrainPlacements).set(values).where(eq(projectTerrainPlacements.id, currentTerrain.id)).returning()
            : await tx.insert(projectTerrainPlacements).values(values).returning();
        }
      }
      const currentMarkers = rows.length > 0
        ? await tx.select().from(projectThreedMarkers).where(and(
          eq(projectThreedMarkers.projectId, projectId),
          eq(projectThreedMarkers.userId, userId),
          inArray(projectThreedMarkers.markerId, rows.map(row => row.markerId)),
        )).for('update')
        : [];
      await resolveSnapshotPlacements(tx, userId, ownedProject, rows, currentMarkers.filter(row => row.markerType === 'models'));
      const currentById = new Map(currentMarkers.map(marker => [marker.markerId, marker]));
      for (const row of rows) {
        const current = currentById.get(row.markerId);
        if (!current || current.markerType !== row.markerType || current.sourceAssetId !== row.sourceAssetId) continue;
        // An existing marker's attached Sensors are saved by the Sensor editor.
        // A Project snapshot may still carry an older copy, even after a successful Sensor save.
        const savedMetadata = current.metadata as Record<string, unknown> | null;
        for (const key of ['physicsSensorCuboids', 'soccerGoalSensors']) {
          if (savedMetadata && Object.hasOwn(savedMetadata, key)) row.metadata[key] = savedMetadata[key];
          else delete row.metadata[key];
        }
      }
      let savedRows: (typeof projectThreedMarkers.$inferSelect)[] = [];
      if (rows.length === 0) {
        await tx.delete(projectThreedMarkers).where(and(
          eq(projectThreedMarkers.projectId, projectId),
          eq(projectThreedMarkers.userId, userId),
        ));
      } else {
        savedRows = await tx.insert(projectThreedMarkers)
          .values(rows)
          .onConflictDoUpdate({
          target: [projectThreedMarkers.projectId, projectThreedMarkers.markerId],
          set: {
            userId: sql`excluded.user_id`,
            threedId: sql`excluded.threed_id`,
            markerType: sql`excluded.marker_type`,
            sourceAssetId: sql`excluded.source_asset_id`,
            name: sql`excluded.name`,
            positionX: sql`excluded.position_x`,
            positionY: sql`excluded.position_y`,
            positionZ: sql`excluded.position_z`,
            latitude: sql`excluded.latitude`,
            longitude: sql`excluded.longitude`,
            altitude: sql`excluded.altitude`,
            positionSource: sql`excluded.position_source`,
            color: sql`excluded.color`,
            icon: sql`excluded.icon`,
            label: sql`excluded.label`,
            isVisible: sql`excluded.is_visible`,
            isActive: sql`excluded.is_active`,
            data: sql`excluded.data`,
            metadata: sql`excluded.metadata`,
            savedAt: sql`excluded.saved_at`,
            updatedAt: sql`excluded.updated_at`,
          },
          })
          .returning();

        await tx.delete(projectThreedMarkers).where(and(
          eq(projectThreedMarkers.projectId, projectId),
          eq(projectThreedMarkers.userId, userId),
          notInArray(projectThreedMarkers.markerId, rows.map((row) => row.markerId)),
        ));
      }

      if (groups) {
        if (!architecture || !requestBody.expectedConfiguration) throw new ProjectArchitectureError('Group edits require a complete, version-checked Project Save.');
        const doc = architecture.document;
        const entities = new Set([...doc.walls, ...doc.floors, ...doc.roofs, ...doc.openings, ...doc.roofOpenings, ...(doc.stairs ?? [])].map(entity => entity.id));
        const models = new Set(rows.filter(row => row.markerType === 'models').map(row => row.markerId));
        const designMembers = groups.flatMap(group => group.entityIds.map(entityId => ({ projectId, groupId: group.id, entityId })));
        const modelMembers = groups.flatMap(group => group.markerIds.map(markerId => ({ projectId, groupId: group.id, markerId })));
        if (designMembers.some(row => !entities.has(row.entityId)) || modelMembers.some(row => !models.has(row.markerId))) {
          throw new ProjectArchitectureError('A group member is missing from the Project.');
        }
        await tx.delete(threedGroups).where(eq(threedGroups.projectId, projectId));
        if (groups.length) await tx.insert(threedGroups).values(groups.map(({ id, name }) => ({ projectId, id, name })));
        if (designMembers.length) await tx.insert(threedGroupDesignMembers).values(designMembers);
        if (modelMembers.length) await tx.insert(threedGroupModelMembers).values(modelMembers);
      }
      const [savedProject] = await tx.update(project).set({
        config: sql`coalesce(${project.config}, '{}'::jsonb) || ${JSON.stringify({
          ...measurementPatch,
          threeDViewState: viewState,
          ...(architecture ? { threeDArchitecture: architecture } : {}),
          ...(estimate ? { threeDEstimate: estimate } : {}),
        })}::jsonb`,
        updatedAt: new Date(),
      }).where(and(eq(project.id, projectId), eq(project.userId, userId))).returning({ config: project.config });
      if (!savedProject) throw new Error('Project disappeared during Save');
      // JSONB may reorder object keys, including dynamic section IDs.
      const workspaceJSON = (value: unknown) => JSON.stringify(value, (_key, item) =>
        item && typeof item === 'object' && !Array.isArray(item)
          ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
      let savedViewState;
      try { savedViewState = parseThreeDProjectViewState((savedProject.config as Record<string, unknown>)?.threeDViewState); }
      catch { throw new Error('Project workspace write was not confirmed'); }
      if (workspaceJSON(savedViewState) !== workspaceJSON(viewState)) throw new Error('Project workspace write was not confirmed');
      if (measurementPatch.measurementUnits && (savedProject.config as Record<string, unknown>)?.measurementUnits !== measurementPatch.measurementUnits) throw new Error('Project measurement preference write was not confirmed');
      const savedArchitecture = architecture ? parseProjectArchitecture((savedProject.config as Record<string, unknown>)?.threeDArchitecture) : undefined;
      if (architecture && JSON.stringify(savedArchitecture) !== JSON.stringify(architecture)) throw new Error('Project architecture write was not confirmed');
      const savedEstimate = estimate ? parseEstimate((savedProject.config as Record<string, unknown>).threeDEstimate) : undefined;
      if (estimate && JSON.stringify(savedEstimate) !== JSON.stringify(estimate)) throw new Error('Project estimate write was not confirmed');
      // Derived Designs record participates in the same commit/rollback as config and markers.
      try { await saveProjectDesignProjection(tx, userId, projectId); }
      catch {
        const guidance: Record<number, string> = {
          6: 'Sloped walls require the Designs version-6 database constraint update.',
          7: 'Polygonal Roof Cutouts require the Designs version-7 database constraint update.',
          8: 'Wall Cutouts require the Designs version-8 database constraint update.',
          9: 'Named objects require the Designs version-9 database constraint update.',
          10: 'Door operations require the Designs version-10 database constraint update.',
          11: 'Object appearance requires the Designs version-11 database constraint update.',
          12: 'For outdoor surfaces, verify that the Designs version-12 database constraint update is installed.',
          13: 'For Stairs, verify that the Designs version-13 database constraint update is installed.',
          14: 'Saved Door hinge settings require the Designs version-14 database constraint update.',
          15: 'Saved stair outlines require the Designs version-15 database constraint update.',
          18: 'Deck post heights require the Designs version-18 database constraint update.',
          17: 'Railings require the Designs version-17 database constraint update.',
          16: 'Saved Door and Window outlines require the Designs version-16 database constraint update.',
        };
        const hint = architecture && guidance[architecture.document.version];
        throw new ProjectDesignProjectionError([
          'Design synchronization failed. No Project changes were saved. Keep your draft and retry; if this continues, check Designs storage availability.',
          hint,
        ].filter(Boolean).join(' '));
      }
      const versionId = savedArchitecture && savedTerrain !== undefined && requestBody.expectedConfiguration
        ? await recordProjectVersion(tx, userId, projectId, {
          metersPerSceneUnit: Number(locked.metersPerSceneUnit),
          architecture: savedArchitecture,
          viewState: savedViewState,
          rows: savedRows,
          terrain: parseTerrainPlacement(savedTerrain),
          groups,
          estimate: (savedProject.config as Record<string, unknown>).threeDEstimate,
        })
        : undefined;
      return {
        versionId,
        markers: savedRows,
        architecture: savedArchitecture,
        estimate: savedEstimate,
        terrain: savedTerrain,
      };
    });

    return NextResponse.json({
      success: true,
      data: {
        projectId,
        ...(saved.versionId && { versionId: saved.versionId }),
        ...(groups ? { groups } : {}),
        ...(saved.architecture ? { architecture: saved.architecture } : {}),
        ...(saved.estimate ? { estimate: saved.estimate } : {}),
        markerCount: saved.markers.length,
        markers: saved.markers,
        ...(saved.terrain !== undefined ? { terrain: saved.terrain } : {}),
        savedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    if (error instanceof TerrainInputError) return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    if (error instanceof MeasurementUnitsError) return NextResponse.json({success:false,error:error.message},{status:400});
    if (error instanceof ProjectModelTransformLockedError) return NextResponse.json({ success: false, error: error.message }, { status: 409 });
    if (error instanceof ProjectConfigurationConflict) return NextResponse.json({ success: false, error: error.message }, { status: 409 });
    if (error instanceof ProjectConfigurationError) return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    if (error instanceof ProjectDesignProjectionError) return NextResponse.json({ success: false, error: error.message }, { status: 503 });
    if (error instanceof CharacterPhysicsInputError) return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    if (error instanceof ProjectArchitectureError || error instanceof EstimateError) return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    if (error instanceof ProjectPlantingPlacementInputError) return NextResponse.json({success:false,error:error.message},{status:400});
    if (error instanceof ProjectMarkerSnapshotError || error instanceof ProjectViewStateError) {
      return NextResponse.json(
        {
          success: false,
          code: error instanceof ProjectMarkerSnapshotError ? error.code : 'invalid_view_state',
          error: error instanceof ProjectViewStateError
            ? 'Invalid ThreeD Project view state'
            : error instanceof ProjectMarkerSnapshotError && error.code === 'overlapping_characters'
              ? 'Characters are too close to reload safely. Move them apart, then save again.'
              : error instanceof ProjectMarkerSnapshotError && error.detail
                ? `Invalid ThreeD Project marker snapshot. ${error.detail}`
                : 'Invalid ThreeD Project marker snapshot',
        },
        {
          status: error instanceof ProjectMarkerSnapshotError && error.code === 'too_many_markers'
            ? 413
            : 400,
        },
      );
    }
    console.error('Failed to save ThreeD Project marker snapshot', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
    return NextResponse.json(
      { success: false, error: 'Failed to save ThreeD Project marker snapshot' },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await readJsonBody(request);
    if (
      typeof body === 'object'
      && body !== null
      && !Array.isArray(body)
      && (body as Record<string, unknown>).markerType === 'beds'
    ) {
      const input = parseCreateProjectBedPlacement(body);
      const userId = session.user.id;
      const ownedProject = await requireOwnedProject(userId, input.projectId);
      if (!ownedProject) {
        return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
      }
      const assignment = await requireActiveThreeDAssignment(userId, input.projectId, input.threedId);
      if (!assignment) {
        return NextResponse.json(
          { success: false, error: 'Active ThreeD Project assignment not found' },
          { status: 404 },
        );
      }
      const geographic = getMarkerGeographicValues({
        x: input.positionX,
        y: input.positionY,
        z: input.positionZ,
      }, ownedProject);

      await ensureTableSequence('threed_beds');
      const created = await db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`project-threed-markers:${input.projectId}`}))`,
        );
        const [bed] = await tx.insert(threedBeds).values({
          userId,
          bedId: `BED-${crypto.randomUUID()}`,
          name: input.name,
          shape: input.shape,
          widthFeet: input.widthFeet.toFixed(2),
          lengthFeet: input.lengthFeet.toFixed(2),
          squareFeet: (input.widthFeet * input.lengthFeet).toFixed(2),
          heightFeet: input.heightFeet.toFixed(2),
          positionX: input.positionX.toFixed(2),
          positionY: input.positionY.toFixed(2),
          positionZ: input.positionZ.toFixed(2),
          rotation: input.rotation.toFixed(2),
          scale: input.scale.toFixed(2),
          isActive: true,
          status: 'active',
          color: input.color,
        }).returning();

        await tx.insert(projectAssets).values({
          userId,
          projectId: input.projectId,
          moduleId: input.threedId,
          moduleType: 'threed',
          assetType: 'threed_beds',
          assetId: bed.id,
          config: {},
          isActive: true,
        });

        const [marker] = await tx.insert(projectThreedMarkers).values({
          userId,
          projectId: input.projectId,
          threedId: input.threedId,
          markerType: 'beds',
          sourceAssetId: bed.id,
          markerId: `beds-${bed.id}`,
          name: bed.name,
          positionX: input.positionX.toFixed(3),
          positionY: input.positionY.toFixed(3),
          positionZ: input.positionZ.toFixed(3),
          ...geographic,
          positionSource: 'asset',
          color: input.color,
          icon: '🧑‍🌾',
          label: bed.name,
          isVisible: true,
          isActive: true,
          data: bed,
          metadata: {
            source: 'project-marker',
            placementKind: 'dashboard-created',
          },
        }).returning();

        return { bed, marker };
      });

      return NextResponse.json({ success: true, data: created }, { status: 201 });
    }

    if (
      typeof body === 'object'
      && body !== null
      && !Array.isArray(body)
      && (body as Record<string, unknown>).markerType === 'farmbots'
    ) {
      const input = parseCreateProjectFarmBotPlacement(body);
      const userId = session.user.id;
      const ownedProject = await requireOwnedProject(userId, input.projectId);
      if (!ownedProject) {
        return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
      }
      const assignment = await requireActiveThreeDAssignment(userId, input.projectId, input.threedId);
      if (!assignment) {
        return NextResponse.json(
          { success: false, error: 'Active ThreeD Project assignment not found' },
          { status: 404 },
        );
      }
      const geographic = getMarkerGeographicValues({
        x: input.positionX,
        y: input.positionY,
        z: input.positionZ,
      }, ownedProject);
      const [farmbot] = await db.select().from(threedFarmbots).where(and(
        eq(threedFarmbots.id, input.farmbotId),
        eq(threedFarmbots.userId, userId),
        eq(threedFarmbots.isActive, true),
      )).limit(1);
      if (!farmbot) {
        return NextResponse.json(
          { success: false, error: 'FarmBot is not available for Project placement' },
          { status: 404 },
        );
      }

      const markerId = `farmbots-${farmbot.id}`;
      const safeFarmBot = sanitizeFarmBotRecord(farmbot);
      const created = await db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`project-threed-farmbots:${input.projectId}`}))`,
        );
        const [existingMarker] = await tx.select({ id: projectThreedMarkers.id })
          .from(projectThreedMarkers)
          .where(and(
            eq(projectThreedMarkers.projectId, input.projectId),
            eq(projectThreedMarkers.userId, userId),
            eq(projectThreedMarkers.markerId, markerId),
          ))
          .limit(1);
        if (existingMarker) {
          throw new ProjectFarmBotPlacementInputError(
            'FarmBot is already placed in this ThreeD Project',
          );
        }

        const [existingAssignment] = await tx.select({ id: projectAssets.id })
          .from(projectAssets)
          .where(and(
            eq(projectAssets.projectId, input.projectId),
            eq(projectAssets.moduleId, input.threedId),
            eq(projectAssets.assetType, 'threed_farmbots'),
            eq(projectAssets.assetId, farmbot.id),
          ))
          .limit(1);
        if (existingAssignment) {
          await tx.update(projectAssets).set({
            userId,
            moduleType: 'threed',
            isActive: true,
            updatedAt: new Date(),
          }).where(eq(projectAssets.id, existingAssignment.id));
        } else {
          await tx.insert(projectAssets).values({
            userId,
            projectId: input.projectId,
            moduleId: input.threedId,
            moduleType: 'threed',
            assetType: 'threed_farmbots',
            assetId: farmbot.id,
            config: {},
            isActive: true,
          });
        }

        const markerData = {
          ...safeFarmBot,
          widthFeet: input.widthFeet,
          lengthFeet: input.lengthFeet,
          heightFeet: input.heightFeet,
          scale: input.scale,
          color: input.color,
          positionX: input.positionX,
          positionY: input.positionY,
          positionZ: input.positionZ,
          rotation: input.rotation,
        };
        const [marker] = await tx.insert(projectThreedMarkers).values({
          userId,
          projectId: input.projectId,
          threedId: input.threedId,
          markerType: 'farmbots',
          sourceAssetId: farmbot.id,
          markerId,
          name: farmbot.name,
          positionX: input.positionX.toFixed(3),
          positionY: input.positionY.toFixed(3),
          positionZ: input.positionZ.toFixed(3),
          ...geographic,
          positionSource: 'asset',
          color: input.color,
          icon: '🤖',
          label: farmbot.name,
          isVisible: true,
          isActive: true,
          data: markerData,
          metadata: {
            source: 'project-marker',
            placementKind: 'farmbot-library',
          },
        }).returning();
        return { farmbot: safeFarmBot, marker };
      });

      return NextResponse.json({ success: true, data: created }, { status: 201 });
    }

    if (
      typeof body === 'object'
      && body !== null
      && !Array.isArray(body)
      && (body as Record<string, unknown>).markerType === 'plantings'
    ) {
      const input = parseCreateProjectPlantingPlacement(body);
      const userId = session.user.id;
      const ownedProject = await requireOwnedProject(userId, input.projectId);
      if (!ownedProject) {
        return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
      }
      const assignment = await requireActiveThreeDAssignment(userId, input.projectId, input.threedId);
      if (!assignment) {
        return NextResponse.json(
          { success: false, error: 'Active ThreeD Project assignment not found' },
          { status: 404 },
        );
      }
      const plant = await readOwnedActivePlant(userId, input.plantId);
      if (!plant) {
        return NextResponse.json({ success: false, error: 'Plant not found' }, { status: 404 });
      }
      const assignedBed = input.bedId
        ? await requireAssignedBed(userId, input.projectId, input.threedId, input.bedId)
        : null;
      if (input.bedId && !assignedBed) {
        return NextResponse.json(
          { success: false, error: 'Assigned Project Bed not found' },
          { status: 404 },
        );
      }

      const model = plant.modelId
        ? (await db.select(modelSelection()).from(threedModels)
            .where(and(eq(threedModels.id, plant.modelId), eq(threedModels.isActive, true)))
            .limit(1))[0] ?? null
        : null;

      await ensureTableSequence('threed_plantings');
      const created = await db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`project-threed-markers:${input.projectId}`}))`,
        );
        if (input.expectedModelId !== undefined) {
          const [assignment] = await tx.select({ id: threedPlants.id }).from(threedPlants)
            .innerJoin(threedModels, eq(threedPlants.modelId, threedModels.id))
            .where(and(
              eq(threedPlants.id, input.plantId),
              eq(threedPlants.userId, userId),
              eq(threedPlants.isActive, true),
              eq(threedPlants.status, 'active'),
              eq(threedModels.id, input.expectedModelId),
              eq(threedModels.isActive, true),
            )).limit(1).for('share');
          if (!assignment || model?.id !== input.expectedModelId) {
            throw new ProjectPlantingPlacementInputError('Plant assignment changed. Reopen placement from the Model.');
          }
        }
        if (input.bedId && input.quantity > 1 && input.spacingInches === 0) {
          throw new ProjectPlantingPlacementInputError('Assigned Plantings need positive spacing.');
        }
        const offsets = calculateProjectPlantingVisualPositions(
          input.quantity,
          input.bedId ? input.spacingInches ?? 12 : input.spacingInches,
        );
        let positions = offsets.map((offset) => ({
          x: input.positionX + offset.x,
          y: input.positionY,
          z: input.positionZ + offset.z,
        }));
        if (input.bedId) {
          const bed = await readAssignedBedGeometry(tx, userId, input.projectId, input.threedId, input.bedId);
          const anchor = bedLocalPoint(bed, {x:input.positionX,y:input.positionY,z:input.positionZ});
          positions = constrainAssignedPlantings(bed, offsets.map(offset=>bedWorldPoint(bed,{x:anchor.x+offset.x,z:anchor.z+offset.z})));
        }
        const plantings = [];
        const markers = [];
        for (const position of positions) {
          const positionX = position.x;
          const positionY = position.y;
          const positionZ = position.z;
          const geographic = getMarkerGeographicValues(position, ownedProject);
          const [planting] = await tx.insert(threedPlantings).values({
            userId,
            plantingId: `PLANTING-${crypto.randomUUID()}`,
            plantId: input.plantId,
            bedId: input.bedId,
            customModelId: null,
            modelScale: input.modelScale.toFixed(2),
            modelOffset: { x: 0, y: 0, z: 0 },
            quantity: 1,
            spacingInches: input.spacingInches,
            positionX: positionX.toFixed(2),
            positionY: positionY.toFixed(2),
            positionZ: positionZ.toFixed(2),
            plantedDate: new Date().toISOString(),
            isActive: true,
            status: 'planted',
            growthStage: 'seed',
            health: 'good',
          }).returning();

          await tx.insert(projectAssets).values({
            userId,
            projectId: input.projectId,
            moduleId: input.threedId,
            moduleType: 'threed',
            assetType: 'threed_plantings',
            assetId: planting.id,
            config: {},
            isActive: true,
          });

          const markerData = {
            ...planting,
            quantity: 1,
            plantName: plant.commonName,
            commonName: plant.commonName,
            scientificName: plant.scientificName,
            plant,
            model,
          };
          const [marker] = await tx.insert(projectThreedMarkers).values({
            userId,
            projectId: input.projectId,
            threedId: input.threedId,
            markerType: 'plantings',
            sourceAssetId: planting.id,
            markerId: `plantings-${planting.id}`,
            name: plant.commonName,
            positionX: positionX.toFixed(3),
            positionY: positionY.toFixed(3),
            positionZ: positionZ.toFixed(3),
            ...geographic,
            positionSource: 'asset',
            color: '#22c55e',
            icon: '🌱',
            label: plant.commonName,
            isVisible: true,
            isActive: true,
            data: markerData,
            metadata: { source: 'project-marker' },
          }).returning();
          plantings.push(planting);
          markers.push(marker);
        }
        return { plantings, markers };
      });

      return NextResponse.json({ success: true, data: created }, { status: 201 });
    }

    if (
      typeof body === 'object'
      && body !== null
      && !Array.isArray(body)
      && (body as Record<string, unknown>).markerType === 'characters'
    ) {
      const input = parseCreateProjectCharacterPlacement(body);
      const userId = session.user.id;
      const ownedProject = await requireOwnedProject(userId, input.projectId);
      if (!ownedProject) {
        return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
      }
      const assignment = await requireActiveThreeDAssignment(userId, input.projectId, input.threedId);
      if (!assignment) {
        return NextResponse.json(
          { success: false, error: 'Active ThreeD Project assignment not found' },
          { status: 404 },
        );
      }
      const geographic = getMarkerGeographicValues({
        x: input.positionX,
        y: input.positionY,
        z: input.positionZ,
      }, ownedProject);
      const eligible = await readEligibleCharacter(userId, input.characterId);
      if (!eligible) {
        return NextResponse.json(
          { success: false, error: 'Character is not eligible for Character Library placement' },
          { status: 404 },
        );
      }

      const positionX = input.positionX.toFixed(3);
      const positionY = input.positionY.toFixed(3);
      const positionZ = input.positionZ.toFixed(3);
      const markerId = `characters-${eligible.character.id}`;
      const characterPhysics = 'characterPhysics' in body
        ? parseCharacterPhysicsSettings(body.characterPhysics, Number(ownedProject.metersPerSceneUnit))
        : undefined;
      const created = await db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`project-threed-characters:${input.projectId}`}))`,
        );
        const [copy] = input.copyFromMarkerId === undefined ? [] :
          await tx.select({ marker: projectThreedMarkers }).from(projectThreedMarkers)
            .innerJoin(threedDuplicateReceipts, and(
              eq(threedDuplicateReceipts.userId, userId),
              eq(threedDuplicateReceipts.kind, 'character'),
              eq(threedDuplicateReceipts.sourceId, projectThreedMarkers.sourceAssetId),
              eq(threedDuplicateReceipts.destinationId, input.characterId),
            )).where(and(
              eq(projectThreedMarkers.id, input.copyFromMarkerId),
              eq(projectThreedMarkers.projectId, input.projectId),
              eq(projectThreedMarkers.userId, userId),
              eq(projectThreedMarkers.markerType, 'characters'),
            )).limit(1);
        if (input.copyFromMarkerId !== undefined && !copy) return null;
        const source = copy?.marker;
        const {
          id: _sourceId, projectMarkerId: _projectMarkerId, instanceId: _instanceId,
          markerId: _markerId, placementRevision: _placementRevision,
          latitude: _latitude, longitude: _longitude, altitude: _altitude,
          ...sourceData
        } = (source?.data ?? {}) as Record<string, unknown>;
        const {
          characterPhysics: savedPhysics, savedAt: _savedAt, positionSource: _positionSource, ...sourceMetadata
        } = (source?.metadata ?? {}) as Record<string, unknown>;
        const physics = source
          ? characterPhysicsForCopy(savedPhysics, Number(ownedProject.metersPerSceneUnit))
          : characterPhysics;
        const [existingMarker] = await tx.select({ id: projectThreedMarkers.id })
          .from(projectThreedMarkers)
          .where(and(
            eq(projectThreedMarkers.projectId, input.projectId),
            eq(projectThreedMarkers.userId, userId),
            eq(projectThreedMarkers.markerId, markerId),
          ))
          .limit(1);
        if (existingMarker) {
          throw new ProjectCharacterPlacementInputError(
            'Character is already placed in this ThreeD Project',
          );
        }
        if (eligible.libraryAccess.runtime === 'ecctrl') {
          const [occupiedSpawn] = await tx.select({ markerId: projectThreedMarkers.markerId })
            .from(projectThreedMarkers)
            .where(and(
              eq(projectThreedMarkers.projectId, input.projectId),
              eq(projectThreedMarkers.userId, userId),
              eq(projectThreedMarkers.markerType, 'characters'),
              eq(projectThreedMarkers.isActive, true),
              sql`${projectThreedMarkers.data}->>'isMovable' = 'true'`,
              sql`power(${projectThreedMarkers.positionX} - ${positionX}::numeric, 2) + power(${projectThreedMarkers.positionZ} - ${positionZ}::numeric, 2) < ${CHARACTER_SPAWN_CLEARANCE ** 2}`,
              sql`abs(${projectThreedMarkers.positionY} - ${positionY}::numeric) < 3`,
            ))
            .limit(1);
          if (occupiedSpawn) {
            throw new ProjectCharacterPlacementInputError(
              `Character spawn is already occupied by ${occupiedSpawn.markerId}`,
            );
          }
        }

        const [existingAssignment] = await tx.select({ id: projectAssets.id })
          .from(projectAssets)
          .where(and(
            eq(projectAssets.projectId, input.projectId),
            eq(projectAssets.moduleId, input.threedId),
            eq(projectAssets.assetType, 'threed_characters'),
            eq(projectAssets.assetId, eligible.character.id),
          ))
          .limit(1);
        if (existingAssignment) {
          await tx.update(projectAssets).set({
            userId,
            moduleType: 'threed',
            isActive: true,
            updatedAt: new Date(),
          }).where(eq(projectAssets.id, existingAssignment.id));
        } else {
          await tx.insert(projectAssets).values({
            userId,
            projectId: input.projectId,
            moduleId: input.threedId,
            moduleType: 'threed',
            assetType: 'threed_characters',
            assetId: eligible.character.id,
            config: {},
            isActive: true,
          });
        }

        const markerData = {
          ...eligible.character,
          ...sourceData,
          id: eligible.character.id,
          characterId: eligible.character.characterId,
          name: eligible.character.name,
          modelId: eligible.character.modelId,
          isMovable: eligible.character.isMovable,
          model: eligible.model,
          positionX: input.positionX,
          positionY: input.positionY,
          positionZ: input.positionZ,
          rotation: source ? (sourceData.rotation ?? 0) : input.rotation,
          scaleMultiplier: source ? (sourceData.scaleMultiplier ?? 1) : input.scaleMultiplier,
        };
        const [marker] = await tx.insert(projectThreedMarkers).values({
          userId,
          projectId: input.projectId,
          threedId: input.threedId,
          markerType: 'characters',
          sourceAssetId: eligible.character.id,
          markerId,
          name: eligible.character.name,
          positionX,
          positionY,
          positionZ,
          ...geographic,
          positionSource: 'asset',
          color: source?.color ?? '#8b5cf6',
          icon: source?.icon ?? '🧚',
          label: source && source.label !== source.name ? source.label : eligible.character.name,
          isVisible: source?.isVisible ?? true,
          isActive: source?.isActive ?? true,
          data: markerData,
          metadata: {
            ...sourceMetadata,
            source: 'project-marker',
            placementKind: 'character-library',
            characterRuntime: eligible.libraryAccess.runtime,
            ...(physics === undefined ? {} : { characterPhysics: physics }),
          },
        }).returning();
        return {
          character: eligible.character,
          marker,
          libraryAccess: eligible.libraryAccess,
        };
      });

      if (!created) return NextResponse.json({ success: false, error: 'Source Character placement not found' }, { status: 404 });
      return NextResponse.json({ success: true, data: created }, { status: 201 });
    }

    const input = parseCreateProjectModelInstance(body);
    const userId = session.user.id;
    const ownerProject = await retryDisconnectedRead(() => requireOwnedProject(userId, input.projectId));
    const [sharedProject] = ownerProject ? [] : await db.select({ owner: project.userId }).from(project)
      .where(and(eq(project.id, input.projectId), hasProjectGrant(userId))).limit(1);
    const projectOwner = sharedProject?.owner ?? userId;
    const shared = projectOwner !== userId;
    if (shared && (request.headers.get('origin') !== new URL(request.url).origin ||
        input.copyFromMarkerId !== undefined || input.placementRole === 'environment')) {
      return NextResponse.json({ success: false, error: 'Shared Projects support new object placements only.' }, { status: 403 });
    }
    const ownedProject = ownerProject ?? (shared ? await retryDisconnectedRead(() => requireOwnedProject(projectOwner, input.projectId)) : null);
    if (!ownedProject) {
      return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
    }
    const assignment = await retryDisconnectedRead(() => requireActiveThreeDAssignment(projectOwner, input.projectId, input.threedId));
    if (!assignment) {
      return NextResponse.json({ success: false, error: 'Active ThreeD Project assignment not found' }, { status: 404 });
    }
    const geographic = getMarkerGeographicValues({
      x: input.positionX,
      y: input.positionY,
      z: input.positionZ,
    }, ownedProject);
    const model = await retryDisconnectedRead(() => readEligibleModel(projectOwner, input.modelId));
    if (!model) {
      return NextResponse.json(
        { success: false, error: 'Model is not eligible for direct Scene placement' },
        { status: 404 },
      );
    }

    const marker = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`project-threed-markers:${input.projectId}`}))`,
      );
      const [copySource] = input.copyFromMarkerId === undefined ? [] :
        await tx.select().from(projectThreedMarkers).where(and(
          eq(projectThreedMarkers.id, input.copyFromMarkerId),
          eq(projectThreedMarkers.projectId, input.projectId),
          eq(projectThreedMarkers.userId, userId),
          eq(projectThreedMarkers.threedId, input.threedId),
          eq(projectThreedMarkers.markerType, 'models'),
          eq(projectThreedMarkers.sourceAssetId, input.modelId),
        )).limit(1).for('share');
      if (input.copyFromMarkerId !== undefined && !copySource) return null;
      const copySettings = copySource ? readProjectModelCopySettings(copySource) : null;

      if (shared) {
        const [existing] = await tx.select({ id: projectAssets.id }).from(projectAssets)
          .innerJoin(project, eq(project.id, projectAssets.projectId))
          .where(and(eq(project.id, input.projectId), eq(project.userId, projectOwner),
            eq(projectAssets.userId, projectOwner), eq(projectAssets.moduleType, 'threed'),
            eq(projectAssets.moduleId, input.threedId), eq(projectAssets.assetType, 'threed_models'),
            eq(projectAssets.assetId, input.modelId), eq(projectAssets.isActive, true),
            hasProjectGrant(userId))).limit(1).for('share');
        if (!existing) return null;
      } else await tx.insert(projectAssets).values({
          userId,
          projectId: input.projectId,
          moduleId: input.threedId,
          moduleType: 'threed',
          assetType: 'threed_models',
          assetId: input.modelId,
          config: {},
          isActive: true,
        }).onConflictDoUpdate({
          target: [
            projectAssets.projectId,
            projectAssets.moduleId,
            projectAssets.assetType,
            projectAssets.assetId,
          ],
          targetWhere: sql`"is_active" = true`,
          set: {
            userId,
            moduleType: 'threed',
            isActive: true,
            updatedAt: new Date(),
          },
        });

      const markerId = `models-${crypto.randomUUID()}`;
      const instanceName = input.instanceName || model.modelName;
      const [created] = await tx.insert(projectThreedMarkers).values({
        userId,
        projectId: input.projectId,
        threedId: input.threedId,
        markerType: 'models',
        sourceAssetId: input.modelId,
        markerId,
        name: instanceName,
        positionX: input.positionX.toFixed(3),
        positionY: input.positionY.toFixed(3),
        positionZ: input.positionZ.toFixed(3),
        ...geographic,
        positionSource: 'asset',
        color: copySource?.color ?? '#06b6d4',
        icon: copySource?.icon ?? '🧊',
        label: copySource && copySource.label !== copySource.name ? copySource.label : instanceName,
        isVisible: copySource?.isVisible ?? input.isVisible,
        isActive: copySource?.isActive ?? input.isActive,
        data: {
          modelId: input.modelId,
          ...(copySettings ? copySettings.data : {
            rotationX: input.rotationX,
            rotationYInstance: input.rotationY,
            rotationZ: input.rotationZ,
            scaleMultiplier: input.scaleMultiplier,
          }),
        },
        metadata: {
          ...(shared ? {} : copySettings?.metadata ?? input.metadata),
          source: 'project-marker',
          placementRole: copySettings?.placementRole ?? input.placementRole,
        },
      }).returning();
      return created;
    });

    if (!marker) return NextResponse.json({ success: false, error: shared ? 'Choose a model already assigned to this Project.' : 'Source Model placement not found' }, { status: 404 });
    return NextResponse.json({ success: true, data: marker }, { status: 201 });
  } catch (error) {
    if (
      error instanceof ProjectModelInstanceInputError
      || error instanceof CharacterPhysicsInputError
      || error instanceof ProjectBedPlacementInputError
      || error instanceof ProjectPlantingPlacementInputError
      || error instanceof ProjectCharacterPlacementInputError
      || error instanceof ProjectFarmBotPlacementInputError
    ) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }
    console.error('Failed to create Project ThreeD marker', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
      ...getSafeDatabaseError(error),
      connection: databaseConnectionDiagnostic(error),
    });
    return NextResponse.json(
      { success: false, error: 'Failed to create Project ThreeD marker' },
      { status: 500 },
    );
  }
}

type MarkerTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function readCurrentMarkerModel(tx: MarkerTransaction, ownerId: string, modelId: number | null | undefined) {
  if (!modelId) return undefined;
  const [model] = await tx.select(modelSelection()).from(threedModels).where(and(
    eq(threedModels.id, modelId),
    or(eq(threedModels.userId, ownerId), and(eq(threedModels.isPublic, true), eq(threedModels.isLibraryItem, true))),
  )).limit(1);
  if (!model) return undefined;
  const files = model.userId ? await tx.select().from(threedModelFiles).where(and(
    eq(threedModelFiles.modelId, model.id), eq(threedModelFiles.userId, model.userId),
  )) : [];
  return { ...model, files: files.filter((file) => Boolean(file.filePath)) };
}

async function updateProjectMarker(request: NextRequest, id: number) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const actorId = session.user.id;

  try {
    const body = await readJsonBody(request);
    let ownerId = actorId;
    let marker = await readOwnedProjectMarker(actorId, id);
    const fields = body && typeof body === 'object' && !Array.isArray(body) ? Object.keys(body) : [];
    const characterPlacement = fields.length > 0 && 'markerType' in (body as object) &&
      (body as { markerType?: unknown }).markerType === 'characters' &&
      fields.every(key => ['markerType', 'positionX', 'positionY', 'positionZ', 'rotation', 'scaleMultiplier'].includes(key));
    const modelPlacement = fields.length > 0 &&
      fields.every(key => ['positionX', 'positionY', 'positionZ', 'rotationX', 'rotationY', 'rotationZ', 'scaleMultiplier'].includes(key));
    if (!marker && (modelPlacement || characterPlacement)) {
      if (request.headers.get('origin') !== new URL(request.url).origin) {
        return NextResponse.json({ success: false, error: 'Invalid request origin.' }, { status: 403 });
      }
      const [shared] = await db.select({ marker: projectThreedMarkers, owner: project.userId })
        .from(projectThreedMarkers).innerJoin(project, eq(project.id, projectThreedMarkers.projectId))
        .where(and(eq(projectThreedMarkers.id, id), characterPlacement
          ? and(eq(projectThreedMarkers.markerType, 'characters'), eq(projectThreedMarkers.userId, project.userId), hasProjectGrant(actorId, true))
          : canManageProjectModelPlacement(actorId))).limit(1);
      if (shared?.owner) {
        ownerId = shared.owner;
        marker = shared.marker;
      }
    }
    if (!marker) {
      return NextResponse.json({ success: false, error: 'Project marker not found' }, { status: 404 });
    }
    const ownedProject = await requireOwnedProject(ownerId, marker.projectId);
    if (!ownedProject) {
      return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
    }
    const currentData: Record<string, unknown> = marker.data && typeof marker.data === 'object' && !Array.isArray(marker.data) ? marker.data as Record<string, unknown> : {};

    if (
      body
      && typeof body === 'object'
      && !Array.isArray(body)
      && (body as Record<string, unknown>).operation === 'update-physics-sensors'
    ) {
      if (!['models', 'beds', 'plantings', 'farmbots'].includes(marker.markerType)) {
        return NextResponse.json({ success: false, error: 'This marker type cannot own Physics Sensors' }, { status: 400 });
      }
      const rawSensors = (body as Record<string, unknown>).physicsSensorCuboids;
      const validation = validatePhysicsSensorCuboids(rawSensors);
      if (!validation.success) {
        return NextResponse.json({ success: false, error: validation.error }, { status: 400 });
      }
      const sensors = validation.sensors;
      return await db.transaction(async tx => {
        const [lockedProject] = await tx.select({ metadata: project.metadata }).from(project)
          .where(and(eq(project.id, marker.projectId), eq(project.userId, ownerId))).for('update');
        if (!lockedProject) return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
        const groups = readSensorGroups((lockedProject.metadata as any)?.physicsSensorGroups ?? []);
        const groupIds = new Set([IMPORTED_SENSOR_GROUP.id, ...groups.map(group => group.id)]);
        if (sensors.some(sensor => sensor.groupId && !groupIds.has(sensor.groupId))) {
          return NextResponse.json({ success: false, error: 'Sensor Group does not belong to this Project. Choose an available group.' }, { status: 400 });
        }
        const [lockedMarker] = await tx.select({ metadata: projectThreedMarkers.metadata }).from(projectThreedMarkers)
          .where(and(eq(projectThreedMarkers.id, id), eq(projectThreedMarkers.userId, ownerId), eq(projectThreedMarkers.projectId, marker.projectId))).for('update');
        if (!lockedMarker) return NextResponse.json({ success: false, error: 'Marker not found' }, { status: 404 });
        const currentMetadata = lockedMarker.metadata && typeof lockedMarker.metadata === 'object' && !Array.isArray(lockedMarker.metadata)
          ? lockedMarker.metadata as Record<string, unknown>
          : {};
        const retainedMetadata = removeLegacyAttachedSensors(currentMetadata);
        const [updated] = await tx.update(projectThreedMarkers).set({
          metadata: {
            ...retainedMetadata,
            physicsSensorCuboids: sensors,
            source: 'project-marker',
          },
          updatedAt: new Date(),
        }).where(and(
          eq(projectThreedMarkers.id, id),
          eq(projectThreedMarkers.userId, ownerId),
        )).returning();
        return NextResponse.json({ success: true, data: updated });
      });
    }

    if (marker.markerType === 'characters') {
      const updateBody = typeof body === 'object' && body !== null && !Array.isArray(body)
        ? body as Record<string, unknown>
        : {};
      const update = parseUpdateProjectCharacterPlacement({
        ...updateBody,
        rotation: updateBody.rotation ?? (currentData as Record<string, unknown>).rotation ?? 0,
        scaleMultiplier: updateBody.scaleMultiplier
          ?? (currentData as Record<string, unknown>).scaleMultiplier
          ?? 1,
      });
      const positionX = update.positionX.toFixed(3);
      const positionY = update.positionY.toFixed(3);
      const positionZ = update.positionZ.toFixed(3);
      const geographic = getMarkerGeographicValues({
        x: update.positionX,
        y: update.positionY,
        z: update.positionZ,
      }, ownedProject);
      const updated = await db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`project-threed-characters:${marker.projectId}`}))`,
        );
        if (ownerId !== actorId) {
          const [allowed] = await tx.select({ id: project.id }).from(project)
            .where(and(eq(project.id, marker.projectId), eq(project.userId, ownerId), hasProjectGrant(actorId, true))).limit(1);
          if (!allowed) throw new ProjectCharacterPlacementInputError('Character placement access changed. Reload the Project.');
        }
        const occupiedSpawns = await tx.select({
          id: projectThreedMarkers.id,
          markerId: projectThreedMarkers.markerId,
        }).from(projectThreedMarkers).where(and(
          eq(projectThreedMarkers.projectId, marker.projectId),
          eq(projectThreedMarkers.userId, ownerId),
          eq(projectThreedMarkers.markerType, 'characters'),
          eq(projectThreedMarkers.isActive, true),
          sql`${projectThreedMarkers.data}->>'isMovable' = 'true'`,
          sql`power(${projectThreedMarkers.positionX} - ${positionX}::numeric, 2) + power(${projectThreedMarkers.positionZ} - ${positionZ}::numeric, 2) < 0.25`,
          sql`abs(${projectThreedMarkers.positionY} - ${positionY}::numeric) < 3`,
        ));
        const occupiedSpawn = occupiedSpawns.find((candidate) => candidate.id !== id);
        if (currentData.isMovable === true && occupiedSpawn) {
          throw new ProjectCharacterPlacementInputError(
            `Character spawn is already occupied by ${occupiedSpawn.markerId}`,
          );
        }
        // Position edits must not restore asset URLs from the stored marker JSON.
        // Read through the owned Character's current Model relationship instead.
        const [source] = await tx.select({ model: modelSelection() })
          .from(threedCharacters)
          .leftJoin(threedModels, and(
            eq(threedModels.id, threedCharacters.modelId),
            or(
              eq(threedModels.userId, ownerId),
              and(eq(threedModels.isPublic, true), eq(threedModels.isLibraryItem, true)),
            ),
          ))
          .where(and(
            eq(threedCharacters.id, marker.sourceAssetId),
            eq(threedCharacters.userId, ownerId),
          )).limit(1);
        const model = source?.model;
        const files = model?.id && model.userId
          ? await tx.select().from(threedModelFiles).where(and(
            eq(threedModelFiles.modelId, model.id),
            eq(threedModelFiles.userId, model.userId),
          )) : [];
        const currentModel = model?.id
          ? { ...model, files: files.filter((file) => Boolean(file.filePath)) }
          : null;
        const [saved] = await tx.update(projectThreedMarkers).set({
          positionX,
          positionY,
          positionZ,
          ...geographic,
          positionSource: 'asset',
          ...(updateBody.characterPhysics === undefined ? {} : { metadata: {
            ...(marker.metadata as Record<string, unknown> ?? {}),
            characterPhysics: parseCharacterPhysicsSettings(updateBody.characterPhysics, Number(ownedProject.metersPerSceneUnit)),
          } }),
          data: {
            ...currentData,
            model: currentModel,
            positionX: update.positionX,
            positionY: update.positionY,
            positionZ: update.positionZ,
            rotation: update.rotation,
            scaleMultiplier: update.scaleMultiplier,
          },
          updatedAt: new Date(),
        }).where(and(
          eq(projectThreedMarkers.id, id),
          eq(projectThreedMarkers.userId, ownerId),
          eq(projectThreedMarkers.markerType, 'characters'),
        )).returning();
        return saved;
      });
      return NextResponse.json({ success: true, data: updated });
    }

    if (marker.markerType === 'beds') {
      const update = parseUpdateProjectBedPlacement(body);
      const geographic = getMarkerGeographicValues({
        x: update.positionX,
        y: update.positionY,
        z: update.positionZ,
      }, ownedProject);
      const result = await db.transaction(async tx => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`project-threed-markers:${marker.projectId}`}))`);
        const oldBed = await readAssignedBedGeometry(tx,ownerId,marker.projectId,marker.threedId!,marker.sourceAssetId);
        const newBed = bedPlantingGeometry({x:update.positionX,y:update.positionY,z:update.positionZ},{...update});
        const sources = await tx.select({id:threedPlantings.id,bedId:threedPlantings.bedId}).from(threedPlantings)
          .innerJoin(projectAssets,and(eq(projectAssets.assetId,threedPlantings.id),eq(projectAssets.assetType,'threed_plantings')))
          .where(and(eq(threedPlantings.userId,ownerId),eq(threedPlantings.isActive,true),
            eq(projectAssets.userId,ownerId),eq(projectAssets.projectId,marker.projectId),eq(projectAssets.moduleId,marker.threedId!),eq(projectAssets.isActive,true)));
        const allChildren = sources.length ? await tx.select().from(projectThreedMarkers).where(and(
          eq(projectThreedMarkers.userId,ownerId),eq(projectThreedMarkers.projectId,marker.projectId),eq(projectThreedMarkers.threedId,marker.threedId!),
          eq(projectThreedMarkers.markerType,'plantings'),eq(projectThreedMarkers.isActive,true),inArray(projectThreedMarkers.sourceAssetId,sources.map(source=>source.id)))) : [];
        const children = allChildren.filter(child => resolveProjectPlantingBedId(child.data as Record<string,unknown>, sources.find(source=>source.id===child.sourceAssetId)?.bedId) === marker.sourceAssetId);
        const expectedSources = sources.filter(source => {
          const child = allChildren.find(child=>child.sourceAssetId===source.id);
          return resolveProjectPlantingBedId((child?.data ?? {}) as Record<string,unknown>,source.bedId) === marker.sourceAssetId;
        });
        if (new Set(children.map(child=>child.sourceAssetId)).size !== new Set(expectedSources.map(source=>source.id)).size) {
          throw new ProjectPlantingPlacementInputError('Save Project before editing a Bed with unsaved Plantings.');
        }
        const desired = children.map(child=>bedWorldPoint(newBed,bedLocalPoint(oldBed,{x:Number(child.positionX),y:Number(child.positionY),z:Number(child.positionZ)})));
        const positions = constrainAssignedPlantings(newBed,desired);
        const affectedMarkers = [];
        for (const [index,child] of children.entries()) {
          const point=positions[index];
          const [savedChild]=await tx.update(projectThreedMarkers).set({positionX:point.x.toFixed(3),positionY:point.y.toFixed(3),positionZ:point.z.toFixed(3),
            ...getMarkerGeographicValues(point,ownedProject),positionSource:'asset',
            data:{...(child.data as Record<string,unknown>),positionX:point.x,positionY:point.y,positionZ:point.z},updatedAt:new Date()})
            .where(and(eq(projectThreedMarkers.id,child.id),eq(projectThreedMarkers.userId,ownerId))).returning();
          affectedMarkers.push(savedChild);
        }
        const [updated] = await tx.update(projectThreedMarkers).set({
          positionX: update.positionX.toFixed(3),
          positionY: update.positionY.toFixed(3),
          positionZ: update.positionZ.toFixed(3),
          ...geographic,
          positionSource: 'asset',
          color: update.color,
          data: {
            ...currentData,
            widthFeet: update.widthFeet,
            lengthFeet: update.lengthFeet,
            heightFeet: update.heightFeet,
            color: update.color,
            scale: update.scale,
            positionX: update.positionX,
            positionY: update.positionY,
            positionZ: update.positionZ,
            rotation: update.rotation,
          },
          updatedAt: new Date(),
        }).where(and(
          eq(projectThreedMarkers.id, id),
          eq(projectThreedMarkers.userId, ownerId),
          eq(projectThreedMarkers.markerType, 'beds'),
        )).returning();
        return {updated,affectedMarkers};
      });
      return NextResponse.json({ success: true, data: result.updated, affectedMarkers: result.affectedMarkers });
    }

    if (marker.markerType === 'plantings') {
      const update = parseUpdateProjectPlantingPlacement(body);
      const updated = await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`project-threed-markers:${marker.projectId}`}))`);
        const [source] = await tx.select({
          customModelId: threedPlantings.customModelId,
          growthStage: threedPlantings.growthStage,
          plantModelId: threedPlants.modelId,
          bedId: threedPlantings.bedId,
        }).from(threedPlantings)
          .leftJoin(threedPlants, eq(threedPlants.id, threedPlantings.plantId))
          .where(and(eq(threedPlantings.id, marker.sourceAssetId), eq(threedPlantings.userId, ownerId)))
          .limit(1);
        const bedId = update.bedId !== undefined ? update.bedId : resolveProjectPlantingBedId(currentData, source?.bedId);
        if (bedId) {
          if (!await requireAssignedBed(ownerId, marker.projectId, marker.threedId!, bedId)) throw new ProjectPlantingPlacementInputError('Assigned Project Bed not found');
          const bed = await readAssignedBedGeometry(tx, ownerId, marker.projectId, marker.threedId!, bedId);
          const [position] = constrainAssignedPlantings(bed, [{x:update.positionX,y:update.positionY,z:update.positionZ}]);
          update.positionX = position.x; update.positionY = position.y; update.positionZ = position.z;
        }
        const currentModel = await readCurrentMarkerModel(tx, ownerId, currentPlantingModelId(source));
        const [saved] = await tx.update(projectThreedMarkers).set({
          positionX: update.positionX.toFixed(3),
          positionY: update.positionY.toFixed(3),
          positionZ: update.positionZ.toFixed(3),
          ...getMarkerGeographicValues({x:update.positionX,y:update.positionY,z:update.positionZ}, ownedProject),
          positionSource: 'asset',
          data: {
            ...refreshPlantingMarkerData(currentData, source?.growthStage, currentModel),
            quantity: 1,
            modelScale: update.modelScale,
            bedId,
            positionX: update.positionX,
            positionY: update.positionY,
            positionZ: update.positionZ,
          },
          updatedAt: new Date(),
        }).where(and(
          eq(projectThreedMarkers.id, id),
          eq(projectThreedMarkers.userId, ownerId),
          eq(projectThreedMarkers.markerType, 'plantings'),
        )).returning();
        return saved;
      });
      return NextResponse.json({ success: true, data: updated });
    }

    if (marker.markerType === 'farmbots') {
      const update = parseUpdateProjectFarmBotPlacement(body);
      const geographic = getMarkerGeographicValues({
        x: update.positionX,
        y: update.positionY,
        z: update.positionZ,
      }, ownedProject);
      const [updated] = await db.update(projectThreedMarkers).set({
        positionX: update.positionX.toFixed(3),
        positionY: update.positionY.toFixed(3),
        positionZ: update.positionZ.toFixed(3),
        ...geographic,
        positionSource: 'asset',
        color: update.color,
        ...(update.farmbotLiveAlignment === undefined ? {} : {
          metadata: {
            ...(marker.metadata as Record<string, unknown> ?? {}),
            farmbotLiveAlignment: update.farmbotLiveAlignment,
          },
        }),
        data: {
          ...currentData,
          widthFeet: update.widthFeet,
          lengthFeet: update.lengthFeet,
          heightFeet: update.heightFeet,
          scale: update.scale,
          color: update.color,
          positionX: update.positionX,
          positionY: update.positionY,
          positionZ: update.positionZ,
          rotation: update.rotation,
        },
        updatedAt: new Date(),
      }).where(and(
        eq(projectThreedMarkers.id, id),
        eq(projectThreedMarkers.userId, ownerId),
        eq(projectThreedMarkers.markerType, 'farmbots'),
      )).returning();
      return NextResponse.json({ success: true, data: updated });
    }

    if (marker.markerType !== 'models') {
      return NextResponse.json(
        { success: false, error: 'Marker type is not editable here' },
        { status: 400 },
      );
    }

    const update = parseUpdateProjectModelInstance(body);
    const placementOwner = marker.userId;
    if (!placementOwner) return NextResponse.json({ success: false, error: 'Project marker not found' }, { status: 404 });
    const updated = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`project-threed-markers:${marker.projectId}`}))`);
      const [current] = await tx.select().from(projectThreedMarkers).where(and(
        eq(projectThreedMarkers.id, id),
        eq(projectThreedMarkers.projectId, marker.projectId),
        eq(projectThreedMarkers.userId, placementOwner),
        eq(projectThreedMarkers.markerType, 'models'),
      )).limit(1).for('update');
      if (!current) throw new ProjectModelInstanceInputError('Project Model is no longer available');
      if (ownerId !== actorId) {
        const [allowed] = await tx.select({ id: project.id }).from(project)
          .where(and(eq(project.id, marker.projectId), eq(project.userId, ownerId), hasProjectGrant(actorId, placementOwner !== actorId))).limit(1);
        if (!allowed) return null;
      }
      assertProjectModelTransformUpdate(current, update);
      const currentData = current.data && typeof current.data === 'object' && !Array.isArray(current.data)
        ? current.data as Record<string, unknown> : {};
      const values: Partial<typeof projectThreedMarkers.$inferInsert> = { updatedAt: new Date() };
      if (update.instanceName !== undefined) {
        values.name = update.instanceName || current.name;
        values.label = update.instanceName || current.label;
      }
      if (update.positionX !== undefined) values.positionX = update.positionX.toFixed(3);
      if (update.positionY !== undefined) values.positionY = update.positionY.toFixed(3);
      if (update.positionZ !== undefined) values.positionZ = update.positionZ.toFixed(3);
      if (
        update.positionX !== undefined
        || update.positionY !== undefined
        || update.positionZ !== undefined
      ) {
        const geographic = getMarkerGeographicValues({
          x: update.positionX ?? Number(current.positionX),
          y: update.positionY ?? Number(current.positionY),
          z: update.positionZ ?? Number(current.positionZ),
        }, ownedProject);
        values.latitude = geographic.latitude;
        values.longitude = geographic.longitude;
        values.altitude = geographic.altitude;
      }
      if (update.isVisible !== undefined) values.isVisible = update.isVisible;
      if (update.isActive !== undefined) values.isActive = update.isActive;
      if (update.metadata !== undefined || update.placementRole !== undefined || update.collisionMode !== undefined || update.transformLocked !== undefined) {
        const currentMetadata = current.metadata && typeof current.metadata === 'object' && !Array.isArray(current.metadata)
          ? current.metadata as Record<string, unknown>
          : {};
        values.metadata = {
          ...currentMetadata,
          ...(update.metadata ?? {}),
          ...(update.placementRole !== undefined ? { placementRole: update.placementRole } : {}),
          ...(update.collisionMode !== undefined ? { collisionMode: update.collisionMode } : {}),
          ...(update.transformLocked !== undefined ? { transformLocked: update.transformLocked } : {}),
          source: 'project-marker',
        };
      }
      const currentModel = await readCurrentMarkerModel(tx, ownerId, current.sourceAssetId);
      values.data = {
        ...refreshModelMarkerData(currentData, current.sourceAssetId, currentModel),
        ...(update.rotationX !== undefined ? { rotationX: update.rotationX } : {}),
        ...(update.rotationY !== undefined ? { rotationYInstance: update.rotationY } : {}),
        ...(update.rotationZ !== undefined ? { rotationZ: update.rotationZ } : {}),
        ...(update.scaleMultiplier !== undefined ? { scaleMultiplier: update.scaleMultiplier } : {}),
      };

      const [saved] = await tx.update(projectThreedMarkers).set(values).where(and(
        eq(projectThreedMarkers.id, id),
        eq(projectThreedMarkers.userId, placementOwner),
        eq(projectThreedMarkers.markerType, 'models'),
      )).returning();
      return saved;
    });
    if (!updated && ownerId !== actorId) return NextResponse.json({ success: false, error: 'Project marker not found' }, { status: 404 });
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof ProjectModelTransformLockedError) return NextResponse.json({ success: false, error: error.message }, { status: 409 });
    if (
      error instanceof ProjectModelInstanceInputError
      || error instanceof CharacterPhysicsInputError
      || error instanceof ProjectBedPlacementInputError
      || error instanceof ProjectPlantingPlacementInputError
      || error instanceof ProjectCharacterPlacementInputError
      || error instanceof ProjectFarmBotPlacementInputError
    ) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }
    console.error('Failed to update Project ThreeD marker', {
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
    return NextResponse.json(
      { success: false, error: 'Failed to update Project ThreeD marker' },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  const id = parsePositiveId(new URL(request.url).searchParams.get('id'));
  return id ? updateProjectMarker(request, id) : saveSnapshot(request);
}

export async function PATCH(request: NextRequest) {
  const id = parsePositiveId(new URL(request.url).searchParams.get('id'));
  if (!id) {
    return NextResponse.json({ success: false, error: 'Invalid marker ID' }, { status: 400 });
  }
  return updateProjectMarker(request, id);
}

export async function DELETE(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  const userId = session.user.id;
  const id = parsePositiveId(new URL(request.url).searchParams.get('id'));
  if (!id) {
    return NextResponse.json({ success: false, error: 'Invalid marker ID' }, { status: 400 });
  }
  const marker = await readOwnedProjectMarker(userId, id);
  const snapshotOnly = new URL(request.url).searchParams.get('snapshotOnly') === '1';
  if (snapshotOnly) {
    if (!marker) {
      return NextResponse.json({ success: false, error: 'Project marker not found' }, { status: 404 });
    }
    const [deleted] = await db.delete(projectThreedMarkers).where(and(
      eq(projectThreedMarkers.id, id),
      eq(projectThreedMarkers.userId, userId),
    )).returning({ id: projectThreedMarkers.id });
    return NextResponse.json({ success: true, data: deleted });
  }
  if (!marker && request.headers.get('origin') === new URL(request.url).origin) {
    const [deleted] = await db.delete(projectThreedMarkers).where(and(
      eq(projectThreedMarkers.id, id),
      eq(projectThreedMarkers.markerType, 'models'),
      sql`exists (
        select 1 from ${project}
        where ${project.id} = "project_threed_markers"."project_id"
          and ${project.userId} is not null
          and ${canManageProjectModelPlacement(userId)}
      )`,
    )).returning({ id: projectThreedMarkers.id });
    if (deleted) return NextResponse.json({ success: true, data: deleted });
  }
  if (!marker || !['models', 'plantings', 'beds', 'characters', 'farmbots'].includes(marker.markerType)) {
    return NextResponse.json({ success: false, error: 'Project marker not found' }, { status: 404 });
  }
  if (marker.markerType === 'characters') {
    const sourceAssetId = Number(marker.sourceAssetId);
    if (!Number.isSafeInteger(sourceAssetId) || sourceAssetId <= 0) {
      return NextResponse.json({ success: false, error: 'Character source not found' }, { status: 404 });
    }
    const deleted = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`project-threed-characters:${marker.projectId}`}))`,
      );
      const [deletedMarker] = await tx.delete(projectThreedMarkers).where(and(
        eq(projectThreedMarkers.id, id),
        eq(projectThreedMarkers.userId, userId),
        eq(projectThreedMarkers.markerType, 'characters'),
      )).returning({ id: projectThreedMarkers.id });
      await tx.delete(projectAssets).where(and(
        eq(projectAssets.userId, userId),
        eq(projectAssets.projectId, marker.projectId),
        eq(projectAssets.moduleId, marker.threedId),
        eq(projectAssets.assetType, 'threed_characters'),
        eq(projectAssets.assetId, sourceAssetId),
      ));
      return { marker: deletedMarker, sourceAssetId, sourceDeleted: false };
    });
    return NextResponse.json({ success: true, data: deleted });
  }
  if (marker.markerType === 'farmbots') {
    const sourceAssetId = Number(marker.sourceAssetId);
    if (!Number.isSafeInteger(sourceAssetId) || sourceAssetId <= 0) {
      return NextResponse.json({ success: false, error: 'FarmBot source not found' }, { status: 404 });
    }
    const deleted = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`project-threed-farmbots:${marker.projectId}`}))`,
      );
      const [deletedMarker] = await tx.delete(projectThreedMarkers).where(and(
        eq(projectThreedMarkers.id, id),
        eq(projectThreedMarkers.userId, userId),
        eq(projectThreedMarkers.markerType, 'farmbots'),
      )).returning({ id: projectThreedMarkers.id });
      await tx.delete(projectAssets).where(and(
        eq(projectAssets.userId, userId),
        eq(projectAssets.projectId, marker.projectId),
        eq(projectAssets.moduleId, marker.threedId),
        eq(projectAssets.assetType, 'threed_farmbots'),
        eq(projectAssets.assetId, sourceAssetId),
      ));
      return { marker: deletedMarker, sourceAssetId, sourceDeleted: false };
    });
    return NextResponse.json({ success: true, data: deleted });
  }
  if (marker.markerType === 'beds' || marker.markerType === 'plantings') {
    const type = marker.markerType;
    try {
      const removed = await db.transaction(tx => removeProjectGardenPlacement(tx, userId, marker, type));
      if (!removed) return NextResponse.json({ success: false, error: 'Project marker not found' }, { status: 404 });
      return NextResponse.json({ success: true, data: removed });
    } catch (error) {
      if (error instanceof BedHasProjectPlantings) return NextResponse.json({ success: false, error: error.message }, { status: 409 });
      throw error;
    }
  }
  if (!await readOwnedModelMarker(userId, id)) {
    return NextResponse.json({ success: false, error: 'Model marker not found' }, { status: 404 });
  }
  const [deleted] = await db.delete(projectThreedMarkers).where(and(
    eq(projectThreedMarkers.id, id),
    eq(projectThreedMarkers.userId, userId),
    eq(projectThreedMarkers.markerType, 'models'),
  )).returning({ id: projectThreedMarkers.id });
  return NextResponse.json({ success: true, data: deleted });
}
