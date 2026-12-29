const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '../../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const compile = (source) => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const architectureDocument = {};
const sceneUnits = {};
vm.runInNewContext(compile(read('src/libraries/services/threed/scene-units.ts')), { exports: sceneUnits });
vm.runInNewContext(compile(read('src/libraries/services/threed/design/document.ts')), { exports: architectureDocument,
  require(name) { assert.equal(name, '../scene-units'); return sceneUnits; },
});
const exportsObject = {};
vm.runInNewContext(compile(read('src/libraries/services/threed/markers/runtime-marker-core.ts')), { exports: exportsObject });
const registry = new exportsObject.ThreeDRuntimeMarkerRegistry();
registry.replaceAssetMarkers([{ moduleType: 'characters', assetId: 11, name: 'Farmer', assetPosition: { x: 0, y: 0, z: 0 } }]);
registry.updateLivePosition('characters', 11, { x: 10, y: 2, z: 20 });
function callback(file, name, context) {
  const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let arrow;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name) arrow = node.initializer.arguments[0];
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(arrow, name);
  return vm.runInNewContext(compile(`(${arrow.getText(source)});`), context);
}
const registryRef = { current: registry };
const modelAssets = {};
vm.runInNewContext(compile(read('src/libraries/services/threed/models/model-snapshot-assets.ts')), { exports: modelAssets,
  require(name) { assert.equal(name, './model-lighting-core.ts'); return { readModelLightBoost: () => 1 }; },
});
const snapshot = callback('src/components/map/UnifiedMapView.tsx', 'getProjectMarkerSnapshot', {
  runtimeMarkerRegistryRef: registryRef,
  runtimeMarkers: [{ id: 'characters-11', type: 'characters', name: 'Farmer', data: { id: 11 } }],
});
const derived = { metadata: { importInventory: 'x'.repeat(176255) }, files: [{ name: 'large.obj', metadata: 'x'.repeat(40000) }], materialAssignments: [{ channel: 'baseColor' }], textureFallbacks: [{ file: 'texture.png' }] };
const modelData = { ...derived, id: 77, modelId: 20, rotationX: 0.4, rotationYInstance: 1.2, rotationZ: 0.7, scaleMultiplier: 2, custom: { retained: true } };
const modelSnapshot = callback('src/components/map/UnifiedMapView.tsx', 'getProjectMarkerSnapshot', {
  modelMarkerSnapshotData: modelAssets.modelMarkerSnapshotData,
  runtimeMarkerRegistryRef: { current: { resolve: () => ({ identity: { moduleType: 'models', assetId: 77 }, currentPosition: { x: 1, y: 2, z: 3 }, positionSource: 'runtime' }) } },
  runtimeMarkers: [{ id: 'models-instance-77', type: 'models', name: 'Large Model', data: modelData, metadata: { collisionMode: 'fixed' } }],
})();
assert.equal(modelSnapshot[0].assetId, 20);
assert.equal(modelSnapshot[0].data.files, undefined);
assert.equal(modelSnapshot[0].data.materialAssignments, undefined);
assert.equal(modelSnapshot[0].data.textureFallbacks, undefined);
assert.equal(modelSnapshot[0].data.metadata, undefined);
assert.equal(modelSnapshot[0].data.scaleMultiplier, 2);
assert.equal(modelSnapshot[0].data.rotationYInstance, 1.2);
assert.equal(modelSnapshot[0].data.custom.retained, true);
assert.equal(modelSnapshot[0].metadata.collisionMode, 'fixed');
assert.equal(modelData.files, derived.files, 'Saving must not mutate the live render resources');
const restoredAssets = modelAssets.currentModelAssets(derived);
assert.equal(restoredAssets.files, derived.files);
assert.equal(restoredAssets.materialAssignments, derived.materialAssignments);
assert.equal(restoredAssets.textureFallbacks, derived.textureFallbacks);
assert.equal(modelAssets.refreshModelMarkerData(modelSnapshot[0].data, 20, derived).metadata, derived.metadata, 'Catalog metadata returns from current Model authority');
console.log('PASS: actual Project Model snapshot excludes derived asset collections, preserves instance state and leaves current render resources available for rehydration');
const requests = [];
const base = {
  console, projectRuntimeMarkerRegistryRef: registryRef,
  showToastRef: { current() {} }, setData() {}, setSelectedMarker() {}, setUpdatingCharacterMarkerId() {},
  updatingCharacterMarkerId: null, controlledCharacterId: null,
  data: { threed: { raw: { projectThreedMarkers: [{ id: 77, sourceAssetId: 11 }] } } },
};
const savePosition = (ok) => callback('src/app/dashboard/scene/SceneWorkspace.tsx', 'handleUpdateCharacterPosition', {
  ...base, fetch: async (url, options) => {
    requests.push({ url, ...options });
    return { ok, status: ok ? 200 : 500, json: async () => ({ success: ok, data: { sourceAssetId: 11, positionX: '5.000', positionY: '1.000', positionZ: '7.000' } }) };
  },
});
(async () => {
  assert.equal(snapshot()[0].position.x, 10, 'Project snapshot must capture live movement without Save Position');
  await savePosition(false)(77, { positionX: 5, positionY: 1, positionZ: 7 });
  assert.equal(snapshot()[0].position.x, 10, 'Failed edits must preserve live position');
  registry.updateLiveRotation('characters', 11, -45);
  await savePosition(true)(77, { positionX: 5, positionY: 1, positionZ: 7 });
  assert.equal(JSON.parse(requests.at(-1).body).rotation, 315);
  assert.equal(snapshot()[0].data.rotation, 315);
  assert.equal(snapshot()[0].position.x, 5, 'Successful edits must supersede old live coordinates');
  await savePosition(true)(77, { positionX: 5, positionY: 1, positionZ: 7, rotation: 120 });
  assert.equal(JSON.parse(requests.at(-1).body).rotation, 120, 'Explicit facing must override the prior live heading');
  assert.equal(snapshot()[0].data.rotation, 120, 'Project Save must retain an explicit facing edit');
  registry.updateLivePosition('characters', 11, { x: 25, y: 3, z: 45 });
  registry.updateLiveRotation('characters', 11, 45);
  assert.equal(registry.updateLiveRotation('characters', 11, NaN), false);
  const projectSaveContext = {
    projectTerrain: null,
    latestTerrain: { current: null },
    architectureIsDirty: () => false,
    confirmsTerrainPlacement: (requested, saved) => requested === null && saved == null,
    setSavedProjectTerrain() {},
    multimediaProjectId: null,
    multimediaWorkspaceProviderRef: { current: () => ({ albumId: null, trackId: null }) },
    projectConfigurationRef: { current: { projectId: '5', stamp: { savedAt: null, measurementUnits: 'imperial' } } },
    canEditProject: true, loading: false, projectSaveBusy: { current: false },
    placingModelRef: { current: false },
    placingCharacterRef: { current: false },
    confirmsProjectMarkerSnapshot: require('../services/threed/markers/project-marker-snapshot-core.ts').confirmsProjectMarkerSnapshot,
    setLastProjectSaveId() {},
    physicsSensorSaveBusy: { current: false },
    pendingPhysicsSensorSave: { current: null },
    placingPhysicsSensor: null,
    unconfirmedModelCopies: { current: new Map() },
    parseProjectArchitecture: value => ({ version: value.version, document: architectureDocument.validateDesign(value.document) }),
    architectureDrafts: { current: new Map([['5', { history: { present: architectureDocument.newDesign() }, selected: null }]]) },
    acknowledgeArchitecture: (draft, captured) => ({ ...draft, saved: JSON.stringify(captured.document) }),
    renderArchitecture() {}, setArchitectureSaveError() {},
    ...base, saveRequestRef: {current:0}, groundMapInspector:null,groupInspector:null,sensorInspector:null,defaultDesignWorkspace:()=>({}),selectedMarker:null, isProjectAssetsOpen:false, isModelLibraryOpen:false, projectAssetSearch:'', projectAssetType:'all', selectedProjectId: '5', savingProjectMarkers: false, setSavingProjectMarkers() {}, setLastUpdated() {},
    projectMarkerSnapshotProviderRef: { current: snapshot }, projectThreeDViewStateProviderRef: {}, projectMapViewStateProviderRef: {},
    lastProjectThreeDViewStateRef: {}, lastProjectMapViewStateRef: {}, initialProjectViewState: null,
    PROJECT_VIEW_STATE_VERSION: 1, viewMode: '3d', panelHeight: 500, cameraMode: 'stationary',
    scenarioPanelState: { selected: null, guide: { kind: 'soccer', environmentId: '', groupId: '', farmbotId: '' } },
    projectTour: {
      guide: 'home',
      stepIndex: 4,
      showPointers: false,
    },
    isScenariosOpen: false, isProjectSetupOpen: true, overlayPositions: { sensors: { x: 1, y: 0.2 } },
    fetch: async (url, options) => {
      requests.push({ url, ...options });
      const input = JSON.parse(options.body);
      const markers = input.markers.map(({ markerId, moduleType, assetId, position, data }) => ({
        markerId, markerType: moduleType, sourceAssetId: assetId,
        positionX: position.x.toFixed(3), positionY: position.y.toFixed(3), positionZ: position.z.toFixed(3), data,
      }));
      return { ok: true, json: async () => ({ success: true, data: { projectId: 5, architecture: input.architecture, markerCount: markers.length, markers } }) };
    },
  };
  projectSaveContext.captureProjectWorkspace = callback('src/app/dashboard/scene/SceneWorkspace.tsx', 'captureProjectWorkspace', projectSaveContext);
  projectSaveContext.captureProjectSnapshot = callback('src/app/dashboard/scene/SceneWorkspace.tsx', 'captureProjectSnapshot', projectSaveContext);
  projectSaveContext.workspaceFeedback = { acknowledge() {} };
  const projectSave = callback('src/app/dashboard/scene/SceneWorkspace.tsx', 'handleSaveThreeDProject', projectSaveContext);
  await projectSave();
  const payload = JSON.parse(requests.at(-1).body);
  assert.deepEqual(payload.markers[0].position, { x: 25, y: 3, z: 45 });
  assert.equal(payload.viewState.scenario.panelOpen, false);
  assert.equal(payload.viewState.projectTourOpen, true);
  assert.deepEqual(payload.viewState.projectTour, projectSaveContext.projectTour);
  assert.deepEqual(payload.viewState.overlayPositions, { sensors: { x: 1, y: 0.2 } });
  assert.equal(requests.at(-1).method, 'PUT');
  assert.equal(payload.markers[0].data.rotation, 45);
  registry.replaceAssetMarkers([{ moduleType: 'characters', assetId: 11, name: 'Farmer', assetPosition: { x: 5, y: 1, z: 7 } }]);
  assert.equal(snapshot()[0].data.rotation, 45, 'Unrelated refresh must retain live facing');
  registry.remove('characters', 11);
  registry.replaceAssetMarkers([{ moduleType: 'characters', assetId: 11, name: 'Farmer', assetPosition: { x: 0, y: 0, z: 0 } }]);
  assert.equal(registry.resolve('characters', 11).liveRotation, null, 'Deleted instances must not retain facing');
  console.log('PASS: actual Character PATCH callback preserves failure state and updates live authority; Project PUT captures latest live position and facing automatically');
})().catch((error) => { console.error(error); process.exitCode = 1; });


// Project marker suffixes are instance IDs and need not equal source Character IDs.
let selectedCharacter = { id: 'project-character-204', type: 'characters', data: { id: 11 }, position: { x: 0, y: 0, z: 0 } };
let liveCharacter = null;
const handleLivePosition = callback('src/app/dashboard/scene/SceneWorkspace.tsx', 'handleControlChange', {
  controlledCharacterId: 11,
  setSelectedMarker: update => { selectedCharacter = update(selectedCharacter); },
  setLiveControlledCharacterPosition: value => { liveCharacter = value; },
});
const forwardLivePosition = callback('src/components/map/ThreeDScene.tsx', 'storeLivePosition', {
  livePositionsRef: { current: new Map() },
  onRuntimeMarkerPositionChange() {},
  normalizeSceneLayerType: type => type,
  onControlChange: handleLivePosition,
});
forwardLivePosition('project-character-204', 'characters', 11, { x: 12, y: 1, z: 3, rotation: 75 });
assert.equal(liveCharacter.characterId, 11);
assert.equal(liveCharacter.position.x, 12);
assert.equal(selectedCharacter.position.x, 12);
assert.equal(selectedCharacter.data.rotation, 75, 'DetailsCard must display the live Character heading');
liveCharacter = null;
handleLivePosition('project-character-11', { x: 99, y: 1, z: 3 }, 22);
assert.equal(liveCharacter, null, 'Matching suffix must not admit another Character');
handleLivePosition('project-character-11', { x: 99, y: 1, z: 3 });
assert.equal(liveCharacter, null, 'No source identity means no live control proof');
handleLivePosition('project-character-204', { x: NaN, y: 1, z: 3 }, 11);
assert.equal(liveCharacter, null, 'Invalid coordinates must not enable movement');
selectedCharacter = { id: 'target-bed', type: 'beds', data: { id: 11 }, position: { x: 5, y: 0, z: 0 } };
handleLivePosition('project-character-204', { x: 13, y: 1, z: 3 }, 11);
assert.equal(liveCharacter.position.x, 13, 'Position remains current while inspecting another target');
assert.equal(selectedCharacter.position.x, 5, 'Do not move the selected target');
console.log('PASS: actual Scene-to-page live reporting uses explicit Character identity, rejects stale/nonfinite reports and preserves other selections.');
