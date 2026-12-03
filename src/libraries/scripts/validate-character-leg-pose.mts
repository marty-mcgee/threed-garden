import assert from 'node:assert/strict';
import { AnimationClip, AnimationMixer, Bone, Group, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three';
import { createCharacterLegPose } from '../services/threed/characters/character-leg-pose';

const actor = new Group();
actor.position.set(3, 1.25, -4);
actor.rotation.y = Math.PI / 4;
actor.scale.set(0.8, 1.2, 1.4);
const hip = new Bone(), knee = new Bone(), ankle = new Bone(), toe = new Bone();
[hip.name, knee.name, ankle.name, toe.name] = ['mixamorigLeftUpLeg', 'mixamorigLeftLeg', 'mixamorigLeftFoot', 'Toe_L'];
hip.position.set(0.1, 0.9, 0);
knee.position.set(0, -0.46, 0.09);
ankle.position.set(0, -0.48, -0.09);
toe.position.set(0, -0.05, 0.13);
actor.add(hip);
hip.add(knee);
knee.add(ankle);
ankle.add(toe);
actor.updateWorldMatrix(true, true);

const pose = createCharacterLegPose(ankle);
assert(pose);
const worldPosition = (bone: Bone) => bone.getWorldPosition(new Vector3());
const initialAnkle = worldPosition(ankle);
const ankleRotation = ankle.getWorldQuaternion(new Quaternion());
const toeOffset = worldPosition(toe).sub(initialAnkle);
const rotations = [hip, knee, ankle].map(bone => bone.quaternion.clone());
const target = initialAnkle.clone().add(new Vector3(0.05, 0.22, -0.09));
assert(pose.plant(target));
assert(worldPosition(ankle).distanceTo(target) < 1e-6, 'The ankle reaches the physics target under a transformed parent');
assert(ankle.getWorldQuaternion(new Quaternion()).angleTo(ankleRotation) < 1e-6);
assert(worldPosition(toe).sub(target).distanceTo(toeOffset) < 1e-6, 'Toe and sole keep their complete authored orientation');
const kneeInRig = actor.worldToLocal(worldPosition(knee));
assert(kneeInRig.z > knee.position.z, 'The knee bends further along its authored direction');
assert.deepEqual(actor.scale.toArray(), [0.8, 1.2, 1.4]);
assert.equal(pose.plant(new Vector3(100, 100, 100)), false, 'Unreachable corrections never stretch the leg');
pose.restore();
assert(worldPosition(ankle).distanceTo(initialAnkle) < 1e-6);
for (const [i, joint] of [hip, knee, ankle].entries()) assert(joint.quaternion.equals(rotations[i]));

// A clip is allowed to omit the lower leg entirely. Restoring the correction
// before the mixer advances ensures an unkeyed bone also releases immediately.
const mixer = new AnimationMixer(actor);
const turn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.3);
mixer.clipAction(new AnimationClip('Stride', 1, [
  new QuaternionKeyframeTrack(hip.name + '.quaternion', [0, 1], [...rotations[0].toArray(), ...turn.toArray()]),
])).play();
assert(pose.plant(target));
pose.restore();
mixer.update(0.5);
assert(hip.quaternion.angleTo(rotations[0]) > 0.14);
assert(knee.quaternion.equals(rotations[1]));
assert(ankle.quaternion.equals(rotations[2]));
assert(worldPosition(ankle).distanceTo(target) > 0.1, 'The released foot follows the animation again');
assert.equal(createCharacterLegPose(toe), null);
ankle.name = 'ik_foot_l';
assert.equal(createCharacterLegPose(ankle), null, 'IK control bones cannot stand in for a deform chain');
console.log('PASS: planted ankle position and orientation, animated knee direction, transformed scale, reach limits and released stride.');
