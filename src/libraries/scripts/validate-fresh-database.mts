import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { eq, getTableName, is } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/pglite';

import { bootstrapFreshDatabase, FreshDatabaseBootstrapError } from '../drizzle/bootstrap-fresh-database';
import * as schemaExports from '../schema';
import { albumEntityTables } from '../services/threed/multimedia/album-entity-registry';

const schema = 'threedModels' in schemaExports
  ? schemaExports
  : (schemaExports as unknown as { default: typeof schemaExports }).default;
const {
  multimediaAlbums,
  project,
  projectThreedMarkers,
  threed,
  threedAssembly,
  threedGroupModelMembers,
  threedGroups,
  threedLayers,
  threedModels,
  threedMultimediaAlbums,
  threedPlants,
  user,
} = schema;

const postgres = new PGlite();
const db = drizzle(postgres);
const bootstrap = () => db.transaction(tx => bootstrapFreshDatabase(statement => tx.execute(statement)));

try {
  await postgres.exec('CREATE FUNCTION public.fixture_sentinel() RETURNS int LANGUAGE SQL AS $$ SELECT 42 $$');
  await assert.rejects(bootstrap(), FreshDatabaseBootstrapError);
  const sentinel = await postgres.query('SELECT public.fixture_sentinel() AS value');
  assert.deepEqual(sentinel.rows, [{ value: 42 }]);
  await postgres.exec('DROP FUNCTION public.fixture_sentinel()');

  await bootstrap();

  const tables = [...new Set(Object.values(schema).filter(value => is(value, PgTable)))];
  const physicalTables = await postgres.query<{ table_name: string }>(`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name COLLATE "C"
  `);
  assert.deepEqual(physicalTables.rows.map(row => row.table_name), tables.map(getTableName).sort());
  for (const table of tables) {
    // Selecting the full row verifies the database has every declared ORM column.
    await db.select().from(table).limit(0);
  }

  const cleanupTriggers = await postgres.query<{ event_object_table: string }>(`
    SELECT event_object_table FROM information_schema.triggers
    WHERE event_object_schema = 'public'
      AND trigger_name = 'cleanup_multimedia_albums' AND event_manipulation = 'DELETE'
    ORDER BY event_object_table COLLATE "C"
  `);
  assert.deepEqual(
    cleanupTriggers.rows.map(row => row.event_object_table),
    [...Object.values(albumEntityTables), getTableName(threedLayers)].sort(),
  );

  const [owner] = await db.insert(user).values({
    email: 'fresh-schema@example.test',
    isDeleted: false,
  }).returning({ id: user.id });
  const userId = owner.id;

  const [model] = await db.insert(threedModels).values({
    userId,
    modelName: 'Fresh schema model',
    modelType: 'glb',
  }).returning({ id: threedModels.id });

  const [createdProject] = await db.insert(project).values({
    userId, name: 'Fresh schema project', slug: 'fresh-schema-project',
  }).returning({ id: project.id });
  const projectId = createdProject.id;
  const [module] = await db.insert(threed).values({
    userId, projectId, name: 'ThreeD Module', slug: 'fresh-schema-module',
  }).returning({ id: threed.id });
  const [group] = await db.insert(threedGroups).values({
    projectId, name: 'Fresh schema group',
  }).returning({ id: threedGroups.id });
  const markerId = 'fresh-schema-marker';
  const member = { projectId, groupId: group.id, markerId };

  await assert.rejects(
    db.insert(threedGroupModelMembers).values(member).execute(),
    (error: unknown) => error instanceof Error
      && (error.cause as { code?: string } | undefined)?.code === '23503',
  );
  const [placement] = await db.insert(projectThreedMarkers).values({
    userId, projectId, threedId: module.id, markerType: 'models',
    sourceAssetId: model.id, markerId, name: 'Fresh schema placement',
    positionX: '0', positionY: '0', positionZ: '0',
    color: '#ffffff', icon: 'box', label: 'Fixture',
  }).returning({ id: projectThreedMarkers.id });
  await db.insert(threedGroupModelMembers).values(member);
  await db.delete(projectThreedMarkers).where(eq(projectThreedMarkers.id, placement.id));
  assert.deepEqual(await db.select().from(threedGroupModelMembers), []);

  const [album] = await db.insert(multimediaAlbums).values({
    userId,
    title: 'Shared fixture album',
    artist: 'Fixture',
    coverArt: 'https://example.test/cover.png',
  }).returning({ id: multimediaAlbums.id });
  const [assembly] = await db.insert(threedAssembly).values({
    userId, name: 'Fresh schema assembly',
  }).returning({ id: threedAssembly.id });

  // The plant shares the model's numeric ID and has a separate domain identifier.
  await db.insert(threedPlants).values({
    id: model.id, userId, plantId: 'fresh-schema-plant', commonName: 'Fixture plant',
  });
  const albumId = album.id;
  const entityId = String(model.id);
  await db.insert(threedMultimediaAlbums).values([
    { moduleType: 'model', albumId, entityId, sortOrder: 0 },
    { moduleType: 'plant', albumId, entityId, sortOrder: 1 },
    { moduleType: 'assembly', albumId, entityId: assembly.id, sortOrder: 2 },
  ]);
  const readAlbumLinks = () => db.select({
    moduleType: threedMultimediaAlbums.moduleType,
    entityId: threedMultimediaAlbums.entityId,
  }).from(threedMultimediaAlbums).orderBy(threedMultimediaAlbums.sortOrder);
  const originalLinks = await readAlbumLinks();

  await assert.rejects(bootstrap(), FreshDatabaseBootstrapError);
  assert.deepEqual(await db.select({ id: user.id }).from(user), [{ id: userId }]);
  assert.deepEqual(await readAlbumLinks(), originalLinks);

  await db.delete(threedModels).where(eq(threedModels.id, model.id));
  assert.deepEqual(await readAlbumLinks(), [
    { moduleType: 'plant', entityId },
    { moduleType: 'assembly', entityId: assembly.id },
  ]);
  await db.delete(threedAssembly).where(eq(threedAssembly.id, assembly.id));
  assert.deepEqual(await readAlbumLinks(), [{ moduleType: 'plant', entityId }]);
  await db.delete(threedPlants).where(eq(threedPlants.id, model.id));
  assert.deepEqual(await readAlbumLinks(), []);
  assert.deepEqual(await db.select({ id: multimediaAlbums.id }).from(multimediaAlbums), [{ id: albumId }]);

  console.log(`PASS: Fresh Drizzle bootstrap verified ${tables.length} tables, group placement integrity, ${cleanupTriggers.rows.length} Album cleanup triggers, and preservation of existing objects and data. In-memory database only.`);
} finally {
  await postgres.close();
}
