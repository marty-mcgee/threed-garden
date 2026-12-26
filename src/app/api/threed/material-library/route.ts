import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, exists, ilike, lt, ne, sql } from 'drizzle-orm';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { project } from '@/libraries/schema/project';
import { threedMaterialLibrary as library } from '@/libraries/schema/threed';
import { hasProjectGrant } from '@/libraries/services/project/project-grants';
import { EstimateError } from '@/libraries/services/threed/design/estimate-contract';
import { parseLibraryEntry, sharedSpecification } from '@/libraries/services/threed/design/material-library';

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
function positive(value: unknown) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 2147483647) {
    throw new EstimateError('Invalid Library ID or revision.');
  }
  return value;
}
function errorResponse(error: unknown) {
  return error instanceof EstimateError ? reply({ error: error.message }, 400)
    : reply({ error: 'Material Library unavailable. Your Project estimate is unchanged.' }, 503);
}

export async function GET(request: NextRequest) {
  try {
    const owner = (await auth())?.user?.id;
    const params = request.nextUrl.searchParams;
    const scope = params.get('scope') ?? 'mine';
    if (!owner && scope !== 'public') return reply({ error: 'Sign in to use this Library.' }, 401);
    const search = params.get('search')?.trim() ?? '';
    if (!['public', 'mine', 'shared'].includes(scope) || search.length > 96) throw new EstimateError('Invalid Library search.');
    const before = params.has('before') ? positive(Number(params.get('before'))) : undefined;
    const access = scope === 'public' ? eq(library.isPublic, true)
      : scope === 'mine' ? eq(library.userId, owner!)
      : and(ne(library.userId, owner!), exists(db.select({ id: project.id }).from(project).where(and(
        eq(project.id, library.sharedProjectId),
        eq(project.userId, library.userId),
        hasProjectGrant(owner!),
      ))));
    const limit = 12;
    const rows = await db.select({
      id: library.id,
      name: library.name,
      kind: library.kind,
      items: library.items,
      revision: library.revision,
      isPublic: library.isPublic,
      sharedProjectId: library.sharedProjectId,
    }).from(library).where(and(
      access,
      before ? lt(library.id, before) : undefined,
      search ? ilike(library.name, '%' + search.replace(/[\\%_]/g, '\\$&') + '%') : undefined,
    )).orderBy(desc(library.id)).limit(limit + 1);
    const entries = rows.slice(0, limit).map(row => {
      const entry = parseLibraryEntry({
        name: row.name,
        kind: row.kind,
        items: row.items,
      });
      return {
        id: row.id,
        name: entry.name,
        kind: entry.kind,
        revision: row.revision,
        isPublic: row.isPublic,
        sharedProjectId: scope === 'mine' ? row.sharedProjectId : null,
        items: scope === 'mine' ? entry.items : entry.items.map(sharedSpecification),
      };
    });
    return reply({
      entries,
      next: rows.length > limit ? entries[limit - 1].id : null,
    });
  } catch (error) { return errorResponse(error); }
}

async function write(request: NextRequest, action: 'create' | 'update' | 'remove') {
  try {
    const owner = (await auth())?.user?.id;
    if (!owner) return reply({ error: 'Unauthorized' }, 401);
    if (request.headers.get('origin') !== new URL(request.url).origin) return reply({ error: 'Invalid origin.' }, 403);
    const text = await request.text();
    if (Buffer.byteLength(text, 'utf8') > 262144) return reply({ error: 'Library entry exceeds 256 KiB.' }, 413);
    let body: Record<string, unknown>;
    try { body = JSON.parse(text); }
    catch { throw new EstimateError('Invalid JSON.'); }
    const allowed = action === 'create' ? ['entry'] : action === 'remove' ? ['id', 'revision']
      : ['id', 'revision', 'entry', 'isPublic', 'sharedProjectId'];
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !allowed.includes(key))) {
      throw new EstimateError('Invalid Library fields.');
    }
    const returning = {
      id: library.id,
      revision: library.revision,
    };
    if (action === 'create') {
      const entry = parseLibraryEntry(body.entry);
      const [saved] = await db.insert(library).values({
        ...entry,
        userId: owner,
      }).returning(returning);
      return reply(saved, 201);
    }
    const ownedRevision = and(eq(library.userId, owner), eq(library.id, positive(body.id)), eq(library.revision, positive(body.revision)));
    const conflict = () => reply({ error: 'Entry changed or unavailable. Refresh the Library and retry.' }, 409);
    if (action === 'remove') {
      const [removed] = await db.delete(library).where(ownedRevision).returning(returning);
      return removed ? reply(removed) : conflict();
    }
    const entry = parseLibraryEntry(body.entry);
    const sharedProjectId = body.sharedProjectId === null ? null : positive(body.sharedProjectId);
    if (typeof body.isPublic !== 'boolean' || (body.isPublic && sharedProjectId)) throw new EstimateError('Choose one sharing option.');
    const ownsProject = sharedProjectId ? exists(db.select({ id: project.id }).from(project).where(and(
      eq(project.id, sharedProjectId),
      eq(project.userId, owner),
    ))) : undefined;
    const [saved] = await db.update(library).set({
      ...entry,
      isPublic: body.isPublic,
      sharedProjectId,
      revision: sql<number>`${library.revision} + 1`,
      updatedAt: new Date(),
    }).where(and(ownedRevision, ownsProject)).returning(returning);
    return saved ? reply(saved) : conflict();
  } catch (error) { return errorResponse(error); }
}

export const POST = (request: NextRequest) => write(request, 'create');
export const PATCH = (request: NextRequest) => write(request, 'update');
export const DELETE = (request: NextRequest) => write(request, 'remove');
