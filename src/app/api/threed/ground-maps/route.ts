import { readableProject } from '@/libraries/services/project/read-access';
import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { put } from '@vercel/blob';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { project } from '@/libraries/schema/project';
import { threedGroundMaps } from '@/libraries/schema/threed';
import { createThreeDBlobPath } from '@/libraries/services/threed/models/model-blob-paths';
import { getBulkLocalImageDimensions } from '@/libraries/services/threed/models/model-image-limits-core';
import { detachGroundMap, lockGroundMapProject, releaseGroundMapImage } from '@/libraries/services/threed/ground-maps/project-ground-map-storage';

export const runtime = 'nodejs';
const MAX_BYTES = 16 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function positiveId(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

async function ownedProject(userId: string, projectId: number) {
  const [row] = await db.select({ id: project.id }).from(project).where(and(
    eq(project.id, projectId), eq(project.userId, userId),
  )).limit(1);
  return row ?? null;
}

export async function GET(request: NextRequest) {
  const session = await auth();
  const { searchParams } = new URL(request.url);
  const projectId = positiveId(searchParams.get('projectId'));
  if (!projectId) return NextResponse.json({ success: false, error: 'Invalid Project ID' }, { status: 400 });
  const support = searchParams.get('support');
  const owner = support === null ? await readableProject(projectId, session?.user?.id)
    : await (await import('@/libraries/services/project/support-view')).readProjectSupportView(session?.user?.id, support, projectId);
  if (!owner?.userId) return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
  const [row] = await db.select().from(threedGroundMaps).where(and(
    eq(threedGroundMaps.projectId, projectId), eq(threedGroundMaps.userId, owner.userId),
  )).limit(1);
  const data = row ? { id: row.id, name: row.name, filePath: row.filePath, fileName: row.fileName,
    width: row.width, height: row.height, sourceProvider: row.sourceProvider, attribution: row.attribution } : null;
  return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  const userId = session.user.id;
  const form = await request.formData();
  const projectId = positiveId(form.get('projectId'));
  const file = form.get('file');
  if (!projectId || !(file instanceof File) || file.size <= 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ success: false, error: 'Choose a Ground Map image up to 16 MB' }, { status: 400 });
  }
  if (!IMAGE_TYPES.has(file.type)) return NextResponse.json({ success: false, error: 'Ground Map must be PNG, JPG, or WebP' }, { status: 415 });
  if (!await ownedProject(userId, projectId)) return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
  let dimensions: { width: number; height: number };
  try { dimensions = getBulkLocalImageDimensions(new Uint8Array(await file.arrayBuffer()), file.type); }
  catch (error) { return NextResponse.json({ success: false, error: error instanceof Error ? error.message : 'Invalid Ground Map image' }, { status: 400 }); }
  const clean = (value: FormDataEntryValue | null, limit: number) => typeof value === 'string' && value.trim() ? value.trim().slice(0, limit) : null;
  const name = clean(form.get('name'), 255) ?? file.name.replace(/\.[^.]+$/, '').slice(0, 255);
  const sourceProvider = clean(form.get('sourceProvider'), 120);
  const attribution = clean(form.get('attribution'), 1000);
  const blob = await put(createThreeDBlobPath(userId, 'ground-maps', file.name, crypto.randomUUID()), file, {
    access: 'public', addRandomSuffix: false, contentType: file.type,
  });
  let previousPath: string | undefined;
  try {
    const fields = {
      name,
      fileName: file.name.slice(0, 255),
      filePath: blob.url,
      fileSize: file.size,
      mimeType: file.type,
      width: dimensions.width,
      height: dimensions.height,
      sourceProvider,
      attribution,
    };
    const result = await db.transaction(async tx => {
      if (!await lockGroundMapProject(tx, userId, projectId)) return null;
      const [previous] = await tx.select({ filePath: threedGroundMaps.filePath }).from(threedGroundMaps)
        .where(and(eq(threedGroundMaps.projectId, projectId), eq(threedGroundMaps.userId, userId))).limit(1);
      previousPath = previous?.filePath;
      const [row] = await tx.insert(threedGroundMaps).values({ ...fields, userId, projectId })
        .onConflictDoUpdate({
          target: threedGroundMaps.projectId,
          set: { ...fields, updatedAt: new Date() },
        }).returning();
      return row;
    });
    if (!result) {
      await releaseGroundMapImage(userId, projectId, blob.url);
      return NextResponse.json({ success: false, error: 'Project not found' }, { status: 404 });
    }
    await releaseGroundMapImage(userId, projectId, previousPath);
    return NextResponse.json({ success: true, data: result }, { status: previousPath ? 200 : 201 });
  } catch (error) {
    await releaseGroundMapImage(userId, projectId, blob.url);
    await releaseGroundMapImage(userId, projectId, previousPath);
    throw error;
  }
}

export async function DELETE(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  const projectId = positiveId(new URL(request.url).searchParams.get('projectId'));
  if (!projectId) return NextResponse.json({ success: false, error: 'Invalid Project ID' }, { status: 400 });
  const userId = session.user.id;
  let filePath: string | undefined;
  try {
    await db.transaction(async tx => {
      if (await lockGroundMapProject(tx, userId, projectId)) {
        filePath = await detachGroundMap(tx, userId, projectId);
      }
    });
  } finally {
    await releaseGroundMapImage(userId, projectId, filePath);
  }
  if (!filePath) return NextResponse.json({ success: false, error: 'Ground Map not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}
