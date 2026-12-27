import { and, desc, eq, exists, lt } from 'drizzle-orm';
import { user } from '@/libraries/schema/auth';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { project, projectVersion as version } from '@/libraries/schema/project';
import { validId } from '@/libraries/services/project/organization';
import { projectConfigurationStamp } from '@/libraries/services/project/configuration';
import { parseProjectArchitecture } from '@/libraries/services/threed/design/project-architecture';

function reply(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export async function GET(request: Request) {
  const owner = (await auth())?.user?.id;
  if (!owner) return reply(null, 401);
  const query = new URL(request.url).searchParams;
  const projectId = Number(query.get('projectId'));
  const before = query.has('before') ? Number(query.get('before')) : undefined;
  if (!validId(projectId) || (before !== undefined && !validId(before))) return reply(null, 400);
  const owned = and(
    exists(db.select({ id: user.id }).from(user).where(and(
      eq(user.id, owner),
      eq(user.isActive, true),
      eq(user.isDeleted, false),
    ))),
    eq(project.id, version.projectId),
    eq(project.userId, version.ownerId),
    eq(project.isActive, true),
    eq(version.projectId, projectId),
    eq(version.ownerId, owner),
  );
  if (query.has('id')) {
    const id = Number(query.get('id'));
    if (!validId(id) || before !== undefined) return reply(null, 400);
    const [item] = await db.select({
      snapshot: version.snapshot,
      config: project.config,
    }).from(version).innerJoin(project, owned).where(eq(version.id, id)).limit(1);
    if (!item) return reply(null, 404);
    if (item.snapshot.version !== 1) return reply(null, 409);
    const { document } = parseProjectArchitecture(item.snapshot.architecture);
    if (query.get('export') === 'design') {
      const response = reply(document);
      response.headers.set('Content-Disposition', 'attachment; filename="threed-design-' + id + '.json"');
      return response;
    }
    return reply({
      versionId: id,
      expectedConfiguration: projectConfigurationStamp(item.config),
      levels: document.levels.length,
      walls: document.walls.length,
      surfaces: document.floors.length,
      roofs: document.roofs.length,
      stairs: document.stairs?.length ?? 0,
      markers: item.snapshot.markers.length,
      estimate: Boolean(item.snapshot.estimate),
      terrain: Boolean(item.snapshot.terrain),
    });
  }
  const rows = await db.select({
    id: version.id,
    createdAt: version.createdAt,
    preview: version.preview,
  }).from(version).innerJoin(project, owned)
    .where(before !== undefined ? lt(version.id, before) : undefined)
    .orderBy(desc(version.id)).limit(7);
  return reply({
    items: rows.slice(0, 6),
    more: rows.length > 6,
  });
}
