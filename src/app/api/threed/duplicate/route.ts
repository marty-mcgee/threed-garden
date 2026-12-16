import { copy as copyBlob } from '@vercel/blob';
import { createThreeDBlobPath, isOwnedTextureBlob } from '@/libraries/services/threed/models/model-blob-paths';
import { createHash, randomUUID } from 'node:crypto';
import { and, desc, eq, or } from 'drizzle-orm';
import { auth } from '@/libraries/auth';
import { db, type Transaction } from '@/libraries/db/client';
import { project, projectThreed } from '@/libraries/schema/project';
import { threed, threedScenarios, threedModelTextures, threedModels, threedCharacters, threedTerrains, threedTerrainRevisions, threedModelFiles, threedModelMaterialAssignments, threedModelCategoryAssignments, threedModelAnimationAssignments, threedCharacterModels, threedCharacterAnimationAssignments } from '@/libraries/schema/threed';
import { characterLibraryConditions, publicCharacterLibraryConditions } from '@/libraries/services/threed/characters/character-library-query';
import { modelLibraryRenderingMetadata, publicModelLibraryConditions } from '@/libraries/services/threed/models/model-library-public';
import { copyAssociatedAlbums } from '@/libraries/services/project/duplicate-project-assignments';

import { completeDuplicate, DuplicateError as CopyError, reserveDuplicate } from '@/libraries/services/threed/duplication-receipt';

async function copyModel(tx: Transaction, owner: string, source: number, name: string) {
  const [row] = await tx.select().from(threedModels).where(and(
    eq(threedModels.id, source),
    or(eq(threedModels.userId, owner), publicModelLibraryConditions()),
  )).for('share');
  if (!row) throw new CopyError('Model not found.', 404);
  const { id, createdAt, updatedAt, uploadedAt, ...settings } = row;
  const ownsSource = row.userId === owner;
  const [copy] = await tx.insert(threedModels).values({
    ...settings,
    userId: owner,
    ...(!ownsSource && { metadata: modelLibraryRenderingMetadata(row), uploadedBy: null }),
    modelName: name,
    mainModelFileId: null,
    isPublic: false,
    isLibraryItem: false,
    isDefault: false,
    usedByCharacters: false,
    usedByPlants: false,
  }).returning({ id: threedModels.id });
  const ids = new Map<number, number>();
  const files = row.userId ? await tx.select().from(threedModelFiles).where(and(
    eq(threedModelFiles.modelId, source), eq(threedModelFiles.userId, row.userId),
  )).for('share') : [];
  for (const { id, createdAt, updatedAt, ...file } of files) {
    const [saved] = await tx.insert(threedModelFiles).values({
      ...file, userId: owner, modelId: copy.id, ...(!ownsSource && { metadata: {} }),
    }).returning({ id: threedModelFiles.id });
    ids.set(id, saved.id);
  }
  if (row.mainModelFileId !== null) {
    const primary = ids.get(row.mainModelFileId);
    if (!primary) throw new CopyError('Review the Model primary File before duplicating.', 409);
    await tx.update(threedModels).set({ mainModelFileId: primary }).where(eq(threedModels.id, copy.id));
  }
  if (!ownsSource) {
    if (row.userId) {
      // Only assigned textures are part of the public Model. Reuse the URL
      // while giving the new owner their own Texture and assignment records.
      const textures = await tx.select({
        targetKey: threedModelMaterialAssignments.targetKey,
        channel: threedModelMaterialAssignments.channel,
        texture: threedModelTextures,
      }).from(threedModelMaterialAssignments).innerJoin(threedModelTextures, and(
        eq(threedModelTextures.id, threedModelMaterialAssignments.textureId),
        eq(threedModelTextures.userId, row.userId),
      )).where(and(eq(threedModelMaterialAssignments.modelId, source), eq(threedModelMaterialAssignments.userId, row.userId))).for('share');
      const textureIds = new Map<number, number>();
      for (const { targetKey, channel, texture } of textures) {
        let textureId = textureIds.get(texture.id);
        if (!textureId) {
          const { id, userId, metadata, createdAt, updatedAt, ...fields } = texture;
          const [saved] = await tx.insert(threedModelTextures).values({ ...fields, userId: owner })
            .onConflictDoNothing({ target: [threedModelTextures.userId, threedModelTextures.filePath] })
            .returning({ id: threedModelTextures.id });
          const [existing] = saved ? [] : await tx.select({ id: threedModelTextures.id }).from(threedModelTextures)
            .where(and(eq(threedModelTextures.userId, owner), eq(threedModelTextures.filePath, texture.filePath)));
          textureId = saved?.id ?? existing?.id;
          if (!textureId) throw new CopyError('Unable to confirm the Texture copy. Retry the same request.', 503);
          textureIds.set(texture.id, textureId);
        }
        await tx.insert(threedModelMaterialAssignments).values({ userId: owner, modelId: copy.id, textureId, targetKey, channel });
      }
    }
    return copy.id;
  }
  for (const { id, createdAt, updatedAt, ...link } of await tx.select().from(threedModelMaterialAssignments).where(and(eq(threedModelMaterialAssignments.modelId, source), eq(threedModelMaterialAssignments.userId, owner)))) {
    await tx.insert(threedModelMaterialAssignments).values({ ...link, modelId: copy.id });
  }
  for (const { id, createdAt, updatedAt, ...link } of await tx.select().from(threedModelCategoryAssignments).where(and(eq(threedModelCategoryAssignments.modelId, source), eq(threedModelCategoryAssignments.userId, owner)))) {
    await tx.insert(threedModelCategoryAssignments).values({ ...link, modelId: copy.id });
  }
  for (const { id, createdAt, updatedAt, ...link } of await tx.select().from(threedModelAnimationAssignments).where(and(eq(threedModelAnimationAssignments.modelId, source), eq(threedModelAnimationAssignments.userId, owner)))) {
    await tx.insert(threedModelAnimationAssignments).values({ ...link, modelId: copy.id });
  }
  await copyAssociatedAlbums(tx, owner, 'model_file', ids);
  await copyAssociatedAlbums(tx, owner, 'model', new Map([[source, copy.id]]));
  return copy.id;
}

async function copyCharacter(tx: Transaction, owner: string, source: number, name: string) {
  const [row] = await tx.select().from(threedCharacters).where(and(eq(threedCharacters.id, source), eq(threedCharacters.userId, owner))).for('share');
  if (!row) {
    const [entry] = await tx.select({ character: threedCharacters }).from(threedCharacters)
      .innerJoin(threedModels, eq(threedModels.id, threedCharacters.modelId))
      .where(and(eq(threedCharacters.id, source), characterLibraryConditions(), publicCharacterLibraryConditions()))
      .for('share');
    if (!entry) throw new CopyError('Character not found.', 404);
    const character = entry.character;
    const [copy] = await tx.insert(threedCharacters).values({
      userId: owner, characterId: randomUUID(), name, modelId: character.modelId,
      type: character.type, isMovable: character.isMovable,
      animations: character.animations, defaultAnimation: character.defaultAnimation, animationSpeed: character.animationSpeed,
      movementType: character.movementType === 'wander' ? 'wander' : 'stationary',
      movementRadius: character.movementRadius, movementSpeed: character.movementSpeed,
      defaultEmote: character.defaultEmote, emoteOnInteract: character.emoteOnInteract,
      scale: character.scale, scaleMultiplier: character.scaleMultiplier, colorTint: character.colorTint,
      isActive: true, status: 'active', visible: true, metadata: { libraryVisibility: 'private' },
    }).returning({ id: threedCharacters.id });
    return copy.id;
  }
  const { id, createdAt, updatedAt, metadata, ...settings } = row;
  const savedMetadata = metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};
  const [copy] = await tx.insert(threedCharacters).values({
    ...settings, characterId: randomUUID(), name, metadata: { ...savedMetadata, libraryVisibility: 'private' },
  }).returning({ id: threedCharacters.id });
  for (const { id, createdAt, updatedAt, ...link } of await tx.select().from(threedCharacterModels).where(and(eq(threedCharacterModels.characterId, source), eq(threedCharacterModels.userId, owner)))) {
    await tx.insert(threedCharacterModels).values({ ...link, characterId: copy.id });
  }
  for (const { id, createdAt, updatedAt, ...link } of await tx.select().from(threedCharacterAnimationAssignments).where(and(eq(threedCharacterAnimationAssignments.characterId, source), eq(threedCharacterAnimationAssignments.userId, owner)))) {
    await tx.insert(threedCharacterAnimationAssignments).values({ ...link, characterId: copy.id });
  }
  await copyAssociatedAlbums(tx, owner, 'character', new Map([[source, copy.id]]));
  return copy.id;
}

async function copyTerrain(tx: Transaction, owner: string, source: number, name: string, revision?: number) {
  const [row] = await tx.select().from(threedTerrains).where(and(eq(threedTerrains.id, source), eq(threedTerrains.userId, owner))).for('share');
  if (!row) throw new CopyError('Terrain not found.', 404);
  const [surface] = await tx.select().from(threedTerrainRevisions).where(and(
    eq(threedTerrainRevisions.terrainId, source),
    revision === undefined ? undefined : eq(threedTerrainRevisions.revision, revision),
  )).orderBy(desc(threedTerrainRevisions.revision)).limit(1);
  if (!surface) throw new CopyError('The selected Terrain revision is unavailable. Refresh the Terrain list and try again.', 409);
  const { id, createdAt: _createdAt, updatedAt, ...settings } = row;
  const [copy] = await tx.insert(threedTerrains).values({ ...settings, name }).returning({ id: threedTerrains.id });
  const { createdAt, ...geometry } = surface;
  await tx.insert(threedTerrainRevisions).values({ ...geometry, terrainId: copy.id, revision: 1 });
  return copy.id;
}

async function copyTexture(tx: Transaction, owner: string, source: number, name: string, requestKey: string) {
  const [texture] = await tx.select().from(threedModelTextures)
    .where(and(eq(threedModelTextures.id, source), eq(threedModelTextures.userId, owner))).for('share');
  if (!texture) throw new CopyError('Texture not found.', 404);
  if (!isOwnedTextureBlob(texture.filePath, owner)) {
    throw new CopyError('This Texture uses a legacy or external file. Upload it to your Texture library before duplicating.', 422);
  }
  // A retry after an interrupted transaction writes to the same dedicated copy path.
  const key = createHash('sha256').update(JSON.stringify([source, name, requestKey])).digest('hex');
  const path = createThreeDBlobPath(owner, 'textures', texture.fileName, requestKey)
    .replace('/textures/', '/textures/copies/' + key + '/');
  const blob = await copyBlob(texture.filePath, path, {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: texture.mimeType
  });
  const { id, createdAt, updatedAt, ...fields } = texture;
  const [saved] = await tx.insert(threedModelTextures).values({
    ...fields,
    textureName: name,
    filePath: blob.url
  }).returning({ id: threedModelTextures.id });
  await copyAssociatedAlbums(tx, owner, 'texture', new Map([[source, saved.id]]));
  return saved.id;
}

async function copyScenario(tx: Transaction, owner: string, source: number, name: string, requestKey: string) {
  const [row] = await tx.select({ scenario: threedScenarios }).from(threedScenarios)
    .innerJoin(project, and(eq(project.id, threedScenarios.projectId), eq(project.userId, owner)))
    .innerJoin(threed, and(eq(threed.id, threedScenarios.threedId), eq(threed.userId, owner)))
    .innerJoin(projectThreed, and(eq(projectThreed.projectId, threedScenarios.projectId),
      eq(projectThreed.threedId, threedScenarios.threedId), eq(projectThreed.userId, owner)))
    .where(and(eq(threedScenarios.id, source), eq(threedScenarios.userId, owner)))
    .for('share');
  if (!row) throw new CopyError('Scenario not found.', 404);

  const { projectId, threedId, description, setup, isActive } = row.scenario;
  // A stable, source-scoped slug lets a retry find a committed copy without a schema change.
  const slug = ['scenario-copy', source, requestKey.toLowerCase()].join('-');
  const [saved] = await tx.insert(threedScenarios)
    .values({ userId: owner, projectId, threedId, name, slug, description, setup, isActive })
    .onConflictDoNothing({ target: [threedScenarios.projectId, threedScenarios.threedId, threedScenarios.slug] })
    .returning({ id: threedScenarios.id });
  if (saved) {
    await copyAssociatedAlbums(tx, owner, 'scenario', new Map([[source, saved.id]]));
    return { id: saved.id, created: true };
  }
  const [existing] = await tx.select({ id: threedScenarios.id, name: threedScenarios.name }).from(threedScenarios)
    .where(and(eq(threedScenarios.projectId, projectId), eq(threedScenarios.threedId, threedId),
      eq(threedScenarios.userId, owner), eq(threedScenarios.slug, slug)));
  if (!existing || existing.name !== name) throw new CopyError('This request key belongs to a different copy.', 409);
  return { id: existing.id, created: false };
}

export async function POST(request: Request) {
  try {
    const owner = (await auth())?.user?.id;
    if (!owner) throw new CopyError('Sign in to duplicate a record.', 401);
    const input = await request.json().catch(() => null);
    const { kind, sourceId, requestKey, terrainRevision } = input ?? {};
    const name = typeof input?.name === 'string' ? input.name.trim() : '';
    if (!['model', 'character', 'terrain', 'texture', 'scenario'].includes(kind) || !Number.isSafeInteger(sourceId) || sourceId <= 0 || sourceId > 2147483647 || !name || name.length > 120 || typeof requestKey !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(requestKey)) throw new CopyError('Invalid duplication request.', 400);
    if (terrainRevision !== undefined && (kind !== 'terrain' || !Number.isSafeInteger(terrainRevision) || terrainRevision < 1 || terrainRevision > 2147483647)) {
      throw new CopyError('Specify a positive integer revision for a Terrain.', 400);
    }
    const result = await db.transaction(async tx => {
      if (kind === 'scenario') return copyScenario(tx, owner, sourceId, name, requestKey);
      const reservation = await reserveDuplicate(tx, { userId: owner, requestKey, sourceId, kind, name });
      if (reservation.existingId) return { id: reservation.existingId, created: false };
      let id: number;
      if (kind === 'terrain') id = await copyTerrain(tx, owner, sourceId, name, terrainRevision);
      else if (kind === 'texture') id = await copyTexture(tx, owner, sourceId, name, requestKey);
      else if (kind === 'model') id = await copyModel(tx, owner, sourceId, name);
      else id = await copyCharacter(tx, owner, sourceId, name);
      await completeDuplicate(tx, reservation, id);
      return { id, created: true };
    }, { isolationLevel: 'repeatable read' });
    return Response.json(result, { status: result.created ? 201 : 200 });
  } catch (error) {
    return Response.json({ error: error instanceof CopyError ? error.message : 'Unable to confirm the copy. Retry the same request.' }, { status: error instanceof CopyError ? error.status : 503 });
  }
}
