import assert from 'node:assert/strict';

import {
  NATURALISTIC_LIBRARY_SLUG,
  buildThreeDModelCategoryOptions,
  filterThreeDModelLibrary,
  matchesModelCategory,
// @ts-expect-error Native Node TypeScript imports use explicit extensions.
} from '../services/threed/models/model-library-collections-core.ts';

const soccer = { id: 1, name: 'Soccer', slug: 'soccer', parentId: null };
const farming = { id: 2, name: 'Farming', slug: 'farming', parentId: null };
const farmTools = { id: 3, name: 'Tools', slug: 'tools', parentId: farming.id, ancestors: [farming] };
const soccerTools = { id: 4, name: 'Tools', slug: 'tools', parentId: soccer.id, ancestors: [soccer] };
const watering = { id: 5, name: 'Watering', slug: 'watering', parentId: farmTools.id, ancestors: [farming, farmTools] };
const models = [
  { id: 1, modelName: 'Practice Pitch', categories: [soccer], libraryReadiness: { status: 'ready' as const } },
  { id: 2, modelName: 'Soccer Ball', categories: [soccer, soccerTools, farming], libraryReadiness: { status: 'ready' as const } },
  { id: 3, modelName: 'Farm House', categories: [farming], libraryReadiness: { status: 'needs_configuration' as const } },
  { id: 4, modelName: 'Unassigned Prop', categories: [], libraryReadiness: { status: 'unavailable' as const } },
  { id: 5, modelName: 'Watering Can', categories: [farmTools, watering], libraryReadiness: { status: 'ready' as const } },
];

const options = buildThreeDModelCategoryOptions(models);
const byKey = new Map(options.map(option => [option.slug, option]));
assert.equal(byKey.size, options.length);
assert.equal(byKey.get('starter-objects')?.modelCount, 0);
assert.equal(byKey.get('maps')?.modelCount, 0);
assert.equal(byKey.get('category:1')?.modelCount, 2);
assert.equal(byKey.get('category:2')?.modelCount, 3);
assert.equal(byKey.get('category:3')?.modelCount, 1, 'Direct and inherited assignments count the same Model once');
assert.equal(byKey.get('category:3')?.depth, 1);
assert.match(byKey.get('category:3')?.label ?? '', /Farming.*Tools/);
assert.equal(byKey.get('category:4')?.depth, 1);
assert.match(byKey.get('category:4')?.label ?? '', /Soccer.*Tools/);
assert.equal(byKey.get('category:5')?.depth, 2);
assert.match(byKey.get('category:5')?.path ?? '', /Farming.*Tools.*Watering/);
assert.ok(options.indexOf(byKey.get('category:3')!) < options.indexOf(byKey.get('category:5')!));
assert.deepEqual(filterThreeDModelLibrary(models, 'all', '').map(model => model.id), [1, 2, 3, 4, 5]);
assert.deepEqual(filterThreeDModelLibrary(models, 'category:2', '').map(model => model.id), [2, 3, 5]);
assert.deepEqual(filterThreeDModelLibrary(models, 'category:3', '').map(model => model.id), [5]);
assert.deepEqual(filterThreeDModelLibrary(models, 'category:4', '').map(model => model.id), [2]);
assert.deepEqual(filterThreeDModelLibrary(models, 'category:2', 'can').map(model => model.id), [5]);
assert.equal(matchesModelCategory([watering], 'category:2'), true, 'A leaf alone retains its authorized ancestors');
assert.equal(matchesModelCategory([watering], 'category:999'), false);
assert.deepEqual(filterThreeDModelLibrary(models, 'soccer', '').map(model => model.id), [1, 2]);
assert.deepEqual(filterThreeDModelLibrary(models, 'farming', 'ball').map(model => model.id), [2]);
assert.deepEqual(filterThreeDModelLibrary(models, 'all', 'prop').map(model => model.id), [4]);
console.log('PASS: Model Category hierarchy, unambiguous duplicate names, descendant counts, stable selection, and All Models search.');

const natureCategory = (id: number, slug: string) => ({
  id,
  slug,
  name: slug,
  parentId: null,
});
const trees = natureCategory(31, 'threeds-nature-trees');
const flowers = natureCategory(32, 'threeds-nature-plants-and-flowers');
const naturalistic = natureCategory(33, 'naturalistic');
const libraryModel = (id: number, modelName: string, category: typeof trees) => ({
  id,
  modelName,
  categories: [category],
  libraryReadiness: { status: 'ready' as const },
});
const vegetation = [
  libraryModel(1, 'Design: Tree Birch W Leaves', trees),
  libraryModel(2, 'Design: Tulip', flowers),
  libraryModel(3, 'Synty: Plant Bush 01', flowers),
  libraryModel(4, 'Design: Trunk', trees),
  libraryModel(5, 'Fauna: Tree Frog', trees),
  libraryModel(6, 'Garden Grass', naturalistic),
  {
    ...libraryModel(7, 'Unconfigured', flowers),
    categories: [naturalistic],
    libraryReadiness: { status: 'needs_configuration' as const },
  },
  {
    ...libraryModel(8, 'Environment', naturalistic),
    categories: [naturalistic, natureCategory(34, 'maps')],
  },
];
assert.equal(buildThreeDModelCategoryOptions(vegetation).find(option => option.slug === NATURALISTIC_LIBRARY_SLUG)?.modelCount, 3);
assert.deepEqual(filterThreeDModelLibrary(vegetation, NATURALISTIC_LIBRARY_SLUG, '').map(model => model.id), [1, 2, 6]);
assert.deepEqual(filterThreeDModelLibrary(vegetation, NATURALISTIC_LIBRARY_SLUG, 'BIRCH').map(model => model.id), [1]);
assert.equal(filterThreeDModelLibrary(vegetation, 'all', '').length, vegetation.length);
assert.equal(filterThreeDModelLibrary(vegetation, 'category:32', 'Synty')[0].id, 3);
assert.equal(byKey.has(NATURALISTIC_LIBRARY_SLUG), false, 'An empty collection lets the Library fall back to All Models');
console.log('PASS: Naturalistic collection readiness, search, explicit assignments, and original category access.');
