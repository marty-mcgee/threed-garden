import { modelLibraryRenderingMetadata, publicModelLibraryConditions } from '@/libraries/services/threed/models/model-library-public';
import { attachModelThumbnail } from '@/libraries/services/threed/models/model-thumbnail-attachment';
import { retryDisconnectedRead } from '@/libraries/db/read-retry';
import { databaseConnectionDiagnostic } from '@/libraries/db/connection-diagnostics';
import { parseModelListQuery, parseModelMissingFilters } from '@/libraries/services/threed/models/model-list-query';
import { modelSelection } from '@/libraries/services/threed/models/model-primary-file';
// app/api/threed/models/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/libraries/auth';
import { activeSuperAdminScope } from '@/libraries/auth/super-admin';
import { User } from '@/libraries/schema/auth';
import {
  STARTER_OBJECTS_CATEGORY_SLUG,
  type ThreeDModelLibraryCategory,
} from '@/libraries/services/threed/models/model-library-collections-core';
import { db } from '@/libraries/db/client';
import { 
  threedModels,
  threedModelFiles,
  threedModelCategories,
  threedModelCategoryAssignments,
  threedModelMaterialAssignments,
  threedModelTextures,
} from '@/libraries/schema/threed';
import { eq, and, or, desc, sql, inArray, asc, type SQL } from 'drizzle-orm';
import { ensureTableSequence } from '@/libraries/db/sequence';
import { normalizeThreeDModelRelativePath } from '@/libraries/services/threed/models/model-companion-core';
import { del } from '@vercel/blob';
import {
  isOwnedThreeDBlobUrl,
  runtimeModelTypeFromFileName,
} from '@/libraries/services/threed/models/model-file-integrity';
import { createThreeDModelLibraryReadiness } from '@/libraries/services/threed/models/model-library-readiness-core';
import { validModelLightBoost } from '@/libraries/services/threed/models/model-lighting-core';
import { MODEL_FALLBACK_SHAPES } from '@/libraries/services/threed/models/model-fallback-core';
import { readModelSource, validModelSource } from '@/libraries/services/threed/models/model-source-core';
import { isThreeDModelMaterialChannel } from '@/libraries/services/threed/models/model-material-override-core';

type ModelWithFiles = import('@/libraries/services/threed/models/model-primary-file').ResolvedModel & {
  files: Array<typeof threedModelFiles.$inferSelect>;
  categories: ThreeDModelLibraryCategory[];
  materialAssignments: ModelMaterialAssignment[];
};

type ModelMaterialAssignment = {
  targetKey: string;
  channel: string;
  textureId: number;
  textureName: string;
  textureFileName: string;
  textureUrl: string;
};

type ModelCategory = ModelWithFiles['categories'][number];

function normalizeCategoryIds(value: unknown): number[] | null | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 50) return null;
  const ids = [...new Set(value.map(Number))];
  return ids.every((id) => Number.isInteger(id) && id > 0) ? ids : null;
}

async function validateOwnedCategoryIds(userId: string, value: unknown): Promise<number[] | null | undefined> {
  const ids = normalizeCategoryIds(value);
  if (ids === undefined || ids === null || ids.length === 0) return ids;
  const rows = await db.select({ id: threedModelCategories.id }).from(threedModelCategories).where(and(
    eq(threedModelCategories.userId, userId),
    inArray(threedModelCategories.id, ids),
  ));
  return rows.length === ids.length ? ids : null;
}

async function loadCategoriesByModelIds(modelIds: number[]): Promise<Map<number, ModelCategory[]>> {
  const byModel = new Map<number, ModelCategory[]>();
  if (modelIds.length === 0) return byModel;
  const rows = await db
    .select({
      modelId: threedModelCategoryAssignments.modelId,
      id: threedModelCategories.id,
      name: threedModelCategories.name,
      slug: threedModelCategories.slug,
      parentId: threedModelCategories.parentId,
      isStarterCategory: sql<boolean>`(${eq(threedModelCategories.slug, STARTER_OBJECTS_CATEGORY_SLUG)}
        and ${eq(threedModelCategories.isActive, true)}
        and ${activeSuperAdminScope()})`,
    })
    .from(threedModelCategoryAssignments)
    .innerJoin(threedModelCategories, eq(threedModelCategoryAssignments.categoryId, threedModelCategories.id))
    .innerJoin(User, eq(User.id, threedModelCategories.userId))
    .where(inArray(threedModelCategoryAssignments.modelId, modelIds))
    .orderBy(asc(threedModelCategories.sortOrder), asc(threedModelCategories.name));
  for (const row of rows) {
    const categories = byModel.get(row.modelId) ?? [];
    categories.push({
      id: row.id,
      name: row.name,
      slug: row.slug,
      parentId: row.parentId,
      ...(row.isStarterCategory ? { isStarterCategory: true } : {}),
    });
    byModel.set(row.modelId, categories);
  }
  return byModel;
}

async function loadMaterialAssignmentsByModelIds(modelIds: number[]): Promise<Map<number, ModelMaterialAssignment[]>> {
  const byModel = new Map<number, ModelMaterialAssignment[]>();
  if (modelIds.length === 0) return byModel;
  const rows = await db.select({
    modelId: threedModelMaterialAssignments.modelId,
    targetKey: threedModelMaterialAssignments.targetKey,
    channel: threedModelMaterialAssignments.channel,
    textureId: threedModelTextures.id,
    textureName: threedModelTextures.textureName,
    textureFileName: threedModelTextures.fileName,
    textureUrl: threedModelTextures.filePath,
  }).from(threedModelMaterialAssignments).innerJoin(
    threedModelTextures,
    eq(threedModelTextures.id, threedModelMaterialAssignments.textureId),
  ).where(inArray(threedModelMaterialAssignments.modelId, modelIds));
  for (const { modelId, ...assignment } of rows) {
    if (!isThreeDModelMaterialChannel(assignment.channel)) continue;
    const assignments = byModel.get(modelId) ?? [];
    assignments.push(assignment);
    byModel.set(modelId, assignments);
  }
  return byModel;
}

async function loadMaterialAssignments(modelId: number): Promise<ModelMaterialAssignment[]> {
  return (await loadMaterialAssignmentsByModelIds([modelId])).get(modelId) ?? [];
}

async function updateModelAndCategories(
  userId: string,
  modelId: number,
  updates: Partial<typeof threedModels.$inferInsert>,
  categoryIds: number[] | undefined,
  primaryFile?: PendingPrimaryModelFile,
) {
  return db.transaction(async (tx) => {
    if (updates.thumbnailUrl) {
      const attachment = await attachModelThumbnail(tx, userId, modelId, updates.thumbnailUrl);
      if (attachment) updates.hasExternalFiles = true;
    }
    if (primaryFile) {
      const [createdFile] = await tx.insert(threedModelFiles).values({
        userId,
        modelId,
        fileName: primaryFile.fileName,
        relativePath: primaryFile.relativePath,
        fileType: 'model',
        textureType: null,
        filePath: primaryFile.filePath,
        fileSize: primaryFile.fileSize,
        isBinaryBuffer: false,
        loadOrder: 0,
      }).returning();
      updates.mainModelFileId = createdFile.id;
      updates.modelType = runtimeModelTypeFromFileName(createdFile.fileName) ?? updates.modelType;
      updates.hasExternalFiles = true;
    }
    const [updated] = await tx.update(threedModels).set({
      ...updates,
      updatedAt: new Date(),
    }).where(and(
      eq(threedModels.id, modelId),
      eq(threedModels.userId, userId),
    )).returning();
    if (categoryIds !== undefined) {
      await tx.delete(threedModelCategoryAssignments).where(and(
        eq(threedModelCategoryAssignments.userId, userId),
        eq(threedModelCategoryAssignments.modelId, modelId),
      ));
      if (categoryIds.length > 0) {
        await tx.insert(threedModelCategoryAssignments).values(categoryIds.map((categoryId) => ({
          userId,
          modelId,
          categoryId,
        })));
      }
    }
    return updated;
  });
}

function normalizeThumbnailUrl(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > 2000) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return undefined;
    if (!/\.(?:jpe?g|png|webp)$/i.test(url.pathname)) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

interface PendingPrimaryModelFile {
  fileName: string;
  relativePath: string;
  filePath: string;
  fileSize: number;
  modelType: string;
}

function normalizePendingPrimaryFile(
  value: unknown,
  expectedPath: unknown,
  expectedType: unknown,
  expectedSize: unknown,
): PendingPrimaryModelFile | null | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some((key) => !['fileName', 'filePath', 'fileSize', 'modelType'].includes(key))) return null;
  const fileName = typeof input.fileName === 'string' ? input.fileName.trim() : '';
  const relativePath = normalizeThreeDModelRelativePath(fileName);
  const filePath = typeof input.filePath === 'string' ? input.filePath : '';
  const modelType = typeof input.modelType === 'string' ? input.modelType : '';
  const fileSize = Number(input.fileSize);
  if (
    !fileName
    || fileName.length > 255
    || !relativePath
    || filePath !== expectedPath
    || modelType !== expectedType
    || !Number.isSafeInteger(fileSize)
    || fileSize <= 0
    || fileSize !== Number(expectedSize)
  ) return null;
  try {
    if (new URL(filePath).protocol !== 'https:') return null;
  } catch {
    return null;
  }
  return { fileName, relativePath, filePath, fileSize, modelType };
}

function serializeLibraryModel(model: ModelWithFiles, viewerUserId: string) {
  return {
    id: model.id,
    modelName: model.modelName,
    modelType: model.modelType,
    filePath: model.filePath,
    fileSize: model.fileSize,
    thumbnailUrl: model.thumbnailUrl,
    imageTopViewUrl: model.imageTopViewUrl,
    usedByPlants: model.usedByPlants,
    usedByCharacters: model.usedByCharacters,
    scale: model.scale,
    rotationY: model.rotationY,
    offsetX: model.offsetX,
    offsetY: model.offsetY,
    offsetZ: model.offsetZ,
    hasLOD: model.hasLOD,
    lodLevels: model.lodLevels,
    animations: model.animations,
    defaultAnimation: model.defaultAnimation,
    hasExternalFiles: model.hasExternalFiles,
    textureCount: model.textureCount,
    metadata: modelLibraryRenderingMetadata(model),
    mainModelFileId: model.mainModelFileId,
    isActive: model.isActive,
    status: model.status,
    isDefault: model.isDefault,
    isPublic: model.isPublic,
    isLibraryItem: model.isLibraryItem,
    canManage: model.userId === viewerUserId,
    categories: model.isPublic && model.isLibraryItem ? model.categories : model.categories.map(
      ({ id, name, slug, parentId }) => ({ id, name, slug, parentId }),
    ),
    materialAssignments: model.materialAssignments,
    libraryReadiness: createThreeDModelLibraryReadiness(model),
    files: model.files.map((file) => ({
      id: file.id,
      fileName: file.fileName,
      relativePath: file.relativePath || file.fileName,
      fileType: file.fileType,
      textureType: file.textureType,
      filePath: file.filePath,
      fileSize: file.fileSize,
      isBinaryBuffer: file.isBinaryBuffer,
      loadOrder: file.loadOrder,
    })),
  };
}

// ============================================
// GET /api/threed/models - List ThreeD Models
// Query Parameters:
//   - id (optional): Get a single model
//   - modelType (optional): Filter by model type
//   - status (optional): Filter by model status
//   - isActive (optional): Filter by active status
//   - scope=library: Public non-Character models eligible for direct placement
//   - view=selector: Paginated identity-only choices, alphabetically ordered
//   - category (optional): Filter by assigned category slug
//   - search (optional): Search by modelName or modelType
//   - limit (optional): Number of records (default: 50)
//   - offset (optional): Number of records to skip (default: 0)
//   - sort/direction (optional): allowlisted column and asc/desc; ID breaks ties
// ============================================
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const modelType = searchParams.get('modelType');
    const status = searchParams.get('status');
    const isActive = searchParams.get('isActive');
    const search = searchParams.get('search');
    const scope = searchParams.get('scope');
    const category = searchParams.get('category')?.trim().toLowerCase();
    let listQuery;
    let missingFilters;
    try { listQuery = parseModelListQuery(searchParams); missingFilters = parseModelMissingFilters(searchParams); }
    catch (error) { return NextResponse.json({ success: false, error: error instanceof Error ? error.message : 'Invalid pagination' }, { status: 400 }); }
    const { limit, offset, sort, direction } = listQuery;

    const userId = session.user.id;

    // Retry only Model reads; authentication and all mutations stay outside recovery.
    return await retryDisconnectedRead(async () => {

    // Get a single model by ID
    if (id) {
      const [model] = await db
        .select(modelSelection())
        .from(threedModels)
        .where(
          and(
            eq(threedModels.id, parseInt(id)),
            or(
              eq(threedModels.userId, userId),
              publicModelLibraryConditions(),
            ),
          )
        )
        .limit(1);

      if (!model) {
        return NextResponse.json(
          { success: false, error: 'Model not found' },
          { status: 404 }
        );
      }

      // ✅ Fetch related model files
      const files = await db
        .select()
        .from(threedModelFiles)
        .where(eq(threedModelFiles.modelId, model.id))
        .orderBy(threedModelFiles.loadOrder);

      const [categoriesByModel, materialAssignments] = await Promise.all([
        loadCategoriesByModelIds([model.id]),
        loadMaterialAssignments(model.id),
      ]);
      const modelWithFiles = { ...model, files: files || [], categories: categoriesByModel.get(model.id) ?? [], materialAssignments };
      const canManage = model.userId === userId;
      // Only the owner can use unassigned library Textures as filename fallbacks.
      // Public viewers receive only the Model's explicitly associated resources.
      const textureFallbacks = canManage && model.modelType === 'fbx'
        ? await db.select({ fileName: threedModelTextures.fileName, filePath: threedModelTextures.filePath, isActive: threedModelTextures.isActive })
          .from(threedModelTextures).where(and(eq(threedModelTextures.userId, userId), eq(threedModelTextures.isActive, true)))
        : [];

      return NextResponse.json({
        success: true,
        data: canManage
          ? { ...modelWithFiles, textureFallbacks }
          : serializeLibraryModel(modelWithFiles, userId),
      });
    }

    type ModelType = (typeof threedModels.$inferSelect)['modelType'];
    type ModelStatus = NonNullable<(typeof threedModels.$inferSelect)['status']>;
    const conditions: SQL[] = scope === 'library'
      ? [
          eq(threedModels.isActive, true),
          eq(threedModels.status, 'active'),
          sql`${threedModels.usedByCharacters} IS NOT TRUE`,
          or(
            eq(threedModels.userId, userId),
            publicModelLibraryConditions(),
          )!,
        ]
      : [eq(threedModels.userId, userId)];

    // ✅ Apply filters
    if (modelType) {
      conditions.push(eq(threedModels.modelType, modelType as ModelType));
    }

    if (status) {
      conditions.push(eq(threedModels.status, status as ModelStatus));
    }

    if (isActive !== null) {
      conditions.push(eq(threedModels.isActive, isActive === 'true'));
    }

    if (search) {
      conditions.push(
        or(
          sql`${threedModels.modelName} ILIKE ${`%${search}%`}`,
          sql`${threedModels.modelType}::text ILIKE ${`%${search}%`}`,
        )!
      );
    }

    if (category) {
      conditions.push(sql`exists (
        select 1
        from ${threedModelCategoryAssignments}
        inner join ${threedModelCategories}
          on ${threedModelCategories.id} = ${threedModelCategoryAssignments.categoryId}
        where ${threedModelCategoryAssignments.modelId} = ${threedModels.id}
          and ${threedModelCategories.slug} = ${category}
          and ${threedModelCategories.isActive} = true
      )`);
    }

    if (missingFilters.missingTextures) conditions.push(sql`not exists (
      select 1 from ${threedModelMaterialAssignments}
      where ${threedModelMaterialAssignments.modelId} = ${threedModels.id}
        and ${threedModelMaterialAssignments.userId} = ${threedModels.userId}
    )`);
    if (missingFilters.missingThumbnail) conditions.push(sql`nullif(trim(${threedModels.thumbnailUrl}), '') is null`);
    if (missingFilters.missingTopView) conditions.push(sql`nullif(trim(to_jsonb(${threedModels})->>'image_top_view_url'), '') is null`);

    const where = and(...conditions);

    // ✅ Get total count for pagination
    const [countResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(threedModels)
      .where(where);

    const total = Number(countResult?.count ?? 0);
    // Dropdowns need identity only, not every file and material in the catalog.
    if (searchParams.get('view') === 'selector') {
      const models = await db.select({
        id: threedModels.id,
        modelName: threedModels.modelName,
        modelType: threedModels.modelType,
      }).from(threedModels).where(where)
        .orderBy(asc(threedModels.modelName), asc(threedModels.id)).limit(limit).offset(offset);
      return NextResponse.json({ success: true, data: models, pagination: { limit, offset, total } });
    }
    const selection = modelSelection();
    const sortFields = {
      name: sql`lower(${threedModels.modelName})`,
      type: sql`${threedModels.modelType}::text`,
      status: sql`${threedModels.status}::text`,
      active: sql`case when ${threedModels.isActive} then 'Active' else 'Inactive' end`,
      size: selection.fileSize.sql,
      createdAt: threedModels.createdAt,
      category: sql`coalesce((select string_agg(lower(c.name), ', ' order by c.sort_order, c.name)
        from ${threedModelCategoryAssignments} a join ${threedModelCategories} c on c.id = a.category_id
        where a.model_id = ${threedModels.id}), '')`,
      options: sql`concat_ws(', ', case when ${threedModels.isDefault} then 'Default' end,
        case when ${threedModels.isPublic} then 'Public' end, case when ${threedModels.isLibraryItem} then 'Library' end,
        case when ${threedModels.usedByPlants} then 'Plants' end, case when ${threedModels.usedByCharacters} then 'Characters' end)`,
    };
    const ordering = direction === 'asc' ? asc(sortFields[sort]) : desc(sortFields[sort]);

    // ✅ Get paginated results
    const results = await db
      .select(modelSelection())
      .from(threedModels)
      .where(where)
      .orderBy(sort === 'size' ? sql`${ordering} nulls last` : ordering, asc(threedModels.id))
      .limit(limit)
      .offset(offset);

    const modelIds = results.map((model) => model.id);
    const categoriesByModel = await loadCategoriesByModelIds(modelIds);
    const files = modelIds.length === 0 ? [] : await db.select().from(threedModelFiles)
      .where(inArray(threedModelFiles.modelId, modelIds))
      .orderBy(asc(threedModelFiles.loadOrder), asc(threedModelFiles.id));
    const filesByModel = new Map<number, typeof files>();
    for (const file of files) {
      if (file.modelId === null) continue;
      const modelFiles = filesByModel.get(file.modelId) ?? [];
      modelFiles.push(file);
      filesByModel.set(file.modelId, modelFiles);
    }
    const assignmentsByModel = await loadMaterialAssignmentsByModelIds(modelIds);
    const modelsWithFiles = results.map((model) => ({
      ...model,
      files: filesByModel.get(model.id) ?? [],
      categories: categoriesByModel.get(model.id) ?? [],
      materialAssignments: assignmentsByModel.get(model.id) ?? [],
    }));

    return NextResponse.json({
      success: true,
      data: scope === 'library'
        ? modelsWithFiles.map((model) => serializeLibraryModel(model, userId))
        : modelsWithFiles,
      pagination: {
        limit,
        offset,
        total,
      },
    });
    });
  } catch (error) {
    console.error('Error fetching models', { errorName: error instanceof Error ? error.name : 'UnknownError' });
    console.error('Database connection diagnostic:', JSON.stringify(databaseConnectionDiagnostic(error)));
    return NextResponse.json(
      { success: false, error: 'Failed to fetch models' },
      { status: 500 }
    );
  }
}

// ============================================
// POST /api/threed/models - Create ThreeD Model
// ============================================
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      modelName,
      modelType,
      filePath,
      fileSize,
      thumbnailUrl,
      usedByPlants,
      usedByCharacters,
      scale,
      rotationY,
      offsetX,
      offsetY,
      offsetZ,
      hasLOD,
      lodLevels,
      animations,
      defaultAnimation,
      isActive,
      status,
      isDefault,
      isPublic,
      isLibraryItem,
      uploadedBy,
      metadata,
      categoryIds: requestedCategoryIds,
      primaryFile: requestedPrimaryFile,
    } = body;

    if (metadata !== undefined && !validModelLightBoost(metadata)) {
      return NextResponse.json({ success: false, error: 'Light boost must be between 0 and 1' }, { status: 400 });
    }

    // ✅ Validate required fields
    if (!modelName) {
      return NextResponse.json(
        { success: false, error: 'Missing required field: modelName' },
        { status: 400 }
      );
    }

    if (!modelType) {
      return NextResponse.json(
        { success: false, error: 'Missing required field: modelType' },
        { status: 400 }
      );
    }

    if (!validModelSource(metadata ?? {})) return NextResponse.json({ success: false, error: 'Invalid Model source' }, { status: 400 });
    const fileFreeShape = readModelSource({ modelType, filePath, metadata, usedByCharacters }) === 'shape';
    if (fileFreeShape && metadata?.fallbackShape !== undefined
      && !MODEL_FALLBACK_SHAPES.includes(metadata.fallbackShape)) {
      return NextResponse.json({ success: false, error: 'Invalid procedural Model shape' }, { status: 400 });
    }

    if (!filePath && !fileFreeShape) {
      return NextResponse.json(
        { success: false, error: 'Missing required field: filePath' },
        { status: 400 }
      );
    }

    const userId = session.user.id;
    const categoryIds = await validateOwnedCategoryIds(userId, requestedCategoryIds);
    if (categoryIds === null) {
      return NextResponse.json(
        { success: false, error: 'One or more Model categories are invalid' },
        { status: 400 },
      );
    }
    const normalizedThumbnailUrl = normalizeThumbnailUrl(thumbnailUrl);
    if (thumbnailUrl !== undefined && normalizedThumbnailUrl === undefined) {
      return NextResponse.json(
        { success: false, error: 'Thumbnail URL must be an HTTPS JPG, PNG, or WebP image' },
        { status: 400 },
      );
    }
    const primaryFile = normalizePendingPrimaryFile(
      requestedPrimaryFile,
      filePath,
      modelType,
      fileSize,
    );
    if ((!primaryFile && !fileFreeShape) || (fileFreeShape && requestedPrimaryFile != null)) {
      return NextResponse.json(
        { success: false, error: 'Uploaded primary Model file does not match this Model configuration' },
        { status: 400 },
      );
    }

    await ensureTableSequence('threed_models');
    if (primaryFile) await ensureTableSequence('threed_model_files');

    const newModel = await db.transaction(async (tx) => {
      const [createdModel] = await tx.insert(threedModels).values({
        userId,
        modelName,
        modelType,
        thumbnailUrl: normalizedThumbnailUrl ?? null,
        usedByPlants: usedByPlants ?? false,
        usedByCharacters: usedByCharacters ?? false,
        scale: scale || '1.0',
        rotationY: rotationY || '0.0',
        offsetX: offsetX || '0.0',
        offsetY: offsetY || '0.0',
        offsetZ: offsetZ || '0.0',
        hasLOD: hasLOD ?? false,
        lodLevels: lodLevels || {},
        animations: animations || [],
        defaultAnimation: defaultAnimation || null,
        hasExternalFiles: Boolean(primaryFile) || (Array.isArray(body.files) && body.files.length > 0),
        textureCount: Array.isArray(body.files)
          ? body.files.filter((file: { fileType?: unknown }) => file?.fileType === 'texture').length
          : 0,
        mainModelFileId: null,
        isActive: isActive ?? true,
        status: status || 'active',
        isDefault: isDefault ?? false,
        isPublic: isPublic ?? false,
        isLibraryItem: isLibraryItem ?? false,
        uploadedBy: uploadedBy || null,
        metadata: metadata || {},
      }).returning();

      let completedModel = createdModel;

      if (categoryIds && categoryIds.length > 0) {
        await tx.insert(threedModelCategoryAssignments).values(categoryIds.map((categoryId) => ({
          userId,
          modelId: createdModel.id,
          categoryId,
        })));
      }

      if (primaryFile) {
        const [createdFile] = await tx.insert(threedModelFiles).values({
          userId,
          modelId: createdModel.id,
          fileName: primaryFile.fileName,
          relativePath: primaryFile.relativePath,
          fileType: 'model',
          textureType: null,
          filePath: primaryFile.filePath,
          fileSize: primaryFile.fileSize,
          isBinaryBuffer: false,
          loadOrder: 0,
        }).returning();
        const [synchronizedModel] = await tx.update(threedModels).set({
          hasExternalFiles: true,
          mainModelFileId: createdFile.id,
          updatedAt: new Date(),
        }).where(and(
          eq(threedModels.id, createdModel.id),
          eq(threedModels.userId, userId),
        )).returning();
        completedModel = synchronizedModel;
      }

      if (Array.isArray(body.files) && body.files.length > 0) {
        for (const file of body.files) {
          await tx.insert(threedModelFiles).values({
            userId,
            modelId: createdModel.id,
            fileName: file.fileName,
            fileType: file.fileType,
            textureType: file.textureType || null,
            filePath: file.filePath,
            fileSize: file.fileSize || null,
            isBinaryBuffer: file.isBinaryBuffer || false,
            loadOrder: file.loadOrder || 0,
          });
        }
      }
      if (normalizedThumbnailUrl) {
        await attachModelThumbnail(tx, userId, createdModel.id, normalizedThumbnailUrl);
      }
      return completedModel;
    });

    return NextResponse.json({
      success: true,
      data: (await db.select(modelSelection()).from(threedModels).where(eq(threedModels.id, newModel.id)))[0],
      message: 'Model created successfully',
    });
  } catch (error) {
    console.error('Error creating model:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to create model' },
      { status: 500 }
    );
  }
}

// ============================================
// POST /api/threed/models/files - Add file to a model
// ============================================
export async function POST_files(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { modelId, fileName, fileType, textureType, filePath, fileSize, isBinaryBuffer, loadOrder } = body;

    if (!modelId || !fileName || !fileType || !filePath) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: modelId, fileName, fileType, filePath' },
        { status: 400 }
      );
    }

    const userId = session.user.id;

    // ✅ Verify model exists and belongs to user
    const [model] = await db
      .select(modelSelection())
      .from(threedModels)
      .where(
        and(
          eq(threedModels.id, parseInt(modelId)),
          eq(threedModels.userId, userId)
        )
      )
      .limit(1);

    if (!model) {
      return NextResponse.json(
        { success: false, error: 'Model not found' },
        { status: 404 }
      );
    }

    await ensureTableSequence('threed_model_files');

    const [newFile] = await db
      .insert(threedModelFiles)
      .values({
        userId,
        modelId: parseInt(modelId),
        fileName,
        fileType,
        textureType: textureType || null,
        filePath,
        fileSize: fileSize || null,
        isBinaryBuffer: isBinaryBuffer || false,
        loadOrder: loadOrder || 0,
      })
      .returning();

    console.log('✅ ThreeD model file added:', newFile);

    return NextResponse.json({
      success: true,
      data: newFile,
      message: 'File added to model successfully',
    });
  } catch (error) {
    console.error('Error adding file to model:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to add file to model' },
      { status: 500 }
    );
  }
}

// ============================================
// PUT /api/threed/models?id=1 - Full update
// ============================================
export async function PUT(request: NextRequest) {
  return PATCH(request);
}

// ============================================
// PATCH /api/threed/models?id=1 - Partial update
// ============================================
export async function PATCH(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Missing id parameter' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const userId = session.user.id;
    const parsedId = parseInt(id);

    if (isNaN(parsedId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid ID' },
        { status: 400 }
      );
    }

    // ✅ Verify model exists and belongs to user
    const [existing] = await db
      .select(modelSelection())
      .from(threedModels)
      .where(
        and(
          eq(threedModels.id, parsedId),
          eq(threedModels.userId, userId)
        )
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Model not found' },
        { status: 404 }
      );
    }

    const {
      id: _bodyId,
      userId: _bodyUserId,
      createdAt: _createdAt,
      categories: _categories,
      categoryIds: requestedCategoryIds,
      files: _files,
      primaryFile: requestedPrimaryFile,
      mainModelFileId: requestedPrimaryFileId,
      hasExternalFiles: _hasExternalFiles,
      textureCount: _textureCount,
      ...updates
    } = body;
    if (updates.metadata !== undefined && !validModelLightBoost(updates.metadata)) {
      return NextResponse.json({ success: false, error: 'Light boost must be between 0 and 1' }, { status: 400 });
    }
    if (updates.metadata !== undefined && !validModelSource(updates.metadata)) return NextResponse.json({ success: false, error: 'Invalid Model source' }, { status: 400 });
    const pendingPrimaryFile = normalizePendingPrimaryFile(
      requestedPrimaryFile,
      updates.filePath,
      updates.modelType,
      updates.fileSize,
    );
    if (pendingPrimaryFile === null) {
      return NextResponse.json(
        { success: false, error: 'Uploaded primary Model file does not match this Model configuration' },
        { status: 400 },
      );
    }
    // Explicit source conversion detaches geometry without deleting any resources.
    const proceduralSource = updates.modelType === 'procedural' && requestedPrimaryFileId === null && !pendingPrimaryFile;
    if (proceduralSource) {
      if ((existing.usedByCharacters || updates.usedByCharacters) && (existing.modelType !== 'procedural' || existing.mainModelFileId !== null)) {
        return NextResponse.json({ success: false, error: 'Character runtime source conversion is not supported' }, { status: 400 });
      }
      const shape = (updates.metadata ?? existing.metadata)?.fallbackShape;
      if ((shape !== undefined && !MODEL_FALLBACK_SHAPES.includes(shape))
        || (updates.filePath !== undefined && updates.filePath !== '')) {
        return NextResponse.json({ success: false, error: 'Procedural geometry requires a valid shape and no primary URL' }, { status: 400 });
      }
      updates.mainModelFileId = null;
    }
    if (!pendingPrimaryFile && requestedPrimaryFileId !== undefined && requestedPrimaryFileId !== null && requestedPrimaryFileId !== '') {
      const primaryFileId = Number(requestedPrimaryFileId);
      if (!Number.isInteger(primaryFileId) || primaryFileId <= 0) {
        return NextResponse.json({ success: false, error: 'Invalid primary Model file ID' }, { status: 400 });
      }
      const [primaryFile] = await db.select().from(threedModelFiles).where(and(
        eq(threedModelFiles.id, primaryFileId),
        eq(threedModelFiles.modelId, parsedId),
        eq(threedModelFiles.userId, userId),
        eq(threedModelFiles.fileType, 'model'),
      )).limit(1);
      if (!primaryFile) {
        return NextResponse.json(
          { success: false, error: 'Primary file must be a Model attachment owned by this Model' },
          { status: 400 },
        );
      }
      if (primaryFileId !== existing.mainModelFileId && (
        !primaryFile.filePath.trim()
        || typeof primaryFile.fileSize !== 'number'
        || !Number.isSafeInteger(primaryFile.fileSize)
        || primaryFile.fileSize <= 0
      )) {
        return NextResponse.json(
          { success: false, error: 'Primary Model file must have a saved URL and a positive file size' },
          { status: 400 },
        );
      }
      updates.mainModelFileId = primaryFile.id;
      updates.modelType = runtimeModelTypeFromFileName(primaryFile.fileName) ?? existing.modelType;
    }
    if (!proceduralSource && !pendingPrimaryFile && requestedPrimaryFileId == null && (
      (updates.filePath !== undefined && updates.filePath !== existing.filePath)
      || (updates.fileSize !== undefined && Number(updates.fileSize) !== Number(existing.fileSize))
      || (updates.modelType !== undefined && updates.modelType !== existing.modelType)
    )) {
      return NextResponse.json({ success: false, error: 'Upload or assign a primary Model File to change its URL, size or format' }, { status: 400 });
    }
    if (updates.isActive === true && !pendingPrimaryFile && !updates.mainModelFileId && !existing.filePath
      && readModelSource({ modelType: updates.modelType ?? existing.modelType, filePath: existing.filePath, metadata: updates.metadata ?? existing.metadata }) !== 'shape') {
      return NextResponse.json({ success: false, error: 'Assign a primary Model File before activation' }, { status: 400 });
    }
    const categoryIds = await validateOwnedCategoryIds(userId, requestedCategoryIds);
    if (categoryIds === null) {
      return NextResponse.json({ success: false, error: 'One or more Model categories are invalid' }, { status: 400 });
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'imageTopViewUrl')) {
      const url = updates.imageTopViewUrl;
      if (url !== null && url !== '') {
        if (typeof url !== 'string' || !/^https:\/\//i.test(url)) return NextResponse.json({ success: false, error: 'Select an attached top-view image' }, { status: 400 });
        const [image] = await db.select({ id: threedModelFiles.id }).from(threedModelFiles).where(and(eq(threedModelFiles.modelId, parsedId), eq(threedModelFiles.userId, userId), eq(threedModelFiles.filePath, url), eq(threedModelFiles.fileType, 'top-view'))).limit(1);
        if (!image) return NextResponse.json({ success: false, error: 'Top-view image must be attached to this owned Model' }, { status: 400 });
      }
      updates.imageTopViewUrl = url || null;
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'thumbnailUrl')) {
      const normalizedThumbnailUrl = normalizeThumbnailUrl(updates.thumbnailUrl);
      if (normalizedThumbnailUrl === undefined) {
        return NextResponse.json(
          { success: false, error: 'Thumbnail URL must be an HTTPS JPG, PNG, or WebP image' },
          { status: 400 },
        );
      }
      updates.thumbnailUrl = normalizedThumbnailUrl;
    }
    delete updates.filePath;
    delete updates.fileSize;
    if (pendingPrimaryFile) await ensureTableSequence('threed_model_files');
    const updated = await updateModelAndCategories(
      userId,
      parsedId,
      updates,
      categoryIds,
      pendingPrimaryFile,
    );


    return NextResponse.json({
      success: true,
      data: (await db.select(modelSelection()).from(threedModels).where(eq(threedModels.id, updated.id)))[0],
      message: 'Model updated successfully',
    });
  } catch (error) {
    console.error('Error updating model:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update model' },
      { status: 500 }
    );
  }
}

// ============================================
// DELETE /api/threed/models?id=1 - Delete model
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
    const parsedId = parseInt(id);

    if (isNaN(parsedId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid ID' },
        { status: 400 }
      );
    }

    const [existing] = await db
      .select(modelSelection())
      .from(threedModels)
      .where(and(
        eq(threedModels.id, parsedId),
        eq(threedModels.userId, userId),
      ))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Model not found' },
        { status: 404 }
      );
    }

    const attachedFiles = await db.select({ filePath: threedModelFiles.filePath })
      .from(threedModelFiles)
      .where(and(
        eq(threedModelFiles.modelId, parsedId),
        eq(threedModelFiles.userId, userId),
      ));

    const deleted = await db.transaction(async (tx) => {
      // Clear the primary reference before deleting files with an immediate FK.
      await tx.update(threedModels).set({ mainModelFileId: null }).where(and(
        eq(threedModels.id, parsedId), eq(threedModels.userId, userId),
      ));
      await tx.delete(threedModelFiles).where(and(
        eq(threedModelFiles.modelId, parsedId),
        eq(threedModelFiles.userId, userId),
      ));
      const [record] = await tx.delete(threedModels).where(and(
        eq(threedModels.id, parsedId),
        eq(threedModels.userId, userId),
      )).returning();
      return record;
    });

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'Model not found' },
        { status: 404 }
      );
    }


    const candidateBlobUrls = new Set([
      existing.filePath,
      existing.thumbnailUrl,
      ...attachedFiles.map((file) => file.filePath),
    ].filter((value): value is string => Boolean(value)));
    let deletedBlobCount = 0;
    for (const blobUrl of candidateBlobUrls) {
      if (!isOwnedThreeDBlobUrl(blobUrl, { modelId: parsedId, userId })) continue;
      const [modelReference, fileReference, textureReference] = await Promise.all([
        db.select({ id: threedModels.id }).from(threedModels)
          .where(eq(threedModels.thumbnailUrl, blobUrl)).limit(1),
        db.select({ id: threedModelFiles.id }).from(threedModelFiles)
          .where(eq(threedModelFiles.filePath, blobUrl)).limit(1),
        db.select({ id: threedModelTextures.id }).from(threedModelTextures)
          .where(eq(threedModelTextures.filePath, blobUrl)).limit(1),
      ]);
      if (modelReference.length > 0 || fileReference.length > 0 || textureReference.length > 0) continue;
      try {
        await del(blobUrl);
        deletedBlobCount += 1;
      } catch (blobError) {
        console.warn(`Failed to delete Blob after deleting ThreeD Model ${parsedId}:`, blobError);
      }
    }

    return NextResponse.json({
      success: true,
      data: deleted,
      cleanup: { deletedBlobCount },
      message: 'Model deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting model:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete model' },
      { status: 500 }
    );
  }
}

// ============================================
// DELETE /api/threed/models/files - Delete a model file
// ============================================
export async function DELETE_files(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const fileId = searchParams.get('fileId');

    if (!fileId) {
      return NextResponse.json(
        { success: false, error: 'Missing fileId parameter' },
        { status: 400 }
      );
    }

    const userId = session.user.id;
    const parsedFileId = parseInt(fileId);

    if (isNaN(parsedFileId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid file ID' },
        { status: 400 }
      );
    }

    const [deleted] = await db
      .delete(threedModelFiles)
      .where(
        and(
          eq(threedModelFiles.id, parsedFileId),
          eq(threedModelFiles.userId, userId)
        )
      )
      .returning();

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'File not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: deleted,
      message: 'File deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting model file:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete model file' },
      { status: 500 }
    );
  }
}
