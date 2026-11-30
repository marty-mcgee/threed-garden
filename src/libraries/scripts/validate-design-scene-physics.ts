import assert from 'node:assert/strict';
import { newDesign, validateDesign } from '../services/threed/design/document';
import { buildDesignColliders } from '@/components/threed/design/DesignScenePhysics';
import RAPIER from '@dimforge/rapier3d-compat';
async function main() {
 await RAPIER.init();
 const doc=newDesign();const levelId=doc.levels[0].id;
 doc.nodes=[{id:'a',x:0,z:0},{id:'b',x:4,z:0}];
 doc.walls=[{id:'wall',start:'a',end:'b',height:3,thickness:0.2,elevation:0,levelId}];
 const metre=buildDesignColliders(doc,1),feet=buildDesignColliders(doc,0.3048);
 assert.ok(metre.length>0);
 assert.ok(Math.abs(Math.max(...feet[0].vertices)/Math.max(...metre[0].vertices)-1/0.3048)<0.0001);
 const world=new RAPIER.World({x:0,y:0,z:0});
 try {
 const body=world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
 for(const c of metre)world.createCollider(RAPIER.ColliderDesc.trimesh(c.vertices,c.indices),body);
 const ball=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(2,1,-2).setLinvel(0,0,3).setCcdEnabled(true));
 world.createCollider(RAPIER.ColliderDesc.ball(0.2),ball);
 for(let i=0;i<120;i++)world.step();
 assert.ok(ball.translation().z<0,'Ball must not pass through wall');
 console.log('PASS: generated wall collision stops dynamic ball; metre/foot scale matches.');
 }finally{world.free();}
 const sloped=validateDesign({...doc,version:6,walls:[{...doc.walls[0],height:2,endHeight:4}],openings:[{id:'door',wallId:'wall',kind:'door',offset:1,width:1,height:2,sill:0}]});
 for(const [x,y,blocked] of [[.5,1,true],[1.5,1,false],[3,3,true],[3,4,false]] as const){
   const test=new RAPIER.World({x:0,y:0,z:0});
   try {
     const fixed=test.createRigidBody(RAPIER.RigidBodyDesc.fixed());
     for(const collider of buildDesignColliders(sloped,1))test.createCollider(RAPIER.ColliderDesc.trimesh(collider.vertices,collider.indices),fixed);
     const ball=test.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,y,-2).setLinvel(0,0,3).setCcdEnabled(true));
     test.createCollider(RAPIER.ColliderDesc.ball(.1),ball);
     for(let i=0;i<120;i++)test.step();
     assert.equal(ball.translation().z<0,blocked,`Sloped wall collision at ${x},${y}`);
   }finally{test.free();}
 }
 console.log('PASS: real Rapier sloped solids block below profile and allow door/above-profile passage.');
 for (const isOpen of [false, true]) {
   const shapedDoor = validateDesign({
     ...doc,
     version: 16,
     stairs: [],
     openings: [{
       id: 'peaked-door',
       wallId: 'wall',
       kind: 'door',
       offset: 1,
       width: 2,
       height: 2.4,
       sill: 0,
       operation: 'outward',
       hingeSide: 'start',
       isOpen,
       outline: [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 0.55 }, { x: 0.5, z: 1 }, { x: 0, z: 0.55 }],
     }],
   });
   const test = new RAPIER.World({ x: 0, y: 0, z: 0 });
   try {
     for (const mesh of buildDesignColliders(shapedDoor, 1)) {
       test.createCollider(RAPIER.ColliderDesc.trimesh(mesh.vertices, mesh.indices));
     }
     test.step();
     const hit = (x: number) => test.castRay(new RAPIER.Ray({ x, y: 2.05, z: -1 }, { x: 0, y: 0, z: 1 }), 2, true);
     assert.equal(Boolean(hit(2)), !isOpen, 'The peaked doorway becomes passable when opened');
     assert.ok(hit(1.14), 'Wall beside the peak remains solid above the clipped corner');
   } finally { test.free(); }
 }
 console.log('PASS: Rapier follows the custom Door opening and its open or closed leaf.');
 const stairsDoc = validateDesign({
   ...newDesign(),
   version: 13,
   nodes: [{ id: 'anchor', x: 2, z: 1 }],
   stairs: [{
     id: 'stairs',
     levelId: 'ground',
     anchor: 'anchor',
     direction: 90,
     startY: 0,
     endY: 0.6,
     width: 1,
     stepLength: 0.3,
     stepHeight: 0.2,
   }],
 });
 for (const unit of [1, 0.3048]) {
   const test = new RAPIER.World({ x: 0, y: 0, z: 0 });
   try {
     const fixed = test.createRigidBody(RAPIER.RigidBodyDesc.fixed());
     const meshes = buildDesignColliders(stairsDoc, unit);
     assert.equal(meshes.length, 1, 'One fixed solid per flight');
     test.createCollider(RAPIER.ColliderDesc.trimesh(meshes[0].vertices, meshes[0].indices), fixed);
     test.step();
     for (let i = 0; i < 3; i++) {
       const ray = new RAPIER.Ray({ x: 2 / unit, y: 2 / unit, z: (1.15 + i * 0.3) / unit }, { x: 0, y: -1, z: 0 });
       const hit = test.castRay(ray, 3 / unit, true);
       assert(hit && Math.abs(2 - hit.toi * unit - 0.2 * (i + 1)) < 1e-5, 'Stair collider follows each visible tread');
     }
   } finally { test.free(); }
 }
 console.log('PASS: Rapier raycasts hit all three stair treads at metre and foot Scene scales.');
 const outlined = validateDesign({
   ...stairsDoc,
   version: 15,
   stairs: [{
     ...stairsDoc.stairs![0],
     outline: [{ x: 0, z: 0 }, { x: 0, z: 1 }, { x: 1, z: .65 }, { x: 1, z: .35 }],
   }],
 });
 const test = new RAPIER.World({ x: 0, y: 0, z: 0 });
 try {
   const fixed = test.createRigidBody(RAPIER.RigidBodyDesc.fixed());
   for (const mesh of buildDesignColliders(outlined, 1)) test.createCollider(RAPIER.ColliderDesc.trimesh(mesh.vertices, mesh.indices), fixed);
   test.step();
   const at = (x: number, z: number) => test.castRay(new RAPIER.Ray({ x, y: 2, z }, { x: 0, y: -1, z: 0 }), 3, true);
   assert(at(2, 1.75), 'The top tread remains under the flight center.');
   assert.equal(at(2.4, 1.75), null, 'The tapered end has no collider outside the outline.');
 } finally { test.free(); }
 console.log('PASS: Rapier collider follows the custom outline of a rotated stair flight.');
 const concave = validateDesign({
   ...outlined,
   stairs: [{
     ...outlined.stairs![0],
     outline: [
       { x: 0, z: 0 },
       { x: 1, z: 0 },
       { x: 1, z: .35 },
       { x: .4, z: .35 },
       { x: .4, z: .65 },
       { x: 1, z: .65 },
       { x: 1, z: 1 },
       { x: 0, z: 1 },
     ],
   }],
 });
 const fork = new RAPIER.World({ x: 0, y: 0, z: 0 });
 try {
   const [mesh] = buildDesignColliders(concave, 1);
   fork.createCollider(RAPIER.ColliderDesc.trimesh(mesh.vertices, mesh.indices));
   fork.step();
   for (const x of [1.65, 2.35]) {
     const hit = fork.castRay(new RAPIER.Ray({ x, y: 2, z: 1.75 }, { x: 0, y: -1, z: 0 }), 3, true);
     assert(hit && Math.abs(hit.toi - 1.4) < 1e-5, 'Both tread spans retain the top tread height.');
   }
   assert.equal(fork.castRay(new RAPIER.Ray({ x: 2, y: 2, z: 1.75 }, { x: 0, y: -1, z: 0 }), 3, true), null);
 } finally { fork.free(); }
 console.log('PASS: Rapier hits both spans of concave stair treads and leaves the gap open.');
}
void main();
