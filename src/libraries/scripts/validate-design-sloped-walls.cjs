// Actual document/geometry/history boundaries; no database, browser or server.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const THREE = require('three');
const previous = require.extensions['.ts'];
require.extensions['.ts'] = (module, file) => {
  assert(file.includes(`${path.sep}design${path.sep}`) || file.endsWith('scene-units.ts'));
  module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, file);
};
const D = require('../services/threed/design/document.ts');
const G = require('../services/threed/design/geometry.ts');
const H = require('../services/threed/design/history.ts');
const A = require('../services/threed/design/project-architecture.ts');
const I = require('../services/threed/design/asset-inventory.ts');
const O = require('../services/threed/design/object-properties.ts');
const { wallElevationDirection } = require('../services/threed/design/wall-elevation-direction.ts');
if (previous) require.extensions['.ts'] = previous; else delete require.extensions['.ts'];
const near = (a,b) => assert(Math.abs(a-b)<1e-5, `${a} != ${b}`);
const base = D.validateDesign({...D.newDesign(), nodes:[{id:'a',x:0,z:0},{id:'b',x:4,z:0}], walls:[{id:'wall',levelId:'ground',start:'a',end:'b',height:3,thickness:.2,elevation:0}]});
assert.equal(base.version,5); assert.equal(base.walls[0].endHeight,undefined);
const slope = (start,end) => D.validateDesign({...base,version:6,walls:[{...base.walls[0],height:start,endHeight:end}]});
assert.throws(()=>D.validateDesign({...base,walls:[{...base.walls[0],endHeight:4}]}));
for(const [a,b] of [[-1,3],[3,-1],[0,0],[31,3],[3,Infinity]]) assert.throws(()=>slope(a,b));
function volume(geometry) {
  const p=geometry.getAttribute('position'); let v=0;
  for(let i=0;i<p.count;i+=3){const a=new THREE.Vector3().fromBufferAttribute(p,i), b=new THREE.Vector3().fromBufferAttribute(p,i+1), c=new THREE.Vector3().fromBufferAttribute(p,i+2); v+=a.dot(b.cross(c))/6;}
  return v;
}
function hit(geometry,x,y,z,dx,dy,dz) {
  const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}); const mesh=new THREE.Mesh(geometry,material); mesh.updateMatrixWorld();
  const hits=new THREE.Raycaster(new THREE.Vector3(x,y,z),new THREE.Vector3(dx,dy,dz)).intersectObject(mesh); material.dispose(); return hits;
}
for(const [start,end] of [[0,4],[4,0],[2,4],[4,2],[3,3]]) {
  const doc=slope(start,end), geometry=G.wallGeometry(doc,doc.walls[0]);
  near(volume(geometry),4*.2*(start+end)/2);
  for(const x of [.1,1,2,3,3.9]) near(hit(geometry,x,10,0,0,-1,0)[0].point.y,D.wallHeightAt(doc.walls[0],x,4));
  for(const value of geometry.getAttribute('normal').array) assert(Number.isFinite(value));
  geometry.dispose();
}
{
  const outline = [[0, 0], [4, 0], [4, 1], [1, 1], [1, 4], [0, 4]].map(([x, z]) => ({ x, z }));
  const nodes = outline.map((point, i) => ({ id: 'p' + i, ...point }));
  const floor = { id: 'deck', levelId: 'ground', vertices: nodes.map(p => p.id), thickness: .1, elevation: 0, surface: 'deck' };
  for (const postHeight of [0, .6, 1.2]) {
    const doc = D.validateDesign({ ...base, version: 18, stairs: [], nodes, walls: [], floors: [{ ...floor, postHeight }] });
    assert.deepEqual(D.validateDesign(JSON.parse(JSON.stringify(doc))), doc);
    let seq = 0;
    assert.equal(O.duplicateDesignSelection(doc, new Set(['deck']), () => 'copy' + ++seq).document.floors[1].postHeight, postHeight);
    assert.throws(() => D.validateDesign({ ...doc, version: 17 }));
    const geometry = G.deckGeometry(outline, .1, -.1, postHeight);
    near(geometry.boundingBox.min.y, -.1 - postHeight);
    geometry.dispose();
  }
  for (const bottom of [0, 1.0, 2.4]) {
    const deck = G.deckGeometry(outline, .1, bottom);
    deck.computeBoundingBox();
    near(deck.boundingBox.min.y, bottom - 36 * D.INCH);
    near(deck.boundingBox.max.y, bottom + .1);
    if (bottom > 0) {
      const inset = 6 * D.INCH;
      assert(hit(deck, inset, bottom - .3, -1, 0, 0, 1).length, 'Support under the return');
      assert.equal(hit(deck, 2, bottom - .3, 2, 0, 0, 1).length, 0, 'Concave cutaway stays clear');
      assert.equal(hit(deck, .6, bottom - .3, -1, 0, 0, 1).length, 0, 'Clear space between posts');
    }
    deck.dispose();
  }
}
for (const rise of [0, 2, -2]) {
  const railing = { rise, postWidth: .05, postSpacing: 1 };
  const document = D.validateDesign({ ...base, version: 17, stairs: [], walls: [{ ...base.walls[0], railing }] });
  const saved = D.validateDesign(JSON.parse(JSON.stringify(document)));
  assert.deepEqual(saved.walls[0].railing, railing);
  let sequence = 0;
  const copy = O.duplicateDesignSelection(saved, new Set(['wall']), () => 'rail-copy-' + ++sequence);
  assert.deepEqual(copy.document.walls[1].railing, railing);
  assert.notEqual(copy.document.walls[1].start, saved.walls[0].start);
  assert.throws(() => D.validateDesign({ ...saved, version: 16 }));
  const geometry = G.wallGeometry(saved, saved.walls[0]);
  assert(hit(geometry, 2, 1.5 + rise / 2, -1, 0, 0, 1).length, 'Vertical support at midspan');
  assert.equal(hit(geometry, 2.5, 1.5 + rise / 2, -1, 0, 0, 1).length, 0, 'Clear gap between supports');
  assert(hit(geometry, 2.5, 3 + rise * 2.5 / 4, -1, 0, 0, 1).length, 'Continuous top rail');
  geometry.dispose();
}
const doc=slope(2,4), opened=D.validateDesign({...doc,openings:[{id:'door',wallId:'wall',kind:'door',offset:1,width:1,height:2,sill:0}]});
const geometry=G.wallGeometry(opened,opened.walls[0]);
near(volume(geometry),2.4-.4);
assert.equal(hit(geometry,1.5,1,-1,0,0,1).length,0,'Real aperture, no hidden wall.');
assert(hit(geometry,1.5,2.5,-1,0,0,1).length);
assert.throws(()=>D.validateDesign({...opened,walls:[{...opened.walls[0],height:0}]}),/taller/);
geometry.dispose();
for(const field of ['flipX','flipZ']) { const flipped=O.editObject(opened,'wall',{field}); near(flipped.walls[0].height,2);near(flipped.walls[0].endHeight,4);const g=G.wallGeometry(flipped,flipped.walls[0]);near(volume(g),2);g.dispose(); }
const rotated=O.editObject(opened,'wall',{field:'rotation',value:37}); const rg=G.wallGeometry(rotated,rotated.walls[0]);near(volume(rg),2);rg.dispose();

{
  const pose = (eye, target) => ({
    cameraPosition: new THREE.Vector3(...eye),
    cameraTarget: new THREE.Vector3(...target),
  });
  const front = pose([2, 1, 6], [2, 1, 0]);
  const back = pose([2, 1, -6], [2, 1, 0]);
  const reversed = O.editObject(doc, 'wall', { field: 'flipX' });
  const depthAligned = O.editObject(doc, 'wall', { field: 'rotation', value: 270 });
  const direction = (design, camera, metresPerSceneUnit) =>
    wallElevationDirection(design, design.walls[0], camera, metresPerSceneUnit);

  assert.equal(direction(reversed, front), -1, 'Wall start is on the right.');
  assert.equal(direction(reversed, back), 1, 'Viewing the opposite face reverses screen direction.');
  assert.equal(direction(reversed), -1, 'The 2D plan places this Wall start on the right.');
  assert.equal(direction(depthAligned), -1, 'Use plan Z order for a Wall parallel to Z.');
  assert.equal(direction(depthAligned, front), -1, 'An edge-on view has no horizontal span.');
  assert.equal(direction(reversed, pose([-6, 3, 0], [2, 2, 2])), -1, 'Eye in the Wall plane sees only its edge.');
  assert.equal(direction(reversed, pose([2, 1, -6], [2, 1, -9])), -1, 'Wall is behind the camera.');
  assert.equal(direction(reversed, pose([2, 6, 0], [2, 0, 0])), -1, 'Top-down without azimuth.');
  assert.equal(direction(reversed, pose([2, 1, 0], [2, 1, 0])), -1, 'Missing view direction.');

  // At an oblique angle, perspective and the elevation of the baseline can change
  // which endpoint appears on the left even with the camera held still.
  const offAxis = D.validateDesign({
    ...doc,
    nodes: [
      {
        id: 'a',
        x: -2,
        z: .5,
      },
      {
        id: 'b',
        x: -2.5,
        z: -1,
      },
    ],
    levels: [{
      ...doc.levels[0],
      elevation: 1.25,
    }],
    walls: [{
      ...doc.walls[0],
      elevation: .75,
    }],
  });
  const above = pose([0, 8, 8], [0, 0, 0]);
  assert.equal(direction(offAxis, above, .5), 1);
  assert.equal(direction(offAxis, above, 1), -1);

  for (const design of [doc, rotated, reversed, offAxis]) {
    for (const camera of [front, back, above]) {
      const viewer = new THREE.PerspectiveCamera(50, 1.7, .1, 5000);
      viewer.position.copy(camera.cameraPosition);
      viewer.lookAt(camera.cameraTarget);
      viewer.updateMatrixWorld();
      const wall = design.walls[0];
      const { start, end } = D.wallFrame(design, wall);
      const baseline = D.entityElevation(design, wall);
      const project = point => new THREE.Vector3(point.x, baseline, point.z).multiplyScalar(2).project(viewer).x;
      assert.equal(direction(design, camera, .5), Math.sign(project(end) - project(start)));
    }
  }
  console.log('PASS: Wall elevations follow the Scene camera, including reversed, rotated, elevated and off-center Walls, with plan fallback.');
}

{
  const inch = D.INCH;
  const raised = D.validateDesign({
    ...base,
    version: 6,
    levels: [{
      ...base.levels[0],
      elevation: 96 * inch,
    }],
    nodes: [
      base.nodes[0],
      {
        ...base.nodes[1],
        x: 168 * inch,
      },
    ],
    walls: [{
      ...base.walls[0],
      height: 0,
      endHeight: 84 * inch,
      thickness: 6 * inch,
      elevation: 12 * inch,
    }],
    openings: [{
      id: 'window',
      wallId: 'wall',
      kind: 'window',
      offset: 134 * inch,
      width: 32 * inch,
      height: 39 * inch,
      sill: 4 * inch,
    }],
  });
  const directions = [
    raised,
    O.editObject(raised, 'wall', { field: 'flipX' }),
    O.editObject(raised, 'wall', { field: 'rotation', value: 37 }),
  ];
  for (const design of directions) {
    const wall = design.walls[0];
    const opening = design.openings[0];
    const start = design.nodes.find((node) => node.id === wall.start);
    const end = design.nodes.find((node) => node.id === wall.end);
    const frame = D.wallFrame(design, wall);
    const elevation = D.entityElevation(design, wall);
    near(elevation, 108 * inch);
    const face = D.wallOpeningFace(opening);
    near(face[0].x, 134 * inch);
    near(face[0].z, 4 * inch);
    near(face[2].z, 43 * inch);

    const cache = new G.DesignGeometryCache();
    cache.update(design, opening.id);
    cache.group.updateMatrixWorld(true);
    const window = cache.group.getObjectByName(opening.id);
    const bounds = new THREE.Box3().setFromObject(window);
    const jambFraction = 134 / 168;
    near(window.position.x, start.x + (end.x - start.x) * jambFraction);
    near(window.position.z, start.z + (end.z - start.z) * jambFraction);
    near(bounds.min.y, elevation + 4 * inch);
    near(bounds.max.y, elevation + 43 * inch);

    const solid = cache.group.getObjectByName(wall.id).geometry;
    const mid = frame.point(opening.offset + opening.width / 2);
    const acrossWall = (height) => hit(solid, mid.x + frame.dz, height, mid.z - frame.dx, -frame.dz, 0, frame.dx);
    assert.equal(acrossWall(elevation + 23 * inch).length, 0, 'The aperture is above the sill measured from the Wall base.');
    assert(acrossWall(elevation + 2 * inch).length, 'The Wall remains solid below the sill.');
    assert(acrossWall(elevation + 45 * inch).length, 'The Wall remains solid above the Window.');
    cache.dispose();
  }
  console.log('PASS: sloped Wall Window offsets follow the Wall start and sills rise from the elevated Wall base through mirroring and rotation.');
}

{
  // The top-left bounding-box corner sits above this Wall, but every actual vertex fits.
  // The notch also splits the right sliding panel into two disconnected pieces.
  const outline = [
    { x: 0, z: 0 },
    { x: 1, z: 0 },
    { x: 1, z: .32 },
    { x: .42, z: .32 },
    { x: .42, z: .54 },
    { x: 1, z: .54 },
    { x: 1, z: 1 },
    { x: 0, z: .63 },
  ];
  const design = slope(.45, 4.45);
  const opening = {
    id: 'custom',
    wallId: 'wall',
    kind: 'window',
    offset: .75,
    width: 2,
    sill: .15,
    height: 1.5,
    outline,
  };
  const cache = new G.DesignGeometryCache();
  const install = changes => {
    cache.update(D.validateDesign({
      ...design,
      version: changes.framePosition ? 21 : 16,
      stairs: [],
      openings: [{ ...opening, ...changes }],
    }), null);
    cache.group.updateMatrixWorld(true);
    return cache.group.getObjectByName('custom');
  };
  const window = install({ appearance: { color: '#547268' } });
  const wall = cache.group.getObjectByName('wall').geometry;
  const notch = { x: 1.65, y: .64 };
  const wallHits = (x, y) => hit(wall, opening.offset + x, opening.sill + y, -1, 0, 0, 1);
  const faceHits = (mesh, x, y) => hit(mesh.geometry, x, y, -1, 0, 0, 1);
  near(volume(wall), (4 * (.45 + 4.45) / 2 - D.signedArea(outline) * opening.width * opening.height) * .2);
  assert.equal(wallHits(1.65, .2).length, 0);
  assert.equal(wallHits(1.65, 1.1).length, 0);
  assert(wallHits(notch.x, notch.y).length, 'Wall material fills the concave notch.');
  const frame = window.getObjectByName('frame');
  const pane = window.getObjectByName('glazing');
  assert(!pane.material.vertexColors, 'Explicit opening paint overrides the default pane tint');
  assert(faceHits(frame, 1.65, .32 * opening.height - .02).length, 'Frame follows the notch.');
  assert(faceHits(pane, 1.65, 1.1).length);
  assert.equal(faceHits(pane, notch.x, notch.y).length, 0);
  assert.equal(faceHits(frame, notch.x, notch.y).length, 0);
  for (const child of window.children) {
    assert.equal(child.userData.designEntityId, opening.id);
    assert.equal(child.material.color.getHexString(), '547268');
  }
  let disposals = 0;
  pane.geometry.addEventListener('dispose', () => disposals++);
  const defaultPane = install({}).getObjectByName('glazing');
  assert(defaultPane.material.vertexColors && defaultPane.geometry.hasAttribute('color'));
  assert.equal(faceHits(defaultPane, notch.x, notch.y).length, 0);
  const customPane = install({ appearance: { transparency: 80 } }).getObjectByName('glazing');
  assert(!customPane.material.vertexColors && Math.abs(customPane.material.opacity - .2) < 1e-6);
  const door = {
    kind: 'door',
    sill: 0,
    outline: [...outline].reverse(),
  };
  for (const shape of [{}, door]) {
    for (const framePosition of ['inset', 'flush', 'outset']) {
      const group = install({
        ...shape,
        framePosition,
      });
      const rim = group.getObjectByName('frame').geometry;
      rim.computeBoundingBox();
      const expected = framePosition === 'inset' ? .128 : framePosition === 'flush' ? .2 : .2 + D.INCH;
      near(rim.boundingBox.max.z, expected / 2);
      near(rim.boundingBox.min.z, -expected / 2);
    }
  }
  const closed = install({ ...door, operation: 'outward', isOpen: false });
  assert.equal(disposals, 1);
  assert.equal(faceHits(closed.getObjectByName('leaf'), notch.x, notch.y).length, 0);
  for (const operation of ['inward', 'outward']) {
    for (const hingeSide of ['start', 'end']) {
      const group = install({ ...door, operation, hingeSide, isOpen: true });
      const leaf = group.getObjectByName('leaf');
      const bounds = new THREE.Box3().setFromObject(leaf);
      near(bounds.max.x - bounds.min.x, .035);
      const hinge = D.hingedDoorSwing({ ...opening, operation, hingeSide }, 2 * D.INCH);
      near((bounds.min.x + bounds.max.x) / 2, opening.offset + hinge.hingeX);
      assert(operation === 'outward' ? bounds.max.z > 1.8 : bounds.min.z < -1.8);
    }
  }
  for (const operation of ['slidingGlass', 'slidingWood', 'garage']) {
    const closedPanels = install({ ...door, operation, isOpen: false }).children.filter(m => m.name.startsWith('panel-'));
    assert.equal(closedPanels.length, operation === 'garage' ? 4 : 2);
    assert(closedPanels.some(m => faceHits(m, 1.65, .2).length));
    assert(closedPanels.some(m => faceHits(m, 1.65, 1.1).length));
    assert(closedPanels.every(m => !faceHits(m, notch.x, notch.y).length));
    const before = closedPanels.map(m => new THREE.Box3().setFromObject(m));
    const after = install({ ...door, operation, isOpen: true }).children.filter(m => m.name.startsWith('panel-')).map(m => new THREE.Box3().setFromObject(m));
    if (operation === 'garage') {
      assert(after.every(box => box.min.y > 1.3 && box.max.y - box.min.y < .05));
      assert(after[3].min.z < -1.3);
    } else {
      near(before[0].min.x, after[0].min.x);
      near(after[1].min.x, after[0].min.x);
    }
  }
  cache.dispose();
  console.log('PASS: custom concave Windows and Doors carve sloped Walls and retain frames, glass, door operations, appearance and resource disposal.');
}

const joined=D.validateDesign({...doc,nodes:[...doc.nodes,{id:'c',x:4,z:3}],walls:[...doc.walls,{...base.walls[0],id:'neighbor',start:'b',end:'c'}]});
const owner=new G.DesignGeometryCache();owner.update(joined,null);
const mesh=owner.group.children.find(o=>o.name==='wall'), other=owner.group.children.find(o=>o.name==='neighbor'), old=mesh.geometry, unchanged=other.geometry;
let disposed=0; old.addEventListener('dispose',()=>disposed++);
owner.update(joined,'wall'); assert.equal(mesh.geometry,old);
const edited=D.validateDesign({...joined,walls:joined.walls.map(w=>w.id==='wall'?{...w,endHeight:5}:w)});
owner.update(edited,null); assert.equal(owner.group.children.find(o=>o.name==='wall'),mesh);assert.equal(disposed,1);assert.equal(other.geometry,unchanged);
assert(I.architectureAssets(edited).find(a=>a.id==='wall').dimensions.includes(' to '));
for(let i=0;i<12;i++){const next=D.validateDesign({...edited,walls:edited.walls.map(w=>w.id==='wall'?{...w,endHeight:4+i/10}:w)});owner.update(next,null);assert.equal(other.geometry,unchanged);assert.equal(owner.group.children.length,2);}
owner.update(D.removeEntity(edited,'wall'),null);assert(!owner.group.children.includes(mesh));owner.dispose();
let draft=A.projectArchitectureDraft({version:1,document:base}); assert(!A.architectureIsDirty(draft));
draft={...draft,history:H.commitDesign(draft.history,doc)};assert(A.architectureIsDirty(draft));
assert.deepEqual(H.undoDesign(draft.history).present,base); assert.deepEqual(H.redoDesign(H.undoDesign(draft.history)).present,doc);
const payload=JSON.parse(JSON.stringify({version:1,document:doc}));
const loaded=A.projectArchitectureDraft(A.parseProjectArchitecture(payload));assert(!A.architectureIsDirty(loaded));assert.deepEqual(loaded.history.present,doc);
assert(!A.architectureIsDirty(A.acknowledgeArchitecture(draft,payload)));
const pending={...draft,history:H.commitDesign(draft.history,slope(2,5))};assert(A.architectureIsDirty(A.acknowledgeArchitecture(pending,payload)));
assert.deepEqual(A.projectArchitectureDraft().history.present.walls,[]);
let seq=0;const merged=A.importProjectArchitecture(base,doc,'merge',()=>`fresh-${++seq}`);assert.equal(merged.version,6);assert.equal(merged.walls.length,2);assert.equal(merged.walls[1].endHeight,4);assert.notEqual(merged.walls[1].id,'wall');
console.log('PASS: v5/v6 validation, zero/increasing/decreasing tops, volumes/apertures, transforms, miter resource retention/disposal, Assets, undo, fresh IDs and clean/dirty mocked hydration.');
