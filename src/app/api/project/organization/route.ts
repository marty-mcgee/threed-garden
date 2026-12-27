import { and, eq, exists, inArray } from 'drizzle-orm';
import { user } from '@/libraries/schema/auth';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { project, projectOrganization as organization } from '@/libraries/schema/project';
import { parseOrganization, validId } from '@/libraries/services/project/organization';

function reply(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

function owned(ownerId: string) {
  return and(eq(project.userId, ownerId), eq(project.isActive, true),
    exists(db.select({ id: user.id }).from(user).where(and(
      eq(user.id, ownerId),
      eq(user.isActive, true),
      eq(user.isDeleted, false),
    ))));
}

export async function GET(request: Request) {
  const ownerId = (await auth())?.user?.id;
  if (!ownerId) return reply(null, 401);
  const ids = new URL(request.url).searchParams.get('ids')?.split(',').map(Number);
  if (!ids || ids.length > 100 || !ids.every(validId)) return reply(null, 400);
  try {
    return reply(await db.select({
      projectId: organization.projectId,
      revision: organization.revision,
      details: organization.details,
    }).from(organization).innerJoin(project, eq(project.id, organization.projectId))
      .where(and(owned(ownerId), eq(organization.ownerId, ownerId), inArray(project.id, ids))));
  } catch {
    return reply(null, 503);
  }
}

export async function PUT(request: Request) {
  const ownerId = (await auth())?.user?.id;
  if (!ownerId) return reply(null, 401);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply(null, 415);
  const body = await request.json().catch(() => null);
  if (!validId(body?.projectId) || !(body.revision === 0 || validId(body.revision)) ||
    Object.keys(body).some(key => !['projectId', 'revision', 'details'].includes(key))) return reply(null, 400);
  let details;
  try {
    details = parseOrganization(body.details);
  } catch {
    return reply(null, 400);
  }
  const projectId: number = body.projectId;
  const revision: number = body.revision;
  const values = {
    details,
    revision: revision + 1,
  };
  try {
    return await db.transaction(async tx => {
      const [source] = await tx.select({ id: project.id }).from(project)
        .where(and(owned(ownerId), eq(project.id, projectId))).for('update');
      if (!source) return reply(null, 404);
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
      return saved ? reply({
        projectId,
        ...values,
      }) : reply(null, 409);
    });
  } catch {
    return reply(null, 503);
  }
}
