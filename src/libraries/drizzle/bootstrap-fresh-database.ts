import { sql, type SQL } from 'drizzle-orm';
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';

import * as schemaExports from '../schema';
import { installAlbumAssociationCleanup } from './album-association-cleanup';
import { installBuildingStandardsGuards } from './building-standards-guards';

type ExecuteBootstrapStatement = (statement: SQL) => PromiseLike<{ rows: Record<string, unknown>[] }>;

export class FreshDatabaseBootstrapError extends Error {}

// Drizzle Kit's API treats each export as a distinct declaration. The schema
// also exposes compatibility aliases for some of the same table objects.
const schema = Object.fromEntries(
  new Map(Object.entries(schemaExports).map(entry => [entry[1], entry])).values(),
);

/** Execute through one transaction so an interrupted bootstrap can be retried. */
export async function bootstrapFreshDatabase(execute: ExecuteBootstrapStatement): Promise<void> {
  await execute(sql`SELECT pg_catalog.pg_advisory_xact_lock(740027, 2)`);
  await execute(sql`SET LOCAL search_path TO public`);
  const { rows: [state] } = await execute(sql`
    SELECT EXISTS (
      SELECT 1 FROM pg_catalog.pg_class
      WHERE relnamespace = 'public'::regnamespace
        AND relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
    ) OR EXISTS (
      SELECT 1 FROM pg_catalog.pg_type
      WHERE typnamespace = 'public'::regnamespace
    ) OR EXISTS (
      SELECT 1 FROM pg_catalog.pg_proc
      WHERE pronamespace = 'public'::regnamespace
    ) AS occupied
  `);
  if (state?.occupied !== false) {
    throw new FreshDatabaseBootstrapError('ThreeD App Database bootstrap requires an empty public schema.');
  }

  const statements = await generateMigration(generateDrizzleJson({}), generateDrizzleJson(schema));
  for (const statement of statements) await execute(sql.raw(statement));
  await installAlbumAssociationCleanup(execute);
  await installBuildingStandardsGuards(execute);
}
