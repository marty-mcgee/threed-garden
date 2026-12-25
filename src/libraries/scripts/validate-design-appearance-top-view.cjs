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
const baseline = [];
owner.group.traverse(mesh => {
  if (!mesh.isMesh) return;
  assert([...mesh.geometry.attributes.position.array].every(Number.isFinite));
  for (const material of [mesh.material].flat()) {
    baseline.push({
      mesh,
      geometry: mesh.geometry,
      materials: mesh.material,
      material,
      opacity: material.opacity,
      transparent: material.transparent,
      depthWrite: material.depthWrite,
    });
  }
});
assert(baseline.length >= 3);
owner.update(doc,null,undefined,true,true);for(const entry of baseline){assert.equal(entry.mesh.geometry,entry.geometry);assert.equal(entry.mesh.material,entry.materials);assert(entry.material.opacity<=.5);assert.equal(entry.material.transparent,true);assert.equal(entry.material.depthWrite,false);}
owner.update(doc,null,undefined,true,false);for(const entry of baseline){assert.equal(entry.mesh.geometry,entry.geometry);assert.equal(entry.material.opacity,entry.opacity);assert.equal(entry.material.transparent,entry.transparent);assert.equal(entry.material.depthWrite,entry.depthWrite);}owner.dispose();

// Exercise the same retained materials as the Scene and Design preview with a legacy document.
{
  const THREE = require('three');
  const catalogUrl = 'https://fixture.invalid/finish.png';
  let catalogMap = new THREE.Texture();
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
  // Compare the catalog texture at matching exterior points on the original
  // rectangular extrusions and the continuous rendered wall.
  for (const angle of [0, Math.PI / 2, .37]) {
    const fixture = {
      ...doc,
      nodes: doc.nodes.map(p => ({
        ...p,
        x: p.x * Math.cos(angle) - p.z * Math.sin(angle),
        z: p.x * Math.sin(angle) + p.z * Math.cos(angle),
      })),
    };
    const meshes = [false, true].map(render => new THREE.Mesh(G.wallGeometry(fixture, fixture.walls[0], render)));
    for (const x of [1.7, 2.3, 3.5]) for (const y of [.4, 2.4]) {
      const normal = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
      const origin = new THREE.Vector3(x * Math.cos(angle), y, x * Math.sin(angle)).add(normal);
      const ray = new THREE.Raycaster(origin, normal.negate());
      const [original, current] = meshes.map(mesh => ray.intersectObject(mesh)[0].uv);
      assert(original.distanceTo(current) < 1e-5, 'Catalog coordinates stay aligned across rectangular wall bands.');
    }
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
  const exterior = new DesignGeometryCache();
  const view = {
    masonryLevelId: 'ground',
  };
  const applyExterior = (settings, levels) => exterior.update(design, null, levels, true, false, 50, settings);
  applyExterior(view);
  const base = exterior.group.getObjectByName('floor');
  const slab = exterior.group.getObjectByName('patio');
  const timber = exterior.group.getObjectByName('deck');
  const painted = exterior.group.getObjectByName('wall');
  assert.equal(painted.material.map.name, 'Foundation stone');
  assert.equal(painted.material.color.getHexString(), 'ccd4dd');
  const authored = [base, slab, timber].map(mesh => mesh.geometry);
  assert.equal(slab.material.map.name, 'Paving stones');
  for (const mesh of [base, slab, timber]) {
    const floor = design.floors.find(item => item.id === mesh.name);
    const posts = floor.surface === 'deck' ? floor.postHeight ?? D.DEFAULT_DECK_POST_HEIGHT : 0;
    const bottom = D.entityElevation(design, floor) - floor.thickness - posts;
    assert(Math.abs(mesh.geometry.boundingBox.min.y - bottom) < 1e-5);
    assert.equal(mesh.children.length, 0, 'Terrain fills gaps below Architecture.');
  }
  applyExterior(view, ['other']);
  assert.equal(base.visible, false);
  applyExterior({ masonryLevelId: 'other' });
  [base, slab, timber].forEach((mesh, i) => assert.equal(mesh.geometry, authored[i]));
  assert.equal(painted.material.map.name, 'Horizontal siding');
  assert.equal(painted.material.roughnessMap, null);
  assert.equal(slab.children.length, 0);
  exterior.dispose();
  const stacked = new DesignGeometryCache();
  stacked.update({
    ...doc,
    walls: [
      ...doc.walls,
      {
        ...doc.walls[0],
        id: 'gable',
        start: 'b',
        end: 'a',
        elevation: 3,
        endHeight: 1,
      },
    ],
  }, null);
  for (const id of ['wall', 'gable']) {
    const geometry = stacked.group.getObjectByName(id).geometry;
    const { position, normal, uv1 } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i);
      if (normal.getZ(i) < -.999) {
        assert.equal(uv1.getX(i), x, 'Siding stays aligned when the gable direction reverses.');
        assert.equal(uv1.getY(i), y, 'Siding courses continue across elevations.');
      }
      if (id === 'wall' && Math.abs(normal.getX(i)) > .999 && (x === 2 || x === 3)) {
        assert(y >= 1 && y <= 2, 'No internal slice faces above or below a window jamb.');
      }
    }
  }
  // An unsplit triangle edge meeting two shorter edges can leak bright cap
  // pixels even with identical coordinates and paint on both Wall Levels.
  const joinXs = id => {
    const { position, normal } = stacked.group.getObjectByName(id).geometry.attributes;
    const xs = new Set();
    for (let i = 0; i < position.count; i++) {
      if (normal.getZ(i) < -.999 && position.getY(i) === 3) xs.add(position.getX(i));
    }
    return [...xs].sort((a, b) => a - b);
  };
  assert.deepEqual(joinXs('gable'), joinXs('wall'));
  const facade = stacked.group.getObjectByName('wall').geometry.attributes;
  for (let i = 0; i < facade.position.count; i++) {
    if (facade.normal.getZ(i) > -.999) continue;
    const j = i % 3 === 2 ? i - 2 : i + 1;
    const x = facade.position.getX(i);
    if ((x !== 2 && x !== 3) || facade.position.getX(j) !== x) continue;
    const a = facade.position.getY(i), b = facade.position.getY(j);
    for (const y of [1, 2]) assert((a - y) * (b - y) >= 0, 'Split siding at the window sill and head.');
  }
  const jamb = new THREE.Raycaster(new THREE.Vector3(2.5, 1.5, 0), new THREE.Vector3(-1, 0, 0));
  assert.equal(jamb.intersectObject(stacked.group.getObjectByName('wall'))[0].distance, .5);
  stacked.dispose();
  const partitionOwner = new DesignGeometryCache();
  const partitionDoc = D.validateDesign({
    ...design,
    nodes: [
      ...design.nodes,
      { id: 'inside-a', x: 1, z: 1 },
      { id: 'inside-b', x: 3, z: 1 },
    ],
    walls: [
      ...design.walls,
      {
        ...design.walls[0],
        id: 'partition',
        start: 'inside-a',
        end: 'inside-b',
      },
    ],
  });
  partitionOwner.update(partitionDoc, null);
  const partition = partitionOwner.group.getObjectByName('partition');
  const coords = partition.geometry.getAttribute('uv1');
  assert.equal(new Set(coords.array).size, 2, 'Interior partitions sample a single paint tone.');
  partitionOwner.update({
    ...partitionDoc,
    floors: partitionDoc.floors.filter(floor => floor.surface),
  }, null);
  assert(new Set(coords.array).size > 2, 'Removing the enclosing floor restores siding without rebuilding the Wall.');
  partitionOwner.dispose();
  const savedDocument = JSON.stringify(design);
  const renderer = new DesignGeometryCache();
  renderer.update(design, null);
  const wall = renderer.group.getObjectByName('wall');
  const roof = renderer.group.getObjectByName('roof');
  const deck = renderer.group.getObjectByName('deck');
  const patio = renderer.group.getObjectByName('patio');
  const surfaces = [wall, roof, deck, patio];
  const primary = mesh => Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  assert.equal(roof.geometry.groups.length, 4);
  assert.equal(roof.geometry.index.count, roof.geometry.attributes.position.count);
  for (const group of roof.geometry.groups) {
    assert(group.count > 0);
    for (let i = group.start; i < group.start + group.count; i++) {
      const y = roof.geometry.attributes.normal.getY(roof.geometry.index.getX(i));
      assert(group.materialIndex === 0 ? y > 0 : group.materialIndex === 1 ? y < 0 : Math.abs(y) < 1e-6);
    }
  }
  assert(roof.material.slice(1).every(material => !material.map && !material.bumpMap));
  const originalMaps = surfaces.map(mesh => primary(mesh).map);
  const originalGeometries = surfaces.map(mesh => mesh.geometry);
  const roofUVs = roof.geometry.getAttribute('uv');
  assert(roofUVs, 'A first render using an image preset must prepare UV0 for later relief.');
  const originalUVs = roofUVs.array.slice();
  const originalBump = primary(roof).bumpScale;
  const sidingBump = wall.material.bumpScale;
  renderer.setRelief(1.6);
  const roofTop = roof.geometry.groups.find(group => group.materialIndex === 0);
  for (let i = roofTop.start; i < roofTop.start + roofTop.count; i++) {
    const index = roof.geometry.index.getX(i);
    const source = roof.geometry.getAttribute('uv1');
    assert.equal(roofUVs.getX(index), source.getX(index));
    assert.equal(roofUVs.getY(index), source.getY(index));
  }
  const enhancedBump = primary(roof).bumpScale;
  const aligned = roofUVs.version;
  renderer.setRelief(0);
  assert.equal(primary(roof).bumpScale, 0);
  assert.equal(patio.material.bumpScale, 0);
  renderer.setRelief(1.6);
  assert.equal(primary(roof).bumpScale, enhancedBump);
  assert.equal(wall.material.bumpScale, sidingBump);
  assert.equal(roofUVs.version, aligned, 'Slider movements update uniforms only.');
  renderer.setRelief(undefined);
  assert.equal(primary(roof).bumpScale, originalBump);
  assert.deepEqual(roofUVs.array, originalUVs);
  const hostedWindow = renderer.group.getObjectByName('window');
  const hostedSkylight = renderer.group.getObjectByName('skylight');
  assert.equal(loads, 0, 'Default finishes require no downloaded image.');
  assert(wall.material.polygonOffset && wall.material.polygonOffsetFactor > 0);
  assert.equal(wall.material.polygonOffsetUnits, 0);
  assert(!primary(roof).polygonOffset && !deck.material.polygonOffset);
  assert.equal(wall.material.color.getHexString(), 'ccd4dd');
  assert.equal(primary(roof).color.getHexString(), '927b9f');
  assert.equal(deck.material.color.getHexString(), 'ac7852');
  assert.equal(patio.material.color.getHexString(), 'b4a596');
  for (const [i, secondId] of ['back', 'upper', 'deck-2', 'patio-2'].entries()) {
    assert.equal(primary(renderer.group.getObjectByName(secondId)).map, originalMaps[i]);
  }
  for (const mesh of surfaces) {
    const tile = primary(mesh).map;
    assert(tile?.isDataTexture, mesh.name + ' needs a generated default surface.');
    assert.equal(primary(mesh).bumpMap, tile, 'Relief should reuse the shared native finish texture.');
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
    if (mesh === wall) {
      assert(Math.max(...tones) - Math.min(...tones) <= 20, 'Keep wall paint variation subtle.');
      assert(wall.material.bumpScale <= .01, 'Avoid exaggerated relief between siding courses.');
    }
    assert(tones.size > 1, mesh.name + ' texture must contain visible neutral detail.');
    const uv = mesh.geometry.getAttribute('uv' + tile.channel);
    assert.equal(uv.count, mesh.geometry.getAttribute('position').count);
    assert(uv.array.every(Number.isFinite));
  }
  const posts = deck.geometry.attributes;
  const postStart = deck.geometry.userData.deckPostStart;
  assert(postStart > 0 && postStart < posts.position.count);
  for (let i = postStart; i < posts.position.count; i++) {
    if (Math.abs(posts.normal.getY(i)) > .01) continue;
    assert(Math.abs(posts.uv1.getX(i) - posts.position.getY(i) - 1.8) < 1e-5);
    assert(posts.uv1.getY(i) > .01 && posts.uv1.getY(i) < .14, 'Keep the post within one board course.');
  }
  const planks = deck.material.map;
  const paving = patio.material.map;
  assert(Math.abs(1 / planks.repeat.x - 3.6) < 1e-6);
  assert(Math.abs(1 / planks.repeat.y - 1.2) < 1e-6);
  assert(Math.abs(1 / paving.repeat.x - 2.4) < 1e-6);
  const tone = (tile, x, y) => tile.image.data[(y * tile.image.width + x) * 4];
  assert(tone(planks, 0, 15) < tone(planks, 0, 47), 'Adjacent deck boards stagger their ends.');
  assert(tone(paving, 0, 32) < tone(paving, 0, 96), 'Alternate courses offset the paving joints.');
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
  assert(roofUVs.array.some(value => value !== 0), 'An uploaded roof texture receives its own projection.');
  assert.equal(loads, 1);
  assert(roof.material.every(material => material.map === catalogMap));
  for (const mesh of surfaces) {
    assert.equal(primary(mesh).map, catalogMap, 'A user Texture replaces the automatic finish.');
    assert.equal(primary(mesh).bumpMap, null, 'User Textures retain their own appearance.');
    assert.equal(primary(mesh).color.getHexString(), 'ffffff', 'Show the catalog image in its own colors.');
    assert.equal(primary(mesh).opacity, .5);
    assert(mesh.geometry.getAttribute('uv'), 'Keep the original uploaded Texture UV channel.');
  }
  const coloredFinish = {
    color: '#694932',
    transparency: 20,
  };
  paint({ ...coloredFinish, texture: catalogUrl });
  paint(coloredFinish);
  const paintColor = new THREE.Color(coloredFinish.color);
  for (const [i, factor] of [1.25, 1.75, .62].entries()) {
    const trim = roof.material[i + 1];
    assert(trim.color.equals(paintColor.clone().multiplyScalar(factor)));
    assert.equal(trim.map, null);
    assert.equal(trim.opacity, .8);
  }
  for (const [i, mesh] of surfaces.entries()) {
    assert.equal(primary(mesh).map, originalMaps[i]);
    assert.equal(primary(mesh).bumpMap, originalMaps[i]);
    assert.equal(primary(mesh).color.getHexString(), '694932');
    assert.equal(primary(mesh).opacity, .8);
  }
  renderer.update(design, null);
  assert.equal(disposal.get(catalogMap), 1);
  for (const [i, mesh] of surfaces.entries()) {
    assert.equal(mesh.geometry, originalGeometries[i]);
    assert.equal(primary(mesh).map, originalMaps[i]);
    assert.equal(primary(mesh).bumpMap, originalMaps[i]);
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
    const uv = mesh.geometry.getAttribute('uv' + primary(mesh).map.channel);
    let inspected = 0;
    for (let i = 0; i < position.count; i += 3) {
      if (mesh === wall && normal.getX(i) < .999) {
        for (const j of [i, i + 1, i + 2]) {
          assert.equal(uv.getX(j), uv.getX(i), 'Interior and reveal faces have no siding joints');
          assert.equal(uv.getY(j), uv.getY(i));
        }
        continue;
      }
      const facade = mesh === wall || normal.getY(i) > .8;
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
  catalogMap = new THREE.Texture();
  const overrides = new DesignGeometryCache();
  const appearance = { texture: catalogUrl };
  overrides.update({
    ...design,
    walls: design.walls.map(item => ({ ...item, appearance })),
    floors: design.floors.map(item => item.id === 'patio' ? { ...item, appearance } : item),
  }, null, undefined, true, true, 50, view);
  const overriddenWall = overrides.group.getObjectByName('wall');
  const overriddenPatio = overrides.group.getObjectByName('patio');
  assert.equal(overriddenWall.material.map, catalogMap, 'Masonry never replaces an uploaded wall texture.');
  assert.equal(overriddenWall.material.roughnessMap, null);
  assert.equal(overriddenPatio.material.map, catalogMap);
  assert.equal(overriddenPatio.children.length, 0);
  const catalogCoordinates = overriddenWall.geometry.getAttribute('uv').array.slice();
  const mixed = front => overrides.update({
    ...design,
    walls: design.walls.map(item => ({
      ...item,
      appearance: {
        ...appearance,
        front,
      },
    })),
  }, null);
  overrides.setRelief(2);
  mixed({
    texture: 'masonry',
    rotation: 30,
    scale: 2,
    roughness: .3,
  });
  const [edge, face, back] = overriddenWall.material;
  assert.equal(edge.map, catalogMap);
  assert.equal(back.map, catalogMap);
  assert.equal(face.bumpMap, face.map);
  assert.equal(face.map.channel, 2);
  assert.equal(face.roughness, .3);
  const geometry = overriddenWall.geometry;
  const objectUvs = geometry.getAttribute('uv');
  for (const group of geometry.groups) {
    for (let i = group.start; i < group.start + group.count; i++) {
      const index = geometry.index.getX(i);
      const expected = group.materialIndex === 1 ? geometry.getAttribute('uv2').array : catalogCoordinates;
      assert.equal(objectUvs.getX(index), expected[2 * index]);
      assert.equal(objectUvs.getY(index), expected[2 * index + 1]);
    }
  }
  mixed({ color: '#ffffff' });
  assert.equal(face.bumpMap, null);
  assert.deepEqual(objectUvs.array, catalogCoordinates, 'Replacing the built-in finish restores object UVs.');
  overrides.dispose();
  const collision = new DesignGeometryCache('collision');
  collision.update(design, null);
  const collisionDeck = collision.group.getObjectByName('deck');
  const savedGeometry = collisionDeck.geometry;
  collision.update(design, null, undefined, true, false, 50, view);
  assert.equal(collisionDeck.geometry, savedGeometry);
  assert.equal(collision.group.getObjectByName('ground-support'), undefined);
  assert.equal(collision.group.getObjectByName('wall').material.map, null);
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

