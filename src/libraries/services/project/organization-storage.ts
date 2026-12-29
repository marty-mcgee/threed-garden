import { and, eq } from 'drizzle-orm';
import type { db } from '@/libraries/db/client';
import { user } from '@/libraries/schema/auth';
import { project, projectOrganization as organization } from '@/libraries/schema/project';
import { parseOrganization, validId, type OrganizationRow } from './organization';
import { ProjectConfigurationConflict, ProjectConfigurationError } from './configuration';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Used by both the organization endpoint and the Project editor inside the caller's transaction. */
export async function writeProjectOrganization(
  tx: Transaction,
  ownerId: string,
  { projectId, revision, details }: OrganizationRow,
) {
  const [source] = await tx.select({ id: project.id }).from(project)
    .innerJoin(user, eq(project.userId, user.id))
    .where(and(
      eq(project.id, projectId),
      eq(project.userId, ownerId),
      eq(project.isActive, true),
      eq(user.isActive, true),
      eq(user.isDeleted, false),
    )).for('update', { of: project });
  if (!source) return null;
  const values = {
    details,
    revision: revision + 1,
  };
  const [saved] = revision === 0
    ? await tx.insert(organization).values({
      ownerId,
      projectId,
      ...values,
    }).onConflictDoNothing().returning({ revision: organization.revision })
    : await tx.update(organization).set(values).where(and(
      eq(organization.ownerId, ownerId),
      eq(organization.projectId, projectId),
      eq(organization.revision, revision),
    )).returning({ revision: organization.revision });
  if (!saved) throw new ProjectConfigurationConflict('Project organization changed. Reload and review your edits before saving.');
  return {
    projectId,
    ...values,
  };
}

export async function saveEditorOrganization(
  tx: Transaction,
  ownerId: string,
  projectId: number,
  input: unknown,
  creating = false,
) {
  if (input === undefined) return;
  if (!input || typeof input !== 'object' || Array.isArray(input) || !('revision' in input)) {
    throw new ProjectConfigurationError('Invalid Project organization.');
  }
  const { revision, ...fields } = input;
  if (revision !== 0 && (creating || !validId(revision) || revision === 2147483647)) {
    throw new ProjectConfigurationError('Invalid Project organization revision.');
  }
  let details;
  try {
    details = parseOrganization(fields);
  } catch {
    throw new ProjectConfigurationError('Check the Project organization fields and tags.');
  }
  const saved = await writeProjectOrganization(tx, ownerId, {
    projectId,
    revision,
    details,
  });
  if (!saved) throw new ProjectConfigurationError('Project organization requires an active Project and an active owner.');
  return saved;
}
