import { and, eq, or } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { multimediaAlbums as albums, multimediaMedia as media } from '@/libraries/schema/multimedia';
import { positiveId, publicRecord } from '@/libraries/services/multimedia/access';
import { publicAlbumScope, publicMediaScope } from '@/libraries/services/multimedia/authority';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const mediaId = positiveId(params.get('mediaId'));
  if (!mediaId || mediaId > 2_147_483_647 || [...params].length !== 1) {
    return NextResponse.json({ success: false, error: 'Invalid Media ID.' }, { status: 400, headers });
  }

  try {
    const viewerId = (await auth())?.user?.id;
    const [item] = await db.select({
      id: media.id, fileUrl: media.fileUrl, fileType: media.fileType, userId: media.userId,
    }).from(media).leftJoin(albums, eq(media.albumId, albums.id)).where(and(
      eq(media.id, mediaId),
      eq(media.isActive, true),
      or(
        viewerId ? eq(media.userId, viewerId) : undefined,
        and(eq(media.userId, albums.userId), publicAlbumScope(), publicMediaScope()),
      ),
    )).limit(1);
    const fileUrl = item && publicRecord('media', item).fileUrl;
    if (!item || !item.fileType.startsWith('video/') || typeof fileUrl !== 'string'
      || !/^\/(?!\/)[^\s\\\u0000-\u001f\u007f]+$/.test(fileUrl)) {
      return NextResponse.json({ success: false, error: 'Video Media not found.' }, { status: 404, headers });
    }
    return NextResponse.json({ success: true, data: { id: item.id, fileUrl } }, { headers });
  } catch {
    return NextResponse.json({ success: false, error: 'Video Media is temporarily unavailable.' }, { status: 503, headers });
  }
}
