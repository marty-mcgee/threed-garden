import { and, count, desc, eq, exists, inArray, isNull, lt, ne, or } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { user } from '@/libraries/schema/auth';
import { project, projectComment as comment, projectCommentRead as receipt, projectVersion } from '@/libraries/schema/project';
import { validId } from '@/libraries/services/project/organization';
import { hasProjectGrant } from '@/libraries/services/project/project-grants';

const owner = alias(user, 'discussion_owner');
const thread = and(eq(project.id, comment.projectId), eq(project.userId, comment.ownerId));
const readBy = (viewer: string) => and(eq(receipt.commentId, comment.id), eq(receipt.userId, viewer));

function access(viewer: string) {
  return and(
    eq(project.isActive, true),
    exists(db.select({ id: owner.id }).from(owner).where(and(
      eq(owner.id, project.userId),
      eq(owner.isActive, true),
      eq(owner.isDeleted, false),
    ))),
    or(eq(project.userId, viewer), hasProjectGrant(viewer)),
  );
}

function reply(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export async function GET(request: Request) {
  const viewer = (await auth())?.user?.id;
  if (!viewer) return reply(null, 401);
  const query = new URL(request.url).searchParams;
  const ids = query.get('ids')?.split(',').map(Number);
  if (ids) {
    if (ids.length > 100 || !ids.every(validId)) return reply(null, 400);
    const rows = await db.select({
      projectId: comment.projectId,
      unread: count(),
    }).from(comment).innerJoin(project, thread).leftJoin(receipt, readBy(viewer))
      .where(and(access(viewer), inArray(project.id, ids), ne(comment.authorId, viewer), isNull(receipt.commentId)))
      .groupBy(comment.projectId);
    return reply(rows);
  }
  const projectId = Number(query.get('projectId'));
  const before = query.has('before') ? Number(query.get('before')) : undefined;
  if (!validId(projectId) || (before !== undefined && !validId(before))) return reply(null, 400);
  const [source] = await db.select({
    versionId: projectVersion.id,
  }).from(project).leftJoin(projectVersion, and(
    eq(projectVersion.projectId, project.id),
    eq(projectVersion.ownerId, project.userId),
  )).where(and(eq(project.id, projectId), access(viewer))).orderBy(desc(projectVersion.id)).limit(1);
  if (!source) return reply(null, 404);
  const rows = await db.select({
    id: comment.id,
    versionId: comment.versionId,
    body: comment.body,
    createdAt: comment.createdAt,
    displayName: user.displayName,
    authorId: comment.authorId,
    ownerId: comment.ownerId,
    read: receipt.commentId,
  }).from(comment).innerJoin(project, thread).innerJoin(user, eq(user.id, comment.authorId))
    .leftJoin(receipt, readBy(viewer))
    .where(and(access(viewer), eq(project.id, projectId), before ? lt(comment.id, before) : undefined))
    .orderBy(desc(comment.id)).limit(21);
  return reply({
    versionId: source.versionId,
    more: rows.length > 20,
    items: rows.slice(0, 20).map(({ displayName, authorId, ownerId, read, ...item }) => ({
      ...item,
      author: authorId === viewer ? 'You' : displayName?.trim() && !displayName.includes('@') ? displayName : 'Project member',
      owner: authorId === ownerId,
      unread: authorId !== viewer && !read,
    })),
  });
}

async function write(request: Request, markRead: boolean) {
  const viewer = (await auth())?.user?.id;
  if (!viewer) return reply(null, 401);
  const raw = await request.text();
  if (raw.length > 14000) return reply(null, 413);
  let data;
  try { data = JSON.parse(raw); } catch { return reply(null, 400); }
  const projectId = data?.projectId;
  const allowed = markRead ? ['projectId', 'ids'] : ['projectId', 'body', 'versionId', 'requestKey'];
  if (!validId(projectId) || Object.keys(data).some(key => !allowed.includes(key))) return reply(null, 400);
  return db.transaction(async tx => {
    const [source] = await tx.select({ ownerId: project.userId }).from(project)
      .where(and(eq(project.id, projectId), access(viewer))).limit(1).for('share');
    if (!source?.ownerId) return reply(null, 404);
    const { ownerId } = source;
    if (markRead) {
      const ids = data.ids;
      if (!Array.isArray(ids) || !ids.length || ids.length > 20 || !ids.every(validId)) return reply(null, 400);
      const rows = await tx.select({ commentId: comment.id }).from(comment)
        .where(and(eq(comment.projectId, projectId), eq(comment.ownerId, ownerId), inArray(comment.id, ids), ne(comment.authorId, viewer)));
      if (rows.length !== new Set(ids).size) return reply(null, 404);
      await tx.insert(receipt).values(rows.map(row => ({
        ...row,
        userId: viewer,
      }))).onConflictDoNothing();
      return reply({ success: true });
    }
    const { versionId, requestKey } = data;
    const body = typeof data.body === 'string' ? data.body.trim() : '';
    if (!body || body.includes('\0') || body.length > 2000 || (versionId !== null && !validId(versionId)) ||
      typeof requestKey !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(requestKey)) return reply(null, 400);
    const replay = async () => {
      const [prior] = await tx.select().from(comment)
        .where(and(eq(comment.authorId, viewer), eq(comment.requestKey, requestKey))).limit(1);
      if (!prior) return null;
      return prior.projectId === projectId && prior.ownerId === ownerId && prior.versionId === versionId && prior.body === body
        ? reply({ id: prior.id }) : reply(null, 409);
    };
    const previous = await replay();
    if (previous) return previous;
    const [latest] = await tx.select({ id: projectVersion.id }).from(projectVersion)
      .where(and(eq(projectVersion.projectId, projectId), eq(projectVersion.ownerId, ownerId)))
      .orderBy(desc(projectVersion.id)).limit(1);
    if ((latest?.id ?? null) !== versionId) return reply(null, 409);
    const [created] = await tx.insert(comment).values({
      projectId,
      ownerId,
      authorId: viewer,
      body,
      versionId,
      requestKey,
    }).onConflictDoNothing().returning({ id: comment.id });
    return created ? reply(created, 201) : (await replay()) ?? reply(null, 409);
  });
}

export const POST = (request: Request) => write(request, false);
export const PATCH = (request: Request) => write(request, true);
