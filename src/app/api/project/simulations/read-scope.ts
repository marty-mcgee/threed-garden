import { and, eq, or, sql } from 'drizzle-orm';
import { projectAssets, projectThreedMarkers } from '@/libraries/schema/project';
import { threedSimulations } from '@/libraries/schema/threed';

/** The Scene can dispatch one actor and target per runnable definition. */
export function sceneSupportedSteps() {
  return sql`jsonb_array_length(${threedSimulations.definition}->'steps') > 0 AND NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(${threedSimulations.definition}->'steps') AS step
    WHERE step->>'action' NOT IN ('runToTarget', 'kickBall', 'playMultimedia', 'pauseMultimedia', 'stopMultimedia', 'rewindMultimedia', 'nextTrack')
      OR step->>'actorMarkerId' <> ${threedSimulations.definition}->'steps'->0->>'actorMarkerId'
      OR step->>'targetMarkerId' <> ${threedSimulations.definition}->'steps'->0->>'targetMarkerId')
    AND NOT (
      EXISTS (SELECT 1 FROM jsonb_array_elements(${threedSimulations.definition}->'steps') AS step WHERE step->>'action' = 'kickBall')
      AND EXISTS (SELECT 1 FROM jsonb_array_elements(${threedSimulations.definition}->'steps') AS step WHERE step->>'action' IN ('playMultimedia', 'pauseMultimedia', 'stopMultimedia', 'rewindMultimedia', 'nextTrack'))
    )`;
}

/** An instance is visible to the runner only while its matching asset is assigned. */
export function activeSceneMarkerAsset(owner: string, projectId: number) {
  return and(
    eq(projectAssets.assetId, projectThreedMarkers.sourceAssetId),
    eq(projectAssets.projectId, projectId),
    eq(projectAssets.moduleId, projectThreedMarkers.threedId),
    eq(projectAssets.moduleType, 'threed'),
    eq(projectAssets.userId, owner),
    eq(projectAssets.isActive, true),
    or(
      and(eq(projectThreedMarkers.markerType, 'characters'), eq(projectAssets.assetType, 'threed_characters')),
      and(eq(projectThreedMarkers.markerType, 'models'), eq(projectAssets.assetType, 'threed_models')),
      and(eq(projectThreedMarkers.markerType, 'beds'), eq(projectAssets.assetType, 'threed_beds')),
      and(eq(projectThreedMarkers.markerType, 'farmbots'), eq(projectAssets.assetType, 'threed_farmbots')),
      and(eq(projectThreedMarkers.markerType, 'plantings'), eq(projectAssets.assetType, 'threed_plantings')),
    ),
  );
}
