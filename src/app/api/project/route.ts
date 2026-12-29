import { weatherLocationSetting, ProjectWeatherError, projectWeatherSettingPatch } from '@/libraries/services/threed/project-weather-core';
import { installProjectModules, parseModuleEdits, updateProjectModules } from '@/libraries/services/project/install-project-modules';
import { PROJECT_MODULE_TYPES } from '@/libraries/services/project/project-templates';
import { validId } from '@/libraries/services/project/organization';
import { saveEditorOrganization } from '@/libraries/services/project/organization-storage';
import { projectCalibrationStamp } from '@/libraries/services/project/editor-stamps';
import { hasProjectGrant } from '@/libraries/services/project/project-grants';
import { parseProjectFeaturedImage, readProjectFeaturedImage, ProjectFeaturedImageError } from '@/libraries/services/project/featured-image';
import { parseMeasurementUnits, MeasurementUnitsError } from '@/libraries/services/project/measurement-units';
import { projectConfigurationPatch, ProjectConfigurationError, ProjectConfigurationConflict } from '@/libraries/services/project/configuration';
// app/api/project/route.ts - Updated to filter by user

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { project, projectThreedMarkers } from '@/libraries/schema/project';
import { detachGroundMap, lockGroundMapProject, releaseGroundMapImage } from '@/libraries/services/threed/ground-maps/project-ground-map-storage';
import { eq, and, desc, sql } from 'drizzle-orm';
import {
  calibrateThreeDGeographicOrigin,
  projectLocalPositionToGeographicPosition,
  ThreeDMapCoordinateError,
} from '@/libraries/services/threed/markers/map-coordinate-core';

function calibrationNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) throw new ThreeDMapCoordinateError(`${label} is required`);
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new ThreeDMapCoordinateError(`${label} must be finite`);
  return parsed;
}

const detailKeys = [
  'name',
  'description',
  'featured_image',
  'isPublic',
  'isActive',
];

function validateProjectBody(body: unknown, creating: boolean) {
  const allowed = [
    ...detailKeys,
    'configuration',
    'measurementUnits',
    'coordinateCalibration',
    'organization',
    ...(creating ? [
      'modules',
      'weatherLocation',
    ] : [
      'expectedDetails',
      'expectedCalibration',
      'weatherSettings',
      'moduleChanges',
      'moduleAdditions',
      'moduleRemovals',
      'expectedModules',
    ]),
  ];
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || !Object.keys(body).some(key => !key.startsWith('expected'))
    || Object.keys(body).some(key => !allowed.includes(key))) {
    throw new ProjectConfigurationError('Invalid Project fields.');
  }
  if ('name' in body && (typeof body.name !== 'string' || !body.name.trim())) {
    throw new ProjectConfigurationError('Project name is required.');
  }
  if (('description' in body && typeof body.description !== 'string')
    || ('isActive' in body && typeof body.isActive !== 'boolean')
    || ('isPublic' in body && typeof body.isPublic !== 'boolean')) {
    throw new ProjectConfigurationError('Check the Project details and access settings.');
  }
}

function checkOriginalValues(expected: unknown, actual: Record<string, unknown>, section: string) {
  if (!expected || typeof expected !== 'object' || Array.isArray(expected)
    || Object.keys(expected).length !== Object.keys(actual).length
    || Object.keys(actual).some(key => !Object.hasOwn(expected, key))) {
    throw new ProjectConfigurationError('Reload to check the original Project ' + section + '.');
  }
  if (Object.entries(expected).some(([key, value]) => value !== actual[key])) {
    throw new ProjectConfigurationConflict('Project ' + section + ' changed. Reload and review your edits before saving.');
  }
}

/** Compare changed fields only, so a concurrent change to an unrelated setting survives. */
function checkEditorStamps(body: Record<string, unknown>, row: typeof project.$inferSelect) {
  if (body.expectedDetails !== undefined) {
    const initial = {
      name: row.name,
      description: row.description ?? '',
      isPublic: row.isPublic === true,
      isActive: row.isActive !== false,
      featured_image: readProjectFeaturedImage(row.metadata) ?? null,
    };
    checkOriginalValues(body.expectedDetails, Object.fromEntries(
      Object.entries(initial).filter(([key]) => Object.hasOwn(body, key)),
    ), 'details');
  }
  if (body.coordinateCalibration !== undefined) {
    checkOriginalValues(body.expectedCalibration, projectCalibrationStamp(row), 'calibration');
  } else if (body.expectedCalibration !== undefined) {
    throw new ProjectConfigurationError('Missing Project coordinate calibration.');
  }
}

type CalibrationPoint = { localX: unknown; localZ: unknown; latitude: unknown; longitude: unknown };
function projectDetails(row: typeof project.$inferSelect) {
  const { duplicateRequestHash, duplicateRequestKey, ...details } = row;
  // The Scene session is the only reader of private estimate data.
  if (details.config && typeof details.config === 'object' && 'threeDEstimate' in details.config) {
    const { threeDEstimate: _privateEstimate, ...publicConfig } = details.config;
    return {
      ...details,
      config: publicConfig,
    };
  }
  return details;
}

type CalibrationInput = { pointA: CalibrationPoint; pointB: CalibrationPoint };
function calculateCalibration(coordinateCalibration: CalibrationInput, altitude: number) {
  if (!coordinateCalibration?.pointA || !coordinateCalibration.pointB) throw new ThreeDMapCoordinateError('Enter both calibration points.');
  return calibrateThreeDGeographicOrigin({
    pointA: {
      local: {
        x: calibrationNumber(coordinateCalibration?.pointA?.localX, 'Point A local X'),
        z: calibrationNumber(coordinateCalibration?.pointA?.localZ, 'Point A local Z'),
      },
      geographic: {
        latitude: calibrationNumber(coordinateCalibration?.pointA?.latitude, 'Point A latitude'),
        longitude: calibrationNumber(coordinateCalibration?.pointA?.longitude, 'Point A longitude'),
      },
    },
    pointB: {
      local: {
        x: calibrationNumber(coordinateCalibration?.pointB?.localX, 'Point B local X'),
        z: calibrationNumber(coordinateCalibration?.pointB?.localZ, 'Point B local Z'),
      },
      geographic: {
        latitude: calibrationNumber(coordinateCalibration?.pointB?.latitude, 'Point B latitude'),
        longitude: calibrationNumber(coordinateCalibration?.pointB?.longitude, 'Point B longitude'),
      },
    },
    originAltitude: altitude,
  });
}
function calibrationFields(coordinateCalibration: CalibrationInput, calibration: ReturnType<typeof calculateCalibration> | null) {
  if (!calibration) return {};
  return {
    originLatitude: calibration.latitude.toFixed(7),
    originLongitude: calibration.longitude.toFixed(7),
    headingDegrees: calibration.headingDegrees.toFixed(3),
    metersPerSceneUnit: calibration.metersPerSceneUnit.toFixed(6),
    calibrationPointALocalX: calibrationNumber(
      coordinateCalibration.pointA.localX,
      'Point A local X',
    ).toFixed(3),
    calibrationPointALocalZ: calibrationNumber(
      coordinateCalibration.pointA.localZ,
      'Point A local Z',
    ).toFixed(3),
    calibrationPointALatitude: calibrationNumber(
      coordinateCalibration.pointA.latitude,
      'Point A latitude',
    ).toFixed(7),
    calibrationPointALongitude: calibrationNumber(
      coordinateCalibration.pointA.longitude,
      'Point A longitude',
    ).toFixed(7),
    calibrationPointBLocalX: calibrationNumber(
      coordinateCalibration.pointB.localX,
      'Point B local X',
    ).toFixed(3),
    calibrationPointBLocalZ: calibrationNumber(
      coordinateCalibration.pointB.localZ,
      'Point B local Z',
    ).toFixed(3),
    calibrationPointBLatitude: calibrationNumber(
      coordinateCalibration.pointB.latitude,
      'Point B latitude',
    ).toFixed(7),
    calibrationPointBLongitude: calibrationNumber(
      coordinateCalibration.pointB.longitude,
      'Point B longitude',
    ).toFixed(7),
  };
}

// ============================================
// GET /api/project - List all projects for the current user
// Query Parameters:
//   - id (optional): Get a single project by ID
// ============================================
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const userId = session.user.id;
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    // ✅ Get a single project by ID (must belong to user)
    if (id) {
      const [singleProject] = await db
        .select()
        .from(project)
        .where(
          and(
            eq(project.id, parseInt(id)),
            sql`(${eq(project.userId, userId)} or (${hasProjectGrant(userId)}))`
          )
        )
        .limit(1);

      if (!singleProject) {
        return NextResponse.json(
          { success: false, error: 'Project not found' },
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        data: projectDetails(singleProject),
      });
    }

    // ✅ List all projects for the current user only
    const projects = await db
      .select()
      .from(project)
      .where(eq(project.userId, userId))
      .orderBy(desc(project.createdAt));

    return NextResponse.json({
      success: true,
      data: projects.map(projectDetails),
    });
  } catch (error) {
    if (error instanceof MeasurementUnitsError) return NextResponse.json({success:false,error:error.message},{status:400});
    console.error('Error fetching projects:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch projects' },
      { status: 500 }
    );
  }
}

// ============================================
// POST /api/project - Create a new project
// ============================================
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    validateProjectBody(body, true);
    const { name, description, isPublic, isActive } = body;

    if (!name) {
      return NextResponse.json(
        { success: false, error: 'Project name is required' },
        { status: 400 }
      );
    }

    const userId = session.user.id;
    const slug = name.toLowerCase().replace(/\s+/g, '-') + '-' + Date.now();

    const base = { measurementUnits: body.measurementUnits === undefined ? 'imperial' : parseMeasurementUnits(body.measurementUnits) };
    if (request.headers.get('origin') !== new URL(request.url).origin) {
      return NextResponse.json({ success: false, error: 'Invalid request origin.' }, { status: 403 });
    }
    const config = body.configuration === undefined ? base : { ...base, ...projectConfigurationPatch(base, body.configuration) };
    const calibration = body.coordinateCalibration === undefined ? null : calculateCalibration(body.coordinateCalibration, 0);
    const weatherLocation = weatherLocationSetting(body.weatherLocation);
    if (body.weatherLocation !== undefined && !weatherLocation) {
      return NextResponse.json({ success: false, error: 'Invalid Weather coordinates.' }, { status: 400 });
    }
    const rawModules: unknown = body.modules;
    if (rawModules !== undefined && (!Array.isArray(rawModules) ||
        rawModules.some(value => !PROJECT_MODULE_TYPES.includes(value)) ||
        new Set(rawModules).size !== rawModules.length)) {
      return NextResponse.json({ success: false, error: 'Invalid Project Module selection' }, { status: 400 });
    }
    const modules = PROJECT_MODULE_TYPES.filter(type => Array.isArray(rawModules) && rawModules.includes(type));
    const { newProject, organization } = await db.transaction(async tx => {
      const [newProject] = await tx
        .insert(project)
        .values({
          userId,
          name,
          description: description || null,
          slug,
          metadata: {
            ...(body.featured_image === undefined ? {} : { featured_image: parseProjectFeaturedImage(body.featured_image) }),
            ...(weatherLocation ? { weatherLocation } : {}),
          },
          config,
          ...calibrationFields(body.coordinateCalibration, calibration),
          isPublic: isPublic || false,
          isActive: isActive !== false,
        })
        .returning();
      await installProjectModules(tx, { projectId: newProject.id, projectName: newProject.name, userId, isPublic: newProject.isPublic === true, modules });
      return {
        newProject,
        organization: await saveEditorOrganization(tx, userId, newProject.id, body.organization, true),
      };
    });

    return NextResponse.json({
      success: true,
      data: projectDetails(newProject),
      organization,
      message: 'Project created successfully',
    });
  } catch (error) {
    if (error instanceof ProjectFeaturedImageError) return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    if (error instanceof MeasurementUnitsError) return NextResponse.json({success:false,error:error.message},{status:400});
    if (error instanceof ProjectConfigurationError || error instanceof ThreeDMapCoordinateError) return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    if (error instanceof ProjectConfigurationConflict) return NextResponse.json({ success: false, error: error.message }, { status: 409 });
    console.error('Error creating project:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to create project' },
      { status: 500 }
    );
  }
}

// ============================================
// PATCH /api/project - Update a project
// ============================================
export async function PATCH(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const projectId = Number(id);
    if (!id || !/^\d+$/.test(id) || !validId(projectId)) {
      return NextResponse.json({ success: false, error: 'Invalid Project ID.' }, { status: 400 });
    }
    if (request.headers.get('origin') !== new URL(request.url).origin) {
      return NextResponse.json({ success: false, error: 'Invalid request origin.' }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    validateProjectBody(body, false);
    const { name, description, isPublic, isActive, coordinateCalibration } = body;
    const userId = session.user.id;
    // Only descriptive fields are available to a Project Editor. Recheck the grant when writing.
    const canEditDescription = Object.keys(body).every(key => ['name', 'description', 'expectedDetails'].includes(key));
    const owner = eq(project.userId, userId);
    const scope = and(eq(project.id, projectId), canEditDescription
      ? sql`(${owner} or (${hasProjectGrant(userId, true)}))`
      : owner);
    const moduleEdits = body.moduleChanges !== undefined || body.moduleAdditions !== undefined
      || body.moduleRemovals !== undefined || body.expectedModules !== undefined
      ? parseModuleEdits(body)
      : null;

    const result = await db.transaction(async tx => {
      const [locked] = await tx.select().from(project).where(scope).limit(1).for('update');
      if (!locked) return null;
      checkEditorStamps(body, locked);
      const calibration = coordinateCalibration === undefined
        ? null
        : calculateCalibration(coordinateCalibration, Number(locked.originAltitude));
      if (body.measurementUnits !== undefined && body.configuration !== undefined) {
        throw new ProjectConfigurationError('Include measurement units in the Project configuration only.');
      }
      const configurationPatch = body.configuration !== undefined
        ? projectConfigurationPatch(locked.config, body.configuration)
        : body.measurementUnits !== undefined ? { measurementUnits: parseMeasurementUnits(body.measurementUnits) } : null;
      const metadataPatch = {
        ...(body.featured_image === undefined ? {} : { featured_image: parseProjectFeaturedImage(body.featured_image) }),
        ...(body.weatherSettings === undefined ? {} : projectWeatherSettingPatch(body.weatherSettings, locked.metadata)),
      };
      const [updatedProject] = await tx.update(project).set({
        ...(Object.keys(metadataPatch).length ? {
          metadata: sql`coalesce(${project.metadata}, '{}'::jsonb) || ${JSON.stringify(metadataPatch)}::jsonb`,
        } : {}),
        ...(name !== undefined ? { name } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(isPublic !== undefined ? { isPublic } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
        ...(configurationPatch ? {
          config: sql`coalesce(${project.config}, '{}'::jsonb) || ${JSON.stringify(configurationPatch)}::jsonb`,
        } : {}),
        ...calibrationFields(coordinateCalibration, calibration),
        updatedAt: new Date(),
      }).where(scope).returning();
      if (!updatedProject) throw new ProjectConfigurationConflict();

      const modules = moduleEdits ? await updateProjectModules(tx, updatedProject, userId, moduleEdits) : undefined;
      let markerCount = 0;
      if (calibration) {
        const markerScope = and(
          eq(projectThreedMarkers.projectId, projectId),
          eq(projectThreedMarkers.userId, userId),
        );
        const markers = await tx.select({
          id: projectThreedMarkers.id,
          positionX: projectThreedMarkers.positionX,
          positionY: projectThreedMarkers.positionY,
          positionZ: projectThreedMarkers.positionZ,
        }).from(projectThreedMarkers).where(markerScope).orderBy(projectThreedMarkers.id).for('update');
        for (const marker of markers) {
          const geographic = projectLocalPositionToGeographicPosition({
            x: Number(marker.positionX),
            y: Number(marker.positionY),
            z: Number(marker.positionZ),
          }, calibration);
          await tx.update(projectThreedMarkers).set({
            latitude: geographic.latitude.toFixed(7),
            longitude: geographic.longitude.toFixed(7),
            altitude: geographic.altitude.toFixed(3),
            updatedAt: new Date(),
          }).where(and(markerScope, eq(projectThreedMarkers.id, marker.id)));
        }
        markerCount = markers.length;
      }
      return {
        updatedProject,
        modules,
        markerCount,
        calibration,
        organization: await saveEditorOrganization(tx, userId, projectId, body.organization),
      };
    });

    if (!result) return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
    return NextResponse.json({
      success: true,
      data: projectDetails(result.updatedProject),
      modules: result.modules,
      organization: result.organization,
      markerCount: result.markerCount,
      calibrationDiagnostics: result.calibration?.diagnostics ?? null,
      message: result.calibration
        ? `Project coordinates calibrated. ${result.markerCount} marker GPS records refreshed.`
        : 'Project updated successfully',
    });
  } catch (error) {
    if (error instanceof ProjectWeatherError) return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    if (error instanceof ProjectFeaturedImageError) return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    if (error instanceof MeasurementUnitsError) return NextResponse.json({success:false,error:error.message},{status:400});
    if (error instanceof ThreeDMapCoordinateError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }
    if (error instanceof ProjectConfigurationConflict) return NextResponse.json({ success: false, error: error.message }, { status: 409 });
    if (error instanceof ProjectConfigurationError) return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    console.error('Error updating project:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update project' },
      { status: 500 }
    );
  }
}

// ============================================
// DELETE /api/project - Delete a project
// ============================================
export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Missing id parameter' },
        { status: 400 }
      );
    }

    const userId = session.user.id;

    const projectId = Number(id);
    if (!Number.isSafeInteger(projectId) || projectId <= 0) {
      return NextResponse.json({ success: false, error: 'Invalid Project ID' }, { status: 400 });
    }
    let filePath: string | undefined;
    const deleted = await db.transaction(async tx => {
      if (!await lockGroundMapProject(tx, userId, projectId)) return null;
      filePath = await detachGroundMap(tx, userId, projectId);
      const [deleted] = await tx.delete(project)
        .where(and(eq(project.id, projectId), eq(project.userId, userId))).returning();
      return deleted;
    }).finally(() => releaseGroundMapImage(userId, projectId, filePath));

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'Project not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: projectDetails(deleted),
      message: 'Project deleted successfully',
    });
  } catch (error) {
    if (error instanceof MeasurementUnitsError) return NextResponse.json({success:false,error:error.message},{status:400});
    console.error('Error deleting project:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete project' },
      { status: 500 }
    );
  }
}
