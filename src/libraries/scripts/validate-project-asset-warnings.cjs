const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const jsx = (type, props) => ({ type, props });
function loadUnits(file, dependencies = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, require(name) { assert(name in dependencies, name); return dependencies[name]; } });
  return exports;
}
const selectorMocks = {
  react: { useId: () => 'fixture-asset-category' },
  'react/jsx-runtime': { jsx, jsxs: jsx },
  '@/components/ui/select': new Proxy({}, { get: (_, name) => name }),
};
const sharedSelector = {
  ...loadUnits('src/components/map/panels/ProjectAssetCategorySelect.tsx', selectorMocks),
  ProjectAssetCategorySelect: 'ProjectAssetCategorySelect',
};
const mocks = {
  '@/libraries/services/project/measurement-units': loadUnits('src/libraries/services/project/measurement-units.ts', {
    '../threed/scene-units': loadUnits('src/libraries/services/threed/scene-units.ts'),
  }),
  '../details/physics-sensor-owner': loadUnits('src/components/map/details/physics-sensor-owner.ts'),
  '@/libraries/services/threed/models/model-library-collections-core': loadUnits('src/libraries/services/threed/models/model-library-collections-core.ts'),
  './ArchitectureAssetsSection': { ArchitectureAssetsSection: 'Architecture' },
  './MaterialQuantities': { MaterialQuantities: 'Quantities' },
  '@/components/threed/design/MaterialLibrary': { PublicMaterialLibrary: 'PublicMaterialLibrary' },
  './ProjectAssetCategorySelect': sharedSelector,
  '@/components/map/panels/ProjectAssetCategorySelect': sharedSelector,
  './ProjectMultimediaAssets': { ProjectMultimediaAssets: 'Multimedia' },
  '@/libraries/services/threed/design/asset-inventory': { architectureAssets() { return []; } },
  react: { useMemo: fn => fn(), useEffect() {}, useRef: () => ({ current: null }) },
  'react-dom': { createPortal: panel => panel },
  'react/jsx-runtime': { jsx, jsxs: jsx },
  'lucide-react': new Proxy({}, { get: (_, name) => name }),
  '@/components/map/details/PersistentDetails': { DetailsSectionScope: { Provider: 'Scope' }, PersistentDetails: 'Details' },
  '@/components/ui/button': { Button: 'button' },
  '@/components/ui/input': { Input: 'input' },
  '@/components/ui/select': new Proxy({}, { get: (_, name) => name }),
  '@/components/admin/threed/models/ModelFieldHelp': { ModelFieldHelp: 'Help' },
  '@/libraries/services/threed/physics/sensor-cuboid-core': { readPhysicsSensorCuboids: () => [] },
  '@/components/threed/transform/SceneTransformWorkspace': { useSceneTransform: () => ({ session: null }) },
  '@/components/threed/physics/SensorGroupsWorkspace': { useSensorGroups: () => null },
  '@/libraries/utils/map-helpers': { getThreeDIcon: () => '', getThreeDLabel: value => ({ characters: 'Characters', models: 'Models' })[value] ?? value },
};
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/map/panels/ProjectAssetsPanel.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, { exports: exportsObject, require(name) { assert(name in mocks, name); return mocks[name]; } });
const asset = (id, type, data) => ({ id, type, data, name: id, position: { x: 0, y: 0, z: 0 }, metadata: {} });
const markers = [asset('Model instance', 'models', { id: 501, modelId: 7 }), asset('Character instance', 'characters', { id: 12, model: { id: 7 } }), asset('Unrelated Model', 'models', { id: 8 })];
const { useProjectAssetCollection } = loadUnits('src/components/map/hooks/useProjectAssetCollection.ts', {
  react: mocks.react,
  '@/libraries/services/threed/physics/sensor-cuboid-core': mocks['@/libraries/services/threed/physics/sensor-cuboid-core'],
  '@/libraries/utils/map-helpers': mocks['@/libraries/utils/map-helpers'],
  '@/libraries/services/threed/models/model-library-collections-core': mocks['@/libraries/services/threed/models/model-library-collections-core'],
});
const props = { canEditProject: true, selectedProjectId: '8', isOpen: true, search: '', setSearch() {}, typeFilter: 'all', setTypeFilter() {}, projectAssetTypes: ['models', 'characters'],
  visibleProjectAssets: markers, selectedMarker: null, resolveRuntimeMarkerPosition: () => null,
  onDismiss() {}, onSelectAsset() {}, onSelectGroup() {}, onSelectSensor() {}, resourceIssues: [{ modelId: 7, modelName: 'Farm Demo', fileName: 'Leaves_Diff.tga', message: 'Could not load' }] };
function nodes(value) {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!value || typeof value !== 'object') return [];
  return [value, ...nodes(value.props?.children)];
}
const rendered = nodes(exportsObject.ProjectAssetsPanel(props));
let estimatesOpened = 0;
function estimateControls(canEditProject) {
  return nodes(exportsObject.ProjectAssetsPanel({
    ...props,
    canEditProject,
    architecture: {},
    onOpenEstimate: () => estimatesOpened++,
  })).filter(node => node.props?.children === 'Materials & Estimates');
}
assert.equal(estimateControls(false).length, 0);
estimateControls(true)[0].props.onClick();
assert.equal(estimatesOpened, 1);
const closedOverlay = nodes(exportsObject.ProjectAssetsPanel({ ...props, isOpen: false }));
assert(!closedOverlay.some(node => node.props.id === 'project-assets-panel'));
let disclosureToggles = 0;
const disclosureProps = { ...props, onToggleExpanded() { disclosureToggles++; } };
for (const isOpen of [true, false]) {
  const tree = nodes(exportsObject.ProjectAssetsPanel({ ...disclosureProps, isOpen }));
  const toggle = tree.find(node => node.props['aria-controls'] === 'project-assets-content');
  assert.equal(toggle.props['aria-expanded'], isOpen);
  assert.equal(toggle.props['aria-label'], isOpen ? 'Collapse Project Assets' : 'Expand Project Assets');
  assert.equal(tree.find(node => node.props.id === 'project-assets-content').props.hidden, !isOpen);
  assert(tree.some(node => node.props.id === 'project-assets-panel'), 'Design retains the header when collapsed');
  assert(!tree.some(node => node.props['aria-label'] === 'Close Project Assets'));
  toggle.props.onClick();
}
assert.equal(disclosureToggles, 2);
console.log('PASS docked Project Assets uses a disclosure while floating Project Assets remains dismissible');
assert.equal(rendered.filter(node => node.type === 'Multimedia' && node.props.projectId === '8').length, 1, 'Project Assets includes its Project-scoped Multimedia section');
const assetSections = rendered.find(node => node.type === 'div' && node.props.className?.includes('threed-project-assets-sections'));
const sections = nodes(assetSections).filter(node => node.type === 'Details' || node.type === 'Multimedia');
assert.equal(sections.at(-1).type, 'Multimedia', 'Multimedia follows all sibling asset and warning sections');
assert.equal(rendered.filter(node => node.type === 'button' && node.props.className?.includes('border-amber-400/60')).length, 2, 'Only assets using the affected reusable Model are highlighted');
const links = rendered.filter(node => node.type === 'a');
assert.equal(links.length, 3, 'Summary and both affected assets provide repair links');
for (const link of links) {
  assert.equal(link.props.href, '/admin/threed/models/7?tab=files');
  assert.equal(link.props.target, '_blank');
  assert.equal(link.props.rel, 'noopener noreferrer');
}
assert.equal(nodes(exportsObject.ProjectAssetsPanel({ ...props, visibleProjectAssets: [] })).filter(node => node.type === 'a').length, 1, 'Warnings remain discoverable when asset search hides affected rows');
assert.equal(nodes(exportsObject.ProjectAssetsPanel({ ...props, resourceIssues: [] })).filter(node => node.type === 'a').length, 0, 'Cleared warnings remove repair links');
console.log('PASS Project Assets: reusable Model identity, Character association, unaffected rows, safe new-tab links, filtered-list diagnostics and cleared warnings');
let openedStarterObjects = 0;
const garden = { id: 10, name: 'Garden', slug: 'garden', parentId: null };
const workshop = { id: 13, name: 'Workshop', slug: 'workshop', parentId: null };
const outdoors = { id: 14, name: 'Outdoors', slug: 'outdoors', parentId: null };
const modelCategoriesById = {
  7: [{ id: 11, name: 'Tools', slug: 'tools', parentId: garden.id, ancestors: [garden] }],
  8: [{ id: 12, name: 'Tools', slug: 'tools', parentId: workshop.id, ancestors: [workshop] }],
};
const { buildModelCategoryHierarchy } = mocks['@/libraries/services/threed/models/model-library-collections-core'];
const libraryCategories = buildModelCategoryHierarchy([
  ...Object.values(modelCategoriesById).map(categories => ({ categories })),
  { categories: [{ id: 15, name: 'Furniture', slug: 'furniture', parentId: outdoors.id, ancestors: [outdoors] }] },
]);
const emptyProject = useProjectAssetCollection([], '', 'all', {}, libraryCategories);
const tour = nodes(exportsObject.ProjectAssetsPanel({
  ...props,
  showTourCategories: true,
  onOpenStarterObjects: () => { openedStarterObjects++; },
  projectAssetTypes: [],
  modelCategories: emptyProject.modelCategories,
  catalogCategoriesStatus: 'ready',
  visibleProjectAssets: [],
}));
assert(tour.some(node => node.props?.storageId === 'type:models'), 'Empty Tour retains the Models category');
assert(tour.some(node => node.props?.storageId === 'type:characters'), 'Empty Tour retains the Characters category');
const categorySelect = tree => tree.find(node => node.type === 'ProjectAssetCategorySelect');
const emptyOptions = Array.from(categorySelect(tour).props.options);
assert.equal(categorySelect(tour).props.value, 'all');
for (const section of tour.filter(node => node.type === 'Details')) {
  assert(!section.props.open, section.props.storageId + ' starts collapsed');
}
assert.equal(tour.find(node => node.type === 'Multimedia').props.defaultOpen, false);
assert.deepEqual(emptyOptions.filter(option => !option.value.startsWith('category:')).map(option => option.value),
  ['all', 'starter-objects', 'environment-maps', 'characters', 'models', 'architecture', 'multimedia']);
const modelLibraryChoices = sharedSelector.modelAssetCategoryChoices(libraryCategories);
assert.deepEqual(emptyOptions.filter(option => option.value.startsWith('category:')).map(({ value, label }) => ({ value, label })),
  Array.from(modelLibraryChoices, ({ value, label }) => ({ value, label })), 'An empty Project uses the same category IDs, order, and counts as the Model Library');
assert.match(emptyOptions.find(option => option.value === 'category:15')?.label ?? '', /Furniture \(1\)$/);
categorySelect(tour).props.onValueChange('starter-objects');
assert.equal(openedStarterObjects, 1, 'The Starter Objects option opens the placing workflow on an empty Project');
let category = 'all';
const controls = nodes(exportsObject.ProjectAssetsPanel({ ...props, setTypeFilter(value) { category = value; } }));
categorySelect(controls).props.onValueChange('models');
assert.equal(category, 'models');
const { visibleAssets } = useProjectAssetCollection(markers, 'instance', category);
assert.equal(visibleAssets.length, 1);
assert.equal(visibleAssets[0].name, 'Model instance');
const filtered = nodes(exportsObject.ProjectAssetsPanel({
  ...props,
  search: 'instance',
  typeFilter: category,
  visibleProjectAssets: visibleAssets,
  showTourCategories: true,
}));
assert.equal(categorySelect(filtered).props.value, 'models');
assert(filtered.some(node => node.props?.storageId === 'type:models' && node.props.open));
assert(!filtered.some(node => node.props?.storageId === 'type:characters' || node.type === 'Multimedia'));
const media = nodes(exportsObject.ProjectAssetsPanel({ ...props, typeFilter: 'multimedia', visibleProjectAssets: [] }));
assert.equal(media.find(node => node.type === 'Multimedia').props.defaultOpen, true);
const environment = nodes(exportsObject.ProjectAssetsPanel({ ...props, typeFilter: 'environment-maps', visibleProjectAssets: [] }));
assert.equal(environment.find(node => node.props?.storageId === 'environment-maps').props.open, true);
assert(!media.some(node => node.props?.storageId === 'environment-maps'));

const catalogWithCharacters = [...libraryCategories, { slug: 'category:16', name: 'Characters', modelCount: 1 }];
const allCategories = nodes(exportsObject.ProjectAssetsPanel({
  ...props,
  modelCategories: catalogWithCharacters,
  catalogCategoriesStatus: 'ready',
  setTypeFilter(value) { category = value; },
}));
const assetChoices = categorySelect(allCategories).props.options;
assert.equal(assetChoices.find(option => option.value === 'characters')?.label, 'Characters');
assert.equal(assetChoices.find(option => option.value === 'category:16')?.label, 'Models › Characters (1)');
categorySelect(allCategories).props.onValueChange('characters');
assert.equal(category, 'characters');
const filteredCharacters = useProjectAssetCollection(markers, '', category, modelCategoriesById, catalogWithCharacters);
assert.deepEqual(Array.from(filteredCharacters.visibleAssets, marker => marker.id), ['Character instance']);
const characterFilter = nodes(exportsObject.ProjectAssetsPanel({
  ...props,
  typeFilter: category,
  visibleProjectAssets: filteredCharacters.visibleAssets,
}));
const characterScope = characterFilter.find(node => node.type === 'Scope' && node.props.value === null);
const characterSection = nodes(characterScope).find(node => node.props?.storageId === 'type:characters');
assert.equal(characterSection?.props.open, true, 'Choosing Characters opens a temporary section independent of saved collapse state');
assert.ok(allCategories.some(node => node.type === 'Scope' && node.props.value === 'assets:8' && Array.isArray(node.props.children)), 'All Asset Categories retains persisted section state');
let addAssetCalls = [];
const addAssetActions = {
  characters: { label: 'Add Character', onClick: () => addAssetCalls.push('characters') },
  farmbots: { label: 'Add FarmBot', onClick: () => addAssetCalls.push('farmbots') },
  beds: { label: 'Add Bed', onClick: () => addAssetCalls.push('beds') },
  plantings: { label: 'Add Planting', onClick: () => addAssetCalls.push('plantings') },
};
const emptyCharacters = nodes(exportsObject.ProjectAssetsPanel({ ...props, typeFilter: 'characters', visibleProjectAssets: [], addAssetActions }));
assert.ok(emptyCharacters.some(node => node.props?.children === 'No Characters placed yet'));
for (const [assetType, { label }] of Object.entries(addAssetActions)) {
  assert.ok(categorySelect(emptyCharacters).props.options.some(option => option.value === assetType), 'Addable asset types are available in an empty Project');
  const assetTypeView = nodes(exportsObject.ProjectAssetsPanel({ ...props, typeFilter: assetType, visibleProjectAssets: [], addAssetActions }));
  assetTypeView.find(node => node.type === 'button' && node.props.children === label).props.onClick();
}
assert.deepEqual(addAssetCalls, Object.keys(addAssetActions));

const { selectedCategory, modelCategories, visibleAssets: categoryMatches } = useProjectAssetCollection(markers, 'instance', 'category:10', modelCategoriesById, libraryCategories);
assert.equal(selectedCategory, 'category:10');
assert.deepEqual(Array.from(categoryMatches, marker => marker.id), ['Model instance'], 'Project category searches use Model ID and ignore a Character with that same referenced Model');
assert.equal(useProjectAssetCollection(markers, '', 'category:404', modelCategoriesById).selectedCategory, 'all');
const categorizedControls = nodes(exportsObject.ProjectAssetsPanel({
  ...props,
  modelCategories,
  catalogCategoriesStatus: 'ready',
  typeFilter: selectedCategory,
  visibleProjectAssets: categoryMatches,
  setTypeFilter(value) { category = value; },
}));
const categorizedSelect = categorySelect(categorizedControls);
const categoryOptions = Array.from(categorizedSelect.props.options);
assert.ok(categoryOptions.some(option => option.value === 'category:11' && option.depth > 0));
assert.ok(categoryOptions.some(option => option.value === 'category:12' && option.depth > 0));
assert.match(categoryOptions.find(option => option.value === 'category:11')?.label ?? '', /Garden.*Tools/);
assert.match(categoryOptions.find(option => option.value === 'category:12')?.label ?? '', /Workshop.*Tools/);
assert.match(categoryOptions.find(option => option.value === 'category:15')?.label ?? '', /Furniture \(1\)$/);
categorizedSelect.props.onValueChange('category:11');
assert.equal(category, 'category:11', 'Project Assets preserves the selected category ID');

const multipleInstances = useProjectAssetCollection([
  ...markers,
  asset('Second Model instance', 'models', { id: 502, modelId: 7 }),
], '', 'category:10', modelCategoriesById, libraryCategories);
assert.equal(multipleInstances.modelCategories, libraryCategories, 'Placing the same Model twice does not change the catalog count');
assert.deepEqual(Array.from(multipleInstances.visibleAssets, marker => marker.id), ['Model instance', 'Second Model instance']);

const placedCategories = useProjectAssetCollection(markers, '', 'category:10', modelCategoriesById);
for (const catalogCategoriesStatus of ['loading', 'unavailable', undefined]) {
  const fallbackView = nodes(exportsObject.ProjectAssetsPanel({
    ...props,
    modelCategories: placedCategories.modelCategories,
    typeFilter: placedCategories.selectedCategory,
    visibleProjectAssets: placedCategories.visibleAssets,
    catalogCategoriesStatus,
  }));
  assert.equal(categorySelect(fallbackView).props.options.find(option => option.value === 'category:10')?.label, 'Garden',
    'Placed Model categories have no Library count when catalog metadata is missing');
}
assert.equal(sharedSelector.modelAssetCategoryChoices([{ ...libraryCategories[0], modelCount: 0 }])[0].label,
  `${libraryCategories[0].name} (0)`, 'A known zero count is shown');

let browseCategory = null;
const emptyCategory = useProjectAssetCollection([], '', 'category:15', {}, libraryCategories);
assert.equal(emptyCategory.selectedCategory, 'category:15', 'Selecting an unplaced catalog category preserves the ID');
assert.equal(emptyCategory.visibleAssets.length, 0);
const emptyCategoryView = nodes(exportsObject.ProjectAssetsPanel({
  ...props,
  modelCategories: emptyCategory.modelCategories,
  catalogCategoriesStatus: 'ready',
  typeFilter: emptyCategory.selectedCategory,
  visibleProjectAssets: emptyCategory.visibleAssets,
  onBrowseModelCategory(value) { browseCategory = value; },
}));
const browseButton = emptyCategoryView.find(node => node.props?.children === 'Add Model');
assert.ok(browseButton, 'An unplaced catalog category can be opened in the Model Library');
browseButton.props.onClick();
assert.equal(browseCategory, 'category:15');
console.log('PASS Project Assets category menu: Characters remain visible in the selected filter, shared Library counts, unavailable counts, empty-category browsing, combined search, and Multimedia filtering');

let selected = null;
const guest = nodes(exportsObject.ProjectAssetsPanel({
  ...props,
  canEditProject: false,
  onSelectAsset: marker => { selected = marker; },
}));
assert.equal(guest.filter(node => node.type === 'a').length, 0, 'Guest diagnostics have no private Admin repair links');
assert(!guest.some(node => node.props?.['aria-label'] === 'Sensor Tools'), 'Guest cannot create or edit Sensors');
assert(guest.some(node => node.type === 'Multimedia'), 'Guest retains Album browsing');
assert(!categorySelect(guest).props.options.some(option => option.value === 'starter-objects'), 'Guests have no placement shortcut');
guest.find(node => node.type === 'button' && node.props.className?.includes('border-amber-400/60')).props.onClick();
assert.equal(selected.id, markers[0].id, 'Guest selection keeps the placed asset identity');
console.log('PASS guest Project Assets: browse/select/Multimedia without Admin or Sensor editing');
