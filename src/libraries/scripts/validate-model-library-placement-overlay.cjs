const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const fit = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/libraries/services/threed/markers/model-visual-fit-core.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: fit });
const farm = {
  id: 15, modelName: 'Renamed Farm Copy', modelType: 'fbx', fileSize: 15_644_096,
  filePath: 'https://fixture.invalid/Polygon_Farm_Demo_FBX.fbx', scale: '1.00',
  libraryReadiness: { status: 'ready' },
};
const { calibratedThreeDModelPlacementMultiplier: calibratedScale, calculateThreeDModelInstanceScale: combinedScale } = fit;
assert.equal(calibratedScale(farm), 0.02);
assert.equal(calibratedScale({ ...farm, scale: '0.02' }), 1, 'Retain calibration if already adjusted at the source');
assert.equal(calibratedScale({ ...farm, fileSize: 141_088 }), null, 'Different files keep their Library scale');
assert.equal(calibratedScale({ ...farm, filePath: '/SM_Prop_Scarecrow_01.fbx' }), null);
assert.equal(calibratedScale({ ...farm, modelType: 'glb' }), null);
const wateringCan = {
  ...farm,
  id: 2071,
  modelName: 'Renamed Watering Can',
  filePath: 'https://fixture.invalid/SM_Prop_Watering_Can_01.fbx?version=1',
  fileSize: 53_024,
};
assert.equal(calibratedScale(wateringCan, 0.3048), 0.01 / 0.3048);
assert.equal(calibratedScale(wateringCan, 1), 0.01);
assert.equal(combinedScale('0.5', calibratedScale({ ...wateringCan, scale: '0.5' }, 1)), 0.01);
assert.equal(calibratedScale({ ...wateringCan, fileSize: 53_025 }), null);
assert.equal(calibratedScale(wateringCan, 0), null);
assert.equal(calibratedScale(null), null);
assert.equal(combinedScale('0.02', 1), 0.02, 'The separate Scare Crow keeps its authored scale');

const exportsObject = {};
const libraryFixture = require('./asset-library-fixture.cjs')();
const jsx = (type, props) => type === libraryFixture.AssetLibrary ? type(props) : ({ type, props: props || {} });
const sharedSelector = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/map/panels/ProjectAssetCategorySelect.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText, { exports: sharedSelector, require(name) {
  if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
  if (name === 'react') return { useId: () => 'fixture-asset-category' };
  assert.equal(name, '@/components/ui/select');
  return new Proxy({}, { get: (_, key) => key });
} });
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/map/panels/ThreeDModelLibraryPanel.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText, { exports: exportsObject, require(name) {
  if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'fragment' };
  if (name === 'react-dom') return { createPortal: (content, host) => jsx('portal', { content, host }) };
  if (name === '@/components/threed/shared/AssetLibrary') return libraryFixture;
  if (name.endsWith('/model-library-collections-core')) return require('../services/threed/models/model-library-collections-core.ts');
  if (name.endsWith('/ProjectAssetCategorySelect')) return { ...sharedSelector, ProjectAssetCategorySelect: 'ProjectAssetCategorySelect' };
  return new Proxy({}, { get: (_, key) => key });
} });
function nodes(node) {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(nodes);
  return [node, ...nodes(node.props?.children)];
}
const model = { id: 1, modelName: 'Table', modelType: 'obj', categories: [], libraryReadiness: { status: 'ready', primaryFileAvailable: true, issues: [] } };
let placed, inspected, selectedCategory;
const projectCategories = [
  { slug: 'starter-objects', name: 'Starter Objects', modelCount: 1 },
  { slug: 'category:10', name: 'Garden', depth: 0, modelCount: 1 },
  { slug: 'category:11', name: 'Tools', path: 'Garden / Tools', depth: 1, modelCount: 1 },
];
const props = { isOpen: true, projectModules: [], categories: projectCategories, selectedCategorySlug: 'starter-objects', allModelCount: 1, search: '', visibleModels: [model], inspectedModel: model, inspectedModelId: 1,
  selectedModuleId: 2, placementScaleMultiplier: '1', placementDraft: { x: '0', y: '0', z: '0', rotationY: '0' },
  onPlaceAtCoordinates: value => placed = value, onInspectModel: value => inspected = value,
  onSelectedCategoryChange: value => selectedCategory = value };
for (const dockHost of [null, {}]) {
  const naturalPanel = exportsObject.ThreeDModelLibraryPanel({
    ...props,
    dockHost,
    selectedCategorySlug: 'collection:naturalistic',
  }).props.children[0];
  const browseAll = nodes(dockHost ? naturalPanel.props.content : naturalPanel)
    .find(node => node.type === 'Button' && node.props.children === 'All Models');
  assert.ok(browseAll);
  browseAll.props.onClick();
  assert.equal(selectedCategory, 'all');
  const root = exportsObject.ThreeDModelLibraryPanel({ ...props, dockHost });
  const [librarySurface, overlay] = root.props.children;
  const library = dockHost ? librarySurface.props.content : librarySurface;
  assert.equal(overlay.type, 'section');
  assert.equal(overlay.props['aria-label'], 'Place Asset in Project from Library');
  assert.ok(!nodes(library).some(n => n.props.children === 'Place at Coordinates'));
  const categories = nodes(library).filter(n => n.type === 'ProjectAssetCategorySelect');
  assert.equal(categories.length, 1);
  const categoryOptions = Array.from(categories[0].props.options);
  assert.equal(categoryOptions.find(option => option.value === 'all')?.label, 'All Models (1)');
  assert.ok(categoryOptions.some(option => option.value === 'category:11' && option.depth === 1));
  const selectTree = nodes(sharedSelector.ProjectAssetCategorySelect(categories[0].props));
  assert.equal(selectTree.find(n => n.type === 'SelectTrigger').props['aria-label'], 'Asset Category');
  const nestedItem = selectTree.find(n => n.type === 'SelectItem' && n.props.value === 'category:11');
  assert.equal(nestedItem.props.title, 'Garden / Tools');
  assert.ok(Number.parseFloat(nestedItem.props.style.paddingInlineStart) > 0);
  assert.equal(categories[0].props.value, 'starter-objects');
  categories[0].props.onValueChange('category:11');
  assert.equal(selectedCategory, 'category:11');
  const button = nodes(overlay).find(n => n.props.children === 'Place at Coordinates');
  assert.equal(button.props.disabled, false); button.props.onClick(); assert.equal(placed, model);
  nodes(library).find(n => n.props['aria-label'] === 'Inspect Table').props.onClick(); assert.equal(inspected, 1);
  assert.equal(nodes(overlay).filter(n => n.type === 'ThreeDModelLibraryPreview').length, 1);
}
for (const changes of [{ placing: true }, { selectedModuleId: null }, { placementScaleMultiplier: '0' }, { placementDraft: { ...props.placementDraft, x: '' } }, { inspectedModel: { ...model, libraryReadiness: { ...model.libraryReadiness, status: 'unavailable' } } }]) {
  const root = exportsObject.ThreeDModelLibraryPanel({ ...props, ...changes });
  assert.equal(nodes(root).find(n => n.props.children === 'Place at Coordinates').props.disabled, true);
}
assert.equal(exportsObject.ThreeDModelLibraryPanel({ ...props, isOpen: false }), null);
let cancelled = false;
const active = exportsObject.ThreeDModelLibraryPanel({ ...props, inspectedModel: null, placementModel: model, onCancelPlacement: () => cancelled = true });
nodes(active).find(n => n.props.children === 'Cancel').props.onClick(); assert.equal(cancelled, true);
console.log('PASS: placement overlay outside Library/Design portal, single preview, selection, coordinate guards, Cancel and close lifecycle (mocked UI).');

// Existing placements can stage a correction using their normal Save action.
const placementEditor = {};
const drafts = [];
let stateIndex = 0;
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/map/details/ModelInstancePlacementEditor.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText, { exports: placementEditor, require(name) {
  if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
  if (name === 'react') return { useState(initial) {
    const index = stateIndex++;
    if (!(index in drafts)) drafts[index] = typeof initial === 'function' ? initial() : initial;
    return [drafts[index], value => { drafts[index] = value; }];
  } };
  if (name.endsWith('/ball-physics')) return { BALL_PHYSICS_FIELDS: {}, resolveBallPhysics: () => ({}) };
  return new Proxy({}, { get: (_, key) => key });
} });
const editorSaves = [];
const editorProps = {
  instanceId: 15, initialName: farm.modelName, initialScaleMultiplier: 1, initialRotationY: 0,
  initialPosition: { x: 10, y: -4.9, z: 10 }, initialPlacementRole: 'environment', initialCollisionMode: 'box',
  baseModelScale: 1, calibratedScaleMultiplier: calibratedScale(farm), onSave: value => editorSaves.push(value),
};
const renderEditor = changes => {
  stateIndex = 0;
  return nodes(placementEditor.ModelInstancePlacementEditor({ ...editorProps, ...changes }));
};
const scaleButton = rendered => rendered.find(node => node.props.children === 'Use Calibrated Scale');
assert.equal(scaleButton(renderEditor({ initialTransformLocked: true })).props.disabled, true);
scaleButton(renderEditor()).props.onClick();
assert.equal(editorSaves.length, 0, 'Calibration stages a draft');
assert.equal(scaleButton(renderEditor()), undefined);
renderEditor().find(node => node.props['data-asset-action'] === 'save').props.onClick({ stopPropagation() {} });
assert.equal(editorSaves[0].scaleMultiplier, 0.02);
assert.equal(editorSaves[0].positionY, -4.9);
console.log('PASS: Calibrated Scale stages an editable saved instance without moving it or bypassing the lock.');

// Exercise the actual Scene placement callback with mocked persistence/runtime conversion.
(async () => {
  const source = fs.readFileSync('src/app/dashboard/scene/SceneWorkspace.tsx', 'utf8');
  const begin = source.indexOf('  const handleModelPlacement =');
  const end = source.indexOf('  const handleCharacterPlacement', begin);
  const callback = source.slice(begin, end).replace('const handleModelPlacement =', 'globalThis.handleModelPlacement =');
  const selectBegin = source.indexOf('  const beginModelLibraryPlacement =');
  const selectEnd = source.indexOf('  const beginCharacterLibraryPlacement =', selectBegin);
  const selections = source.slice(selectBegin, selectEnd).replace(
    /const (beginModelLibraryPlacement|inspectModelLibraryItem) =/g, 'globalThis.$1 =',
  );
  const picks = {};
  const pickContext = {
    useCallback: fn => fn, placementThreedId: 2, placingModel: false, inspectedLibraryModelId: null,
    libraryModels: [farm, model, wateringCan], metersPerSceneUnit: 0.3048, calibratedThreeDModelPlacementMultiplier: calibratedScale,
    setPlacementScaleMultiplier: value => picks.scale = value,
    setInspectedLibraryModelId: value => picks.id = value,
    setPlacementModel: value => picks.placement = value,
  };
  vm.runInNewContext(ts.transpileModule(selections, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, pickContext);
  pickContext.inspectModelLibraryItem(farm.id);
  assert.equal(picks.scale, '0.02');
  pickContext.beginModelLibraryPlacement(farm);
  assert.equal(picks.scale, '0.02');
  assert.equal(picks.placement, farm);
  pickContext.inspectedLibraryModelId = farm.id;
  picks.scale = '0.025';
  pickContext.beginModelLibraryPlacement(farm);
  assert.equal(picks.scale, '0.025', 'Preserve an explicit scale for the same Model');
  pickContext.inspectModelLibraryItem(wateringCan.id);
  assert.equal(Number(picks.scale), 0.01 / 0.3048);
  pickContext.inspectModelLibraryItem(model.id);
  assert.equal(picks.scale, '1');

  for (const [success, projectTourLibrary, selected, inspectedLibraryModelId, placementScaleMultiplier, expectedScale] of [
    [true, null, model, 1, '1', 1],
    [true, 'models', farm, null, '1', 0.02],
    [true, 'models', wateringCan, null, '1', 0.01 / 0.3048],
    [true, 'models', farm, farm.id, '0.025', 0.025],
    [false, 'models', model, 1, '1', 1],
  ]) {
    const calls = {};
    const created = { id: 77, markerId: 'project-model-77', sourceAssetId: 1 };
    const runtime = { id: created.markerId, type: 'models', data: { id: 1, projectMarkerId: 77 } };
    const categories = [{ id: 11, name: 'Tools', slug: 'tools', parentId: null }];
    const currentData = { threed: { raw: { models: [] }, modelCategoriesById: { 2: categories } } };
    const context = { console: { error() {} }, useCallback: fn => fn, placementModel: { ...selected, categories },
      modelPlacementDraft: { rotationY: '0' }, placementScaleMultiplier, inspectedLibraryModelId, selectedProjectId: '17',
      metersPerSceneUnit: 0.3048, calibratedThreeDModelPlacementMultiplier: calibratedScale,
      placementThreedId: 2, placementModelRole: 'object', projectTourLibrary, placingModelRef: { current: false },
      projectPlacementScopeRef: { current: { projectId: '17' } },
      data: { threed: { raw: { models: [] } } },
      groundMapInspector: { setOpen: value => calls.ground = value },
      fetch: async (_url, request) => {
        assert.equal(JSON.parse(request.body).scaleMultiplier, expectedScale);
        return { ok: success, status: success ? 200 : 500, json: async () => ({ success, data: created }) };
      },
      createProjectModelLibraryPlacementRequest: value => value,
      applyThreeDProjectClientTransaction: (current, transaction) => {
        calls.transaction = transaction;
        return {
          ...current,
          threed: {
            ...current.threed,
            modelCategoriesById: { ...current.threed.modelCategoriesById, ...transaction.modelCategoriesById },
          },
        };
      },
      buildThreeDRuntimeMarkerResult: raw => { assert.equal(raw.projectThreedMarkers[0].id, 77); return { markers: [runtime] }; },
      showToastRef: { current() {} }, selectArchitecture: value => calls.architecture = value,
      setData: fn => { calls.data = fn(currentData); },
    };
    for (const setter of ['setPlacingModel', 'setPlacementModel', 'setPlacementScaleMultiplier', 'setPlacementModelRole',
      'setSensorInspector', 'setGroupInspector', 'setSelectedIncident', 'setSelectedMarker', 'setInspectedLibraryModelId',
      'setIsModelLibraryOpen', 'setIsProjectAssetsOpen', 'setIsScenariosOpen', 'setIsSetupMenuOpen', 'setIsProjectSetupOpen',
      'setProjectTourLibrary', 'setCameraMode', 'setTourFrameRequest']) {
      context[setter] = value => calls[setter] = value;
    }
    vm.runInNewContext(ts.transpileModule(callback, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, context);
    await context.handleModelPlacement({ x: 0, y: 0, z: 0 });
    if (success) {
      assert.equal(calls.setSelectedMarker, projectTourLibrary ? null : runtime);
      assert.equal(calls.transaction.markers.upsert[0].id, 77);
      assert.equal(calls.transaction.markers.upsert[0].data.categories, undefined, 'Taxonomy changes do not alter marker snapshots');
      assert.equal(calls.transaction.modelCategoriesById[selected.id], categories);
      assert.equal(calls.data.threed.modelCategoriesById[selected.id], categories, 'Placed Models can be filtered immediately');
      assert.equal(calls.data.threed.modelCategoriesById[2], categories, 'Existing category mappings remain available');
      assert.equal(calls.setIsModelLibraryOpen, false);
      assert.equal(calls.setInspectedLibraryModelId, null);
      assert.equal(calls.setIsProjectAssetsOpen, true);
      assert.equal(calls.setIsProjectSetupOpen, projectTourLibrary ? undefined : false);
      assert.equal(calls.setProjectTourLibrary, null);
      assert.equal(calls.setTourFrameRequest?.markerId, projectTourLibrary ? runtime.id : undefined);
      assert.equal(calls.setTourFrameRequest?.projectId, projectTourLibrary ? 17 : undefined);
      assert.equal(calls.setCameraMode, projectTourLibrary ? 'stationary' : undefined);
      assert.equal(calls.setSensorInspector, null); assert.equal(calls.setGroupInspector, null);
      assert.equal(calls.ground, false); assert.equal(calls.architecture, null);
    } else {
      assert.equal(calls.setSelectedMarker, undefined);
      assert.equal(calls.setPlacementModel, undefined);
      assert.equal(calls.setIsModelLibraryOpen, undefined);
      assert.equal(calls.transaction, undefined);
      assert.equal(calls.setProjectTourLibrary, undefined);
    }
    assert.equal(context.placingModelRef.current, false);
  }
  console.log('PASS: ordinary Model placement opens DetailsCard; Tour placement keeps it clear and frames the saved instance.');
})().catch(error => { console.error(error); process.exitCode = 1; });
