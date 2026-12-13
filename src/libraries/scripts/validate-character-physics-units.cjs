// Offline: actual unit service, snapshot parser and editor; no database or browser server.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const cache = new Map();
function load(file, overrides = {}) {
  file = path.resolve(file);
  if (!Object.keys(overrides).length && cache.has(file)) return cache.get(file);
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, TextEncoder, require(name) {
    if (name in overrides) return overrides[name];
    if (name.startsWith('.') || name.startsWith('@/')) {
      let target = name.startsWith('@/') ? path.resolve('src', name.slice(2)) : path.resolve(path.dirname(file), name);
      if (!path.extname(target)) target += fs.existsSync(target + '.ts') ? '.ts' : '.tsx';
      return load(target);
    }
    return require(name);
  } }, { filename: file });
  if (!Object.keys(overrides).length) cache.set(file, module.exports);
  return module.exports;
}
const service = load('src/libraries/services/threed/characters/character-physics.ts');
const { resolveCharacterPhysics: runtime, convertCharacterPhysicsToMetres: convert, parseCharacterPhysicsSettings: parse } = service;
const plain = value => JSON.parse(JSON.stringify(value));
const near = (a, b) => assert.ok(Math.abs(a-b) < 1e-10, `${a} != ${b}`);
const defaults = runtime(undefined);
for (const metres of [1, .3048, .01]) {
  for (const values of [defaults, {mass: 2, walkSpeed: 4, runSpeed: 7, jumpSpeed: 6, clearance: .1}, ...['min', 'max'].map(bound => Object.fromEntries(Object.entries(service.CHARACTER_PHYSICS_FIELDS).map(([key, field]) => [key, field[bound]])))]) {
    const physical = convert(values, metres);
    const restored = parse(plain(physical), metres);
    for (const key of Object.keys(values)) near(runtime(restored)[key], values[key]);
    assert.deepEqual(plain(convert(restored, metres)), plain(restored), 'Conversion cannot compound');
    assert.equal(restored.values.mass, values.mass, 'Mass is not a length');
  }
}
const valid = convert(defaults, .3048);
for (const bad of [{...valid, version: 2}, {...valid, units:'feet'}, {...valid, metresPerSceneUnit: 0}, {...valid, values:{...valid.values, jumpSpeed:-1}}, {...valid, values:{...valid.values, clearance:NaN}}]) assert.throws(() => parse(bad));
assert.throws(() => parse(valid, 1), /calibration/);
assert.throws(() => convert(defaults, Infinity));
assert.throws(() => convert(defaults, Number.MAX_VALUE));
assert.throws(() => convert({units:'feet', values: defaults}, 1));
assert.deepEqual(plain(runtime({walkSpeed: 4})), {...plain(defaults), walkSpeed:4}, 'Legacy partial records retain default semantics');

const snapshot = load('src/libraries/services/threed/markers/project-marker-snapshot-core.ts');
const marker = {markerId:'characters-42', moduleType:'characters', assetId:42, name:'Test', position:{x:0,y:0,z:0}, positionSource:'asset', color:'green', icon:'person', label:'Test', isVisible:true, isActive:true, data:{isMovable:true, scaleMultiplier:1.25}, metadata:{unrelated:{retained:true}, characterPhysics:valid}};
const request = snapshot.parseProjectThreeDMarkerSnapshot([plain(marker)])[0];
request.metadata.characterPhysics = parse(request.metadata.characterPhysics, .3048);
const mockStored = plain(request); // mocked persistence boundary
const hydrated = snapshot.parseProjectThreeDMarkerSnapshot([mockStored])[0];
assert.deepEqual(plain(hydrated), plain(request));
near(runtime(hydrated.metadata.characterPhysics).walkSpeed, defaults.walkSpeed);

function editorHarness(initial, placement = {}) {
  const state = []; let cursor = 0; const calls = [];
  const react = {...require('react'), useEffect() {}, useId: () => 'character-scale', useState(initialValue) {
    const slot = cursor++;
    if (!(slot in state)) state[slot] = typeof initialValue === 'function' ? initialValue() : initialValue;
    return [state[slot], next => state[slot] = typeof next === 'function' ? next(state[slot]) : next];
  }};
  const ui = load('src/components/map/details/CharacterInstancePositionEditor.tsx', {
    react,
    './DetailsCardActions': {DetailsCardActions: 'actions'},
    './DetailsCardSection': {DetailsCardSection: 'section'},
    '@/components/admin/threed/models/ModelFieldHelp': {ModelFieldHelp: 'help'},
  });
  const props = {markerId:42, initialPosition:{x:0,y:0,z:0}, movable:true, metersPerSceneUnit:.3048, initialPhysics:initial, disabled:false, updating:false, deleting:false, onSave: (...args) => calls.push(args), onDelete() {}, ...placement};
  function render() { cursor = 0; return ui.CharacterInstancePositionEditor(props); }
  function nodes(value, out = []) {
    if (Array.isArray(value)) value.forEach(v=>nodes(v,out));
    else if (value?.props) {out.push(value); nodes(value.props.children,out);}
    return out;
  }
  return {props, calls, nodes: () => nodes(render()), render};
}
const savedMass = 2.123456;
const h = editorHarness({ ...plain(defaults), mass: savedMass });
const physicsFields = ['Walk Speed', 'Run Speed', 'Jump Velocity', 'Ground Clearance'];
const physicsInputs = () => h.nodes().filter(n => n.type === 'input').slice(-4);
assert.deepEqual(physicsInputs().map(n => n.props['aria-label'].split(' (')[0]), physicsFields);
assert.equal(h.nodes().some(n => n.type === 'input' && n.props['aria-label'] === 'Mass (kg)'), false);
h.nodes().find(n => n.type === 'input' && n.props['aria-label'] === 'Walk Speed (Scene Units/s)').props.onChange({ target: { value: '3' } });
assert.ok(h.nodes().some(n => n.props.label === 'Scale'));
const positionPhysics = h.nodes().filter(n => n.props.storageId === 'Module / Position' || n.props.title === 'Character Physics');
assert.deepEqual(positionPhysics.map(n => n.props.title), ['Position + Physics']);
assert.ok(positionPhysics[0].props.help);
const autonomous = editorHarness(undefined, { movable: false });
assert.equal(autonomous.nodes().find(n => n.props.storageId === 'Module / Position').props.title, 'Position');
assert.equal(autonomous.nodes().some(n => n.props['aria-label'] === 'Walk Speed (Scene Units/s)'), false);
const precise = editorHarness(plain(convert({ ...defaults, walkSpeed: 3 }, .3048)), {
  initialPosition: { x: 14.234569, y: 0.052453, z: -21.312349 },
  initialRotation: 287.345698,
  initialScaleMultiplier: 1.123456,
});
const numberField = name => precise.nodes().find(node => node.type === 'input' && node.props['aria-label'] === name);
assert.equal(numberField('Position X (Scene units)').props.value, '14.2345');
assert.equal(numberField('Position Z (Scene units)').props.value, '-21.3123');
assert.equal(numberField('Walk Speed (m/s)').props.value, '0.9144');
assert.equal(numberField('Ground Clearance (m)').props.value, '0.0152');
assert.equal(precise.nodes().some(node => node.props.role === 'status'), false);
precise.nodes().find(n => n.type === 'button' && Array.isArray(n.props.children) && n.props.children.includes('Save Character')).props.onClick({stopPropagation(){}});
const exact = precise.calls[0][1];
assert.equal(exact.positionX, 14.234569);
assert.equal(exact.positionY, 0.052453);
assert.equal(exact.positionZ, -21.312349);
assert.equal(exact.rotation, 287.345698);
assert.equal(exact.scaleMultiplier, 1.123456);
assert.equal(exact.characterPhysics.values.clearance, defaults.clearance * .3048);
assert.equal(numberField('Walk Speed (m/s)').props.onFocus, undefined, 'Focusing never reveals extra decimals');
numberField('Walk Speed (m/s)').props.onChange({ target: { value: '1.000' } });
assert.equal(numberField('Walk Speed (m/s)').props.value, '1.000');
numberField('Walk Speed (m/s)').props.onChange({ target: { value: '1.0001999' } });
numberField('Position Z (Scene units)').props.onChange({ target: { value: '-21.371999' } });
assert.equal(numberField('Walk Speed (m/s)').props.value, '1.0001');
assert.equal(numberField('Position Z (Scene units)').props.value, '-21.3719');
precise.nodes().find(n => n.type === 'button' && Array.isArray(n.props.children) && n.props.children.includes('Save Character')).props.onClick({stopPropagation(){}});
assert.equal(precise.calls[1][1].characterPhysics.values.walkSpeed, 1.0001);
assert.equal(precise.calls[1][1].positionZ, -21.3719);
assert.equal(precise.calls[1][1].positionX, 14.234569);
const convertButton = h.nodes().find(n => n.type === 'button' && n.props.children === 'Convert to Physical Units');
assert.equal(convertButton.props.disabled, false);
convertButton.props.onClick();
assert.ok(h.nodes().some(n => n.props.children === 'Physical Units (Metres and Seconds)'));
const save = () => h.nodes().find(n => n.type === 'button' && Array.isArray(n.props.children) && n.props.children.includes('Save Character'));
save().props.onClick({stopPropagation(){}});
assert.equal(h.calls[0][1].characterPhysics.version, 1);
assert.equal(h.calls[0][1].characterPhysics.values.mass, savedMass, 'Conversion and Save preserve the hidden Mass value');
near(h.calls[0][1].characterPhysics.values.walkSpeed, 3 * .3048);
// A rejected Save leaves original props unchanged; the draft remains converted and dirty.
assert.ok(h.nodes().some(n => n.props.children === 'Unsaved changes'));
h.props.updating = true; assert.equal(save().props.disabled, true);
h.props.updating = false;
h.props.initialPhysics = plain(h.calls[0][1].characterPhysics);
assert.equal(h.nodes().some(n => n.props.role === 'status'), false, 'A clean draft has no visible save status');
assert.ok(editorHarness(undefined).nodes().some(n => n.props.children === 'Legacy Scene Units'), 'Another instance starts with its own settings');
const future = editorHarness({...valid, version: 2});
assert.equal(future.nodes().find(n => n.type === 'button' && n.props.children === 'Convert to Physical Units').props.disabled, true, 'Unknown versions cannot be overwritten with defaults');
console.log('PASS: legacy compatibility, physical conversion, bounds, calibration rejection, snapshot round-trip, metadata preservation, editor conversion/Save/failure/busy/instance isolation.');

async function checkCharacterPlacementPhysics() {
  const routeFile = 'src/app/api/project/threed-markers/route.ts';
  const source = ts.createSourceFile(routeFile, fs.readFileSync(routeFile, 'utf8'), ts.ScriptTarget.Latest);
  const declaration = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'POST');
  const compiled = ts.transpileModule(declaration.getText(source), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const placement = load('src/libraries/services/threed/characters/project-character-placement-core.ts');
  const assetTable = {};
  const markerTable = new Proxy({}, { get: (_, key) => 'marker.' + String(key) });
  const receiptTable = new Proxy({}, { get: (_, key) => 'receipt.' + String(key) });
  const saved = [];
  let failMarker = false;
  let sourceMarker = null;
  const db = {
    async transaction(callback) {
      const pending = [];
      const result = await callback({
        execute: async () => {},
        select() {
          let copying = false;
          const query = {
            from: () => query,
            where(predicate) {
              if (copying) assert.deepEqual(plain(predicate), [
                ['marker.id', 77], ['marker.projectId', 3], ['marker.userId', 'owner'], ['marker.markerType', 'characters'],
              ]);
              return query;
            },
            innerJoin(table, predicate) {
              assert.equal(table, receiptTable);
              assert.deepEqual(plain(predicate), [
                ['receipt.userId', 'owner'], ['receipt.kind', 'character'],
                ['receipt.sourceId', 'marker.sourceAssetId'], ['receipt.destinationId', 12],
              ]);
              copying = true;
              return query;
            },
            limit: async () => copying && sourceMarker ? [{ marker: sourceMarker }] : [],
          };
          return query;
        },
        insert(table) {
          assert([assetTable, markerTable].includes(table));
          return { values(row) {
            if (table === markerTable && failMarker) throw new Error('Mock marker write failed');
            pending.push({ table, row });
            return { returning: async () => [row] };
          } };
        },
      });
      saved.push(...pending);
      return result;
    },
  };
  const context = {
    exports: {},
    ...placement,
    ...service,
    db,
    projectAssets: assetTable,
    projectThreedMarkers: markerTable,
    threedDuplicateReceipts: receiptTable,
    auth: async () => ({ user: { id: 'owner' } }),
    readJsonBody: async body => body,
    requireOwnedProject: async () => ({ metersPerSceneUnit: '0.3048' }),
    requireActiveThreeDAssignment: async () => ({ id: 1 }),
    readEligibleCharacter: async (_, id) => ({
      character: { id, name: 'Kai (Copy)' },
      libraryAccess: { runtime: 'ecctrl' },
      model: { id: 7 },
    }),
    CHARACTER_SPAWN_CLEARANCE: 2,
    getMarkerGeographicValues: () => ({}),
    eq: (field, value) => [field, value],
    and: (...predicates) => predicates,
    sql: () => undefined,
    NextResponse: { json: (body, options) => ({ body, status: options.status }) },
    ProjectModelInstanceInputError: class extends Error {},
    ProjectBedPlacementInputError: class extends Error {},
    ProjectPlantingPlacementInputError: class extends Error {},
    ProjectFarmBotPlacementInputError: class extends Error {},
    getSafeDatabaseError: () => ({}),
    databaseConnectionDiagnostic: () => ({}),
    console: { error() {} },
  };
  vm.runInNewContext(compiled, context);
  const create = options => context.exports.POST({
    markerType: 'characters',
    projectId: 3,
    threedId: 8,
    characterId: 12,
    positionX: 4,
    positionY: 0,
    positionZ: -2,
    ...options,
  });
  const legacy = { ...plain(defaults), walkSpeed: 4 };
  const physical = plain(convert(legacy, .3048));
  for (const characterPhysics of [legacy, physical]) {
    const response = await create({ rotation: -30, scaleMultiplier: 1.75, characterPhysics });
    assert.equal(response.status, 201);
    assert.equal(saved.at(-2).table, assetTable);
    assert.equal(saved.at(-1).table, markerTable);
    const marker = saved.at(-1).row;
    assert.equal(response.body.data.marker, marker);
    assert.equal(marker.data.scaleMultiplier, 1.75);
    assert.equal(marker.data.rotation, -30);
    assert.equal(marker.metadata.characterRuntime, 'ecctrl');
    assert.deepEqual(plain(marker.metadata.characterPhysics), characterPhysics);
  }
  const normal = await create({});
  assert.equal(normal.status, 201);
  assert.equal(normal.body.data.marker.data.scaleMultiplier, 1);
  assert.equal(normal.body.data.marker.data.rotation, 0);
  assert(!Object.hasOwn(normal.body.data.marker.metadata, 'characterPhysics'));
  const beforeMissingSource = saved.length;
  assert.equal((await create({ copyFromMarkerId: 77 })).status, 404);
  assert.equal(saved.length, beforeMissingSource);
  sourceMarker = {
    name: 'Kai',
    label: 'Gate attendant',
    color: '#123456',
    icon: 'person',
    isVisible: false,
    isActive: true,
    data: { id: 5, projectMarkerId: 77, positionX: 30, scale: '0.75', scaleMultiplier: 1.375, colorTint: '#abcdef', rotation: 33.125 },
    metadata: { characterPhysics: physical, presentation: { note: 'Night shift' } },
  };
  const copied = (await create({ copyFromMarkerId: 77 })).body.data.marker;
  assert.equal(copied.data.id, 12);
  assert.equal(copied.data.projectMarkerId, undefined);
  assert.equal(copied.data.positionX, 4);
  assert.equal(copied.data.scale, '0.75');
  assert.equal(copied.data.scaleMultiplier, 1.375);
  assert.equal(copied.data.rotation, 33.125);
  assert.equal(copied.data.colorTint, '#abcdef');
  assert.equal(copied.label, 'Gate attendant');
  assert.equal(copied.isVisible, false);
  assert.deepEqual(plain(copied.metadata.characterPhysics), physical);
  assert.deepEqual(plain(copied.metadata.presentation), sourceMarker.metadata.presentation);
  const before = saved.length;
  for (const bad of [null, { ...legacy, mass: 0 }, { ...physical, version: 2 }, convert(legacy, 1)]) {
    assert.equal((await create({ characterPhysics: bad })).status, 400);
    assert.equal(saved.length, before, 'Rejected physics cannot create an asset assignment or marker');
  }
  failMarker = true;
  assert.equal((await create({ characterPhysics: physical })).status, 500);
  assert.equal(saved.length, before, 'Marker write failure rolls back its asset assignment');
  console.log('PASS: Character placement POST copies the owned source and settings through its receipt, preserves ordinary defaults, and rolls back a failed write. Mock persistence.');
}
checkCharacterPlacementPhysics().catch(error => { console.error(error); process.exitCode = 1; });
