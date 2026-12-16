// Execute the actual Scene/Design selection callbacks with local state boundaries.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function source(file) {
  return ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}
function declaration(file, name) {
  let found;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(file) === name) found = node.initializer.getText(file);
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert(found, name);
  return found;
}
function functionDeclaration(file, name) {
  let found;
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) found = node.getText(file);
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert(found, name);
  return found;
}
const page = source('src/app/dashboard/scene/SceneWorkspace.tsx');
let draft = {
  selected: null,
  history: { present: { walls: [{ id: 'wall' }], nodes: [] } },
  workspace: { sections: { retained: true }, plan: { x: 12, y: 20, scale: 45 } },
};
let selectedMarker = { id: 'models-instance-a', type: 'models', data: { id: 15 } };
let incident = {}, sensor = {}, group = {}, ground = true;
const originalHistory = draft.history;
const originalPlan = draft.workspace.plan;
const boundary = {
  useCallback: callback => callback,
  selectedProjectId: '17',
  architectureDrafts: { current: new Map([['17', draft]]) },
  entityLevelId: (doc, id) => doc.walls.some(wall => wall.id === id) ? 'ground' : undefined,
  defaultDesignWorkspace: () => ({ sections: {} }),
  setSelectedMarker: next => { selectedMarker = next; },
  setIsTerrainDetailsOpen() {},
  setSelectedIncident: next => { incident = next; },
  setSensorInspector: next => { sensor = next; },
  setGroupInspector: next => { group = next; },
  groundMapInspector: { setOpen: next => { ground = next; } },
  renderArchitecture() {},
  resolveRuntimeMarkerPosition: (type, id) => {
    assert.equal(type, 'models');
    assert.equal(id, 15);
    return { x: 9, y: 0, z: 20 };
  },
};
function evaluate(expression, globals) {
  return vm.runInNewContext(ts.transpileModule(`(${expression})`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText, globals);
}
const selectArchitecture = evaluate(declaration(page, 'selectArchitecture'), boundary);
selectArchitecture('wall');
draft = boundary.architectureDrafts.current.get('17');
assert.equal(draft.selected, 'wall');
assert.equal(draft.workspace.selectedEntityId, 'wall');
assert.equal(draft.workspace.sections['threed:details:v1:design:17:selected-properties'], true);
assert.equal(draft.workspace.sections.retained, true);
assert.equal(draft.history, originalHistory);
assert.equal(draft.workspace.plan, originalPlan);
assert.equal(selectedMarker, null, 'Architecture selection clears the old Model inspector/highlight');
assert.equal(incident, null);
assert.equal(sensor, null);
assert.equal(group, null);
assert.equal(ground, false);
selectArchitecture('missing-wall');
assert.equal(boundary.architectureDrafts.current.get('17').selected, 'wall');

const selectAsset = evaluate(declaration(page, 'selectProjectAsset'), { ...boundary, selectArchitecture });
selectAsset({ id: 'models-instance-b', type: 'models', data: { id: 15 } });
assert.equal(boundary.architectureDrafts.current.get('17').selected, null);
assert.equal(selectedMarker.id, 'models-instance-b', 'Keep the exact placed instance, not the catalog ID');
assert.equal(selectedMarker.position.x, 9);
selectArchitecture(null);
assert.equal(selectedMarker, null, 'Blank-plan deselection clears the Model as well');

let detailsSelection, designVisited;
const detailsBoundary = {
  selectedProjectId: '17',
  loading: false,
  transform: { session: null },
  activeSceneOperation: null,
  selectArchitecture,
  setDesignVisited: value => { designVisited = value; },
  setDesignDetailsSelection: value => { detailsSelection = value; },
};
const openDesignDetails = evaluate(functionDeclaration(page, 'openDesignDetailsCard'), detailsBoundary);
openDesignDetails('missing-wall');
assert.equal(detailsSelection, undefined, 'Only a Design object in the current Project can open a DetailsCard.');
detailsBoundary.activeSceneOperation = { label: 'Placing Model' };
openDesignDetails('wall');
assert.equal(detailsSelection, undefined, 'The active Scene operation retains ownership of input.');
detailsBoundary.activeSceneOperation = null;
openDesignDetails('wall');
assert.equal(detailsSelection?.id, 'wall');
assert.equal(detailsSelection.projectId, '17');
assert.equal(designVisited, true, 'The shared Design editor is available even when opening from 3D first.');
assert.equal(boundary.architectureDrafts.current.get('17').history, originalHistory, 'Opening the DetailsCard leaves history intact.');

const editor = source('src/components/threed/design/DesignEditor.tsx');
let selected, fallback;
const owner = { current: { onSelect: value => { selected = value; } } };
const setSelected = evaluate(declaration(editor, 'setSelected'), {
  useCallback: callback => callback,
  owner,
  updateDraft: update => { fallback = update; },
  defaultDesignWorkspace: () => ({ sections: {} }),
});
setSelected('wall');
assert.equal(selected, 'wall', 'Native plan/property selection uses the Project selection owner');
assert.equal(fallback, undefined, 'No competing native-Editor selection write');
setSelected(null);
assert.equal(selected, null);
owner.current = null;
setSelected('wall');
assert.equal(fallback(draft).selected, 'wall', 'Standalone editor keeps its local selection path');

let mounted = false, surfaceCallbacks = 0;
function checkWiring(node) {
  if (ts.isJsxSelfClosingElement(node)) {
    const tag = node.tagName.getText(page);
    if (tag === 'DesignEditor') {
      const scene = node.attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.text === 'scene');
      mounted = !!scene && scene.initializer.getText(page).includes('onSelect: selectArchitecture');
    }
    if (tag === 'UnifiedMapView') {
      const callback = node.attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.text === 'onMarkerSelect');
      if (callback?.initializer.getText(page).includes('selectProjectAsset(marker)')) surfaceCallbacks++;
    }
  }
  ts.forEachChild(node, checkWiring);
}
checkWiring(page);
assert(mounted, 'Dashboard wires native Design to the same Project selection callback');

function findDetailsCard(node) {
  return ts.isJsxSelfClosingElement(node) && node.tagName.getText(page) === 'DetailsCard'
    ? node
    : ts.forEachChild(node, findDetailsCard);
}
const assetCard = findDetailsCard(page);
assert(assetCard, 'The Scene renders a shared asset DetailsCard');
const gates = [];
for (let parent = assetCard.parent; parent; parent = parent.parent) {
  if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
    gates.push(parent.left.getText(page));
  }
}
assert.deepEqual(gates, ['canInspectProjectAssets'], 'The owner-only editor gate must not enclose the shared DetailsCard');
const cardReadOnly = assetCard.attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.text === 'readOnly');
assert.equal(cardReadOnly?.initializer.expression.getText(page), '!canEditProject');

const inspectAsset = (access, supportView, loading = false) => {
  const scope = { loading, selectedProjectId: '25', projectAccess: access, canEditProject: access?.canEdit === true, supportView };
  const sharedModelOptions = evaluate(declaration(page, 'sharedModelOptions'), scope);
  return evaluate(declaration(page, 'canInspectProjectAssets'), { ...scope, sharedModelOptions });
};
assert(inspectAsset({ projectId: '25', canEdit: true }));
assert(inspectAsset({ projectId: '25', canEdit: false, sharedModelOptions: [] }), 'Collaborators can inspect even without a Model they can add');
assert(inspectAsset({ projectId: '25', canEdit: false }, { projectId: '25' }), 'Temporary Support can inspect a loaded Project');
assert(!inspectAsset({ projectId: '25', canEdit: false }), 'Ordinary guest access does not mount collaborator details');
assert(!inspectAsset({ projectId: '24', sharedModelOptions: [] }), 'Stale sharing grants cannot open details for a different Project');
assert(!inspectAsset(null, { projectId: '25' }), 'Support must load the authorized Project before inspection');
assert(!inspectAsset({ projectId: '25', canEdit: false }, { projectId: '25' }, true), 'Inspect only after the current Project finishes loading');
assert.equal(surfaceCallbacks, 2, 'Both geographic/3D surfaces clear architecture when selecting a Model');

const firstModel = { id: 11, markerId: 'first', markerType: 'models', threedId: 1 };
const secondModel = { id: 12, markerId: 'second', markerType: 'models', threedId: 1 };
const character = { id: 20, markerId: 'character', markerType: 'characters', sourceAssetId: 5 };
const clickedModel = { id: 'second', type: 'models', metadata: { source: 'project-marker' } };
const calls = [];
const sceneActionsBoundary = {
  canEditProject: true,
  placedMarkers: [firstModel, secondModel, character],
  controlledCharacterId: null,
  isProjectModelCanvasLocked: metadata => Boolean(metadata.locked),
  selectProjectAsset: marker => { calls.push(['select', marker]); return true; },
  handleMoveModelToggle: id => calls.push(['move', id]),
  handleMoveModuleToggle: id => calls.push(['move', id]),
  duplicateModelInstance: record => calls.push(['duplicate', record]),
  openDuplicateCharacter: record => calls.push(['duplicate', record]),
  modelCopyBusy: false,
  characterCopyBusy: false,
  Move3D: 'Move icon',
  Copy: 'Copy icon',
};
const sceneActions = evaluate(functionDeclaration(page, 'getSceneMarkerContextActions'), sceneActionsBoundary);
const modelActions = sceneActions(clickedModel);
modelActions.move.run();
modelActions.duplicate.run();
assert.deepEqual(calls, [['select', clickedModel], ['move', 12], ['duplicate', secondModel]]);
assert(!sceneActions({ ...clickedModel, metadata: { ...clickedModel.metadata, locked: true } }).move, 'Locked Model cannot move');
assert(!sceneActions({ ...clickedModel, id: 'elsewhere' }).duplicate, 'Only saved Project marker IDs expose Duplicate');
const clickedCharacter = { id: 'character', type: 'characters' };
sceneActions(clickedCharacter).duplicate.run();
assert.deepEqual(calls.at(-1), ['duplicate', character]);
sceneActionsBoundary.controlledCharacterId = 5;
assert(!sceneActions(clickedCharacter).move, 'A controlled Character cannot be moved through the menu');
sceneActionsBoundary.canEditProject = false;
assert.deepEqual(Object.keys(sceneActions(clickedModel)), [], 'Guests do not get mutation actions');
console.log('PASS 3D Scene context actions use the clicked saved instance and respect Project ownership, Model locks and Character control.');

const card = source('src/components/map/details/DetailsCard.tsx');
function checkCard(node, actionRow = false) {
  const row = actionRow || (ts.isJsxElement(node) && node.openingElement.attributes.properties.some(prop =>
    ts.isJsxAttribute(prop) && prop.name.text === 'className' && prop.initializer?.getText(card).includes('order-[-20]')));
  if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(card) === 'SceneMultimediaDetails') {
    assert(!row, 'A full-width section must not live in the icon action row');
  }
  ts.forEachChild(node, child => checkCard(child, row));
}
checkCard(card);
console.log('PASS shared Scene selection: actual native/Project callbacks, exact Model instance, architecture Properties expansion, exclusive inspectors/highlights, blank deselection and retained geometry/workspace. DetailsCard Multimedia stays outside its action row. Offline state boundaries only.');

// Exercise the actual 2D-to-Project adapter, including instance identity and the
// partial PATCH path. No metadata/catalog/architecture writes are permitted.
(async () => {
  const requests = [];
  let applied = 0;
  let draft = { modelPositions: { 'tree-instance': {}, 'other-instance': {} } };
  const record = { id: 42, markerId: 'tree-instance', positionX: 8, positionY: 2, positionZ: 3, data: { scaleMultiplier: 2 } };
  const transform = { positionX: 8, positionY: 2, positionZ: 3, scaleMultiplier: 2 };
  const ctx = {
    useCallback: fn => fn,
    canEditProject: true,
    loading: false,
    selectedProjectId: '17',
    planImageProjectRef: { current: '17' },
    updatingModelInstanceId: null,
    deletingModelInstanceId: null,
    designModelSaveBusy: { current: false },
    isProjectModelCanvasLocked: metadata => metadata?.transformLocked === true || metadata?.placementRole === 'environment',
    projectRuntimeMarkers: [{ id: 'tree-instance', type: 'models', data: { id: 42 }, metadata: { source: 'project-marker' } }],
    data: { threed: { raw: { projectThreedMarkers: [record] } } },
    setUpdatingModelInstanceId() {},
    changeArchitecture(update) { draft = update(draft); },
    fetch: async (url, options) => { requests.push({ url, body: JSON.parse(options.body) }); return { ok: true, json: async () => ({ success: true, data: record }) }; },
    notifyModelPlacement: (saved, project) => { assert.equal(saved, record); assert.equal(project, 17); },
    setData: update => { update({}); },
    applyThreeDProjectClientTransaction: (state, input) => { assert.equal(input.markers.upsert[0], record); applied++; return state; },
    setSelectedMarker: update => update({ id: 'tree-instance' }),
    reconcileSelectedProjectMarker: (selected, id) => { assert.equal(id, 42); return selected; },
    showToastRef: { current() {} },
    console: { error() {} },
  };
  ctx.handleMoveModelInstance = evaluate(declaration(page, 'handleMoveModelInstance'), ctx);
  const save = evaluate(declaration(page, 'saveDesignModel'), ctx);
  assert.equal(await save('tree-instance', transform), true);
  assert.equal(requests[0].url, '/api/project/threed-markers?id=42');
  assert.deepEqual(requests[0].body, { canvasEdit: true, ...transform }, 'Only canvas intent, position and scale are patched');
  assert.deepEqual(Object.keys(draft.modelPositions), ['other-instance']);
  assert.equal(applied, 1);
  assert.equal(await save('another-instance', transform), false);
  assert.equal(await save('tree-instance', { ...transform, scaleMultiplier: -1 }), false);
  record.metadata = { transformLocked: true };
  assert.equal(await save('tree-instance', transform), false);
  record.metadata = { placementRole: 'environment' };
  assert.equal(await save('tree-instance', transform), false);
  record.metadata = {};
  ctx.canEditProject = false;
  assert.equal(await save('tree-instance', transform), false);
  assert.equal(requests.length, 1, 'Rejected edits must not write');
  ctx.canEditProject = true;
  ctx.fetch = async () => ({ ok: false, status: 503, json: async () => ({ error: 'offline' }) });
  assert.equal(await save('tree-instance', transform), false);
  assert.equal(applied, 1, 'Failure leaves saved client data intact');
  assert.equal(ctx.designModelSaveBusy.current, false);
  ctx.fetch = async () => { ctx.planImageProjectRef.current = '18'; return { ok: true, json: async () => ({ success: true, data: record }) }; };
  assert.equal(await save('tree-instance', transform), false);
  assert.equal(applied, 1, 'A late response must not update another Project');
  console.log('PASS actual 2D Model adapter: exact saved instance, owner/read-only and bounded-input guards, partial position/scale PATCH, existing client transaction and failed-write preservation. Mock persistence.');
})().catch(error => { console.error(error); process.exitCode = 1; });
