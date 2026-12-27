import { and, desc, eq, exists, gt, isNull, isNotNull, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import sharp from 'sharp';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { user } from '@/libraries/schema/auth';
import { project, projectReview as review } from '@/libraries/schema/project';
import { validId } from '@/libraries/services/project/organization';
import { proposalFor, reviewFeedback, validReviewId, type ProposalImage } from '@/libraries/services/project/proposal';

const owner = alias(user, 'review_owner');
const activeOwner = and(eq(owner.isActive, true), eq(owner.isDeleted, false));
const activeReviewer = and(eq(user.isActive, true), eq(user.isDeleted, false), isNotNull(user.emailVerified));
const source = and(eq(project.id, review.projectId), eq(project.userId, review.ownerId), eq(project.isActive, true));
const available = and(isNull(review.revokedAt), gt(review.expiresAt, sql`clock_timestamp()`));

function reply(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

const summary = {
  id: review.id,
  createdAt: review.createdAt,
  expiresAt: review.expiresAt,
  revokedAt: review.revokedAt,
  decision: review.decision,
  feedback: review.feedback,
  decidedAt: review.decidedAt,
};

export async function GET(request: Request) {
  const actor = (await auth())?.user?.id;
  if (!actor) return reply(null, 401);
  const query = new URL(request.url).searchParams;
  const id = query.get('id');
  try {
    if (id !== null) {
      if (!validReviewId(id)) return reply(null, 404);
      const statusOnly = query.get('access') === '1';
      const [record] = await db.select({
        ...summary,
        ...(!statusOnly && { proposal: review.proposal }),
        isOwner: sql<boolean>`${review.ownerId} = ${actor}`,
      }).from(review).innerJoin(project, source)
        .innerJoin(owner, eq(review.ownerId, owner.id))
        .innerJoin(user, eq(review.reviewerId, user.id))
        .where(and(eq(review.id, id), activeOwner, or(eq(review.ownerId, actor),
          and(eq(review.reviewerId, actor), activeReviewer, available))));
      return record ? reply(record) : reply(null, 404);
    }
    const projectId = Number(query.get('projectId'));
    if (!validId(projectId)) return reply(null, 400);
    return reply(await db.select({
      ...summary,
      reviewer: user.email,
      date: sql<string>`${review.proposal}->'after'->>'date'`,
    }).from(review).innerJoin(project, source)
      .innerJoin(owner, eq(review.ownerId, owner.id))
      .innerJoin(user, eq(review.reviewerId, user.id))
      .where(and(eq(review.ownerId, actor), activeOwner, eq(review.projectId, projectId)))
      .orderBy(desc(review.createdAt)));
  } catch {
    return reply(null, 503);
  }
}

async function readBody(request: Request, limit: number) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json' ||
    Number(request.headers.get('content-length')) > limit) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let size = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.length;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(part.value);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
}

async function cleanImages(input: unknown) {
  if (!Array.isArray(input) || input.length > 8) throw new Error();
  const images: ProposalImage[] = [];
  for (const image of input) {
    if (typeof image?.caption !== 'string' || image.caption.length > 140 || typeof image.src !== 'string' ||
      !/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(image.src)) throw new Error();
    const bytes = Buffer.from(image.src.slice(23), 'base64');
    if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw new Error();
    const data = await sharp(bytes, { limitInputPixels: 2048 * 2048 })
      .resize(1600, 1600, {
        fit: 'inside',
        withoutEnlargement: true,
      }).jpeg({ quality: 85 }).toBuffer();
    images.push({
      caption: image.caption.trim(),
      src: 'data:image/jpeg;base64,' + data.toString('base64'),
    });
  }
  return images;
}

export async function POST(request: Request) {
  const actor = (await auth())?.user?.id;
  if (!actor) return reply(null, 401);
  const body = await readBody(request, 4000000).catch(() => null);
  if (!body || !validId(body.projectId) || typeof body.email !== 'string' || body.email.length > 254 ||
    !validId(body.days) || body.days > 30 || typeof body.materials !== 'boolean' || typeof body.totals !== 'boolean' ||
    typeof body.brand !== 'string' || body.brand.length > 100 ||
    Object.keys(body).some(key => !['projectId','email','days','materials','totals','brand','images','selected','baseline'].includes(key))) {
    return reply(null, 400);
  }
  const { projectId, email, days, materials, totals, brand } = body;
  const owned = and(eq(project.id, projectId), eq(project.userId, actor), eq(project.isActive, true), activeOwner);
  try {
    const [allowed] = await db.select({ id: project.id }).from(project)
      .innerJoin(owner, eq(project.userId, owner.id)).where(owned);
    if (!allowed) return reply(null, 404);
    const images = await cleanImages(body.images).catch(() => null);
    if (!images) return reply(null, 400);
    return await db.transaction(async tx => {
      const [locked] = await tx.select({ config: project.config }).from(project)
        .innerJoin(owner, eq(project.userId, owner.id)).where(owned).for('update', { of: project });
      if (!locked) return reply(null, 404);
      let proposal;
      try {
        proposal = proposalFor(locked.config, body.selected, body.baseline, {
          materials,
          totals,
          brand: brand.trim(),
        }, images);
      } catch {
        return reply(null, 409);
      }
      const reviewers = await tx.select({ id: user.id }).from(user).where(and(activeReviewer,
        sql`lower(${user.email}) = lower(${email.trim()})`)).limit(2);
      if (reviewers.length !== 1 || reviewers[0].id === actor) return reply(null, 422);
      const [created] = await tx.insert(review).values({
        projectId,
        ownerId: actor,
        reviewerId: reviewers[0].id,
        proposal,
        expiresAt: sql`now() + ${days} * interval '1 day'`,
      }).returning({ id: review.id });
      return reply(created, 201);
    });
  } catch {
    return reply(null, 503);
  }
}

export async function PATCH(request: Request) {
  const actor = (await auth())?.user?.id;
  if (!actor) return reply(null, 401);
  const body = await readBody(request, 8192).catch(() => null);
  if (!body || !validReviewId(body.id)) return reply(null, 400);
  const id = body.id;
  const revoke = body.action === 'revoke';
  const keys = revoke ? ['id', 'action'] : ['id', 'action', 'feedback'];
  if (Object.keys(body).some(key => !keys.includes(key))) return reply(null, 400);
  let values;
  try {
    values = revoke ? { revokedAt: sql`clock_timestamp()` } : {
      ...reviewFeedback(body.feedback, body.action),
      decidedAt: sql`clock_timestamp()`,
    };
  } catch {
    return reply(null, 400);
  }
  try {
    const [updated] = await db.update(review).set(values).where(and(
      eq(review.id, id),
      exists(db.select({ id: project.id }).from(project).innerJoin(owner, eq(owner.id, project.userId))
        .where(and(source, activeOwner))),
      revoke ? and(eq(review.ownerId, actor), isNull(review.revokedAt)) : and(
        eq(review.reviewerId, actor), available, isNull(review.decision),
        exists(db.select({ id: user.id }).from(user).where(and(eq(user.id, actor), activeReviewer))),
      ),
    )).returning({ id: review.id });
    return updated ? reply(updated) : reply(null, 404);
  } catch {
    return reply(null, 503);
  }
}
