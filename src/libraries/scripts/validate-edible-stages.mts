// Run with node --import tsx and local paths to the original Naturalistic edible GLBs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
// @ts-ignore Native TypeScript source extension.
import { edibleStageModel } from '../../components/threed/markers/edible-stage.ts';

const files = process.argv.slice(2);
assert(files.length, 'Provide one or more local edible GLB paths');
const loader = new GLTFLoader();
for (const file of files) {
  const bytes = await readFile(file);
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  const mesh = scene.children[0];
  assert(mesh instanceof Mesh);
  const source = mesh.geometry;
  const original = source.clone();
  const counts = new Map<string, number>();
  for (const stage of ['seed', 'seedling', 'vegetative', 'flowering', 'fruiting', 'dormant']) {
    const result = edibleStageModel(scene, stage);
    assert(result, `Unrecognized layout for ${mesh.name} at ${stage}`);
    const { model, geometry } = result;
    assert.notEqual(model, scene);
    assert.notEqual(geometry, source);
    assert.equal(mesh.geometry, source);
    const positions = geometry.getAttribute('position');
    assert(positions.count > 0);
    for (const attr of ['position', 'normal', 'color']) {
      const data = geometry.getAttribute(attr);
      assert.equal(data.count, positions.count);
      assert(data.array.every(Number.isFinite));
    }
    assert(geometry.index?.array.every(i => i < positions.count));
    assert(geometry.boundingBox && Math.abs(geometry.boundingBox.min.y) < 1e-5);
    counts.set(stage, geometry.index!.count);
    geometry.dispose();
  }
  assert(counts.get('flowering')! > counts.get('vegetative')!);
  assert.equal(edibleStageModel(scene, 'mature'), undefined);
  assert.deepEqual(source.index.array, original.index.array);
  for (const attr of ['position', 'normal', 'color']) {
    assert.deepEqual(source.getAttribute(attr).array, original.getAttribute(attr).array);
  }
  // A replacement File with the same node name must retain its own geometry.
  original.setIndex([0, 1, 2]);
  mesh.geometry = original;
  assert.equal(edibleStageModel(scene, 'flowering'), undefined);
  original.dispose();
  source.dispose();
  console.log('PASS:', mesh.name, 'stage geometry, grounding, source isolation and replacement fallback');
}
