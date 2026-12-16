import { and, eq, sql } from 'drizzle-orm';
import { threedCharacters, threedModels } from '@/libraries/schema/threed';
import { modelSelection } from '../models/model-primary-file';
import { publicModelLibraryConditions } from '../models/model-library-public';

// A Character has no Public flag. The linked Library Model supplies publication
// authority only for templates belonging to the same owner.
export function publicCharacterLibraryConditions() {
  return and(
    publicModelLibraryConditions(),
    eq(threedModels.userId, threedCharacters.userId),
    eq(threedCharacters.visible, true),
    sql`${threedCharacters.metadata}->>'libraryVisibility' IS DISTINCT FROM 'private'`,
  )!;
}

export function characterLibraryConditions() {
  return and(
    eq(threedCharacters.isActive, true),
    eq(threedCharacters.status, 'active'),
    sql`${threedCharacters.visible} IS NOT FALSE`,
    eq(threedModels.usedByCharacters, true),
    eq(threedModels.isActive, true),
    eq(threedModels.status, 'active'),
    sql`trim(${modelSelection().filePath.sql}) <> ''`,
  )!;
}
