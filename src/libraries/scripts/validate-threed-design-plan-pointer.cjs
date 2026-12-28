// Actual DesignPlan handlers, with React scheduling/SVG capture doubles and no browser or persistence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const ts = require('typescript');
const service = 'src/libraries/services/threed/design/';
const compile = source => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
function load(file, dependencies = {}, globals = {}) {
  const exports = {};
  vm.runInNewContext(compile(fs.readFileSync(file, 'utf8')), {
    exports, crypto, console, ...globals,
    require(name) { assert(name in dependencies, `Unexpected Design pointer fixture dependency: ${name}`); return dependencies[name]; },
  });
  return exports;
}
const sceneUnits = load('src/libraries/services/threed/scene-units.ts');
const document = load(service + 'document.ts', { '../scene-units': sceneUnits });
const navigation = load(service + 'plan-navigation.ts', { './document': document });
const terrain = load('src/libraries/services/threed/terrains/terrain-core.ts');
const terrainPlan = load('src/components/threed/design/terrain-plan.ts', {
  '@/libraries/services/threed/terrains/terrain-core': terrain,
});
const properties = load(service + 'object-properties.ts', { './document': document });
// Use the real footprint function without initializing unrelated Three/WebGL geometry owners.
const geometryAst = ts.createSourceFile('geometry.ts', fs.readFileSync(service + 'geometry.ts', 'utf8'), ts.ScriptTarget.Latest, true);
const footprintSource = geometryAst.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'wallFootprint').getText(geometryAst);
const footprintScope = { exports: {}, ...document };
vm.runInNewContext(compile(footprintSource), footprintScope);
const wallFootprint = footprintScope.exports.wallFootprint;
const jsx = (type, props) => ({ type, props });
const flatten = tree => tree && typeof tree === 'object' ? [tree, ...[tree.props?.children].flat(Infinity).flatMap(flatten)] : [];
const plain = value => JSON.parse(JSON.stringify(value));
const initialView = { x: 80, y: 80, scale: 45 };
const room = document.validateDesign({
  ...document.newDesign(),
  nodes: [{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 3.048, z: 0 }, { id: 'c', x: 3.048, z: 3.048 }, { id: 'd', x: 0, z: 3.048 }],
  walls: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'a']].map(([start, end], index) => ({ id: `w${index}`, levelId: 'ground', start, end, height: 2.4384, thickness: .1524, elevation: 0 })),
  floors: [{ id: 'floor', levelId: 'ground', vertices: ['a', 'b', 'c', 'd'], thickness: .1524, elevation: 0 }],
});

{
  const styled = structuredClone(room);
  styled.version = 11;
  styled.walls[0].name = 'Entry Wall';
  styled.walls[0].appearance = { color: '#aabbcc', transparency: 25, texture: 'https://fixture.public.blob.vercel-storage.com/wood.png' };
  const ids = new Set([...styled.walls, ...styled.floors].map(item => item.id));
  const result = properties.duplicateDesignSelection(styled, ids, crypto.randomUUID);
  const reopened = document.validateDesign(plain(result.document));
  assert.equal(result.copies.size, 5);
  assert.equal(reopened.nodes.length, 8);
  const floor = reopened.floors.find(item => item.id === result.copies.get('floor'));
  const wall = reopened.walls.find(item => item.id === result.copies.get('w0'));
  assert.deepEqual(plain(floor.vertices.slice(0, 2)), [wall.start, wall.end]);
  assert.equal(wall.name, styled.walls[0].name);
  assert.deepEqual(plain(wall.appearance), styled.walls[0].appearance);
  assert.equal(room.nodes.length, 4);
}

function fixture(overrides = {}) {
  const slots = [], captures = new Set(), events = new Map();
  let cursor = 0, pending = [], dirty = true, tree, svgElement, preview = null;
  const effects = [], calls = { select: [], commit: [], view: [], complete: [], message: [] };
  const element = {
    getBoundingClientRect: () => ({ left: 100, top: 50, width: 600, height: 280 }), focus() {},
    setPointerCapture: id => captures.add(id), hasPointerCapture: id => captures.has(id), releasePointerCapture: id => captures.delete(id),
    addEventListener: (name, handler) => events.set(name, handler), removeEventListener: name => events.delete(name),
  };
  const changed = (previous, next) => !previous || !next || next.some((value, index) => !Object.is(value, previous[index]));
  const hooks = {
    useRef(value) { const index = cursor++; return slots[index] ??= { current: value }; },
    useId() { const index = cursor++; return slots[index] ??= 'plan-test'; },
    useState(value) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof value === 'function' ? value() : value;
      return [slots[index], next => { const value = typeof next === 'function' ? next(slots[index]) : next; if (!Object.is(value, slots[index])) { slots[index] = value; dirty = true; } }];
    },
    useCallback(callback, dependencies) { const index = cursor++; if (!slots[index] || changed(slots[index].deps, dependencies)) slots[index] = { callback, deps: dependencies }; return slots[index].callback; },
    useMemo(factory, dependencies) { const index = cursor++; if (!slots[index] || changed(slots[index].deps, dependencies)) slots[index] = { value: factory(), deps: dependencies }; return slots[index].value; },
    useLayoutEffect() {},
    useEffectEvent(callback) { return callback; },
    useEffect(callback, dependencies) {
      const index = cursor++;
      if (!effects[index] || changed(effects[index].deps, dependencies)) { pending.push(() => { effects[index]?.cleanup?.(); effects[index] = { deps: dependencies, cleanup: callback() }; }); }
    },
  };
  const props = {
    document: room, activeLevelId: 'ground', selected: 'w0', tool: 'select', gridSnap: false, cancelToken: 0, planView: { ...initialView },
    onSelect(id) { calls.select.push(id); props.selected = id; dirty = true; },
    onCommit(doc) { calls.commit.push(doc); props.document = doc; dirty = true; },
    onPreview(doc) { if (preview !== doc) { preview = doc; dirty = true; } },
    onViewChange(view) { calls.view.push(view); props.planView = view; dirty = true; },
    onMessage(message) { calls.message.push(message); },
    onDrawComplete(id) { calls.complete.push(id); props.selected = id; props.tool = 'select'; dirty = true; },
    ...overrides,
  };
  const plan = load('src/components/threed/design/DesignPlan.tsx', {
    'react': hooks, 'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'fragment' },
    'react-dom': { createPortal: content => content },
    'lucide-react': { Focus: 'focus', Maximize: 'maximize', RotateCcw: 'reset' },
    '@/components/ui/context-menu': Object.fromEntries(['ContextMenu','ContextMenuTrigger','ContextMenuContent','ContextMenuItem','ContextMenuLabel','ContextMenuSeparator'].map(name => [name, name])),
    './WallCutoutEditor': { WallCutoutEditor: 'wall-cutout-editor' },
    './DesignAction': { DesignAction: 'action' }, '@/components/ui/button': { Button: 'button' }, '@/components/ui/separator': { Separator: 'separator' },
    '@/libraries/services/threed/design/document': document,
    '@/libraries/services/threed/design/plan-navigation': navigation,
    '@/libraries/services/threed/design/object-properties': properties,
    '@/libraries/services/threed/design/geometry': { wallFootprint },
    '@/libraries/services/threed/terrains/terrain-core': terrain,
    './terrain-plan': terrainPlan,
  }, {
    Event,
    window: { prompt:()=> 'Room', addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true },
    ResizeObserver: class { observe() {} disconnect() {} },
  });
  function flush() {
    for (let count = 0; dirty; count++) {
      assert(count < 20, 'DesignPlan mock scheduling failed to settle.');
      dirty = false; cursor = 0; pending = [];
      tree = plan.DesignPlan({ ...props, displayDocument: preview ?? props.document });
      svgElement = flatten(tree).find(node => node.type === 'svg');
      assert(svgElement); svgElement.props.ref.current = element;
      for (const effect of pending) effect();
    }
  }
  function pointer(name, x = 350, y = 210, options = {}) {
    const { entity = null, model = null, node = null, wallSplit = null, floorEdge = null, roofEdge = null, stairPoint = null, cutoutCorner = null, openingJamb = null, insert = false, moveHandle = false, ...values } = options;
    const target = {
      closest(selector) {
        if (selector === '[data-stair-outline-point]' && stairPoint !== null) return { getAttribute: () => String(stairPoint), hasAttribute: () => insert };
        if (selector === '[data-cutout-vertex]' && cutoutCorner !== null) return { getAttribute: () => String(cutoutCorner), hasAttribute: () => insert };
        if (selector === '[data-floor-edge]' && floorEdge !== null) return { getAttribute: () => String(floorEdge) };
        if (selector === '[data-roof-edge]' && roofEdge !== null) return { getAttribute: () => String(roofEdge) };
        if (selector === '[data-wall-split]' && wallSplit) return { getAttribute: () => wallSplit };
        if (selector === '[data-selection-handle]' && moveHandle) return { getAttribute: () => 'move' };
        if (selector === '[data-entity]' && entity) return { getAttribute: () => entity };
        if (selector === '[data-plan-model]' && model) return { getAttribute: () => model };
        return null;
      },
      getAttribute: name => name === 'data-node' ? node : name === 'data-opening-jamb' ? openingJamb : null,
    };
    const event = { clientX: x + 100, clientY: y + 50, pointerId: 7, button: 0, altKey: false, shiftKey: false, preventDefault() {}, target, currentTarget: element, ...values };
    svgElement.props[name](event); flush();
  }
  const api = { props, calls, captures, events, pointer, flush, get preview() { return preview; }, get tree() { return tree; },
    update(values) { Object.assign(props, values); dirty = true; flush(); },
    click(x, y, options) { pointer('onPointerDown', x, y, options); pointer('onPointerUp', x, y, options); },
    world(x, z) { return { x: props.planView.x + x * props.planView.scale, y: props.planView.y + z * props.planView.scale }; },
  };
  flush(); return api;
}

{
  const width = 0.9;
  const door = { id: 'hinged-door', wallId: 'w0', kind: 'door', offset: 0.5, width, height: 2, sill: 0 };
  for (const operation of ['inward', 'outward']) {
    for (const hingeSide of ['start', 'end']) {
      const draft = { ...room, version: 14, stairs: [], openings: [{ ...door, hingeSide, operation, isOpen: false }] };
      const plan = fixture({ document: document.validateDesign(draft), selected: door.id });
      const symbol = () => flatten(plan.tree).find(node => node.props['data-door-operation'] === operation);
      const hinge = hingeSide === 'end' ? width : 0;
      const latch = width - hinge;
      const swingZ = operation === 'outward' ? width : -width;
      const sweep = (latch - hinge) * swingZ > 0 ? 1 : 0;
      assert.equal(flatten(symbol()).find(node => node.type === 'circle').props.cx, hinge);
      assert.equal(flatten(symbol()).find(node => node.type === 'path').props.d, `M ${latch} 0 A ${width} ${width} 0 0 ${sweep} ${hinge} ${swingZ}`);
      assert.equal(flatten(symbol()).find(node => node.type === 'line').props.x2, latch, 'Closed leaves stay in the opening.');
      plan.update({ document: document.validateDesign({ ...draft, openings: [{ ...draft.openings[0], isOpen: true }] }) });
      const leaf = flatten(symbol()).find(node => node.type === 'line');
      assert.equal(leaf.props.x1, hinge);
      assert.equal(leaf.props.x2, hinge);
      assert.equal(leaf.props.y2, swingZ);
    }
  }
  const withHinge = document.validateDesign({ ...room, version: 14, stairs: [], openings: [{ ...door, hingeSide: 'end' }] });
  const plan = fixture({ document: withHinge, selected: null, tool: 'stairs' });
  plan.click(300, 80);
  plan.click(300, 194);
  assert.equal(plan.props.document.version, 14);
  assert.equal(plan.props.document.stairs.length, 1);
  assert.equal(plan.props.document.openings[0].hingeSide, 'end');
  console.log('PASS: 2D Door hinge marker, selected closed swing preview and open leaf follow independent hinge and swing choices.');
}

{
  const design = { ...room, version: 9, walls: room.walls.map((wall, i) => ({ ...wall, name: `Wall ${i + 1}` })) };
  const picks = [];
  const details = [];
  const f = fixture({ document: design, selected: 'w0', onModelSelect: id => picks.push(id), onOpenDetailsCard: id => details.push(id),
    modelImages: [{ id: 'tree', url: null, corners: [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 0, z: 1 }] }],
  });
  const open = hit => f.pointer('onContextMenuCapture', 130, 80, { button: 2, ...hit });
  const menu = label => flatten(f.tree).find(item => item.type === 'ContextMenuItem'
    && flatten(item).some(node => [node.props.children].flat().includes(label)));
  open({ entity: 'w1' });
  menu('Open DetailsCard').props.onSelect();
  assert.deepEqual(details, ['w1'], 'DetailsCard targets the clicked Wall while another Wall is selected.');
  menu('Duplicate Wall').props.onSelect();
  f.flush();
  assert.equal(f.props.document.walls.at(-1).name, 'Wall 2', 'Right-click duplicates the clicked wall, even with a different wall selected.');
  open({});
  assert.equal(menu('Duplicate Wall'), undefined, 'Blank canvas has no clicked Wall.');
  assert.ok(menu('Duplicate Selection'), 'Blank canvas offers an explicit action for the current selection.');
  assert.equal(menu('Open DetailsCard'), undefined, 'Blank canvas cannot open a Model DetailsCard.');
  assert.equal(menu('Zoom to Selection'), undefined, 'Blank canvas commands must not target a previous selection.');
  assert.ok(menu('Show Dimensions'));
  open({ model: 'tree' });
  assert.equal(menu('Duplicate Wall'), undefined, 'A Model footprint cannot inherit wall actions.');
  assert.equal(menu('Duplicate Selection'), undefined);
  assert.deepEqual(picks, [], 'Opening the context menu leaves the current selection in place.');
  menu('Open DetailsCard').props.onSelect();
  assert.deepEqual(picks, ['tree'], 'Open DetailsCard selects the clicked Project Model.');
  f.update({ disabled: true });
  open({});
  assert.equal(menu('Duplicate Selection'), undefined, 'Read-only Projects cannot duplicate the selection.');
  open({ entity: 'w1' });
  assert.equal(menu('Duplicate Wall'), undefined, 'Read-only Projects cannot duplicate on right-click.');
  assert.ok(menu('Select Object'));
  assert.equal(menu('Open DetailsCard').props.disabled, false, 'Guests can inspect the clicked Wall.');
  open({ model: 'tree' });
  assert.equal(menu('Open DetailsCard').props.disabled, false, 'Guests can inspect the clicked Model.');
  assert.equal(f.calls.commit.length, 1);
}

{
  const character = { id: 'characters-24', name: 'Farmer Kathryn', position: { x: -373.3, y: 238, z: -227.6 } };
  for (const scale of [0.05, 5]) {
    const f = fixture({
      metersPerSceneUnit: 0.3048,
      characters: [character],
      selectedCharacterId: character.id,
      planView: { x: 300, y: 200, scale },
    });
    const marker = flatten(f.tree).find(node => node.props['data-plan-character'] === character.id);
    assert(marker, 'Design renders the Character above imported Model art');
    assert.equal(marker.props.transform, 'translate(' + character.position.x * 0.3048 + ' ' + character.position.z * 0.3048 + ') scale(' + 1 / scale + ')');
    assert.equal(marker.props.pointerEvents, 'none', 'Character marks must not block Design tool gestures');
    assert.equal(flatten(marker).find(node => node.type === 'circle').props.r, 7);
    assert.equal(flatten(marker).find(node => node.type === 'text').props.children, character.name);
  }
  const plan = fixture({
    document: document.newDesign(),
    characters: [
      character,
      { ...character, id: 'characters-25', position: { x: 10, y: 0, z: 10 } },
      { ...character, id: 'characters-invalid', position: { x: Infinity, y: 0, z: 0 } },
    ],
    selectedCharacterId: character.id,
    metersPerSceneUnit: 0.3048,
    planView: { x: 300, y: 200, scale: 0.05 },
  });
  for (const label of ['Fit Plan', 'Zoom to Selection']) {
    const action = flatten(plan.tree).find(node => node.type === 'action' && node.props.label === label);
    assert.equal(action.props.disabled, false, `${label} includes Characters`);
    action.props.onClick();
    const lastView = plan.calls.view.at(-1);
    assert(Number.isFinite(lastView.x) && Number.isFinite(lastView.y) && lastView.scale > 0.05);
  }
}

// Terrain footprint remains visible above an opaque Model plan image.
{
  const definition = terrain.generateTerrainDefinition(1);
  const placement = terrain.parseTerrainPlacement({
    id: null,
    threedId: 1,
    terrainId: 2,
    terrainRevision: 1,
    centerXM: 0,
    centerZM: 0,
    rotationYDeg: 0,
    scale: 0.08,
  });
  const f = fixture({
    terrain: { name: 'New Terrain', definition, placement },
    modelImages: [{ id: 'field', url: 'fixture', corners: [{ x: -20, z: -20 }, { x: 20, z: -20 }, { x: -20, z: 20 }] }],
  });
  const nodes = flatten(f.tree);
  const imageIndex = nodes.findIndex(node => node.type === 'image');
  const outlineIndex = nodes.findIndex(node => node.props?.['data-plan-terrain-outline'] === 2);
  const fillIndex = nodes.findIndex(node => node.props?.['data-plan-terrain'] === 2);
  assert.ok(fillIndex >= 0 && fillIndex < imageIndex, 'Terrain contours remain below the Model image');
  assert.equal(nodes[fillIndex].props.pointerEvents, 'none');
  assert.deepEqual(new Set(flatten(nodes[fillIndex]).filter(node => node.type === 'path').map(node => node.props.fill)),
    new Set(['#091423', '#f8fafc']), 'Without Level Colors the Plan retains signed relief');
  assert.ok(outlineIndex > imageIndex, 'Terrain footprint remains visible above an opaque Ground Map Model image');
  assert.equal(nodes[outlineIndex].props.pointerEvents, 'none', 'Terrain outline cannot block Model selection');
}

// A grade crossing the entire rotated perimeter, including a right-angle cut
// exactly on source stations. Compare SVG fills at both rims and between bands.
for (const rotationYDeg of [73, 90]) {
  const radians = rotationYDeg * Math.PI / 180;
  const palette = terrain.defaultTerrainElevationColors();
  palette.seaLevelM = -.425;
  palette.bands[2].enabled = false;
  palette.waterEnabled = rotationYDeg === 73;
  const source = terrain.generateStarterTerrain('garden', 1);
  source.appearance.elevationColors = palette;
  const definition = terrain.updateTerrainAuthoring(source, [{
    type: 'path',
    drawing: {
      id: 'a4ad70ab-14c5-42b0-b574-97b54e59874b',
      mode: 'straight',
      squareEnds: true,
      followPerimeter: true,
      points: [-48, 48].map(x => ({
        xM: x * Math.cos(radians),
        zM: -x * Math.sin(radians),
      })),
      startHeightM: -3,
      endHeightM: 3,
      radiusM: 80,
      feather: 0,
      hidden: false,
    },
  }]);
  const placement = {
    terrainId: 9,
    centerXM: 2,
    centerZM: -3,
    rotationYDeg: 0,
    scale: .5,
  };
  const surface = terrain.extendTerrainToMap({ definition, placement }, {
    centerX: 4,
    centerZ: -6,
    rotationY: rotationYDeg,
    width: 64,
    length: 60,
  }, .5);
  const plan = fixture({ terrain: surface });
  const group = flatten(plan.tree).find(node => node.props?.['data-plan-terrain'] === 9);
  assert.equal(group.props.transform, `translate(2 -3) rotate(${-rotationYDeg}) scale(0.5)`);
  const elements = flatten(group);
  const base = elements.find(node => node.type === 'rect').props.fill;
  const layers = elements.filter(node => node.type === 'path').map(({ props }) => {
    assert.equal(props.fillRule, 'evenodd');
    const rings = props.d.split('Z').filter(Boolean).map(ring => ring.slice(1).split(' ').map(pair => {
      const [x, z] = pair.split(',').map(Number);
      return { x, z };
    }));
    return {
      fill: props.fill,
      rings,
    };
  });
  assert.ok(layers.length <= palette.bands.length);
  const paint = terrainPlan.terrainPlanPaint(surface.definition);
  assert.equal(terrainPlan.terrainPlanPaint(surface.definition), paint);
  for (const x of [-31.9, -10, -6.75, -6.4, -5, 0, 2.75, 2.85, 12, 20, 31.9]) {
    for (const z of [-29.9, 0, 29.9]) {
      let fill = base;
      for (const layer of layers) {
        if (layer.rings.filter(ring => document.insidePolygon({ x, z }, ring)).length % 2) fill = layer.fill;
      }
      assert.equal(fill, terrain.terrainElevationColor(palette, x / 16, source.appearance.color), `Contour at ${x},${z} on ${rotationYDeg}° Terrain`);
    }
  }
}
console.log('PASS: 2D Terrain contours match rotated and clipped grades, negative Sea Level, disabled bands, signed relief and Model stacking.');

// Visible saved objects stay selectable when the active drawing level is different/hidden.
{
  const multilevel = document.validateDesign({ ...room, levels: [...room.levels, { id: 'upper', name: 'Upper', elevation: 3 }] });
  const f = fixture({ document: multilevel, activeLevelId: 'upper', visibleLevelIds: ['ground'], selected: null });
  f.click(130, 80, { entity: 'w0' });
  assert.equal(f.props.selected, 'w0', 'A visible wall must activate even with a hidden active drawing level');
  assert.equal(f.calls.commit.length, 0, 'Picking another level does not edit its geometry');
  const allVisible = fixture({ document: multilevel, activeLevelId: 'upper', visibleLevelIds: ['ground', 'upper'], selected: null });
  allVisible.click(130, 80, { entity: 'w0' });
  assert.equal(allVisible.props.selected, 'w0', 'A visible object on another level is selectable even when the drawing level is visible too');
  const hiddenObject = fixture({ document: multilevel, activeLevelId: 'upper', visibleLevelIds: ['upper'], selected: null });
  hiddenObject.click(130, 80, { entity: 'w0' });
  assert.equal(hiddenObject.props.selected, null, 'Hidden geometry cannot be activated through a stale hit');
  let picked = null;
  const models = fixture({ document: multilevel, activeLevelId: 'upper', visibleLevelIds: ['ground'], modelImages: [{ id: 'tree', url: 'fixture', corners: [{ x: 10, z: 20 }, { x: 12, z: 20 }, { x: 10, z: 24 }] }], onModelSelect: id => { picked = id; } });
  flatten(models.tree).find(node => node.type === 'image').props.onPointerDown({ button: 0, altKey: false, preventDefault() {}, stopPropagation() {} });
  assert.equal(picked, 'tree', 'Project Model selection is independent of the architecture drawing level');
}

// One X/Z translation covers shared nodes and hidden levels while keeping host bindings intact.
{
  const upper = room.nodes.map(node => ({ ...node, id: node.id + '-upper' }));
  const whole = document.validateDesign({
    ...room,
    levels: [...room.levels, { id: 'upper', name: 'Upper', elevation: 3 }],
    nodes: [...room.nodes, ...upper],
    roofs: [{ id: 'roof', levelId: 'upper', vertices: upper.map(node => node.id), kind: 'gable', pitch: 6, direction: 0, thickness: .15, elevation: 3 }],
    openings: [{ id: 'door', kind: 'door', wallId: 'w0', offset: .5, width: .8, height: 2, sill: 0 }],
  });
  const f = fixture({ document: whole, visibleLevelIds: ['ground'], tool: 'objects', selected: null });
  f.update({selectAllRequest: 1});
  f.pointer('onPointerDown', 140, 100, {entity:'w0'});
  f.pointer('onPointerMove', 185, 145);
  assert(f.preview);
  assert.equal(f.calls.commit.length, 0);
  f.pointer('onPointerUp', 230, 55);
  assert.equal(f.calls.commit.length, 1);
  const moved = plain(f.props.document);
  assert.deepEqual(moved.nodes, plain(whole.nodes).map(n => ({ ...n, x: n.x + 2, z: n.z - 1 })));
  for (const key of ['levels','walls','floors','roofs','openings']) assert.deepEqual(moved[key], plain(whole[key]));
  f.pointer('onPointerDown', 140, 100);
  f.pointer('onPointerMove', 185, 145);
  f.pointer('onPointerCancel');
  f.pointer('onPointerUp', 185, 145);
  assert.equal(f.calls.commit.length, 1);
  assert.deepEqual(plain(f.props.planView), initialView);
}
// Reverse marquee encloses only the bottom wall of the shared-node room.
{
  const f = fixture({ tool: 'objects', selected: null });
  f.pointer('onPointerDown', 230, 95);
  f.pointer('onPointerMove', 60, 60);
  assert(flatten(f.tree).some(n => n.props?.['data-selection-box'] === ''));
  f.pointer('onPointerUp', 60, 60);
  assert.equal(f.calls.commit.length, 0);
  const highlighted = flatten(f.tree).filter(n => n.props?.stroke === '#36b8c8');
  assert.equal(f.props.selected, null, 'Box selection leaves individual objects inactive.');
  assert.equal(highlighted[0]?.props.fill, '#b4c8df', 'Selection preserves the Wall base color');
  assert.deepEqual(highlighted.map(n => n.props['data-entity']), ['w0']);
  f.pointer('onPointerDown', 130, 80, {entity:'w0'});
  assert.equal(f.props.selected, null, 'Dragging the group leaves individual objects inactive.');
  f.pointer('onPointerMove', 175, 125);
  assert(f.preview);
  f.pointer('onPointerUp', 175, 125);
  assert.equal(f.calls.commit.length, 1);
  const moved = plain(f.props.document);
  const wall = moved.walls[0];
  assert.deepEqual(moved.nodes.find(n => n.id === wall.start), { id:wall.start, x:1, z:1 });
  assert.deepEqual(moved.nodes.slice(0,4), plain(room.nodes));
  assert.deepEqual(moved.walls.slice(1), plain(room.walls.slice(1)));
  assert.deepEqual(moved.floors, plain(room.floors));
  assert.deepEqual(plain(f.props.planView), initialView);
}
{
  const f = fixture({ tool: 'objects', selected: null });
  f.click(130,80,{entity:'w0'});
  f.click(215,120,{entity:'w1'});
  assert.equal(flatten(f.tree).filter(n=>n.props?.['data-selection-outline']==='').length,2);
  assert(flatten(f.tree).some(n=>n.props?.['data-selection-handle']==='move'));
  assert.equal(f.calls.select.length,0);
  assert.equal(f.calls.commit.length,0);
}
{
  const f = fixture({ document: document.newDesign(), selected: null, tool: 'stairs' });
  f.click(80, 80);
  f.pointer('onPointerMove', 80, 194);
  assert.equal(f.calls.commit.length, 0);
  assert.equal(f.preview?.stairs?.length, 1, 'The second point previews a single flight.');
  f.click(80, 194);
  assert.equal(f.calls.commit.length, 1);
  const flight = f.props.document.stairs[0];
  assert.deepEqual(f.calls.complete, [flight.id]);
  assert.equal(f.props.document.nodes.length, 1, 'A flight stores just its independent start anchor.');
  assert.equal(flight.direction, 90);
  assert.equal(flight.stepHeight, .1778);
  assert.equal(flight.stepLength, .254);
  assert.equal(flight.width, .9144);
  assert.equal(document.stairLayout(flight).count, 10);
  assert(flatten(f.tree).some(node => node.props['data-stairs'] === flight.id));
  const handles = () => flatten(f.tree).filter(node => node.type === 'circle' && node.props['data-stair-outline-point'] !== undefined);
  assert.equal(handles().length, 4, 'Selecting a new flight immediately exposes its outline.');
  const point = f.world(handles()[0].props.cx, handles()[0].props.cy);
  const undoCount = f.calls.commit.length;
  f.pointer('onPointerDown', point.x, point.y, { stairPoint: 0 });
  f.pointer('onPointerMove', point.x + 20, point.y - 15);
  assert(f.preview.stairs[0].width > flight.width);
  assert.equal(f.calls.commit.length, undoCount);
  f.pointer('onPointerCancel', point.x + 20, point.y - 15);
  assert.equal(f.props.document.stairs[0].width, flight.width);
  assert.equal(f.calls.commit.length, undoCount);
  f.update({ disabled: true });
  assert.equal(handles().length, 0, 'Read-only Stairs do not expose outline handles.');
  f.update({ disabled: false });
  f.update({ tool: 'objects' });
  f.pointer('onPointerDown', 45, 35);
  f.pointer('onPointerMove', 245, 220);
  f.pointer('onPointerUp', 245, 220);
  assert(flatten(f.tree).some(node => node.props['data-selection-handle'] === 'move'));
  f.pointer('onPointerDown', 80, 110, { moveHandle: true });
  f.pointer('onPointerMove', 125, 155);
  f.pointer('onPointerUp', 125, 155);
  const moved = f.props.document.nodes.find(node => node.id === flight.anchor);
  assert.equal(moved.x, 1);
  assert.equal(moved.z, 1);
  f.update({ tool: 'deck', selected: null });
  f.click(260, 90);
  f.click(340, 90);
  f.click(340, 170);
  f.click(260, 90);
  assert.equal(f.props.document.version, 18);
  assert.equal(f.props.document.floors[0].postHeight, document.DEFAULT_DECK_POST_HEIGHT);
  assert.equal(f.props.document.floors[0].surface, 'deck');
  assert.equal(f.props.document.stairs[0].id, flight.id);
}
// Every corner can move beyond the old width and run without dragging the other vertices.
{
  const stair = {
    id: 'stairs', levelId: 'ground', anchor: 'a', direction: 30, width: 1,
    startY: 2, endY: 0, stepLength: .25, stepHeight: .2,
  };
  const design = document.validateDesign({ ...room, version: 13, stairs: [stair] });
  for (const index of [0, 1, 2, 3]) {
    const f = fixture({ document: design, selected: stair.id, planView: { x: 200, y: 180, scale: 60 } });
    const corners = document.stairFootprint(design, stair);
    const circle = () => flatten(f.tree).find(node => node.type === 'circle' && node.props['data-stair-outline-point'] === index);
    const p = corners[index];
    const start = f.world(p.x, p.z);
    f.pointer('onPointerDown', start.x, start.y, { stairPoint: index });
    assert.equal(circle().props.fill, '#f472b6');
    const along = index < 2 ? -.6 : .6;
    const across = index === 1 || index === 2 ? .4 : -.4;
    const angle = Math.PI / 6;
    const updated = {
      x: p.x + along * Math.cos(angle) - across * Math.sin(angle),
      z: p.z + along * Math.sin(angle) + across * Math.cos(angle),
    };
    const target = f.world(updated.x, updated.z);
    f.pointer('onPointerMove', target.x, target.y);
    assert.equal(f.calls.commit.length, 0);
    const detached = f.preview.stairs[0].anchor;
    assert.notEqual(detached, stair.anchor);
    f.pointer('onPointerUp', target.x, target.y);
    assert.equal(f.calls.commit.length, 1);
    const result = f.props.document, resized = result.stairs[0];
    assert.equal(result.version, 15);
    assert.equal(resized.anchor, detached, 'The detached anchor ID survives preview and release.');
    assert.equal(resized.id, stair.id);
    assert.equal(resized.width, 1.4);
    assert.equal(resized.stepLength, .31);
    assert.equal(resized.direction, stair.direction);
    assert.equal(resized.startY, stair.startY);
    assert.equal(resized.endY, stair.endY);
    assert.equal(document.stairLayout(resized).count, 10);
    document.stairFootprint(result, resized).forEach((point, i) => {
      assert(document.distance(point, i === index ? updated : corners[i]) < .000003);
    });
    assert.deepEqual(plain(result.nodes.slice(0, room.nodes.length)), plain(room.nodes));
    assert.deepEqual(plain(result.walls), plain(room.walls));
    assert.deepEqual(plain(result.floors), plain(room.floors));
    f.click(target.x, target.y, { stairPoint: index, shiftKey: true });
    assert.equal(f.calls.commit.length, 2, 'Any corner can be removed when the remaining outline is valid.');
    const trimmed = f.props.document;
    const remaining = corners.filter((_, i) => i !== index);
    assert.equal(trimmed.stairs[0].outline.length, 3);
    document.stairFootprint(trimmed, trimmed.stairs[0]).forEach((point, i) => {
      assert(document.distance(point, remaining[i]) < .000004);
    });
    const first = f.world(remaining[0].x, remaining[0].z);
    f.click(first.x, first.y, { stairPoint: 0, shiftKey: true });
    assert.equal(f.calls.commit.length, 2, 'An outline must retain at least three points.');
    assert.equal(f.calls.message.at(-1), 'Keep at least three corners.');
  }
  const f = fixture({ document: design, selected: stair.id });
  f.pointer('onPointerDown', 100, 100, { entity: stair.id });
  f.pointer('onPointerUp', 145, 145);
  const moved = f.props.document.stairs[0];
  assert.notEqual(moved.anchor, stair.anchor);
  assert.deepEqual(plain(f.props.document.nodes.find(n => n.id === moved.anchor)), { id: moved.anchor, x: 1, z: 1 });
  assert.deepEqual(plain(f.props.document.nodes.find(n => n.id === 'a')), { id: 'a', x: 0, z: 0 });
}
{
  const stair = {
    id: 'stairs', levelId: 'ground', anchor: 'a', direction: 30, width: 1,
    startY: 2, endY: 0, stepLength: .25, stepHeight: .2,
  };
  const design = document.validateDesign({ ...room, version: 13, stairs: [stair] });
  const f = fixture({ document: design, selected: stair.id, gridSnap: true, planView: { x: 200, y: 180, scale: 60 } });
  const corners = document.stairFootprint(design, stair);
  const grabOffset = .035;
  const grab = f.world(corners[0].x + grabOffset, corners[0].z + grabOffset);
  f.click(grab.x, grab.y, { stairPoint: 0 });
  assert.equal(f.calls.commit.length, 0, 'Clicking an off-grid point leaves it in place.');
  f.pointer('onPointerDown', grab.x, grab.y, { stairPoint: 0 });
  const preview = f.world(.059 + grabOffset, -.654 + grabOffset);
  f.pointer('onPointerMove', preview.x, preview.y);
  const step = 6 * document.INCH;
  assert(document.distance(document.stairFootprint(f.preview, f.preview.stairs[0])[0], { x: 0, z: -4 * step }) < .000005);
  assert.equal(f.calls.commit.length, 0);
  const release = f.world(-.198 + grabOffset, -.819 + grabOffset);
  f.pointer('onPointerUp', release.x, release.y);
  assert.equal(f.calls.commit.length, 1);
  const edited = f.props.document;
  const footprint = document.stairFootprint(edited, edited.stairs[0]);
  assert(document.distance(footprint[0], { x: -step, z: -5 * step }) < .000005, 'Release snaps the corner in Project coordinates.');
  footprint.slice(1).forEach((point, i) => assert(document.distance(point, corners[i + 1]) < .000005));
  assert.deepEqual(plain(edited.nodes.slice(0, room.nodes.length)), plain(room.nodes), 'Snapping preserves the other shapes.');
}
for (const surface of ['deck', 'patio', 'driveway']) {
  const f = fixture({
    document: document.newDesign(),
    selected: null,
    tool: surface === 'deck' ? 'deck' : 'patio',
  });
  if (surface === 'driveway') {
    const picker = flatten(f.tree).find(node => node.type === 'select' && node.props.value === 'patio');
    picker.props.onChange({ target: { value: 'driveway' } });
    f.flush();
  }
  f.click(80, 80);
  f.click(215, 80);
  f.pointer('onPointerMove', 215, 215);
  assert.equal(f.preview.floors[0].surface, surface);
  assert.equal(f.calls.commit.length, 0);
  f.click(215, 215);
  f.click(80, 215);
  f.click(80, 80);
  assert.equal(f.calls.commit.length, 1);
  const shape = f.props.document.floors[0];
  assert.equal(shape.surface, surface);
  assert.equal(shape.vertices.length, 4);
  assert.equal(shape.elevation, surface === 'deck' ? 1.0668 : 0.0254);
  assert.deepEqual(f.calls.complete, [shape.id]);
  const polygon = flatten(f.tree).find(node => node.props['data-surface'] === surface);
  assert.equal(polygon.props.fill, document.planObjectColor(shape));
  f.click(148, 80, { floorEdge: 0 });
  assert.equal(f.props.document.floors[0].vertices.length, 5);
  assert.equal(f.props.document.floors[0].surface, surface);
}
// Floor edits retain the host outline and neighbouring Walls.
for (const connect of [true,false]) {
  const f = fixture({document:room,selected:'floor'});
  const button = label => flatten(f.tree).find(n=>n.props?.label===label);
  if (!connect) { button('Connect Floor Corners').props.onClick(); f.flush(); }
  f.click(100,100,{node:'a'});
  button('Split Floor').props.onClick(); f.flush();
  f.click(220,220,{node:'c'});
  const [first,second] = f.props.document.floors;
  assert.equal(first.id,'floor');
  assert.equal(second.vertices.length,3);
  assert.equal(second.vertices.filter(id=>first.vertices.includes(id)).length,connect?2:0);
  assert.deepEqual(plain(f.props.document.walls),plain(room.walls));
}
{
  const f = fixture({document:room,selected:'floor'});
  f.click(140,80,{floorEdge:0});
  assert.equal(f.props.document.floors[0].vertices.length,5);
  flatten(f.tree).find(n=>n.props?.label==='Detach Floor').props.onClick();
  f.flush();
  assert(!f.props.document.floors[0].vertices.some(id=>room.floors[0].vertices.includes(id)));
}
// Both entry points duplicate the selected wall and its hosted door in one edit.
{
  const diagonal = document.validateDesign({
    ...room,
    walls: [{ ...room.walls[0], end: 'c', thickness: .4 }]
  });
  const result = properties.duplicateDesignSelection(diagonal, new Set(['w0']), crypto.randomUUID);
  const wall = result.document.walls.at(-1);
  const start = result.document.nodes.find(node => node.id === wall.start);
  assert.ok(Math.abs(start.x + start.z) < .0001);
  assert.ok(Math.hypot(start.x, start.z) > wall.thickness);
}
for (const menu of [false, true]) {
  const source = document.validateDesign({
    ...room,
    openings: [{ id: 'door', kind: 'door', wallId: 'w0', offset: .5, width: .8, height: 2, sill: 0 }]
  });
  const f = fixture({ document: source, selected: 'w0' });
  const elements = flatten(f.tree);
  if (menu) elements.find(n => n.type === 'ContextMenuItem' && n.props.children.includes('Duplicate Selection')).props.onSelect();
  else elements.find(n => n.props?.label === 'Duplicate Wall').props.onClick();
  assert.equal(f.calls.commit.length, 1);
  const copy = f.props.document.walls.at(-1);
  assert.notEqual(copy.id, 'w0');
  assert.notEqual(copy.start, source.walls[0].start);
  assert.notEqual(copy.end, source.walls[0].end);
  assert.equal(f.props.document.openings[1].wallId, copy.id);
  assert.notEqual(f.props.document.openings[1].id, 'door');
  assert.deepEqual(plain(f.props.document.walls.slice(0,-1)), plain(source.walls));
}
// A placed Model can move with a Wall, but only a Design-only selection can be duplicated.
{
  const moves = [];
  const f = fixture({
    tool: 'objects',
    selected: null,
    modelImages: [{
      id: 'tree',
      url: 'fixture',
      corners: [{ x: 1, z: 0.1 }, { x: 1.2, z: 0.1 }, { x: 1, z: 0.2 }],
    }],
    onMixedMove: (...args) => moves.push(args),
  });
  const box = (left, top, right, bottom) => {
    f.pointer('onPointerDown', left, top);
    f.pointer('onPointerMove', right, bottom);
    f.pointer('onPointerUp', right, bottom);
  };
  const duplicateControls = menuLabel => {
    const nodes = flatten(f.tree);
    const button = nodes.find(n => n.type === 'action' && n.props.label.startsWith('Duplicate'));
    assert.ok(button, 'The toolbar exposes the Duplicate command for this selection');
    const item = nodes.find(n => n.type === 'ContextMenuItem' && n.props.children.includes(menuLabel ?? button.props.label));
    assert.ok(item, 'The context menu exposes duplication for this selection');
    return [button, item];
  };
  for (const bounds of [[121, 82, 139, 93], [60, 60, 230, 95]]) {
    box(...bounds);
    f.pointer('onContextMenuCapture', 130, 80, { button: 2, model: 'tree' });
    const [button, item] = duplicateControls();
    assert.equal(button.props.disabled, true);
    assert.equal(item.props.disabled, true);
    assert.match(button.props.label, /Design objects only/);
    button.props.onClick();
    item.props.onSelect();
    assert.equal(f.calls.commit.length, 0);
  }
  f.pointer('onPointerDown', 140, 80, { moveHandle: true });
  f.pointer('onPointerUp', 185, 125);
  assert.equal(moves.length, 1);
  assert.deepEqual(plain(moves[0][1]), ['tree']);
  const wall = moves[0][0].walls.find(item => item.id === 'w0');
  const start = moves[0][0].nodes.find(node => node.id === wall.start);
  assert.deepEqual([start.x, start.z], [1, 1]);

  box(60, 60, 230, 84);
  f.pointer('onContextMenuCapture', 130, 80, { button: 2, entity: 'w0' });
  const [button, item] = duplicateControls('Duplicate Selection');
  assert.equal(button.props.label, 'Duplicate Wall');
  assert.ok(!button.props.disabled && !item.props.disabled);
  item.props.onSelect();
  assert.equal(f.calls.commit.length, 1);
  assert.equal(f.calls.select.at(-1), null, 'The copied box remains a selection and does not activate an individual object.');
  console.log('PASS: toolbar and context menu follow Design duplication eligibility. Mixed Wall and Model selections move together.');
}
{
  const f = fixture({ tool: 'objects', selected: null });
  f.pointer('onPointerDown', 60, 60);
  f.pointer('onPointerMove', 235, 235);
  f.pointer('onPointerUp', 235, 235);
  f.pointer('onContextMenuCapture', 350, 210, { button: 2 });
  const item = flatten(f.tree).find(node => node.type === 'ContextMenuItem' && node.props.children.includes('Duplicate Selection'));
  assert.ok(item && !item.props.disabled, 'Right-clicking empty plan space offers Duplicate Selection after a box selection.');
  item.props.onSelect();
  f.flush();
  assert.equal(f.calls.commit.length, 1, 'The full selection is copied in one edit.');
  assert.equal(f.props.document.walls.length, room.walls.length * 2);
  assert.equal(f.props.document.floors.length, room.floors.length * 2);
  assert.equal(f.calls.select.at(-1), null, 'The copies stay in Select Objects.');
}
// Detach preserves the neighbouring objects; a separate split allocates independent points.
{
  const f = fixture({ document: room, selected: 'w0' });
  const action = label => flatten(f.tree).find(n => n.props?.label === label);
  action('Detach Wall').props.onClick();
  f.flush();
  const detached = f.props.document;
  assert.notEqual(detached.walls[0].start, room.walls[0].start);
  assert.notEqual(detached.walls[0].end, room.walls[0].end);
  assert.deepEqual(plain(detached.walls.slice(1)), plain(room.walls.slice(1)));
  assert.deepEqual(plain(detached.floors), plain(room.floors));
  action('Connect Wall Endpoints').props.onClick();
  f.flush();
  const p = f.world(1.524,0);
  f.click(p.x,p.y,{wallSplit:'w0'});
  const [first, second] = f.props.document.walls;
  assert.notEqual(first.end, second.start);
}
// A split is one commit, keeps both Wall objects, and reparents a hosted opening.
{
  const opening = { id:'window', kind:'window', wallId:'w0', offset:2, width:.4, height:.5, sill:.6 };
  const doc = document.validateDesign({...room,version:6,openings:[opening],walls:room.walls.map(w=>w.id==='w0'?{...w,endHeight:3}:w)});
  const f = fixture({document:doc,selected:'w0'});
  const p = f.world(1.524,0);
  f.click(p.x,p.y,{wallSplit:'w0'});
  assert.equal(f.calls.commit.length,1);
  const [a,b] = f.props.document.walls;
  assert.equal(a.id,'w0');
  assert.equal(a.end,b.start);
  assert.equal(a.endHeight,b.height);
  assert.equal(b.endHeight,3);
  assert.equal(f.props.document.walls.length,5);
  assert.equal(f.props.document.openings[0].wallId,b.id);
  assert.equal(f.props.document.openings[0].offset,.476);
}
// Inserting a corner on the closing edge retains the roof identity and adjoining floor.
{
  const roof = { id:'roof', levelId:'ground', vertices:['a','b','c','d'], kind:'gable', pitch:6, direction:0, thickness:.15, elevation:3 };
  const f = fixture({document: document.validateDesign({...room, roofs:[roof]}), selected:'roof'});
  assert.equal(flatten(f.tree).filter(n=>n.props?.['data-roof-edge'] !== undefined).length,4);
  const start = f.world(0,1), end = f.world(-1,1);
  f.pointer('onPointerDown',start.x,start.y,{roofEdge:3});
  assert.equal(f.calls.commit.length,0);
  f.pointer('onPointerMove',end.x,end.y);
  f.pointer('onPointerUp',end.x,end.y);
  assert.equal(f.calls.commit.length,1);
  const saved = plain(f.props.document), updated = saved.roofs[0];
  assert.deepEqual({...updated,vertices:updated.vertices.slice(0,4)},roof);
  assert.deepEqual(saved.nodes.find(n=>n.id===updated.vertices[4]),{id:updated.vertices[4],x:-1,z:1});
  assert.deepEqual(saved.floors,plain(room.floors));
  f.pointer('onPointerDown',start.x,start.y,{roofEdge:0});
  f.pointer('onPointerCancel');
  assert.equal(f.calls.commit.length,1);
}
// Removing a reference preserves shared nodes and the minimum polygon size.
{
  const roof = { id:'roof', levelId:'ground', vertices:['a','b','c','d'], kind:'flat', pitch:0, direction:0, thickness:.15, elevation:3 };
  const f = fixture({document: document.validateDesign({...room, roofs:[roof]}), selected:'roof'});
  const menuItem = () => flatten(f.tree).find(n => n.type === 'ContextMenuItem' && n.props['aria-label'] === 'Remove Point');
  f.pointer('onContextMenuCapture',130,80,{node:'a'});
  assert.equal(menuItem().props.disabled,false);
  menuItem().props.onSelect();
  f.flush();
  f.pointer('onContextMenuCapture',130,80,{node:'b'});
  assert.equal(menuItem().props.disabled,true);
  f.pointer('onContextMenuCapture',130,80);
  assert.equal(menuItem(),undefined);
  assert.deepEqual(plain(f.props.document.roofs[0].vertices), ['b','c','d']);
  assert.deepEqual(plain(f.props.document.nodes), plain(room.nodes));
  f.click(130,80,{node:'b',shiftKey:true});
  assert.equal(f.calls.commit.length,1);
}
// Draw, finish, insert a corner on the closing edge, and reshape a hosted cutout.
{
  const roof = { id:'roof', levelId:'ground', vertices:['a','b','c','d'], kind:'flat', pitch:0, direction:0, thickness:.15, elevation:3 };
  const f = fixture({document: document.validateDesign({...room, roofs:[roof]}), selected:'roof', tool:'cutout'});
  for (const [x,z] of [[.5,.5],[2,.5],[2,1],[1,1],[1,2],[.5,2]]) {
    const p=f.world(x,z); f.click(p.x,p.y);
  }
  const draft = flatten(f.tree).find(node => node.type === 'polyline');
  assert.equal(draft.props.fill, 'none', 'Drawing a Roof Cutout leaves the underlying plan visible.');
  const first = f.world(.5, .5);
  f.click(first.x, first.y);
  const cutout=f.props.document.roofOpenings[0];
  assert.equal(f.props.document.version,7);
  assert.equal(cutout.outline.length,6);
  assert.equal(f.calls.commit.length,1);
  const mid=f.world(.5,1.25), end=f.world(.03,1.25);
  f.pointer('onPointerDown',mid.x,mid.y,{cutoutCorner:5,insert:true});
  f.pointer('onPointerMove',end.x,end.y);
  f.pointer('onPointerUp',end.x,end.y);
  const edited=f.props.document.roofOpenings[0];
  assert.equal(edited.id,cutout.id);
  assert.equal(edited.outline.length,7);
  assert.equal(f.calls.commit.length,2);
  assert(Math.abs(document.roofOpeningFootprint(f.props.document,edited)[6].x)<.00001);

  const cutoutStyle = {
    color: '#c0c0c0',
    texture: 'https://fixture.public.blob.vercel-storage.com/wood.png',
  };
  const rectangle = {
    id: 'rectangular-cutout',
    roofId: roof.id,
    kind: 'cutout',
    along: 2.2,
    across: 0.4,
    width: 0.5,
    length: 0.5,
  };
  const skylight = {
    ...rectangle,
    id: 'skylight',
    kind: 'skylight',
    across: 1.6,
    appearance: { color: '#67e8f9' },
  };
  f.update({
    selected: null,
    document: document.validateDesign({
      ...f.props.document,
      version: 11,
      roofOpenings: [{ ...edited, appearance: cutoutStyle }, rectangle, skylight],
    }),
  });
  function openingPolygon(id) {
    const openingGroup = flatten(f.tree).find(node => node.props['data-entity'] === id);
    return flatten(openingGroup).find(node => node.type === 'polygon').props;
  }
  assert.equal(openingPolygon(edited.id).fill, 'none', 'A saved Texture must not fill a Roof Cutout.');
  assert.equal(openingPolygon(edited.id).stroke, cutoutStyle.color);
  assert.ok(['visible', 'all'].includes(openingPolygon(edited.id).pointerEvents), 'The unpainted interior still accepts selection.');
  assert.equal(openingPolygon(rectangle.id).fill, 'none', 'Rectangle and custom outlines use the same presentation.');
  assert.equal(openingPolygon(skylight.id).fill, skylight.appearance.color);
  f.update({ selected: edited.id });
  assert.equal(openingPolygon(edited.id).fill, 'none');
  assert.equal(openingPolygon(edited.id).stroke, '#facc15');
  f.update({
    selected: null,
    tool: 'objects',
    selectAllRequest: 1,
  });
  const selection = flatten(f.tree).filter(node => node.props['data-selection-outline'] === '');
  for (const id of [edited.id, rectangle.id]) {
    const highlight = selection.find(node => node.props.points === openingPolygon(id).points);
    assert.equal(highlight.props.fill, 'none', 'Multi-selection highlights only the Roof Cutout perimeter.');
    assert.ok(highlight.props.stroke);
  }
  console.log('PASS: rectangular and custom Roof Cutouts stay outline-only during drawing and selection, while Skylights retain their fill.');
}
// Both selection gestures feed Group, and a mixed drag is one transaction.
{
  const model = { id: 'models-42', url: null, corners: [{x:0,z:0},{x:.3,z:0},{x:0,z:.2}] };
  let groups, move;
  const f = fixture({
    tool: 'objects', selected: null, modelImages: [model],
    onGroupChange: value => { groups = plain(value); },
    onMixedMove: (doc, ids, dx, dz) => { move = {doc, ids:plain(ids), dx, dz}; },
  });
  f.pointer('onPointerDown', 230, 95);
  f.pointer('onPointerUp', 60, 60);
  assert.equal(flatten(f.tree).filter(n => n.props?.['data-selection-outline'] === '').length, 2);
  assert(flatten(f.tree).some(n => n.props?.['data-selection-handle'] === 'move'));
  const groupAction = () => flatten(f.tree).find(n=>n.props?.label==='Create ThreeD Group');
  assert.equal(groupAction().props.disabled,false);
  groupAction().props.onClick();
  assert.deepEqual(groups[0].entityIds,['w0']);
  assert.deepEqual(groups[0].markerIds,[model.id]);
  f.update({groups,selectAllRequest:1});
  f.pointer('onPointerDown',130,80,{moveHandle:true});
  f.pointer('onPointerUp',175,125);
  assert.deepEqual(move.ids,[model.id]);
  assert.equal(move.dx,1);
  assert.equal(move.dz,1);
  assert.deepEqual(plain(move.doc.nodes),plain(room.nodes).map(n=>({...n,x:n.x+1,z:n.z+1})));
  assert.equal(f.calls.select.length,0);
}
// Select remains its own tool: background click deselects; drag pans without losing selection.
{
  const f = fixture();
  f.pointer('onPointerDown'); assert.equal(f.props.selected, 'w0'); assert(f.captures.has(7));
  f.pointer('onPointerMove', 352, 211); assert.equal(f.calls.view.length, 0, 'Sub-threshold movement must remain a click.');
  f.pointer('onPointerUp', 352, 211); assert.equal(f.props.selected, null); assert.equal(f.captures.size, 0); assert.equal(f.calls.commit.length, 0);
  f.update({ selected: 'w0' }); f.pointer('onPointerDown');
  f.pointer('onPointerMove', 380, 230, { pointerId: 8 }); assert.equal(f.calls.view.length, 0, 'Other pointer IDs cannot take over a captured gesture.');
  f.pointer('onPointerMove', 380, 230); assert.deepEqual(plain(f.props.planView), { x: 110, y: 100, scale: 45 });
  f.pointer('onPointerUp', 389, 240); assert.deepEqual(plain(f.props.planView), { x: 119, y: 110, scale: 45 }, 'Final release displacement must be included.');
  assert.equal(f.props.selected, 'w0'); assert.equal(f.props.tool, 'select'); assert.equal(f.calls.commit.length, 0); assert.equal(f.captures.size, 0);
  f.pointer('onPointerMove', 430, 250); assert.equal(f.props.planView.x, 119, 'Released motion does not continue panning.');
}
// Crossing the threshold on release, or moving exactly four CSS pixels, must not clear selection.
for (const moveBeforeRelease of [false, true]) {
  const f = fixture(); f.pointer('onPointerDown');
  if (moveBeforeRelease) f.pointer('onPointerMove', 354, 210);
  f.pointer('onPointerUp', 354, 210);
  assert.equal(f.props.selected, 'w0'); assert.equal(f.props.planView.x, 84); assert.equal(f.captures.size, 0);
}
for (const tool of ['select', 'floor', 'roof', 'door', 'window', 'cutout', 'skylight']) {
  const f = fixture({ tool }); f.pointer('onPointerDown'); f.pointer('onPointerMove', 375, 230); f.pointer('onPointerUp', 375, 230);
  assert.equal(f.props.selected, 'w0'); assert.equal(f.props.tool, tool); assert.equal(f.calls.commit.length, 0);
  assert.equal(f.props.planView.x, 105); assert.equal(f.props.planView.y, 100);
}
{
  const f = fixture({ disabled: true }); f.pointer('onPointerDown'); f.pointer('onPointerMove', 380, 230); f.pointer('onPointerUp', 380, 230);
  assert.equal(f.props.planView.x, 110); assert.equal(f.props.selected, 'w0'); assert.equal(f.calls.commit.length, 0);
}
// Explicit Pan and Alt/middle shortcuts still pan over entities, including a read-only plan.
for (const mode of [{ tool: 'pan', input: {} }, { tool: 'select', input: { altKey: true } }, { tool: 'wall', input: { button: 1 } }]) {
  for (const disabled of [false, true]) {
    const f = fixture({ tool: mode.tool, disabled });
    f.pointer('onPointerDown', 130, 80, { entity: 'w0', ...mode.input });
    f.pointer('onPointerMove', 132, 81, mode.input); f.pointer('onPointerUp', 132, 81, mode.input);
    assert.equal(f.props.planView.x, 82); assert.equal(f.props.planView.y, 81); assert.equal(f.props.selected, 'w0');
    assert.equal(f.props.tool, mode.tool); assert.equal(f.calls.commit.length, 0); assert.equal(f.captures.size, 0);
  }
}
// Existing entity and selected-corner drags edit geometry, preserving view and stable IDs.
for (const target of [{ entity: 'w0' }, { node: 'b' }]) {
  const f = fixture(); const before = plain(f.props.document);
  f.pointer('onPointerDown', 217.16, 80, target); f.pointer('onPointerMove', 239.66, 102.5, target);
  assert(f.preview); f.pointer('onPointerUp', 239.66, 102.5, target);
  assert.equal(f.calls.commit.length, 1); assert.equal(f.props.document.nodes.find(n => n.id === 'b').x, 3.548);
  assert.deepEqual(plain(f.props.document.nodes.map(n => n.id)), before.nodes.map(n => n.id));
  assert.deepEqual(plain(f.props.planView), initialView); assert.equal(f.captures.size, 0);
}
// Drawing clicks still add points; panning does not consume a point, commit, change tool or discard a draft.
for (const tool of ['wall', 'floor', 'roof']) {
  const f = fixture({ document: document.newDesign(), selected: null, tool });
  f.click(125, 125); assert.equal(f.calls.commit.length, 0);
  f.pointer('onPointerMove', 180, 180); const before = flatten(f.tree).filter(n => n.type === 'polyline').map(n => n.props.points);
  assert.equal(before.length, 1, 'First drawing point must remain in the actual draft.');
  f.pointer('onPointerDown', 350, 210, { altKey: true }); f.pointer('onPointerMove', 410, 230); f.pointer('onPointerUp', 410, 230);
  assert.equal(f.props.tool, tool); assert.equal(f.calls.commit.length, 0); assert.equal(f.props.selected, null);
  const start = f.world(1, 1), next = f.world(2, 1);
  f.click(next.x, next.y, { shiftKey: true });
  if (tool === 'wall') {
    assert.equal(f.calls.commit.length, 1); const wall = f.props.document.walls[0];
    assert.deepEqual(plain(f.props.document.nodes.find(n => n.id === wall.start)), { id: wall.start, x: 1, z: 1 });
    assert.equal(f.props.document.nodes.find(n => n.id === wall.end).z, 1);
  } else {
    const draftText = flatten(f.tree).find(n => n.type === 'span' && Array.isArray(n.props.children) && String(n.props.children[1]).includes('corners'));
    assert.equal(draftText?.props.children[0], 2, `${tool}: one first point and one post-pan click, no extra drag point.`);
    assert(start.x > 125, 'Draft is retained in world coordinates as the plan view moves.');
  }
}
{
  const f = fixture({ document: document.newDesign(), selected: null, tool: 'wall' });
  f.click(125, 125);
  f.pointer('onPointerDown', 170, 131, { shiftKey: true }); f.pointer('onPointerUp', 172, 132, { shiftKey: false });
  const wall = f.props.document.walls[0], end = f.props.document.nodes.find(n => n.id === wall.end);
  assert.equal(end.x, 2); assert.equal(end.z, 1, 'A jittered click uses the original down coordinate and Shift constraint.');
}
for (const oneSided of [false, true]) {
  const f = fixture({document: document.newDesign(), selected: null, tool: 'roof'});
  f.click(125,125);
  f.click(215,125);
  f.pointer('onPointerMove',215,215);
  const toggle = flatten(f.tree).find(n=>n.type === 'input' && n.props.type === 'checkbox' && typeof n.props.checked === 'boolean' && n.props.checked === false && n.props.onChange);
  assert(toggle);
  toggle.props.onChange({target:{checked:oneSided}});
  f.flush();
  const kind = oneSided ? 'shed' : 'gable';
  assert.equal(f.preview.roofs[0].kind,kind);
  f.click(215,215);
  f.click(125,125);
  assert.equal(f.props.document.roofs[0].kind,kind);
  assert.equal(f.calls.commit.length,1);
}
// Drawing on a real host remains an ordinary placement, not a temporary pan candidate.
{
  const f = fixture({ tool: 'door' }); const center = f.world(1.524, 0);
  f.click(center.x, center.y, { entity: 'w0' });
  assert.equal(f.props.document.openings.length, 1); assert.equal(f.props.document.openings[0].wallId, 'w0');
  assert.equal(f.props.tool, 'select'); assert.equal(f.calls.complete.length, 1); assert.deepEqual(plain(f.props.planView), initialView);
}
// Placement and drag use the same clearances at a free end and a joined corner.
for (const tool of ['door', 'window']) {
  const host = room.walls[0];
  const design = document.validateDesign({ ...room, walls: [host, room.walls[1]], floors: [] });
  const f = fixture({ document: design, tool, selected: null, gridSnap: true });
  const start = f.world(0.1, 0);
  f.pointer('onPointerMove', start.x, start.y, { entity: host.id });
  assert.equal(f.preview.openings[0].offset, document.INCH, 'Preview reaches the new free-end clearance with snapping enabled.');
  f.click(start.x, start.y, { entity: host.id });
  const opening = f.props.document.openings[0];
  assert.equal(opening.offset, document.INCH);
  const center = f.world(opening.offset + opening.width / 2, 0);
  const end = f.world(3, 0);
  f.pointer('onPointerDown', center.x, center.y, { entity: opening.id });
  f.pointer('onPointerMove', end.x, end.y, { entity: opening.id });
  const endOffset = document.roundMetres(3.048 - opening.width - 4 * document.INCH);
  assert.equal(f.preview.openings[0].offset, endOffset, 'Dragging clamps to the miter plus one inch.');
  f.pointer('onPointerUp', end.x, end.y, { entity: opening.id });
  assert.equal(f.props.document.openings[0].offset, endOffset);
  assert.equal(f.calls.commit.length, 2, 'Placement and drag each commit once.');
}

// A fitted Window uses the shorter jamb on ascending and descending Wall tops.
for (const descending of [false, true]) {
  const inch = document.INCH;
  const design = document.validateDesign({
    ...document.newDesign(),
    version: 6,
    nodes: [{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 168 * inch, z: 0 }],
    walls: [{ ...room.walls[0], height: descending ? 84 * inch : 0, endHeight: descending ? 0 : 84 * inch }],
  });
  const f = fixture({ document: design, tool: 'window', selected: null });
  const low = f.world(descending ? 168 * inch : 0, 0);
  f.pointer('onPointerMove', low.x, low.y, { entity: 'w0' });
  assert.equal(f.preview, null);
  assert.match(f.calls.message.at(-1), /Move toward the taller end/);
  f.click(low.x, low.y, { entity: 'w0' });
  assert.equal(f.calls.commit.length, 0);
  const center = f.world(84 * inch, 0);
  f.pointer('onPointerMove', center.x, center.y, { entity: 'w0' });
  const preview = f.preview.openings[0];
  assert.equal(preview.width, design.defaults.windowWidth);
  assert(Math.abs(preview.height + preview.sill - 32 * inch) <= document.EPS);
  assert(preview.height < design.defaults.windowHeight && preview.sill < design.defaults.windowSill);
  assert.equal(f.props.document.openings.length, 0);
  f.click(center.x, center.y, { entity: 'w0' });
  const placed = f.props.document.openings[0];
  assert.deepEqual(plain(placed), plain({ ...preview, id: placed.id }));
  assert.deepEqual(plain(f.props.document.defaults), plain(design.defaults));
  f.update({ tool: 'window' });
  f.click(center.x, center.y, { entity: 'w0' });
  assert.equal(f.calls.commit.length, 1, 'The fitted Window still rejects overlap.');
  assert.match(f.calls.message.at(-1), /overlap/);
}
console.log('PASS: Window placement fits both slope directions, preserves defaults and rejects too-low or occupied positions.');

// The origin follows the selected opening's host endpoint even when it is on the right.
{
  const opening = { id: 'origin-window', wallId: 'w0', kind: 'window', offset: 1, width: .5, height: .6, sill: .1 };
  const design = document.validateDesign({ ...room, openings: [opening] });
  const f = fixture({ document: design, selected: opening.id, showObjectLabels: false, showMeasurements: false });
  const marker = () => flatten(f.tree).find(node => node.props?.['data-wall-opening-origin'] === '');
  assert.equal(marker().props.transform, `translate(0 0) scale(${1 / initialView.scale})`);
  const reversed = { ...design, walls: design.walls.map(wall => wall.id === opening.wallId ? { ...wall, start: wall.end, end: wall.start } : wall) };
  f.update({ document: document.validateDesign(reversed) });
  assert.equal(marker().props.transform, `translate(3.048 0) scale(${1 / initialView.scale})`);
  assert.equal(marker().props.pointerEvents, 'none');
  f.update({ visibleLevelIds: [] });
  assert.equal(marker(), undefined);
  f.update({ visibleLevelIds: ['ground'], selected: null });
  assert.equal(marker(), undefined);
}

// Jamb drag samples the Wall-local axis and keeps the opposite jamb fixed.
for (const reversed of [false, true]) {
  const inch = document.INCH;
  const metres = inches => document.roundMetres(inches * inch);
  const opening = { id: 'entry', kind: 'door', wallId: 'w0', offset: metres(30), width: metres(36), height: metres(80), sill: 0, operation: 'outward', hingeSide: 'end', isOpen: true };
  const blocking = { id: 'nearby', kind: 'window', wallId: 'w0', offset: 96 * inch, width: 18 * inch, height: 36 * inch, sill: 30 * inch };
  const start = { id: 'a', x: 1, z: 2 };
  const end = { id: 'b', x: 5, z: 5 };
  const wall = { ...room.walls[0], start: reversed ? end.id : start.id, end: reversed ? start.id : end.id };
  const design = document.validateDesign({ ...document.newDesign(), version: 14, stairs: [], nodes: [start, end], walls: [wall], openings: [opening, blocking] });
  const f = fixture({ document: design, selected: opening.id, gridSnap: true });
  const frame = document.wallFrame(design, wall);
  const at = (along, across = 0) => {
    const point = frame.point(along * inch);
    return f.world(point.x - frame.dz * across, point.z + frame.dx * across);
  };
  const handle = jamb => flatten(f.tree).find(node => node.props?.['data-opening-jamb'] === jamb);
  assert.equal(handle('end').props.fill, '#facc15');
  const right = at(66);
  f.click(right.x, right.y, { openingJamb: 'end' });
  assert.equal(handle('end').props.fill, '#f472b6');
  assert.equal(f.calls.commit.length, 0);

  f.pointer('onPointerDown', right.x, right.y, { openingJamb: 'end' });
  const outward = at(80, .3);
  f.pointer('onPointerMove', outward.x, outward.y);
  assert.equal(f.preview.openings[0].width, metres(48));
  assert.equal(f.calls.commit.length, 0);
  const blocked = at(110);
  f.pointer('onPointerUp', blocked.x, blocked.y);
  assert.deepEqual(plain(f.props.document.openings[0]), { ...opening, width: metres(48) });
  assert.match(f.calls.message.at(-1), /Openings must not overlap/);
  assert.equal(f.calls.commit.length, 1);

  const left = at(30);
  f.pointer('onPointerDown', left.x, left.y, { openingJamb: 'start' });
  // Compute the release even when there was no intervening pointermove.
  const inward = at(43);
  f.pointer('onPointerUp', inward.x, inward.y);
  assert.deepEqual(plain(f.props.document.openings[0]), { ...opening, offset: metres(42) });
  assert.equal(f.calls.commit.length, 2);

  f.pointer('onPointerDown', inward.x, inward.y, { openingJamb: 'start' });
  f.pointer('onPointerMove', left.x, left.y);
  f.pointer('onPointerCancel', left.x, left.y);
  assert.equal(f.preview, null);
  assert.equal(f.calls.commit.length, 2);

  const endJamb = at(78);
  f.pointer('onPointerDown', endJamb.x, endJamb.y, { openingJamb: 'end' });
  const tooNarrow = at(38);
  f.pointer('onPointerUp', tooNarrow.x, tooNarrow.y);
  assert.equal(f.props.document.openings[0].width, inch);
  const a = handle('start').props, b = handle('end').props;
  assert(Math.hypot(a.cx - b.cx, a.cy - b.cy) * initialView.scale > 2 * a.r * initialView.scale, 'Both jamb handles stay reachable at minimum width.');
  f.update({ disabled: true });
  assert.equal(handle('start'), undefined);
}
console.log('PASS: Door and Window jamb handles use Wall-local snapping, preserve the opposite jamb, and support invalid-fit and cancelled-gesture handling.');

// A primary wall drag on empty space or a preview draws one segment without moving the plan.
{
  const f = fixture({ tool: 'wall', document: document.newDesign(), selected: null });
  f.pointer('onPointerDown', 180, 180); f.pointer('onPointerMove', 220, 190, { entity: 'preview-entity' }); f.pointer('onPointerUp', 220, 190, { entity: 'preview-entity' });
  assert.deepEqual(plain(f.props.planView), initialView);
  assert.equal(f.calls.commit.length, 1);
  assert.equal(f.props.document.walls.length, 1);
  assert.equal(f.props.tool, 'wall');
  assert.equal(f.captures.size, 0);
}
// Cancel, lost capture and parent cancellation discard pending click actions; inactive/ruler input is ignored.
for (const action of ['onPointerCancel', 'onLostPointerCapture', 'parent-cancel']) {
  const f = fixture({ tool: 'wall', document: document.newDesign(), selected: null });
  f.pointer('onPointerDown');
  if (action === 'parent-cancel') f.update({ cancelToken: 1 }); else f.pointer(action);
  f.pointer('onPointerUp'); assert.equal(f.calls.commit.length, 0);
  assert(!flatten(f.tree).some(n => n.type === 'polyline'), 'Cancelled candidate must not create the first drawing point.');
}
for (const update of [{ active: false }, { disabled: true }, { tool: 'floor' }, { cancelToken: 1 }]) {
  const f = fixture(); f.pointer('onPointerDown'); f.update(update); f.pointer('onPointerUp');
  assert.equal(f.props.selected, 'w0'); assert.equal(f.captures.size, 0, 'Mode, tool and busy transitions release the pending gesture.');
}
{
  const f = fixture(); f.pointer('onPointerDown'); f.pointer('onPointerMove', 720, 340); f.pointer('onPointerUp', 735, 345);
  assert.deepEqual(plain(f.props.planView), { x: 465, y: 215, scale: 45 }); assert.equal(f.captures.size, 0);
  f.pointer('onPointerMove', 350, 210); assert.equal(f.props.planView.x, 465, 'Captured release outside the canvas leaves no continuing pan.');
}
for (const options of [{ active: false }, {}]) {
  const f = fixture(options); f.pointer('onPointerDown', options.active === false ? 350 : 10, 210);
  f.pointer('onPointerMove', 390, 230); f.pointer('onPointerUp', 390, 230);
  assert.equal(f.calls.select.length, 0); assert.equal(f.calls.commit.length, 0); assert.equal(f.calls.view.length, 0); assert.equal(f.captures.size, 0);
}
console.log('PASS: actual DesignPlan blank-click/temporary-pan threshold, tool/selection/draft retention, final release movement, explicit/modifier pan, real object/corner edits, preview-only hits, cancellation and pointer/ruler guards. Offline React/SVG doubles; no browser or persistence.');

// Existing Model instances render from measured Scene-unit corners without entering architecture history.
{
  let selectedModel = null, stopped = false;
  const image = {id:'models-15',url:'https://fixture.invalid/top.png',corners:[{x:10,z:20},{x:12,z:20},{x:10,z:24}]};
  const f = fixture({modelImages:[image],metersPerSceneUnit:.3048,onModelSelect:id=>{selectedModel=id;}});
  const node = flatten(f.tree).find(node=>node.type==='image'); assert(node);
  const matrix = node.props.transform.slice(7,-1).split(' ').map(Number);
  for(const [i,value] of [.6096,0,0,1.2192,3.048,6.096].entries()) assert(Math.abs(matrix[i]-value)<1e-8);
  node.props.onPointerDown({button:0,altKey:false,preventDefault(){},stopPropagation(){stopped=true;}});
  assert.equal(selectedModel,'models-15');assert(stopped);assert.equal(f.calls.commit.length,0);assert.equal(f.calls.view.length,0);
  f.update({selectedModelId:'models-15'});
  let highlight=flatten(f.tree).find(node=>node.props?.['data-selected-model']==='models-15');
  assert(highlight,'The selected placed Model has a visible 2D footprint');
  assert.equal(highlight.props.pointerEvents,'none','Highlight cannot intercept picking');
  f.update({selectedModelId:null});
  assert(!flatten(f.tree).some(node=>node.props?.['data-selected-model']),'Deselecting removes the footprint');
  selectedModel=null;node.props.onKeyDown({key:'Enter',stopPropagation(){},preventDefault(){}});assert.equal(selectedModel,'models-15');
  f.update({disabled:true});selectedModel=null;flatten(f.tree).find(node=>node.type==='image').props.onPointerDown({button:0,altKey:false,stopPropagation(){}});assert.equal(selectedModel,null);
  f.update({disabled:false,document:document.newDesign()});const fit=flatten(f.tree).find(node=>node.type==='action'&&node.props.label==='Fit Plan');assert.equal(fit.props.disabled,false);fit.props.onClick();assert(f.calls.view.length>0);
}
{
  const named = {...room, version:9, floors:room.floors.map(f=>({...f,name:'Courtyard'}))};
  const f = fixture({document:named});
  const label = () => flatten(f.tree).some(n=>n.type==='text' && n.props.children==='Courtyard');
  for (const [action, expected] of [['Hide Object Labels',false],['Show Object Labels',true]]) {
    assert.equal(label(),!expected);
    flatten(f.tree).find(n=>n.type==='action' && n.props.label===action).props.onClick();
    f.flush();
    assert.equal(label(),expected);
  }
  assert.equal(f.calls.commit.length,0);
}
console.log('PASS: actual Model top-view SVG affine calibration, pointer/keyboard selection, busy guards, Fit Plan and no architecture history mutations.');

{
  const image = { id: 'field', name: 'Soccer Field', url: null, corners: [{ x: 0, z: 0 }, { x: 40, z: 0 }, { x: 0, z: 60 }] };
  const small = { id: 'ball', name: 'Ball', url: null, corners: [{ x: 2, z: 2 }, { x: 3, z: 2 }, { x: 2, z: 3 }] };
  let picked = null;
  const f = fixture({ selected: null, modelImages: [small, image], onModelSelect: id => { picked = id; } });
  const footprints = () => flatten(f.tree).filter(node => node.props?.['data-model-footprint']);
  assert.deepEqual(footprints().map(node => node.props['data-model-footprint']), ['field', 'ball'], 'Large environments render behind smaller selectable Models');
  assert(!flatten(f.tree).some(node => node.type === 'text' && node.props.children === 'Soccer Field'), 'Unselected labels must not overlap the plan');
  footprints()[0].props.onPointerEnter();
  f.flush();
  assert(flatten(f.tree).some(node => node.type === 'text' && node.props.children === 'Soccer Field'), 'Hover reveals the name');
  footprints()[0].props.onPointerLeave();
  f.flush();
  footprints()[0].props.onPointerDown({ button: 0, altKey: false, preventDefault() {}, stopPropagation() {} });
  assert.equal(picked, 'field');
  footprints()[1].props.onKeyDown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });
  assert.equal(picked, 'ball');
  assert.equal(f.calls.commit.length, 0, 'Model selection never edits architecture history');
  f.update({ modelImages: [{ ...small, url: 'https://fixture.invalid/missing.png' }] });
  flatten(f.tree).find(node => node.type === 'image').props.onError();
  f.flush();
  assert.equal(footprints()[0].props['data-model-footprint'], 'ball', 'Image failure retains the same selectable Model');
  f.update({ modelImages: [{ ...small, url: 'https://fixture.invalid/replaced.png' }] });
  assert(flatten(f.tree).some(node => node.type === 'image'), 'A replacement image can load after failure');
  f.update({ modelImages: [] });
  assert.equal(footprints().length, 0, 'Removing an instance removes its plan counterpart');
}
console.log('PASS: missing/failed Top View footprints, stable identity, pointer/keyboard selection, replacement images, cleanup and environment stacking.');

{
  const model = { id: 'protected', name: 'Protected Model', positionX: 10, positionY: 2, positionZ: 10, scaleMultiplier: 1, locked: true };
  let writes = 0;
  const f = fixture({ selected: null, selectedModelId: model.id, selectedModel: model,
    modelImages: [{ id: model.id, url: 'fixture', corners: [{ x: 9, z: 9 }, { x: 11, z: 9 }, { x: 9, z: 11 }] }],
    onSaveModel: async () => { writes++; return true; } });
  const image = () => flatten(f.tree).find(node => node.type === 'image');
  image().props.onPointerDown({ button: 0, altKey: false, preventDefault() {}, stopPropagation() {} });
  f.flush();
  assert.equal(f.captures.size, 0);
  assert(!flatten(f.tree).some(node => node.props?.['data-model-resize']));
  assert(flatten(f.tree).some(node => node.props?.['data-selected-model'] === model.id));
  f.update({ selectedModel: { ...model, locked: false } });
  image().props.onPointerDown({ pointerId: 7, button: 0, altKey: false, clientX: 350, clientY: 210, preventDefault() {}, stopPropagation() {} });
  f.flush();
  assert(f.captures.has(7));
  f.update({ selectedModel: { ...model, locked: true } });
  assert.equal(f.captures.size, 0, 'Locking during a gesture cancels it');
  f.pointer('onPointerUp', 450, 240);
  assert.equal(writes, 0);
}
console.log('PASS: locked plan Models retain selection, suppress movement/resize handles and cancel pending gestures without writes.');

{
  assert.equal(navigation.formatPlanLength(.357,'metric'), '36 cm');
  assert.equal(navigation.formatPlanLength(3.9624, 'metric'), '3.96 m');
  assert.equal(navigation.formatPlanLength(3.048, 'metric'), '3.05 m');
  assert.equal(navigation.formatPlanLength(4, 'metric'), '4 m');
  assert.equal(navigation.formatPlanLength(3, 'metric'), '3 m');
  assert.equal(navigation.formatPlanLength(.762,'imperial'), "2'6\"");
  assert.equal(navigation.formatPlanLength(.3048-.000001,'imperial'), "1'0\"");
  const f = fixture();
  assert.equal(flatten(f.tree).filter(node=>node.props?.['data-measurement']).length,0);
  flatten(f.tree).find(node=>node.type==='action'&&node.props.label==='Show Dimensions').props.onClick();f.flush();
  assert(flatten(f.tree).some(node => node.props?.['data-dimension-span'] === 'x'));
  const wallLabel=flatten(f.tree).find(node=>node.props?.['data-measurement']==='w0');assert.equal(wallLabel.props.children,"10'0\"");
  assert(flatten(f.tree).some(node=>node.props?.['data-measurement']==='floor'));
  const toggle=flatten(f.tree).find(node=>node.type==='action'&&node.props.label==='Hide Dimensions');assert.equal(toggle.props['aria-pressed'],true);toggle.props.onClick();f.flush();
  assert.equal(flatten(f.tree).filter(node=>node.props?.['data-measurement']).length,0);assert.equal(f.calls.commit.length,0);
  const metric=fixture({showMeasurements:true,measurementUnits:'metric'});assert.equal(flatten(metric.tree).find(node=>node.props?.['data-measurement']==='w0').props.children,'3.05 m');
}
console.log('PASS: measurement labels default hidden, actual toolbar toggle and active state, compact Imperial inches carry, Metric labels and no geometry/history mutations.');

{
  let chosen = 0;
  const f = fixture({ selected: null, contextActions: [{label:'Structures',color:'text-emerald-700',actions:[{label:'Wall',icon:'wall-icon',active:true,run:()=>chosen++},{label:'Undo',icon:'undo-icon',disabled:true,run:()=>{throw Error('Disabled action');}}]}] });
  const items = () => flatten(f.tree).filter(node=>node.type==='ContextMenuItem');
  assert.deepEqual(items().map(node=>flatten(node).find(child=>child.type==='span')?.props.children), ['Wall','Undo','Hide Object Labels','Show Dimensions','Fit Plan','Zoom to Selection','Reset View']);
  assert(flatten(items()[0]).some(node=>node.type==='wall-icon'));
  assert(flatten(items()[0]).some(node=>node.props?.children==='Selected'));
  assert.equal(items()[1].props.disabled,true);
  items()[0].props.onSelect(); assert.equal(chosen,1);
  items().find(item=>flatten(item).some(n=>n.props?.children==='Show Dimensions')).props.onSelect();f.flush();assert(flatten(f.tree).some(node=>node.props?.['data-measurement']));
  f.pointer('onPointerDown',350,210,{button:2});assert.equal(f.captures.size,0);assert.equal(f.calls.commit.length,0);
  const content=flatten(f.tree).find(node=>node.type==='ContextMenuContent');let stopped=false;content.props.onKeyDown({stopPropagation(){stopped=true;}});assert(stopped,'Menu keyboard events must not reach drawing shortcuts.');
}
console.log('PASS: Design context menu named/icon actions, active/disabled state, shared callbacks, measurements, right-button guard and keyboard isolation. Radix DOM positioning/focus remains browser verification.');

{
  const doc = document.validateDesign({
    ...room,
    levels: [...room.levels, { id: 'upper', name: 'Upper', elevation: 3 }],
  });
  const editor = ts.createSourceFile('DesignEditor.tsx', fs.readFileSync('src/components/threed/design/DesignEditor.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declarations = editor.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'DesignEditor').body.statements;
  const levelHandlers = declarations.filter(node => ts.isFunctionDeclaration(node) && ['chooseLevel', 'toggleLock'].includes(node.name?.text)
    || ts.isVariableStatement(node) && node.declarationList.declarations.some(decl => decl.name.getText(editor) === 'toggleLevel'));
  const activeExpression = declarations.filter(ts.isVariableStatement).flatMap(node => Array.from(node.declarationList.declarations))
    .find(decl => decl.name.getText(editor) === 'activeLevelId').initializer.getText(editor);
  const { defaultDesignWorkspace, reconcileDesignLevels } = load(service + 'workspace-state.ts');
  let workspace = { ...defaultDesignWorkspace(), visibleLevelIds: ['ground'] };
  const normalize = patch => reconcileDesignLevels({ ...workspace, ...patch }, doc.levels);
  const restored = normalize({ levelId: 'upper', visibleLevelIds: ['ground', 'removed'] });
  assert.equal(restored.levelId, 'ground', 'Old workspaces with a hidden active Level fall back to a shown Level');
  assert.deepEqual(plain(restored.visibleLevelIds), ['ground']);
  const reorderedLevels = [...doc.levels, { id: 'basement', name: 'Basement', elevation: -3 }];
  assert.equal(reconcileDesignLevels({
    ...workspace,
    levelId: 'upper',
    visibleLevelIds: ['ground', 'basement'],
  }, reorderedLevels).levelId, 'basement', 'Fallback follows the displayed elevation order');
  assert.deepEqual(plain(normalize({ visibleLevelIds: [] }).visibleLevelIds), [], 'An explicitly empty view remains empty');
  const owner = {
    doc,
    get lockedLevelIds() { return workspace.lockedLevelIds ?? []; },
    canSave: true, importing: false, saving: false, setLevelMoveRequest() {},
    get activeLevelId() { return f.props.activeLevelId; },
    get visibleLevelIds() { return f.props.visibleLevelIds; },
    changeWorkspace(patch) {
      workspace = normalize(patch);
      const view = {
        lockedLevelIds: workspace.lockedLevelIds ?? [],
        levelChoice: workspace.levelId,
        visibleLevelIds: workspace.visibleLevelIds,
        doc,
      };
      f.update({
        activeLevelId: vm.runInNewContext(activeExpression, view),
        lockedLevelIds: view.lockedLevelIds,
        visibleLevelIds: workspace.visibleLevelIds,
      });
    },
    cancel() { f.update({ cancelToken: f.props.cancelToken + 1 }); },
    setSelected: selected => f.update({ selected }),
    setTool: tool => f.update({ tool }),
    setMessage() {},
  };
  const handlers = vm.runInNewContext(compile(levelHandlers.map(node => node.getText(editor)).join('\n') + '\n;({ chooseLevel, toggleLevel, toggleLock })'), owner);
  const f = fixture({
    document: doc,
    visibleLevelIds: ['ground'],
    onChooseLevel: handlers.chooseLevel,
    onToggleLevel: handlers.toggleLevel,
    onToggleLock: handlers.toggleLock,
  });
  const nav = () => flatten(f.tree).find(node => node.props?.['aria-label'] === 'Design levels');
  const button = label => {
    const item = flatten(nav()).find(node => node.type === 'button' && node.props['aria-label'] === label);
    assert(item, 'Expected a canvas Level button labelled ' + label);
    return item.props;
  };
  const name = level => button(`Set ${level} as active Level`);
  const eye = level => button(`Show ${level} in 2D and 3D`);
  const ground = doc.levels[0].name;
  const wallShown = () => flatten(f.tree).some(node => node.props?.['data-entity'] === 'w0');
  button('Lock ' + ground).onClick();
  assert(name(ground).disabled && wallShown());
  assert.equal(f.props.activeLevelId, '');
  assert.deepEqual(plain(load(service + 'workspace-state.ts').parseDesignWorkspace(workspace).lockedLevelIds), ['ground']);
  assert(document.changesLockedLevels(doc, { ...doc, walls: [] }, ['ground']));
  const shifted = { ...doc, nodes: doc.nodes.map(node => ({ ...node, x: node.x + 1 })) };
  assert(document.changesLockedLevels(doc, shifted, ['ground']), 'Moving even one shared locked corner is an edit.');
  assert(!document.changesLockedLevels(doc, { ...doc, levels: doc.levels.map(level => level.id === 'upper' ? { ...level, elevation: 8 } : level) }, ['ground']));
  name(ground).onClick();
  assert.equal(f.props.activeLevelId, '', 'A locked Level cannot be activated.');
  f.update({ tool: 'wall' });
  const beforeLockedDraw = f.calls.commit.length;
  f.click(290, 160);
  f.click(335, 160);
  assert.equal(f.calls.commit.length, beforeLockedDraw, 'A visible locked Level cannot receive new Walls.');
  button('Lock ' + ground).onClick();
  assert.equal(name(ground)['aria-current'], 'true');
  assert.equal(eye(ground)['aria-pressed'], true);
  assert.equal(eye('Upper')['aria-pressed'], false);
  assert(name('Upper').className.split(' ').includes('text-muted-foreground'), 'Hidden Level name uses the muted eye color');
  name('Upper').onClick();
  assert.equal(f.props.activeLevelId, 'upper', 'Choose the drawing Level directly from the canvas');
  assert.equal(name('Upper')['aria-current'], 'true');
  assert(!name(ground)['aria-current']);
  assert.equal(eye('Upper')['aria-pressed'], true, 'Activating a hidden Level reveals it');
  assert(!name('Upper').className.includes('text-muted-foreground'), 'Revealing a Level restores its name color');
  assert(wallShown(), 'Other visible Levels stay on');
  f.update({ tool: 'wall' });
  const beforeReselect = f.props.cancelToken;
  name('Upper').onClick();
  assert.equal(f.props.cancelToken, beforeReselect, 'Reselecting the active visible Level preserves the drawing tool and draft');
  assert.equal(f.props.tool, 'wall');
  f.click(290, 160);
  f.click(335, 160);
  assert.equal(f.calls.commit.length, 1);
  assert.equal(f.props.document.walls.at(-1).levelId, 'upper', 'A wall drawn after activation belongs to that Level');
  eye(ground).onClick();
  assert(!wallShown());
  eye(ground).onClick();
  assert(wallShown());
  assert.equal(f.props.activeLevelId, 'upper', 'Showing another Level preserves the current drawing Level');
  eye('Upper').onClick();
  assert.equal(f.props.activeLevelId, 'ground', 'Hiding the active Level transfers editing to a visible Level');
  assert.equal(name(ground)['aria-current'], 'true');
  assert.equal(eye(ground)['aria-pressed'], true);
  assert.equal(eye('Upper')['aria-pressed'], false);
  eye(ground).onClick();
  assert(!wallShown());
  assert.equal(eye(ground)['aria-pressed'], false);
  assert.equal(f.props.activeLevelId, '', 'Hiding all Levels leaves no drawing Level');
  assert(!name(ground)['aria-current'] && !name('Upper')['aria-current'], 'All hidden means no active label');
  const beforeHiddenDraw = f.calls.commit.length;
  f.update({ tool: 'wall' });
  f.click(290, 160);
  f.click(335, 160);
  assert.equal(f.calls.commit.length, beforeHiddenDraw, 'The all-hidden plan cannot add a Wall');
  eye(ground).onClick();
  assert.equal(f.props.activeLevelId, 'ground', 'Showing the first Level also activates it');
  assert.equal(eye(ground)['aria-pressed'], true);
  name('Upper').onClick();
  assert.equal(name('Upper')['aria-current'], 'true');
  assert.equal(eye('Upper')['aria-pressed'], true);
  eye(ground).onClick();
  assert.equal(eye(ground)['aria-pressed'], false);
  f.update({ tool: 'floor' });
  assert.equal(eye('Upper')['aria-pressed'], true);
  assert.equal(eye(ground)['aria-pressed'], false);
  f.update({ disabled: true });
  assert.equal(name(ground).disabled, true);
  assert(nav().props.className.includes('absolute') && nav().props.className.includes('left-9') && nav().props.className.includes('threed-scene-panel-surface'));
  for (const handler of ['onPointerDown', 'onWheel', 'onKeyDown']) {
    let stopped = false;
    nav().props[handler]({ stopPropagation() { stopped = true; } });
    assert(stopped, 'Level controls isolate canvas input: ' + handler);
  }
}
console.log('PASS: canvas Level activation, wall drawing destination, visible fallback after hiding and no active Level when all are hidden.');

// Exercise the wall face editor separately from the overhead plan.
{
  const slots = [];
  let cursor, tree, saved;
  const hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next; }];
    },
    useRef(initial) { return slots[cursor++] ??= { current: initial }; },
  };
  const { WallCutoutEditor } = load('src/components/threed/design/WallCutoutEditor.tsx', {
    react: hooks,
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'lucide-react': { CircleMinus: 'icon' },
    '@/components/ui/button': { Button: 'button' },
    '@/components/ui/context-menu': {},
    '@/libraries/services/threed/design/document': document,
    '@/libraries/services/threed/design/plan-navigation': navigation,
    '@/libraries/services/threed/design/wall-elevation-direction': load(service + 'wall-elevation-direction.ts', {
      three: require('three/src/math/Vector3.js'),
      '../scene-units': sceneUnits,
      './document': document,
    }),
  }, {
    DOMPoint: class {
      constructor(x, y) { this.x = x; this.y = y; }
      matrixTransform() { return this; } // Fixture client coordinates equal SVG coordinates.
    },
  });
  const opening = { id: 'cut', kind: 'wall-cutout', wallId: 'w0', offset: 0, sill: 0, width: 1, height: 1,
    outline: [{x:0,z:0},{x:1,z:0},{x:1,z:1},{x:0,z:1}] };
  const doc = document.validateDesign({...room, version:8, openings:[opening]});
  let editorProps = { doc, wall: room.walls[0], opening, units: 'metric', metersPerSceneUnit: 1 };
  function render() {
    cursor = 0;
    tree = WallCutoutEditor({ ...editorProps, onFinish: next => { saved = next; } });
  }
  const svg = () => flatten(tree).find(n => n.type === 'svg');
  const displayed = () => flatten(tree).find(n => n.type === 'polygon' && n.props.fill === '#155e75').props.points.split(' ');
  function press(handle, inside = true) {
    svg().props.onPointerDown({ button:0, pointerId:1, currentTarget:{contains:()=>inside, focus(){}, setPointerCapture(){}},
      target:{closest:()=>handle} });
    svg().props.onPointerUp({pointerId:1});
    render();
  }
  render();
  const original = displayed();
  press(null);
  press(null, false);
  assert.deepEqual(displayed(),original,'Face and portaled menu clicks preserve the existing outline.');
  press({getAttribute:()=> '1',hasAttribute:()=>false});
  const remove = flatten(tree).find(n=>n.type==='button' && n.props.children.includes('Remove Point'));
  assert.equal(remove.props.disabled,false);
  remove.props.onClick();
  render();
  assert.deepEqual(displayed(),original.filter((_,i)=>i!==1),'Removal redraws the face through the surviving corners.');
  flatten(tree).find(n=>n.type==='button' && n.props.children==='Finish Cutout').props.onClick();
  assert.equal(saved.openings.length,1);
  assert.equal(saved.openings[0].id,opening.id);
  assert.equal(saved.openings[0].outline.length,3);

  // Draw from the opposite face of a sloped Wall, where Start is on the right.
  const sloped = document.validateDesign({
    ...doc,
    walls: doc.walls.map(wall => wall.id === 'w0' ? { ...wall, height: 3, endHeight: 1 } : wall),
  });
  let cameraZ = -8;
  const getElevationCamera = () => ({
    cameraPosition: { x: 1, y: 1, z: cameraZ },
    cameraTarget: { x: 1, y: 1, z: 0 },
  });
  const plan = fixture({ tool: 'wall-cutout', document: sloped, getElevationCamera, metersPerSceneUnit: 0.3048 });
  function openFace() {
    editorProps = flatten(plan.tree).find(node => node.type === 'wall-cutout-editor').props;
    assert.equal(editorProps.getElevationCamera, getElevationCamera);
    assert.equal(editorProps.metersPerSceneUnit, 0.3048);
    slots.length = 0;
    saved = undefined;
    render();
  }
  const points = fill => flatten(tree).find(n => n.type === 'polygon' && n.props.fill === fill)
    .props.points.split(' ').map(pair => pair.split(',').map(Number));
  function facePointer(handler, x, y, handleIndex) {
    const handle = handleIndex === undefined ? null : { getAttribute: () => String(handleIndex), hasAttribute: () => false };
    svg().props[handler]({
      button: 0, pointerId: 2, clientX: x, clientY: y,
      target: { closest: () => handle },
      currentTarget: { contains: () => true, focus() {}, setPointerCapture() {}, getScreenCTM: () => ({ inverse() {} }) },
    });
    render();
  }
  openFace();
  const [startBase, endBase, endTop, startTop] = points('#475569');
  assert(startBase[0] > endBase[0] && startTop[1] < endTop[1], 'The taller Start is drawn on the camera-right edge.');
  const sibling = points('#0f172a');
  assert(sibling[0][0] === startBase[0] && sibling[1][0] < sibling[0][0], 'Existing cutouts follow the same face orientation.');
  // Wall height 3 m spans 210 px. Use known screen coordinates independently of the editor transform.
  const scale = 70;
  const at = (offset, height) => [startBase[0] - offset * scale, startBase[1] - height * scale];
  const corners = [[1.1, 0.25], [1.8, 0.25], [1.7, 1.2]];
  cameraZ = 8;
  for (const [x, z] of corners) {
    facePointer('onPointerDown', ...at(x, z));
    facePointer('onPointerUp', ...at(x, z));
  }
  assert.deepEqual(points('#475569')[0], startBase, 'Camera movement keeps the open face steady.');
  const finish = () => flatten(tree).find(n => n.type === 'button' && n.props.children === 'Finish Cutout').props.onClick();
  finish();
  function assertFace(savedOpening, expected) {
    const face = document.wallOpeningFace(savedOpening);
    assert.equal(face.length, expected.length);
    expected.forEach(([x, z], i) => assert(Math.abs(x - face[i].x) < 0.00001 && Math.abs(z - face[i].z) < 0.00001,
      'The saved point uses the Wall start and base for its coordinates.'));
  }
  const newOpening = saved.openings.find(item => item.id !== opening.id);
  assertFace(newOpening, corners);
  plan.update({ document: saved, selected: newOpening.id });
  cameraZ = -8;
  openFace();
  facePointer('onPointerDown', ...at(...corners[0]), 0);
  facePointer('onPointerMove', ...at(1.2, 0.35));
  facePointer('onPointerUp', ...at(1.2, 0.35));
  finish();
  assertFace(saved.openings.find(item => item.id === newOpening.id), [[1.2, 0.35], ...corners.slice(1)]);
  assert.deepEqual(saved.openings.find(item => item.id === opening.id), sloped.openings[0]);
  plan.update({ document: saved });
  cameraZ = 8;
  openFace();
  const [reopenedStart, reopenedEnd] = points('#475569');
  assert(reopenedStart[0] < reopenedEnd[0], 'Reopening from the other side samples the camera again.');
  console.log('PASS: mirrored Wall Cutout creation, peer alignment, stable editing face and canonical offsets after a point drag.');
}
