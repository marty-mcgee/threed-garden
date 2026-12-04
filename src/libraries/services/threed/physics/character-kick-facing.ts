import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { RapierCollider } from '@react-three/rapier';
import type { ThreeDActionCollisionPointId } from './action-collision-core';

type Boot = { pointId: ThreeDActionCollisionPointId; bone: THREE.Bone; collider: Pick<RapierCollider, 'vertices'> };
type Strike = { pointId: ThreeDActionCollisionPointId; sole: number; points: THREE.Vector3[] };
const trajectories = new WeakMap<readonly Boot[], WeakMap<THREE.AnimationClip, { frame: THREE.Matrix4; blendSeconds: number; strikes: Strike[] }>>();

/** Sample the mapped kick on a private rig. Playback and the physics world are untouched. */
function sampleKick(model: THREE.Object3D, clip: THREE.AnimationClip, boots: readonly Boot[], frame: THREE.Matrix4,
  blendSeconds: number) {
  const replica = clone(model);
  const originals: THREE.Object3D[] = [], copies: THREE.Object3D[] = [];
  model.traverse(node => originals.push(node));
  replica.traverse(node => copies.push(node));
  const bind = new Set<THREE.Skeleton>();
  for (let i = 0; i < copies.length; i++) {
    copies[i].uuid = originals[i].uuid; // Also support animation tracks bound by UUID.
    const mesh = copies[i] as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh) bind.add(mesh.skeleton);
  }
  for (const skeleton of bind) skeleton.pose();
  const base = new THREE.Group();
  base.matrix.copy(frame);
  base.matrixAutoUpdate = false;
  base.add(replica);
  const parts = boots.map(boot => {
    const floats = boot.collider.vertices();
    const corners: THREE.Vector3[] = [];
    const center = new THREE.Vector3();
    for (let i = 0; i < floats.length; i += 3) {
      const corner = new THREE.Vector3().fromArray(floats, i);
      corners.push(corner); center.add(corner);
    }
    center.divideScalar(corners.length);
    return { id: boot.pointId, node: copies[originals.indexOf(boot.bone)], center, corners, previous: new THREE.Vector3(Infinity) };
  }).filter(part => part.node && part.corners.length);
  const mixer = new THREE.AnimationMixer(replica);
  const action = mixer.clipAction(clip);
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  const strikes: Strike[] = [];
  const pos = new THREE.Vector3(), rot = new THREE.Quaternion(), scale = new THREE.Vector3();
  const count = Math.min(240, Math.max(2, Math.ceil(clip.duration * 60)));
  try {
    for (let step = 0; step < count; step++) {
      const time = clip.duration * step / count;
      mixer.update(step ? clip.duration / count : 0);
      base.updateMatrixWorld(true);
      for (const part of parts) {
        part.node.matrixWorld.decompose(pos, rot, scale);
        // Geometry already includes the Character and Model scales when the collider is cooked.
        const center = part.center.clone().applyQuaternion(rot).add(pos);
        const advancing = center.z > part.previous.z;
        part.previous.copy(center);
        if (!advancing || time < Math.min(blendSeconds, clip.duration / 2)) continue;
        let sole = Infinity;
        const interior = part.corners.map(corner => {
          const point = corner.clone().applyQuaternion(rot).add(pos);
          sole = Math.min(sole, point.y);
          return point.lerp(center, 0.5);
        });
        strikes.push({ pointId: part.id, sole, points: [center, ...interior] });
      }
    }
  } finally {
    mixer.stopAllAction();
    mixer.uncacheRoot(replica);
    for (const skeleton of bind) skeleton.dispose();
  }
  return strikes;
}

/** Aim the authored forward swing at the live sphere. The ball owner still requires physical contact. */
export function mappedKickFacing(input: {
  model: THREE.Object3D; bodyObject: THREE.Object3D; boots: readonly Boot[]; clip: THREE.AnimationClip;
  pointIds: readonly ThreeDActionCollisionPointId[]; actor: THREE.Vector3Like; ball: THREE.Vector3Like;
  radius: number; groundY?: number; blendSeconds: number;
}) {
  const { model, bodyObject, boots, clip, actor, ball } = input;
  const dx = ball.x - actor.x, dz = ball.z - actor.z, range = Math.hypot(dx, dz);
  if (!range || !model.parent || !boots.length || !(clip.duration > 0) || !(input.radius > 0)) return;
  bodyObject.updateWorldMatrix(true, false);
  model.parent.updateWorldMatrix(true, false);
  const pos = new THREE.Vector3(), rot = new THREE.Quaternion(), scale = new THREE.Vector3();
  bodyObject.matrixWorld.decompose(pos, rot, scale);
  const frame = new THREE.Matrix4().compose(pos, rot, scale.setScalar(1)).invert().multiply(model.parent.matrixWorld);
  let byClip = trajectories.get(boots);
  if (!byClip) { byClip = new WeakMap(); trajectories.set(boots, byClip); }
  let cached = byClip.get(clip);
  if (!cached || cached.blendSeconds !== input.blendSeconds || cached.frame.elements.some((v, i) => Math.abs(v - frame.elements[i]) > 1e-5)) {
    cached = { frame, blendSeconds: input.blendSeconds, strikes: sampleKick(model, clip, boots, frame, input.blendSeconds) };
    byClip.set(clip, cached);
  }
  const bearing = Math.atan2(dx, dz);
  let best = Infinity, yaw: number | undefined;
  for (const strike of cached.strikes) {
    if (!input.pointIds.includes(strike.pointId)) continue;
    const rise = input.groundY === undefined ? 0 : Math.max(0, input.groundY - actor.y - strike.sole);
    for (const point of strike.points) {
      if (point.z <= 0) continue;
      const vertical = actor.y + point.y + rise - ball.y;
      // Centering the sphere on a reachable interior boot point leaves room for normal variation in the stance.
      const distance = Math.hypot(Math.hypot(point.x, point.z) - range, vertical);
      if (distance < best) { best = distance; yaw = bearing - Math.atan2(point.x, point.z); }
    }
  }
  return yaw;
}
