import { del, put } from '@vercel/blob';
import { and, eq, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { project } from '@/libraries/schema/project';
import { createThreeDBlobPath } from '@/libraries/services/threed/models/model-blob-paths';
import { parseProjectFeaturedImage } from '@/libraries/services/project/featured-image';

function projectNumber(request: Request) {
  const id = new URL(request.url).searchParams.get('id') ?? '';
  return /^[1-9]\d{0,9}$/.test(id) && Number(id) <= 2147483647 ? Number(id) : null;
}

export async function POST(request: Request) {
  const userId = (await auth())?.user?.id;
  if (!userId) return new Response(null, { status: 401 });
  const id = projectNumber(request);
  if (!id || request.headers.get('content-type') !== 'image/jpeg') return new Response(null, { status: 400 });
  const size = Number(request.headers.get('content-length'));
  if (!Number.isInteger(size) || size < 1 || size > 2097152) return new Response(null, { status: 413 });
  const owned = and(eq(project.id, id), eq(project.userId, userId));
  const [initial] = await db.select({ previous: sql<string | null>`${project.metadata}->>'featured_image'` }).from(project).where(owned).limit(1);
  if (!initial) return new Response(null, { status: 404 });

  let jpeg: Buffer;
  try {
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length !== size || bytes[0] !== 255 || bytes[1] !== 216) throw Error();
    const input = sharp(bytes, { limitInputPixels: 1600000 });
    const info = await input.metadata();
    if (info.format !== 'jpeg' || info.width !== 1280 || info.height !== 720) throw Error();
    jpeg = await input.jpeg({ quality: 85, mozjpeg: true }).toBuffer();
    if (jpeg.length > 1048576) throw Error();
  } catch {
    return new Response(null, { status: 422 });
  }

  let url: string;
  try {
    const path = createThreeDBlobPath(userId, 'previews', `project-${id}.jpg`, crypto.randomUUID());
    const blob = await put(path, jpeg, {
      access: 'public',
      addRandomSuffix: false,
      contentType: 'image/jpeg',
    });
    url = parseProjectFeaturedImage(blob.url)!;
  } catch {
    return new Response(null, { status: 502 });
  }

  // One conditional update preserves other metadata and rejects concurrent replacements.
  // Never remove an older image, which may still belong to a copy or a manual assignment.
  try {
    const [saved] = await db.update(project).set({
      metadata: sql`coalesce(${project.metadata}, '{}'::jsonb) || ${JSON.stringify({ featured_image: url })}::jsonb`,
      updatedAt: new Date(),
    }).where(and(owned, sql`(${project.metadata}->>'featured_image') IS NOT DISTINCT FROM ${initial.previous}::text`))
      .returning({ id: project.id });
    if (saved) return new Response(null, { status: 204 });
  } catch {
    // The database may have committed before the connection failed.
    return new Response(null, { status: 503 });
  }
  await del(url).catch(() => console.warn('Unassigned Project preview could not be removed.'));
  return new Response(null, { status: 409 });
}
