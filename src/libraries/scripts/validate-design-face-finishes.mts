import assert from 'node:assert/strict';
import { Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { designFaceAt, newDesign, previewInteriorPaint, wallFaceLabels, type DesignDocument } from '../services/threed/design/document';
import { parseProjectArchitecture } from '../services/threed/design/project-architecture';
import { DesignGeometryCache } from '../services/threed/design/geometry';
import { parseProjectGroundMapTransform, DEFAULT_PROJECT_GROUND_MAP_TRANSFORM } from '../services/threed/ground-maps/project-ground-map-core';

const saved = {
  ...DEFAULT_PROJECT_GROUND_MAP_TRANSFORM,
  groundMapId: 3,
  extendTerrainId: 15,
};
assert.deepEqual(parseProjectGroundMapTransform(JSON.parse(JSON.stringify(saved))), saved);
assert.throws(() => parseProjectGroundMapTransform({
  ...saved,
  extendTerrainId: -1,
}));

const vertices = ['a', 'b', 'c', 'd'];
const slab = {
  levelId: 'ground',
  vertices,
  thickness: .15,
  elevation: 0,
};
const doc: DesignDocument = {
  ...newDesign(),
  version: 19,
  stairs: [],
  nodes: vertices.map((id, index) => ({
    id,
    x: index === 1 || index === 2 ? 4 : 0,
    z: index > 1 ? 3 : 0,
  })),
  walls: [{
    id: 'wall',
    levelId: 'ground',
    start: 'a',
    end: 'b',
    height: 3,
    thickness: .15,
    elevation: 0,
    appearance: {
      front: { color: '#fedcba' },
      back: { texture: 'masonry' },
    },
  }],
  floors: [{
    ...slab,
    id: 'floor',
    appearance: {
      back: { color: '#aaaaaa' },
    },
  }],
  roofs: [{
    ...slab,
    id: 'roof',
    kind: 'gable',
    pitch: 5,
    direction: 0,
    elevation: 3,
    appearance: {
      back: { color: '#ffffcc' },
    },
  }],
};
const parse = (document: DesignDocument) => parseProjectArchitecture(JSON.parse(JSON.stringify({
  version: 1,
  document,
}))).document;
const restored = parse(doc);
assert.deepEqual(parse(restored), restored);
assert.match(wallFaceLabels(restored, restored.walls[0]).front, /Inside/);
assert.throws(() => parse({
  ...doc,
  version: 18,
}));
const invalid = structuredClone(doc);
invalid.roofs[0].appearance = { back: { texture: 'javascript:bad' } };
assert.throws(() => parse(invalid));
const cache = new DesignGeometryCache();
cache.update(restored, null);
function hit(id: string, origin: Vector3, direction: Vector3) {
  const mesh = cache.group.getObjectByName(id) as Mesh;
  const ray = new Raycaster(origin, direction);
  const face = ray.intersectObject(mesh)[0]?.face;
  assert(face);
  const expected = id === 'wall' ? direction.z < 0 : direction.y < 0;
  assert.equal(designFaceAt(doc, id, face), expected ? 'front' : 'back');
  assert(Array.isArray(mesh.material));
  return mesh.material[face.materialIndex] as MeshStandardMaterial;
}
const up = new Vector3(0, 1, 0);
const down = new Vector3(0, -1, 0);
const inside = hit('wall', new Vector3(2, 1, 1), new Vector3(0, 0, -1));
const outside = hit('wall', new Vector3(2, 1, -1), new Vector3(0, 0, 1));
assert.equal(inside.color.getHexString(), 'fedcba');
assert.equal(inside.map, null);
assert.deepEqual(previewInteriorPaint(restored), restored);
assert.equal(outside.map?.channel, 2);
assert.equal(hit('floor', new Vector3(2, -2, 1), up).color.getHexString(), 'aaaaaa');
assert.equal(hit('roof', new Vector3(2, 1, 1), up).color.getHexString(), 'ffffcc');
assert.equal(hit('roof', new Vector3(2, 8, 1), down).map?.channel, 1);
const overhang = structuredClone(restored);
overhang.nodes.push(...overhang.nodes.map(node => ({
  id: 'inner-' + node.id,
  x: .5 + node.x * .75,
  z: .5 + node.z * .67,
})));
overhang.floors[0].vertices = vertices.map(id => 'inner-' + id);
overhang.roofs[0].appearance = {
  color: '#303030',
  back: { color: '#ffffff' },
};
cache.update(overhang, 'roof');
const ceiling = hit('roof', new Vector3(2, 1, 1), up);
assert.equal(ceiling.color.getHexString(), 'ffffff');
assert(ceiling.emissive.r > 0 && ceiling.emissive.r === ceiling.emissive.b);
const shingles = hit('roof', new Vector3(2, 8, 1), down);
assert.equal(shingles.emissive.getHex(), 0);
assert.equal(shingles.map?.channel, 1);
const canopy = cache.group.getObjectByName('roof') as Mesh;
assert(Array.isArray(canopy.material));
for (const x of [.25, 3.75]) {
  const underside = new Raycaster(new Vector3(x, 1, 1), up).intersectObject(canopy)[0].face!;
  assert.equal(underside.materialIndex, 4);
  assert.equal(designFaceAt(overhang, 'roof', underside), undefined);
  const soffit = canopy.material[4] as MeshStandardMaterial;
  assert(soffit.color.r < .1);
  assert.equal(soffit.emissive.getHex(), 0);
}
const collision = new DesignGeometryCache('collision');
collision.update(restored, null);
assert(!Array.isArray((collision.group.getObjectByName('wall') as Mesh).material));
collision.dispose();
const styled = structuredClone(doc);
styled.version = 20;
styled.walls[0].appearance = {
  front: {
    texture: 'deck',
    scale: 2,
    rotation: 90,
    roughness: 0,
  },
  back: {
    texture: 'deck',
    roughness: 1,
  },
};
assert.deepEqual(parse(parse(styled)), parse(styled));
assert.throws(() => parse({
  ...styled,
  version: 19,
}));
cache.update(parse(styled), null);
const a = hit('wall', new Vector3(2, 1, 1), new Vector3(0, 0, -1));
const b = hit('wall', new Vector3(2, 1, -1), new Vector3(0, 0, 1));
assert.equal(a.roughness, 0);
assert.equal(b.roughness, 1);
assert.equal(a.map?.rotation, Math.PI / 2);
assert.equal(b.map?.rotation, 0);
assert.equal(a.map!.repeat.x * 2, b.map!.repeat.x);
for (const bad of [
  { scale: 0 },
  { rotation: 181 },
  { roughness: -1 },
  { texture: 'constructor' },
  { texture: 'https://example.org/x' },
  { unknown: true },
]) {
  styled.walls[0].appearance.front = {
    texture: 'deck',
    ...bad,
  };
  assert.throws(() => parse(styled));
}
delete restored.walls[0].appearance;
const sample = previewInteriorPaint(restored);
assert.equal(sample.walls[0].appearance?.front?.color, '#f1d7ac');
assert.equal(sample.walls[0].appearance?.back, undefined);
assert.equal(restored.walls[0].appearance, undefined);
cache.update(restored, null);
assert.equal(hit('wall', new Vector3(2, 1, 1), new Vector3(0, 0, -1)).map?.channel, 1);
cache.dispose();
console.log('PASS: Project finish round trip, wall faces, roof tiles, ceilings, reset, collisions and map fit.');
