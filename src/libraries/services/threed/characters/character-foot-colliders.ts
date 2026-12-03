import * as THREE from 'three';
import type { RapierCollider, RapierContext, RapierRigidBody } from '@react-three/rapier';
import type { ThreeDActionCollisionPointId } from '../physics/action-collision-core';
import { createCharacterLegPose } from './character-leg-pose';

function footSide(bone: THREE.Bone): ThreeDActionCollisionPointId | undefined {
  const name = bone.name.split(/[:|]/).at(-1)!.replace(/^mixamorig\d*/i, '').replace(/[^a-z]/gi, '').toLowerCase();
  if (!/foot|toe/.test(name) || /ik/.test(name)) return;
  if (/left|(?:foot|toe|toebase|toes)l$/.test(name)) return 'left-foot';
  if (/right|(?:foot|toe|toebase|toes)r$/.test(name)) return 'right-foot';
}

// Rapier needs a three-dimensional hull. Some toe-tip bones only own an edge or a face.
function hasVolume(vertices: number[]) {
  const first = new THREE.Vector3().fromArray(vertices);
  const direction = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const point = new THREE.Vector3();
  for (let i = 3; i < vertices.length; i += 3) {
    point.fromArray(vertices, i).sub(first);
    if (!direction.lengthSq()) {
      if (point.lengthSq() > 1e-14) direction.copy(point).normalize();
    } else if (!normal.lengthSq()) {
      normal.crossVectors(direction, point);
      if (normal.lengthSq() > 1e-14) normal.normalize(); else normal.set(0, 0, 0);
    } else if (Math.abs(normal.dot(point)) > 1e-7) return true;
  }
  return false;
}

// Triangle meshes are open surfaces. Rapier's analytic sphere contacts also catch a sole
// that moves within its parent body between steps, a motion not included in body CCD.
function createSolePatches(collider: RapierCollider, bone: THREE.Bone, inverseBody: THREE.Matrix4,
  body: RapierRigidBody, world: RapierContext['world'], rapier: RapierContext['rapier']) {
  const position = new THREE.Vector3(), rotation = new THREE.Quaternion();
  bone.matrixWorld.decompose(position, rotation, new THREE.Vector3());
  const toBody = new THREE.Matrix4().compose(position, rotation, new THREE.Vector3(1, 1, 1)).premultiply(inverseBody);
  const vertices = collider.vertices(); // Cooked hull corners, without duplicated skin vertices.
  const box = new THREE.Box3(), center = new THREE.Vector3(), size = new THREE.Vector3();
  const quarters: THREE.Vector3[][] = [[], [], [], []];
  for (let i = 0; i < vertices.length; i += 3) box.expandByPoint(position.fromArray(vertices, i).applyMatrix4(toBody));
  box.getCenter(center);
  for (let i = 0; i < vertices.length; i += 3) {
    const corner = new THREE.Vector3().fromArray(vertices, i);
    position.copy(corner).applyMatrix4(toBody);
    quarters[Number(position.x > center.x) + 2 * Number(position.z > center.z)].push(corner);
  }
  box.getSize(size);
  const radius = Math.min(size.x / 4, size.y / 2, size.z / 4);
  if (!(radius > 0)) return [];
  return quarters.filter(corners => corners.length).map(corners => ({ corners, radius,
    // The other collider can enable dynamic/dynamic contacts too. These patches
    // participate in the same managed-ball filter as the main boot hull.
    collider: world.createCollider(rapier.ColliderDesc.ball(radius).setMass(0).setFriction(0)
      .setActiveHooks(rapier.ActiveHooks.FILTER_CONTACT_PAIRS)
      .setActiveCollisionTypes(rapier.ActiveCollisionTypes.DYNAMIC_FIXED | rapier.ActiveCollisionTypes.DYNAMIC_KINEMATIC), body),
  }));
}

/** Fit convex shapes to the rendered boot and toe geometry once, then move them with their bones. */
export function createCharacterFootColliders(model: THREE.Object3D, bodyObject: THREE.Object3D,
  body: RapierRigidBody, world: RapierContext['world'], rapier: RapierContext['rapier'], capsule?: RapierCollider) {
  bodyObject.updateWorldMatrix(true, false);
  bodyObject.updateMatrixWorld(true);
  const vertex = new THREE.Vector3();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const inverseRigidFrame = new THREE.Matrix4();
  const unit = new THREE.Vector3(1, 1, 1);
  const points = new Map<THREE.Bone, number[]>();
  model.traverse(child => {
    const node = child as THREE.SkinnedMesh;
    if (!node.isSkinnedMesh) return;
    const { skinIndex, skinWeight } = node.geometry.attributes;
    if (!skinIndex || !skinWeight) return;
    const bones = node.skeleton.bones.map(bone => footSide(bone) ? bone : undefined);
    for (let i = 0; i < skinIndex.count; i++) {
      let dominant = 0;
      for (let j = 1; j < 4; j++) {
        if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, dominant)) dominant = j;
      }
      const bone = bones[skinIndex.getComponent(i, dominant)];
      if (!bone || skinWeight.getComponent(i, dominant) <= 0) continue;
      let vertices = points.get(bone);
      if (!vertices) { vertices = []; points.set(bone, vertices); }
      node.getVertexPosition(i, vertex).applyMatrix4(node.matrixWorld);
      vertices.push(vertex.x, vertex.y, vertex.z);
    }
  });

  const colliders: { pointId: ThreeDActionCollisionPointId; bone: THREE.Bone; collider: RapierCollider;
    previousPosition: THREE.Vector3; previousRotation: THREE.Quaternion; patches: ReturnType<typeof createSolePatches> }[] = [];
  const inverseBody = new THREE.Matrix4();
  bodyObject.matrixWorld.decompose(position, rotation, scale);
  inverseBody.compose(position, rotation, unit).invert();
  let bootTop = -Infinity;
  let bootThickness = 0;
  for (const [bone, vertices] of points) {
    if (vertices.length < 12) continue;
    // Retain the visible model's units and scale. Only the bone's rigid transform moves a Rapier shape.
    bone.matrixWorld.decompose(position, rotation, scale);
    inverseRigidFrame.compose(position, rotation, unit).invert();
    let partTop = -Infinity;
    let partBottom = Infinity;
    for (let i = 0; i < vertices.length; i += 3) {
      const height = vertex.fromArray(vertices, i).applyMatrix4(inverseBody).y;
      partTop = Math.max(partTop, height);
      partBottom = Math.min(partBottom, height);
      vertex.fromArray(vertices, i).applyMatrix4(inverseRigidFrame).toArray(vertices, i);
    }
    if (!vertices.every(Number.isFinite) || !hasVolume(vertices)) continue;
    const desc = rapier.ColliderDesc.convexHull(new Float32Array(vertices));
    if (!desc) continue;
    // The controller already owns the character mass. Low-friction soles let Ecctrl steer on slopes.
    desc.setMass(0).setFriction(0).setActiveHooks(rapier.ActiveHooks.FILTER_CONTACT_PAIRS);
    const collider = world.createCollider(desc, body);
    bootTop = Math.max(bootTop, partTop);
    bootThickness = Math.max(bootThickness, partTop - partBottom);
    colliders.push({ pointId: footSide(bone)!, collider, bone, patches: createSolePatches(collider, bone, inverseBody, body, world, rapier),
      previousPosition: new THREE.Vector3(Infinity, Infinity, Infinity), previousRotation: new THREE.Quaternion() });
  }

  // Give the fitted feet the space they occupy below the core, preserving the head height and mass.
  const supportsBody = new Set(colliders.map(part => part.pointId)).size === 2;
  const ccd = supportsBody ? { enabled: body.isCcdEnabled(), prediction: body.softCcdPrediction() } : undefined;
  if (ccd) {
    // A discrete step can pass a thin boot through a triangle or heightfield between poses.
    body.enableCcd(true);
    body.setSoftCcdPrediction(Math.max(ccd.prediction, bootThickness));
  }
  const core = capsule && supportsBody ? { half: capsule.halfHeight(), mass: capsule.mass(),
    center: capsule.translationWrtParent()! } : undefined;
  if (capsule && core) {
    const newHalf = THREE.MathUtils.clamp((core.center.y + core.half - capsule.radius() - bootTop) / 2, 0, core.half);
    capsule.setHalfHeight(newHalf);
    capsule.setTranslationWrtParent({ x: core.center.x, y: core.center.y + core.half - newHalf, z: core.center.z });
    capsule.setMass(core.mass);
  }

  const inverseBodyRotation = new THREE.Quaternion();
  const bodyPosition = new THREE.Vector3();
  const bodyRotation = new THREE.Quaternion();
  const up = new THREE.Vector3(), lowest = new THREE.Vector3();
  const actorPos = new THREE.Vector3(), actorRot = new THREE.Quaternion();
  const ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  const ankleTarget = new THREE.Vector3(), kneePoint = new THREE.Vector3();
  const queryFilter = rapier.QueryFilterFlags.EXCLUDE_SENSORS | rapier.QueryFilterFlags.EXCLUDE_DYNAMIC;
  const walkableNormalY = Math.cos(Math.PI / 2.5); // Ecctrl's walkable slope limit.
  const legs = colliders.filter(part => /foot/i.test(part.bone.name)).flatMap(({ bone, pointId }) => {
    const pose = createCharacterLegPose(bone);
    return pose ? [{ ankle: bone, pose, parts: colliders.filter(part => part.pointId === pointId) }] : [];
  });
  function refreshFrame() {
    bodyObject.updateWorldMatrix(true, false);
    bodyObject.matrixWorld.decompose(bodyPosition, inverseBodyRotation, scale);
    inverseBodyRotation.invert();
    up.set(0, 1, 0).applyQuaternion(inverseBodyRotation);
  }
  function readPart(bone: THREE.Bone) {
    bone.updateWorldMatrix(true, false);
    bone.matrixWorld.decompose(position, rotation, scale);
    position.sub(bodyPosition).applyQuaternion(inverseBodyRotation);
    rotation.premultiply(inverseBodyRotation);
  }
  function lowestCorner(corners: THREE.Vector3[]) {
    let minHeight = Infinity;
    for (const corner of corners) {
      vertex.copy(corner).applyQuaternion(rotation);
      const height = vertex.dot(up);
      if (height < minHeight) { minHeight = height; lowest.copy(vertex); }
    }
    return lowest.add(position);
  }
  function restorePose() { for (const { pose } of legs) pose.restore(); }
  function constrainPose() {
    if (!legs.length) return;
    refreshFrame();
    actorPos.copy(body.translation());
    actorRot.copy(body.rotation());
    up.set(0, 1, 0).applyQuaternion(bodyRotation.copy(actorRot).invert());
    const slop = world.integrationParameters.normalizedAllowedLinearError * world.lengthUnit;
    for (const { ankle, pose, parts } of legs) {
      readPart(ankle.parent as THREE.Bone);
      kneePoint.copy(position).applyQuaternion(actorRot).add(actorPos);
      let penetration = 0;
      for (const { bone, patches } of parts) {
        readPart(bone);
        for (const patch of patches) {
          lowestCorner(patch.corners).applyQuaternion(actorRot).add(actorPos);
          const reach = kneePoint.y - lowest.y;
          if (reach <= 0) continue;
          ray.origin.x = lowest.x; ray.origin.y = kneePoint.y; ray.origin.z = lowest.z;
          const hit = world.castRayAndGetNormal(ray, reach, false, queryFilter, undefined, undefined, body);
          if (hit && hit.normal.y >= walkableNormalY) penetration = Math.max(penetration, reach - hit.timeOfImpact);
        }
      }
      if (penetration <= 2 * slop) continue;
      // Convert a physical world-up displacement into the rendered rig's world frame. The
      // rigid-body renderer can still be interpolating between the preceding two solver poses.
      ankle.getWorldPosition(ankleTarget);
      vertex.copy(up).applyQuaternion(bodyRotation.copy(inverseBodyRotation).invert());
      pose.plant(ankleTarget.addScaledVector(vertex, penetration));
    }
  }
  function update(groundProbeHit = false, gravityScale = 1) {
    if (!colliders.length) return;
    // Ecctrl's render loop suspends gravity as soon as its proximity probe sees the floor.
    // For supported rigs the feet must still fall into contact at the following Rapier step.
    // Airborne jump/fall and terminal-velocity scales remain with the controller.
    if (supportsBody && groundProbeHit && body.gravityScale() === 0 && gravityScale !== 0) {
      body.setGravityScale(gravityScale, false);
    }
    refreshFrame();
    let moved = false;
    for (const { collider, bone, previousPosition, previousRotation, patches } of colliders) {
      readPart(bone);
      if (previousPosition.distanceToSquared(position) < 1e-12 && 1 - Math.abs(previousRotation.dot(rotation)) < 1e-10) continue;
      collider.setTranslationWrtParent(position);
      collider.setRotationWrtParent(rotation);
      for (const patch of patches) {
        // The bottom of each sphere coincides with the posed surface in this part of the boot.
        patch.collider.setTranslationWrtParent(lowestCorner(patch.corners).addScaledVector(up, patch.radius));
      }
      previousPosition.copy(position);
      previousRotation.copy(rotation);
      moved = true;
    }
    if (moved && body.isSleeping()) body.wakeUp();
  }
  update();
  const handles = new Set(colliders.flatMap(({ collider, patches }) => [collider.handle, ...patches.map(p => p.collider.handle)]));
  return {
    colliders,
    supportsBody,
    handles,
    contactSolverFlags(a: number, b: number, managedBall: number | undefined) {
      if (!handles.has(a) && !handles.has(b)) return null;
      return managedBall !== undefined && (managedBall === a || managedBall === b)
        ? rapier.SolverFlags.EMPTY : rapier.SolverFlags.COMPUTE_IMPULSE;
    },
    restorePose,
    constrainPose,
    update,
    pose(pointId: string) {
      refreshFrame();
      const physicalPosition = body.translation();
      bodyRotation.copy(body.rotation());
      return colliders.filter(part => part.pointId === pointId).map(({ collider, bone }) => {
        readPart(bone);
        return { shape: collider.shape,
          position: position.clone().applyQuaternion(bodyRotation).add(physicalPosition),
          rotation: rotation.clone().premultiply(bodyRotation) };
      });
    },
    dispose() {
      restorePose();
      for (const { collider, patches } of colliders) {
        for (const patch of patches) if (patch.collider.isValid()) world.removeCollider(patch.collider, true);
        if (collider.isValid()) world.removeCollider(collider, true);
      }
      if (ccd && body.isValid()) {
        body.enableCcd(ccd.enabled);
        body.setSoftCcdPrediction(ccd.prediction);
      }
      if (core && capsule?.isValid()) {
        capsule.setHalfHeight(core.half);
        capsule.setTranslationWrtParent(core.center);
        capsule.setMass(core.mass);
      }
    },
  };
}
