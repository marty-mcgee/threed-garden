// Offline Character placement/layout regression; no renderer or persistence calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const file = 'src/app/dashboard/scene/SceneWorkspace.tsx';
const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let panel;
function visit(node) {
 if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === 'ThreeDCharacterLibraryPanel') panel = node;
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
const jsx = (type, props) => ({ type, props });
const dependencies = {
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
assert.equal(guardedActions, 10, 'All ten viewport-requiring action paths are covered, including Watch Live Counts');
console.log('PASS: all ten action paths preserve visible 3D modes, including Assembly placement and Sensor Group monitoring.');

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
  characterPlacementScopeRef: { current: session },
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
 context.characterPlacementScopeRef.current = { projectId: '19' };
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
 const payloads = [];
 let occupied = true;
 const context = {
  ...dependencies,
  selectedProjectId: '18', placementThreedId: 7, projectSetupSessionProjectId: null,
  placementCharacter: { ...characterFixture, scaleMultiplier: 3, libraryAccess: { runtime: 'ecctrl' } },
  placingCharacterRef: { current: false }, characterPlacementScopeRef: { current: { projectId: '18' } },
  copiedCharacterPlacements: { current: new Map([[108, savedPlacement]]) },
  setPlacingCharacter() {}, setPlacementCharacter() {}, setData() {}, showToastRef: { current() {} }, console: { error() {} },
  fetch: async (url, options) => {
   assert.equal(url, '/api/project/threed-markers');
   assert.equal(options.method, 'POST');
   payloads.push(JSON.parse(options.body));
   return occupied
    ? { ok: false, status: 400, json: async () => ({ success: false, error: 'Spawn already occupied' }) }
    : { ok: true, json: async () => ({ success: true, data: { marker: { markerId: 'characters-108' } } }) };
  },
 };
 const spawn = vm.runInNewContext(compile('(' + handler.getText(source) + ')'), context);
 await spawn({ x: 10, y: 2, z: 20 });
 assert.equal(context.copiedCharacterPlacements.current.get(108), savedPlacement);
 occupied = false;
 await spawn({ x: 11, y: 2, z: 20 });
 assert.deepEqual(payloads.at(-1), {
  markerType: 'characters', projectId: 18, threedId: 7, characterId: 108,
  copyFromMarkerId: 77,
  positionX: 11, positionY: 2, positionZ: 20,
  rotation: 0, scaleMultiplier: 3,
 });
 assert.equal(context.copiedCharacterPlacements.current.size, 0);
 context.copiedCharacterPlacements.current.set(108, { ...savedPlacement, projectId: '19' });
 await spawn({ x: 13, y: 2, z: 20 });
 assert.equal(payloads.at(-1).scaleMultiplier, 3, 'Ordinary placement uses the Library multiplier');
 assert.equal(payloads.at(-1).rotation, 0);
 assert.equal(payloads.at(-1).characterPhysics, undefined);
 assert.equal(payloads.at(-1).copyFromMarkerId, undefined);
 console.log('PASS: copied Character spawn sends the saved source marker and new position, retaining the source after a rejected spawn.');
}
checkCopyPlacement().then(checkCopiedCharacterSpawn).catch(error => { console.error(error); process.exitCode = 1; });
