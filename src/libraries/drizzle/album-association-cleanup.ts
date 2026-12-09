import { getTableName, sql, type SQL } from 'drizzle-orm';
import { threedLayers } from '../schema/threed';
import { threedMultimediaAlbums } from '../schema/threed/album-associations';
import { albumEntityTables } from '../services/threed/multimedia/album-entity-registry';

const cleanupEntityTables = {
  ...albumEntityTables,
  // Layers can still have stored links, although the app no longer assigns them.
  layer: getTableName(threedLayers),
};

/** Install cleanup for the polymorphic Album links after creating the schema. */
export async function installAlbumAssociationCleanup(execute: (statement: SQL) => PromiseLike<unknown>): Promise<void> {
  const junction = sql.identifier(getTableName(threedMultimediaAlbums));
  const moduleTypeColumn = sql.identifier(threedMultimediaAlbums.moduleType.name);
  const entityIdColumn = sql.identifier(threedMultimediaAlbums.entityId.name);

  await execute(sql`
    CREATE OR REPLACE FUNCTION public.cleanup_threed_multimedia_albums() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog, public AS $cleanup$
    BEGIN
      DELETE FROM public.${junction}
      WHERE ${moduleTypeColumn} = TG_ARGV[0] AND ${entityIdColumn} = OLD.id::text;
      RETURN OLD;
    END;
    $cleanup$
  `);

  for (const [moduleType, tableName] of Object.entries(cleanupEntityTables)) {
    await execute(sql`
      CREATE OR REPLACE TRIGGER cleanup_multimedia_albums AFTER DELETE ON public.${sql.identifier(tableName)}
      FOR EACH ROW EXECUTE FUNCTION public.cleanup_threed_multimedia_albums(${moduleType})
    `.inlineParams());
  }
}
