import { Vector3 } from 'three';
import type { ProjectThreeDViewState } from '../markers/project-view-state-core';
import { sceneUnitsPerMetre } from '../scene-units';
import { entityElevation, EPS, wallFrame, type DesignDocument, type DesignWall, type PlanPoint } from './document';

export type WallElevationCamera = Pick<ProjectThreeDViewState, 'cameraPosition' | 'cameraTarget'>;

/** Screen direction of increasing Wall offset, sampled when opening the face editor. */
export function wallElevationDirection(
  doc: DesignDocument,
  wall: DesignWall,
  camera?: WallElevationCamera,
  metersPerSceneUnit = 1,
): 1 | -1 {
  const { start, end, dx, dz } = wallFrame(doc, wall);
  const planDirection = (Math.abs(dx) > EPS ? dx : dz) < 0 ? -1 : 1;
  if (!camera) return planDirection;

  const { cameraPosition, cameraTarget } = camera;
  const forward = new Vector3().subVectors(cameraTarget, cameraPosition).normalize();
  const right = new Vector3(-forward.z, 0, forward.x);
  if (right.lengthSq() <= EPS * EPS) return planDirection;
  right.normalize();

  const scale = sceneUnitsPerMetre(metersPerSceneUnit);
  // A viewer in the vertical Wall plane sees its edge, so neither face is preferred.
  const distanceFromWallPlane = (cameraPosition.z - start.z * scale) * dx
    - (cameraPosition.x - start.x * scale) * dz;
  if (Math.abs(distanceFromWallPlane) <= EPS) return planDirection;
  const baseline = entityElevation(doc, wall);
  function projectedX(point: PlanPoint) {
    const relative = new Vector3(point.x, baseline, point.z).multiplyScalar(scale).sub(cameraPosition);
    const depth = relative.dot(forward);
    // Aspect ratio, zoom and field of view apply the same positive factor to both endpoints.
    return depth > EPS ? relative.dot(right) / depth : NaN;
  }
  const span = projectedX(end) - projectedX(start);
  if (!Number.isFinite(span) || Math.abs(span) <= EPS) return planDirection;
  return span < 0 ? -1 : 1;
}
