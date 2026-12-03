import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, Vector3 } from 'three';
// @ts-ignore Node strip-types requires the explicit source extension.
import { buildEnvironmentSurfaceCollider } from '../services/threed/models/environment-surface-collider.ts';
const require = createRequire(import.meta.url);
const R = require(require.resolve('@dimforge/rapier3d-compat', { paths: [path.dirname(require.resolve('@react-three/rapier'))] }));
await R.init();
// One merged mesh: raised floor and vertical wall, with empty playable space.
const geometry = new BufferGeometry();
geometry.setAttribute('position', new Float32BufferAttribute([
  -5,1,-5, 5,1,5, 5,1,-5, -5,1,-5, -5,1,5, 5,1,5,
  5,1,-5, 5,4,-5, 5,4,5, 5,1,-5, 5,4,5, 5,1,5,
], 3));
const body = new Group();
const mesh = new Mesh(geometry);
body.add(mesh);
const surface = buildEnvironmentSurfaceCollider(mesh, body);
assert(surface);
assert.equal(surface.indices.length, 12);
body.position.set(10,3,2);
body.rotation.y = 0.7;
const transformed = buildEnvironmentSurfaceCollider(mesh, body);
assert(transformed);
for (let i=0;i<surface.vertices.length;i++) assert(Math.abs(surface.vertices[i]-transformed.vertices[i]) < 1e-5);
const world = new R.World({x:0,y:-9.81,z:0});
world.createCollider(R.ColliderDesc.trimesh(surface.vertices, surface.indices));
const ball = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,3,0).setCcdEnabled(true));
world.createCollider(R.ColliderDesc.ball(0.25),ball);
for(let i=0;i<240;i++) world.step();
assert(Math.abs(ball.translation().y-1.25)<0.025, `Ball should rest on raised floor: ${ball.translation().y}`);
assert(Math.abs(ball.translation().x)<0.01, 'No enclosing box should eject ball sideways');
world.free();

// A transformed Environment and a lower procedural Ground Map coexist. Identify
// the actual support collider, including at a position outside the field.
mesh.scale.setScalar(2);
mesh.position.y = 0.5;
const field = buildEnvironmentSurfaceCollider(mesh, body);
assert(field);
const match = new R.World({ x: 0, y: -9.81, z: 0 });
const fieldBody = match.createRigidBody(R.RigidBodyDesc.fixed()
  .setTranslation(body.position.x, body.position.y, body.position.z)
  .setRotation(body.quaternion));
const turf = match.createCollider(R.ColliderDesc.trimesh(field.vertices, field.indices), fieldBody);
const lowerGround = match.createCollider(R.ColliderDesc.cuboid(100, 0.1, 100).setTranslation(0, -0.2, 0));
const turfHeight = mesh.localToWorld(new Vector3(0, 1, 0)).y;
const drops = [
  { point: mesh.localToWorld(new Vector3(-1, 1, 0)), shape: R.ColliderDesc.capsule(0.35, 0.2), clearance: 0.55, support: turf, surfaceY: turfHeight },
  { point: mesh.localToWorld(new Vector3(1, 1, 0)), shape: R.ColliderDesc.ball(0.25), clearance: 0.25, support: turf, surfaceY: turfHeight },
  { point: mesh.localToWorld(new Vector3(0, 1, 9)), shape: R.ColliderDesc.ball(0.25), clearance: 0.25, support: lowerGround, surfaceY: -0.1 },
].map(drop => {
  const actor = match.createRigidBody(R.RigidBodyDesc.dynamic()
    .setTranslation(drop.point.x, drop.point.y + 2, drop.point.z)
    .lockRotations().setCcdEnabled(true));
  return { ...drop, actor, collider: match.createCollider(drop.shape, actor) };
});
for (let i = 0; i < 240; i++) match.step();
for (const drop of drops) {
  assert(Math.abs(drop.actor.translation().y - drop.clearance - drop.surfaceY) < 0.015,
    'Object must settle on the surface beneath it');
  let touchingSurface = false;
  match.contactPair(drop.collider, drop.support, (manifold: { numContacts(): number }) => {
    if (manifold.numContacts() > 0) touchingSurface = true;
  });
  assert(touchingSurface, 'Rapier must identify the expected supporting collider');
}
match.free();
console.log('PASS: transformed field supports the capsule and ball; lower ground supports the off-field ball');
geometry.setIndex([0,1,999]);
assert.equal(buildEnvironmentSurfaceCollider(mesh,body),null);
geometry.setIndex(null);
geometry.getAttribute('position').setX(0,NaN);
assert.equal(buildEnvironmentSurfaceCollider(mesh,body),null);
geometry.dispose();
console.log('PASS: merged floor/wall triangle surface supports resting ball; transforms and invalid geometry guarded');
// Larger multi-object Environment must retain indexed geometry above the old cap.
const farm = new Group();
const shared = new BufferGeometry();
shared.setAttribute('position', new Float32BufferAttribute([-1,0,-1, 1,0,-1, 0,0,1],3));
shared.setIndex(Array.from({length: 60_000 * 3}, (_, i) => i % 3));
farm.add(new Mesh(shared));
const internal = new Mesh(shared);
internal.position.set(5,2,3);
farm.add(internal);
const farmBody = new Group();
farmBody.add(farm);
const farmSurface = buildEnvironmentSurfaceCollider(farm,farmBody);
assert(farmSurface);
assert.equal(farmSurface.indices.length,120_000*3);
assert.equal(farmSurface.vertices.length,18,'Indexed meshes retain shared vertices');
assert.equal(farmSurface.vertices[10],2,'Internal object transform is included');
shared.dispose();
console.log('PASS: large multi-mesh Environment above prior limit retains all internal surfaces and shared vertices');
const overBudget = new BufferGeometry();
overBudget.setAttribute('position',new Float32BufferAttribute([0,0,0,1,0,0,0,0,1],3));
overBudget.setIndex(Array.from({length:500_001*3},(_,i)=>i%3));
const excessive = new Mesh(overBudget);
const excessiveBody = new Group(); excessiveBody.add(excessive);
assert.equal(buildEnvironmentSurfaceCollider(excessive,excessiveBody),null);
overBudget.dispose();
console.log('PASS: excessive Environment triangle counts remain bounded');

// Reproduce the reported Farm triangle count without allocating a JS index array.
const farmSize = new BufferGeometry();
farmSize.setAttribute('position',new Float32BufferAttribute([0,0,0,1,0,0,0,0,1],3));
const farmIndices = new Uint32Array(2_185_617 * 3);
for(let i=0;i<farmIndices.length;i++) farmIndices[i]=i%3;
const { BufferAttribute } = await import('three');
farmSize.setIndex(new BufferAttribute(farmIndices,1));
const farmSizeMesh=new Mesh(farmSize); const farmSizeBody=new Group();farmSizeBody.add(farmSizeMesh);
const fullSurface=buildEnvironmentSurfaceCollider(farmSizeMesh,farmSizeBody);
assert.equal(fullSurface,null,'Large Farm must avoid full-map collision buffer allocation');
farmSize.dispose();
console.log('PASS: reported Farm triangle count defers oversized full-map allocation');
