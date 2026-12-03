import assert from 'node:assert/strict';
import { AnimationClip, Bone, Group, Skeleton, SkinnedMesh, Vector3, VectorKeyframeTrack } from 'three';
import { mappedKickFacing } from '../services/threed/physics/character-kick-facing';

const actor = new Group(), model = new Group(), skin = new SkinnedMesh();
actor.add(model);
model.add(skin);
const left = new Bone(), right = new Bone();
left.name = 'Foot_L'; right.name = 'Foot_R';
skin.add(left, right);
skin.bind(new Skeleton([left, right]));
const hull = { vertices: () => Float32Array.from([-0.03,0,0, 0.03,0,0, 0,0.03,0, 0,0,0.05]) };
const boots = [{ pointId: 'left-foot' as const, bone: left, collider: hull },
  { pointId: 'right-foot' as const, bone: right, collider: hull }];
// Each foot crosses the body's midline, then extends forward in the opposite lane.
const keyTimes = [0, 0.3, 0.9, 1];
const clip = new AnimationClip('Cross-body kick', 1, [
  new VectorKeyframeTrack('Foot_L.position', keyTimes, [-0.2,0.2,0, 0.3,0.2,0.3, 0.3,0.2,0.9, 0.3,0.2,0.4]),
  new VectorKeyframeTrack('Foot_R.position', keyTimes, [0.2,0.2,0, -0.3,0.2,0.3, -0.3,0.2,0.9, -0.3,0.2,0.4]),
]);
const input = { model, bodyObject: actor, boots, clip, actor: new Vector3(), ball: new Vector3(0,0.2,0.75),
  radius: 0.12, groundY: 0, blendSeconds: 0.25 };
const aim = (side: 'left-foot' | 'right-foot', fresh = false) => mappedKickFacing({ ...input,
  boots: fresh ? boots.slice() : boots, pointIds: [side] });
left.position.set(-0.4,0.5,-0.3);
const first = aim('left-foot'), mirror = aim('right-foot');
assert(first !== undefined && mirror !== undefined && first < -0.35 && mirror > 0.35);
assert(Math.abs(first + mirror) < 0.04, 'Mirrored swings point in mirrored directions');
left.position.set(0.8,0.3,0.5);
right.position.set(-0.5,0.8,-0.6);
assert.equal(aim('left-foot'), first);
assert.equal(aim('left-foot', true), first, 'Computing from another walking stance gives the same authored strike');
assert.deepEqual(left.position.toArray(), [0.8,0.3,0.5], 'Aiming never changes the live gait or rig');
assert.equal(mappedKickFacing({ ...input, boots: [], pointIds: ['left-foot'] }), undefined);
console.log('PASS: mapped, mirrored and crossing boot trajectories determine kick facing independently of locomotion.');
