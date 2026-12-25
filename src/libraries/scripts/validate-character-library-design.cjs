// Offline Character placement/layout regression; no renderer or persistence calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
require('tsx/cjs');
const { buildThreeDRuntimeMarkerResult } = require('../services/threed/markers/runtime-marker-builder');
const { applyThreeDProjectClientTransaction } = require('../services/threed/markers/project-marker-client-state-core');
const file = 'src/app/dashboard/scene/SceneWorkspace.tsx';
const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let panel, projectAssets;
function visit(node) {
 if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === 'ThreeDCharacterLibraryPanel') panel = node;
 if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === 'ProjectAssetsPanel') projectAssets = node;
 ts.forEachChild(node, visit);
}
visit(source);
assert(panel);
const attribute = name => panel.attributes.properties.find(p => p.name?.text === name).initializer.expression.getText(source);
const workspace = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'UnifiedMapPageInner');
const beginPlacement = workspace.body.statements
 .filter(ts.isVariableStatement)
 .flatMap(node => node.declarationList.declarations)
 .find(node => node.name.getText(source) === 'beginCharacterLibraryPlacement').initializer.arguments[0];
const compile = code => ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
for (const viewMode of ['design', 'combined', '3d', '2d']) {
 const modes = [], selections = [], host = {};
 const context = { viewMode, designAssetsHost: host, setViewMode: value => modes.push(typeof value === 'function' ? value(viewMode) : value), setPlacementCharacter: value => selections.push(value) };
 context.beginCharacterLibraryPlacement = vm.runInNewContext(compile('(' + beginPlacement.getText(source) + ')'), context);
 const select = vm.runInNewContext('(' + attribute('onSelectCharacter') + ')', context);
 const character = { id: 12 };
 select(character);
 assert.equal(selections[0], character);
 assert.deepEqual(modes, [viewMode === '2d' ? '3d' : viewMode]);
 assert.equal(vm.runInNewContext(attribute('dockHost'), context), host);
}
const exportsMock = {};
const libraryFixture = require('./asset-library-fixture.cjs')();
const jsx = (type, props) => type === libraryFixture.AssetLibrary ? type(props) : ({ type, props });
const dependencies = {
 '@/components/threed/shared/AssetLibrary': libraryFixture,
 'react/jsx-runtime': { jsx, jsxs: jsx },
 'react-dom': { createPortal: (child, host) => ({ child, host }) },
 'lucide-react': { UserRound: 'UserRound', Loader2: 'Loader2', X: 'X' },
 '@/components/admin/threed/models/ModelFieldHelp': { ModelFieldHelp: 'Help' },
 '@/components/ui/button': { Button: 'Button' },
};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/map/panels/ThreeDCharacterLibraryPanel.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, { exports: exportsMock, require: name => { assert(name in dependencies, name); return dependencies[name]; } });
const props = { isOpen: true, projectModules: [], characters: [], placedCharacterIds: new Set() };
const floating = exportsMock.ThreeDCharacterLibraryPanel(props);
assert.equal(floating.props.style, undefined);
assert(floating.props.className.includes('threed-scene-sidebar-size'));
const publicCharacter = { id: 42, name: 'Farmer Kate', type: 'human', canManage: false, libraryAccess: { runtime: 'ecctrl' } };
const selected = [], duplicated = [];
const publicPanel = exportsMock.ThreeDCharacterLibraryPanel({
 ...props, selectedModuleId: 7, fromProjectTour: true,
 characters: [publicCharacter, { ...publicCharacter, id: 43, canManage: true }],
 onSelectCharacter: character => selected.push(character.id),
 onDuplicateCharacter: character => duplicated.push(character.id),
});
function findButton(node, text) {
 if (Array.isArray(node)) return node.map(child => findButton(child, text)).find(Boolean);
 if (node?.type === 'Button' && (node.props.children === text || node.props.children?.[0] === text)) return node;
 return node?.props ? findButton(node.props.children, text) : undefined;
}
findButton(publicPanel, 'Duplicate').props.onClick();
findButton(publicPanel, 'Place').props.onClick();
assert.deepEqual(duplicated, [42]);
assert.deepEqual(selected, [43]);
assert(findButton(publicPanel, 'Back to Project Tour'));

let retries = 0;
const returned = [];
const close = vm.runInNewContext('(' + attribute('onClose') + ')', {
 characterLibraryFromAssets: true, projectTourLibrary: null,
 setPlacementCharacter() {}, setIsCharacterLibraryOpen() {}, setCharacterLibraryFromAssets() {},
 setIsProjectAssetsOpen: open => returned.push(open),
});
const retryPanel = exportsMock.ThreeDCharacterLibraryPanel({ ...props, fromProjectAssets: true, onClose: close, onRetry: () => retries++ });
findButton(retryPanel, 'Retry').props.onClick();
findButton(retryPanel, 'Back to Project Assets').props.onClick();
assert.equal(retries, 1);
assert.deepEqual(returned, [true]);
const opens = [];
const addAssetActions = projectAssets.attributes.properties.find(prop => prop.name?.text === 'addAssetActions').initializer.expression.getText(source);
const actions = vm.runInNewContext(addAssetActions, {
 canBrowseAssetLibraries: true,
 openCharacterLibrary: (copy, source) => opens.push([copy, source.fromProjectAssets]),
 openFarmBotLibrary: () => opens.push('farmbots'),
 openBedPlacement: () => opens.push('beds'),
 openPlantingPlacement: () => opens.push('plantings'),
});
for (const action of Object.values(actions)) action.onClick();
assert.deepEqual(opens, [[undefined, true], 'farmbots', 'beds', 'plantings']);
assert.equal(vm.runInNewContext(addAssetActions, { canBrowseAssetLibraries: false }), undefined);

const host = {};
const docked = exportsMock.ThreeDCharacterLibraryPanel({ ...props, dockHost: host });
assert.equal(docked.host, host);
assert.equal(docked.child.props.style.height, '100%');
assert.equal(docked.child.props.style.top, 0);
assert.equal(docked.child.props.style.position, 'relative');
assert.equal(exportsMock.ThreeDCharacterLibraryPanel({ ...props, isOpen: false }), null);
console.log('PASS: Character placement preserves Design/Combined/3D; 2D fallback and shared dock sizing.');

// Exercise every action-level viewport updater in the actual page, including
// DetailsCard module/planting movement, transforms, sensors, scenario start and Assembly placement.
let guardedActions = 0;
function verifyModeUpdates(node) {
 if (ts.isCallExpression(node) && node.expression.getText(source) === 'setViewMode') {
  const arg = node.arguments[0];
  assert(!(ts.isStringLiteral(arg) && arg.text === '3d'), 'No action should force an already visible 3D viewport to fullscreen');
  if (ts.isArrowFunction(arg)) {
   const update = vm.runInNewContext('(' + arg.getText(source) + ')');
   for (const mode of ['design', 'combined', '3d', '2d']) assert.equal(update(mode), mode === '2d' ? '3d' : mode);
   guardedActions++;
  }
 }
 ts.forEachChild(node, verifyModeUpdates);
}
verifyModeUpdates(source);
assert.equal(guardedActions, 16, 'Viewport-requiring actions include Character Locate, starter ground selection, Frame Scene, Frame Placed Model, Plant Growth and Planting placement');
console.log('PASS: viewport-requiring actions preserve visible 3D modes, including Character Zoom + Center.');

const accessCore = { exports: {} };
vm.runInNewContext(compile(fs.readFileSync('src/libraries/services/threed/characters/character-library-access-core.ts', 'utf8')), accessCore);
const placeCopy = workspace.body.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'placeCharacterCopy');
const characterFixture = {
 id: 108, name: 'Kai (Copy)', modelId: 20, isActive: true, status: 'active', visible: true,
 model: { id: 20, isActive: true, status: 'active', usedByCharacters: true, filePath: 'model.fbx' },
};
const savedPlacement = {
 projectId: '18',
 copyFromMarkerId: 77,
};
async function checkCopyPlacement() {
 const placements = [], moduleChoices = [];
 const session = { projectId: '18' };
 let library = [{ ...characterFixture, name: 'Old entry' }];
 let record = characterFixture;
 const context = {
  projectPlacementScopeRef: { current: session },
  canEditProject: true, selectedProjectId: '18', characterCopy: { placement: savedPlacement, id: 3, threedId: 7 },
  copiedCharacterPlacements: { current: new Map() },
  characterCopyBusy: false, projectSaveBusy: { current: false }, projectThreeDModules: [{ id: 2 }, { id: 7 }],
  resolveThreeDCharacterLibraryAccess: accessCore.exports.resolveThreeDCharacterLibraryAccess,
  fetch: async (url, options) => {
   assert.equal(url, '/api/threed/characters?id=108');
   assert.equal(options.method, undefined, 'Place Copy reads the saved Character and waits for a Scene click');
   return { ok: true, json: async () => ({ success: true, data: record }) };
  },
  setLibraryCharacters: update => { library = update(library); },
  setPlacementThreedId: id => moduleChoices.push(id),
  openCharacterLibrary: async character => placements.push(character),
 };
 const run = vm.runInNewContext(compile(placeCopy.getText(source) + '\nplaceCharacterCopy;'), context);
 for (const [movable, runtime] of [[false, 'garden'], [true, 'ecctrl']]) {
  record = { ...characterFixture, isMovable: movable };
  await run(108);
  assert.equal(placements.at(-1).libraryAccess.runtime, runtime);
  assert.equal(placements.at(-1).id, 108);
  assert.equal(library.length, 1, 'Repeated use refreshes the existing Library row');
  assert.equal(moduleChoices.at(-1), 7);
  assert.equal(context.copiedCharacterPlacements.current.get(108), savedPlacement, 'Scene placement retains the saved source settings');
 }
 record = { ...characterFixture, model: null };
 await assert.rejects(run(108), /Review its Character status and Model/);
 record = characterFixture;
 const pending = run(108);
 context.projectPlacementScopeRef.current = { projectId: '19' };
 await assert.rejects(pending, /Reopen the Project/);
 assert.equal(placements.length, 2);
 console.log('PASS: Place Copy reads the exact owned Character, arms normal Garden or Ecctrl placement, and ignores stale Project replies.');
}

async function checkCopiedCharacterSpawn() {
 const dependencies = {};
 for (const file of ['markers/library-placement-client-core.ts']) {
  const sandbox = { exports: {} };
  vm.runInNewContext(compile(fs.readFileSync(`src/libraries/services/threed/${file}`, 'utf8')), sandbox);
  Object.assign(dependencies, sandbox.exports);
 }
 const handler = workspace.body.statements.filter(ts.isVariableStatement).flatMap(node => node.declarationList.declarations)
  .find(node => node.name.getText(source) === 'handleCharacterPlacement').initializer.arguments[0];
 const payloads = [], selected = [], focused = [], assets = [], library = [], notices = [];
 const { model: rig, ...catalogCharacter } = characterFixture;
 const character = {
  ...catalogCharacter, name: 'Farmer Kathryn', scale: '0.02', scaleMultiplier: '1', isMovable: true,
  positionX: '0', positionY: '0', positionZ: '0',
 };
 let data = { threed: { raw: { characters: [], projectThreedMarkers: [] } } };
 let occupied = true;
 const context = {
  ...dependencies,
  selectedProjectId: '18', placementThreedId: 7, projectTourLibrary: null,
  placementCharacter: { ...characterFixture, scaleMultiplier: 3, libraryAccess: { runtime: 'ecctrl' } },
  placingCharacterRef: { current: false }, projectPlacementScopeRef: { current: { projectId: '18' } },
  copiedCharacterPlacements: { current: new Map([[108, savedPlacement]]) },
  data, buildThreeDRuntimeMarkerResult, applyThreeDProjectClientTransaction,
  setPlacingCharacter() {}, setPlacementCharacter() {},
  setData(update) { data = update(data); },
  selectProjectAsset(marker) { selected.push(marker); return true; },
  focusCharacter(markerId) { focused.push(markerId); },
  setIsProjectAssetsOpen(value) { assets.push(value); },
  setIsCharacterLibraryOpen(value) { library.push(value); },
  showToastRef: { current(message, status) { notices.push([message, status]); } },
  console: { error() {} },
  fetch: async (url, options) => {
   assert.equal(url, '/api/project/threed-markers');
   assert.equal(options.method, 'POST');
   payloads.push(JSON.parse(options.body));
   return occupied
    ? { ok: false, status: 400, json: async () => ({ success: false, error: 'Spawn already occupied' }) }
    : { ok: true, json: async () => {
     const { positionX, positionY, positionZ } = payloads.at(-1);
     return { success: true, data: { character, marker: {
      id: 208, markerId: 'characters-108', sourceAssetId: character.id, markerType: 'characters',
      name: character.name, positionX, positionY, positionZ, isVisible: true, isActive: true,
      data: { ...character, model: rig },
     } } };
    } };
  },
 };
 const spawn = vm.runInNewContext(compile('(' + handler.getText(source) + ')'), context);
 await spawn({ x: 10, y: 2, z: 20 });
 assert.equal(context.copiedCharacterPlacements.current.get(108), savedPlacement);
 assert.equal(focused.length, 0, 'A rejected placement must not move the camera');
 occupied = false;
 await spawn({ x: 11, y: 2, z: 20 });
 assert.deepEqual(payloads.at(-1), {
  markerType: 'characters', projectId: 18, threedId: 7, characterId: 108,
  copyFromMarkerId: 77,
  positionX: 11, positionY: 2, positionZ: 20,
  rotation: 0, scaleMultiplier: 3,
 });
 assert.equal(context.copiedCharacterPlacements.current.size, 0);
 assert.deepEqual(focused, ['characters-108']);
 assert.deepEqual(assets, [true]);
 assert.deepEqual(library, [false]);
 assert.deepEqual(notices.at(-1), ['Farmer Kathryn placement saved', 'success']);
 const runtime = buildThreeDRuntimeMarkerResult(data.threed.raw);
 assert.equal(runtime.issues.length, 0);
 assert.equal(runtime.markers.length, 1, 'Saving placement adds exactly one Character');
 assert.deepEqual(selected[0].position, { x: 11, y: 2, z: 20 });
 assert.equal(selected[0].data.model.filePath, rig.filePath);
 assert.equal(selected[0].data.scale, '0.02');
 assert.deepEqual(selected[0].position, runtime.markers[0].position);
 context.copiedCharacterPlacements.current.set(108, { ...savedPlacement, projectId: '19' });
 await spawn({ x: 13, y: 2, z: 20 });
 assert.equal(payloads.at(-1).scaleMultiplier, 3, 'Ordinary placement uses the Library multiplier');
 assert.equal(payloads.at(-1).rotation, 0);
 assert.equal(payloads.at(-1).characterPhysics, undefined);
 assert.equal(payloads.at(-1).copyFromMarkerId, undefined);
 console.log('PASS: copied Character spawn sends the saved source marker and new position, retaining the source after a rejected spawn.');
}
function checkCharacterFocus() {
 const scene = fs.readFileSync('src/components/map/ThreeDScene.tsx', 'utf8');
 const source = ts.createSourceFile('ThreeDScene.tsx', scene, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
 const component = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'ThreeDScene');
 const effect = component.body.statements.find(node => ts.isExpressionStatement(node)
  && ts.isCallExpression(node.expression) && node.expression.expression.getText(source) === 'useEffect'
  && node.expression.arguments[1]?.getText(source).startsWith('[characterFocusRequest,'));
 assert(effect);
 const marker = { id: 'characters-108', type: 'characters', position: { x: 11, y: 2, z: 20 } };
 const cameraTargets = [];
 let layers = new Set(['models']);
 const context = {
  characterFocusRequest: { projectId: 18, markerId: marker.id },
  focusedCharacterRequest: { current: null }, projectId: 19, controlsReady: true,
  sceneEnvironmentReady: true, transforming: false, sceneMarkers: [marker],
  setActiveLayers: update => { layers = update(layers); },
  markerWithCurrentPosition: marker => marker,
  focusOnMarker: marker => cameraTargets.push(marker),
 };
 const focus = vm.runInNewContext(compile('(' + effect.expression.arguments[0].getText(source) + ')'), context);
 focus();
 context.projectId = 18;
 context.sceneEnvironmentReady = false;
 focus();
 assert.deepEqual(cameraTargets, []);
 assert.equal(layers.has('characters'), false);
 context.sceneEnvironmentReady = true;
 focus();
 focus();
 assert.deepEqual(cameraTargets, [marker], 'Focus runs once for the exact Scene instance');
 assert.equal(layers.has('characters'), true);
 assert.equal(layers.has('models'), true);
 console.log('PASS: Character focus waits for its Project and reveals a hidden Characters layer.');
}

checkCopyPlacement().then(checkCopiedCharacterSpawn).then(checkCharacterFocus).catch(error => { console.error(error); process.exitCode = 1; });
