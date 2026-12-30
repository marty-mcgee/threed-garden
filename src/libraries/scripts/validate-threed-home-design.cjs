// Actual document/history/Three geometry, entirely offline. No DB, API or reference assets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const THREE = require('three');
const previous = require.extensions['.ts'];
require.extensions['.ts'] = (module, filename) => {
  assert(filename.includes(`${path.sep}design${path.sep}`) || filename === path.resolve(__dirname, '../services/threed/scene-units.ts'));
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, filename);
};
const D = require('../services/threed/design/document.ts');
const H = require('../services/threed/design/history.ts');
const G = require('../services/threed/design/geometry.ts');
const P = require('../services/threed/design/object-properties.ts');
const { duplicateDesignLevel, importProjectArchitecture } = require('../services/threed/design/project-architecture.ts');
if (previous) require.extensions['.ts'] = previous; else delete require.extensions['.ts'];
const near = (a, b) => assert(Math.abs(a - b) < 1e-5, `${a} differs from ${b}`);
{
  const flight = {
    id: 'flight',
    levelId: 'ground',
    anchor: 'entrance',
    direction: 90,
    startY: 0,
    endY: 0.6,
    stepHeight: 0.21,
    stepLength: 0.3,
    width: 1,
  };
  const stairDoc = D.validateDesign({
    ...D.newDesign(),
    version: 13,
    levels: [{ id: 'ground', name: 'Ground', elevation: 2 }],
    nodes: [{ id: 'entrance', x: 3, z: 4 }],
    stairs: [flight],
  });
  const cache = new G.DesignGeometryCache();
  function hitHeight(mesh, x, z) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0));
    return ray.intersectObject(mesh)[0]?.point.y;
  }
  cache.update(stairDoc, null);
  const mesh = cache.group.getObjectByName('flight');
  assert(mesh);
  const firstGeometry = mesh.geometry;
  near(firstGeometry.boundingBox.min.x, 2.5);
  near(firstGeometry.boundingBox.max.x, 3.5);
  near(firstGeometry.boundingBox.min.y, 2);
  near(firstGeometry.boundingBox.max.y, 2.6);
  for (let i = 0; i < 3; i++) near(hitHeight(mesh, 3, 4.15 + i * 0.3), 2.2 + i * 0.2);
  assert.equal(hitHeight(mesh, 3.51, 4.15), undefined);
  cache.update(stairDoc, 'flight', []);
  assert.equal(hitHeight(mesh, 3, 4.15), undefined, 'Hidden Stairs cannot intercept picking.');
  cache.update({ ...stairDoc, stairs: [{ ...flight, appearance: { color: '#654321', transparency: 25 } }] }, 'flight');
  assert.equal(mesh.geometry, firstGeometry);
  assert.equal(mesh.material.color.getHexString(), '654321');
  near(mesh.material.opacity, 0.75);
  cache.update({ ...stairDoc, stairs: [{ ...flight, startY: 0.6, endY: 0 }] }, null);
  assert.equal(cache.group.getObjectByName('flight'), mesh);
  for (let i = 0; i < 3; i++) near(hitHeight(mesh, 3, 4.15 + i * 0.3), 2.6 - i * 0.2);
  cache.dispose();
  console.log('Passed: stepped Stairs geometry, rotation, ascending/descending landing heights, Level visibility and retained per-flight appearance.');
}
const room = D.validateDesign({ ...D.newDesign(), nodes: [{ id:'a',x:0,z:0 },{ id:'b',x:120*D.INCH,z:0 },{ id:'c',x:120*D.INCH,z:120*D.INCH },{ id:'d',x:0,z:120*D.INCH }],
  walls: ['ab','bc','cd','da'].map((id,i) => ({ id,levelId:'ground',start:'abcd'[i],end:'abcd'[(i+1)%4],height:96*D.INCH,thickness:6*D.INCH,elevation:0 })),
  floors: [{id:'floor',levelId:'ground',vertices:['a','b','c','d'],thickness:6*D.INCH,elevation:0}] });
{
  const stair = {
    id: 'notched-flight', levelId: 'ground', anchor: 'a', direction: 0,
    startY: 0, endY: 1, stepHeight: .25, stepLength: 1, width: 2,
    outline: [
      { x: 0, z: 0 },
      { x: 0, z: 1 },
      { x: .5, z: 1 },
      { x: .5, z: .6 },
      { x: 1, z: .65 },
      { x: 1, z: 0 },
    ],
  };
  const design = D.validateDesign({ ...room, version: 15, stairs: [stair] });
  assert.deepEqual(D.parseDesign(JSON.stringify(design)), design);
  assert.throws(() => D.validateDesign({ ...design, version: 14 }), /Unsupported/);
  const concave = D.validateDesign({ ...design, stairs: [{ ...stair, outline: [
    { x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: .35 }, { x: .25, z: .35 },
    { x: .25, z: .65 }, { x: 1, z: .65 }, { x: 1, z: 1 }, { x: 0, z: 1 },
  ] }] });
  assert.throws(() => D.validateDesign({ ...design, stairs: [{ ...stair, outline: [
    { x: 0, z: 0 }, { x: 1, z: 1 }, { x: 1, z: 0 }, { x: 0, z: 1 },
  ] }] }), /must not cross/);
  const cache = new G.DesignGeometryCache();
  const ray = (mesh, x, z) => new THREE.Raycaster(new THREE.Vector3(x, 2, z), new THREE.Vector3(0, -1, 0)).intersectObject(mesh);
  for (const descending of [false, true]) {
    const flight = descending ? { ...stair, startY: 1, endY: 0 } : stair;
    cache.update({ ...design, stairs: [flight] }, null);
    cache.group.updateMatrixWorld(true);
    const mesh = cache.group.getObjectByName(stair.id);
    for (const index of [0, 1, 2, 3]) near(ray(mesh, index + .5, 0)[0].point.y, (descending ? 4 - index : index + 1) * .25);
    assert.equal(ray(mesh, 2.5, .75).length, 0, 'The upper half of the polygon has a notch.');
    assert(ray(mesh, 1.5, .75).length > 0, 'The wider lower half still has full treads.');
  }
  cache.update(concave, null);
  cache.group.updateMatrixWorld(true);
  const mesh = cache.group.getObjectByName(stair.id);
  near(ray(mesh, 2.5, -.7)[0].point.y, .75);
  near(ray(mesh, 2.5, .7)[0].point.y, .75);
  near(ray(mesh, .5, 0)[0].point.y, .25);
  assert.equal(ray(mesh, 2.5, 0).length, 0, 'The stepped mesh leaves the notch between both tread spans open.');
  const side = new THREE.Raycaster(new THREE.Vector3(5, .3, .7), new THREE.Vector3(-1, 0, 0)).intersectObject(mesh);
  near(side[0].point.x, 4);
  assert.equal(new THREE.Raycaster(new THREE.Vector3(5, .3, 0), new THREE.Vector3(-1, 0, 0)).intersectObject(mesh).length, 0, 'Risers do not span the gap.');
  cache.dispose();
  console.log('Passed: Design v15 tapered and concave flights, split treads and risers, outline validation and JSON reload.');
}
assert.deepEqual(D.parseDesign(JSON.stringify(room)),room);
assert.equal(room.defaults.doorHeight,80*D.INCH); assert.equal(room.defaults.doorWidth,36*D.INCH);
near(D.legacyCentimetresToMetres(265),2.65);
near(D.inchesToMetres(120),3.048);
const {openings: ignoredOpenings, levels: ignoredLevels, roofs: ignoredRoofs, roofOpenings: ignoredRoofOpenings, ...legacyRoom}=room;
legacyRoom.walls=legacyRoom.walls.map(({levelId,...wall})=>wall);legacyRoom.floors=legacyRoom.floors.map(({levelId,...floor})=>floor);
for(const key of ['windowHeight','windowWidth','windowSill']) delete (legacyRoom.defaults={...legacyRoom.defaults})[key];
legacyRoom.version=1;
assert.deepEqual(D.parseDesign(JSON.stringify(legacyRoom)),room,'Version 1 editable documents upgrade losslessly to version 3 defaults.');
for (const invalid of [null, [], {...room,version:14}, {...room,units:'cm'}, {...room,unexpected:0}, {...room,nodes:[...room.nodes,room.nodes[0]]},
  {...room,walls:[{...room.walls[0],end:'a'}]}, {...room,walls:[{...room.walls[0],start:'absent'}]}, {...room,walls:[...room.walls, {...room.walls[0],id:'duplicate'}]},
  {...room,floors:[{...room.floors[0],vertices:['a','c','b','d']}]}, {...room,nodes:room.nodes.map((n,i)=>i===0?{...n,x:Infinity}:n)},
  {...room,defaults:{...room.defaults,doorHeight:-1}}, {...room,floors:[{...room.floors[0],vertices:['a','b','a']}]},
  {...room,nodes:Array.from({length:1201},(_,i)=>({id:'n'+i,x:i/2,z:0}))}]) assert.throws(()=>D.validateDesign(invalid));
assert.throws(()=>D.parseDesign('x'.repeat(1024*1024+1)),/1 MiB/);
assert.equal(D.polygonIssue([{x:0,z:0},{x:2,z:0},{x:2,z:2},{x:1,z:1},{x:0,z:2}]),null,'Concave polygons remain usable');
const reversed = {...room,floors:[{...room.floors[0],vertices:['d','c','b','a']}]};
assert.doesNotThrow(()=>D.validateDesign(reversed));
console.log('Passed: strict bounded editable JSON, metre/inch/cm conversions, disconnected/concave/reversed geometry and invalid reference/polygon rejection.');

const view = {x:173,y:97,scale:53};
assert.deepEqual(D.screenToPlan(D.planToScreen({x:3,z:-2},view),view),{x:3,z:-2});
assert.equal(D.snapPoint({x:.05,z:0},room.nodes,100,false).nodeId,'a');
assert.equal(D.snapPoint({x:.05,z:0},room.nodes,300,false).nodeId,undefined,'Snap tolerance is screen based');
near(D.snapPoint({x:1.06,z:1.03},[],53,true).point.x,7*6*D.INCH);
const original = JSON.stringify(room);
let history = H.designHistory(room);
let moving = room;
for(let i=1;i<=20;i++) moving = D.moveNodes(room,new Map([['b',{x:room.nodes[1].x+i*.01,z:.4}]]));
assert.equal(history.past.length,0,'Preview samples are not commits');
history=H.commitDesign(history,moving); assert.equal(history.past.length,1);
assert.equal(history.present.nodes[1].z,.4); assert.equal(history.present.walls[0].end,history.present.walls[1].start);
assert.equal(history.present.floors[0].vertices[1],'b');
assert.equal(JSON.stringify(H.undoDesign(history).present),original);
assert.deepEqual(H.redoDesign(H.undoDesign(history)).present,history.present);
assert.equal(H.commitDesign(H.undoDesign(history),{...room,name:'Branch'}).future.length,0);
assert.throws(()=>H.commitDesign(history,D.mergeNodes(moving,'b','a')),'A collapsing merge must reject atomically');
assert.equal(JSON.stringify(room),original,'Transforms never mutate the captured document');
const pruned=D.pruneNodes({...room,walls:[],floors:[]}); assert.equal(pruned.nodes.length,0);
for(let i=0;i<110;i++) history=H.commitDesign(history,{...history.present,name:'Revision '+i});
assert.equal(history.past.length,100,'History is bounded');
console.log('Passed: shared corner topology, pure pointer samples, one drag/one history entry, undo/redo/branching, failed atomic merge and orphan pruning.');

const owner = new G.DesignGeometryCache(); owner.update(room,null);
assert.equal(owner.group.children.length,5);
const wall = owner.group.children.find(mesh=>mesh.name==='ab');
const wallBox = new THREE.Box3().setFromObject(wall);
near(wallBox.max.y,96*D.INCH); near(wallBox.min.y,0);
const floor = owner.group.children.find(mesh=>mesh.name==='floor');
const floorBox = new THREE.Box3().setFromObject(floor);
near(floorBox.min.y,-6*D.INCH);near(floorBox.max.y,0);near(floorBox.max.x,120*D.INCH);near(floorBox.max.z,120*D.INCH);
const footprints=room.walls.map(wall=>G.wallFootprint(room,wall));
near(footprints[0][1].x,footprints[1][0].x); near(footprints[0][1].z,footprints[1][0].z);
near(footprints[0][2].x,footprints[1][3].x); near(footprints[0][2].z,footprints[1][3].z);
const oldGeometry=wall.geometry,oldFloor=floor.geometry;
owner.update(room,'ab'); assert.equal(wall.geometry,oldGeometry);assert.equal(floor.geometry,oldFloor);
let disposals=0, materials=0;
for(let i=0;i<100;i++) {
  wall.geometry.addEventListener('dispose',()=>disposals++);
  owner.update({...room,walls:room.walls.map(w=>w.id==='ab'?{...w,height:w.height+i*.01+.01}:w)},'ab');
  assert.equal(owner.group.children.length,5); assert.equal(floor.geometry,oldFloor);
}
assert.equal(disposals,100,'Every replaced geometry is released once');
for(const mesh of owner.group.children) mesh.material.addEventListener('dispose',()=>materials++);
owner.update(D.newDesign(),null);assert.equal(owner.group.children.length,0);assert.equal(materials,5);
owner.dispose();owner.dispose();assert.equal(materials,5);
const acute=D.validateDesign({...room,floors:[],walls:[room.walls[0],{...room.walls[1],start:'a',end:'c'}],nodes:room.nodes.map(n=>n.id==='c'?{...n,x:3,z:.03}:n)});
for(const w of acute.walls) for(const point of G.wallFootprint(acute,w)) assert(Number.isFinite(point.x)&&Number.isFinite(point.z)&&Math.abs(point.x)<5&&Math.abs(point.z)<5);
const revGeometry=G.extrudePlan(reversed.floors[0].vertices.map(id=>room.nodes.find(n=>n.id===id)),.1,0);
near(revGeometry.boundingBox.max.x,3.048);revGeometry.dispose();
console.log('Passed: actual BufferGeometry Y-up extrusion, Imperial bounds, identical 2D/3D miter corners, stable mesh identity, acute bounds and 100 edit/delete disposal cycles.');

const door={id:'door',wallId:'ab',kind:'door',offset:18*D.INCH,width:36*D.INCH,height:80*D.INCH,sill:0};
const windowOpening={id:'window',wallId:'ab',kind:'window',offset:66*D.INCH,width:36*D.INCH,height:48*D.INCH,sill:36*D.INCH};
for (const operation of ['inward','outward','slidingGlass','slidingWood','garage']) {
  const configured = D.validateDesign({...room,version:10,openings:[{...door,operation}]});
  assert.equal(D.validateDesign(JSON.parse(JSON.stringify(configured))).openings[0].operation,operation);
  assert.throws(()=>D.validateDesign({...configured,version:9}));
  assert.throws(()=>D.validateDesign({...configured,openings:[{...windowOpening,operation}]}));
  const cache = new G.DesignGeometryCache();
  cache.update(configured,null);
  const meshes = cache.group.getObjectByName(door.id).children;
  if (operation === 'inward' || operation === 'outward') assert.equal(Math.sign(meshes.at(-1).position.z),operation === 'inward' ? -1 : 1);
  else assert.equal(meshes.filter(mesh => mesh.material.transparent).length,operation === 'slidingGlass' ? 2 : 0);
  assert.equal(D.planObjectColor(configured.openings[0]), D.WINDOW_FRAME_COLOR);
  for (const part of meshes) {
    assert.equal(part.material.color.getHexString(), part.material.transparent ? '8ed8f1' : 'b5d3e5');
  }
  for (const isOpen of [false,true]) {
    const changed = D.validateDesign({...configured,openings:[{...door,operation,isOpen}]});
    assert.equal(D.validateDesign(JSON.parse(JSON.stringify(changed))).openings[0].isOpen,isOpen);
    cache.update(changed,null);
    const parts = cache.group.getObjectByName(door.id).children;
    if (operation.startsWith('sliding')) assert.equal(parts[3].position.x === parts[5].position.x,isOpen);
    else if (operation === 'garage') {
      const panels = parts.slice(3);
      assert.equal(panels.length,4);
      assert(panels.every(panel => panel.rotation.x === (isOpen ? Math.PI/2 : 0)));
      assert.equal(new Set(panels.map(panel => panel.position.y)).size,isOpen ? 1 : 4);
      assert.equal(new Set(panels.map(panel => panel.position.z)).size,isOpen ? 4 : 1);
      if (isOpen) assert(panels.every(panel => panel.position.y >= door.height - 2*D.INCH));
    } else assert.equal(parts.at(-1).rotation.y !== 0,isOpen);
  }
  assert.throws(()=>D.validateDesign({...configured,openings:[{...door,isOpen:'false'}]}));
  cache.dispose();
}
{
  const cache = new G.DesignGeometryCache();
  for (const operation of ['inward', 'outward']) {
    for (const hingeSide of ['start', 'end']) {
      const openedDoor = { ...door, operation, hingeSide, isOpen: true };
      const design = D.validateDesign({ ...room, version: 14, stairs: [], openings: [openedDoor] });
      assert.deepEqual({ ...D.parseDesign(JSON.stringify(design)).openings[0] }, openedDoor);
      cache.update(design, null);
      const leaf = cache.group.getObjectByName(door.id).children.at(-1);
      const trim = 2 * D.INCH;
      near(leaf.position.x, hingeSide === 'start' ? trim : door.width - trim);
      near(leaf.position.z, (operation === 'inward' ? -1 : 1) * (door.width - 2 * trim) / 2);
      const closed = D.validateDesign({ ...design, openings: [{ ...openedDoor, isOpen: false }] });
      cache.update(closed, null);
      const closedLeaf = cache.group.getObjectByName(door.id).children.at(-1);
      near(closedLeaf.position.x, door.width / 2);
      near(closedLeaf.position.z, 0);
      near(closedLeaf.rotation.y, 0);
    }
  }
  cache.dispose();
  assert.throws(() => D.validateDesign({ ...room, version: 13, stairs: [], openings: [{ ...door, hingeSide: 'end' }] }), /Unsupported/);
  assert.throws(() => D.validateDesign({ ...room, version: 14, stairs: [], openings: [{ ...windowOpening, hingeSide: 'end' }] }), /Unsupported/);
  assert.throws(() => D.validateDesign({ ...room, version: 14, stairs: [], openings: [{ ...door, hingeSide: 'middle' }] }), /jamb/);
  console.log('Passed: Design v14 Door hinge jamb, distinct inward/outward leaf placement, closed fit, JSON roundtrip and versioned validation.');
}
const opened=D.validateDesign({...room,openings:[door,windowOpening]});
{
  const snapshot = JSON.stringify(opened);
  const assembly = D.parseDesign(JSON.stringify(D.designAssembly(opened, new Set(['door']))));
  assert.equal(assembly.units, 'metres');
  assert.equal(assembly.floors.length, 0);
  assert.equal(assembly.nodes.length, 2);
  assert.deepEqual(assembly.walls.map(item => item.id), ['ab']);
  assert.deepEqual(assembly.openings.map(item => item.id), ['door']);
  assert.deepEqual(D.designAssembly(opened, new Set(['ab'])).openings, opened.openings);
  assert.throws(() => D.designAssembly(opened, new Set(['ab', 'missing'])));
  assert.throws(() => D.designAssembly(opened, new Set()));
  let serial = 0;
  const merged = importProjectArchitecture(opened, assembly, 'merge', () => 'assembly-' + ++serial);
  const copy = merged.walls.at(-1);
  assert.notEqual(copy.id, 'ab');
  assert.equal(merged.openings.at(-1).wallId, copy.id);
  assert.equal(merged.openings.at(-1).width, door.width);
  assert.equal(merged.nodes.at(-2).id, copy.start);
  const step = H.commitDesign(H.designHistory(opened), merged);
  assert.deepEqual(H.undoDesign(step).present, opened);
  assert.equal(JSON.stringify(opened), snapshot);
}
assert.deepEqual(D.parseDesign(JSON.stringify(opened)),opened);
for(const bad of [{...door,wallId:'missing'},{...door,kind:'roof'},{...door,sill:D.INCH},{...door,offset:0}, {...door,offset:110*D.INCH}, {...door,height:96*D.INCH}, {...windowOpening,sill:0}])assert.throws(()=>D.validateDesign({...room,openings:[bad]}));
assert.throws(()=>D.validateDesign({...opened,openings:[door,{...windowOpening,offset:40*D.INCH}]}),/overlap/);
assert.throws(()=>D.validateDesign({...opened,openings:[...opened.openings,{...door,id:'ab'}]}),/unique/);
assert.throws(()=>D.validateDesign({...room,openings:Array.from({length:201},(_,i)=>({...door,id:'opening'+i}))}),/limit/);
assert.throws(()=>D.validateDesign({...opened,walls:opened.walls.map(w=>w.id==='ab'?{...w,height:79*D.INCH}:w)}),/taller/);
assert.throws(()=>H.commitDesign(H.designHistory(opened),D.moveNodes(opened,new Map([['b',{x:70*D.INCH,z:0}]]))),/does not fit/);
let openingHistory=H.commitDesign(H.designHistory(opened),D.removeEntity(opened,'ab'));
assert.equal(openingHistory.present.openings.length,0);assert.equal(openingHistory.present.floors.length,1);
assert.deepEqual(H.undoDesign(openingHistory).present,opened,'Host deletion and its openings undo atomically.');
assert.equal(D.removeEntity(opened,'door').walls.length,4);assert.equal(D.removeEntity(opened,'door').openings.length,1);
const cutOwner=new G.DesignGeometryCache();cutOwner.update(opened,null);
const cutWall=cutOwner.group.children.find(o=>o.name==='ab'), keptFloor=cutOwner.group.children.find(o=>o.name==='floor');
cutWall.updateMatrixWorld(true);
const through=(mesh,x,y)=>new THREE.Raycaster(new THREE.Vector3(x*D.INCH,y*D.INCH,-2),new THREE.Vector3(0,0,1)).intersectObject(mesh).length;
{
  const host = room.walls[0];
  const detached = { ...room, walls: [host], floors: [] };
  const joined = { ...room, walls: [host, { ...room.walls[1], thickness: 8 * D.INCH }], floors: [] };
  near(D.wallPlanGeometry(detached, host).startClearance, D.INCH);
  near(D.wallPlanGeometry(joined, host).startClearance, D.INCH);
  near(D.wallPlanGeometry(joined, host).endClearance, 5 * D.INCH);
  const miteredWall = D.validateDesign({
    ...joined,
    openings: [
      { ...door, offset: D.INCH },
      { ...windowOpening, offset: 79 * D.INCH },
    ],
  });
  assert.deepEqual(D.parseDesign(JSON.stringify(miteredWall)), miteredWall);
  assert.throws(() => D.validateDesign({ ...miteredWall, openings: [{ ...windowOpening, offset: 80 * D.INCH }] }), /does not fit/);
  const narrowed = new G.DesignGeometryCache();
  narrowed.update(miteredWall, null);
  narrowed.group.updateMatrixWorld(true);
  const mesh = narrowed.group.getObjectByName(host.id);
  assert.equal(through(mesh, 2, 40), 0, 'The Door cuts through near a free wall endpoint.');
  assert.equal(through(mesh, 114, 60), 0, 'The Window cuts through beside the thicker Wall miter.');
  assert(through(mesh, 115.5, 60) > 0, 'A pier remains before the inside miter edge.');
  narrowed.dispose();
  console.log('Passed: near-end rectangular openings, asymmetric miter clearances, real aperture geometry and JSON reload.');
}
const polygonOpening = {
  id: 'edge-cutout',
  wallId: 'ab',
  kind: 'wall-cutout',
  offset: 0,
  sill: 0,
  width: 1,
  height: 1,
  outline: [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 0, z: 1 }]
};
const polygonDesign = D.validateDesign({
  ...room,
  version: 8,
  walls: room.walls.map(w => w.id === 'ab' ? { ...w, endHeight: w.height + 1 } : w),
  openings: [polygonOpening]
});
assert.throws(() => D.validateDesign({ ...polygonDesign, version: 7 }));
assert.throws(() => D.validateDesign({ ...polygonDesign, openings: [polygonOpening, { ...polygonOpening, id: 'duplicate-area' }] }));
const polygonOwner = new G.DesignGeometryCache();
polygonOwner.update(polygonDesign, null);
polygonOwner.group.updateMatrixWorld(true);
const polygonWall = polygonOwner.group.children.find(mesh => mesh.name === 'ab');
assert.equal(through(polygonWall, 4, 4), 0, 'Edge-touching cutout passes through the wall.');
assert(through(polygonWall, 32, 32) > 0, 'Wall remains solid outside the triangular outline.');
assert.equal(polygonOwner.group.getObjectByName('edge-cutout'), undefined);
polygonOwner.dispose();
assert.equal(through(cutWall,36,40),0,'Door aperture must contain no covering wall triangles.');
assert.equal(through(cutWall,84,60),0,'Window aperture must contain no covering wall triangles.');
assert(through(cutWall,36,90)>0,'Door lintel remains solid.');assert(through(cutWall,84,20)>0,'Wall below a window remains solid.');assert(through(cutWall,60,50)>0,'Pier between openings remains solid.');
const windowGroup=cutOwner.group.children.find(o=>o.name==='window'), glass=windowGroup.children.find(o=>o.material.transparent);
assert(glass && glass.material.opacity === .64 && !glass.material.depthWrite);
assert.equal(windowGroup.getObjectByName('glazing'), glass);
assert(glass.material.vertexColors);
const tint = glass.geometry.getAttribute('color');
const panePositions = glass.geometry.getAttribute('position');
assert.equal(tint.count, panePositions.count);
for (let i = 0; i < tint.count; i++) {
  assert.equal(tint.getZ(i) > .9, panePositions.getY(i) > 0, 'Tint follows pane height on both faces');
}
const stop = windowGroup.getObjectByName('window-stop-and-sill');
assert(stop && stop.userData.designEntityId === 'window');
const windowFrame = windowGroup.children.find(mesh => !mesh.material.transparent && mesh !== stop);
const depth = mesh => new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()).z;
const hostDepth = opened.walls.find(wall => wall.id === door.wallId).thickness;
assert(depth(stop) < hostDepth, 'Default sill and casing stay inside the wall');
const jamb = cutOwner.group.getObjectByName('door').children[0];
near(depth(jamb), hostDepth * .64);
near(depth(windowFrame), depth(jamb));
assert(depth(stop) > depth(windowFrame) && depth(windowFrame) > depth(glass));
assert.equal(windowGroup.children.length, 6, 'Casing is batched with the existing stop and sill');
const casingPositions = stop.geometry.getAttribute('position');
for (const side of [-1, 1]) {
  assert(Array.from({ length: casingPositions.count }, (_, i) => i).some(i =>
    casingPositions.getY(i) > windowOpening.height * .9 &&
    side * casingPositions.getZ(i) > depth(windowFrame) / 2 + .01), 'Casing projects at the head on both sides');
}
for (const mesh of [cutWall, keptFloor, windowFrame]) {
  assert(mesh.castShadow && mesh.receiveShadow, 'Opaque Design meshes participate in sun shadows');
}
assert(!glass.castShadow && !glass.receiveShadow, 'Clear glazing must not darken the aperture');
cutOwner.update(opened, null, undefined, true, true);
assert(!cutWall.castShadow && !cutWall.receiveShadow, 'Faded walls must not cast solid shadows');
cutOwner.update(opened, null);
assert(cutWall.castShadow && cutWall.receiveShadow, 'Turning off Design transparency restores shadows');
const collisionOwner = new G.DesignGeometryCache('collision');
collisionOwner.update(opened, null);
near(depth(collisionOwner.group.getObjectByName('door').children[0]), hostDepth + D.INCH);
assert(!collisionOwner.group.getObjectByName('window-stop-and-sill'));
assert(!collisionOwner.group.getObjectByName('glazing').geometry.hasAttribute('color'));
collisionOwner.group.traverse(mesh => {
  assert(!mesh.castShadow && !mesh.receiveShadow, 'Collision geometry never participates in rendering shadows');
});
collisionOwner.dispose();
const frameOwner = new G.DesignGeometryCache();
for (const framePosition of ['inset', 'flush', 'outset']) {
  const framed = {
    ...opened,
    version: 21,
    stairs: [],
    openings: opened.openings.map(item => ({
      ...item,
      framePosition,
    })),
  };
  const parsed = D.validateDesign(JSON.parse(JSON.stringify(framed)));
  assert(parsed.openings.every(item => item.framePosition === framePosition));
  frameOwner.update(parsed, null);
  const expected = framePosition === 'flush' ? hostDepth : framePosition === 'outset' ? hostDepth + D.INCH : hostDepth * .64;
  near(depth(frameOwner.group.getObjectByName('door').children[0]), expected);
  const target = frameOwner.group.getObjectByName('window');
  near(depth(target.children.find(mesh => !mesh.name)), expected);
  const extent = depth(target);
  assert(framePosition === 'outset' ? extent > hostDepth : extent <= hostDepth + 1e-6);
  assert.throws(() => D.validateDesign({ ...framed, version: 20 }), /Unsupported/);
  assert.throws(() => D.validateDesign({ ...framed, openings: [{ ...door, framePosition: 'invalid' }] }), /Choose Inset/);
}
frameOwner.dispose();
const retainedWall=cutWall,retainedFloor=keptFloor.geometry,retainedWindow=windowGroup;
cutOwner.update(opened,'window');assert.equal(cutOwner.group.children.find(o=>o.name==='window'),retainedWindow);
let trimDisposed=0,trimMaterials=0;
for(let i=0;i<20;i++){
  const group=cutOwner.group.children.find(o=>o.name==='door'),materials=new Set();
  group.traverse(o=>{if(o.isMesh){o.geometry.addEventListener('dispose',()=>trimDisposed++);materials.add(o.material)}});
  for(const material of materials)material.addEventListener('dispose',()=>trimMaterials++);
  cutOwner.update({...opened,openings:opened.openings.map(o=>o.id==='door'?{...o,offset:o.offset+(i+1)*.002}:o)},'door');
  assert.equal(cutOwner.group.children.length,7);assert.equal(cutOwner.group.children.find(o=>o.name==='ab'),retainedWall);assert.equal(keptFloor.geometry,retainedFloor);assert.equal(cutOwner.group.children.find(o=>o.name==='window'),retainedWindow);
}
assert.equal(trimDisposed,80);assert.equal(trimMaterials,20,'Shared trim material disposes once per replacement.');
const moved=D.validateDesign({...opened,nodes:opened.nodes.map(n=>({ ...n,x:10+n.x/Math.SQRT2-n.z/Math.SQRT2,z:5+n.x/Math.SQRT2+n.z/Math.SQRT2 })),walls:opened.walls.map(w=>({...w,elevation:3*D.INCH}))});
cutOwner.update(moved,null);cutOwner.group.updateMatrixWorld(true);
const frame=D.wallFrame(moved,moved.walls[0]),center=frame.point(door.offset+door.width/2),normal=new THREE.Vector3(-frame.dz,0,frame.dx);
assert.equal(new THREE.Raycaster(new THREE.Vector3(center.x,3*D.INCH+40*D.INCH,center.z).addScaledVector(normal,2),normal.clone().negate()).intersectObject(cutWall).length,0,'Rotated/elevated walls retain true apertures.');
const frameBox=new THREE.Box3().setFromObject(cutOwner.group.children.find(o=>o.name==='window'));near(frameBox.min.y,(3+36)*D.INCH);
cutOwner.update(D.removeEntity(moved,'door'),null);assert.equal(cutOwner.group.children.length,6);assert(!cutOwner.group.children.some(o=>o.name==='door'));
cutOwner.update(D.removeEntity(moved,'ab'),null);assert.equal(cutOwner.group.children.length,4);cutOwner.dispose();cutOwner.dispose();
console.log('Passed: v1/v2 JSON migration, bounded host/clearance/overlap checks, atomic host deletion/Undo, real door/window raycast apertures/lintels/piers, rotated/elevated hosts, transparent glazing and incremental opening disposal.');

// Stage 3: migrate flat documents without elevation loss; levels own independent topology.
const v2={...opened,version:2};delete v2.levels;delete v2.roofs;delete v2.roofOpenings;v2.walls=v2.walls.map(({levelId,...wall})=>wall);v2.floors=v2.floors.map(({levelId,...floor})=>floor);
assert.deepEqual(D.validateDesign(v2),opened,'Version 2 migration preserves geometry, openings and dimensions.');
const collidingLegacy={...legacyRoom,nodes:[...legacyRoom.nodes,{id:'ground',x:10,z:10}]};
const migratedCollision=D.validateDesign(collidingLegacy);assert.notEqual(migratedCollision.levels[0].id,'ground');assert.equal(migratedCollision.nodes.at(-1).id,'ground');
const manyCollisions=D.validateDesign({...legacyRoom,nodes:[...legacyRoom.nodes,...Array.from({length:30},(_,i)=>({id:i?'ground-level-'+i:'ground',x:10+i,z:10}))]});
assert(manyCollisions.levels[0].id.length<=80);assert.deepEqual(D.validateDesign(manyCollisions),manyCollisions,'Migration IDs remain bounded and round-trip after repeated collisions.');
const upper={id:'upper',name:'Upper',elevation:108*D.INCH};
const stacked=D.validateDesign({...opened,levels:[...opened.levels,upper],nodes:[...opened.nodes,...opened.nodes.map(n=>({...n,id:'upper-'+n.id}))],
 walls:[...opened.walls,...opened.walls.map(w=>({...w,id:'upper-'+w.id,levelId:upper.id,start:'upper-'+w.start,end:'upper-'+w.end}))],
 floors:[...opened.floors,...opened.floors.map(f=>({...f,id:'upper-'+f.id,levelId:upper.id,vertices:f.vertices.map(id=>'upper-'+id)}))],
 openings:[...opened.openings,...opened.openings.map(o=>({...o,id:'upper-'+o.id,wallId:'upper-'+o.wallId}))]});
assert.deepEqual(D.parseDesign(JSON.stringify(stacked)),stacked);
for(const bad of [{...stacked,levels:[]},{...stacked,levels:[...stacked.levels,{id:'extra',name:'UPPER',elevation:0}]},
 {...stacked,levels:stacked.levels.map(l=>l.id==='upper'?{...l,elevation:101}:l)},
 {...stacked,walls:stacked.walls.map(w=>w.id==='upper-ab'?{...w,levelId:'absent'}:w)},
 {...stacked,walls:stacked.walls.map(w=>w.id==='upper-ab'?{...w,start:'a'}:w)},
 {...stacked,floors:stacked.floors.map(f=>f.id==='upper-floor'?{...f,vertices:['a','b','c','d']}:f)},
 {...stacked,levels:[...stacked.levels,{id:'ab',name:'Collision',elevation:0}]},
 {...stacked,levels:Array.from({length:21},(_,i)=>({id:'level'+i,name:'Level '+i,elevation:i}))}])assert.throws(()=>D.validateDesign(bad));
assert.throws(()=>D.removeLevel(room,'ground'),/at least one/);
assert.throws(()=>D.removeLevel(stacked,'absent'),/Missing/);
const upperView=D.levelDocument(stacked,'upper');assert.equal(upperView.nodes.length,4);assert.equal(upperView.walls.length,4);assert.equal(upperView.openings.length,2);assert(upperView.nodes.every(n=>n.id.startsWith('upper-')));
assert.equal(D.entityLevelId(stacked,'upper-door'),'upper');assert.equal(D.entityLevelId(stacked,'floor'),'ground');
const shifted=D.validateDesign(D.moveNodes(stacked,new Map([['upper-b',{x:4,z:.2}]])));assert.deepEqual(shifted.nodes.slice(0,4),opened.nodes,'Upper corner movement never changes Ground nodes.');
let levelHistory=H.commitDesign(H.designHistory(stacked),D.removeLevel(stacked,'upper'));
assert.deepEqual(levelHistory.present,opened,'Deleting a level cascades its geometry and prunes only its orphan nodes.');assert.deepEqual(H.undoDesign(levelHistory).present,stacked);
const levelOwner=new G.DesignGeometryCache();levelOwner.update(stacked,null);levelOwner.group.updateMatrixWorld(true);
const get=id=>levelOwner.group.children.find(o=>o.name===id);
const groundWall=get('ab'),upperWall=get('upper-ab'),upperFloor=get('upper-floor'),upperDoor=get('upper-door');
near(new THREE.Box3().setFromObject(upperWall).min.y,108*D.INCH);near(new THREE.Box3().setFromObject(upperFloor).min.y,102*D.INCH);near(new THREE.Box3().setFromObject(upperDoor).min.y,108*D.INCH);
assert.equal(through(upperWall,36,148),0,'Upper door aperture inherits level elevation.');assert(through(upperWall,36,198)>0);
const groundGeometry=groundWall.geometry,upperGeometry=upperWall.geometry;let levelDisposals=0;
for(const mesh of [groundWall,upperWall])mesh.geometry.addEventListener('dispose',()=>levelDisposals++);
for(let i=0;i<10;i++){
 levelOwner.update(stacked,null,'upper');assert.equal(groundWall.visible,false);assert.equal(upperWall.visible,true);assert.equal(through(groundWall,60,50),0,'Hidden level meshes cannot be picked.');
 levelOwner.update(stacked,null);assert.equal(groundWall.visible,true);assert(through(groundWall,60,50)>0);
 assert.equal(groundWall.geometry,groundGeometry);assert.equal(upperWall.geometry,upperGeometry);assert.equal(get('upper-door'),upperDoor);
}
assert.equal(levelDisposals,0,'Visibility switching must not delete/recreate geometry.');
const raised=D.validateDesign({...stacked,levels:stacked.levels.map(l=>l.id==='upper'?{...l,elevation:120*D.INCH}:l)});
levelOwner.update(raised,null);levelOwner.group.updateMatrixWorld(true);assert.equal(levelDisposals,1);assert.equal(groundWall.geometry,groundGeometry);assert.equal(get('upper-ab'),upperWall);
near(new THREE.Box3().setFromObject(upperWall).min.y,120*D.INCH);near(new THREE.Box3().setFromObject(get('upper-window')).min.y,156*D.INCH);
const offset=D.validateDesign({...raised,walls:raised.walls.map(w=>w.id==='upper-ab'?{...w,elevation:3*D.INCH}:w)});levelOwner.update(offset,null);levelOwner.group.updateMatrixWorld(true);near(new THREE.Box3().setFromObject(upperWall).min.y,123*D.INCH);near(new THREE.Box3().setFromObject(get('upper-window')).min.y,159*D.INCH);
levelOwner.update(D.removeLevel(offset,'upper'),null);assert.equal(levelOwner.group.children.length,7);assert.equal(groundWall.geometry,groundGeometry);levelOwner.dispose();levelOwner.dispose();
console.log('Passed: v1/v2/v3 migration and collision-safe IDs, level bounds/ownership and isolated topology, atomic level deletion/Undo, inherited apertures/elevations, hidden picking exclusion and retained visibility/geometry owners.');

// Roofs: real surface heights and apertures in concave footprints, not bounds alone.
const v3={...stacked,version:3};delete v3.roofs;delete v3.roofOpenings;assert.deepEqual(D.validateDesign(v3),stacked);
const roof={id:'roof',levelId:'upper',vertices:['upper-a','upper-b','upper-c','upper-d'],kind:'gable',pitch:6,direction:0,thickness:6*D.INCH,elevation:96*D.INCH};
const roofed=D.validateDesign({...stacked,roofs:[roof]});assert.deepEqual(D.parseDesign(JSON.stringify(roofed)),roofed);
const roofOwner=new G.DesignGeometryCache();roofOwner.update(roofed,'roof');roofOwner.group.updateMatrixWorld(true);
const roofMesh=roofOwner.group.children.find(o=>o.name==='roof'), roofBase=(108+96)*D.INCH;
const rayDown=(mesh,x,z)=>new THREE.Raycaster(new THREE.Vector3(x,50,z),new THREE.Vector3(0,-1,0)).intersectObject(mesh);
near(roofMesh.geometry.boundingBox.min.y,roofBase);near(roofMesh.geometry.boundingBox.max.y,roofBase+36*D.INCH);
near(rayDown(roofMesh,1,60*D.INCH)[0].point.y,roofBase+36*D.INCH);
near(rayDown(roofMesh,1,30*D.INCH)[0].point.y,roofBase+21*D.INCH);
assert.equal(rayDown(roofMesh,4,1).length,0);
const retainedRoof=roofMesh.geometry;let roofDisposals=0;retainedRoof.addEventListener('dispose',()=>roofDisposals++);
roofOwner.update(roofed,null,undefined,false);assert.equal(roofMesh.visible,false);assert.equal(rayDown(roofMesh,1,1).length,0);
roofOwner.update(roofed,null,'ground');assert.equal(roofMesh.visible,false);roofOwner.update(roofed,null);assert.equal(roofMesh.geometry,retainedRoof);assert.equal(roofDisposals,0);
for(const kind of ['flat','shed','gable'])for(const direction of [0,37,90,180,270]){
 const variant=D.validateDesign({...roofed,roofs:[{...roof,kind,direction}]});roofOwner.update(variant,null);roofOwner.group.updateMatrixWorld(true);
 const profile=D.roofProfile(roof.vertices.map(id=>variant.nodes.find(n=>n.id===id)),variant.roofs[0]);
 for(const [x,z] of [[.3,.7],[1.1,1.3],[2.5,2.1]])near(rayDown(roofMesh,x,z)[0].point.y,roofBase+profile.height({x,z})+roof.thickness);
 const position=roofMesh.geometry.getAttribute('position'),normal=roofMesh.geometry.getAttribute('normal');
 let volume=0;for(let i=0;i<position.count;i+=3){const a=new THREE.Vector3().fromBufferAttribute(position,i),b=new THREE.Vector3().fromBufferAttribute(position,i+1),c=new THREE.Vector3().fromBufferAttribute(position,i+2);volume+=a.dot(b.cross(c))/6;}near(volume,3.048*3.048*roof.thickness);
 const underside=new THREE.Raycaster(new THREE.Vector3(1,roofBase-1,1),new THREE.Vector3(0,1,0)).intersectObject(roofMesh);assert(underside.length);near(underside[0].point.y,roofBase+profile.height({x:1,z:1}));
 for(let i=0;i<position.count;i++)assert(Number.isFinite(position.getX(i))&&Number.isFinite(normal.getY(i)));
}
const concavePoints=[{id:'ra',x:0,z:0},{id:'rb',x:4,z:0},{id:'rc',x:4,z:1},{id:'rd',x:1,z:1},{id:'re',x:1,z:4},{id:'rf',x:0,z:4}];
for(const reverse of [false,true])for(const direction of [0,45,90]){
 const doc=D.validateDesign({...D.newDesign(),nodes:concavePoints,roofs:[{...roof,levelId:'ground',vertices:concavePoints.map(n=>n.id)[reverse?'reverse':'slice'](),direction}]});
 const geometry=G.roofGeometry(doc,doc.roofs[0]),mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial());
 assert.equal(rayDown(mesh,2,2).length,0,'Concave cutout must not be bridged across the ridge.');assert(rayDown(mesh,.5,2).length);assert(rayDown(mesh,2,.5).length);
 geometry.dispose();mesh.material.dispose();
}
for(const patch of [{kind:'hip'},{pitch:-1},{pitch:25},{direction:360},{direction:NaN},{thickness:0},{levelId:'missing'},{vertices:['upper-a','upper-c','upper-b','upper-d']},{vertices:['a','b','c','d']},{id:'ab'}])assert.throws(()=>D.validateDesign({...roofed,roofs:[{...roof,...patch}]}));
assert.throws(()=>D.validateDesign({...roofed,roofs:[{...roof,pitch:24}],nodes:roofed.nodes.map(n=>n.id==='upper-c'?{...n,z:40}:n.id==='upper-d'?{...n,z:40}:n)}),/rise/);
const roofMoved=D.validateDesign(D.moveNodes(roofed,new Map([['upper-b',{x:4,z:.2}]])));assert.deepEqual(roofMoved.nodes.slice(0,4),room.nodes);assert.equal(roofMoved.roofs[0].vertices[1],'upper-b');
assert.deepEqual(H.undoDesign(H.commitDesign(H.designHistory(roofed),D.removeEntity(roofed,'roof'))).present,roofed);
assert.equal(D.removeEntity(roofed,'upper-ab').roofs.length,1,'Deleting a wall must preserve its snapped roof.');
assert.equal(D.removeLevel(roofed,'upper').roofs.length,0);assert.equal(D.levelDocument(roofed,'ground').roofs.length,0);assert.equal(D.entityLevelId(roofed,'roof'),'upper');
assert.equal(roofDisposals,1,'The replaced roof geometry must dispose once.');
const roofGeometryBefore=roofMesh.geometry;let finalRoofDisposals=0;roofGeometryBefore.addEventListener('dispose',()=>finalRoofDisposals++);roofOwner.dispose();roofOwner.dispose();assert.equal(finalRoofDisposals,1);
console.log('Passed: v1-v4 JSON, flat/shed/gable heights and rotated profiles, concave/reversed ridge triangulation, roof validation/topology/deletion/Undo, hidden picking and retained roof owners.');

// Hosted roof apertures: actual triangles, slope alignment, atomic host edits and disposal.
{
const v4={...roofed,version:4};delete v4.roofOpenings;assert.deepEqual(D.validateDesign(v4),roofed,'Version 4 roof geometry upgrades without adding an opening.');
const cutout={id:'roof-cutout',roofId:'roof',kind:'cutout',along:24*D.INCH,across:48*D.INCH,width:24*D.INCH,length:24*D.INCH};
const skylight={id:'skylight',roofId:'roof',kind:'skylight',along:60*D.INCH,across:12*D.INCH,width:24*D.INCH,length:36*D.INCH};
const apertured=D.validateDesign({...roofed,roofOpenings:[cutout,skylight]});assert.deepEqual(D.parseDesign(JSON.stringify(apertured)),apertured);
for(const patch of [{roofId:'missing'},{kind:'door'},{along:-.1},{width:0},{length:Infinity},{across:-1},{width:31},{id:'upper-ab'}])assert.throws(()=>D.validateDesign({...roofed,roofOpenings:[{...cutout,...patch}]}));
assert.throws(()=>D.validateDesign({...roofed,roofOpenings:[{...cutout,kind:'skylight'}]}),/one roof plane/);
assert.throws(()=>D.validateDesign({...roofed,roofOpenings:[cutout,{...cutout,id:'other',along:cutout.along+cutout.width}]}),/overlap/);
assert.throws(()=>D.validateDesign({...roofed,roofOpenings:Array.from({length:201},(_,i)=>({...cutout,id:'cut'+i}))}),/limit/);
assert.throws(()=>D.validateDesign({...apertured,roofs:apertured.roofs.map(r=>({...r,direction:90}))}),/fit/);
assert.throws(()=>H.commitDesign(H.designHistory(apertured),D.moveNodes(apertured,new Map([['upper-b',{x:1,z:0}]]))),/fit/);
const notchNodes=[[0,0],[4,0],[4,4],[3,4],[3,1],[1,1],[1,4],[0,4]].map(([x,z],i)=>({id:'notch'+i,x,z}));
const notched={...D.newDesign(),nodes:notchNodes,roofs:[{...roof,id:'notched',levelId:'ground',vertices:notchNodes.map(n=>n.id),kind:'flat'}]};
assert.throws(()=>D.validateDesign({...notched,roofOpenings:[{...cutout,roofId:'notched',along:.5,across:2,width:3,length:.5}]}),/fit/,'All rectangle corners inside a concave roof is insufficient: crossing the notch must reject.');
const polygon = {...cutout, outline:[[0,0],[1,0],[1,.4],[.4,.4],[.4,1],[0,1]].map(([x,z])=>({x,z}))};
const custom = D.validateDesign({...roofed,version:7,roofOpenings:[polygon,skylight]});
assert.deepEqual(D.parseDesign(JSON.stringify(custom)),custom);
assert.throws(()=>D.validateDesign({...custom,version:6}));
assert.throws(()=>D.validateDesign({...custom,roofOpenings:[{...polygon,kind:'skylight'}]}));
assert.throws(()=>D.validateDesign({...custom,roofOpenings:[{...polygon,outline:[polygon.outline[0],polygon.outline[2],polygon.outline[1],polygon.outline[5]]}]}));
const customOwner=new G.DesignGeometryCache();
customOwner.update(custom,null);customOwner.group.updateMatrixWorld(true);
const customMesh=customOwner.group.children.find(o=>o.name==='roof');
assert.equal(rayDown(customMesh,28*D.INCH,64*D.INCH).length,0);
assert(rayDown(customMesh,44*D.INCH,68*D.INCH).length,'The concave notch retains roof material.');
customOwner.dispose();
const perimeterOpening = {...cutout,along:0};
const perimeterDoc = D.validateDesign({...roofed,roofOpenings:[perimeterOpening]});
const edgeOwner = new G.DesignGeometryCache(); edgeOwner.update(perimeterDoc,null); edgeOwner.group.updateMatrixWorld(true);
const edgeMesh = edgeOwner.group.children.find(o=>o.name==='roof');
assert(edgeMesh.geometry.groups.some(group => group.materialIndex === 3 && group.count > 0),
  'The remaining perimeter retains its drip cap when a cutout meets the edge.');
assert.equal(rayDown(edgeMesh,2*D.INCH,60*D.INCH).length,0);
assert(rayDown(edgeMesh,2*D.INCH,35*D.INCH).length);
assert.throws(()=>D.validateDesign({...roofed,roofOpenings:[{...perimeterOpening,kind:'skylight'}]}),/fit/);
edgeOwner.dispose();
const apertureOwner=new G.DesignGeometryCache();apertureOwner.update(apertured,null);apertureOwner.group.updateMatrixWorld(true);
const apertureRoof=apertureOwner.group.children.find(o=>o.name==='roof'), skyGroup=apertureOwner.group.children.find(o=>o.name==='skylight');
assert.equal(rayDown(apertureRoof,36*D.INCH,60*D.INCH).length,0,'Cutout across ridge must be truly open.');
assert.equal(rayDown(apertureRoof,72*D.INCH,30*D.INCH).length,0,'Roof triangles must be absent underneath the glazing.');
assert(rayDown(apertureRoof,10*D.INCH,30*D.INCH).length,'Roof around the holes must remain solid.');
const glass=skyGroup.children.find(o=>o.material.transparent);assert.equal(glass.material.opacity,.28);assert.equal(glass.material.depthWrite,false);
assert(apertureRoof.castShadow && apertureRoof.receiveShadow, 'Roofs shade the walls and deck below');
assert(!glass.castShadow && !glass.receiveShadow, 'Skylight glazing leaves the aperture clear');
const skyHits=rayDown(skyGroup,72*D.INCH,30*D.INCH);assert(skyHits.length);near(skyHits[0].point.y,roofBase+15*D.INCH+roof.thickness+D.INCH/2+.008);
const roofPosition=apertureRoof.geometry.getAttribute('position');let roofVolume=0;
for(let i=0;i<roofPosition.count;i+=3){const a=new THREE.Vector3().fromBufferAttribute(roofPosition,i),b=new THREE.Vector3().fromBufferAttribute(roofPosition,i+1),c=new THREE.Vector3().fromBufferAttribute(roofPosition,i+2);roofVolume+=a.dot(b.cross(c))/6;}
near(roofVolume,(3.048*3.048-cutout.width*cutout.length-skylight.width*skylight.length)*roof.thickness);
const apertureGeometry=apertureRoof.geometry,keptSky=skyGroup;let apertureDisposals=0,skyDisposals=0,skyMaterialDisposals=0;
apertureGeometry.addEventListener('dispose',()=>apertureDisposals++);
for(const mesh of skyGroup.children){mesh.geometry.addEventListener('dispose',()=>skyDisposals++);mesh.material.addEventListener('dispose',()=>skyMaterialDisposals++);}
apertureOwner.update(apertured,'skylight',undefined,false);assert.equal(skyGroup.visible,false);assert.equal(rayDown(skyGroup,72*D.INCH,30*D.INCH).length,0);apertureOwner.update(apertured,null);assert.equal(apertureRoof.geometry,apertureGeometry);assert.equal(apertureDisposals,0);assert.equal(skyDisposals,0);
const shiftedSky=D.validateDesign({...apertured,roofOpenings:apertured.roofOpenings.map(o=>o.id==='skylight'?{...o,along:o.along+6*D.INCH}:o)});
apertureOwner.update(shiftedSky,'skylight');assert.equal(apertureOwner.group.children.find(o=>o.name==='roof'),apertureRoof);assert.equal(apertureDisposals,1);assert.equal(skyDisposals,2);assert.equal(skyMaterialDisposals,2);
assert.equal(D.removeEntity(apertured,'roof-cutout').roofOpenings.length,1);assert.equal(D.removeEntity(apertured,'roof').roofOpenings.length,0);assert.equal(D.removeLevel(apertured,'upper').roofOpenings.length,0);assert.equal(D.levelDocument(apertured,'ground').roofOpenings.length,0);assert.equal(D.entityLevelId(apertured,'skylight'),'upper');
assert.deepEqual(H.undoDesign(H.commitDesign(H.designHistory(apertured),D.removeEntity(apertured,'roof'))).present,apertured);
{
  const original = D.validateDesign({
    ...apertured,
    version: 15,
    nodes: [
      ...apertured.nodes,
      { id: 'upper-stair-anchor', x: 4, z: 2 },
      { id: 'orphan', x: 7, z: 3 },
    ],
    stairs: [{
      id: 'upper-stair',
      levelId: 'upper',
      anchor: 'upper-stair-anchor',
      direction: 90,
      startY: -.6,
      endY: 0,
      stepHeight: .2,
      stepLength: .3,
      width: 1,
      outline: [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 1 }, { x: 0, z: .75 }],
    }],
  });
  const offset = { x: 10, y: -.5, z: 5 };
  {
    const design = D.validateDesign({
      ...original,
      version: 16,
      floors: original.floors.map(floor => floor.levelId === 'upper' ? {
        ...floor,
        surface: 'deck',
        name: 'Observation Deck',
        appearance: { color: '#694932', transparency: 20 },
      } : floor),
      roofOpenings: [polygon, skylight],
    });
    const makeId = require('node:crypto').randomUUID;
    const destination = { name: 'Upper Copy', elevation: 7 };
    const copy = duplicateDesignLevel(design, 'upper', destination, makeId);
    const level = copy.levels.at(-1);
    assert.equal(level.name, destination.name);
    assert.equal(level.elevation, destination.elevation);
    assert.equal(copy.version, design.version);
    assert(!D.changesLockedLevels(design, copy, ['upper', 'ground']), 'Duplicating a locked source does not edit it or its neighbors.');
    const src = D.levelDocument(design, 'upper'), dst = D.levelDocument(copy, level.id);
    const collections = ['nodes', 'walls', 'floors', 'roofs', 'stairs', 'openings', 'roofOpenings'];
    const originals = new Set(collections.flatMap(key => design[key].map(item => item.id)));
    for (const key of collections) {
      assert.equal(dst[key].length, src[key].length, key);
      assert.equal(copy[key].length, design[key].length + src[key].length, key);
      assert(dst[key].every(item => !originals.has(item.id)), key + ' copies require independent IDs');
    }
    assert.deepEqual(dst.nodes.map(({ x, z }) => [x, z]), src.nodes.map(({ x, z }) => [x, z]));
    assert.deepEqual(dst.floors[0].vertices.slice(0, 2), [dst.walls[0].start, dst.walls[0].end]);
    assert.deepEqual(dst.floors[0].vertices, dst.roofs[0].vertices);
    assert.equal(dst.floors[0].surface, 'deck');
    assert.equal(dst.floors[0].name, 'Observation Deck');
    assert.deepEqual(dst.floors[0].appearance, src.floors[0].appearance);
    assert.deepEqual(dst.stairs[0].outline, src.stairs[0].outline);
    assert.deepEqual(D.stairFootprint(copy, dst.stairs[0]), D.stairFootprint(design, src.stairs[0]));
    for (const [i, opening] of src.openings.entries()) {
      const copiedHost = dst.walls[src.walls.findIndex(wall => wall.id === opening.wallId)];
      assert.deepEqual(dst.openings[i], { ...opening, id: dst.openings[i].id, wallId: copiedHost.id });
    }
    for (const [i, opening] of src.roofOpenings.entries()) {
      assert.deepEqual(dst.roofOpenings[i], { ...opening, id: dst.roofOpenings[i].id, roofId: dst.roofs[0].id });
    }
    assert.deepEqual(dst.stairs[0], { ...src.stairs[0], id: dst.stairs[0].id, levelId: level.id, anchor: dst.stairs[0].anchor });
    const moved = D.moveLevel(copy, level.id, offset);
    assert(!D.changesLockedLevels(design, moved, ['upper', 'ground']));
    assert(D.changesLockedLevels(copy, moved, [level.id]));
    const undo = H.undoDesign(H.commitDesign(H.designHistory(design), copy));
    assert.deepEqual(undo.present, design);
    assert.deepEqual(H.redoDesign(undo).present, copy);
    const blank = D.newDesign();
    const emptyCopy = duplicateDesignLevel(blank, blank.levels[0].id, destination, makeId);
    assert.equal(emptyCopy.levels.length, 2);
    assert.equal(emptyCopy.nodes.length, 0);
    assert.equal(emptyCopy.version, blank.version);
    assert.throws(() => duplicateDesignLevel(blank, 'missing', destination, makeId));
    assert.throws(() => duplicateDesignLevel(blank, blank.levels[0].id, { ...destination, name: blank.levels[0].name.toUpperCase() }, makeId));
    assert.throws(() => duplicateDesignLevel(design, 'upper', destination, () => 'upper'));
    console.log('Passed: independent whole-Level duplication, locked source isolation, shared points, hosted openings, custom Stairs, empty Levels and Undo/Redo.');
  }
  const translated = D.moveLevel(original, 'upper', offset);
  assert.equal(translated.version, original.version);
  assert.deepEqual(translated.levels, [original.levels[0], { ...original.levels[1], elevation: 108 * D.INCH + offset.y }]);
  assert.deepEqual(translated.nodes, original.nodes.map(node => node.id.startsWith('upper-') ? {
    ...node,
    x: D.roundMetres(node.x + offset.x),
    z: D.roundMetres(node.z + offset.z),
  } : node));
  for (const collection of ['walls', 'floors', 'roofs', 'stairs', 'openings', 'roofOpenings'])
    assert.deepEqual(translated[collection], original[collection], collection);
  assert.deepEqual(D.parseDesign(JSON.stringify(translated)), translated);
  assert.equal(D.moveLevel(original, 'upper', { x: 0, y: 0, z: 0 }), original);

  const history = H.commitDesign(H.designHistory(original), translated);
  assert.equal(history.past.length, 1);
  assert.deepEqual(H.undoDesign(history).present, original);
  assert.deepEqual(H.redoDesign(H.undoDesign(history)).present, translated);
  const originalText = JSON.stringify(original);
  for (const invalid of [{ ...offset, x: -1001 }, { ...offset, y: 100 }, { ...offset, z: 1001 }, { ...offset, y: NaN }])
    assert.throws(() => D.moveLevel(original, 'upper', invalid));
  assert.throws(() => D.moveLevel(original, 'missing', offset));
  assert.equal(JSON.stringify(original), originalText);

  apertureOwner.update(original, null);
  apertureOwner.group.updateMatrixWorld(true);
  const movedIds = ['upper-ab', 'upper-floor', 'upper-stair', 'upper-door', 'upper-window', 'roof', 'skylight'];
  const bounds = id => new THREE.Box3().setFromObject(apertureOwner.group.getObjectByName(id));
  const before = movedIds.map(bounds);
  const groundBefore = apertureOwner.group.getObjectByName('ab').geometry;
  const skylightBefore = rayDown(apertureOwner.group.getObjectByName('skylight'), 72 * D.INCH, 30 * D.INCH)[0].point.y;
  apertureOwner.update(translated, null);
  apertureOwner.group.updateMatrixWorld(true);
  for (const [index, id] of movedIds.entries()) {
    const after = bounds(id);
    for (const axis of ['x', 'y', 'z']) {
      near(after.min[axis], before[index].min[axis] + offset[axis]);
      near(after.max[axis], before[index].max[axis] + offset[axis]);
    }
  }
  assert.equal(apertureOwner.group.getObjectByName('ab').geometry, groundBefore);
  assert.equal(rayDown(apertureRoof, offset.x + 36 * D.INCH, offset.z + 60 * D.INCH).length, 0);
  const skylightAfter = rayDown(apertureOwner.group.getObjectByName('skylight'), offset.x + 72 * D.INCH, offset.z + 30 * D.INCH)[0].point.y;
  near(skylightAfter, skylightBefore + offset.y);
  console.log('Passed: atomic Level X/Y/Z move, shared nodes, hosted openings, Stairs, other Level isolation, Undo/Redo and invalid bounds.');

  let nextId = 0;
  const makeId = () => 'transfer-point-' + ++nextId;
  const selected = new Set(['upper-ab', 'upper-floor', 'upper-stair', 'upper-door', 'ab']);
  const reassigned = P.moveDesignSelectionToLevel(original, selected, 'ground', makeId);
  const movedWall = reassigned.walls.find(wall => wall.id === 'upper-ab');
  const movedFloor = reassigned.floors.find(floor => floor.id === 'upper-floor');
  const movedStair = reassigned.stairs.find(stair => stair.id === 'upper-stair');
  assert.deepEqual(reassigned.levels, original.levels);
  assert.deepEqual(reassigned.walls.find(wall => wall.id === 'ab'), original.walls.find(wall => wall.id === 'ab'));
  assert.deepEqual(reassigned.nodes.slice(0, original.nodes.length), original.nodes);
  assert.equal(reassigned.nodes.length - original.nodes.length, 4, 'Split the four Floor/Roof boundary points once each.');
  assert.deepEqual([movedWall.start, movedWall.end], movedFloor.vertices.slice(0, 2));
  assert.deepEqual(reassigned.roofs, original.roofs, 'The unselected Roof retains its original Level and points.');
  assert.equal(movedStair.anchor, original.stairs[0].anchor);
  assert.deepEqual(D.stairFootprint(reassigned, movedStair), D.stairFootprint(original, original.stairs[0]));
  assert.deepEqual(reassigned.openings, original.openings);
  assert.deepEqual(reassigned.roofOpenings, original.roofOpenings);
  const coordinates = (design, id) => P.entityPoints(design, id).map(({ x, z }) => ({ x, z }));
  for (const id of ['upper-ab', 'upper-floor', 'upper-stair', 'upper-door']) {
    assert.equal(D.entityLevelId(reassigned, id), 'ground', id);
    assert.deepEqual(coordinates(reassigned, id), coordinates(original, id), id);
  }
  near(D.entityElevation(reassigned, movedWall), movedWall.elevation);
  assert.equal(P.moveDesignSelectionToLevel(reassigned, selected, 'ground', makeId), reassigned);

  const newLevel = {
    id: 'roof-level',
    name: 'Roof Level',
    elevation: 6,
  };
  const newRoof = P.moveDesignSelectionToLevel(reassigned, new Set(['roof', 'upper-bc', 'upper-cd', 'upper-da']), newLevel, makeId);
  assert.deepEqual(newRoof.levels.at(-1), newLevel);
  assert.deepEqual(newRoof.nodes, reassigned.nodes, 'An exclusive point needs no replacement.');
  assert.equal(D.entityLevelId(newRoof, 'roof-cutout'), newLevel.id);
  assert.equal(D.entityLevelId(newRoof, 'skylight'), newLevel.id);
  assert.deepEqual(newRoof.roofOpenings, reassigned.roofOpenings);
  near(D.entityElevation(newRoof, newRoof.roofs[0]), newLevel.elevation + original.roofs[0].elevation);
  const transferHistory = H.commitDesign(H.designHistory(reassigned), newRoof);
  assert.deepEqual(H.undoDesign(transferHistory).present, reassigned);
  assert.deepEqual(H.redoDesign(H.undoDesign(transferHistory)).present, newRoof);
  assert.throws(() => P.moveDesignSelectionToLevel(original, new Set(['upper-door']), 'ground', makeId), /host Wall or Roof/);
  assert.throws(() => P.moveDesignSelectionToLevel(original, new Set(['upper-ab', 'missing']), 'ground', makeId), /unavailable/);
  assert.throws(() => P.moveDesignSelectionToLevel(original, selected, 'missing', makeId), /existing Level/);
  assert.throws(() => P.moveDesignSelectionToLevel(original, selected, { ...newLevel, name: 'Ground' }, makeId), /unique/);
  assert.throws(() => P.moveDesignSelectionToLevel(original, selected, 'ground', () => 'a'), /unique/);
  assert.equal(JSON.stringify(original), originalText);
  console.log('Passed: selected objects move to existing and new Levels with shared points, relative elevations, stable IDs, hosted openings and atomic Undo.');
}
{
  const ground = { id: 'ground', name: 'Ground', elevation: 0 };
  const upper = { id: 'upper', name: 'Upper', elevation: 3 };
  const wall = { id: 'wall', levelId: ground.id, start: 'a', end: 'b', height: 2.4, thickness: .15, elevation: 0 };
  const opening = { id: 'window', kind: 'window', wallId: wall.id, offset: .6, width: .6, height: .8, sill: 1, appearance: { color: '#abcdef' } };
  const doc = D.validateDesign({
    ...D.newDesign(),
    version: 11,
    levels: [ground, upper],
    nodes: [
      { id: 'a', x: 0, z: 0 },
      { id: 'b', x: 4, z: 0 },
      { id: 'c', x: 4, z: 0 },
      { id: 'd', x: 0, z: 0 },
    ],
    walls: [wall, { ...wall, id: 'upper-wall', levelId: upper.id, start: 'c', end: 'd' }],
    openings: [opening],
  });
  const { document: duplicated } = P.duplicateDesignSelection(doc, new Set([opening.id]), () => 'copied-window');
  const copy = duplicated.openings.at(-1);
  const before = JSON.stringify(duplicated);
  const moved = P.moveDesignOpeningToLevel(duplicated, copy.id, upper.id, { wallId: 'upper-wall', offset: 1.6 });
  assert.deepEqual(moved.walls, duplicated.walls);
  assert.deepEqual(moved.nodes, duplicated.nodes);
  assert.deepEqual(moved.openings, [duplicated.openings[0], { ...copy, wallId: 'upper-wall', offset: 1.6 }]);
  assert.equal(D.entityLevelId(moved, copy.id), upper.id);
  assert.deepEqual(H.undoDesign(H.commitDesign(H.designHistory(duplicated), moved)).present, duplicated);
  assert.throws(() => P.moveDesignOpeningToLevel(duplicated, copy.id, upper.id, { wallId: 'wall', offset: 1.6 }), /different Level/);
  assert.throws(() => P.moveDesignOpeningToLevel(duplicated, copy.id, upper.id, { wallId: 'upper-wall', offset: 4 }), /does not fit/);
  const occupied = D.validateDesign({ ...duplicated, openings: [...duplicated.openings, { ...copy, id: 'obstruction', wallId: 'upper-wall', offset: 1.6 }] });
  assert.throws(() => P.moveDesignOpeningToLevel(occupied, copy.id, upper.id, { wallId: 'upper-wall', offset: 1.6 }), /overlap/i);
  assert.equal(JSON.stringify(duplicated), before, 'The input Design is retained through successful and rejected transfers.');
  console.log('Passed: duplicate Window transfers to a different Level via its chosen Wall, retains identity and appearance, and undoes independently.');
}
{
  const wall = { id: 'ground-wall', levelId: 'ground', start: 'wall-start', end: 'wall-end', height: 2.4, thickness: .15, elevation: 0 };
  const roof = { id: 'ground-roof', levelId: 'ground', vertices: ['roof-a', 'roof-b', 'roof-c', 'roof-d'], kind: 'gable', pitch: 6, direction: 0, thickness: .15, elevation: 2.4 };
  const outline = [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: .4, z: 1 }];
  const appearance = { color: '#654321', transparency: 25 };
  const doc = D.validateDesign({
    ...D.newDesign(),
    version: 14,
    stairs: [],
    levels: [
      { id: 'ground', name: 'Ground', elevation: 0 },
      { id: 'upper', name: 'Upper', elevation: 3 },
    ],
    nodes: [
      { id: 'wall-start', x: 0, z: 0 },
      { id: 'wall-end', x: 6, z: 0 },
      { id: 'upper-wall-start', x: 6, z: 0 },
      { id: 'upper-wall-end', x: 0, z: 0 },
      { id: 'roof-a', x: 0, z: 2 },
      { id: 'roof-b', x: 6, z: 2 },
      { id: 'roof-c', x: 6, z: 8 },
      { id: 'roof-d', x: 0, z: 8 },
      { id: 'upper-roof-a', x: 6, z: 2 },
      { id: 'upper-roof-b', x: 6, z: 8 },
      { id: 'upper-roof-c', x: 0, z: 8 },
      { id: 'upper-roof-d', x: 0, z: 2 },
    ],
    walls: [
      wall,
      { ...wall, id: 'upper-wall', levelId: 'upper', start: 'upper-wall-start', end: 'upper-wall-end' },
    ],
    roofs: [
      roof,
      { ...roof, id: 'upper-roof', levelId: 'upper', direction: 90, vertices: ['upper-roof-a', 'upper-roof-b', 'upper-roof-c', 'upper-roof-d'] },
    ],
    openings: [
      { id: 'door', kind: 'door', wallId: wall.id, offset: 1, width: 1, height: 2, sill: 0, operation: 'outward', hingeSide: 'end', isOpen: true, name: 'Entry Door', appearance },
      { id: 'wall-cutout', kind: 'wall-cutout', wallId: wall.id, offset: 4.5, width: 1, height: 1, sill: 0, outline, appearance },
    ],
    roofOpenings: [
      { id: 'roof-cutout', kind: 'cutout', roofId: roof.id, along: 3, across: 0, width: 1, length: 1, outline, appearance },
      { id: 'skylight', kind: 'skylight', roofId: roof.id, along: 1, across: 1, width: 1, length: 1, appearance },
    ],
  });
  for (const [id, collection, placement] of [
    ['door', 'openings', { wallId: 'upper-wall', offset: 2 }],
    ['wall-cutout', 'openings', { wallId: 'upper-wall', offset: 0 }],
    ['roof-cutout', 'roofOpenings', { roofId: 'upper-roof', along: 4, across: 0 }],
    ['skylight', 'roofOpenings', { roofId: 'upper-roof', along: 1, across: 1 }],
  ]) {
    const copyId = 'copy-' + id;
    const { document: duplicated } = P.duplicateDesignSelection(doc, new Set([id]), () => copyId);
    const copy = duplicated[collection].find(item => item.id === copyId);
    const moved = P.moveDesignOpeningToLevel(duplicated, copyId, 'upper', placement);
    assert.deepEqual(moved, {
      ...duplicated,
      [collection]: [...duplicated[collection].slice(0, -1), { ...copy, ...placement }],
    }, `Only the copied ${id} changes its host and local offsets.`);
    assert.equal(D.entityLevelId(moved, copyId), 'upper');
    assert.deepEqual(D.parseDesign(JSON.stringify(moved)), moved);
    const history = H.commitDesign(H.designHistory(duplicated), moved);
    assert.equal(history.past.length, 1);
    const undone = H.undoDesign(history);
    assert.deepEqual(undone.present, duplicated);
    assert.deepEqual(H.redoDesign(undone).present, moved);
  }
  assert.throws(() => P.moveDesignOpeningToLevel(doc, 'wall-cutout', 'upper', { wallId: 'upper-wall', offset: 5.5 }), /within the wall face/i);
  assert.throws(() => P.moveDesignOpeningToLevel(doc, 'roof-cutout', 'upper', { roofId: 'upper-roof', along: -.5, across: 0 }), /does not fit/i);
  assert.throws(() => P.moveDesignOpeningToLevel(doc, 'skylight', 'upper', { roofId: 'upper-roof', along: 1, across: 2.6 }), /ridge/i);
  assert.throws(() => P.moveDesignOpeningToLevel(doc, 'door', 'upper', { roofId: 'upper-roof', along: 1, across: 1 }));
  assert.throws(() => P.moveDesignOpeningToLevel(doc, 'skylight', 'upper', { wallId: 'upper-wall', offset: 1 }));
  assert.throws(() => P.moveDesignOpeningToLevel(doc, 'skylight', 'ground', { roofId: 'ground-roof', along: 2, across: 1 }));
  const occupied = P.moveDesignOpeningToLevel(doc, 'skylight', 'upper', { roofId: 'upper-roof', along: 1, across: 1 });
  assert.throws(() => P.moveDesignOpeningToLevel(occupied, 'roof-cutout', 'upper', { roofId: 'upper-roof', along: 1, across: 1 }), /overlap/i);
  console.log('Passed: Door, Wall Cutout, Roof Cutout and Skylight copies move to matching hosts on another Level with existing fit rules and one Undo.');
  for (const kind of ['door', 'window']) {
    const { operation, hingeSide, isOpen, ...common } = doc.openings[0];
    const source = {
      ...common,
      ...(kind === 'door' ? { operation, hingeSide, isOpen } : { sill: .15 }),
      kind,
      outline,
    };
    const shaped = D.validateDesign({ ...doc, version: 16, openings: [source] });
    const { document: copied } = P.duplicateDesignSelection(shaped, new Set([source.id]), () => 'shaped-copy');
    const moved = P.moveDesignOpeningToLevel(copied, 'shaped-copy', 'upper', { wallId: 'upper-wall', offset: 2 });
    const [original, transferred] = D.parseDesign(JSON.stringify(moved)).openings;
    assert.deepEqual(original, shaped.openings[0]);
    assert.deepEqual(transferred, { ...original, id: 'shaped-copy', wallId: 'upper-wall', offset: 2 });
  }
  console.log('Passed: custom Door and Window profiles survive duplication, transfer to a reversed Wall, and JSON reload.');
}
for(const direction of [0,37,90])for(const kind of ['flat','shed','gable'])for(const reverse of [false,true]){
 const angle=direction*Math.PI/180;
 const variant=D.validateDesign({...apertured,nodes:apertured.nodes.map(n=>({...n,x:10+n.x*Math.cos(angle)-n.z*Math.sin(angle),z:5+n.x*Math.sin(angle)+n.z*Math.cos(angle)})),roofs:[{...roof,kind,direction,vertices:reverse?[roof.vertices[0],...roof.vertices.slice(1).reverse()]:roof.vertices}]});
 apertureOwner.update(variant,null);apertureOwner.group.updateMatrixWorld(true);
 for(const opening of [cutout,skylight]){const fp=D.roofOpeningFootprint(variant,opening),center=fp.reduce((sum,p)=>({x:sum.x+p.x/4,z:sum.z+p.z/4}),{x:0,z:0});assert.equal(rayDown(apertureRoof,center.x,center.z).length,0,'Rotated/reversed hosts preserve holes.');}
}
apertureOwner.update(D.removeEntity(apertured,'skylight'),null);assert(!apertureOwner.group.children.some(o=>o.name==='skylight'));apertureOwner.dispose();apertureOwner.dispose();
console.log('Passed: v1-v5 recovery; hosted cutout/skylight fit, overlap, ridge/concavity/bounds rejection; actual roof holes and outward volume, sloped glazing, rotated/reversed hosts, level transforms, atomic cascade/Undo, hidden picking and owned resource disposal.');

}
