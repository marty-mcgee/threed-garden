import { directCollaboratorCount, hasProjectGrant } from '@/libraries/services/project/project-grants';
import { readProjectFeaturedImage } from '@/libraries/services/project/featured-image';
// app/api/map/projects/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/libraries/auth';
import { db } from '@/libraries/db/client';
import { project, projectAssets, projectThreedMarkers, projectMultimedia, projectTraffic, projectThreed } from '@/libraries/schema/project';
import { multimedia } from '@/libraries/schema/multimedia';
import { threed } from '@/libraries/schema/threed';
import { traffic } from '@/libraries/schema/traffic';
import { eq, and, desc, lt, ne, or, sql, count, getTableName } from 'drizzle-orm';
import { readableTaskAssignment, readThreeDTasks } from '@/libraries/services/threed/tasks/read-scope';

// ============================================
// GET /api/map/projects - Get projects with map data
// Query Parameters:
//   - includeInactive (optional): Include inactive projects
//   - limit (optional): Max records (default: 50)
//   - offset (optional): Pagination offset
// ============================================
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    const userId = session?.user?.id;

    const { searchParams } = new URL(request.url);
    const namesOnly = searchParams.get('fields') === 'names';
    const before = namesOnly ? searchParams.get('before') : null;
    if (before !== null && (!/^[1-9]\d{0,9}$/.test(before) || Number(before) > 2147483647)) {
      return NextResponse.json({ success: false }, { status: 400 });
    }
    const includeInactive = !namesOnly && searchParams.get('includeInactive') === 'true';
    const limit = parseInt(searchParams.get('limit') || '50');
    const offset = parseInt(searchParams.get('offset') || '0');

    const page = await readThreeDTasks(userId, 'project', async scope => {
      const visibleAssets = or(ne(projectAssets.assetType, 'threed_tasks'), readableTaskAssignment(projectAssets.assetId, scope));
      // Explicit identifiers survive Drizzle's single-table SELECT unqualification.
      const outerProjectId = sql`${sql.identifier(getTableName(project))}.${sql.identifier('id')}`;
      const outerProjectOwner = sql`${sql.identifier(getTableName(project))}.${sql.identifier('user_id')}`;

      // Public discovery requires an active, readable asset. Owners and
      // collaborators can also open Projects that are still empty.
      const publicDiscovery = and(eq(project.isPublic, true), sql`EXISTS (
        SELECT 1 FROM ${projectAssets}
        WHERE ${projectAssets.projectId} = ${outerProjectId}
          AND ${projectAssets.userId} = ${outerProjectOwner}
          AND ${projectAssets.isActive} = true
          AND ${visibleAssets}
      )`);
      const projectScope = and(
        userId ? or(publicDiscovery, eq(project.userId, userId), hasProjectGrant(userId)) : publicDiscovery,
        includeInactive ? undefined : eq(project.isActive, true),
      );
      if (namesOnly) {
        const rows = await db.select({
          id: project.id,
          name: project.name,
        }).from(project).where(and(projectScope, before ? lt(project.id, Number(before)) : undefined))
          .orderBy(desc(project.id)).limit(101);
        return {
          names: rows.slice(0, 100),
          next: rows.length > 100 ? rows[99].id : null,
        };
      }

      // ✅ Build base query for projects
      const query = db
        .select({
          id: project.id,
          ownerId: project.userId,
          name: project.name,
          metadata: project.metadata,
          description: project.description,
          slug: project.slug,
          isActive: project.isActive,
          isPublic: project.isPublic,
          isShared: userId ? hasProjectGrant(userId).as('is_shared') : sql<boolean>`false`.as('is_shared'),
          directCollaborators: userId ? directCollaboratorCount(userId) : sql<null>`null`,
          createdAt: project.createdAt,
          updatedAt: project.updatedAt,
          sceneAssetCount: sql<number>`(
            SELECT COUNT(*) FROM ${projectThreedMarkers}
            WHERE ${projectThreedMarkers.projectId} = ${outerProjectId}
            AND ${projectThreedMarkers.userId} = ${outerProjectOwner}
            AND ${projectThreedMarkers.isActive} = true
          )`.as('sceneAssetCount'),
          // ✅ Count assets for this project
          assetCount: sql<number>`(
            SELECT COUNT(*)
            FROM ${projectAssets}
            WHERE ${projectAssets.projectId} = ${outerProjectId}
            AND ${projectAssets.userId} = ${outerProjectOwner}
            AND ${projectAssets.isActive} = true
            AND ${visibleAssets}
          )`.as('assetCount'),
        })
        .from(project)
        .where(projectScope);

      // ✅ Get total count for pagination
      const [countResult] = await db
        .select({ count: count() })
        .from(project)
        .where(projectScope);

      const total = countResult?.count || 0;

      // ✅ Get paginated results
      const results = await query
        .orderBy(
          ...(userId ? [sql`case when ${project.userId} = ${userId} then 0 when ${hasProjectGrant(userId)} then 1 else 2 end`] : []),
          ...(userId ? [sql`case when ${project.userId} = ${userId} then coalesce(${project.updatedAt}, ${project.createdAt}) end desc nulls last`] : []),
          desc(project.createdAt),
          desc(project.id),
        )
        .limit(limit)
        .offset(offset);
      return { results, total };
    });

    if (page.names) {
      return NextResponse.json({
        projects: page.names,
        next: page.next,
      }, { headers: { 'Cache-Control': 'private, no-store' } });
    }
    const { results, total } = page;

    // ✅ For each project, check if it has traffic or threed data
    const projectsWithTypes = await Promise.all(
      results.map(async (proj) => {
        const [trafficModules, threedModules, multimediaModules] = await Promise.all([
          db
            .select({ count: count() })
            .from(projectTraffic)
            .innerJoin(traffic, eq(projectTraffic.trafficId, traffic.id))
            .where(
              and(
                eq(projectTraffic.projectId, proj.id),
                eq(projectTraffic.isActive, true),
                eq(traffic.isActive, true),
                proj.ownerId ? eq(projectTraffic.userId, proj.ownerId) : sql`false`
              )
            ),
          db
            .select({ count: count() })
            .from(projectThreed)
            .innerJoin(threed, eq(projectThreed.threedId, threed.id))
            .where(
              and(
                eq(projectThreed.projectId, proj.id),
                eq(projectThreed.isActive, true),
                eq(threed.isActive, true),
                proj.ownerId ? eq(projectThreed.userId, proj.ownerId) : sql`false`
              )
            ),
          db
            .select({ count: count() })
            .from(projectMultimedia)
            .innerJoin(multimedia, eq(projectMultimedia.multimediaId, multimedia.id))
            .where(
              and(
                eq(projectMultimedia.projectId, proj.id),
                eq(projectMultimedia.isActive, true),
                eq(multimedia.isActive, true),
                proj.ownerId ? eq(projectMultimedia.userId, proj.ownerId) : sql`false`
              )
            ),
        ]);

        const moduleCounts = {
          traffic: Number(trafficModules[0]?.count || 0),
          threed: Number(threedModules[0]?.count || 0),
          multimedia: Number(multimediaModules[0]?.count || 0),
        };

        return {
          id: proj.id,
          name: proj.name,
          featured_image: readProjectFeaturedImage(proj.metadata),
          description: proj.description || '',
          slug: proj.slug,
          hasTraffic: moduleCounts.traffic > 0,
          hasThreeD: moduleCounts.threed > 0,
          hasMultimedia: moduleCounts.multimedia > 0,
          moduleCounts,
          assetCount: proj.assetCount || 0,
          sceneAssetCount: proj.sceneAssetCount || 0,
          isActive: proj.isActive,
          isPublic: proj.isPublic,
          isOwned: Boolean(userId && proj.ownerId === userId),
          ...(userId && proj.ownerId === userId ? { directCollaborators: proj.directCollaborators } : {}),
          ...(userId && proj.ownerId === userId && proj.updatedAt ? { updatedAt: proj.updatedAt } : {}),
          ...(userId && proj.ownerId === userId && !proj.updatedAt && proj.createdAt ? { createdAt: proj.createdAt } : {}),
          isShared: proj.isShared === true && proj.ownerId !== userId,
        };
      })
    );

    return NextResponse.json({
      success: true,
      projects: projectsWithTypes,  // ✅ Changed from 'data' to 'projects' to match page.tsx expectation
      pagination: {
        limit,
        offset,
        total,
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Error fetching map projects:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch projects' },
      { status: 500 }
    );
  }
}
