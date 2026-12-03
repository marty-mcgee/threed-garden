import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as THREE from 'three';
import type { RapierContext } from '@react-three/rapier';
import { createCharacterFootColliders } from '../services/threed/characters/character-foot-colliders';
import { kickFootBallGap, recordKickFootPose } from '../services/threed/physics/posed-foot-contact';
import type { ThreeDActionCollisionSample } from '../services/threed/physics/action-collision-core';

const require = createRequire(import.meta.url);
const reactRapierRequire = createRequire(require.resolve('@react-three/rapier'));
const rapier: RapierContext['rapier'] = reactRapierRequire('@dimforge/rapier3d-compat');
await rapier.init();

// Deliberately give the boot a toe extending beyond the ankle pivot and below the body capsule.
function boot(rig: THREE.Group, name: string, x: number) {
  const geometry = new THREE.BoxGeometry(0.16, 0.18, 0.42).translate(x, -0.91, 0.14);
  const count = geometry.attributes.position.count;
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4));
  const weights = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) weights[i * 4] = 1;
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  const mesh = new THREE.SkinnedMesh(geometry);
  const bone = new THREE.Bone();
  bone.name = name;
  const side = name.toLowerCase().includes('right') || name.endsWith('_R') ? 'R' : 'L';
  const thigh = new THREE.Bone(), calf = new THREE.Bone();
  thigh.name = `Thigh_${side}`;
  calf.name = `Calf_${side}`;
  thigh.position.set(x, -0.02, 0);
  calf.position.set(0, -0.4, 0.09);
  bone.position.set(0, -0.4, -0.09);
  thigh.add(calf);
  calf.add(bone);
  mesh.add(thigh);
  rig.add(mesh);
  mesh.updateWorldMatrix(true, true);
  mesh.bind(new THREE.Skeleton([bone]));
  return bone;
}

const world = new rapier.World({ x: 0, y: -9.81, z: 0 });
try {
  const field = world.createCollider(rapier.ColliderDesc.cuboid(5, 0.1, 5).setTranslation(0, 0.9, 0));
  const body = world.createRigidBody(rapier.RigidBodyDesc.dynamic().setTranslation(0, 4, 0).lockRotations());
  const capsule = world.createCollider(rapier.ColliderDesc.capsule(0.4, 0.2).setMass(2), body);
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);
  const left = boot(rig, 'Foot_L', -0.2);
  boot(rig, 'mixamorigRightFoot', 0.2);
  const feet = createCharacterFootColliders(rig, root, body, world, rapier, capsule);
  assert.equal(feet.colliders.length, 2);
  assert.equal(feet.supportsBody, true);
  assert.ok(body.isCcdEnabled() && body.softCcdPrediction() > 0);
  assert.ok(Math.abs(body.mass() - 2) < 1e-5);
  body.setGravityScale(3, false);
  feet.update(false);
  assert.equal(body.gravityScale(), 3, 'Airborne controller retains its falling gravity');
  body.setGravityScale(1, false);
  for (let i = 0; i < 180; i++) {
    root.position.copy(body.translation());
    const probeHit = body.translation().y < 2.2;
    if (probeHit) body.setGravityScale(0, false); // Ecctrl sees ground within probe range.
    feet.update(probeHit);
    assert.equal(body.gravityScale(), 1, 'Ground detection must still allow gravity to close the last gap');
    world.step();
  }
  assert.ok(Math.abs(body.translation().y - 2) < 0.01);
  assert.ok(capsule.contactCollider(field, 0.5)!.distance > 0.35, 'Capsule stays clear while feet bear the weight');
  const gapToField = (pointId: string) => feet.colliders.find(part => part.pointId === pointId)!.collider.contactCollider(field, 2)!.distance;
  assert.ok(Math.abs(gapToField('left-foot')) < 0.01);
  left.position.y += 0.3;
  feet.update();
  world.step();
  assert.ok(gapToField('left-foot') > 0.28, 'Lifted boot separates during animation');
  assert.ok(Math.abs(gapToField('right-foot')) < 0.01, 'Planted boot still touches turf');

  const ball = world.createCollider(rapier.ColliderDesc.ball(0.035));
  const sample: ThreeDActionCollisionSample = {
    version: 1, requestId: 'kick-test-1', projectId: 21, actorMarkerId: 'actor', targetMarkerId: 'ball',
    action: 'kick', clipName: 'kick', sourceNode: 'Foot_L', pointId: 'left-foot',
    from: { x: -0.2, y: 1.4, z: -0.01 }, to: { x: -0.2, y: 1.4, z: 0 }, radius: 0.05,
  };
  recordKickFootPose(sample, feet.pose('left-foot'));
  ball.setTranslation({ x: -0.2, y: 1.37, z: 0.36 });
  assert.equal(kickFootBallGap(sample, ball), 0, 'The visible toe can reach beyond the ankle sweep');
  ball.setTranslation({ x: -0.2, y: 1.60, z: 0.36 });
  assert.ok(kickFootBallGap(sample, ball) > 0.01, 'A separated ball is a miss');
  left.position.z += 1;
  const next = { ...sample, from: sample.to, to: { ...sample.to, z: 1 } };
  recordKickFootPose(next, feet.pose('left-foot'));
  ball.setTranslation({ x: -0.2, y: 1.37, z: 0.65 });
  assert.ok(kickFootBallGap(sample, ball) > 0, 'Earlier queued sample retains its own pose');
  assert.equal(kickFootBallGap(next, ball), 0, 'Rapier sweeps a fast swing between sampled poses');
  const separateKick = { ...next, requestId: 'kick-test-2' };
  recordKickFootPose(separateKick, feet.pose('left-foot'));
  assert.ok(kickFootBallGap(separateKick, ball) > 0, 'A new kick cannot reuse the previous sweep');
  feet.dispose();
  assert.equal(body.numColliders(), 1, 'Only the original capsule remains after rig removal');
  assert.equal(body.isCcdEnabled(), false);
  assert.equal(body.softCcdPrediction(), 0);
  assert.ok(Math.abs(capsule.halfHeight() - 0.4) < 1e-6);
  const singleBoot = new THREE.Group();
  root.add(singleBoot);
  boot(singleBoot, 'Foot_L', 0);
  const partial = createCharacterFootColliders(singleBoot, root, body, world, rapier, capsule);
  assert.equal(partial.colliders.length, 1);
  assert.equal(partial.supportsBody, false, 'A partial rig still needs its capsule support');
  assert.equal(body.isCcdEnabled(), false);
  assert.ok(Math.abs(capsule.halfHeight() - 0.4) < 1e-6);
  partial.dispose();
  console.log('PASS: gravity on planted boots, raised foot, posed hull/ball sweep, miss, sample lifetime and teardown');
} finally {
  world.free();
}

// An open field triangle has no thickness. A solid floor alone cannot catch a tunneling regression.
const pitch = new rapier.World({ x: 0, y: -9.81, z: 0 });
try {
  const field = pitch.createCollider(rapier.ColliderDesc.trimesh(
    new Float32Array([-34, 1, -52, -34, 1, 52, 34, 1, 52, 34, 1, -52]),
    new Uint32Array([0, 1, 2, 0, 2, 3]),
  ));
  const body = pitch.createRigidBody(rapier.RigidBodyDesc.dynamic().setTranslation(4, 6, -7).lockRotations());
  const core = pitch.createCollider(rapier.ColliderDesc.capsule(0.4, 0.2).setMass(2), body);
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);
  const leadingFoot = boot(rig, 'Foot_L', -0.2);
  boot(rig, 'Foot_R', 0.2);
  const feet = createCharacterFootColliders(rig, root, body, pitch, rapier, core);
  for (let i = 0; i < 240; i++) {
    root.position.copy(body.translation());
    feet.update();
    pitch.step();
  }
  assert.ok(Math.abs(body.translation().y - 2) < 0.01, 'Visible boot settles on the raised, open pitch');
  let supported = false;
  for (const handle of feet.handles) {
    pitch.contactPair(pitch.getCollider(handle), field, manifold => {
      if (manifold.numSolverContacts() > 0) supported = true;
    });
  }
  assert.ok(supported, 'Rapier reports a boot contact with the pitch itself');
  const restingHeight = body.translation().y;
  root.position.copy(body.translation());
  const thigh = leadingFoot.parent!.parent as THREE.Bone;
  const mesh = thigh.parent as THREE.SkinnedMesh;
  const vertex = new THREE.Vector3();
  function visibleSoleHeight() {
    root.updateMatrixWorld(true);
    let minY = Infinity;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      const y = mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld).y;
      minY = Math.min(minY, y);
    }
    return minY;
  }
  thigh.position.y -= 0.045;
  const authoredHeight = visibleSoleHeight();
  assert.ok(authoredHeight < 0.96, 'Unconstrained stride crosses the turf');
  feet.constrainPose();
  feet.update(true);
  assert.ok(Math.abs(visibleSoleHeight() - 1) < 0.002, 'The rendered boot plants on the triangle');
  const planted = feet.pose('left-foot')[0];
  const plantedVertices = feet.colliders.find(foot => foot.pointId === 'left-foot')!.collider.vertices();
  let physicalSole = Infinity;
  for (let i = 0; i < plantedVertices.length; i += 3) {
    const y = vertex.fromArray(plantedVertices, i).applyQuaternion(planted.rotation).add(planted.position).y;
    physicalSole = Math.min(physicalSole, y);
  }
  assert.ok(Math.abs(physicalSole - visibleSoleHeight()) < 1e-5, `Physical sole ${physicalSole} must match rendered sole ${visibleSoleHeight()}`);
  assert.equal(body.translation().y, restingHeight, 'Planting the foot preserves the dynamic body position');
  feet.restorePose();
  assert.ok(Math.abs(visibleSoleHeight() - authoredHeight) < 1e-6, 'The next clip sample starts from the authored pose');
  body.setTranslation({ x: 4, y: 6, z: -7 }, true);
  body.setLinvel({ x: 0, y: 1, z: 0 }, true);
  root.position.copy(body.translation());
  const airborneHeight = visibleSoleHeight();
  feet.constrainPose();
  assert.ok(Math.abs(visibleSoleHeight() - airborneHeight) < 1e-6, 'The leg can swing freely above the field');
  feet.update();
  assert.equal(body.linvel().y, 1, 'An airborne swing leaves the jump velocity alone');
  feet.dispose();
  console.log('PASS: fitted boot supports a falling Character on the upper surface of a large field triangle');
} finally {
  pitch.free();
}

// Rapier enables a pair if either collider's collision types allow it. A default
// dynamic ball must not receive a second impulse from any sole patch during an approach.
const approach = new rapier.World({ x: 0, y: 0, z: 0 });
const queue = new rapier.EventQueue(false);
try {
  const body = approach.createRigidBody(rapier.RigidBodyDesc.dynamic().lockRotations());
  const core = approach.createCollider(rapier.ColliderDesc.capsule(0.4, 0.2).setMass(2), body);
  const root = new THREE.Group();
  boot(root, 'Foot_L', -0.2);
  boot(root, 'Foot_R', 0.2);
  const feet = createCharacterFootColliders(root, root, body, approach, rapier, core);
  const targetBody = approach.createRigidBody(rapier.RigidBodyDesc.dynamic().setTranslation(-0.2, -1, 0.38));
  const ball = approach.createCollider(rapier.ColliderDesc.ball(0.12), targetBody);
  let managed: number | undefined = ball.handle;
  const hooks = { filterIntersectionPair: () => true,
    filterContactPair: (a: number, b: number) => feet.contactSolverFlags(a, b, managed),
  };
  const start = new THREE.Vector3().copy(targetBody.translation());
  for (let i = 0; i < 4; i++) approach.step(queue, hooks);
  assert.ok(start.distanceTo(targetBody.translation()) < 1e-6, 'A managed target can touch an approaching boot without being pushed');
  managed = undefined;
  for (let i = 0; i < 12; i++) approach.step(queue, hooks);
  assert.ok(start.distanceTo(targetBody.translation()) > 0.005, 'Free-play ball contact resumes after the managed approach');
  feet.dispose();
  console.log('PASS: managed ball resists an incidental sole impulse and resumes free-play contact');
} finally {
  queue.free();
  approach.free();
}
