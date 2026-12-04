import { and, eq, inArray, sql } from 'drizzle-orm';
import { db } from '@/libraries/db/client';
import { projectAssets, projectThreedMarkers } from '@/libraries/schema/project';
import { threedSimulations } from '@/libraries/schema/threed';
import { activeSceneMarkerAsset } from './read-scope';

export const simulationPreviewFields = {
  id: threedSimulations.id,
  name: threedSimulations.name,
  threedId: threedSimulations.threedId,
  targetMarkerId: sql<string>`${threedSimulations.definition}->'steps'->0->>'targetMarkerId'`,
};

export type PreviewRow = { id: number; name: string; threedId: number; targetMarkerId: string };

export async function withSceneTargetNames<Row extends PreviewRow>(rows: Row[], owner: string, projectId: number) {
  const targetIds = [...new Set(rows.map(simulation => simulation.targetMarkerId))];
  const modules = [...new Set(rows.map(simulation => simulation.threedId))];
  const markers = targetIds.length ? await db.select({
    id: projectThreedMarkers.markerId,
    name: projectThreedMarkers.name,
    threedId: projectThreedMarkers.threedId,
  }).from(projectThreedMarkers)
    .innerJoin(projectAssets, activeSceneMarkerAsset(owner, projectId))
    .where(and(
      eq(projectThreedMarkers.projectId, projectId),
      eq(projectThreedMarkers.userId, owner),
      eq(projectThreedMarkers.isActive, true),
      inArray(projectThreedMarkers.threedId, modules),
      inArray(projectThreedMarkers.markerId, targetIds),
    )) : [];
  const markersByModuleAndId = new Map(markers.map(marker => [`${marker.threedId}:${marker.id}`, marker]));
  return rows.map(row => {
    const target = markersByModuleAndId.get(`${row.threedId}:${row.targetMarkerId}`);
    return {
      ...row,
      targetName: target?.name ?? null,
      targetMarkerId: target?.id ?? null,
    };
  });
}
