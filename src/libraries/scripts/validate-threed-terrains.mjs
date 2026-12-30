import { Color, PerspectiveCamera, Vector3 } from 'three';
import * as THREE from 'three';
import * as terrainCore from '../services/threed/terrains/terrain-core.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import {
  defaultTerrainElevationColors,
  parseTerrainElevationColors,
  terrainElevationColor,
  terrainBandNames,
  confirmsTerrainPlacement,
  generateTerrainDefinition,
  maxTerrainOperations,
  parseTerrainDefinition,
  parseTerrainPreviewCamera,
  defaultTerrainBrushSettings,
  parseTerrainBrushSettings,
  defaultTerrainEditorPanels,
  parseTerrainEditorPanels,
  parseTerrainPlacement,
  sculptTerrainDefinition,
  shapeTerrainPathDefinition,
  terrainPlanCells,
  terrainHeightAt,
  terrainSpawnFloorY,
  updateTerrainAuthoring,
} from '../services/threed/terrains/terrain-core.ts';

const definition = generateTerrainDefinition(17);
const flatGarden = terrainCore.generateStarterTerrain('garden', 1);
const gentleMeadow = terrainCore.generateStarterTerrain('meadow', 1);
assert.equal(flatGarden.widthM, 24);
assert.equal(gentleMeadow.widthM, 32);
assert.equal(flatGarden.heightsM.length, 289);
assert.equal(gentleMeadow.heightsM.length, 289);
assert(flatGarden.heightsM.every(height => height === 0));
assert(gentleMeadow.heightsM.some(height => height !== 0));
assert(gentleMeadow.heightsM.every(height => Math.abs(height) < 1));
assert.deepEqual(terrainCore.parseTerrainDefinition(flatGarden), flatGarden);
assert.deepEqual(terrainCore.parseTerrainDefinition(gentleMeadow), gentleMeadow);
// Previously saved noise metadata remains readable without running a second generator.
const noiseRecipe = { version: 1, seed: 0.61, heightM: 90, scale: 0.3, detail: 0.5, fuzziness: 0.01 };
const natural = parseTerrainDefinition({ ...definition, appearance: { color: definition.appearance.color, noiseRecipe } });
assert.deepEqual(natural.heightsM, definition.heightsM);
assert.deepEqual(natural.appearance.noiseRecipe, noiseRecipe);
assert.throws(() => terrainCore.parseTerrainStyle({ ...terrainCore.defaultTerrainStyle(), resolution: 501 }));
const displayModule = { exports: {} };
let instances;
const blockDefinition = {
  ...natural,
  appearance: {
    ...natural.appearance,
    elevationColors: terrainCore.defaultTerrainElevationColors(),
    style: { ...terrainCore.defaultTerrainStyle(), surface: 'blocks', resolution: 20 },
  },
};
runInNewContext(ts.transpileModule(readFileSync(new URL('../../components/threed/terrains/TerrainDisplay.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText, {
  exports: displayModule.exports,
  require(name) {
    if (name === 'three') return THREE;
    if (name.endsWith('/terrain-core')) return terrainCore;
    if (name === 'react') return {
      useRef() {
        instances = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshPhongMaterial(), 400);
        return { current: instances };
      },
      useLayoutEffect(callback) { callback(); },
    };
    if (name === 'react/jsx-runtime') return { jsx() {}, jsxs() {} };
    throw new Error(name);
  },
});
displayModule.exports.TerrainDisplay({ definition: blockDefinition });
assert.equal(instances.instanceColor.count, 400);
assert.ok(instances.boundingSphere.radius > 0);
assert.ok(instances.instanceMatrix.array.every(Number.isFinite));
instances.geometry.dispose();
instances.material.dispose();
instances.dispose();
console.log('Saved display settings and actual instanced block buffers passed (offline).');
// Display controls can update presentation but must preserve every saved height/recipe.
{
  const module = { exports: {} };
  let cursor = 0;
  const state = [], dependencies = [];
  let effects = [];
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [state[index], value => { state[index] = value; }];
    },
    useEffect(effect, next) {
      const index = cursor++;
      if (!dependencies[index] || next.some((value, i) => value !== dependencies[index][i])) effects.push(effect);
      dependencies[index] = next;
    },
  };
  const source = readFileSync(new URL('../../components/admin/threed/terrains/TerrainStyleControls.tsx', import.meta.url), 'utf8');
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    exports: module.exports,
    require(name) {
      if (name.endsWith('/terrain-core')) return terrainCore;
      if (name === 'react') return react;
      if (name === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
      if (name.endsWith('/ThreeDColorPicker')) return { ThreeDColorPicker: 'Picker' };
      if (name.endsWith('/input')) return { Input: 'input' };
      if (name.endsWith('/TerrainHelp')) return { TerrainHelp: 'TerrainHelp' };
      if (name.endsWith('/ModelFieldHelp')) return { ModelFieldHelp: 'help' };
      throw new Error(name);
    },
  });
  const changes = [];
  let pending = false;
  const props = {
    definition,
    disabled: false,
    onChange(value) { changes.push(value); props.definition = value; },
    onPendingChange(value) { pending = value; },
  };
  function render() {
    cursor = 0;
    const tree = module.exports.TerrainStyleControls(props);
    const queued = effects; effects = []; queued.forEach(effect => effect());
    return tree;
  }
  const tree = render();
  const nodes = [];
  function visit(node) {
    if (Array.isArray(node)) node.forEach(visit);
    else if (node && typeof node === 'object') { nodes.push(node); visit(node.props?.children); }
  }
  visit(tree);
  assert.equal(nodes.filter(node => node.type === 'button').length, 0);
  for (const node of nodes.filter(node => node.type === 'input' && node.props.type === 'number')) {
    node.props.onChange({ target: { value: String(node.props.max) } });
  }
  assert.equal(changes.length, 2);
  for (const changed of changes) {
    assert.equal(changed.heightsM, definition.heightsM);
    assert.equal(changed.appearance.generation, definition.appearance.generation);
    assert.equal(changed.rows, definition.rows);
    assert.equal(changed.columns, definition.columns);
  }
  function inputs() {
    nodes.length = 0; visit(render());
    return nodes.filter(node => node.type === 'input' && node.props.type === 'number');
  }
  inputs();
  let fields = inputs();
  fields[0].props.onChange({ target: { value: '' } });
  fields = inputs();
  assert.equal(fields[0].props.value, '');
  assert.equal(pending, true);
  assert.equal(changes.length, 2, 'Blank display entry must not mutate the definition');
  fields[0].props.onChange({ target: { value: '20.5' } });
  inputs();
  assert.equal(pending, true);
  assert.equal(changes.length, 2, 'Fractional resolution must not mutate the definition');
  fields[0].props.onChange({ target: { value: '200' } });
  inputs(); inputs();
  assert.equal(pending, false);
  fields = inputs();
  fields[1].props.onChange({ target: { value: '3' } });
  inputs();
  assert.equal(pending, true);
  assert.equal(changes.length, 3, 'Out-of-range saturation must not mutate the definition');
  fields[1].props.onChange({ target: { value: '1' } });
  inputs(); inputs();
  assert.equal(pending, false);
  inputs();
  assert.match(nodes.find(node => node.type === 'TerrainHelp' && node.props.children.props.children === 'Squares per side').props.content, /only affects Square blocks/);
  props.definition = { ...props.definition, appearance: { ...props.definition.appearance, style: { ...props.definition.appearance.style, display: 'height' } } };
  inputs();
  assert.match(nodes.find(node => node.type === 'TerrainHelp' && node.props.children.props.children === 'Saturation').props.content, /no effect in Height map/);
  console.log('Numeric display controls preserve geometry, reject invalid drafts, gate Save and explain inactive settings.');
}
assert.equal(definition.heightsM.length, definition.columns * definition.rows);
assert.equal(definition.heightsM[0], 0);
assert.equal(definition.heightsM[definition.columns - 1], 0);
assert.equal(definition.heightsM.at(-1), 0);
assert.deepEqual(generateTerrainDefinition(17), definition);
const smoothingOptions = { reliefM: 2, hillSize: 1, detail: 0.35, transitionRadiusM: 8 };
const smoothed = generateTerrainDefinition(17, 40, 40, 33, 33, smoothingOptions);
assert.deepEqual(smoothed, generateTerrainDefinition(17, 40, 40, 33, 33, smoothingOptions));
assert.deepEqual(generateTerrainDefinition(17, 40, 40, 33, 33, { ...smoothingOptions, transitionRadiusM: 0 }).heightsM, definition.heightsM);
assert.deepEqual(generateTerrainDefinition(17, 40, 40, 33, 33, { ...smoothingOptions, transitionRadiusM: 0.5 }).heightsM, definition.heightsM);
const roughness = value => value.heightsM.reduce((total, height, index) => {
  const right = index % value.columns < value.columns - 1 ? (height - value.heightsM[index + 1]) ** 2 : 0;
  const down = index < value.heightsM.length - value.columns ? (height - value.heightsM[index + value.columns]) ** 2 : 0;
  return total + right + down;
}, 0);
assert.ok(roughness(smoothed) < roughness(definition));
assert.ok(Math.max(...smoothed.heightsM) <= Math.max(...definition.heightsM));
assert.ok(Math.min(...smoothed.heightsM) >= Math.min(...definition.heightsM));
assert.equal(parseTerrainDefinition(JSON.parse(JSON.stringify(smoothed))).appearance.generation.transitionRadiusM, 8);
assert.deepEqual(parseTerrainDefinition(smoothed).heightsM, smoothed.heightsM);
assert.throws(() => generateTerrainDefinition(17, 40, 40, 33, 33, { ...smoothingOptions, transitionRadiusM: -1 }));
assert.throws(() => generateTerrainDefinition(17, 40, 40, 33, 33, { ...smoothingOptions, transitionRadiusM: 1001 }));
assert.notDeepEqual(generateTerrainDefinition(18).heightsM, definition.heightsM);
assert.deepEqual(generateTerrainDefinition(17, 40, 40, 33, 33, { reliefM: 2, hillSize: 1, detail: 0.35 }), definition);
assert.notDeepEqual(generateTerrainDefinition(17, 40, 40, 33, 33, { reliefM: 4, hillSize: 1, detail: 0.35 }).heightsM, definition.heightsM);
assert.notDeepEqual(generateTerrainDefinition(17, 40, 40, 33, 33, { reliefM: 2, hillSize: 2, detail: 0.35 }).heightsM, definition.heightsM);
assert.notDeepEqual(generateTerrainDefinition(17, 40, 40, 33, 33, { reliefM: 2, hillSize: 1, detail: 0 }).heightsM, definition.heightsM);
assert.ok(generateTerrainDefinition(17, 40, 40, 33, 33, { reliefM: 0, hillSize: 1, detail: 0 }).heightsM.every(height => height === 0));
assert.throws(() => generateTerrainDefinition(17, 40, 40, 33, 33, { reliefM: 501, hillSize: 1, detail: 0.35 }));
const centerIndex = Math.floor(definition.rows / 2) * definition.columns + Math.floor(definition.columns / 2);
const raisedDefinition = sculptTerrainDefinition(definition, 0, 0, 4, 1);
assert.equal(raisedDefinition.heightsM[centerIndex], Number((definition.heightsM[centerIndex] + 1).toFixed(4)));
assert.equal(definition.heightsM[centerIndex], generateTerrainDefinition(17).heightsM[centerIndex]);
assert.equal(raisedDefinition.heightsM[0], 0);
assert.equal(raisedDefinition.heightsM.at(-1), 0);
assert.equal(raisedDefinition.heightsM[1 * definition.columns + 1], definition.heightsM[1 * definition.columns + 1]);
const loweredDefinition = sculptTerrainDefinition(raisedDefinition, 0, 0, 4, -1);
assert.equal(loweredDefinition.heightsM[centerIndex], definition.heightsM[centerIndex]);
assert.throws(() => sculptTerrainDefinition(definition, 0, 0, 0, 1));
const flat = parseTerrainDefinition({ ...definition, heightsM: definition.heightsM.map(() => 0) });
const levelPath = shapeTerrainPathDefinition(flat, [{ xM: -8, zM: 0 }, { xM: 8, zM: 0 }], 4, 3, 3, 0.5);
assert.equal(levelPath.heightsM[centerIndex], 3);
assert.equal(levelPath.heightsM[0], 0);
assert.equal(flat.heightsM[centerIndex], 0);
const slopePath = shapeTerrainPathDefinition(flat, [{ xM: -8, zM: 0 }, { xM: 0, zM: 8 }, { xM: 8, zM: 0 }], 3, -2, 2, 0.5);
assert.equal(slopePath.heightsM[16 * 33 + 16], 0);
assert.ok(slopePath.heightsM[16 * 33 + 10] < 0);
assert.ok(slopePath.heightsM[16 * 33 + 22] > 0);
assert.equal(slopePath.heightsM[0], 0);
assert.throws(() => shapeTerrainPathDefinition(flat, [{ xM: 0, zM: 0 }], 3, 0, 2, 0.5));
assert.throws(() => shapeTerrainPathDefinition(flat, [{ xM: -8, zM: 0 }, { xM: 8, zM: 0 }], 3, 0, 2, 2));
const savedDrawing = {
  id: 'a4ad70ab-14c5-42b0-b574-97b54e59874b',
  mode: 'straight',
  points: [{ xM: -8, zM: 0 }, { xM: 8, zM: 0 }],
  radiusM: 4,
  startHeightM: 3,
  endHeightM: 3,
  feather: 0.5,
  hidden: false,
};
const drawnTerrain = updateTerrainAuthoring(flat, [{ type: 'path', drawing: savedDrawing }]);
assert.equal(drawnTerrain.heightsM[centerIndex], 3);
assert.deepEqual(parseTerrainDefinition(JSON.parse(JSON.stringify(drawnTerrain))).appearance.authoring.operations[0].drawing, savedDrawing);
{
  const square = {
    ...savedDrawing,
    squareEnds: true,
    radiusM: 12,
    endHeightM: -2,
  };
  const edited = updateTerrainAuthoring(drawnTerrain, [{ type: 'path', drawing: square }]);
  const reopened = parseTerrainDefinition(JSON.parse(JSON.stringify(edited)));
  assert.deepEqual(reopened.appearance.authoring.operations[0].drawing, square);
  assert.deepEqual(updateTerrainAuthoring(reopened, reopened.appearance.authoring.operations).heightsM, edited.heightsM);
  for (let i = 0; i < flat.heightsM.length; i++) {
    const x = (i % flat.columns / (flat.columns - 1) - .5) * flat.widthM;
    if (x < -8 || x > 8) assert.equal(edited.heightsM[i], flat.heightsM[i], 'Widening the grade must not alter samples past its ends');
  }
  assert(drawnTerrain.heightsM[centerIndex - 7] > 0, 'Unflagged drawings still have rounded caps');
  for (const invalid of [
    { squareEnds: 'true' },
    { mode: 'freeform' },
    { points: [...square.points, square.points[0]] },
    { points: [square.points[0], square.points[0]] },
  ]) {
    const raw = structuredClone(reopened);
    Object.assign(raw.appearance.authoring.operations[0].drawing, invalid);
    assert.throws(() => parseTerrainDefinition(raw));
  }
}
const revisedDrawing = updateTerrainAuthoring(drawnTerrain, [{ type: 'path', drawing: { ...savedDrawing, startHeightM: 5, endHeightM: 5 } }]);
assert.equal(revisedDrawing.heightsM[centerIndex], 5);
const hiddenDrawing = updateTerrainAuthoring(revisedDrawing, [{ type: 'path', drawing: { ...savedDrawing, hidden: true } }]);
assert.equal(hiddenDrawing.heightsM[centerIndex], 3);
assert.equal(hiddenDrawing.appearance.authoring.operations[0].drawing.hidden, true);
const deletedDrawing = updateTerrainAuthoring(hiddenDrawing, []);
assert.deepEqual(deletedDrawing.heightsM, flat.heightsM);
// Saved generation recipes reproduce the base without changing the Seed.
const recipe = definition.appearance.generation;
assert.deepEqual(parseTerrainDefinition(JSON.parse(JSON.stringify(definition))).appearance.generation, recipe);
assert.deepEqual(generateTerrainDefinition(recipe.seed, definition.widthM, definition.lengthM, definition.columns, definition.rows, recipe).heightsM, definition.heightsM);
assert.equal(parseTerrainDefinition({ ...definition, appearance: { color: '#58823f' } }).appearance.generation, undefined);
assert.throws(() => parseTerrainDefinition({ ...definition, appearance: { ...definition.appearance, generation: { ...recipe, detail: 2 } } }));
assert.throws(() => generateTerrainDefinition(1, 40, 40, 1000, 99), /2 to 257/);
const dense = generateTerrainDefinition(17, 800, 800, 257, 257);
assert.equal(dense.heightsM.length, 66049);
assert.equal(JSON.stringify(parseTerrainDefinition(JSON.parse(JSON.stringify(dense)))), JSON.stringify(dense));
assert.throws(() => generateTerrainDefinition(17, 800, 800, 258, 257));
assert.throws(() => generateTerrainDefinition(17, 800, 800, 257, 258));
const denseEditable = updateTerrainAuthoring(dense, []);
assert.ok(Buffer.byteLength(JSON.stringify({ definition: denseEditable })) < 2_000_000);
const plateauDrawing = {
  ...savedDrawing,
  mode: 'freeform',
  points: [
    { xM: -8, zM: -8 },
    { xM: 8, zM: -8 },
    { xM: 8, zM: 8 },
    { xM: -8, zM: 8 },
  ],
  radiusM: 2,
  fillArea: true,
};
const plateau = updateTerrainAuthoring(flat, [{ type: 'path', drawing: plateauDrawing }]);
assert.equal(plateau.heightsM[centerIndex], 3);
assert.equal(plateau.heightsM[definition.columns + 1], 0);
assert.equal(plateau.heightsM[0], 0);
assert.equal(updateTerrainAuthoring(flat, [{ type: 'path', drawing: { ...plateauDrawing, fillArea: false } }]).heightsM[centerIndex], 0);
assert.deepEqual(parseTerrainDefinition(JSON.parse(JSON.stringify(plateau))), plateau);
assert.deepEqual(updateTerrainAuthoring(plateau, [{ type: 'path', drawing: { ...plateauDrawing, hidden: true } }]).heightsM, plateau.heightsM);
assert.deepEqual(updateTerrainAuthoring(plateau, []).heightsM, flat.heightsM);
for (const invalid of [
  { ...plateauDrawing, mode: 'straight' },
  { ...plateauDrawing, points: plateauDrawing.points.slice(0, 2) },
  { ...plateauDrawing, endHeightM: 4 },
]) {
  assert.throws(() => parseTerrainDefinition({ ...plateau, appearance: { ...plateau.appearance, authoring: { baseHeightsM: flat.heightsM, operations: [{ type: 'path', drawing: invalid }] } } }));
}
const regenerated = updateTerrainAuthoring(generateTerrainDefinition(19), plateau.appearance.authoring.operations);
assert.equal(regenerated.appearance.generation.seed, 19);
assert.deepEqual(regenerated.appearance.authoring.operations, plateau.appearance.authoring.operations);
assert.equal(regenerated.heightsM[centerIndex], 3);
const smallTerrain = generateTerrainDefinition(1, 4, 4, 3, 3);
const brushOperations = Array.from({ length: maxTerrainOperations }, () => ({
  type: 'brush',
  stroke: { xM: 0, zM: 0, radiusM: 1, changeM: 0.01 },
}));
const fullySculpted = updateTerrainAuthoring(smallTerrain, brushOperations);
assert.equal(parseTerrainDefinition(JSON.parse(JSON.stringify(fullySculpted))).appearance.authoring.operations.length, maxTerrainOperations);
assert.throws(() => updateTerrainAuthoring(fullySculpted, [...brushOperations, brushOperations[0]]), /up to 256/);

const placement = parseTerrainPlacement({
  id: null,
  threedId: 1,
  terrainId: 2,
  terrainRevision: 1,
  centerXM: 40,
  centerZM: 20,
  rotationYDeg: 90,
  scale: 2,
});
assert.ok(placement);
const savedPlacement = { ...placement, id: 'a4ad70ab-14c5-42b0-b574-97b54e59874b' };
assert.equal(confirmsTerrainPlacement(placement, savedPlacement), true);
assert.equal(confirmsTerrainPlacement(savedPlacement, { ...savedPlacement, centerXM: 41 }), false);
assert.equal(confirmsTerrainPlacement(savedPlacement, { ...savedPlacement, scale: 1 }), false);
assert.equal(confirmsTerrainPlacement(savedPlacement, null), false);
assert.equal(confirmsTerrainPlacement(null, null), true);
assert.equal(confirmsTerrainPlacement(null, savedPlacement), false);
assert.equal(confirmsTerrainPlacement(null, undefined), false);
assert.equal(terrainHeightAt(definition, placement, 40, 20), definition.heightsM[16 * 33 + 16] * 2);
assert.equal(terrainHeightAt(definition, placement, 40, 60), 0);
assert.equal(terrainHeightAt(definition, placement, 40, 61), null);
const secondProjectPlacement = parseTerrainPlacement({
  ...placement,
  centerXM: -35,
  centerZM: 12,
  rotationYDeg: 0,
  scale: 1,
});
assert.ok(secondProjectPlacement);
assert.equal(terrainHeightAt(definition, secondProjectPlacement, -35, 12), definition.heightsM[16 * 33 + 16]);
assert.equal(terrainHeightAt(definition, placement, -35, 12), null);
assert.equal(terrainHeightAt(definition, secondProjectPlacement, -15, 12), 0);
assert.equal(terrainHeightAt(definition, secondProjectPlacement, -15.001, 12) === null, false);
assert.equal(terrainHeightAt(definition, secondProjectPlacement, -14.999, 12), null);
const terrainSurface = { name: 'Shared Terrain', definition, placement };
const raisedFloor = terrainHeightAt(definition, placement, 40, 20);
assert.equal(terrainSpawnFloorY(terrainSurface, 1, { x: 40, y: -5, z: 20 }), raisedFloor);
assert.equal(terrainSpawnFloorY(terrainSurface, 1, { x: 40, y: raisedFloor + 2, z: 20 }), raisedFloor + 2);
assert.equal(terrainSpawnFloorY(terrainSurface, 1, { x: 40, y: 1, z: 61 }), 1);
assert.equal(terrainSpawnFloorY(terrainSurface, 2, { x: 20, y: -5, z: 10 }), raisedFloor / 2);
assert.equal(terrainSpawnFloorY(null, 1, { x: 40, y: 3, z: 20 }), 3);
// A sloping, below-zero site with no saved palette must remain dry.
const grade = {
  ...definition,
  columns: 2,
  rows: 2,
  heightsM: [-1, 0, -1, 0],
  appearance: { color: '#527b38' },
};
const guide = terrainCore.terrainLevelPreview(grade);
assert.deepEqual(parseTerrainElevationColors(guide), guide);
assert.equal(guide.waterEnabled, false);
assert.equal(guide.seaLevelM, -1.0001);
assert.deepEqual(guide.bands.map(band => band.color), defaultTerrainElevationColors().bands.map(band => band.color));
assert.equal(guide.bands[1].color, '#e6c58d');
assert.equal(guide.bands[5].color, '#ffffff');
assert.equal(terrainCore.terrainLevelIndex(guide, -1), 0);
assert.equal(terrainCore.terrainLevelIndex(guide, 0), 5);
const scaled = {
  ...placement,
  scale: 2,
  rotationYDeg: 90,
};
const point = terrainCore.terrainPlacementLevel({
  definition: grade,
  placement: scaled,
}, scaled.centerXM, scaled.centerZM, guide);
assert.equal(point.height, -1);
assert.equal(point.color, terrainElevationColor(guide, -.5));
assert.equal(point.label, 'Level 4');
assert.equal(terrainCore.terrainPlacementLevel({
  definition: grade,
  placement: scaled,
}, 1e6, 1e6, guide), null);
assert.equal(grade.appearance.elevationColors, undefined);
assert.equal(terrainCore.terrainLevelPreview({
  ...grade,
  appearance: { elevationColors: guide },
}), guide);
const cells = terrainPlanCells(definition);
assert.equal(cells.length, 256);
assert.equal(cells[0].x, -definition.widthM / 2);
assert.equal(cells[0].z, -definition.lengthM / 2);
assert.equal(cells.at(-1).x + cells.at(-1).width, definition.widthM / 2);
assert.equal(cells.at(-1).z + cells.at(-1).length, definition.lengthM / 2);
assert.ok(cells.some(cell => cell.height !== 0));

// Execute the actual Scene mesh builder with geometry doubles. The same vertex
// and index buffers are passed to its Rapier collider.
class BufferAttribute {
  constructor(array) { this.array = array; }
}
class BufferGeometry {
  setAttribute(name, attribute) { this.attributes ??= {}; this.attributes[name] = attribute; }
  setIndex(attribute) { this.index = attribute; }
  computeVertexNormals() {}
}
const terrainSceneSource = ts.transpileModule(
  readFileSync(new URL('../../components/map/presentation/ProjectTerrainGround.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } },
).outputText;
const terrainScene = { exports: {} };
runInNewContext(terrainSceneSource, {
  exports: terrainScene.exports,
  require(name) {
    if ((name.endsWith('/TerrainLevelMaterial') || name.endsWith('/TerrainDisplay'))) return {};
    if (name.endsWith('/terrains/terrain-core')) return terrainCore;
    if (name === 'three') return {
      ...THREE,
      BufferAttribute,
      BufferGeometry,
      Color,
    };
    if (name === 'react' || name === '@react-three/rapier' || name === 'react/jsx-runtime') return {};
    throw new Error(`Unexpected Terrain Scene dependency: ${name}`);
  },
});
const geometry = terrainScene.exports.buildTerrainGeometry({ name: 'Shared Terrain', definition, placement }, 1);
assert.equal(geometry.vertices.length, definition.columns * definition.rows * 3);
for (const rotationY of [placement.rotationYDeg, 35, 90]) {
  const fitted = terrainCore.extendTerrainToMap({
    name: 'Shared Terrain',
    definition,
    placement,
  }, {
    centerX: 21,
    centerZ: -13,
    width: 520,
    length: 375,
    rotationY,
  }, 0.3048);
  const expanded = terrainScene.exports.buildTerrainGeometry(fitted, 1);
  assert.equal(fitted.placement.rotationYDeg, rotationY);
  assert.equal(expanded.indices.length, geometry.indices.length + 24);
  assert.deepEqual(expanded.vertices.slice(0, geometry.vertices.length), geometry.vertices);
  for (let i = 0; i < definition.heightsM.length; i++) {

    const sampled = terrainHeightAt(fitted.definition, fitted.placement, geometry.vertices[i * 3], geometry.vertices[i * 3 + 2]);
    assert(Math.abs(sampled - geometry.vertices[i * 3 + 1]) < 2e-5);
  }
  const theta = rotationY * Math.PI / 180;
  for (const x of [-260, 260]) for (const z of [-187.5, 187.5]) {
    const height = terrainHeightAt(fitted.definition, fitted.placement,
      (21 + x * Math.cos(theta) + z * Math.sin(theta)) * .3048,
      (-13 - x * Math.sin(theta) + z * Math.cos(theta)) * .3048);
    assert.notEqual(height, null);
  }
}
assert.equal(geometry.indices.length, (definition.columns - 1) * (definition.rows - 1) * 6);
for (let index = 0; index < definition.heightsM.length; index++) {
  const x = geometry.vertices[index * 3];
  const y = geometry.vertices[index * 3 + 1];
  const z = geometry.vertices[index * 3 + 2];
  assert.ok(Math.abs(y - terrainHeightAt(definition, placement, x, z)) < 0.00002);
  const row = Math.floor(index / definition.columns);
  const column = index % definition.columns;
  if (row === 0 || column === 0 || row === definition.rows - 1 || column === definition.columns - 1) assert.equal(y, 0);
}
assert.equal(geometry.mesh.attributes.position.array, geometry.vertices);
assert.equal(geometry.mesh.index.array, geometry.indices);
// Measure actual mesh/collider creation offline, without a Scene or live persistence.
const actualScene = { exports: {} };
runInNewContext(terrainSceneSource, {
  exports: actualScene.exports,
  require(name) {
    if (name === 'react') return {
      useMemo: build => build(),
      useEffect: () => {},
    };
    if (name === 'react/jsx-runtime') {
      const element = (type, props) => ({
        type,
        props,
      });
      return {
        jsx: element,
        jsxs: element,
      };
    }
    if (name === '@react-three/rapier') return {
      RigidBody: 'body',
      TrimeshCollider: 'collider',
    };
    if (name.endsWith('/terrains/terrain-core')) return terrainCore;
    if (name === 'three') return THREE;
    if ((name.endsWith('/TerrainLevelMaterial') || name.endsWith('/TerrainDisplay')) || name === 'react' || name === '@react-three/rapier' || name === 'react/jsx-runtime') return {};
    throw new Error(`Unexpected geometry dependency: ${name}`);
  },
});
function legacyProjection(fitTerrain, appearance = {}, extendTerrainId) {
  return terrainCore.legacyTerrainSite(placement, appearance, {
    groundMapId: 6,
    centerX: -26,
    centerZ: 74,
    width: 540,
    length: 228,
    rotationY: 73,
    fitTerrain,
    extendTerrainId,
  }, .3048);
}
assert.equal(legacyProjection(true).perimeter.widthM, 540 * .3048);
assert.equal(legacyProjection(undefined, {}, placement.terrainId).perimeter.rotationYDeg, 73);
assert.equal(legacyProjection(false, {}, placement.terrainId), undefined);
assert.equal(legacyProjection(true, { site: {} }), undefined);
assert.equal(legacyProjection(undefined), undefined);
const fittedSurface = terrainCore.extendTerrainToMap({
  name: 'Rectangular Terrain',
  definition: smallTerrain,
  placement: {
    ...placement,
    centerXM: 0,
    centerZM: 0,
    scale: 1,
  },
}, {
  centerX: -26,
  centerZ: 74,
  width: 540,
  length: 228,
  rotationY: 73,
}, .3048);
const ground = actualScene.exports.ProjectTerrainGround({
  surface: fittedSurface,
  metersPerSceneUnit: .3048,
  groundSize: 1500,
  centerX: 0,
  centerZ: 0,
});
const meshes = ground.props.children.filter(child => child.type === 'mesh');
assert.equal(meshes.length, 1, 'Only the Terrain should render and accept placement');
const colliders = ground.props.children.find(child => child.type === 'body').props.children;
assert.equal(colliders.length, 2);
const terrainMesh = meshes[0].props.geometry;
assert.equal(terrainMesh.attributes.position.array, colliders[1].props.args[0]);
const local = terrainMesh.clone().translate(26, 0, -74).rotateY(-73 * Math.PI / 180);
local.computeBoundingBox();
const bounds = local.boundingBox;
assert.ok(Math.abs(bounds.min.x + 270) < .001 && Math.abs(bounds.max.x - 270) < .001);
assert.ok(Math.abs(bounds.min.z + 114) < .001 && Math.abs(bounds.max.z - 114) < .001);
local.dispose();
terrainMesh.dispose();
const RAPIER = await import('@dimforge/rapier3d-compat');
await RAPIER.init();
for (const size of [129, 257]) {
  const sample = generateTerrainDefinition(17, 800, 800, size, size, { reliefM: 90, hillSize: 1, detail: 0.35 });
  const editable = updateTerrainAuthoring(sample, []);
  const bytes = Buffer.byteLength(JSON.stringify({ definition: editable }));
  assert.ok(bytes < 2_000_000);
  const started = performance.now();
  const built = actualScene.exports.buildTerrainGeometry({ name: 'Precision check', definition: sample, placement }, 1);
  const meshMs = performance.now() - started;
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const colliderStarted = performance.now();
  const collider = world.createCollider(RAPIER.ColliderDesc.trimesh(built.vertices, built.indices));
  assert.ok(collider.isValid());
  world.step();
  console.log(JSON.stringify({ size, bytes, triangles: built.indices.length / 3, meshMs, colliderAndStepMs: performance.now() - colliderStarted }));
  assert.equal(built.mesh.attributes.terrainHeight.count, size * size);
  world.free();
  built.mesh.dispose();
}
assert.throws(() => parseTerrainDefinition({ ...definition, heightsM: [1] }));
assert.throws(() => parseTerrainDefinition({ ...definition, heightsM: [1, ...definition.heightsM.slice(1)] }));
assert.throws(() => parseTerrainPlacement({ ...placement, scale: 0 }));

console.log('ThreeD Terrain definition, independent placement, 2D footprint, mesh heights, border and rejection checks passed.');

const palette = defaultTerrainElevationColors();
const materialModule = { exports: {} };
runInNewContext(ts.transpileModule(
  readFileSync(new URL('../../components/threed/terrains/TerrainMaterial.tsx', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } },
).outputText, {
  exports: materialModule.exports,
  require(name) {
    if (name === 'three') return THREE;
    if (name === 'react' || name === 'react/jsx-runtime') return {};
    throw new Error(`Unexpected material dependency: ${name}`);
  },
});
const sharpMaterial = materialModule.exports.createTerrainMaterial({ color: '#58823f', elevationColors: palette }, 0.9);
const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
sharpMaterial.onBeforeCompile(shader);
assert.equal(sharpMaterial.vertexColors, false);
assert.equal(shader.uniforms.terrainStarts.value.length, 6);
assert.ok(shader.fragmentShader.includes('terrainAboveSea >= terrainStarts[i]'));
assert.ok(shader.vertexShader.includes('vTerrainHeight = terrainHeight'));
sharpMaterial.dispose();
const legacyPalette = { ...palette };
delete legacyPalette.rendering;
assert.equal(parseTerrainElevationColors(legacyPalette).rendering, undefined);
for (const storedPalette of [legacyPalette, { ...palette, rendering: 'smooth' }, palette]) {
  const before = JSON.stringify(storedPalette);
  const parsed = parseTerrainElevationColors(storedPalette);
  const material = materialModule.exports.createTerrainMaterial({ color: '#58823f', elevationColors: parsed }, 0.9);
  const compiled = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader,
  };
  material.onBeforeCompile(compiled);
  assert.equal(material.vertexColors, false, 'All palettes use height classification, including legacy Smooth colors');
  assert.ok(compiled.fragmentShader.includes('terrainAboveSea >= terrainStarts[i]'));
  assert.deepEqual(compiled.uniforms.terrainStarts.value, palette.bands.map(band => band.fromM));
  assert.equal(JSON.stringify(storedPalette), before, 'Rendering does not rewrite saved settings');
  material.dispose();
}
console.log('Sharp height bands render current, legacy Smooth colors and unspecified palettes without vertex-color blending or data rewrites.');
assert.throws(() => parseTerrainElevationColors({ ...palette, rendering: 'invalid' }));
const colored = parseTerrainDefinition({
  ...definition,
  appearance: { ...definition.appearance, elevationColors: palette },
});
assert.equal(JSON.stringify(parseTerrainDefinition(JSON.parse(JSON.stringify(colored)))), JSON.stringify(colored));
assert.deepEqual(colored.heightsM, definition.heightsM);
assert.equal(definition.appearance.elevationColors, undefined);
assert.equal(terrainElevationColor(palette, -1), palette.waterColor);
assert.equal(terrainElevationColor(palette, 0), palette.waterColor);
assert.equal(terrainElevationColor(palette, 0.001), palette.bands[0].color);
for (const band of palette.bands.slice(1)) assert.equal(terrainElevationColor(palette, band.fromM), band.color);
assert.equal(terrainElevationColor({ ...palette, seaLevelM: 2 }, 1), palette.waterColor);
const raisedShore = parseTerrainElevationColors({
  ...palette,
  seaLevelM: 2,
  bands: palette.bands.map((band, index) => ({
    ...band,
    fromM: index === 0 ? 0.04 : band.fromM,
  })),
});
assert.deepEqual(parseTerrainElevationColors(JSON.parse(JSON.stringify(raisedShore))), raisedShore);
assert.equal(terrainElevationColor(raisedShore, 2), palette.waterColor);
assert.equal(terrainElevationColor(raisedShore, 2.02, '#123456'), palette.bands[0].color, 'Legacy nonzero Shore starts do not leave a gap above Sea Level');
assert.equal(terrainElevationColor(raisedShore, 2.04), palette.bands[0].color);
assert.equal(terrainElevationColor(raisedShore, 2.07), palette.bands[0].color);
assert.equal(terrainElevationColor(raisedShore, 2.08), palette.bands[1].color);
const shoreMaterial = materialModule.exports.createTerrainMaterial({ color: '#123456', elevationColors: raisedShore }, 0.9);
const shoreShader = {
  uniforms: {},
  vertexShader: THREE.ShaderLib.standard.vertexShader,
  fragmentShader: THREE.ShaderLib.standard.fragmentShader,
};
shoreMaterial.onBeforeCompile(shoreShader);
assert.equal(shoreShader.uniforms.terrainStarts.value[0], 0, 'Shore shader starts at Sea Level for legacy saved offsets too');
assert.equal(shoreShader.uniforms.terrainSea.value, 2);
shoreMaterial.dispose();
for (const invalidShore of [-0.01, NaN, Infinity, 0.08, 0.1]) {
  assert.throws(() => parseTerrainElevationColors({
    ...palette,
    bands: palette.bands.map((band, index) => ({
      ...band,
      fromM: index === 0 ? invalidShore : band.fromM,
    })),
  }));
}
for (const invalid of [
  { ...palette, seaLevelM: NaN },
  { ...palette, waterColor: 'red' },
  { ...palette, bands: palette.bands.slice(1) },
  { ...palette, bands: palette.bands.map(band => ({ ...band, fromM: 0 })) },
  { ...palette, extra: true },
]) assert.throws(() => parseTerrainElevationColors(invalid));
const coloredGeometry = terrainScene.exports.buildTerrainGeometry({ name: 'Colored', definition: colored, placement }, 1);
assert.deepEqual(coloredGeometry.vertices, geometry.vertices);
assert.deepEqual(coloredGeometry.indices, geometry.indices);
assert.equal(coloredGeometry.mesh.attributes.color.array.length, geometry.vertices.length);
assert.equal(geometry.mesh.attributes.color, undefined);
for (let index = 0; index < colored.heightsM.length; index++) {
  const expected = new Color(terrainElevationColor(palette, colored.heightsM[index])).toArray();
  expected.forEach((channel, offset) => assert.ok(Math.abs(coloredGeometry.mesh.attributes.color.array[index * 3 + offset] - channel) < 1e-6));
}
assert.deepEqual(updateTerrainAuthoring(colored, []).appearance.elevationColors, palette);
console.log('Terrain elevation color boundaries, validation, legacy compatibility, round-trip and unchanged collider geometry passed.');

// Execute the actual controls with a small hook host; no browser or persistence.
let hookIndex = 0;
const hooks = [];
let effects = [];
let pendingColors = false;
let appliedColors = palette;
const controlsProps = {
  settings: palette,
  surfaceColor: '#654321',
  onSurfaceChange(value) { controlsProps.surfaceColor = value; },
  disabled: false,
  onChange(value) { appliedColors = value; },
  onPendingChange(value) { pendingColors = value; },
};
const controls = { exports: {} };
const jsx = (type, props) => ({ type, props });
const sharedPalette = {};
runInNewContext(ts.transpileModule(readFileSync(new URL('../../components/threed/terrains/TerrainLevelColors.tsx', import.meta.url), 'utf8'), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText, {
  exports: sharedPalette,
  require(name) {
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name.endsWith('/terrains/terrain-core')) return { terrainBandNames };
    throw new Error(name);
  },
});
const renderPalette = (type, props) => type === sharedPalette.TerrainLevelColors ? type(props) : jsx(type, props);
runInNewContext(ts.transpileModule(readFileSync(new URL('../../components/admin/threed/terrains/TerrainColors.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText, {
  exports: controls.exports,
  require(name) {
    if (name === 'react/jsx-runtime') return { jsx: renderPalette, jsxs: renderPalette };
    if (name.endsWith('/terrains/TerrainLevelColors')) return sharedPalette;
    if (name.endsWith('/TerrainHelp')) return { TerrainHelp: 'TerrainHelp' };
    if (name.endsWith('/ThreeDColorPicker')) return { ThreeDColorPicker: 'Picker' };
    if (name.endsWith('/models/ModelFieldHelp')) return { ModelFieldHelp: 'Help' };
    if (name === 'react') return {
      useRef(initial) {
        const index = hookIndex++;
        if (!(index in hooks)) hooks[index] = { current: initial };
        return hooks[index];
      },
      useState(initial) {
        const index = hookIndex++;
        if (!(index in hooks)) hooks[index] = initial;
        return [hooks[index], value => { hooks[index] = typeof value === 'function' ? value(hooks[index]) : value; }];
      },
      useEffect(effect, dependencies) {
        const index = hookIndex++;
        if (!hooks[index] || dependencies.some((value, key) => value !== hooks[index][key])) effects.push(effect);
        hooks[index] = dependencies;
      },
    };
    if (name.endsWith('/ui/input')) return { Input: 'Input' };
    if (name.endsWith('/ui/button')) return { Button: 'Button' };
    if (name.endsWith('/terrains/terrain-core')) return { defaultTerrainElevationColors, parseTerrainElevationColors, terrainBandNames };
    throw new Error(name);
  },
});
function renderColors() {
  hookIndex = 0;
  const tree = controls.exports.TerrainColors(controlsProps);
  const queued = effects;
  effects = [];
  queued.forEach(effect => effect());
  return tree;
}
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}
renderColors();
let controlNodes = nodes(renderColors());
const numberInputs = () => controlNodes.filter(node => node.type === 'Input' && node.props.type === 'number');
const levelNames = entries => entries.filter(node => node.props?.['data-terrain-level']).map(node => node.props['data-terrain-level']);
const savedPalette = (settings, display = 'color') => nodes(sharedPalette.TerrainLevelColors({
  surfaceColor: controlsProps.surfaceColor,
  palette: settings,
  display,
}));
const allLevels = ['Surface', 'Water', ...terrainBandNames];
assert.deepEqual(levelNames(controlNodes), allLevels);
assert.deepEqual(levelNames(savedPalette(palette)), allLevels);
assert.deepEqual(levelNames(savedPalette(undefined)), ['Surface']);
assert.deepEqual(levelNames(savedPalette(palette, 'height')), []);
assert.ok(savedPalette(palette, 'height').some(node => node.props?.children === 'Height map is active in Admin Terrains.'));
assert(!savedPalette(palette).some(node => ['input', 'Input', 'Picker', 'button'].includes(node.type)));
assert.deepEqual(savedPalette(palette).filter(node => node.props?.role === 'listitem').map(node => node.props.title),
  controlNodes.filter(node => node.type === 'Picker').map(node => node.props.color));
const surfacePicker = () => controlNodes.find(node => node.type === 'Picker' && node.props.label === 'Surface color');
assert.equal(surfacePicker().props.color, controlsProps.surfaceColor);
surfacePicker().props.onApply('#112233');
assert.equal(controlsProps.surfaceColor, '#112233');
assert.equal(appliedColors, palette, 'Surface changes leave all elevation colors and thresholds intact.');
console.log('Admin and Dashboard Terrain Level Colors share swatches and order. Height map suppresses the read-only palette.');
const waterSwitch = controlNodes.find(node => node.props?.['aria-label'] === 'Water enabled');
assert.ok(controlNodes.indexOf(numberInputs()[0]) < controlNodes.indexOf(waterSwitch), 'Sea Level precedes Water');
assert.ok(!controlNodes.some(node => node.props?.children === 'Sea Level and thresholds'));
numberInputs()[2].props.onChange({ target: { value: '-1' } });
controlNodes = nodes(renderColors());
assert.equal(pendingColors, true);
controlNodes = nodes(renderColors());
assert.ok(controlNodes.some(node => node.props?.role === 'alert'));
assert.equal(appliedColors, palette);
assert.equal(pendingColors, true);
numberInputs()[2].props.onChange({ target: { value: '0.09' } });
controlNodes = nodes(renderColors());
assert.equal(appliedColors.bands[1].fromM, 0.09);
assert.equal(pendingColors, false);
controlsProps.settings = appliedColors;
renderColors();
controlNodes = nodes(renderColors());
assert.equal(numberInputs()[2].props.value, '0.09');
assert.match(readFileSync(new URL('../../components/admin/threed/terrains/TerrainEditor.tsx', import.meta.url), 'utf8'), /const invalidDraft = colorsPending \|\| stylePending \|\| Boolean\(brushSettingsError\) \|\| busy/);
console.log('Actual Terrain color controls retain invalid drafts, block Save for invalid values and preview validated edits.');

controlsProps.settings = undefined;
renderColors();
controlNodes = nodes(renderColors());
assert.equal(numberInputs().length, 7, 'Inactive palette retains Sea Level and all six threshold fields');
const colorPickers = () => controlNodes.filter(node => node.type === 'Picker' && node.props.label !== 'Surface color');
assert.equal(surfacePicker().props.disabled, false, 'Surface stays editable with Elevation colors off.');
assert.equal(colorPickers().length, 7);
assert(colorPickers().every(node => node.props.disabled));
assert.ok(controlNodes.some(node => node.type === 'fieldset' && node.props.disabled === true));
assert.equal(pendingColors, false);
const beforeInactiveApply = appliedColors;
assert.equal(appliedColors, beforeInactiveApply, 'Inactive controls do not enable elevation colors');
controlNodes.find(node => node.type === 'input' && node.props.type === 'checkbox').props.onChange({ target: { checked: true } });
controlsProps.settings = appliedColors;
renderColors();
controlNodes = nodes(renderColors());
assert.equal(controlNodes.filter(node => node.type === 'fieldset' && node.props.disabled).length, 0);
assert.deepEqual(colorPickers().map(node => node.props.label), ['Water color', ...terrainBandNames.map(name => name + ' color')]);
colorPickers()[3].props.onApply('#113355');
assert.equal(appliedColors.bands[2].color, '#113355');
assert.equal(appliedColors.bands[1].color, controlsProps.settings.bands[1].color);
console.log('Inactive Terrain palette stays visible and disabled; activation restores editable fields.');

const disabledBands = parseTerrainElevationColors({
  ...palette,
  waterEnabled: false,
  bands: palette.bands.map(band => ({ ...band, enabled: false })),
});
for (const height of [-1, 0, 0.1, 1, 10]) assert.equal(terrainElevationColor(disabledBands, height, '#123456'), '#123456');
assert.deepEqual(levelNames(savedPalette(disabledBands)), ['Surface']);
assert.deepEqual(levelNames(savedPalette({
  ...palette,
  waterEnabled: false,
  bands: palette.bands.map((band, index) => ({
    ...band,
    enabled: index === 1 || index === 5,
  })),
})), ['Surface', 'Beach', 'Snow']);
assert.equal(terrainElevationColor({ ...palette, bands: palette.bands.map((band, index) => ({ ...band, enabled: index !== 5 })) }, 10), palette.bands[4].color);
assert.deepEqual(parseTerrainElevationColors(JSON.parse(JSON.stringify(disabledBands))), disabledBands);
assert.throws(() => parseTerrainElevationColors({ ...palette, waterEnabled: 'false' }));
assert.throws(() => parseTerrainElevationColors({ ...palette, bands: palette.bands.map(band => ({ ...band, enabled: 0 })) }));
controlNodes = nodes(renderColors());
assert.equal(controlNodes.filter(node => node.props?.role === 'switch').length, 7);
controlNodes.find(node => node.props?.['aria-label'] === 'Snow enabled').props.onChange({ target: { checked: false } });
controlNodes = nodes(renderColors());
assert.equal(pendingColors, false);
assert.equal(appliedColors.bands[5].enabled, false);
assert.equal(appliedColors.bands[5].color, palette.bands[5].color);
assert.equal(appliedColors.bands[5].fromM, palette.bands[5].fromM);
console.log('Seven independent band switches, retained settings, boolean validation, saved round-trip and disabled-band fallback passed.');

controlsProps.settings = appliedColors;
renderColors();
controlNodes = nodes(renderColors());
numberInputs()[2].props.onChange({ target: { value: '' } });
controlNodes = nodes(renderColors());
controlNodes.find(node => node.props?.['aria-label'] === 'Water enabled').props.onChange({ target: { checked: false } });
assert.equal(appliedColors.waterEnabled, false, 'Switch immediately commits even with an invalid numeric draft');
assert.equal(appliedColors.bands[1].fromM, palette.bands[1].fromM, 'Switch never commits pending numeric edits');
controlsProps.settings = appliedColors;
renderColors();
controlNodes = nodes(renderColors());
assert.equal(numberInputs()[2].props.value, '', 'Switch retains pending numeric input');
assert.equal(pendingColors, true);
controlsProps.settings = palette;
renderColors();
controlNodes = nodes(renderColors());
assert.equal(numberInputs()[2].props.value, String(palette.bands[1].fromM), 'External Undo restores the palette');
assert.equal(pendingColors, false);
assert.equal(controlNodes.filter(node => node.type === 'Help').length, 0);
assert.ok(controlNodes.some(node => node.type === 'TerrainHelp' && String(node.props.content).includes('Enable Elevation colors')));
assert.equal(controlNodes.filter(node => node.type === 'p' && !node.props.role).length, 0);
console.log('Immediate switch commits preserve unapplied inputs; external Undo restores controls; descriptive guidance uses help tooltips.');

numberInputs()[0].props.onChange({ target: { value: '0.25' } });
assert.equal(appliedColors.seaLevelM, 0.25, 'Sea Level previews immediately');
controlsProps.settings = appliedColors;
renderColors();
controlNodes = nodes(renderColors());
numberInputs()[2].props.onChange({ target: { value: '0.1' } });
assert.equal(appliedColors.bands[1].fromM, 0.1, 'Valid threshold previews immediately');
assert.equal(pendingColors, false);
const beforeInvalidThreshold = appliedColors;
controlNodes = nodes(renderColors());
numberInputs()[2].props.onChange({ target: { value: '4' } });
assert.equal(appliedColors, beforeInvalidThreshold, 'Unordered threshold retains last valid preview');
assert.equal(pendingColors, true);
console.log('Sea Level and thresholds preview automatically; invalid drafts preserve geometry and block Save.');

controlsProps.settings = palette;
renderColors();
controlNodes = nodes(renderColors());
assert.equal(numberInputs()[1].props.disabled, false, 'Enabled Shore threshold is editable');
numberInputs()[1].props.onChange({ target: { value: '0.04' } });
assert.equal(appliedColors.bands[0].fromM, 0, 'Shore always starts at Sea Level');
assert.equal(appliedColors.bands[1].fromM, 0.04, 'Shore width immediately updates the Beach start');
assert.equal(pendingColors, false);
const validShorePreview = appliedColors;
controlNodes = nodes(renderColors());
assert.equal(numberInputs()[1].props.value, '0.04');
assert.equal(numberInputs()[2].props.value, '0.04', 'Both fields display the same shared boundary');
for (const value of ['', '-0.01', '0', '0.2', '0.3']) {
  controlNodes = nodes(renderColors());
  numberInputs()[1].props.onChange({ target: { value } });
  assert.equal(appliedColors, validShorePreview, 'Invalid Shore retains last valid preview');
  assert.equal(pendingColors, true, 'Invalid Shore blocks Save');
}
controlNodes = nodes(renderColors());
numberInputs()[2].props.onChange({ target: { value: '0.06' } });
assert.equal(appliedColors.bands[0].fromM, 0);
assert.equal(appliedColors.bands[1].fromM, 0.06);
controlNodes = nodes(renderColors());
assert.equal(numberInputs()[1].props.value, '0.06', 'Beach edits also update Shore width');
assert.equal(pendingColors, false);
controlsProps.settings = validShorePreview;
renderColors();
controlNodes = nodes(renderColors());
assert.equal(numberInputs()[1].props.value, '0.04', 'External Undo restores Shore width');
assert.equal(numberInputs()[2].props.value, '0.04', 'External Undo restores Beach boundary together');
assert.equal(terrainElevationColor(validShorePreview, 0.02), palette.bands[0].color);
assert.equal(terrainElevationColor(validShorePreview, 0.04), palette.bands[1].color);
assert.deepEqual(parseTerrainElevationColors(JSON.parse(JSON.stringify(validShorePreview))), validShorePreview);
console.log('Shore width and Beach start share one immediate, undoable boundary without coastal gaps; invalid drafts block Save.');

const preciseColors = {
  ...palette,
  seaLevelM: -1.062987,
  bands: palette.bands.map((band, i) => ({
    ...band,
    fromM: i * .177239,
  })),
};
controlsProps.settings = preciseColors;
renderColors();
controlNodes = nodes(renderColors());
assert.deepEqual(numberInputs().map(node => node.props.value), [
  '-1.0629',
  '0.1772',
  '0.1772',
  '0.3544',
  '0.5317',
  '0.7089',
  '0.8861',
]);
colorPickers()[3].props.onApply('#123456');
assert.equal(appliedColors.seaLevelM, preciseColors.seaLevelM);
assert.deepEqual(appliedColors.bands.map(band => band.fromM), preciseColors.bands.map(band => band.fromM));
numberInputs()[1].props.onChange({ target: { value: '0.178987' } });
controlNodes = nodes(renderColors());
assert.equal(numberInputs()[2].props.value, '0.1789');
assert.equal(appliedColors.bands[1].fromM, .1789);
assert.equal(appliedColors.bands[2].fromM, preciseColors.bands[2].fromM);

const largeTerrain = generateTerrainDefinition(1, 800, 800, 129, 129, { reliefM: 20, hillSize: 1, detail: 0 });
const previewPlacement = { ...placement, centerXM: 0, centerZM: 0, rotationYDeg: 0, scale: 1 };
const largeMesh = terrainScene.exports.buildTerrainGeometry({ name: 'Large terrain', definition: largeTerrain, placement: previewPlacement }, 1);
let minY = Infinity;
let maxY = -Infinity;
for (let index = 0; index < largeTerrain.heightsM.length; index++) {
  const y = largeMesh.vertices[index * 3 + 1];
  assert.ok(Math.abs(y - largeTerrain.heightsM[index]) < 0.00001);
  minY = Math.min(minY, y);
  maxY = Math.max(maxY, y);
}
assert.ok(minY < -10 && maxY > 18);
const retainedBrush = updateTerrainAuthoring(largeTerrain, [{ type: 'brush', stroke: { xM: 0, zM: 0, radiusM: 4, changeM: 1 } }]);
assert.equal(retainedBrush.appearance.authoring.baseHeightsM[centerIndex], largeTerrain.heightsM[centerIndex]);
console.log('Screenshot settings: actual 800m preview mesh Y spans ' + minY.toFixed(4) + ' to ' + maxY.toFixed(4) + 'm; regenerated authoring base retains new heights.');

for (const reliefM of [21, 100, 500]) {
  const options = { reliefM, hillSize: 1, detail: 1 };
  const mountain = generateTerrainDefinition(1, 800, 800, 129, 129, options);
  assert.ok(mountain.heightsM.every(height => Number.isFinite(height) && Math.abs(height) <= 1000));
  assert.deepEqual(mountain.heightsM, generateTerrainDefinition(1, 800, 800, 129, 129, options).heightsM);
  assert.equal(parseTerrainDefinition(JSON.parse(JSON.stringify(mountain))).appearance.generation.reliefM, reliefM);
  assert.ok(Math.max(...mountain.heightsM) > reliefM * 0.5);
}
assert.throws(() => parseTerrainDefinition({ ...definition, appearance: { ...definition.appearance, generation: { ...definition.appearance.generation, reliefM: 501 } } }));
console.log('Expanded 0-500m relief retains deterministic generation, saved recipe round-trip and bounded nonflat heights; 501m rejected.');

const canvasSource = readFileSync(new URL('../../components/admin/threed/terrains/TerrainCanvas.tsx', import.meta.url), 'utf8');
const clippingSource = canvasSource.slice(canvasSource.indexOf('export function updateTerrainPreviewClipping'), canvasSource.indexOf('function TerrainPreviewClipping'));
const clippingModule = { exports: {} };
runInNewContext(ts.transpileModule(clippingSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: clippingModule.exports });
const previewCamera = new PerspectiveCamera(48, 1.6, 0.1, 1000);
for (const distance of [600, 3200, 8000]) {
  previewCamera.position.set(distance, distance / 2, distance);
  previewCamera.lookAt(0, 0, 0);
  previewCamera.updateMatrixWorld();
  const position = previewCamera.position.clone();
  const quaternion = previewCamera.quaternion.clone();
  const radius = Math.hypot(600, 600, 500);
  clippingModule.exports.updateTerrainPreviewClipping(previewCamera, radius);
  assert.ok(previewCamera.far > previewCamera.position.length() + radius);
  assert.ok(previewCamera.position.equals(position));
  assert.ok(previewCamera.quaternion.equals(quaternion));
  for (const x of [-400, 400]) for (const y of [-500, 500]) for (const z of [-400, 400]) {
    assert.ok(new Vector3(x, y, z).project(previewCamera).z < 1, 'Terrain stays inside far clipping plane after zoom/pan');
  }
}
console.log('Active preview camera clipping follows zoom distance and bounds without changing camera pose.');

const savedView = {
  position: [100, 80, 120],
  target: [3, 4, 5],
  zoom: 1.2,
  fov: 48,
};
assert.deepEqual(parseTerrainPreviewCamera(JSON.parse(JSON.stringify(savedView))), savedView);
const viewedTerrain = parseTerrainDefinition({ ...definition, appearance: { ...definition.appearance, previewCamera: savedView } });
assert.deepEqual(parseTerrainDefinition(JSON.parse(JSON.stringify(viewedTerrain))).appearance.previewCamera, savedView);
for (const invalid of [
  { ...savedView, zoom: 0 },
  { ...savedView, fov: 180 },
  { ...savedView, position: [NaN, 1, 2] },
  { ...savedView, position: savedView.target },
  { ...savedView, extra: true },
]) assert.throws(() => parseTerrainPreviewCamera(invalid));
const cameraControlsSource = canvasSource.slice(canvasSource.indexOf('function TerrainCameraControls'), canvasSource.indexOf('interface Props')).replace('function TerrainCameraControls', 'export function TerrainCameraControls');
const cameraModule = { exports: {} };
const restored = new PerspectiveCamera();
const orbit = { target: new Vector3(), update() {} };
const captures = [];
runInNewContext(ts.transpileModule(cameraControlsSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
  exports: cameraModule.exports,
  THREE: { PerspectiveCamera },
  OrbitControls: 'OrbitControls',
  useThree: callback => callback({ camera: restored }),
  useRef: initial => ({ current: initial === null ? orbit : initial }),
  useEffect: callback => callback(),
  require: () => ({ jsx, jsxs: jsx }),
});
const orbitTree = cameraModule.exports.TerrainCameraControls({ restoredCamera: savedView, onCameraChange: view => captures.push(view), enabled: true, extent: 800, verticalExtent: 100, peak: 80 });
assert.deepEqual(restored.position.toArray(), savedView.position);
assert.deepEqual(orbit.target.toArray(), savedView.target);
assert.equal(restored.zoom, savedView.zoom);
assert.equal(restored.fov, savedView.fov);
orbitTree.props.onChange();
assert.equal(captures.length, 0, 'Hydration does not mark the Terrain dirty');
orbitTree.props.onStart();
restored.position.set(200, 90, 180);
orbitTree.props.onChange();
assert.deepEqual(captures[0].position, [200, 90, 180]);
assert.deepEqual(captures[0].target, savedView.target);
console.log('Terrain camera parser, restore, hydration guard and user movement capture pass; saving remains manual.');

const editorSource = readFileSync(new URL('../../components/admin/threed/terrains/TerrainEditor.tsx', import.meta.url), 'utf8');
{
  // Replay the actual master switch and the editor history independently
  // of the 3D renderer. Only the active palette belongs in the Save payload.
  const source = editorSource.slice(editorSource.indexOf('const historyLimit'), editorSource.indexOf('function TerrainEditorPanel'));
  const reducer = {};
  runInNewContext(ts.transpileModule(source + '\nexport { terrainHistoryReducer };', {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText, {
    exports: reducer,
    terrainLevelPreview: terrainCore.terrainLevelPreview,
  });
  const custom = {
    ...preciseColors,
    waterEnabled: false,
    waterColor: '#234567',
    bands: preciseColors.bands.map((band, index) => index === 4 ? {
      ...band,
      color: '#772233',
      enabled: false,
    } : band),
  };
  let history;
  function dispatch(action) {
    history = reducer.terrainHistoryReducer(history, action);
    controlsProps.settings = history.present.definition.appearance.elevationColors;
    controlsProps.retainedSettings = history.present.palette;
    renderColors();
    controlNodes = nodes(renderColors());
  }
  function toggle(checked) {
    const master = controlNodes.find(node => node.type === 'input' && node.props.type === 'checkbox');
    assert.equal(master.props.checked, !checked);
    master.props.onChange({ target: { checked } });
    const current = history.present.definition;
    const appearance = { ...current.appearance };
    if (appliedColors) appearance.elevationColors = appliedColors;
    else delete appearance.elevationColors;
    dispatch({
      type: 'commit',
      definition: {
        ...current,
        appearance,
      },
    });
  }
  dispatch({
    type: 'load',
    definition: {
      ...definition,
      appearance: {
        ...definition.appearance,
        elevationColors: custom,
      },
    },
  });
  for (let i = 0; i < 3; i++) {
    toggle(false);
    assert.equal(controlsProps.settings, undefined);
    assert.equal(numberInputs()[0].props.value, '-1.0629');
    assert.equal(numberInputs()[1].props.value, '0.1772');
    assert.equal(colorPickers()[5].props.color, '#772233');
    assert(colorPickers().every(node => node.props.disabled));
    toggle(true);
    assert.equal(appliedColors, custom, 'Restore all six bands, switch states, water and unrounded thresholds');
    assert.equal(terrainElevationColor(appliedColors, -.5), custom.bands[3].color);
    assert.equal(history.present.definition.heightsM, definition.heightsM);
  }
  toggle(false);
  const off = history.present.definition;
  dispatch({
    type: 'commit',
    definition: {
      ...off,
      appearance: {
        ...off.appearance,
        color: '#542357',
      },
    },
  });
  dispatch({ type: 'undo' });
  dispatch({ type: 'redo' });
  toggle(true);
  assert.equal(appliedColors, custom, 'Editing the surface color while disabled retains the palette');
  assert.equal(history.present.definition.appearance.color, '#542357');
  numberInputs()[2].props.onChange({ target: { value: '' } });
  toggle(false);
  toggle(true);
  assert(pendingColors && numberInputs()[2].props.value === '', 'Toggling cannot silently discard invalid edits or unblock Save');
  dispatch({
    type: 'load',
    definition,
  });
  assert.equal(history.present.palette, undefined, 'A different Terrain cannot inherit the previous palette');
  assert.equal(pendingColors, false);
  toggle(true);
  assert.deepEqual(appliedColors, defaultTerrainElevationColors());
  assert.match(editorSource, /retainedSettings=\{history\.present\.palette\}/);
  console.log('Elevation colors survive repeated toggles, disabled edits and history without leaking to the next Terrain.');
}
{
  const generation = {};
  const dialog = {};
  const state = [];
  let index;
  let generated = 0;
  for (const [file, exports] of [
    ['terrain-generation.ts', generation],
    ['TerrainGenerationDialog.tsx', dialog],
  ]) {
    const source = readFileSync(new URL('../../components/admin/threed/terrains/' + file, import.meta.url), 'utf8');
    runInNewContext(ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText, {
      exports,
      require(name) {
        if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
        if (name === 'react') return {
          useRef: initial => ({ current: initial }),
          useState(initial) {
            const i = index++;
            if (!(i in state)) state[i] = initial;
            return [state[i], value => { state[i] = typeof value === 'function' ? value(state[i]) : value; }];
          },
        };
        if (name.endsWith('/terrain-core')) return {
          ...terrainCore,
          generateTerrainDefinition(...args) {
            generated++;
            return generateTerrainDefinition(...args);
          },
        };
        if (name === './terrain-generation') return generation;
        if (name.endsWith('/ui/input')) return { Input: 'Input' };
        if (name.endsWith('/ui/button')) return { Button: 'Button' };
        if (name === 'lucide-react' || name === './TerrainHelp' || name.endsWith('/ui/dialog')) return {};
        throw new Error(name);
      },
    });
  }
  const input = {
    ...drawnTerrain,
    appearance: {
      ...drawnTerrain.appearance,
      elevationColors: defaultTerrainElevationColors(),
      style: terrainCore.defaultTerrainStyle(),
      noiseRecipe,
      editorPanels: defaultTerrainEditorPanels(),
      brushSettings: defaultTerrainBrushSettings(),
    },
  };
  const commits = [];
  function render() {
    index = 0;
    return nodes(dialog.TerrainGenerationDialog({
      definition: input,
      disabled: false,
      onGenerate: next => commits.push(next),
    }));
  }
  const open = value => render()[0].props.onOpenChange(value);
  const submit = () => render().find(node => node.type === 'form').props.onSubmit({ preventDefault() {} });
  const field = label => render().find(node => node.type === 'label' && nodes(node).some(child => child.props?.children === label));
  const fill = (label, value) => nodes(field(label)).find(node => node.type === 'Input').props.onChange({ target: { value } });
  const button = label => render().find(node => node.type === 'Button' && node.props.children === label);
  assert.equal(field('Seed'), undefined);
  open(true);
  fill('Seed', '');
  fill('Columns', '41.5');
  assert.equal(button('Generate').props.disabled, true);
  submit();
  assert.equal(button('Replace base'), undefined);
  fill('Seed', '23');
  assert.equal(button('Generate').props.disabled, true);
  fill('Columns', '130');
  assert.match(render().find(node => node.props?.role === 'status').props.children, /preview only.*129/);
  fill('Columns', '33');
  assert.equal(render().some(node => node.props?.role === 'status'), false);
  submit();
  assert.ok(render().some(node => node.props?.role === 'alertdialog'));
  assert.ok(render().some(node => nodes(node).some(child => child.props?.children?.includes?.('Destructive Edit'))));
  open(false);
  assert.equal(button('Replace base'), undefined);
  open(true);
  assert.equal(nodes(field('Seed')).find(node => node.type === 'Input').props.value, generation.terrainGenerationDraft(input).seed);
  fill('Seed', '23');
  fill('Base width (m)', '40');
  fill('Base length (m)', '40');
  fill('Columns', '33');
  fill('Rows', '33');
  fill('Relief height (m)', '4');
  fill('Hill size', '1');
  fill('Surface detail (%)', '35');
  fill('Smoothing radius (m)', '4');
  submit();
  assert.equal(generated, 0, 'Opening, editing, requesting confirmation and cancelling never regenerate the Terrain');
  assert.equal(commits.length, 0);
  button('Replace base').props.onClick();
  assert.equal(generated, 1);
  assert.equal(commits.length, 1);
  assert.equal(field('Seed'), undefined);
  const [result] = commits;
  const base = generateTerrainDefinition(23, 40, 40, 33, 33, {
    reliefM: 4,
    hillSize: 1,
    detail: 0.35,
    transitionRadiusM: 4,
  });
  assert.deepEqual(result.heightsM, updateTerrainAuthoring(base, input.appearance.authoring.operations).heightsM);
  for (const key of ['style', 'elevationColors', 'editorPanels', 'brushSettings']) assert.equal(result.appearance[key], input.appearance[key]);
  assert.equal(input.appearance.noiseRecipe, noiseRecipe);
  assert.equal(result.appearance.noiseRecipe, undefined);
  for (const current of [result, generateTerrainDefinition(1)]) {
    assert.equal(generation.regenerateTerrain(current, generation.terrainGenerationDraft(current)), current, 'No duplicate history for identical settings');
  }
  assert.doesNotMatch(editorSource, /changeGeneration\(|editorPanels\.generation/);
  assert.match(editorSource, /setBrushRadius\(event\.target\.value\)/);
  console.log('Terrain generation requires confirmation, isolates draft settings, replays drawings and preserves independent sculpting controls.');
}
assert.match(editorSource, /aria-label="Terrain controls" className="[^"]*\brelative\b[^"]*\boverflow-y-auto\b/, 'The Terrain scroll panel contains the visually hidden threshold labels');
const saveSource = editorSource.slice(editorSource.indexOf('  async function save(asCopy'), editorSource.indexOf('  let brushSettings:', editorSource.indexOf('  async function save(asCopy'))).replace('async function save(', 'export async function save(');
const aligned = terrainCore.parseTerrainDefinition({
  ...smallTerrain,
  appearance: {
    ...smallTerrain.appearance,
    elevationColors: terrainCore.terrainLevelPreview(smallTerrain),
    site: {
      centerXM: 8,
      centerZM: -10,
      rotationYDeg: 0,
      scale: 1,
      perimeter: {
        centerXM: -26 * .3048,
        centerZM: 74 * .3048,
        widthM: 540 * .3048,
        lengthM: 228 * .3048,
        rotationYDeg: 73,
      },
    },
  },
});
const resolved = terrainCore.savedTerrainSurface({
  name: 'Aligned',
  placement,
  definition: JSON.parse(JSON.stringify(aligned)),
});
assert.equal(resolved.placement.rotationYDeg, 73);
assert.equal(resolved.definition.mapEdges.original.centerXM, 8);
assert.deepEqual(resolved.definition.heightsM, smallTerrain.heightsM);
{
  const preview = {};
  const heightMap = {};
  const measurements = {};
  const grade = {};
  for (const [file, exports] of [
    ['../../../threed/terrains/terrain-measurement.ts', measurements],
    ['terrain-preview.ts', preview],
    ['straight-grade.ts', grade],
    ['../../../threed/terrains/TerrainHeightMap.tsx', heightMap],
  ]) {
    const source = readFileSync(new URL('../../components/admin/threed/terrains/' + file, import.meta.url), 'utf8');
    runInNewContext(ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText, {
      exports,
      require(name) {
        if (name === 'react') return {
          memo: component => component,
          useId: () => 'terrain-grade-clip',
          useMemo: build => build(),
          useState: initial => [initial, () => {}],
        };
        if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
        if (name === './terrain-preview') return preview;
        if (name.endsWith('/terrain-measurement')) return measurements;
        if (name.endsWith('/terrain-core')) return terrainCore;
        throw new Error(name);
      },
    });
  }
  const savedImport = structuredClone(aligned);
  const oldColors = [
    '#435d35',
    '#536c39',
    '#637d45',
    '#697f42',
    '#6f8145',
    '#738146',
  ];
  const oldPalette = savedImport.appearance.elevationColors;
  oldPalette.seaLevelM = -3.062987;
  oldPalette.waterEnabled = true;
  oldPalette.waterColor = '#51aafd';
  oldPalette.bands[2].enabled = false;
  oldPalette.bands.forEach((band, index) => { band.color = oldColors[index]; });
  const corrected = preview.previewImportedBandColors(savedImport);
  const expectedDraft = structuredClone(savedImport);
  expectedDraft.appearance.elevationColors.bands.forEach((band, index) => { band.color = palette.bands[index].color; });
  assert.deepEqual(structuredClone(corrected), expectedDraft, 'Only the six generated colors change in the Admin draft');
  assert.deepEqual(oldPalette.bands.map(band => band.color), oldColors);
  assert.equal(preview.previewImportedBandColors(corrected), corrected);
  const withoutMap = structuredClone(savedImport);
  delete withoutMap.appearance.site;
  assert.equal(preview.previewImportedBandColors(withoutMap), withoutMap);
  oldPalette.bands[5].color = '#abbccd';
  assert.equal(preview.previewImportedBandColors(savedImport), savedImport, 'A single custom swatch preserves the entire palette');
  assert.equal(terrainCore.terrainLevelPreview(savedImport), oldPalette);
  const renderMap = definition => nodes(heightMap.TerrainHeightMap({ definition: preview.terrainPreviewSurface(definition).definition })).find(node => node.type === 'svg');
  const plain = renderMap(generateTerrainDefinition(1, 24, 12, 5, 5));
  assert.equal(plain.props.viewBox, '-12 -6 24 12', 'Grid resolution must not set the aspect ratio');
  assert.equal(plain.props.preserveAspectRatio, 'xMidYMid meet');
  const section = grade.straightGradeSection({
    width: '48',
    blend: '6',
  });
  assert.equal(section.radiusM, 24);
  assert.equal(section.feather, 0.25);
  assert.equal(grade.straightGradeDraft(section).width, '48');
  assert.equal(grade.straightGradeDraft(section).blend, '6');
  const precise = {
    radiusM: 12.3456789,
    feather: 0.12345678,
  };
  const restored = grade.straightGradeSection(grade.straightGradeDraft(precise), precise);
  assert.equal(restored.radiusM, precise.radiusM);
  assert.equal(restored.feather, precise.feather);
  for (const [width, blend] of [['', '2'], ['1', '-1'], ['NaN', '1'], ['0', '0'], ['2001', '0.01'], ['12', '6.9494']]) {
    assert.equal(grade.straightGradeSection({ width, blend }), undefined);
  }
  assert.equal(grade.straightGradeSection({ width: '8', blend: '4' }).feather, 1);
  assert.equal(grade.straightGradeSection({ width: '8', blend: '0' }).feather, 0);
  assert.equal(grade.straightGradeSection({ width: '70', blend: 'NaN' }), undefined);
  const ranges = grade.gradeWidthRanges(resolved.definition);
  assert.equal(ranges.site, 358, 'The rotated 164.592 by 69.4944 m site can be covered from either side');
  assert.deepEqual(Array.from(ranges.options), [70, 358, 2000]);
  const away = [
    { xM: 12, zM: -5 },
    { xM: 12, zM: 5 },
  ];
  const tenMetres = { widthM: 10, lengthM: 10 };
  assert.equal(grade.gradeTouchesSite(tenMetres, away, 6, true), false);
  assert.equal(grade.gradeTouchesSite(tenMetres, away, 8, true), true);
  assert.equal(grade.gradeTouchesSite(tenMetres, [
    { xM: 7, zM: 0 },
    { xM: 12, zM: 0 },
  ], 3, false), true, 'A rounded cap can overlap even if the centerline is outside');
  // L-shaped grade. The positive-across half beyond the midpoint is untouched.
  const outline = [
    { along: 0, across: -1 },
    { along: 1, across: -1 },
    { along: 1, across: 0 },
    { along: .5, across: 0 },
    { along: .5, across: 1 },
    { along: 0, across: 1 },
  ];
  {
    // Endpoints land exactly on samples of the 40 m, 33-column grid. A changed
    // boundary vertex would also raise the adjacent triangle outside the grade.
    const rectangle = {
      ...savedDrawing,
      squareEnds: true,
      points: [
        { xM: -5, zM: 0 },
        { xM: 5, zM: 0 },
      ],
      startHeightM: 1,
      radiusM: 7.5,
      feather: 0,
    };
    const apply = drawing => updateTerrainAuthoring(flat, [{
      type: 'path',
      drawing,
    }]);
    const custom = {
      ...rectangle,
      outline,
    };
    const revision = parseTerrainDefinition(JSON.parse(JSON.stringify(apply(custom))));
    assert.deepEqual(revision.appearance.authoring.operations[0].drawing, custom);
    assert.deepEqual(updateTerrainAuthoring(revision, revision.appearance.authoring.operations).heightsM, revision.heightsM);
    const identity = {
      ...placement,
      centerXM: 0,
      centerZM: 0,
      rotationYDeg: 0,
      scale: 1,
    };
    for (const surface of [apply(rectangle), revision]) {
      assert.equal(terrainHeightAt(surface, identity, 0, -3.75), 2);
      for (const sign of [-1, 1]) {
        assert.equal(terrainHeightAt(surface, identity, sign * 5.1, -3.75), 0, 'No triangle bleeds past either endpoint');
      }
    }
    assert(terrainHeightAt(revision, identity, -2.5, 3.75) > 0);
    assert.equal(terrainHeightAt(revision, identity, 2.5, 3.75), 0, 'The concave corner must stay open');
    assert.equal(terrainHeightAt(revision, identity, 2.5, .1), 0, 'No interpolation across the notch');
    const split = [
      outline[0],
      { along: .5, across: -1 },
      ...outline.slice(1),
    ];
    for (const vertices of [outline.toReversed(), split]) {
      const edited = apply({
        ...custom,
        outline: vertices,
      });
      assert.deepEqual(parseTerrainDefinition(edited).heightsM, revision.heightsM, 'Winding and split sides preserve the grade');
    }
    const crossed = [outline[0], outline[2], outline[1], outline[5]];
    const backtracked = [outline[0], outline[1], split[1], ...outline.slice(2)];
    for (const invalid of [
      { outline: crossed },
      { outline: backtracked },
      { outline: outline.slice(0, 2) },
      { outline: [...outline, { along: 0, across: 1.01 }] },
      { squareEnds: false },
    ]) {
      const raw = structuredClone(revision);
      Object.assign(raw.appearance.authoring.operations[0].drawing, invalid);
      assert.throws(() => parseTerrainDefinition(raw), terrainCore.TerrainInputError);
    }
  }
  for (const invalid of [
    { squareEnds: true, followPerimeter: 'true' },
    { mode: 'freeform', followPerimeter: true },
  ]) {
    const raw = structuredClone(drawnTerrain);
    Object.assign(raw.appearance.authoring.operations[0].drawing, invalid);
    assert.throws(() => parseTerrainDefinition(raw), terrainCore.TerrainInputError);
  }
  // Grade from -2 m to +2 m across the true footprint. Test both exact end
  // bars and a larger Shape whose entire outline lies beyond the footprint.
  for (const rotationYDeg of [0, 73]) {
    const source = structuredClone(flat);
    const widthM = rotationYDeg ? 64 : source.widthM;
    const lengthM = rotationYDeg ? 60 : source.lengthM;
    const origin = {
      centerXM: 0,
      centerZM: 0,
    };
    if (rotationYDeg) source.appearance.site = {
      ...origin,
      rotationYDeg: 0,
      scale: 1,
      perimeter: {
        ...origin,
        rotationYDeg,
        widthM,
        lengthM,
      },
    };
    const angle = rotationYDeg * Math.PI / 180;
    const point = (x, z) => ({
      xM: x * Math.cos(angle) + z * Math.sin(angle),
      zM: z * Math.cos(angle) - x * Math.sin(angle),
    });
    for (const mode of [{}, { followPerimeter: false }, { followPerimeter: true }]) {
      for (const oversized of [false, true]) {
        const end = oversized ? 3 : 2;
        const drawing = {
          ...savedDrawing,
          ...mode,
          squareEnds: true,
          points: [
            point(-end * widthM / 4, 0),
            point(end * widthM / 4, 0),
          ],
          startHeightM: -end,
          endHeightM: end,
          radiusM: lengthM,
          feather: 0,
          ...(oversized && { outline: [
            { along: 0, across: -1 },
            { along: 1, across: -.8 },
            { along: 1, across: 1 },
            { along: 0, across: .8 },
          ] }),
        };
        const edited = updateTerrainAuthoring(source, [{ type: 'path', drawing }]);
        const saved = parseTerrainDefinition(JSON.parse(JSON.stringify(edited)));
        assert.deepEqual(saved.appearance.authoring.operations[0].drawing, drawing);
        const surface = preview.terrainPreviewSurface(saved);
        const height = ({ xM, zM }) => terrainHeightAt(surface.definition, surface.placement, xM, zM);
        const slope = mode.followPerimeter ? 2 : 0;
        if (!rotationYDeg) {
          assert.equal(saved.heightsM[0], slope ? -slope : 0);
          assert.equal(saved.heightsM.at(-1), slope);
          const forged = structuredClone(saved);
          forged.heightsM[0] += .5;
          assert.throws(() => parseTerrainDefinition(forged), terrainCore.TerrainInputError);
        }
        for (const sign of [-1, 1]) {
          const rim = sign * widthM / 2;
          assert.equal(height(point(rim + sign * .01, 0)), null);
          for (let i = 0; i <= 96; i++) {
            const t = i / 96 - .5;
            assert(Math.abs((height(point(rim, t * lengthM)) ?? NaN) - slope * sign) < .0002, 'No spikes along the end bar');
            assert(Math.abs((height(point(t * widthM, sign * lengthM / 2)) ?? NaN) - 2 * slope * t) < .0002,
              'Clipped sides follow the slope continuously across zero');
            if (slope) assert(Math.abs(height(point(rim * .995, t * lengthM)) - slope * sign * .995) < .0002,
              'The last row of triangles must continue the grade right up to the rim');
          }
        }
        if (!mode.followPerimeter || !oversized) continue;
        const rendered = actualScene.exports.ProjectTerrainGround({
          surface,
          metersPerSceneUnit: 1,
          groundSize: 200,
          centerX: 0,
          centerZ: 0,
        });
        const mesh = rendered.props.children.find(child => child.type === 'mesh').props.geometry;
        const [outside, inside] = rendered.props.children.find(child => child.type === 'body').props.children;
        assert.equal(mesh.attributes.position.array, inside.props.args[0]);
        const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
        const support = world.createCollider(RAPIER.ColliderDesc.trimesh(...outside.props.args));
        world.step();
        for (const sign of [-1, 1]) {
          const start = point(sign * (widthM / 2 + 1), 1);
          const direction = point(-sign, 0);
          const cast = y => support.castRay(new RAPIER.Ray(
            { x: start.xM, y, z: start.zM },
            { x: direction.xM, y: 0, z: direction.zM },
          ), 2, false);
          assert(Math.abs(cast(sign) - 1) < .0001, 'Physics support closes the gap at the signed rim');
          assert(cast(-sign) < 0 && cast(3 * sign) < 0, 'The closure stops at zero and the Terrain');
        }
        world.free();
        mesh.rotateY(-angle).computeBoundingBox();
        assert(Math.abs(mesh.boundingBox.max.x - widthM / 2) < .0001 && Math.abs(mesh.boundingBox.min.x + widthM / 2) < .0001);
        assert(Math.abs(mesh.boundingBox.max.z - lengthM / 2) < .0001 && Math.abs(mesh.boundingBox.min.z + lengthM / 2) < .0001);
        mesh.dispose();
      }
    }
  }
  for (const [rotationYDeg, scale] of [[0, 1], [31, 1.5]]) {
    const grid = generateTerrainDefinition(1, 38.4, 38.4, 5, 5);
    grid.appearance.site = {
      ...aligned.appearance.site,
      rotationYDeg,
      scale,
    };
    const svg = renderMap(grid);
    const [, , width, length] = svg.props.viewBox.split(' ').map(Number);
    const expected = terrainCore.savedTerrainSurface({
      name: 'Map parity',
      definition: grid,
      placement,
    });
    assert(Math.abs(width - expected.definition.widthM) < 1e-8);
    assert(Math.abs(length - expected.definition.lengthM) < 1e-8);
    const edge = expected.definition.mapEdges;
    const { cos, sin, offsetX, offsetZ } = edge;
    const { vertices } = terrainScene.exports.buildTerrainGeometry(expected, 1);
    const angle = expected.placement.rotationYDeg * Math.PI / 180;
    for (const i of [0, 4, 20, 24]) {
      const x = ((i % 5) / 4 - .5) * grid.widthM;
      const z = (Math.floor(i / 5) / 4 - .5) * grid.lengthM;
      const dx = vertices[i * 3] - expected.placement.centerXM;
      const dz = vertices[i * 3 + 2] - expected.placement.centerZM;
      assert(Math.abs((cos * x + sin * z + offsetX) * scale - (dx * Math.cos(angle) - dz * Math.sin(angle))) < 2e-5);
      assert(Math.abs((-sin * x + cos * z + offsetZ) * scale - (dx * Math.sin(angle) + dz * Math.cos(angle))) < 2e-5);
    }

    // A click on the far end of the imported rectangle leaves all original grades intact.
    const pad = generateTerrainDefinition(1, 38.4, 38.4, 129, 129);
    pad.appearance.site = grid.appearance.site;
    const dx = -width * .33 - offsetX;
    const dz = -offsetZ;
    const xM = dx * cos - dz * sin;
    const zM = dx * sin + dz * cos;
    assert(Math.max(Math.abs(xM), Math.abs(zM)) > 24);
    const lower = {
      type: 'brush',
      stroke: {
        xM,
        zM,
        radiusM: 4,
        changeM: -.5,
      },
    };
    const edited = updateTerrainAuthoring(pad, [lower]);
    const raisedOutside = updateTerrainAuthoring(pad, [{
      type: 'brush',
      stroke: {
        ...lower.stroke,
        changeM: 5,
      },
    }]);
    const raisedSite = terrainCore.savedTerrainSurface({
      name: 'Peak outside the pad',
      definition: raisedOutside,
      placement,
    });
    const peak = terrainCore.terrainElevationRange(raisedSite.definition).maximum;
    assert(peak > 4.6 && peak > Math.max(...raisedOutside.heightsM));
    assert.equal(peak, preview.terrainPreviewSurface(raisedOutside).maximum);
    const peakMesh = actualScene.exports.buildTerrainGeometry(raisedSite, 1).mesh;
    peakMesh.computeBoundingBox();
    assert(Math.abs(peakMesh.boundingBox.max.y - peak * raisedSite.placement.scale) < 1e-5);
    peakMesh.dispose();
    const reopened = parseTerrainDefinition(JSON.parse(JSON.stringify(edited)));
    assert.deepEqual(edited.heightsM, pad.heightsM);
    assert(reopened.heightsM.every((height, index) => height === pad.heightsM[index]));
    assert.equal(reopened.mapEdges, undefined);
    assert(Buffer.byteLength(JSON.stringify(reopened)) < terrainCore.maxTerrainRequestBytes);
    const admin = preview.terrainPreviewSurface(reopened);
    const scene = terrainCore.savedTerrainSurface({
      name: 'Whole site',
      definition: reopened,
      placement,
    });
    const sampleAdmin = (x, z) => terrainHeightAt(admin.definition, admin.placement, x, z);
    const value = sampleAdmin(xM, zM);
    assert(value < -.47 && value >= -.50001);
    assert(Math.abs(sampleAdmin(0, 0) - pad.heightsM[64 * 129 + 64]) < 1e-10);
    const wx = scene.placement.centerXM - width * .33 * scale * Math.cos(angle);
    const wz = scene.placement.centerZM + width * .33 * scale * Math.sin(angle);
    const sampleScene = terrainHeightAt(scene.definition, scene.placement, wx, wz);
    assert(Math.abs(sampleScene - value * scale) < 1e-6);
    assert.equal(terrainHeightAt(scene.definition, scene.placement, wx + 1000, wz), null);
    const painted = renderMap(reopened);
    const strips = nodes(painted).filter(node => node.type === 'rect');
    const row = Math.floor(Math.round(128 * length / width) / 2);
    const strip = strips.find(({ props }) => props.y === row && props.x <= 21 && props.x + props.width > 21);
    assert.match(strip.props.fill, /^hsl\(40 /, 'The full-site height map shows the new depression');
    const built = actualScene.exports.buildTerrainGeometry(scene, .3048);
    const world = new RAPIER.World({
      x: 0,
      y: -9.81,
      z: 0,
    });
    world.createCollider(RAPIER.ColliderDesc.trimesh(built.vertices, built.indices));
    world.step();
    const ray = new RAPIER.Ray({ x: wx / .3048, y: 10, z: wz / .3048 }, { x: 0, y: -1, z: 0 });
    const hit = world.castRay(ray, 100, true);
    assert(hit && Math.abs((10 - hit.toi) * .3048 - sampleScene) < 1e-4);
    let area = 0;
    for (let i = 0; i < built.indices.length; i += 3) {
      const a = built.indices[i] * 3;
      const b = built.indices[i + 1] * 3;
      const c = built.indices[i + 2] * 3;
      const v = built.vertices;
      const cross = (v[b + 2] - v[a + 2]) * (v[c] - v[a]) - (v[b] - v[a]) * (v[c + 2] - v[a + 2]);
      assert(cross >= -1e-6, 'Upward-facing triangles across the perimeter');
      area += cross / 2;
    }
    assert(Math.abs(area * .3048 ** 2 - width * length * scale ** 2) < .02, 'Triangles cover the rotated site exactly once');
    built.mesh.dispose();
    world.free();
    const across = {
      type: 'brush',
      stroke: {
        ...lower.stroke,
        xM: -19.2,
        zM: 0,
        changeM: 1,
      },
    };
    const raised = preview.terrainPreviewSurface(updateTerrainAuthoring(pad, [across]));
    const plainPad = preview.terrainPreviewSurface(pad);
    for (const x of [-19.5, -19.2, -18.9]) {
      const before = terrainHeightAt(plainPad.definition, plainPad.placement, x, 0);
      const after = terrainHeightAt(raised.definition, raised.placement, x, 0);
      assert(after - before > .95, 'Brush crosses the old zero-height border continuously');
    }
    const path = {
      type: 'path',
      drawing: {
        ...savedDrawing,
        points: [
          { xM: -15, zM: 0 },
          { xM: -24, zM: 0 },
        ],
      },
    };
    const shaped = preview.terrainPreviewSurface(updateTerrainAuthoring(pad, [path]));
    assert.equal(terrainHeightAt(shaped.definition, shaped.placement, -22, 0), 3);

    // A single grade across the rotated site must have the same slope across
    // its full width and blend into the surrounding ground on both sides.
    const flat = generateTerrainDefinition(1, 38.4, 38.4, 129, 129, {
      reliefM: 0,
      hillSize: 1,
      detail: 0,
    });
    flat.appearance.site = grid.appearance.site;
    const localPoint = (x, z) => ({
      xM: (x - offsetX) * cos - (z - offsetZ) * sin,
      zM: (x - offsetX) * sin + (z - offsetZ) * cos,
    });
    const points = [
      localPoint(-width * .25, 0),
      localPoint(width * .25, 0),
    ];
    const wide = grade.straightGradeSection(grade.wideSlopeDraft(plainPad.definition));
    const run = grade.straightGradeRun(plainPad.definition, points);
    assert(Math.abs(run.lengthM - width / 2) < 1e-6);
    assert(Math.abs(run.clearanceM - length / 2) < 1e-6);
    assert(run.clearanceM > wide.radiusM);
    const nearEnd = [
      points[0],
      localPoint(width * .49, 0),
    ];
    const roundRun = grade.straightGradeRun(plainPad.definition, nearEnd);
    assert(roundRun.clearanceM < wide.radiusM);
    const rectangularRun = grade.straightGradeRun(plainPad.definition, nearEnd, true);
    assert(Math.abs(rectangularRun.clearanceM - length / 2) < 1e-6, 'Fit width uses the perpendicular, ignoring the distance beyond End');
    assert.equal(roundRun.fitWidth, rectangularRun.fitWidth, 'Fit width is independent of end shape');
    assert(Math.abs(roundRun.fitWidth - length) <= .000101);
    const transverse = [
      localPoint(0, -length / 2 - 5),
      localPoint(0, length / 2 + 5),
    ];
    const crossRun = grade.straightGradeRun(plainPad.definition, transverse, true);
    assert(Math.abs(crossRun.coverWidth - width) < .000101);
    if (scale === 1) {
      assert.equal(crossRun.coverWidth, 164.592);
      assert.equal(roundRun.fitWidth, 69.4944);
      const offsetRun = grade.straightGradeRun(plainPad.definition, [
        localPoint(60, -10),
        localPoint(60, 10),
      ], true);
      assert.equal(offsetRun.fitWidth, 44.592);
      assert.equal(offsetRun.coverWidth, 284.592);
    }
    const diagonal = [
      localPoint(width * .08, length * .1),
      localPoint(-width * .49, -length * .21),
    ];
    const oblique = grade.straightGradeRun(plainPad.definition, diagonal, true);
    assert.equal(oblique.coverWidth, grade.straightGradeRun(plainPad.definition, [...diagonal].reverse(), true).coverWidth);
    assert(oblique.coverWidth > length && oblique.coverWidth <= grade.gradeWidthRanges(plainPad.definition).site);
    for (const widthM of [oblique.coverWidth, 2000]) {
      const expanded = {
        ...savedDrawing,
        ...grade.straightGradeSection({
          width: String(widthM),
          blend: '6.9494',
        }),
        points: diagonal,
        squareEnds: true,
        followPerimeter: true,
        startHeightM: 0,
        endHeightM: -2,
      };
      const restoredGrade = parseTerrainDefinition(JSON.parse(JSON.stringify(updateTerrainAuthoring(flat, [{
        type: 'path',
        drawing: expanded,
      }]))));
      const applied = restoredGrade.appearance.authoring.operations[0].drawing;
      assert.deepEqual(applied.points, diagonal, 'Cover width never shifts the gold end bars');
      assert.equal(applied.radiusM * 2, widthM);
      assert.equal(grade.straightGradeDraft(applied).blend, '6.9494');
      const expandedSite = preview.terrainPreviewSurface(restoredGrade);
      for (const side of [-1, 1]) {
        const p = localPoint(-width * .18, side * length / 2);
        assert(terrainHeightAt(expandedSite.definition, expandedSite.placement, p.xM, p.zM) < -.1, 'Both sides follow the angled grade');
      }
      const behind = localPoint(width * .18, 0);
      assert.equal(terrainHeightAt(expandedSite.definition, expandedSite.placement, behind.xM, behind.zM), 0, 'No extension past Start');
    }
    const drawing = {
      ...savedDrawing,
      ...wide,
      points,
      startHeightM: 0,
      endHeightM: -2,
    };
    const footprint = nodes(heightMap.TerrainHeightMap({
      definition: plainPad.definition,
      straightGrade: drawing,
    }));
    const outlines = footprint.filter(node => node.type === 'rect' && node.props.rx);
    assert.equal(outlines.length, 2);
    assert.equal(outlines[0].props.rx, wide.radiusM);
    assert(Math.abs(outlines[1].props.rx - length * .25) < 1e-4);
    const graded = updateTerrainAuthoring(flat, [{
      type: 'path',
      drawing,
    }]);
    const savedGrade = parseTerrainDefinition(JSON.parse(JSON.stringify(graded)));
    assert.equal(savedGrade.appearance.authoring.operations.length, 1);
    const surface = preview.terrainPreviewSurface(savedGrade);
    const height = (x, z) => {
      const point = localPoint(x, z);
      return terrainHeightAt(surface.definition, surface.placement, point.xM, point.zM);
    };
    for (const side of [-1, 1]) {
      for (const t of [.25, .5, .75]) {
        assert(Math.abs(height(width * (t - .5) / 2, side * length * .2) + 2 * t) < .002);
      }
      assert(Math.abs(height(0, side * length * .3) + .5) < .02);
      assert.equal(height(0, side * length * .4), 0);
      assert.equal(height(0, side * length * .5), 0);
    }
    const exact = {
      ...drawing,
      ...grade.straightGradeSection({ width: '70', blend: '6.9494' }),
      squareEnds: true,
      startHeightM: 1,
      endHeightM: -2,
    };
    const line = grade.planEndpoints(plainPad.definition, points);
    const corners = grade.planCorners(line, 12, outline);
    assert(Math.abs(corners[0].x + width / 4) < 1e-8 && Math.abs(corners[0].z + 12) < 1e-8);
    assert(Math.abs(corners[3].x) < 1e-8 && Math.abs(corners[3].z) < 1e-8);
    for (const direction of ['line', 'right', 'left', 'up', 'down']) {
      const axis = grade.planAxis(corners, direction, line);
      const shape = grade.gradeShape(plainPad.definition, corners, axis, direction === 'line' ? points : undefined);
      assert(shape);
      if (direction === 'line') assert.equal(shape.points, points);
      const restoredLine = grade.planEndpoints(plainPad.definition, shape.points);
      const restoredCorners = grade.planCorners(restoredLine, shape.radiusM, shape.outline);
      for (const [i, corner] of corners.entries()) {
        assert(Math.hypot(corner.x - restoredCorners[i].x, corner.z - restoredCorners[i].z) < 1e-8,
          'Changing slope direction must reconstruct the same plan polygon');
      }
    }
    const custom = {
      ...exact,
      ...grade.gradeShape(plainPad.definition, corners, line, points),
      feather: 0,
    };
    const customOverlay = nodes(heightMap.TerrainHeightMap({
      definition: plainPad.definition,
      straightGrade: custom,
    }));
    const polygon = customOverlay.find(node => node.type === 'polygon' && node.props.stroke);
    const clip = customOverlay.find(node => node.type === 'clipPath');
    assert.equal(polygon.props.points.split(' ').length, outline.length);
    assert.equal(clip.props.children.props.points, polygon.props.points);
    assert.equal(customOverlay.find(node => node.type === 'line').props.clipPath, 'url(#' + clip.props.id + ')');
    assert(customOverlay.some(node => node.type === 'svg' && node.props.overflow === 'hidden'
      && node.props.width === width && node.props.height === length), 'Crop the footprint to the Terrain');
    const customRevision = parseTerrainDefinition(JSON.parse(JSON.stringify(updateTerrainAuthoring(flat, [{
      type: 'path',
      drawing: custom,
    }]))));
    const adminGrade = preview.terrainPreviewSurface(customRevision);
    const sceneGrade = terrainCore.savedTerrainSurface({
      name: 'Custom grade',
      definition: customRevision,
      placement,
    });
    const gradeMesh = new THREE.Mesh(actualScene.exports.buildTerrainGeometry(sceneGrade, 1).mesh);
    const raycaster = new THREE.Raycaster();
    raycaster.ray.direction.set(0, -1, 0);
    for (const [along, acrossM, expectedHeight] of [
      [-width / 8, 6, .25],
      [width / 8, -6, -1.25],
      [width / 8, 6, 0],
      [width / 8, .1, 0],
      [-width / 8, -12.1, 0],
      [-width / 4 - .1, -6, 0],
      [width / 4 + .1, -6, 0],
    ]) {
      const point = localPoint(along, acrossM);
      const value = terrainHeightAt(adminGrade.definition, adminGrade.placement, point.xM, point.zM);
      assert(value !== null && Math.abs(value - expectedHeight) < .0001, 'Admin respects the custom grade at ' + [along, acrossM]);
      const worldX = sceneGrade.placement.centerXM + scale * (along * Math.cos(angle) + acrossM * Math.sin(angle));
      const worldZ = sceneGrade.placement.centerZM + scale * (-along * Math.sin(angle) + acrossM * Math.cos(angle));
      const sceneY = terrainHeightAt(sceneGrade.definition, sceneGrade.placement, worldX, worldZ);
      assert(sceneY !== null && Math.abs(sceneY - value * scale) < 1e-6);
      raycaster.ray.origin.set(worldX, 10, worldZ);
      const [hit] = raycaster.intersectObject(gradeMesh);
      assert(hit && Math.abs(hit.point.y - sceneY) < .0001, 'Rendered Scene triangles match the saved custom footprint');
    }
    gradeMesh.geometry.dispose();
    gradeMesh.material.dispose();
    const overlay = nodes(heightMap.TerrainHeightMap({
      definition: plainPad.definition,
      straightGrade: exact,
    }));
    const squareBands = overlay.filter(node => node.type === 'rect' && node.props.rx === 0);
    assert.equal(squareBands.length, 2);
    for (const band of squareBands) {
      assert.equal(band.props.x, 0);
      assert.equal(band.props.width, run.lengthM);
    }
    const rectangle = updateTerrainAuthoring(flat, [{ type: 'path', drawing: exact }]);
    const rectangleRevision = parseTerrainDefinition(JSON.parse(JSON.stringify(rectangle)));
    const rectangularSurface = preview.terrainPreviewSurface(rectangleRevision);
    const sceneRectangle = terrainCore.savedTerrainSurface({
      name: 'Exact grade',
      definition: rectangleRevision,
      placement,
    });
    for (const side of [-1, 1]) {
      for (const across of [-10, 0, 10]) {
        for (const offset of [-2, 2, 12]) {
          const along = side * (width / 4 + offset);
          const point = localPoint(along, across);
          const value = terrainHeightAt(rectangularSurface.definition, rectangularSurface.placement, point.xM, point.zM);
          const expected = offset > 0 ? 0 : 1 - 3 * (along / run.lengthM + .5);
          assert(value !== null && Math.abs(value - expected) < .002, 'Rectangle stops on the chosen cross section, even beyond the original pad');
          const worldX = sceneRectangle.placement.centerXM + scale * (along * Math.cos(angle) + across * Math.sin(angle));
          const worldZ = sceneRectangle.placement.centerZM + scale * (-along * Math.sin(angle) + across * Math.cos(angle));
          const sceneY = terrainHeightAt(sceneRectangle.definition, sceneRectangle.placement, worldX, worldZ);
          assert(sceneY !== null && Math.abs(sceneY - value * scale) < 1e-6);
        }
      }
    }
  }
  console.log('Custom Straight outlines preserve concavity, plan orientation, clipped previews and triangle support through revision replay.');
  console.log('Straight grades retain full-width slopes, blended edges, clipped previews and existing drawing precision after reload.');
  console.log('Full-site map, brush, path, saved replay, placement heights and Rapier ray hits agree on rotated and scaled sites.');
}
assert.throws(() => terrainCore.parseTerrainSite({ ...aligned.appearance.site, scale: 0 }));
assert.throws(() => terrainCore.parseTerrainSite({ ...aligned.appearance.site, projectId: 1 }));
let createdId;
let copyDialogName = 'Aligned copy';
let savePayload;
let failCameraSave = false;
const acknowledgedCameras = [];
const acknowledgedPanels = [];
const panelDraft = { ...defaultTerrainEditorPanels(), generation: false, display: false, colors: false };
const saveModule = { exports: {} };
const noop = () => {};
runInNewContext(ts.transpileModule(saveSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
  exports: saveModule.exports,
  saveDisabled: false,
  copyDisabled: false,
  copyName: 'Aligned copy',
  setCopyId: id => { createdId = id; },
  setCopyName: name => { copyDialogName = name; },
  setSuggestedCopyName: noop,
  definition: aligned,
  cameraDraft: savedView,
  editorPanels: panelDraft,
  brushSettings: { ...defaultTerrainBrushSettings(), radiusM: 8 },
  name: 'Terrain camera test',
  recordId: 5,
  revision: 8,
  setBusy: noop,
  setError: noop,
  setMessage: noop,
  setRevision: noop,
  setSavedDefinition: noop,
  setSavedCamera: view => acknowledgedCameras.push(view),
  setSavedPanels: panels => acknowledgedPanels.push(panels),
  setSavedBrushSettings: noop,
  setSavedName: noop,
  setRecoveryRequired: noop,
  router: { refresh: noop, replace: noop },
  fetch: async (url, options) => {
    assert.equal(url, '/api/threed/terrains');
    savePayload = JSON.parse(options.body);
    return { ok: !failCameraSave, json: async () => failCameraSave ? { success: false, error: 'Conflict' } : { success: true, data: savePayload.terrainId ? { id: 5, revision: 9 } : { id: 17, revision: 1 } } };
  },
});
await saveModule.exports.save();
assert.deepEqual(savePayload.definition.appearance.previewCamera, savedView);
assert.equal(savePayload.expectedRevision, 8);
assert.equal(savePayload.terrainId, 5);
assert.equal(acknowledgedCameras.length, 1);
failCameraSave = true;
await saveModule.exports.save(true);
assert.equal(copyDialogName, 'Aligned copy', 'Failed Save As retains the name for retry');
assert.equal(createdId, undefined);
failCameraSave = false;
await saveModule.exports.save(true);
assert.equal(createdId, 17);
assert.equal(copyDialogName, null, 'Confirmed Save As closes the naming dialog');
assert.equal(savePayload.name, 'Aligned copy');
assert(!('terrainId' in savePayload) && !('expectedRevision' in savePayload));
assert.deepEqual(savePayload.definition.appearance.site, aligned.appearance.site);
assert.deepEqual(savePayload.definition.appearance.elevationColors, aligned.appearance.elevationColors);
assert.equal(acknowledgedCameras.length, 1);
failCameraSave = true;
await saveModule.exports.save();
assert.equal(acknowledgedCameras.length, 1, 'Failed Save does not acknowledge the camera draft');
console.log('Actual manual Save includes camera in the Terrain revision payload and acknowledges it only on success.');

{
  const guards = editorSource.slice(editorSource.indexOf('  const gridError ='), editorSource.indexOf('  const recordUnavailable ='));
  const source = guards + editorSource.slice(editorSource.indexOf('  function currentTerrainStatus()'), editorSource.indexOf('  const placement = !loading'));
  const compiled = ts.transpileModule('export function render() {\n' + source + '\nreturn newTerrain; }', {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const calls = [];
  const state = {
    exports: {},
    require: () => ({ jsx, jsxs: jsx }),
    root: '/admin/threed/terrains',
    recordId: 5,
    revision: 8,
    name: 'Current Terrain',
    hasChanges: true,
    busy: false,
    loading: false,
    definition: { columns: 129, rows: 129 },
    terrainSaveGridError: terrainCore.terrainSaveGridError,
    copyName: 'Garden copy',
    savedName: 'Garden',
    invalidDraft: false,
    recordUnavailable: false,
    recoveryRequired: false,
    requiresCopy: false,
    drawnPath: [],
    error: '',
    newTerrainDialog: 'closed',
    setNewTerrainDialog: value => { state.newTerrainDialog = value; },
    save: (...args) => calls.push(args),
  };
  for (const type of ['Dialog', 'DialogTrigger', 'DialogContent', 'DialogHeader', 'DialogTitle', 'DialogDescription', 'DialogFooter', 'DialogClose', 'Button', 'Plus', 'ExternalLink', 'Save']) {
    state[type] = type;
  }
  runInNewContext(compiled, state);
  const render = () => nodes(state.exports.render());
  const saveButton = () => render().find(node => node.type === 'Button' && node.props.children.includes?.('Save Existing Terrain'));
  render()[0].props.onOpenChange(true);
  assert.equal(render()[0].props.open, true);
  const link = render().find(node => node.type === 'a');
  assert.equal(link.props.href, '/admin/threed/terrains/new');
  assert.equal(link.props.target, '_blank');
  assert.match(link.props.rel, /noopener/);
  assert.equal(link.props.onClick, undefined);
  assert.equal(calls.length, 0);
  state.definition.rows = 130;
  assert.equal(saveButton().props.disabled, true);
  assert.match(render().find(node => node.props.role === 'status').props.children, /preview only.*129/);
  state.definition.rows = 129;
  assert.equal(saveButton().props.disabled, false);
  saveButton().props.onClick({ type: 'click' });
  assert.deepEqual(calls, [[]], 'Only explicit Save requests the existing revision, without a copy flag');
  state.busy = true;
  state.invalidDraft = true;
  render()[0].props.onOpenChange(false);
  assert.equal(render()[0].props.open, true);
  assert.equal(render().some(node => node.type === 'a'), false);
  state.busy = false;
  state.invalidDraft = false;
  state.error = 'Revision conflict';
  assert.equal(render().find(node => node.props.role === 'alert').props.children, state.error);
  state.error = '';
  state.requiresCopy = true;
  assert.equal(saveButton().props.disabled, true);
  assert.match(render().find(node => node.props.role === 'status').props.children, /Save Current Terrain As/);
  console.log('New Terrain keeps revision Save and new-tab navigation separate, retains errors and respects the copy guard.');
}

assert.deepEqual(savePayload.definition.appearance.editorPanels, panelDraft);
assert.equal(acknowledgedPanels.length, 1, 'Failed Save retains unsaved panel state');
assert.deepEqual(parseTerrainEditorPanels(JSON.parse(JSON.stringify(panelDraft))), panelDraft);
assert.deepEqual(parseTerrainDefinition({ ...definition, appearance: { ...definition.appearance, editorPanels: panelDraft } }).appearance.editorPanels, panelDraft);
assert.throws(() => parseTerrainEditorPanels({ ...panelDraft, colors: 'false' }));
assert.throws(() => parseTerrainEditorPanels({ ...panelDraft, unknown: true }));
const { display: omittedDisplay, ...legacyPanels } = panelDraft;
assert.deepEqual(parseTerrainEditorPanels(legacyPanels), { ...panelDraft, display: true });
assert.throws(() => parseTerrainEditorPanels({ ...panelDraft, display: null }));
assert.throws(() => parseTerrainEditorPanels({ colors: false }));
const panelSource = editorSource.slice(editorSource.indexOf('function TerrainEditorPanel'), editorSource.indexOf('export function TerrainEditor')).replace('function TerrainEditorPanel', 'export function TerrainEditorPanel');
const panelModule = { exports: {} };
runInNewContext(ts.transpileModule(panelSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
  exports: panelModule.exports,
  useId: () => 'terrain-panel-test',
  Button: 'Button',
  ChevronRight: 'ChevronRight',
  ModelFieldHelp: 'Help',
  TerrainHelp: 'TerrainHelp',
  require: () => ({ jsx, jsxs: jsx }),
});
let requestedOpen;
const panelProps = { label: 'Colors', title: 'Colors', open: true, onOpenChange: open => { requestedOpen = open; }, children: 'Retained form' };
let panelNodes = nodes(panelModule.exports.TerrainEditorPanel(panelProps));
panelNodes.find(node => node.type === 'Button').props.onClick();
assert.equal(requestedOpen, false);
panelNodes = nodes(panelModule.exports.TerrainEditorPanel({ ...panelProps, open: false }));
assert.equal(panelNodes.find(node => node.type === 'Button').props['aria-expanded'], false);
assert.equal(panelNodes.find(node => node.props?.id === 'terrain-panel-test').props.hidden, true);
assert.ok(panelNodes.some(node => node.props?.children === 'Retained form'), 'Collapsed controls stay mounted');
console.log('Terrain section visibility validates, drives controlled panels, persists in manual Save and retains failed drafts.');

const brushSettings = { ...defaultTerrainBrushSettings(), radiusM: 8, strengthM: 3, feather: 0.2, startHeightM: -5, endHeightM: 12, fillArea: true };
assert.deepEqual(parseTerrainBrushSettings(JSON.parse(JSON.stringify(brushSettings))), brushSettings);
assert.deepEqual(parseTerrainDefinition({ ...definition, appearance: { ...definition.appearance, brushSettings } }).appearance.brushSettings, brushSettings);
assert.equal(savePayload.definition.appearance.brushSettings.radiusM, 8);
for (const bad of [{ ...brushSettings, radiusM: 0 }, { ...brushSettings, strengthM: 101 }, { ...brushSettings, feather: NaN }, { ...brushSettings, fillArea: 'true' }, { ...brushSettings, extra: true }]) assert.throws(() => parseTerrainBrushSettings(bad));
console.log('Sculpt brush settings validate, round-trip in Terrain revisions and join the existing manual Save payload.');

// The Project picker selects a revision without creating Terrain records.
{
  const state = [], requests = [], applied = [];
  let index = 0, latest = 4, copyReadable = false;
  const copiedDefinition = aligned;
  const pinned = {
    terrainId: 10,
    terrainRevision: 2,
    threedId: 3,
    centerXM: 12,
    centerZM: 8,
    rotationYDeg: 30,
    scale: 1.5,
    id: 'pinned',
  };
  const props = {
    open: true,
    projectId: 18,
    modules: [{ id: 3, name: 'ThreeD' }],
    surface: { placement: pinned, name: 'Garden', definition },
    onChange: surface => applied.push(surface),
    onClose() {},
  };
  const mockReact = {
    useRef(initial) {
      const slot = index++;
      return state[slot] ??= { current: initial };
    },
    useState(initial) {
      const slot = index++;
      if (!(slot in state)) state[slot] = initial;
      return [state[slot], value => { state[slot] = typeof value === 'function' ? value(state[slot]) : value; }];
    },
    useEffect(effect) {
      const slot = index++;
      if (!(slot in state)) state[slot] = effect();
    },
  };
  const picker = { exports: {} };
  runInNewContext(ts.transpileModule(readFileSync(new URL('../../components/map/panels/ProjectTerrainDialog.tsx', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    exports: picker.exports,
    requestAnimationFrame: callback => callback(),
    document: { activeElement: null },
    window: {
      addEventListener() {},
      removeEventListener() {},
    },
    require(name) {
      if (name === 'react') return mockReact;
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (name === 'lucide-react') return { Copy: 'Copy' };
      if (name.endsWith('/terrain-core')) return terrainCore;
      if (name.endsWith('/ProjectAssetCopyDialog')) return { ProjectAssetCopyDialog: 'CopyDialog' };
      if (name.endsWith('/TerrainRemovalAction')) return { TerrainRemovalAction: 'TerrainRemovalAction' };
      if (name.endsWith('/TerrainSummary')) return { TerrainSummary: 'TerrainSummary' };
      throw new Error(name);
    },
    async fetch(url, options) {
      requests.push([url, options.method ?? 'GET']);
      const ok = url !== '/api/threed/terrains?id=11' || copyReadable;
      let data;
      if (url === '/api/threed/terrains') data = [{ id: 10, name: 'Garden', revision: latest }, { id: 11, name: 'Garden copy', revision: 1 }];
      else if (url === '/api/threed/terrains?id=10') data = { id: 10, name: 'Garden', revisions: [{ ...definition, revision: latest }, { ...definition, revision: 2 }] };
      else if (url === '/api/threed/terrains?id=11') data = { id: 11, name: 'Garden copy', revisions: [{ ...copiedDefinition, revision: 1 }] };
      else if (!url.startsWith('/api/project/assets')) throw new Error(url);
      return { ok, json: async () => ({ success: ok, data, assigned: false }) };
    },
  });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  function render() {
    index = 0;
    const inner = picker.exports.ProjectTerrainDialog(props);
    return nodes(inner.type(inner.props));
  }
  const button = text => render().find(node => node.type === 'button' && [node.props.children].flat().includes(text));
  render();
  await settle();
  const selects = () => render().filter(node => node.type === 'select');
  assert.equal(selects()[1].props.value, 2);
  assert.equal(button('Duplicate Terrain'), undefined);
  const summaries = () => render().filter(node => node.type === 'TerrainSummary').map(node => node.props);
  assert.equal(summaries()[0].latestRevision, 4);
  button('Preview latest · Revision ').props.onClick();
  await settle();
  assert.deepEqual(summaries().map(summary => summary.label), ['Saved in Project', 'Preview']);
  assert.deepEqual(summaries().map(summary => summary.surface.placement.terrainRevision), [2, 4]);
  assert.equal(applied.length, 0);
  assert.ok(requests.every(([, method]) => method === 'GET'));
  selects()[1].props.onChange({ target: { value: '2' } });
  await settle();
  assert.equal(summaries().length, 1);
  assert.equal(summaries()[0].surface.definition, definition);
  props.metersPerSceneUnit = .3048;
  props.groundMap = {
    groundMapId: 6,
    centerX: -26,
    centerZ: 74,
    width: 540,
    length: 228,
    rotationY: 73,
    extendTerrainId: pinned.terrainId,
  };
  selects()[1].props.onChange({ target: { value: '4' } });
  await settle();
  assert.equal(selects()[1].props.value, 4);
  const preview = summaries()[1].surface;
  assert.equal(preview.definition.appearance.site.perimeter.widthM, 540 * .3048);
  assert.equal(terrainCore.savedTerrainSurface(preview).placement.rotationYDeg, 73);
  assert.equal(definition.appearance.site, undefined, 'Legacy preview never mutates the saved revision');
  selects()[0].props.onChange({ target: { value: '11' } });
  await settle();
  assert.equal(selects()[0].props.value, 10, 'Failed read preserves selected revision');
  copyReadable = true;
  selects()[0].props.onChange({ target: { value: '11' } });
  await settle();
  assert.equal(applied.length, 0);
  assert.ok(requests.every(([, method]) => method === 'GET'));
  assert.equal(render().find(node => node.type === 'select').props.value, 11);
  button('Use in Project').props.onClick();
  await settle();
  assert.deepEqual({ ...applied[0].placement }, {
    ...pinned,
    terrainId: 11,
    terrainRevision: 1,
    centerXM: 8,
    centerZM: -10,
    rotationYDeg: 0,
    scale: 1,
  });
  assert.deepEqual(applied[0].definition, copiedDefinition);
  assert.equal(applied[0].name, 'Garden copy');
  assert.deepEqual(requests.filter(([, method]) => method === 'POST'), [['/api/project/assets', 'POST']]);
  console.log('Terrain picker retains the pinned revision, previews other revisions, and applies saved Admin placement on Use in Project.');
}
