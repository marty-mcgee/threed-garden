// Actual geometry, Project settings parser, top-view math and upload route with mocked DB/Blob/auth.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const cache=new Map();
function load(file,overrides={},globals={}){
 file=path.resolve(file);if(!Object.keys(overrides).length&&cache.has(file))return cache.get(file);
 const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{exports,console,URL,Date,File,DataView,Uint8Array,crypto:require('node:crypto').webcrypto,...globals,require(name){if(name in overrides)return overrides[name];if(name.startsWith('.')||name.startsWith('@/')){let target=name.startsWith('@/')?path.resolve('src',name.slice(2)):path.resolve(path.dirname(file),name);if(!path.extname(target))target+='.ts';return load(target);}return require(name);}});
 if(!Object.keys(overrides).length)cache.set(file,exports);return exports;
}
const D=load('src/libraries/services/threed/design/document.ts'),G=load('src/libraries/services/threed/design/geometry.ts');
const doc={...D.newDesign(),nodes:[{id:'a',x:0,z:0},{id:'b',x:4,z:0},{id:'c',x:4,z:3},{id:'d',x:0,z:3}],walls:[{id:'wall',levelId:'ground',start:'a',end:'b',height:3,thickness:.2,elevation:0}],floors:[{id:'floor',levelId:'ground',vertices:['a','b','c','d'],thickness:.2,elevation:0}],roofs:[{id:'roof',levelId:'ground',vertices:['a','b','c','d'],kind:'flat',pitch:0,direction:0,thickness:.2,elevation:3}],openings:[{id:'door',kind:'door',wallId:'wall',width:.8,height:2,sill:0,offset:.5},{id:'window',kind:'window',wallId:'wall',width:1,height:1,sill:1,offset:2}],roofOpenings:[{id:'skylight',roofId:'roof',kind:'skylight',along:2,across:1.5,width:1,length:1}]};
const owner=new G.DesignGeometryCache();D.validateDesign(doc);owner.update(doc,null);
const baseline=[];owner.group.traverse(object=>{if(object.isMesh){assert([...object.geometry.attributes.position.array].every(Number.isFinite));baseline.push({mesh:object,geometry:object.geometry,material:object.material,opacity:object.material.opacity,transparent:object.material.transparent,depthWrite:object.material.depthWrite});}});assert(baseline.length>=3);
owner.update(doc,null,undefined,true,true);for(const entry of baseline){assert.equal(entry.mesh.geometry,entry.geometry);assert.equal(entry.mesh.material,entry.material);assert(entry.material.opacity<=.5);assert.equal(entry.material.transparent,true);assert.equal(entry.material.depthWrite,false);}
owner.update(doc,null,undefined,true,false);for(const entry of baseline){assert.equal(entry.mesh.geometry,entry.geometry);assert.equal(entry.material.opacity,entry.opacity);assert.equal(entry.material.transparent,entry.transparent);assert.equal(entry.material.depthWrite,entry.depthWrite);}owner.dispose();

// Exercise the same retained materials as the Scene and Design preview with a legacy document.
{
  const THREE = require('three');
  const catalogUrl = 'https://fixture.invalid/finish.png';
  const catalogMap = new THREE.Texture();
  let loads = 0;
  class OfflineTextureLoader {
    load(url) {
      assert.equal(url, catalogUrl);
      loads++;
      return catalogMap;
    }
  }
  const { DesignGeometryCache } = load('src/libraries/services/threed/design/geometry.ts', {
    three: { ...THREE, TextureLoader: OfflineTextureLoader },
  });
  const design = D.validateDesign({
    ...doc,
    version: 12,
    floors: [
      ...doc.floors,
      ...['deck', 'patio', 'driveway'].map(surface => ({ ...doc.floors[0], id: surface, surface })),
      ...['deck', 'patio'].map(surface => ({ ...doc.floors[0], id: surface + '-2', surface, elevation: 2 })),
    ],
    walls: [...doc.walls, { ...doc.walls[0], id: 'back', start: 'c', end: 'd' }],
    roofs: [...doc.roofs, { ...doc.roofs[0], id: 'upper', elevation: 6 }],
  });
  const savedDocument = JSON.stringify(design);
  const renderer = new DesignGeometryCache();
  renderer.update(design, null);
  const wall = renderer.group.getObjectByName('wall');
  const roof = renderer.group.getObjectByName('roof');
  const deck = renderer.group.getObjectByName('deck');
  const patio = renderer.group.getObjectByName('patio');
  const surfaces = [wall, roof, deck, patio];
  const originalMaps = surfaces.map(mesh => mesh.material.map);
  const originalGeometries = surfaces.map(mesh => mesh.geometry);
  const hostedWindow = renderer.group.getObjectByName('window');
  const hostedSkylight = renderer.group.getObjectByName('skylight');
  assert.equal(loads, 0, 'Default finishes require no downloaded image.');
  assert.equal(wall.material.color.getHexString(), 'ccd4dd');
  assert.equal(roof.material.color.getHexString(), '927b9f');
  assert.equal(deck.material.color.getHexString(), 'ac7852');
  assert.equal(patio.material.color.getHexString(), 'b4a596');
  for (const [i, secondId] of ['back', 'upper', 'deck-2', 'patio-2'].entries()) {
    assert.equal(renderer.group.getObjectByName(secondId).material.map, originalMaps[i]);
  }
  for (const mesh of surfaces) {
    const tile = mesh.material.map;
    assert(tile?.isDataTexture, mesh.name + ' needs a generated default surface.');
    assert.equal(tile.wrapS, THREE.RepeatWrapping);
    assert.equal(tile.wrapT, THREE.RepeatWrapping);
    const tones = new Set();
    const texels = tile.image.data;
    for (let i = 0; i < texels.length; i += 4) {
      assert.equal(texels[i], texels[i + 1]);
      assert.equal(texels[i], texels[i + 2]);
      assert.equal(texels[i + 3], 255);
      tones.add(texels[i]);
    }
    assert(tones.size > 1, mesh.name + ' texture must contain visible neutral detail.');
    const uv = mesh.geometry.getAttribute('uv' + tile.channel);
    assert.equal(uv.count, mesh.geometry.getAttribute('position').count);
    assert(uv.array.every(Number.isFinite));
  }
  const uniqueTiles = new Set(originalMaps.map(tile => Buffer.from(tile.image.data).toString('base64')));
  assert.equal(uniqueTiles.size, surfaces.length, 'Siding, shingles, planks and pavers each need their own visible pattern.');
  for (const id of ['floor', 'driveway', 'window', 'door', 'skylight']) {
    renderer.group.getObjectByName(id).traverse(part => { if (part.isMesh) assert.equal(part.material.map, null); });
  }
  const disposal = new Map();
  for (const texture of [...originalMaps, catalogMap]) {
    disposal.set(texture, 0);
    texture.addEventListener('dispose', () => disposal.set(texture, disposal.get(texture) + 1));
  }
  function paint(appearance) {
    renderer.update({
      ...design,
      walls: [{ ...design.walls[0], appearance }, design.walls[1]],
      roofs: [{ ...design.roofs[0], appearance }, design.roofs[1]],
      floors: design.floors.map(floor => floor.id === 'deck' || floor.id === 'patio' ? { ...floor, appearance } : floor),
    }, 'wall', undefined, true, true, 50);
  }
  paint({ texture: catalogUrl });
  assert.equal(loads, 1);
  for (const mesh of surfaces) {
    assert.equal(mesh.material.map, catalogMap, 'A user Texture replaces the automatic finish.');
    assert.equal(mesh.material.color.getHexString(), 'ffffff', 'Show the catalog image in its own colors.');
    assert.equal(mesh.material.opacity, .5);
    assert(mesh.geometry.getAttribute('uv'), 'Keep the original uploaded Texture UV channel.');
  }
  const coloredFinish = {
    color: '#694932',
    transparency: 20,
  };
  paint({ ...coloredFinish, texture: catalogUrl });
  paint(coloredFinish);
  for (const [i, mesh] of surfaces.entries()) {
    assert.equal(mesh.material.map, originalMaps[i]);
    assert.equal(mesh.material.color.getHexString(), '694932');
    assert.equal(mesh.material.opacity, .8);
  }
  renderer.update(design, null);
  assert.equal(disposal.get(catalogMap), 1);
  for (const [i, mesh] of surfaces.entries()) {
    assert.equal(mesh.geometry, originalGeometries[i]);
    assert.equal(mesh.material.map, originalMaps[i]);
    assert.equal(disposal.get(originalMaps[i]), 0);
  }
  assert.equal(renderer.group.getObjectByName('window'), hostedWindow);
  assert.equal(renderer.group.getObjectByName('skylight'), hostedSkylight);
  assert.equal(JSON.stringify(design), savedDocument, 'Default rendering leaves the saved document intact.');

  const rotated = D.validateDesign({
    ...doc,
    version: 12,
    nodes: doc.nodes.map(point => ({ ...point, x: -point.z, z: point.x })),
    floors: design.floors,
    walls: [{ ...doc.walls[0], endHeight: 4 }],
    roofs: [{ ...doc.roofs[0], kind: 'gable', pitch: 6, direction: 90 }],
    roofOpenings: [{ ...doc.roofOpenings[0], across: .25 }],
  });
  renderer.update(rotated, null);
  for (const mesh of surfaces) {
    const { position, normal } = mesh.geometry.attributes;
    const uv = mesh.geometry.getAttribute('uv' + mesh.material.map.channel);
    let inspected = 0;
    for (let i = 0; i < position.count; i += 3) {
      const facade = mesh === wall ? Math.abs(normal.getX(i)) > .999 : normal.getY(i) > .8;
      if (!facade) continue;
      for (const j of [i + 1, i + 2]) {
        const dz = position.getZ(j) - position.getZ(i);
        const dy = position.getY(j) - position.getY(i);
        const dx = position.getX(j) - position.getX(i);
        assert(Math.abs(uv.getX(j) - uv.getX(i) - dz) < 1e-5, 'Courses follow the rotated object.');
        const expectedAcross = mesh === wall ? dy : mesh === roof ? Math.sign(dy) * Math.hypot(dx, dy) : -dx;
        assert(Math.abs(uv.getY(j) - uv.getY(i) - expectedAcross) < 1e-5, 'The default texture follows metres across the surface.');
      }
      inspected++;
    }
    assert(inspected > 0, 'Expected visible surface triangles on the rotated ' + mesh.name);
  }
  renderer.update({ ...rotated, floors: rotated.floors.filter(floor => floor.surface !== 'deck') }, null);
  assert.equal(disposal.get(deck.material.map), 1, 'Removing every Deck releases the shared plank tile.');
  assert.equal(disposal.get(patio.material.map), 0, 'The remaining Patios retain their paving tile.');
  renderer.dispose();
  for (const count of disposal.values()) assert.equal(count, 1, 'Each owned texture is disposed exactly once.');
  const collision = new DesignGeometryCache('collision');
  collision.update(rotated, null);
  for (const id of ['wall', 'roof', 'deck', 'patio']) {
    const mesh = collision.group.getObjectByName(id);
    assert.equal(mesh.material.map, null);
    assert.equal(mesh.geometry.getAttribute('uv1'), undefined, 'Collider geometry needs no surface mapping.');
  }
  collision.dispose();
  console.log('PASS: offline Wall, Roof, Deck and Patio finishes, metre-scale mapping on rotated/sloped surfaces, shared neutral tiles, appearance overrides, reset and disposal.');
}

const P=load('src/libraries/services/threed/models/model-plan-image.ts');const near=(a,b)=>assert(Math.abs(a-b)<1e-6);
let image=P.modelPlanImage('instance','https://fixture.invalid/top.png',{center:[1,0,2],halfExtents:[2,1,3]},[10,0,20],[0,0,0]);near(image.corners[0].x,9);near(image.corners[0].z,19);near(image.corners[1].x,13);near(image.corners[2].z,25);
image=P.modelPlanImage('instance','https://fixture.invalid/top.png',{center:[0,0,0],halfExtents:[2,1,3]},[10,0,20],[0,Math.PI/2,0]);near(image.corners[0].x,7);near(image.corners[0].z,22);
for (const url of [undefined, null, '', 'javascript:bad']) {
  const footprint = P.modelPlanImage('field', url, { center: [1, 0, 2], halfExtents: [2, 1, 3] }, [10, 0, 20], [0, 0, 0], 'Soccer Field');
  assert(footprint, 'A visible Model with measured bounds must not disappear when its optional Top View image is absent');
  assert.equal(footprint.url, null, 'Absent or unsafe images use a footprint without issuing an image request');
  assert.equal(footprint.name, 'Soccer Field');
  near(footprint.corners[0].x, 9);
  near(footprint.corners[2].z, 25);
}
assert.equal(P.modelPlanImage('invalid', null, { center: [NaN, 0, 0], halfExtents: [1, 1, 1] }, [0, 0, 0], [0, 0, 0]), null);
const edgeOn = P.modelPlanImage('rotated', 'https://fixture.invalid/top.png', { center: [0, 0, 0], halfExtents: [2, 1, 3] }, [10, 0, 20], [Math.PI / 2, 0, 0]);
assert.equal(edgeOn.url, null);
near(edgeOn.corners[1].x - edgeOn.corners[0].x, 4);
near(edgeOn.corners[2].z - edgeOn.corners[0].z, 2);
const generatedPng = 'data:image/png;base64,aGVsbG8=';
const generatedBounds = { center: [0, 0, 0], halfExtents: [2, .1, 1] };
assert.equal(P.modelPlanImage('generated', null, generatedBounds, [0, 0, 0], [0, 0, 0], 'Field', generatedPng).url, generatedPng);
assert.equal(P.modelPlanImage('saved', 'https://fixture.invalid/saved.png', generatedBounds, [0, 0, 0], [0, 0, 0], 'Field', generatedPng).url, 'https://fixture.invalid/saved.png');
assert.equal(P.modelPlanImage('unsafe', null, generatedBounds, [0, 0, 0], [0, 0, 0], 'Field', 'data:image/svg+xml,bad').url, null);

// Execute the actual Scene report effect: optional images must not gate bounds,
// while layer suspension, transform changes and unmount retain their cleanup.
const sceneAst = ts.createSourceFile('scene.tsx', fs.readFileSync('src/components/map/ThreeDScene.tsx', 'utf8'), ts.ScriptTarget.Latest, true);
let reportEffect, removalEffect;
function findReport(node) {
  if (ts.isCallExpression(node) && node.expression.getText(sceneAst) === 'useEffect'
    && node.arguments[0]?.getText(sceneAst).includes('onModelPlanImage(projectId')) reportEffect = node.getText(sceneAst);
  if (ts.isCallExpression(node) && node.expression.getText(sceneAst) === 'useEffect'
    && node.arguments[0]?.getText(sceneAst).includes('onModelPlanImage?.(projectId')) removalEffect = node.getText(sceneAst);
  ts.forEachChild(node, findReport);
}
findReport(sceneAst);
assert(reportEffect);
const reports = [];
const scope = {
  projectId: 15,
  marker: { id: 'models-field', name: 'Soccer Field', data: { imageTopViewUrl: null } },
  collisionBounds: { center: [0, 0, 0], halfExtents: [30, .1, 20] },
  modelPlanCapture: null,
  position: [10, 0, 20],
  rotation: [0, 0, 0],
  isLayerEnabled: true,
  modelPlanImage: P.modelPlanImage,
  onModelPlanImage: (...args) => reports.push(args),
  useEffect: callback => { scope.cleanup = callback(); },
};
vm.createContext(scope);
const report = (effect = reportEffect) => vm.runInContext(ts.transpileModule(effect, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, scope);
report();
assert.equal(reports.at(-1)[0], 15);
assert.equal(reports.at(-1)[2].id, 'models-field');
assert.equal(reports.at(-1)[2].name, 'Soccer Field');
assert.equal(scope.cleanup, undefined);
report(removalEffect);
const unmount = scope.cleanup;
scope.modelPlanCapture = { bounds: generatedBounds, url: generatedPng };
report();
assert.equal(reports.at(-1)[2].url, generatedPng, 'The actual Model body forwards its generated capture through the existing Project callback');
scope.modelPlanCapture = null;
scope.position = [25, 0, 20];
report();
near(reports.at(-1)[2].corners[0].x, -5);
scope.isLayerEnabled = false;
report();
assert.equal(reports.at(-1)[2], null);
scope.isLayerEnabled = true;
scope.collisionBounds = null;
const count = reports.length;
report();
assert.equal(reports.length, count, "Pending bounds preserve the last report");
unmount();
assert.equal(reports.at(-1)[2], null);
const assets=load('src/libraries/services/threed/models/model-snapshot-assets.ts');assert.equal(assets.refreshModelMarkerData({imageTopViewUrl:'https://stale.invalid'},15,{imageTopViewUrl:'https://current.invalid'}).imageTopViewUrl,'https://current.invalid');assert.equal(assets.refreshModelMarkerData({imageTopViewUrl:'https://stale.invalid'},15,undefined).imageTopViewUrl,null);
let authorized=true,owned=true,fail=false,uploads=0,deletes=0,inserts=[];
const json=(body,options={})=>({status:options.status??200,body});
const query=()=>{const q={from(){return q;},where(){return q;},limit(){return q;},for(){return q;},then(resolve){return Promise.resolve(owned?[{id:15}]:[]).then(resolve);}};return q;};
const db={select:query,transaction:fn=>fn({select:query,update:()=>({set:()=>({where:async()=>{}})}),insert:()=>({values(value){return {returning:async()=>{if(fail)throw Error('mock failed');inserts.push(value);return[{id:30,...value}];}};}})})};
const route=load('src/app/api/threed/models/[id]/top-view-image/route.ts',{'next/server':{NextResponse:{json}},'@/libraries/auth':{auth:async()=>authorized?{user:{id:'owner'}}:null},'@/libraries/db/client':{db},'@/libraries/schema/threed':{threedModels:{id:'id',userId:'owner'},threedModelFiles:{}},'drizzle-orm':{and:(...v)=>v,eq:(...v)=>v},'@vercel/blob':{put:async()=>{uploads++;return{url:'https://fixture.invalid/top.png'};},del:async()=>{deletes++;}},'@/libraries/db/sequence':{ensureTableSequence:async()=>{}}});
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');

// Execute the actual PATCH attachment-selection boundary, including its owner/Model/role predicates.
const modelRouteFile='src/app/api/threed/models/route.ts';
const modelAst=ts.createSourceFile(modelRouteFile,fs.readFileSync(modelRouteFile,'utf8'),ts.ScriptTarget.Latest,true);
let imageBoundary;
function findBoundary(node){if(ts.isIfStatement(node)&&node.expression.getText(modelAst).includes("hasOwnProperty.call(updates, 'imageTopViewUrl')"))imageBoundary=node.getText(modelAst);ts.forEachChild(node,findBoundary);}findBoundary(modelAst);assert(imageBoundary);
let attached={modelId:15,userId:'owner',filePath:'https://fixture.invalid/top.png',fileType:'top-view'};
const boundaryDb={select(){let predicate;return{from(){return this;},where(next){predicate=next;return this;},async limit(){return predicate(attached)?[{id:30}]:[];}};}};
const selectImage=vm.runInNewContext(ts.transpileModule('(async (updates) => {'+imageBoundary+'; return {status:200,body:{updates}};})',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,{db:boundaryDb,parsedId:15,userId:'owner',NextResponse:{json},threedModelFiles:{modelId:'modelId',userId:'userId',filePath:'filePath',fileType:'fileType'},eq:(key,value)=>row=>row[key]===value,and:(...predicates)=>row=>predicates.every(predicate=>predicate(row))});

async function upload(file=new File([png],'top.png',{type:'image/png'}),id='15'){return route.POST({formData:async()=>({get:()=>file})},{params:Promise.resolve({id})});}
(async()=>{assert.equal((await selectImage({imageTopViewUrl:attached.filePath})).status,200);for(const changes of [{modelId:16},{userId:'another'},{fileType:'texture'}]){const previous={...attached};Object.assign(attached,changes);assert.equal((await selectImage({imageTopViewUrl:attached.filePath})).status,400);attached=previous;}assert.equal((await selectImage({imageTopViewUrl:'javascript:bad'})).status,400);assert.equal((await selectImage({imageTopViewUrl:''})).body.updates.imageTopViewUrl,null);authorized=false;assert.equal((await upload()).status,401);authorized=true;owned=false;assert.equal((await upload()).status,404);owned=true;assert.equal((await upload(undefined,'0')).status,400);assert.equal((await upload(new File(['bad'],'bad.png',{type:'image/png'}))).status,400);assert.equal((await upload(new File([png],'top.jpg',{type:'image/jpeg'}))).status,400);assert.equal(uploads,0);const oversized=Buffer.from(png);oversized.writeUInt32BE(99999,16);assert.equal((await upload(new File([oversized],'top.png',{type:'image/png'}))).status,400);assert.equal((await upload()).status,200);assert.equal(inserts[0].modelId,15);assert.equal(inserts[0].userId,'owner');assert.equal(inserts[0].fileType,'top-view');assert.equal(inserts[0].filePath,'https://fixture.invalid/top.png');fail=true;assert.equal((await upload()).status,500);assert.equal(deletes,1);assert.equal(inserts.length,1);console.log('PASS: retained/restored Design materials and geometry, calibrated affine Model bounds/current asset authority, bounded authenticated top-view File upload and failed-upload cleanup. Mocked DB/Blob only.');})().catch(error=>{console.error(error);process.exitCode=1;});

