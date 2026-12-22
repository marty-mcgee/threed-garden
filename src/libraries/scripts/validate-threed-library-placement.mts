import assert from 'node:assert/strict';

import {
  createProjectCharacterLibraryPlacementRequest,
  createProjectFarmBotLibraryPlacementRequest,
  createProjectModelLibraryPlacementRequest,
// @ts-expect-error Node's native TypeScript runner requires the explicit extension.
} from '../services/threed/markers/library-placement-client-core.ts';
import {
  transitionThreeDLibraryWorkspace,
// @ts-expect-error Node's native TypeScript runner requires the explicit extension.
} from '../services/threed/markers/library-workspace-core.ts';
import {
  createThreeDModelLibraryReadiness,
// @ts-expect-error Node's native TypeScript runner requires the explicit extension.
} from '../services/threed/models/model-library-readiness-core.ts';

// @ts-expect-error Native Node TypeScript imports use explicit extensions.
const { createEmptyThreeDModelAdminForm, buildThreeDModelAdminPayload } = await import('../../components/admin/threed/models/model-admin-form-core.ts');
const proceduralForm = { ...createEmptyThreeDModelAdminForm(),
  modelName: 'Soccer Ball: ThreeD Sphere', modelType: 'procedural',
  metadata: '{"fallbackShape":"sphere"}' };
assert.equal(buildThreeDModelAdminPayload(proceduralForm).filePath, '');
assert.equal(buildThreeDModelAdminPayload(proceduralForm).metadata.fallbackShape, 'sphere');
assert.throws(() => buildThreeDModelAdminPayload({ ...proceduralForm, modelType: 'glb' }));
console.log('✓ File-free procedural Models create while imported Models still require a file');

// @ts-expect-error Node's native TypeScript runner requires the explicit extension.
const { buildThreeDModelCategoryOptions, filterThreeDModelLibrary, MAPS_MODEL_CATEGORY_SLUG, STARTER_OBJECTS_CATEGORY_SLUG } = await import('../services/threed/models/model-library-collections-core.ts');
const pot = {
  id: 1,
  modelName: 'Flower Pot',
  modelType: 'glb',
  filePath: 'https://fixture/pot.glb',
  categories: [],
  files: [{ fileSize: 100_000 }],
  libraryReadiness: { status: 'ready' as const },
};
const farm = {
  ...pot,
  id: 2,
  files: [{ fileSize: 15_644_096 }],
  categories: [{ id: 1, slug: 'maps', name: 'Maps', parentId: null }],
};
const missing = { ...pot, id: 3, libraryReadiness: { status: 'unavailable' as const } };
const unknownSize = { ...pot, id: 4, files: [{ fileSize: null }] };
const primitive = { ...pot, id: 5, modelType: 'procedural', filePath: '', files: [] };
const barn = {
  ...pot, id: 6, modelName: 'Synty: Bld Barn 01', modelType: 'fbx',
  filePath: 'https://fixture/SM_Bld_Barn_01.fbx', files: [{ fileSize: 360_304 }],
};
const greenhouse = {
  ...pot, id: 7, categories: [{ id: 2, slug: 'buildings', name: 'Buildings', parentId: null }],
};
const starterCategory = {
  id: 8,
  name: 'Starter Objects',
  slug: STARTER_OBJECTS_CATEGORY_SLUG,
  parentId: null,
  isStarterCategory: true,
};
const wateringCan = { ...pot, id: 8, modelName: 'Synty: Prop Watering Can 01', categories: [starterCategory] };
const mapCategory = farm.categories[0];
const fieldCategory = { id: 9, slug: 'sports-fields', name: 'Sports Fields', parentId: mapCategory.id, ancestors: [mapCategory] };
const categorizedModels = [
  pot, farm, missing, unknownSize, primitive, barn, greenhouse, wateringCan,
  { ...pot, id: 9, categories: [{ ...starterCategory, isStarterCategory: false }] },
  { ...missing, id: 10, categories: [starterCategory] },
  { ...pot, id: 11, categories: [starterCategory, fieldCategory] },
];
assert.deepEqual(filterThreeDModelLibrary(categorizedModels, STARTER_OBJECTS_CATEGORY_SLUG, '').map(model => model.id), [8]);
assert.deepEqual(filterThreeDModelLibrary(categorizedModels, MAPS_MODEL_CATEGORY_SLUG, '').map(model => model.id), [2, 11]);
assert.equal(buildThreeDModelCategoryOptions(categorizedModels).find(category => category.slug === 'category:9')?.isMaps, true);
assert.deepEqual(filterThreeDModelLibrary(categorizedModels, 'buildings', '').map(model => model.id), [7]);
assert.deepEqual(filterThreeDModelLibrary(categorizedModels, 'all', ''), categorizedModels);
assert.equal(buildThreeDModelCategoryOptions(categorizedModels).find(category => category.slug === STARTER_OBJECTS_CATEGORY_SLUG)?.modelCount, 1);

const position = { x: 12.5, y: 3, z: -8.25 };

assert.deepEqual(
  createProjectModelLibraryPlacementRequest({
    projectId: '7',
    threedId: 4,
    model: { id: 15, modelName: 'Environment Model' },
    position,
    scaleMultiplier: 0.02,
    placementRole: 'environment',
  }),
  {
    projectId: 7,
    threedId: 4,
    modelId: 15,
    instanceName: 'Environment Model',
    positionX: 12.5,
    positionY: 3,
    positionZ: -8.25,
    scaleMultiplier: 0.02,
    placementRole: 'environment',
  },
);
console.log('✓ Model Library placement request preserves the established envelope');

assert.deepEqual(
  createProjectCharacterLibraryPlacementRequest({
    projectId: '7',
    threedId: 4,
    character: { id: 9, scaleMultiplier: '1.25' },
    position,
  }),
  {
    markerType: 'characters',
    projectId: 7,
    threedId: 4,
    characterId: 9,
    positionX: 12.5,
    positionY: 3,
    positionZ: -8.25,
    rotation: 0,
    scaleMultiplier: 1.25,
  },
);
console.log('✓ Character Library placement request preserves the established envelope');

assert.deepEqual(
  createProjectFarmBotLibraryPlacementRequest({
    projectId: '7',
    threedId: 4,
    farmBot: { id: 11 },
    draft: {
      widthFeet: '3',
      lengthFeet: '6',
      heightFeet: '3.5',
      color: '#4B5563',
      rotation: '45',
      scale: '0.75',
    },
    position,
  }),
  {
    markerType: 'farmbots',
    projectId: 7,
    threedId: 4,
    farmbotId: 11,
    widthFeet: 3,
    lengthFeet: 6,
    heightFeet: 3.5,
    scale: 0.75,
    color: '#4B5563',
    positionX: 12.5,
    positionY: 3,
    positionZ: -8.25,
    rotation: 45,
  },
);
console.log('✓ FarmBot Library placement request preserves the established envelope');

assert.equal(transitionThreeDLibraryWorkspace(null, 'models', true), 'models');
assert.equal(transitionThreeDLibraryWorkspace('models', 'characters', true), 'characters');
assert.equal(transitionThreeDLibraryWorkspace('characters', 'models', false), 'characters');
assert.equal(transitionThreeDLibraryWorkspace('characters', 'characters', false), null);
console.log('✓ Library workspace permits exactly one active Library');

const configuredFbxReadiness = createThreeDModelLibraryReadiness({
  modelType: 'fbx',
  filePath: 'https://assets.example.test/barn.fbx',
  mainModelFileId: 10,
  files: [
    { id: 10, fileType: 'model', filePath: 'https://assets.example.test/barn.fbx' },
    { id: 11, fileType: 'texture', filePath: 'https://assets.example.test/barn.png' },
  ],
  materialAssignments: [{ targetKey: 'mesh:0', channel: 'baseColor' }],
});
assert.deepEqual(configuredFbxReadiness, {
  status: 'ready',
  primaryFileAvailable: true,
  textureAssignmentCount: 1,
  textureFileCount: 1,
  supportingFileCount: 1,
  dependencyStatus: 'available',
  issues: [],
});

const untexturedFbxReadiness = createThreeDModelLibraryReadiness({
  modelType: 'fbx',
  filePath: 'https://assets.example.test/barn.fbx',
  mainModelFileId: 10,
  files: [{ id: 10, fileType: 'model', filePath: 'https://assets.example.test/barn.fbx' }],
  materialAssignments: [],
});
assert.equal(untexturedFbxReadiness.status, 'needs_configuration');
assert.deepEqual(untexturedFbxReadiness.issues, ['missing_texture_source']);

const solidColorObj = {
  modelType: 'obj', filePath: 'https://assets.example.test/ball.obj', mainModelFileId: 20,
  files: [{ id: 20, fileType: 'model', filePath: 'https://assets.example.test/ball.obj' }],
  materialAssignments: [],
};
const savedMtl = { id: 21, fileName: 'ball.MTL', fileType: 'other', filePath: 'https://assets.example.test/ball.mtl' };
const colorOnlyObjReadiness = createThreeDModelLibraryReadiness({ ...solidColorObj, files: [...solidColorObj.files, savedMtl] });
assert.equal(colorOnlyObjReadiness.status, 'ready', 'Saved OBJ solid-color MTLs do not need image textures');
assert.equal(colorOnlyObjReadiness.textureFileCount, 0);
assert.equal(colorOnlyObjReadiness.textureAssignmentCount, 0);
assert.equal(colorOnlyObjReadiness.supportingFileCount, 1);
assert.deepEqual(colorOnlyObjReadiness.issues, []);
for (const invalidMaterial of [
  { ...savedMtl, filePath: '' },
  { ...savedMtl, filePath: 'http://assets.example.test/ball.mtl' },
  { ...savedMtl, filePath: 'file:///ball.mtl' },
  { ...savedMtl, fileName: 'notes.txt' },
  { ...savedMtl, fileType: 'thumbnail' },
]) {
  assert.equal(createThreeDModelLibraryReadiness({ ...solidColorObj, files: [...solidColorObj.files, invalidMaterial] }).status, 'needs_configuration');
}
assert.equal(createThreeDModelLibraryReadiness(solidColorObj).status, 'needs_configuration');
assert.equal(createThreeDModelLibraryReadiness({ ...solidColorObj, mainModelFileId: null, files: [...solidColorObj.files, savedMtl] }).status, 'unavailable');
assert.equal(createThreeDModelLibraryReadiness({ ...solidColorObj, modelType: 'fbx', files: [...solidColorObj.files, savedMtl] }).status, 'needs_configuration', 'An OBJ material library must not bypass FBX texture configuration');
console.log('✓ Solid-color OBJ material sources enable placement without bypassing primary, URL, file-role or FBX guards');

const missingPrimaryReadiness = createThreeDModelLibraryReadiness({
  modelType: 'glb',
  filePath: '',
  mainModelFileId: null,
  files: [],
  materialAssignments: [],
});
assert.equal(missingPrimaryReadiness.status, 'unavailable');
assert.deepEqual(missingPrimaryReadiness.issues, ['missing_primary_file']);
console.log('✓ Model Library readiness distinguishes configured, incomplete, and unavailable assets');

console.log('Validated 5 ThreeD Library placement, workspace, and readiness groups.');

assert.equal(createThreeDModelLibraryReadiness({
  modelType: 'fbx', filePath: 'https://assets.example.test/legacy.fbx', mainModelFileId: null,
  files: [{ id: 99, fileType: 'model', filePath: 'https://assets.example.test/unassigned.fbx' }],
  materialAssignments: [],
}).primaryFileAvailable, false, 'Neither legacy URL nor unassigned Model Files may satisfy primary readiness');
assert.equal(createThreeDModelLibraryReadiness({
  modelType: 'procedural', filePath: '', mainModelFileId: null,
  files: [], materialAssignments: [],
}).status, 'ready', 'File-free procedural shapes are placeable');
assert.equal(createThreeDModelLibraryReadiness({
  modelType: 'glb', filePath: '', mainModelFileId: null,
  files: [], materialAssignments: [],
}).status, 'unavailable', 'Imported Models still need their assigned primary file');


// @ts-expect-error Native Node TypeScript imports use explicit extensions.
const { currentModelAssets, refreshModelMarkerData, currentPlantingModelId } = await import('../services/threed/models/model-snapshot-assets.ts');
const staleSnapshot = { filePath: 'https://example.test/deleted.fbx', files: [{ filePath: 'https://example.test/deleted.png' }], scale: 2 };
const refreshed = { ...staleSnapshot, ...currentModelAssets({ filePath: '', fileSize: null, files: [] }) };
assert.equal(refreshed.filePath, '');
assert.deepEqual(refreshed.files, []);
assert.equal(refreshed.scale, 2);
assert.equal(currentModelAssets(undefined).filePath, '');

// @ts-expect-error Native Node TypeScript imports use explicit extensions.
const { MODEL_FALLBACK_SHAPES, modelFallbackCollisionBounds, readModelFallbackShape, setModelFallbackShape } = await import('../services/threed/models/model-fallback-core.ts');
for (const shape of MODEL_FALLBACK_SHAPES) {
  const metadata = JSON.parse(setModelFallbackShape(JSON.stringify({ runtimeAdapter: 'existing', animationMap: { idle: 'Idle' } }), shape));
  assert.equal(readModelFallbackShape(metadata), shape);
  assert.deepEqual(metadata.animationMap, { idle: 'Idle' });
  assert.equal(metadata.runtimeAdapter, 'existing');
  const restored = Object.assign({ fallbackShape: 'old' }, currentModelAssets({ metadata }));
  assert.equal(restored.fallbackShape, shape);
}
assert.equal(readModelFallbackShape({ fallbackShape: 'invalid' }), 'sphere');
assert.equal(readModelFallbackShape(null), 'sphere');
assert.throws(() => setModelFallbackShape('{broken', 'sphere'));
assert.throws(() => setModelFallbackShape('[]', 'sphere'));
assert.equal(currentModelAssets(undefined).fallbackShape, 'sphere');
console.log('PASS: generic Model fallback choices preserve metadata, reject malformed JSON, and override stale Project preferences');
assert.deepEqual(modelFallbackCollisionBounds('sphere', 1), {
  center: [0, 0.5, 0], halfExtents: [0.5, 0.5, 0.5],
});
assert.deepEqual(modelFallbackCollisionBounds('sphere', 0.6), {
  center: [0, 0.3, 0], halfExtents: [0.3, 0.3, 0.3],
});
assert.equal(modelFallbackCollisionBounds('sphere', 0), null);
assert.equal(modelFallbackCollisionBounds('sphere', Number.NaN), null);
console.log('PASS: file-free sphere bounds match its visible size and grounded center');


// @ts-expect-error Native Node TypeScript imports use explicit extensions.
const { readModelLightBoost, validModelLightBoost, setModelLightBoost } = await import('../services/threed/models/model-lighting-core.ts');
const litMetadata = JSON.parse(setModelLightBoost(JSON.stringify({ fallbackShape: 'box' }), 0.45));
assert.equal(litMetadata.fallbackShape, 'box');
assert.equal(readModelLightBoost(litMetadata), 0.45);
assert.equal(validModelLightBoost({ lightBoost: 1.1 }), false);
assert.equal(readModelLightBoost({ lightBoost: 1.1 }), 0);
assert.equal(refreshModelMarkerData({ modelLightBoost: 0.9 }, 11, { metadata: litMetadata }).modelLightBoost, 0.45);
assert.equal(refreshModelMarkerData({ modelLightBoost: 0.9 }, 11, undefined).modelLightBoost, 0);
// @ts-expect-error Native Node TypeScript imports use explicit extensions.
const { applyModelLightBoost } = await import('../services/threed/models/model-lighting-material.ts');
const THREE = await import('three');
const sharedMaterial = new THREE.MeshStandardMaterial({ color: '#888888' });
const sharedModel = new THREE.Group();
sharedModel.add(new THREE.Mesh(new THREE.BoxGeometry(), sharedMaterial));
const litInstance = sharedModel.clone();
const untouchedInstance = sharedModel.clone();
applyModelLightBoost(litInstance, 0.45);
assert.notEqual((litInstance.children[0] as unknown as { material: unknown }).material, sharedMaterial);
assert.equal((untouchedInstance.children[0] as unknown as { material: unknown }).material, sharedMaterial);
assert.equal(sharedMaterial.emissive.getHex(), 0);
console.log('PASS: reusable Model light boost stays bounded, overrides stale Project values, and clones shared materials');

// @ts-expect-error Native Node TypeScript imports use explicit extensions.
const { hasModelLoadFailure, reportModelLoadFailure, subscribeModelLoadFailures } = await import('../services/threed/models/model-load-failures.ts');
let failureNotifications = 0;
const unsubscribeFailures = subscribeModelLoadFailures(() => failureNotifications++);
const clearFirstFailure = reportModelLoadFailure(11, 'failed.fbx');
const clearSecondFailure = reportModelLoadFailure(11, 'failed.fbx');
assert.equal(hasModelLoadFailure(11, 'failed.fbx'), true);
assert.equal(hasModelLoadFailure(12, 'failed.fbx'), false);
assert.equal(hasModelLoadFailure(11, 'replacement.fbx'), false);
clearFirstFailure();
assert.equal(hasModelLoadFailure(11, 'failed.fbx'), true);
clearSecondFailure();
clearSecondFailure();
assert.equal(hasModelLoadFailure(11, 'failed.fbx'), false);
assert.equal(failureNotifications, 4);
unsubscribeFailures();
console.log('PASS: DetailsCard load-failure reports isolate Models/URLs and clear on recovery or unmount');

const currentPrimary = { filePath: 'https://example.test/current.fbx', fileSize: 100, mainModelFileId: 22, files: [{ id: 22, filePath: 'https://example.test/current.fbx' }] };
let moved = refreshModelMarkerData({ ...staleSnapshot, rotationYInstance: 45, scaleMultiplier: 3 }, 11, currentPrimary);
for (let save = 0; save < 2; save++) {
  moved = refreshModelMarkerData(moved, 11, currentPrimary);
  assert.equal(moved.filePath, currentPrimary.filePath);
  assert.deepEqual(moved.files, currentPrimary.files);
  assert.equal(moved.rotationYInstance, 45);
  assert.equal(moved.scaleMultiplier, 3);
}
const removedPrimary = refreshModelMarkerData(moved, 11, undefined);
assert.equal(removedPrimary.filePath, '');
assert.equal(removedPrimary.fileSize, null);
assert.equal(removedPrimary.mainModelFileId, null);
assert.deepEqual(removedPrimary.files, []);
assert.equal(currentPlantingModelId({ customModelId: 11, plantModelId: 12 }), 11);
assert.equal(currentPlantingModelId({ customModelId: null, plantModelId: 12 }), 12);
assert.equal(currentPlantingModelId({ customModelId: null, plantModelId: null }), null);
assert.equal(currentPlantingModelId(undefined), null);
console.log('PASS: repeated Model saves refresh current assets, clear removed files, preserve transforms, and select current Planting assignments');
