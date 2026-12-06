import { hasProjectGrant } from './project-grants';
import { and, eq, or, sql } from 'drizzle-orm';
import { db } from '@/libraries/db/client';
import { project } from '@/libraries/schema/project';

/** Read access never grants access to the owner's library or mutation endpoints. */
export async function readableProject(projectId: number, viewerId?: string, client: Pick<typeof db, 'select'> = db) {
  if (!Number.isSafeInteger(projectId) || projectId <= 0) return null;
  const [record] = await client.select({ id: project.id, userId: project.userId, metadata: project.metadata, isPublic: project.isPublic })
    .from(project).where(and(eq(project.id, projectId), sql`${project.userId} is not null`, or(eq(project.isPublic, true),
      viewerId ? or(eq(project.userId, viewerId), hasProjectGrant(viewerId)) : sql`false`))).limit(1);
  return record?.userId && (viewerId || record.isPublic === true) ? record : null;
}
