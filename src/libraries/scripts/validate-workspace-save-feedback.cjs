const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
let slots = [], cursor = 0, effects = [], timers = new Map(), timerId = 0;
const inputs = new Map();
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/map/hooks/useWorkspaceSaveFeedback.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: exportsObject, window: {
  addEventListener: (type, handler) => inputs.set(type, handler),
  removeEventListener: type => inputs.delete(type),
  setTimeout: fn => { timers.set(++timerId, fn); return timerId; }, clearTimeout: id => timers.delete(id),
  setInterval: fn => { timers.set(++timerId, fn); return timerId; }, clearInterval: id => timers.delete(id),
}, require(name) { assert.equal(name, 'react'); return {
  useRef: value => slots[cursor++] ??= { current: value },
  useState(value) { const index = cursor++; slots[index] ??= value; return [slots[index], next => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }]; },
  useEffect(fn, deps) { const index = cursor++, prior = slots[index]; if (!prior || deps.some((v, i) => !Object.is(v, prior.deps[i]))) { effects.push(() => { prior?.cleanup?.(); slots[index] = { deps, cleanup: fn() }; }); } },
  useCallback(fn) { return fn; },
}; } });
let pendingProviders = [];
let key = '15:loaded', ready = false, snapshot = { version: 1, savedAt: 'first', viewMode: '3d', overlayPositions: {}, threeD: { cameraPosition: { x: 1, y: 2, z: 3 }, sensorState: { count: 0 } } };
function render() { cursor = 0; effects = []; const currentSnapshot = snapshot; const capture = () => currentSnapshot; const result = exportsObject.useWorkspaceSaveFeedback(key, ready, capture, () => pendingProviders); effects.forEach(fn => fn()); return result; }
function sample() { for (const fn of [...timers.values()]) fn(); return render(); }
assert.equal(render().dirty, false); ready = true; render(); assert.equal(sample().dirty, false, 'Hydrated workspace starts clean');
snapshot = { ...snapshot, multimedia: { open: true, albumId: 28, trackId: 21 } }; render();
assert(render().hasPendingChanges(), 'Leaving before the next sample must still detect workspace edits');
assert.equal(sample().dirty, true, 'Multimedia selection and overlay changes participate in Project dirty feedback');
render().acknowledge(snapshot); assert.equal(render().dirty, false);
assert(!render().hasPendingChanges(), 'A clean exit after Save needs no warning');
snapshot = { ...snapshot, multimedia: { ...snapshot.multimedia, trackId: 22 } }; render();
assert.equal(sample().dirty, true, 'A new current Track needs an explicit Project Save');
render().acknowledge(snapshot);
snapshot = { ...snapshot, savedAt: 'later', threeD: { ...snapshot.threeD, sensorState: { count: 11 } } }; render(); assert.equal(sample().dirty, false, 'Time and runtime counts do not dirty workspace');
snapshot = { ...snapshot, overlayPositions: { details: { x: 1, y: 0 } } }; render(); assert.equal(sample().dirty, true);
const captured = structuredClone(snapshot); const pending = render();
snapshot = { ...snapshot, viewMode: 'design' }; render();
assert.equal(pending.acknowledge(captured), true, 'Notify the user of later workspace edits');
assert.equal(render().dirty, true, 'Edits during Save survive acknowledgment using latest callback');
render().acknowledge(snapshot); assert.equal(render().dirty, false);
snapshot = { ...snapshot, threeD: { ...snapshot.threeD, cameraPosition: { x: 12, y: 2, z: 3 } } }; render(); assert.equal(sample().dirty, true, 'Camera provider changes are detected');
// A failed save never acknowledges; sampling must retain edits.
assert.equal(sample().dirty, true);
key = '16:loaded'; ready = false; assert.equal(render().dirty, false, 'Switching Project clears displayed feedback immediately');
snapshot = { ...snapshot, viewMode: '2d', overlayPositions: {} }; ready = true; render(); assert.equal(sample().dirty, false, 'New Project establishes its own baseline');
snapshot = { ...snapshot, panelHeight: 63 }; render(); assert.equal(sample().dirty, true);
key = '32:map';
snapshot = { viewMode: '2d' };
pendingProviders = ['map'];
render();
sample();
snapshot = { ...snapshot, map: { zoom: 8 } };
pendingProviders = [];
render();
inputs.get('wheel')();
snapshot = { ...snapshot, map: { zoom: 9 } };
assert(render().hasPendingChanges(), 'A zoom before the next timer sample counts');
key = '32:combined';
snapshot = { viewMode: 'combined', multimedia: { open: false, albumId: null }, panelHeight: 45 };
pendingProviders = ['threeD', 'map', 'multimedia'];
render();
assert.equal(sample().dirty, false);
snapshot = { ...snapshot, map: { zoom: 12 }, threeD: { cameraPosition: { x: 5 } } };
pendingProviders = ['multimedia'];
assert.equal(render().hasPendingChanges(), false, 'Late camera providers are initial state');
assert.equal(sample().dirty, false);
snapshot = { ...snapshot, multimedia: { open: true, albumId: 12 } };
pendingProviders = [];
render();
assert.equal(sample().dirty, true, 'Late album restoration preserves a real overlay edit');
snapshot = { ...snapshot, multimedia: { open: false, albumId: 12 } };
render();
assert.equal(sample().dirty, false);
snapshot = { ...snapshot, map: { zoom: 13 } };
assert(render().hasPendingChanges(), 'First map edit is detected before polling');
render().acknowledge({ ...snapshot, threeD: { autoRotate: true, cameraPosition: { x: 5 } } });
snapshot = { ...snapshot, threeD: { autoRotate: true, cameraPosition: { x: 6 } } };
render();
assert.equal(sample().dirty, false, 'Automatic rotation alone is not an edit');
console.log('PASS: actual workspace feedback hook hydration, camera/preferences, ignored runtime readings, captured-only acknowledgment, failed-save retention and Project isolation.');

const toolbarExports = {};
const jsx = (type, props) => ({ type, props });
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/map/header/ProjectSceneToolbar.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, { exports: toolbarExports, require(name) {
  if (name === './useToolbarMenuBounds') return { useToolbarMenuBounds: () => ({ ref: null, style: undefined }) };
  if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
  return new Proxy({}, { get: (_target, key) => String(key) });
} });
function descendants(node) { if (!node || typeof node !== 'object') return []; return [node, ...[node.props?.children].flat(Infinity).flatMap(descendants)]; }
const props = { canEditProject: true, selectedProjectId: '15', viewMode: '3d', projectAssetsTriggerRef: { current: null }, workspaceDirty: true, workspaceSaveMessage: 'Unsaved workspace; Save Project', savingProject: false };
let nodes = descendants(toolbarExports.ProjectSceneToolbar(props));
assert.match(nodes.find(n => n.props?.['aria-label'] === 'Save ThreeD Project').props.className, /ring-green-400/);
assert(nodes.some(n => n.props?.className?.includes('bg-amber-400') && n.props?.['aria-hidden'] === 'true'), 'Unsaved notification dot stays yellow');
assert.equal(nodes.find(n => n.type === 'TooltipContent').props.children, props.workspaceSaveMessage, 'Keyboard focus tooltip explains changed workspace');
assert.equal(nodes.find(n => n.props?.role === 'status').props.children, props.workspaceSaveMessage);
nodes = descendants(toolbarExports.ProjectSceneToolbar({ ...props, savingProject: true }));
assert.equal(nodes.find(n => n.props?.['aria-label'] === 'Save ThreeD Project').props.disabled, true);
assert.match(nodes.find(n => n.type === 'TooltipContent').props.children, /Saving Project/);
console.log('PASS: actual toolbar green Save outline, yellow dot, accessible status, focus tooltip and pending-Save disabled feedback.');

// Exercise the actual picker and Scene callbacks before any load or selection reset.
function declaration(file, name) {
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  let result;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name) result = node.initializer.getText(source);
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert(result, name);
  return result;
}
const sceneFile = 'src/app/dashboard/scene/SceneWorkspace.tsx';
const selectionSource = [
  'hasPendingProject',
  'allowProjectExit',
  'selectProject',
  'handleProjectSelect',
].map(name => 'const ' + name + ' = ' + declaration(sceneFile, name)).join('\n');
const picker = declaration('src/components/map/panels/ProjectSelectorDialog.tsx', 'handleSelect');
const actions = [];
const selection = {
  URL,
  Event,
  window: {
    dispatchEvent: () => true,
    confirm: () => {
      actions.push('confirm');
      return false;
    },
    location: { href: 'https://fixture.invalid/dashboard/scene?projectId=15' },
    history: { pushState: (_, __, url) => actions.push(url) },
  },
  supportView: null,
  selectedProjectId: '15',
  canEditProject: true,
  workspaceDirty: true,
  workspaceFeedback: { hasPendingChanges: () => false },
  architectureDrafts: { current: new Map() },
  architectureIsDirty: draft => draft.dirty,
  projectSaveBusy: { current: false },
  showToastRef: { current: () => actions.push('busy') },
  beginProjectTransition: () => actions.push('load'),
  handledProjectTourAutoOpen: { current: null },
  onOpenChange: () => actions.push('close'),
};
for (const [, name] of (selectionSource + picker).matchAll(/\b(set[A-Z]\w*)\(/g)) {
  selection[name] = value => actions.push([name, value]);
}
const choose = vm.runInNewContext(ts.transpileModule(
  selectionSource + '\nconst onSelect = handleProjectSelect;\n(' + picker + ')',
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
).outputText, selection);
choose('18');
assert.deepEqual(actions.splice(0), ['confirm']);
selection.projectSaveBusy.current = true;
choose('18');
assert.deepEqual(actions.splice(0), ['busy']);
selection.projectSaveBusy.current = false;
selection.workspaceDirty = false;
choose('18');
assert.equal(actions[0], 'load');
assert(actions.some(([name, value]) => name === 'setSelectedProjectId' && value === '18'));
assert(actions.includes('https://fixture.invalid/dashboard/scene?projectId=18'));
assert(actions.includes('close'));
console.log('PASS: Project picker cancellation preserves selection and search, pending Save blocks switching, clean selection loads the requested Project.');
