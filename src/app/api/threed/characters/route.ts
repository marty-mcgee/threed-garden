import { characterLibraryConditions, publicCharacterLibraryConditions } from '@/libraries/services/threed/characters/character-library-query';
import { modelLibraryRenderingMetadata, publicModelLibraryConditions } from '@/libraries/services/threed/models/model-library-public';
import { parseCharacterListQuery } from '@/libraries/services/threed/characters/character-list-query';
import { modelSelection, type ResolvedModel } from '@/libraries/services/threed/models/model-primary-file';
// app/api/threed/characters/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { 
  characterStatusEnum,
  characterTypeEnum,
  threedCharacters,
  threedModels,
} from '@/libraries/schema/threed';
import { eq, and, asc, desc, inArray, exists, or, sql, type SQL } from 'drizzle-orm';
import { ensureTableSequence } from '@/libraries/db/sequence';
import { resolveThreeDCharacterLibraryAccess } from '@/libraries/services/threed/characters/character-library-access-core';

function accessibleCharacterModel(model: ResolvedModel | null, userId: string) {
  if (!model || model.userId === userId) return model;
  if (!model.isPublic || !model.isLibraryItem || !model.isActive || model.status !== 'active') return null;
  const { id, modelName, modelType, filePath, thumbnailUrl, isActive, status, usedByCharacters, scale } = model;
  return { id, modelName, modelType, filePath, thumbnailUrl, isActive, status, usedByCharacters, scale,
    metadata: modelLibraryRenderingMetadata(model) };
}

// Normalize an incoming character body so empty-string/nullable optional fields
// don't collide with enum/decimal/integer column types (e.g. '' for an enum fails).
function normalizeCharacterBody(body: Record<string, any>) {
  const out: Record<string, any> = { ...body };

  // Optional fields whose empty string must become NULL.
  const nullableKeys = [
    'description',
    'defaultAnimation',
    'movementPattern',
    'movementRadius',
    'followTarget',
    'interactionMessage',
    'soundEffect',
    'activeStartHour',
    'activeEndHour',
    'teleportInterval',
    'colorTint',
  ];
  for (const key of nullableKeys) {
    if (out[key] === '' || out[key] === undefined) out[key] = null;
  }

  // Array columns must always be arrays (some records contain `{}` instead of `[]`).
  for (const key of ['animations', 'patrolWaypoints', 'teleportPositions']) {
    if (!Array.isArray(out[key])) out[key] = [];
  }

  // modelId is an integer foreign key.
  if (out.modelId === '' || out.modelId === undefined || out.modelId === null) {
    out.modelId = null;
  } else {
    out.modelId = parseInt(out.modelId);
  }

  return out;
}

// ============================================
// GET /api/threed/characters - List ThreeD Characters
// Query Parameters:
//   - id (optional): Get a single character
//   - status (optional): Filter by character status
//   - type (optional): Filter by character type
//   - isActive (optional): Filter by active status
//   - scope=library: List owned Characters and public templates eligible for Garden/Ecctrl placement
//   - search (optional): Search by name, characterId, or description
//   - limit (optional): Number of records (default: 50)
//   - offset (optional): Number of records to skip (default: 0)
// ============================================
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const status = searchParams.get('status');
    const type = searchParams.get('type');
    const scope = searchParams.get('scope');

    const userId = session.user.id;

    // Get a single character by ID
    if (id) {
      if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
        return NextResponse.json({ success: false, error: 'Invalid Character ID' }, { status: 400 });
      }
      const [character] = await db
        .select()
        .from(threedCharacters)
        .where(
          and(
            eq(threedCharacters.id, parseInt(id)),
            eq(threedCharacters.userId, userId)
          )
        )
        .limit(1);

      if (!character) {
        return NextResponse.json(
          { success: false, error: 'Character not found' },
          { status: 404 }
        );
      }

      // ✅ Fetch related model info if available
      const [model] = character.modelId ? await db
        .select(modelSelection())
        .from(threedModels)
        .where(eq(threedModels.id, character.modelId))
        .limit(1) : [];

      return NextResponse.json({
        success: true,
        data: {
          ...character,
          model: accessibleCharacterModel(model ?? null, userId),
        },
      });
    }

    let query;
    try {
      query = parseCharacterListQuery(searchParams);
      if (status && !(characterStatusEnum.enumValues as readonly string[]).includes(status)) throw new Error('Invalid status');
      if (type && !(characterTypeEnum.enumValues as readonly string[]).includes(type)) throw new Error('Invalid type');
    } catch (error) {
      return NextResponse.json({ success: false, error: error instanceof Error ? error.message : 'Invalid query' }, { status: 400 });
    }
    const { limit, offset, sort, direction, search, isActive } = query;
    const fields = { name: sql`lower(${threedCharacters.name})`, characterId: threedCharacters.characterId, type: threedCharacters.type, position: sql`(${threedCharacters.positionX}, ${threedCharacters.positionZ})`, status: threedCharacters.status, active: threedCharacters.isActive, createdAt: threedCharacters.createdAt };

    type CharacterStatus = NonNullable<(typeof threedCharacters.$inferSelect)['status']>;
    type CharacterType = NonNullable<(typeof threedCharacters.$inferSelect)['type']>;
    const owned = eq(threedCharacters.userId, userId);
    const conditions: SQL[] = scope === 'library'
      ? [exists(db.select({ id: threedModels.id }).from(threedModels).where(and(
        eq(threedModels.id, threedCharacters.modelId),
        characterLibraryConditions(),
        or(
          and(owned, or(eq(threedModels.userId, userId), publicModelLibraryConditions())),
          publicCharacterLibraryConditions(),
        ),
      )))]
      : [owned];

    // ✅ Apply filters
    if (status) {
      conditions.push(eq(threedCharacters.status, status as CharacterStatus));
    }

    if (type) {
      conditions.push(eq(threedCharacters.type, type as CharacterType));
    }

    if (isActive !== null) {
      conditions.push(eq(threedCharacters.isActive, isActive === 'true'));
    }

    if (search) {
      conditions.push(
        sql`(${threedCharacters.name} ILIKE ${`%${search}%`} OR
            (${owned} AND (${threedCharacters.characterId} ILIKE ${`%${search}%`} OR
            ${threedCharacters.description} ILIKE ${`%${search}%`})))`
      );
    }

    const where = and(...conditions);

    // ✅ Get total count for pagination
    const [countResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(threedCharacters)
      .where(where);

    const total = Number(countResult?.count || 0);

    // ✅ Get paginated results
    const results = await db
      .select()
      .from(threedCharacters)
      .where(where)
      .orderBy(direction === 'asc' ? asc(fields[sort]) : desc(fields[sort]), asc(threedCharacters.id))
      .limit(limit)
      .offset(offset);

    const modelIds = [...new Set(results.flatMap(character => character.modelId ? [character.modelId] : []))];
    const relatedModels = modelIds.length ? await db.select(modelSelection()).from(threedModels).where(inArray(threedModels.id, modelIds)) : [];
    const modelsById = new Map(relatedModels.map(model => [model.id, model]));
    const charactersWithModels = results.map(character => ({
      ...character,
      model: accessibleCharacterModel(character.modelId ? modelsById.get(character.modelId) ?? null : null, userId),
    }));
    const responseCharacters = scope === 'library'
      ? charactersWithModels.flatMap(({ id, name, type, isMovable, movementType, scale, scaleMultiplier, userId: owner, ...character }) => {
        const libraryAccess = resolveThreeDCharacterLibraryAccess({ ...character, id, isMovable }, character.model);
        if (!libraryAccess.eligible) return [];
        return [{
          id,
          name,
          type,
          isMovable,
          movementType,
          scale,
          scaleMultiplier,
          thumbnailUrl: character.model?.thumbnailUrl ?? null,
          canManage: owner === userId,
          libraryAccess,
        }];
      })
      : charactersWithModels;

    return NextResponse.json({
      success: true,
      data: responseCharacters,
      pagination: {
        limit,
        offset,
        total,
      },
    });
  } catch (error) {
    console.error('Error fetching characters:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch characters' },
      { status: 500 }
    );
  }
}

// ============================================
// POST /api/threed/characters - Create ThreeD Character
// ============================================
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    console.log('📝 POST /api/threed/characters - Request body:', body);

    const {
      characterId,
      name,
      description,
      type,
      isActive,
      status,
      modelId,
      animations,
      defaultAnimation,
      animationSpeed,
      isMovable,
      movementType,
      movementPattern,
      movementRadius,
      movementSpeed,
      patrolWaypoints,
      followTarget,
      followDistance,
      teleportPositions,
      teleportInterval,
      interactable,
      interactionMessage,
      soundEffect,
      defaultEmote,
      emoteOnInteract,
      activeStartHour,
      activeEndHour,
      weatherSensitivity,
      positionX,
      positionY,
      positionZ,
      rotation,
      scale,
      scaleMultiplier,
      colorTint,
      visible,
      visibleDistance,
      metadata,
    } = body;

    // ✅ Validate required fields
    if (!characterId) {
      return NextResponse.json(
        { success: false, error: 'Missing required field: characterId' },
        { status: 400 }
      );
    }

    if (!name) {
      return NextResponse.json(
        { success: false, error: 'Missing required field: name' },
        { status: 400 }
      );
    }

    const userId = session.user.id;

    // ✅ Verify model exists if provided
    if (modelId) {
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
    }

    // ✅ Check if characterId already exists
    const [existing] = await db
      .select()
      .from(threedCharacters)
      .where(
        and(
          eq(threedCharacters.characterId, characterId),
          eq(threedCharacters.userId, userId)
        )
      )
      .limit(1);

    if (existing) {
      return NextResponse.json(
        { success: false, error: 'Character ID already exists' },
        { status: 409 }
      );
    }

    await ensureTableSequence('threed_characters');

    const [newCharacter] = await db
      .insert(threedCharacters)
      .values({
        userId,
        characterId,
        name,
        description: description || null,
        type: type || 'animal',
        isActive: isActive ?? true,
        status: status || 'active',
        modelId: modelId || null,
        animations: animations || [],
        defaultAnimation: defaultAnimation || null,
        animationSpeed: animationSpeed || '1.0',
        isMovable: isMovable ?? false,
        movementType: movementType || 'stationary',
        movementPattern: movementPattern || null,
        movementRadius: movementRadius || null,
        movementSpeed: movementSpeed || '0.5',
        patrolWaypoints: patrolWaypoints || [],
        followTarget: followTarget || null,
        followDistance: followDistance || '2.0',
        teleportPositions: teleportPositions || [],
        teleportInterval: teleportInterval || null,
        interactable: interactable ?? true,
        interactionMessage: interactionMessage || null,
        soundEffect: soundEffect || null,
        defaultEmote: defaultEmote || 'none',
        emoteOnInteract: emoteOnInteract || 'happy',
        activeStartHour: activeStartHour || null,
        activeEndHour: activeEndHour || null,
        weatherSensitivity: weatherSensitivity || 'all',
        positionX: positionX || '0',
        positionY: positionY || '0',
        positionZ: positionZ || '0',
        rotation: rotation || '0',
        scale: scale || '1',
        scaleMultiplier: scaleMultiplier || '1',
        colorTint: colorTint || null,
        visible: visible ?? true,
        visibleDistance: visibleDistance || '30.0',
        metadata: metadata || {},
      })
      .returning();

    console.log('✅ ThreeD character created:', newCharacter);

    return NextResponse.json({
      success: true,
      data: newCharacter,
      message: 'Character created successfully',
    });
  } catch (error) {
    console.error('Error creating character:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to create character' },
      { status: 500 }
    );
  }
}

// ============================================
// PUT /api/threed/characters?id=1 - Full update
// ============================================
export async function PUT(request: NextRequest) {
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

    // ✅ Verify character exists and belongs to user
    const [existing] = await db
      .select()
      .from(threedCharacters)
      .where(
        and(
          eq(threedCharacters.id, parsedId),
          eq(threedCharacters.userId, userId)
        )
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Character not found' },
        { status: 404 }
      );
    }

    // ✅ Verify model exists if provided
    if (body.modelId && Number(body.modelId) !== existing.modelId) {
      const [model] = await db
        .select(modelSelection())
        .from(threedModels)
        .where(
          and(
            eq(threedModels.id, parseInt(body.modelId)),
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
    }

    const [updated] = await db
      .update(threedCharacters)
      .set({
        ...normalizeCharacterBody(body),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(threedCharacters.id, parsedId),
          eq(threedCharacters.userId, userId)
        )
      )
      .returning();

    console.log('✅ ThreeD character updated:', updated);

    return NextResponse.json({
      success: true,
      data: updated,
      message: 'Character updated successfully',
    });
  } catch (error) {
    console.error('Error updating character:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update character' },
      { status: 500 }
    );
  }
}

// ============================================
// PATCH /api/threed/characters?id=1 - Partial update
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

    // ✅ Verify character exists and belongs to user
    const [existing] = await db
      .select()
      .from(threedCharacters)
      .where(
        and(
          eq(threedCharacters.id, parsedId),
          eq(threedCharacters.userId, userId)
        )
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Character not found' },
        { status: 404 }
      );
    }

    // ✅ Verify model exists if provided
    if (body.modelId && Number(body.modelId) !== existing.modelId) {
      const [model] = await db
        .select(modelSelection())
        .from(threedModels)
        .where(
          and(
            eq(threedModels.id, parseInt(body.modelId)),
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
    }

    const [updated] = await db
      .update(threedCharacters)
      .set({
        ...normalizeCharacterBody(body),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(threedCharacters.id, parsedId),
          eq(threedCharacters.userId, userId)
        )
      )
      .returning();

    console.log('✅ ThreeD character patched:', updated);

    return NextResponse.json({
      success: true,
      data: updated,
      message: 'Character updated successfully',
    });
  } catch (error) {
    console.error('Error updating character:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update character' },
      { status: 500 }
    );
  }
}

// ============================================
// DELETE /api/threed/characters?id=1 - Delete character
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

    const [deleted] = await db
      .delete(threedCharacters)
      .where(
        and(
          eq(threedCharacters.id, parsedId),
          eq(threedCharacters.userId, userId)
        )
      )
      .returning();

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'Character not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: deleted,
      message: 'Character deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting character:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete character' },
      { status: 500 }
    );
  }
}
