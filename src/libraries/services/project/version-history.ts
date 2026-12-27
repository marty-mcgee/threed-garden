import { eq } from 'drizzle-orm';
import type { Transaction } from '@/libraries/db/client';
import { projectVersion, type projectThreedMarkers } from '@/libraries/schema/project';
import { threedGroups, threedGroupDesignMembers, threedGroupModelMembers } from '@/libraries/schema/threed/groups';
import { parseThreeDGroups } from '../threed/design/groups';
import { parseEstimate } from '../threed/design/estimate-contract';
import { parseProjectThreeDMarkerSnapshot } from '../threed/markers/project-marker-snapshot-core';
import { versionPreview, type ProjectVersionSnapshot } from './version-snapshot';

async function savedGroups(tx: Transaction, projectId: number) {
  const groups = await tx.select().from(threedGroups).where(eq(threedGroups.projectId, projectId));
  if (!groups.length) return [];
  const designs = await tx.select().from(threedGroupDesignMembers).where(eq(threedGroupDesignMembers.projectId, projectId));
  const models = await tx.select().from(threedGroupModelMembers).where(eq(threedGroupModelMembers.projectId, projectId));
  return parseThreeDGroups(groups.map(group => ({
    id: group.id,
    name: group.name,
    entityIds: designs.filter(item => item.groupId === group.id).map(item => item.entityId),
    markerIds: models.filter(item => item.groupId === group.id).map(item => item.markerId),
  })));
}

// Called only after confirming the locked owner's Project, placements and projection.
export async function recordProjectVersion(tx: Transaction, ownerId: string, projectId: number,
  saved: Pick<ProjectVersionSnapshot, 'architecture' | 'viewState' | 'terrain' | 'metersPerSceneUnit'> & {
    rows: (typeof projectThreedMarkers.$inferSelect)[];
    estimate: unknown;
    groups?: ProjectVersionSnapshot['groups'];
  }) {
  const snapshot: ProjectVersionSnapshot = {
    version: 1,
    metersPerSceneUnit: saved.metersPerSceneUnit,
    architecture: saved.architecture,
    viewState: saved.viewState,
    groups: saved.groups ?? await savedGroups(tx, projectId),
    terrain: saved.terrain,
    ...(saved.estimate != null && { estimate: parseEstimate(saved.estimate) }),
    markers: parseProjectThreeDMarkerSnapshot(saved.rows.map(row => ({
      markerId: row.markerId,
      moduleType: row.markerType,
      assetId: row.sourceAssetId,
      name: row.name,
      position: {
        x: Number(row.positionX),
        y: Number(row.positionY),
        z: Number(row.positionZ),
      },
      positionSource: row.positionSource,
      color: row.color,
      icon: row.icon,
      label: row.label,
      isVisible: row.isVisible,
      isActive: row.isActive,
      data: row.data,
      metadata: row.metadata,
    }))),
  };
  const [version] = await tx.insert(projectVersion).values({
    ownerId,
    projectId,
    snapshot,
    preview: versionPreview(snapshot),
  }).returning({ id: projectVersion.id });
  return version.id;
}
