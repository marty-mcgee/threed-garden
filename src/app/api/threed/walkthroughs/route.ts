import { and, eq, isNull, or } from 'drizzle-orm';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { user } from '@/libraries/schema/auth';
import { project, projectWalkthroughs as tours } from '@/libraries/schema/project';
import { hasProjectGrant } from '@/libraries/services/project/project-grants';
import { canManage, InvalidWalkthrough, parseDefinition, text } from '@/libraries/services/project/walkthrough-contract';

function reply(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

function positive(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 2147483647) throw new InvalidWalkthrough();
  return value;
}

class Stale extends Error {}

async function handle(request: Request) {
  const id = (await auth())?.user?.id;
  if (!id) return reply({ error: 'Sign in first.' }, 401);
  const url = new URL(request.url);
  const scope = url.searchParams.get('scope') ?? 'mine';
  const write = request.method !== 'GET';
  if (write && (request.headers.get('origin') !== url.origin || !request.headers.get('content-type')?.startsWith('application/json'))) {
    return reply({ error: 'Invalid request origin or format.' }, 403);
  }
  try {
    if (!['mine', 'installation', 'project'].includes(scope)) throw new InvalidWalkthrough();
    const projectId = scope === 'project' ? positive(Number(url.searchParams.get('projectId'))) : null;
    const raw = write ? await request.text() : '';
    if (raw.length > 16000) throw new InvalidWalkthrough();
    const body = write ? JSON.parse(raw) : {};
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new InvalidWalkthrough();
    return await db.transaction(async tx => {
      const [actor] = await tx.select({ role: user.role }).from(user).where(and(
        eq(user.id, id), eq(user.isActive, true), eq(user.isDeleted, false),
      )).for('share');
      if (!actor) return reply({ error: 'Account unavailable.' }, 403);
      const [access] = projectId ? await tx.select({ owner: project.userId }).from(project).where(and(
        eq(project.id, projectId), eq(project.isActive, true), or(eq(project.userId, id), hasProjectGrant(id)),
      )).for('share') : [];
      if (projectId && !access) return reply({ error: 'Project unavailable.' }, 403);
      const editable = canManage(scope, actor.role === 'super_admin', access?.owner === id);
      if (write && !editable) return reply({ error: 'Read only.' }, 403);
      const userId = scope === 'mine' ? id : null;
      const where = and(userId ? eq(tours.userId, userId) : isNull(tours.userId),
        projectId ? eq(tours.projectId, projectId) : isNull(tours.projectId));
      if (!write) {
        const items = await tx.select({
          id: tours.id,
          revision: tours.revision,
          name: tours.name,
          objective: tours.objective,
          hints: tours.hints,
        }).from(tours).where(where).orderBy(tours.name, tours.id);
        return reply({
          items,
          editable,
        });
      }
      if (request.method === 'POST') {
        await tx.insert(tours).values({
          ...parseDefinition(body),
          userId,
          projectId,
        });
      } else {
        if (!Array.isArray(body.rows) || !body.rows.length || body.rows.length > 25) throw new InvalidWalkthrough();
        const rows = body.rows.map((row: Record<string, unknown>) => ({
          id: positive(row?.id),
          revision: positive(row?.revision),
        })).sort((a: { id: number }, b: { id: number }) => a.id - b.id);
        for (const row of rows) {
          const target = and(where, eq(tours.id, row.id), eq(tours.revision, row.revision));
          const result = request.method === 'DELETE'
            ? await tx.delete(tours).where(target).returning({ id: tours.id })
            : await tx.update(tours).set({
              ...(rows.length === 1 ? parseDefinition(body.definition) : {
                objective: text(body.objective, 240),
              }),
              revision: row.revision + 1,
            }).where(target).returning({ id: tours.id });
          if (!result.length) throw new Stale();
        }
      }
      return reply({ success: true });
    });
  } catch (error) {
    if (error instanceof Stale) return reply({ error: 'Walkthrough changed. Refresh before trying again.' }, 409);
    if (error instanceof InvalidWalkthrough || error instanceof SyntaxError) return reply({ error: 'Check the title, objective and hints.' }, 400);
    return reply({ error: 'Walkthrough storage unavailable.' }, 503);
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
