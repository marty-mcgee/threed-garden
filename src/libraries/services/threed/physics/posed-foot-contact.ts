import type { RapierCollider } from '@react-three/rapier';
import { Quaternion, Vector3 } from 'three';
import { sweptPointSphereGap, type ThreeDActionCollisionSample } from './action-collision-core';

export type FootShapePose = {
  shape: RapierCollider['shape'];
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number; w: number };
};

type Pose = { position: Vector3; rotation: Quaternion };
type SampledPart = Pose & { shape: RapierCollider['shape']; previous?: Pose };
const sampledParts = new WeakMap<ThreeDActionCollisionSample, SampledPart[]>();
const lastPose = new WeakMap<RapierCollider['shape'], { sample: ThreeDActionCollisionSample; pose: Pose }>();

// A render frame may produce several animation samples before the next physics step.
// Keep each pose with its sample so the ball owner checks the foot at the time of the swing.
export function recordKickFootPose(sample: ThreeDActionCollisionSample, parts: readonly FootShapePose[]) {
  if (!parts.length) return;
  sampledParts.set(sample, parts.map(({ shape, position, rotation }) => {
    const pose = {
      position: new Vector3().copy(position),
      rotation: new Quaternion().copy(rotation),
    };
    const last = lastPose.get(shape);
    const continuous = last && last.sample.requestId === sample.requestId
      && last.sample.pointId === sample.pointId && last.sample.actorMarkerId === sample.actorMarkerId
      && last.sample.to.x === sample.from.x && last.sample.to.y === sample.from.y && last.sample.to.z === sample.from.z;
    lastPose.set(shape, { sample, pose });
    return { ...pose, shape, previous: continuous ? last.pose : undefined };
  }));
}

const stationary = { x: 0, y: 0, z: 0 };

/** Ask Rapier about the posed boot and the live ball. Unmeasurable rigs use their existing bone sweep. */
export function kickFootBallGap(sample: ThreeDActionCollisionSample, ball: RapierCollider): number {
  const parts = sampledParts.get(sample);
  if (!parts) return sweptPointSphereGap(sample, ball.translation(), ball.radius());
  let gap = Infinity;
  const ballPosition = ball.translation();
  const ballRotation = ball.rotation();
  const ballShape = ball.shape;
  for (const part of parts) {
    const distance = part.shape.contactShape(part.position, part.rotation, ballShape, ballPosition, ballRotation, Infinity)?.distance;
    if (distance !== undefined) gap = Math.min(gap, Math.max(0, distance));
    if (gap === 0) break;
    if (!part.previous) continue;
    // Rapier casts translate a fixed orientation. Split a rotating swing into short arcs.
    const start = part.previous;
    const slices = Math.max(1, Math.ceil(start.rotation.angleTo(part.rotation) / (Math.PI / 36)));
    const velocity = part.position.clone().sub(start.position).divideScalar(slices);
    const position = start.position.clone();
    const rotation = new Quaternion();
    for (let i = 0; i < slices; i++) {
      rotation.slerpQuaternions(start.rotation, part.rotation, (i + 0.5) / slices);
      if (part.shape.castShape(position, rotation, velocity, ballShape, ballPosition, ballRotation, stationary, 0, 1, true)) return 0;
      position.add(velocity);
    }
  }
  return gap;
}
