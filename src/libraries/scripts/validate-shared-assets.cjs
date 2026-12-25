// Exercise the shared cards and the Module catalog reader without a server, files or live accounts.
const assert = require('node:assert/strict');
const libraryFixture = require('./asset-library-fixture.cjs');
require('tsx/cjs');
const { readActiveFarmBots, readModuleLibrary } = require('../project-assets/module-library.ts');

function nodes(value) {
  if (Array.isArray(value)) return value.flatMap(nodes);
  return value?.props ? [value, ...nodes(value.props.children)] : [];
}

function checkBrowser() {
  const { AssetLibrary } = libraryFixture();
  const events = [];
  const entries = Array.from({ length: 28 }, (_, index) => {
    const id = index + 1;
    return {
      id,
      name: id === 1 ? 'Red oak' : `Model ${id}`,
      detail: id === 1 ? 'Quercus rubra' : 'GLB',
      categories: [id <= 2 ? 'Trees' : 'Structures'],
      personal: id !== 2,
      publicLibrary: id <= 2,
      assigned: id === 1,
      selected: id === 1,
      disabled: id === 2,
      action: 'Place',
      thumbnail: id === 1 ? '/oak.webp' : undefined,
      onAction: () => events.push(`place ${id}`),
      onInspect: () => events.push(`inspect ${id}`),
      onDragStart: id === 1 ? () => events.push(`drag ${id}`) : undefined,
    };
  });
  const props = {
    label: 'Models',
    icon: 'Box',
    entries,
  };
  const render = () => nodes(AssetLibrary(props));
  const find = predicate => {
    const node = render().find(predicate);
    assert(node, `Missing shared control: ${predicate}`);
    return node.props;
  };
  const field = label => find(node => node.props['aria-label'] === label);
  const button = name => find(node => node.type === 'Button' && node.props.children === name);
  const action = title => find(node => node.props.title === title);
  const change = (label, value) => field(label).onChange({ target: { value } });
  const cards = () => render().filter(item => item.type === 'li');
  const names = () => render().filter(item => item.props.title?.startsWith('Place ')).map(item => item.props.title);

  assert.equal(cards().length, 25);
  assert.equal(field('List view')['aria-pressed'], true);
  assert.equal(button('Previous').disabled, true);
  button('Next').onClick();
  assert.deepEqual(names(), ['Place Model 26', 'Place Model 27', 'Place Model 28']);
  assert.equal(button('Next').disabled, true);
  change('Models per page', '50');
  assert.equal(cards().length, 28);
  change('Models per page', '25');
  button('Last').onClick();
  change('Search Models', '  RUBRA ');
  assert.deepEqual(names(), ['Place Red oak'], 'A detail match resets the page');
  change('Search Models', 'oak');
  assert.deepEqual(names(), ['Place Red oak']);
  field('Clear search models').onClick({ currentTarget: {} });
  change('Asset Category', 'Trees');
  change('Asset source', 'public');
  assert.deepEqual(names(), ['Place Red oak', 'Place Model 2']);
  change('Module assignment', 'available');
  assert.deepEqual(names(), ['Place Model 2']);
  assert.equal(action('Place Model 2').disabled, true);
  change('Asset source', 'personal');
  assert.equal(cards().length, 0);
  assert(render().some(node => node.props.children === 'No assets match these filters.'));
  change('Module assignment', 'assigned');
  assert.deepEqual(names(), ['Place Red oak'], 'A personal entry can also be in the public Library');
  field('Grid view').onClick();
  assert.equal(field('Grid view')['aria-pressed'], true);
  assert.match(find(node => node.type === 'ul').className, /grid-cols/);
  assert.equal(field('Inspect Red oak')['aria-pressed'], true);
  assert.equal(find(node => node.type === 'img').src, '/oak.webp');
  assert.deepEqual(events, [], 'Browsing never selects or places an asset');
  field('Inspect Red oak').onClick();
  action('Place Red oak').onClick();
  cards()[0].props.onDragStart();
  assert.deepEqual(events, ['inspect 1', 'place 1', 'drag 1']);
  field('List view').onClick();
  assert.doesNotMatch(find(node => node.type === 'ul').className, /grid-cols/);
  change('Asset Category', '');
  change('Asset source', '');
  change('Module assignment', '');
  props.busy = true;
  for (const control of ['Search Models', 'Asset Category', 'Asset source', 'Module assignment', 'Inspect Red oak']) {
    assert.equal(field(control).disabled, true, control);
  }
  assert.equal(action('Place Red oak').disabled, true);
  assert.equal(button('Next').disabled, true);
  assert.equal(cards()[0].props.draggable, false);
  assert.equal(cards()[0].props.onDragStart, undefined);

  // Project Models already have hierarchical search and categories supplied by the parent.
  props.busy = false;
  props.collection = {
    category: 'all',
    hasPublicItems: true,
    search: '',
    onSearchChange: value => { props.collection.search = value; },
  };
  render();
  change('Search Models', 'ancestor category');
  assert.equal(field('Search Models').value, 'ancestor category');
  assert.equal(cards().length, 25, 'Parent-filtered Models are not filtered a second time');
  assert(!render().some(node => node.props['aria-label'] === 'Asset Category'));
  button('Next').onClick();
  props.collection.category = 'garden';
  render();
  assert.equal(cards().length, 25, 'Changing the collection returns to the first page');
}

async function checkCatalog() {
  const original = globalThis.fetch;
  const signal = new AbortController().signal;
  const config = {
    assetType: 'threed_models',
    fetchEndpoint: '/api/threed/models',
    nameField: 'modelName',
    displayFields: [
      'modelName',
      'modelType',
    ],
  };
  const tasks = {
    assetType: 'threed_tasks',
    fetchEndpoint: '/api/threed/tasks',
    nameField: 'title',
    displayFields: [
      'title',
      'status',
    ],
  };
  const plantings = {
    assetType: 'threed_plantings',
    fetchEndpoint: '/api/threed/plantings',
    nameField: 'plantingId',
    displayFields: [
      'plantingId',
      'plantId',
      'bedId',
    ],
  };
  const scope = {
    projectId: 20,
    moduleId: 6,
    moduleType: 'threed',
    assetType: config.assetType,
    isActive: true,
  };
  const assignments = [
    {
      ...scope,
      assetId: 101,
    },
    {
      ...scope,
      assetId: 1,
      projectId: 21,
    },
    {
      ...scope,
      assetId: 2,
      moduleId: 7,
    },
    {
      ...scope,
      assetId: 3,
      moduleType: 'multimedia',
    },
    {
      ...scope,
      assetId: 4,
      assetType: 'threed_plants',
    },
    {
      ...scope,
      assetId: 5,
      isActive: false,
    },
  ];
  const rows = Array.from({ length: 102 }, (_, index) => ({
    id: index + 1,
    modelName: `Model ${index + 1}`,
    modelType: 'glb',
    categories: [{ name: 'Trees' }],
    thumbnailUrl: '/tree.webp',
    isPublic: index !== 0,
    isLibraryItem: index !== 1,
    isActive: index !== 2,
    status: index === 3 ? 'inactive' : 'active',
    metadata: { privateValue: true },
  }));
  const offsets = [];
  const taskOffsets = [];
  const farmBotOffsets = [];
  let fail = false;
  let expected = config;
  let taskCount = '2';
  globalThis.fetch = async (url, options) => {
    assert.equal(options.cache, 'no-store');
    assert.equal(options.method ?? 'GET', 'GET');
    const { pathname, searchParams } = new URL(url, 'https://fixture.invalid');
    if (expected === 'farmbots') {
      assert.equal(pathname, '/api/threed/farmbots', 'Only the FarmBot inventory may be read');
      const offset = farmBotOffsets.length * 100;
      assert.deepEqual(Object.fromEntries(searchParams), {
        isActive: 'true',
        limit: '100',
        offset: String(offset),
      });
      farmBotOffsets.push(offset);
      return Response.json({
        success: true,
        data: Array.from({ length: offset === 0 ? 100 : 1 }, (_, index) => ({
          id: offset + index + 1,
          name: `FarmBot ${offset + index + 1}`,
          assetCode: `FB-${offset + index + 1}`,
          status: 'active',
          isActive: true,
        })),
        pagination: { total: 101 },
      });
    }
    assert.equal(options.signal, signal);
    if (pathname === '/api/project/assets') {
      assert.deepEqual(Object.fromEntries(searchParams), {
        projectId: '20',
        moduleId: '6',
        moduleType: 'threed',
        assetType: expected.assetType,
      });
      return Response.json({
        success: true,
        data: assignments,
      });
    }
    assert.equal(pathname, expected.fetchEndpoint);
    assert.equal(searchParams.get('limit'), '100');
    assert(searchParams.has('offset'));
    const offset = Number(searchParams.get('offset'));
    if (expected === plantings) {
      assert.equal(offset, 0);
      return Response.json({
        success: true,
        data: [{
          id: 12,
          plantingId: 'P-12',
          name: 'Kitchen garden',
          plantId: 4,
          bedId: 8,
          plant: { commonName: 'Tomato' },
          bed: { name: 'South bed' },
        }],
        pagination: { total: 1 },
      });
    }
    if (expected === tasks) {
      taskOffsets.push(offset);
      return Response.json({
        success: true,
        data: [offset === 0 ? {
          id: 102,
          title: 'Water seedlings',
          userId: 'public-owner',
          status: 'pending',
        } : {
          id: 101,
          title: 'Inspect beds',
          userId: 'current-owner',
          status: 'completed',
        }],
        pagination: { total: taskCount },
      });
    }
    offsets.push(offset);
    if (fail && offset === 100) return Response.json({ success: false }, { status: 503 });
    return Response.json({
      success: true,
      data: rows.slice(offset, offset + 100),
      pagination: { total: rows.length },
    });
  };
  try {
    const read = () => readModuleLibrary(scope.projectId, scope.moduleId, expected, signal, 'current-owner');
    const catalog = await read();
    assert.deepEqual(offsets, [0, 100]);
    assert.equal(catalog.length, rows.length);
    assert.deepEqual(catalog.filter(item => item.assigned).map(item => item.id), [101]);
    assert.deepEqual(catalog[0], {
      id: 101,
      type: config.assetType,
      name: 'Model 101',
      detail: 'glb',
      categories: ['Trees'],
      thumbnail: '/tree.webp',
      publicLibrary: true,
      assigned: true,
    });
    assert.equal(catalog.filter(item => !item.publicLibrary).length, 4);
    fail = true;
    await assert.rejects(read(), /Asset list unavailable/, 'A failed second page must reject the partial catalog');
    expected = tasks;
    const taskRows = await read();
    assert.deepEqual(taskOffsets, [0, 1], 'A page containing only other owners’ Tasks must not end the search');
    assert.deepEqual(taskRows.map(item => item.name), ['Inspect beds'], 'Other accounts’ pending public Tasks cannot be assigned');
    assert(taskRows.every(item => !item.assigned), 'A Model assignment cannot assign a Task with the same ID');
    taskCount = '2.5';
    await assert.rejects(read(), /Missing asset count/);
    expected = plantings;
    const [planting] = await read();
    assert.equal(planting.name, 'Kitchen garden');
    assert.equal(planting.detail, 'P-12 · Tomato · South bed');
    expected = 'farmbots';
    const farmBots = await readActiveFarmBots();
    assert.deepEqual(farmBotOffsets, [0, 100]);
    assert.equal(farmBots.length, 101);
    assert.deepEqual(farmBots.at(-1), {
      id: 101,
      name: 'FarmBot 101',
      assetCode: 'FB-101',
      status: 'active',
    });
  } finally {
    globalThis.fetch = original;
  }
}

checkBrowser();
checkCatalog().then(() => console.log('PASS shared Asset Library browsing, placement, busy guards and scoped Module assignment reads (offline).'))
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
