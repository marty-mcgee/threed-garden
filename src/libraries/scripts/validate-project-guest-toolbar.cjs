// Render the actual toolbar with offline UI boundaries and invoke its handlers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const jsx = (type, props) => ({ type, props: props || {} });
const exportsValue = {};
const events = [];
const source = fs.readFileSync('src/components/map/header/ProjectSceneToolbar.tsx', 'utf8');
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
  },
}).outputText, {
  exports: exportsValue,
  require(name) {
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === './useToolbarMenuBounds') return { useToolbarMenuBounds: () => ({ ref: null, style: undefined }) };
    return new Proxy({}, { get: (_, key) => key });
  },
  window: { dispatchEvent: event => events.push(event) },
  CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
});
function nodes(value) {
  if (Array.isArray(value)) return value.flatMap(nodes);
  return value && typeof value === 'object' ? [value, ...nodes(value.props?.children)] : [];
}
function text(value) {
  if (Array.isArray(value)) return value.map(text).join('');
  return typeof value === 'string' ? value : value && typeof value === 'object' ? text(value.props?.children) : '';
}
assert(!source.includes('/admin/threed/assembly-groups'));
assert(!source.includes('Assembly Groups'));
const calls = [];
const base = {
  selectedProjectId: '17',
  viewMode: '3d',
  presentationComplete: true,
  hasThreeDModule: true,
  projectAssetCount: 7,
  onViewModeChange: mode => calls.push(mode),
  onToggleProjectAssets: () => calls.push('assets'),
  onToggleMultimedia: () => calls.push('multimedia'),
  onToggleWeather: () => calls.push('weather'),
  onOpenAssemblyPlacement: () => calls.push('assembly-placement'),
  onOpenSensorPicker: () => calls.push('add-sensor'),
  onOpenSensorGroup: () => calls.push('new-sensor-group'),
  sceneAddMenuOpen: true,
};
for (const workspaceMode of ['Simple', 'Advanced', 'Professional']) {
  const render = overrides => nodes(exportsValue.ProjectSceneToolbar({
    ...base,
    viewMode: 'design',
    workspaceMode,
    canEditProject: true,
    onOpenEstimate: () => calls.push('estimate'),
    onWorkspaceModeChange: mode => calls.push(mode),
    onToggleWeather: () => {},
    onToggleMultimedia: () => {},
    ...overrides,
  }));
  const has = (items, label) => items.some(item => item.props?.['aria-label'] === label);
  const owner = render({});
  const selector = owner.find(item => item.type === 'select');
  assert(selector);
  selector.props.onChange({ target: { value: 'Advanced' } });
  assert.equal(calls.pop(), 'Advanced');
  assert.equal(has(owner, 'Save As: New Version'), workspaceMode !== 'Simple');
  assert.equal(has(owner, 'Project Weather'), workspaceMode !== 'Simple');
  assert.equal(has(owner, 'Materials & Estimates'), workspaceMode === 'Professional');
  if (workspaceMode === 'Professional') {
    owner.find(item => item.props?.['aria-label'] === 'Materials & Estimates').props.onClick();
    assert.equal(calls.pop(), 'estimate');
  }
  assert(has(render({ weatherOpen: true }), 'Project Weather'));
  assert(render({ multimediaOpen: true }).some(item => item.type === 'ProjectMultimediaToolbarButton'));
  assert(!has(render({ canEditProject: false }), 'Materials & Estimates'));
  assert(!has(render({ supportReadOnly: true }), 'Materials & Estimates'));
  assert(!has(render({ supportReadOnly: true }), 'Workspace tools'));
}
for (const mode of ['design', '3d', '2d', 'combined']) {
  const guest = nodes(exportsValue.ProjectSceneToolbar({ ...base, canEditProject: false, viewMode: mode }));
  for (const restricted of ['Project Tour', 'Scenarios', ...(mode === '2d' ? ['Add Model'] : ['Shapes', 'Models', 'Assembly Group', 'Characters', 'FarmBots', 'Beds', 'Plantings', 'Physics Sensor', 'Sensor Group'])]) {
    const action = guest.find(node => ['Button', 'DropdownMenuItem'].includes(node.type) && text(node).trim() === restricted);
    assert(action, `Guest can discover ${restricted}`);
    assert.equal(action.props.disabled, true, `${restricted} requires edit access`);
    assert.equal(action.props.onClick, undefined);
    assert.equal(action.props.onSelect, undefined);
  }
  const save = guest.find(node => node.props['aria-label'] === 'Save ThreeD Project');
  assert.equal(save.props.disabled, true);
  assert.equal(save.props.onClick, undefined);
  const duplicate = guest.find(node => node.props['aria-label'] === 'Save As: New Version');
  assert.equal(duplicate.props.disabled, true);
  assert.equal(duplicate.props.onClick, undefined);
  assert(!guest.some(node => node.type === 'a' && node.props.href?.startsWith('/admin')));
  assert(guest.some(node => node.props.id === 'project-environment-controls-host'));
  assert(guest.find(node => node.props['data-testid'] === 'project-design-history').props.hidden);
  const views = guest.filter(node => node.type === 'Button' && node.props.title?.endsWith('View'));
  views.forEach(node => node.props.onClick());
  assert.deepEqual(calls.splice(0), ['design', '3d', '2d', 'combined']);
  guest.find(node => node.props['aria-label'] === 'Project Assets').props.onClick();
  guest.find(node => node.type === 'ProjectMultimediaToolbarButton').props.onClick();
  guest.find(node => node.type === 'Button' && text(node).trim() === 'Weather').props.onClick();
  assert.deepEqual(calls.splice(0), ['assets', 'multimedia', 'weather']);
  guest.find(node => node.type === 'DropdownMenuItem' && text(node).trim() === 'Simulations').props.onSelect();
  assert.equal(events.at(-1).type, 'threed:simulation-panel');
  assert.equal(events.at(-1).detail.projectId, 17);
}
const owner = nodes(exportsValue.ProjectSceneToolbar({ ...base, canEditProject: true }));
for (const label of ['Add', 'Tools', 'Project Tour', 'Scenarios', 'Weather']) {
  assert(owner.some(node => ['Button', 'DropdownMenuItem'].includes(node.type) && text(node).trim() === label), label);
}
assert(owner.some(node => node.props['aria-label'] === 'Save ThreeD Project'));
owner.find(node => node.type === 'Button' && text(node).trim() === 'Assembly Group').props.onClick();
assert.deepEqual(calls.splice(0), ['assembly-placement']);
for (const label of ['Physics Sensor', 'Sensor Group']) {
  const button = owner.find(node => node.type === 'Button' && text(node).trim() === label);
  assert.equal(button.props.disabled, false);
  button.props.onClick();
  const busyOwner = nodes(exportsValue.ProjectSceneToolbar({ ...base, canEditProject: true, sensorSetupDisabled: true }));
  assert.equal(busyOwner.find(node => node.type === 'Button' && text(node).trim() === label).props.disabled, true);
}
assert.deepEqual(calls.splice(0), ['add-sensor', 'new-sensor-group']);
assert(!owner.some(node => node.type === 'DropdownMenuItem' && text(node).includes('Assembly')));
const headerExports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/map/header/ProjectHeaderMenu.tsx', 'utf8'), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
  },
}).outputText, {
  exports: headerExports,
  require(name) {
    if (name === 'react') return { useEffect() {}, useRef: () => ({ current: null }) };
    if (name === './useToolbarMenuBounds') return { useToolbarMenuBounds: () => ({ ref: null, style: undefined }) };
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    return new Proxy({}, { get: (_, key) => key });
  },
});
const header = nodes(headerExports.ProjectHeaderMenu({
  ...base,
  canEditProject: false,
  isOpen: true,
  environments: [{ id: 'model-1', name: 'Garden' }],
  onOpenProjectAssets: () => calls.push('header-assets'),
}));
for (const label of ['Choose Project', 'New Project', 'Save ThreeD Project', 'Save As: New Version', 'Project Tour', 'Environment Details', 'Project Settings & Admin']) {
  const action = header.find(node => node.type === 'Button' && text(node).trim() === label);
  assert(action, label);
  assert.equal(action.props.disabled, true);
  assert.equal(action.props.onClick, undefined);
}
header.find(node => node.type === 'Button' && text(node).includes('Project Assets')).props.onClick();
assert.deepEqual(calls.splice(0), ['header-assets']);
const page = fs.readFileSync('src/app/dashboard/scene/SceneWorkspace.tsx', 'utf8');
assert(page.includes('canSave={canEditProject && !loading}'));
const editorSource = require('node:fs').readFileSync('src/components/threed/design/DesignEditor.tsx', 'utf8');
assert.match(editorSource, /onActionsBusyChange\?\.\(importing \|\| loading\)/, 'Read-only access must not permanently block workspace search');
assert(page.includes('saveSimulationResults={canEditProject}'));
assert(page.includes('if (!selectedProjectId || !canEditProject || savingProjectMarkers'));
assert(page.includes('if (!canEditProject || !selectedProjectId || loading) return;'));
const map = fs.readFileSync('src/components/map/UnifiedMapView.tsx', 'utf8');
assert(map.includes('onModelMove={canEditProject ? handleMapModelMove : undefined}'), 'Guest map does not enable draggable Models');
console.log('Project guest/owner toolbar rendering, view order, callbacks and retained write guards passed (offline).');
