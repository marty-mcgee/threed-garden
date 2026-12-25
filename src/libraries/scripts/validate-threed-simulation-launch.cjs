// Actual Project read and launch callbacks with offline auth/database/React adapters.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');
const jsx = (type, props) => type?.name === 'ScenarioStep' ? type(props) : ({ type, props });
const proxy = new Proxy({}, { get: (_, key) => String(key) });
function nodes(value) {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!value || typeof value !== 'object') return [];
  const header = value.type === 'SceneOverlay' ? [
    value.props.help,
    value.props.actions,
    value.props.close,
  ] : [];
  return [value, ...nodes(header), ...nodes(value.props?.children)];
}
function load(file, mocks = {}, globals = {}, cache = new Map()) {
  file = path.resolve(file); if (cache.has(file)) return cache.get(file);
  const exports = {}; cache.set(file, exports);
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    { exports, console, crypto: globalThis.crypto, URL, URLSearchParams, AbortController, AbortSignal, Error, Date, TextEncoder, ...globals, require(name) {
      if (name === '@/libraries/utils/input-validation') return require('../utils/input-validation.ts');
      if (name.endsWith('scene-multimedia-contract')) return load('src/libraries/services/threed/multimedia/scene-multimedia-contract.ts');
      if (name.endsWith('SimulationMultimediaFields')) return { SimulationMultimediaFields: 'SimulationMultimediaFields' };
      if (name.endsWith('MultimediaSimulationControls')) return { MultimediaSimulationControls: 'MultimediaSimulationControls' };
      if (name.endsWith('scene-multimedia-read')) return { readSceneMultimedia: async () => { throw Error('Legacy fixture must not read Multimedia'); }, SceneMultimediaReadError: class extends Error {} };

      if (name === './ScenarioRunSlot') return { ScenarioRunSlot: 'ScenarioRunSlot', useScenarioRunSlot: () => mocks.selectedSlot ?? null };
      if (name === './SceneOverlay') return { SceneOverlay: 'SceneOverlay' };
      if (name === 'react-dom') return { createPortal: child => child };
      if (name in mocks) return mocks[name];
      if (name.endsWith('/project-grants')) return { hasProjectGrant: () => false };
      const target = name.startsWith('@/') ? path.resolve('src', name.slice(2)) : name.startsWith('.') ? path.resolve(path.dirname(file), name) : null;
      assert(target, name); return load(target.endsWith('.ts') ? target : fs.existsSync(target + '.tsx') ? target + '.tsx' : target + '.ts', mocks, globals, cache);
    } }); return exports;
}
const definition = { version: 1, steps: [{ id: 'run', action: 'runToTarget', actorMarkerId: 'kate', targetMarkerId: 'ball', timeoutMs: 60000, onFailure: 'stop' },
  { id: 'kick', action: 'kickBall', actorMarkerId: 'kate', targetMarkerId: 'ball', timeoutMs: 30000, onFailure: 'stop' }], observations: [] };
const simulation = { id: 26, name: 'Soccer practice', revision: 3, projectId: 16, threedId: 1, isActive: true, definition };
const scenario = { scenarioId: 7, threedId: 1, projectId: 16, kind: 'soccer', name: 'Practice Soccer', groupId: 'goals', groupName: 'Goals', environmentMarkerId: 'field', environmentName: 'Field' };
const launch = { simulation, kickMappings: [{ action: 'custom_foot', points: ['left-foot'] }] };
const markers = [{ id: 'kate', type: 'characters', isActive: true, isVisible: true, name: 'Kate', data: { id: 9, isMovable: true, model: { filePath: '/kate.fbx' } } },
  { id: 'ball', type: 'models', isActive: true, isVisible: true, name: 'Ball', data: { id: 53 }, metadata: { physicsMode: 'ball' } },
  { id: 'field', type: 'models', name: 'Field', isActive: true, isVisible: true, data: { id: 55, instanceId: 55 }, metadata: { source: 'project-marker' } }];
const context = { projectId: 16, scenario: null, allowed: true, ready: true, busy: false, controlledCharacterId: null, target: null, markers,
  layers: new Set(['characters', 'models']), settledCharacters: new Set(['kate']), groups: [{ id: 'goals', name: 'Goals' }],
  sensorMembers: ['left', 'right'].map(id => ({ ownerMarkerId: 1, id, groupId: 'goals', behavior: 'counter' })),
  position: () => ({ x: 0, y: 0.5, z: 0 }), counts: () => ({}) };
const participants = load('src/libraries/services/threed/simulations/simulation-launch.ts');
assert.equal(participants.simulationLaunchParticipants(launch, context).characterId, 9);
for (const changes of [{ allowed: false }, { ready: false }, { busy: true }, { projectId: 99 }, { layers: new Set(['models']) }, { visibleMarkerIds: new Set(['field', 'ball']) },
  { markers: [...markers, markers[0]] }, { position: () => ({ x: NaN, y: 0, z: 0 }) }]) assert.throws(() => participants.simulationLaunchParticipants(launch, { ...context, ...changes }));

const tables = new Proxy({}, { get: (_, table) => new Proxy({ name: table }, { get: (target, key) => key === 'tableName' ? table : { table, key } }) });
const orm = {}; for (const op of ['and', 'or', 'eq', 'asc', 'inArray']) orm[op] = (...args) => ({ op, args });
orm.sql = (strings, ...values) => ({ op: 'sql', strings, values });
let records, viewer;
function value(expr, row) {
  if (expr?.table) return row[expr.table]?.[expr.key];
  if (!expr?.op) return expr;
  if (expr.op === 'eq') return value(expr.args[0], row) === value(expr.args[1], row);
  if (expr.op === 'and') return expr.args.filter(Boolean).every(expr => value(expr, row));
  if (expr.op === 'or') return expr.args.some(expr => value(expr, row));
  if (expr.op === 'inArray') return expr.args[1].includes(value(expr.args[0], row));
  if (expr.op === 'sql') {
    const text = expr.strings.join(''); if (text.includes('false')) return false;
    if (text.includes('is not null')) return value(expr.values[0], row) != null;
    if (text.includes('jsonb_array_length')) { const steps = row.threedSimulations.definition.steps;
      return steps.length > 0 && steps.every(step => ['runToTarget', 'kickBall'].includes(step.action)
        && step.actorMarkerId === steps[0].actorMarkerId && step.targetMarkerId === steps[0].targetMarkerId); }
    return row.threedScenarios?.setup?.kind === 'soccer';
  }
  throw new Error('Unknown expression');
}
const db = { select(fields) {
  let source, where, joins = [], limit = Infinity, offset = 0;
  const chain = { from(table) { source = table.tableName; return chain; }, innerJoin(table, condition) { joins.push([table.tableName, condition]); return chain; },
    where(condition) { where = condition; return chain; }, orderBy() { return chain; }, limit(n) { limit = n; return chain; }, offset(n) { offset = n; return chain; },
    then(resolve, reject) { let rows = (records[source] ?? []).map(row => ({ [source]: row }));
      for (const [table, condition] of joins) rows = rows.flatMap(row => (records[table] ?? []).map(next => ({ ...row, [table]: next })).filter(row => value(condition, row)));
      rows = rows.filter(row => !where || value(where, row));
      const projected = fields?.total ? [{ total: rows.length }] : rows.slice(offset, offset + limit).map(row => fields ? Object.fromEntries(Object.entries(fields).map(([key, expr]) => [key, value(expr, row)])) : row[source]);
      return Promise.resolve(projected).then(resolve, reject); },
  }; return chain;
} };
const api = load('src/app/api/project/simulations/route.ts', {
  'drizzle-orm': orm, '@/libraries/db/client': { db }, '@/libraries/schema/project': tables, '@/libraries/schema/threed': tables,
  '@/libraries/auth': { auth: async () => viewer ? { user: { id: viewer } } : null },
  'next/server': { NextResponse: { json: (body, options) => ({ body, ...options }) } },
});
function fixture() { viewer = undefined; records = {
  project: [{ id: 16, userId: 'owner', isPublic: true, metadata: { physicsSensorGroups: [{ id: 'goals', name: 'Goals' }] } }],
  projectThreed: [{ projectId: 16, threedId: 1, userId: 'owner', isActive: true }], threed: [{ id: 1, userId: 'owner', isActive: true }],
  threedScenarios: [{ id: 7, projectId: 16, threedId: 1, userId: 'owner', name: 'Practice Soccer', isActive: true,
    setup: { version: 1, kind: 'soccer', environmentMarkerId: 'field', sensorGroupId: 'goals' } }],
  threedSimulations: [{ ...simulation, userId: 'owner', secret: 'never-public' }, { ...simulation, id: 99, userId: 'stranger' }],
  projectThreedMarkers: markers.map(marker => ({ markerId: marker.id, markerType: marker.type, sourceAssetId: marker.data.id, name: marker.name, data: marker.data, metadata: marker.metadata,
    projectId: 16, threedId: 1, userId: 'owner', isActive: true })),
  projectAssets: markers.map(marker => ({ assetId: marker.data.id, assetType: `threed_${marker.type}`, projectId: 16, moduleId: 1, moduleType: 'threed', userId: 'owner', isActive: true })),
  threedCharacterAnimationAssignments: [{ characterId: 9, actionKey: 'custom_foot', userId: 'owner' }], threedCharacters: [],
  threedAnimationActionSlots: [{ actionKey: 'custom_foot', name: 'Left Foot Soccer', userId: 'owner', isActive: true },
    { actionKey: 'unassigned_foot', name: 'Left Foot Soccer', userId: 'owner', isActive: true }, { actionKey: 'private_other', name: 'Right Foot Soccer', userId: 'stranger', isActive: true }],
}; }
async function read(suffix = '') { return api.GET({ url: `http://localhost/api/project/simulations?projectId=16${suffix}` }); }

function runtime() {
  const slots = []; let cursor = 0, changed = false, effects = [], tree, body;
  const same = (a, b) => a && b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const react = { createContext: value => ({ value }), useContext: context => context.value, useLayoutEffect: () => {}, useState(initial) { const i = cursor++; slots[i] ??= { value: typeof initial === 'function' ? initial() : initial };
    return [slots[i].value, next => { const value = typeof next === 'function' ? next(slots[i].value) : next; if (!Object.is(value, slots[i].value)) { slots[i].value = value; changed = true; } }]; },
    useRef(initial) { return slots[cursor++] ??= { current: initial }; }, useSyncExternalStore(subscribe, get) { return get(); },
    useEffect(fn, deps) { const i = cursor++; if (!same(slots[i]?.deps, deps)) effects.push(() => { slots[i]?.cleanup?.(); slots[i] = { deps, cleanup: fn() }; }); },
    useCallback(fn, deps) { const i = cursor++; if (!same(slots[i]?.deps, deps)) slots[i] = { deps, value: fn }; return slots[i].value; },
  };
  const render = () => { let tries = 0; do { assert(++tries < 40); changed = false; cursor = 0; effects = []; tree = body(); effects.forEach(fn => fn()); } while (changed); return tree; };
  return { react, render, mount(fn) { body = fn; render(); }, get tree() { return tree; }, async flush() { for (let i = 0; i < 6; i++) { await new Promise(resolve => setImmediate(resolve)); render(); } }, cleanup() { slots.forEach(slot => slot?.cleanup?.()); } };
}
function launcherFixture(total = 1, initial = context, options = {}, launches = [launch]) {
  const rt = runtime(), requests = [], prepares = [], timers = new Map(), listeners = new Map(); let scene = initial, hold = false, queued = [], timerId = 0, fail = false;
  const ui = load('src/components/map/panels/ProjectSimulationLauncher.tsx', {
    react: rt.react, 'react/jsx-runtime': { jsx, jsxs: jsx }, 'lucide-react': proxy, '@/components/ui/button': proxy, '@/components/admin/threed/models/ModelFieldHelp': proxy,
    'next/link': { default: 'Link' }, '@/components/admin/threed/models/ModelFieldHelp': proxy,
    './ProjectSimulationControls': { ProjectSimulationControls: 'ProjectSimulationControls' },
    '@/components/ui/toast': { useToast: () => ({ showToast: () => {}, ToastComponent: null }) },
    '@/libraries/services/threed/animations/runtime-availability': { subscribeCharacterAnimationAvailability: () => () => {}, getCharacterAnimationAvailability: () => new Set(['custom_foot']) },
  }, { fetch: async (url, fetchOptions) => { requests.push(url); if (hold) await new Promise(resolve => queued.push(resolve)); return { ok: !fail, json: async () => fail ? {success: false, error: 'Read unavailable'} : url.includes('&id=')
    ? { success: true, data: launches.find(item => item.simulation.id === Number(new URL(url, 'http://fixture').searchParams.get('id'))) } : { success: true, data: total ? [{ id: 26, name: simulation.name }] : [], pagination: { total } } }; },
    setTimeout: fn => { timers.set(++timerId, fn); return timerId; }, clearTimeout: id => timers.delete(id),
    window: { addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: type => listeners.delete(type) },
  });
  rt.mount(() => ui.ProjectSimulationLauncher({ context: scene, saveResults: false, obscured: false, subscribeSensors: () => () => {}, ...options, onPrepare: next => {
    prepares.push(next); const chosen = participants.simulationLaunchParticipants(next, scene);
    scene = { ...scene, controlledCharacterId: chosen.characterId, target: chosen.target };
  } }));
  assert.equal(rt.tree.type, 'SceneOverlay');
  assert.equal(rt.tree.props.label, 'Simulations');
  const find = predicate => nodes(rt.tree).find(predicate);
  return { rt, requests, prepares, timers, find, toggle(projectId) { listeners.get('threed:simulation-panel')?.({ detail: { projectId } }); rt.render(); }, hold(value) { hold = value; }, release() { queued.splice(0).forEach(fn => fn()); },
    available(value) { total = value; }, fail(value) { fail = value; },
    button: () => find(node => node.type === 'Button' && Object.hasOwn(node.props, 'aria-busy')), scene(next) { scene = next; rt.render(); } };
}
function scenarioGuideFixture() {
  const rt = runtime(), starts = [], selected = [], guides = [], closed = [], goalActions = [];
  const goalTools = {
    editingDisabled: false,
    onOpenGroup: id => goalActions.push(['open-group', id]),
    onOpenSensor: (marker, sensor, group) => goalActions.push(['open-sensor', marker.id, sensor, group]),
    onWatchGroup: id => goalActions.push(['watch-group', id]),
  };
  let selection = null, guide = {kind: 'soccer', environmentId: '', groupId: '', farmbotId: ''};
  const props = () => nodes(panelRt.tree).find(node => node.type === 'ScenarioGuidance').props;
  let goalSensors = [];
  const ui = load('src/components/map/panels/ScenarioGuidance.tsx', {
    react: rt.react, 'react/jsx-runtime': {jsx, jsxs: jsx}, 'lucide-react': proxy, 'next/link': {default: 'Link'}, '@/components/ui/button': proxy, '@/components/admin/threed/models/ModelFieldHelp': proxy,
    '@/components/threed/physics/SensorGroupsWorkspace': {useSensorGroups: () => ({groups: [{id: 'goals', name: 'Goals'}]})},
    '@/components/map/useFarmBotLiveState': {useFarmBotLiveState: () => ({})},
    '@/libraries/services/threed/physics/soccer-goal-target': {readSoccerGoalSensors: (type, metadata) => type === 'models' ? metadata?.testSensors ?? [] : []},
  }, { fetch: async url => {
    const query = new URL(url, 'http://fixture').searchParams;
    assert.equal(query.get('projectId'), '16');
    const id = Number(query.get('scenarioId'));
    return { ok: true, json: async () => ({ success: true, data: [{ id, goalAssignments: [{
      simulationId: 26, simulationName: simulation.name, actorMarkerId: 'kate',
      observations: [{ id: 'goals', kind: 'sensor-group', sensorGroupId: 'goals', sensors: goalSensors }],
    }] }] }) };
  } });
  const panelRt = runtime();
  let copy;
  const panel = load('src/components/map/panels/ProjectScenariosPanel.tsx', {
    react: panelRt.react, 'react/jsx-runtime': {jsx, jsxs: jsx}, 'lucide-react': proxy, '@/components/ui/button': proxy, '@/components/admin/threed/models/ModelFieldHelp': proxy,
    '@/components/admin/threed/DuplicateSavedObject': proxy, './ScenarioGuidance': {ScenarioGuidance: 'ScenarioGuidance'}, './ProjectScenarioLoadDialog': {ProjectScenarioLoadDialog: 'ProjectScenarioLoadDialog'},
  }, { fetch: async url => {
    assert.equal(url, '/api/threed/scenarios?id=' + copy.id);
    return { ok: true, json: async () => ({ success: true, data: copy }) };
  } });
  panelRt.mount(() => panel.ProjectScenariosPanel({isOpen: true, projectId: '16', markers, selected: selection, guide, goalTools, startedScenarioName: null,
    onSelectedChange: next => { selection = next; selected.push(next); }, onGuideChange: next => {guide = next; guides.push(next);},
    onClose: () => closed.push(true), onStartScenario: next => starts.push(next)}));
  assert.equal(panelRt.tree.type, 'SceneOverlay');
  assert.equal(panelRt.tree.props.label, 'Scenarios');
  assert.equal(panelRt.tree.props.close.props['aria-label'], 'Close Scenarios');
  const dialogRt = runtime();
  const chooser = load('src/components/map/panels/ProjectScenarioLoadDialog.tsx', {
    react: dialogRt.react, 'react/jsx-runtime': { jsx, jsxs: jsx }, 'lucide-react': proxy, 'next/link': {default: 'Link'},
    '@/components/ui/button': proxy, '@/components/ui/input': proxy, '@/components/ui/dialog': proxy
  }, { setTimeout: () => 1, clearTimeout: () => {} });
  dialogRt.mount(() => chooser.ProjectScenarioLoadDialog(nodes(panelRt.tree).find(node => node.type === 'ProjectScenarioLoadDialog').props));
  rt.mount(() => ui.ScenarioGuidance(props()));
  const render = () => { panelRt.render(); rt.render(); dialogRt.render(); };
  const panelStart = nodes(panelRt.tree).find(node => node.type === 'ScenarioGuidance').props.onStartScenario;
  panelStart({ projectId: 16, name: 'Preview plan' });
  assert.equal(closed.length, 0, 'Opening a Scenario preserves its panel');
  starts.length = 0;
  const find = predicate => nodes(rt.tree).find(predicate);
  return {rt, panelRt, dialogRt, starts, selected, guides, closed, goalActions, find, props, render,
    select(next) {nodes(panelRt.tree).find(node => node.type === 'ProjectScenarioLoadDialog').props.onLoad(next); render();},
    async openCopy(next) {
      copy = next;
      await props().duplicateAction.props.onOpenCopy(copy.id);
      render();
    },
    goals(value) { goalSensors = value; },
    sensors(value) {markers[2].metadata = {source: 'project-marker', testSensors: value}; rt.render();} };
}
async function verifyUnsavedScenario() {
  const rt = runtime();
  const launched = [], reports = [], requests = [], writes = [];
  const slot = { projectId: 21, scenarioId: null, element: {} };
  const catalog = [
    { id: 7, name: 'Farmer Boy Run + Kick', targetMarkerId: 'ball-a', targetName: 'Soccer Ball: Generic 1k' },
    { id: 8, name: 'Farmer Girl Run + Kick', targetMarkerId: 'ball-b', targetName: 'Second ball' }
  ];
  const mocks = {
    selectedSlot: slot,
    react: rt.react, 'react/jsx-runtime': {jsx, jsxs: jsx}, 'lucide-react': proxy,
    '@/components/ui/button': proxy, 'next/link': { default: 'Link' },
    '@/libraries/services/threed/simulations/simulation-result-journal': { simulationResultJournal: {
      list: () => reports, subscribe: () => () => {}
    } }
  };
  const ui = load('src/components/map/panels/ProjectScenarioRuns.tsx', mocks, {
    fetch: async (url, options) => {
      const parsed = new URL(url, 'http://fixture');
      requests.push(parsed.pathname);
      if (parsed.pathname === '/api/project/scenario-runs') {
        const body = JSON.parse(options.body);
        if (options.method === 'PATCH') assert.equal(body.status, 'completed');
        else { assert.equal(body.scenarioId, null); assert.deepEqual(body.simulationIds, [8, 7, 7]); assert.equal(body.kickHandoff, 'contact'); }
        return {ok: true, json: async () => ({resultRunIds: ['draft-1', 'draft-2', 'draft-3']})};
      }
      if (parsed.pathname === '/api/threed/scenarios' && options.method === 'POST') {
        writes.push(JSON.parse(options.body));
        return { ok: true, json: async () => ({ success: true, data: { id: 91 } }) };
      }
      assert.equal(options?.method ?? 'GET', 'GET', 'Draft setup and playback never write a Scenario');
      assert.equal(parsed.searchParams.get('projectId'), '21');
      if (parsed.pathname === '/api/project/simulation-sequences') {
        return { ok: true, json: async () => ({ success: true, data: [] }) };
      }
      assert.equal(parsed.pathname, '/api/project/simulations');
      assert.equal(parsed.searchParams.get('includeTargets'), '1');
      return { ok: true, json: async () => ({ success: true, data: catalog.map(row => ({ ...row, threedId: 1 })), pagination: { total: catalog.length } }) };
    }
  });
  const controller = { current: null };
  rt.mount(() => ui.ProjectScenarioRuns({
    projectId: 21, visible: false, disabled: false, refresh: 0, saveResults: true, controller,
    onActiveChange: () => {}, onStop: () => controller.current.abort(),
    runSimulation: async (id, signal, targetMarkerId, resultRunId, handoff) => {
      assert(!signal.aborted);
      assert.equal(handoff, 'contact', 'A single Simulation in a Scenario receives the override');
      launched.push([id, targetMarkerId]);
      const runId = resultRunId;
      assert.equal(runId, 'draft-' + launched.length);
      reports.push({ start: {runId}, status: 'saved', resultId: 100 + launched.length });
      return { name: catalog.find(member => member.id === id).name, state: {runId, simulationId: id, phase: 'completed'} };
    }
  }));
  await rt.flush();
  const byLabel = label => nodes(rt.tree).find(node => node.props?.['aria-label'] === label);
  const run = () => byLabel('Run Scenario: Unsaved Scenario');
  const add = id => {
    byLabel('Add Simulation to sequence').props.onChange({target: {value: String(id)}});
    rt.render();
  };
  const click = label => { byLabel(label).props.onClick(); rt.render(); };
  assert(run().props.disabled, 'An empty draft cannot run');
  add(7); add(8); add(7); add(7);
  click('Move step 2 up');
  click('Remove step 4');
  const handoff = () => nodes(rt.tree).find(node => node.type === 'select'
    && nodes(node.props.children).some(option => option.type === 'option' && option.props.children === 'At Target Contact'));
  handoff().props.onChange({ target: { value: 'contact' } });
  rt.render();
  assert.equal(launched.length, 0, 'Building or editing a draft never starts playback');
  mocks.selectedSlot = null; await rt.flush();
  mocks.selectedSlot = { ...slot, scenarioId: 50 }; await rt.flush();
  mocks.selectedSlot = slot; await rt.flush();
  assert.equal(handoff().props.value, 'contact', 'Draft Target Handoff survives changing the selected Scenario');
  assert.equal(run().props.disabled, false);
  run().props.onClick(); run().props.onClick();
  await rt.flush();
  assert.deepEqual(launched, [[8, 'ball-b'], [7, 'ball-a'], [7, 'ball-a']],
    'One click runs the edited draft in order with each saved target, including repeated Simulations');
  const links = nodes(byLabel('Unsaved Scenario sequence')).filter(node => node.type === 'Link');
  assert.deepEqual(links.map(link => link.props.href), [1, 2, 3].map(i => '/admin/threed/simulation-results/draft-' + i));
  assert(requests.includes('/api/project/simulations'));
  assert.equal(writes.length, 0);
  slot.guide = { kind: 'soccer', environmentId: 'field', groupId: '' };
  byLabel('Scenario name').props.onChange({ target: { value: 'Practice' } });
  rt.render();
  const save = nodes(rt.tree).find(node => node.props?.children === 'Save Scenario');
  assert(!save.props.disabled);
  save.props.onClick(); save.props.onClick(); await rt.flush();
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].setup, { version: 1, kind: 'soccer', environmentMarkerId: 'field', sensorGroupId: null, simulationIds: [8, 7, 7], kickHandoff: 'contact' });
  assert.equal(writes[0].name, 'Practice');
  rt.cleanup();
  console.log('PASS: unsaved Scenario setup, editing, retained draft, exact participant targets, one-click execution and per-attempt Results with no saved Scenario.');
}

async function verifyScenarioReplay() {
  const rt = runtime(), launches = [], listeners = new Set(), entries = new Map(), active = [];
  const saved = { id: 77, name: 'Field sequence', simulationIds: [26, 24, 26],
    members: [26, 24, 26].map(id => ({id, name: 'Member ' + id, targetMarkerId: 'soccer-ball', targetName: 'Soccer Ball: Generic 1k'})) };
  const selectedSlot = { projectId: 16, scenarioId: 77, element: {} };
  const alternate = { id: 78, name: 'Second field sequence', simulationIds: [26, 24], members: [
    saved.members[0], { ...saved.members[1], targetMarkerId: 'second-ball' }
  ] };
  let rows = [saved, alternate], preflightFailure = false, disabledReason = null;
  const ui = load('src/components/map/panels/ProjectScenarioRuns.tsx', {
    selectedSlot,
    'lucide-react': proxy,
    react: rt.react, 'react/jsx-runtime': {jsx, jsxs: jsx}, '@/components/ui/button': proxy, 'next/link': {default: 'Link'},
    '@/libraries/services/threed/simulations/simulation-result-journal': { simulationResultJournal: {
      list: () => [...entries.values()], subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); }
    }}
  }, {fetch: async (url, options) => {
    if (url === '/api/project/scenario-runs') {
      const body = JSON.parse(options.body);
      return {ok: true, json: async () => ({resultRunIds: body.simulationIds?.map((_, i) => 'test-' + (launches.length + i + 1))})};
    }
    return {ok: true, json: async () => ({success: true, data: rows})};
  }});
  const controller = {current: null};
  rt.mount(() => ui.ProjectScenarioRuns({
    projectId: 16, visible: true, disabled: !!disabledReason, disabledReason, controller, refresh: 0, saveResults: true,
    onActiveChange: value => active.push(value), onStop: () => controller.current.abort(),
    runSimulation: async (id, signal, targetMarkerId, runId) => {
      assert.equal(targetMarkerId, 'soccer-ball');
      assert(!signal.aborted);
      if (preflightFailure) throw Error('Participant is missing');
      launches.push(id);
      assert.equal(runId, 'test-' + launches.length);
      const phase = launches.length === 2 ? 'failed' : 'completed';
      entries.set(runId, {start: {runId}, status: 'saving'});
      return {name: 'Member ' + id, state: {simulationId: id, phase, runId}};
    }
  }));
  await rt.flush();
  const play = () => nodes(rt.tree).find(node => node.type === 'Button' && node.props.children === 'Run Scenario: Field sequence').props.onClick();
  const card = () => nodes(rt.tree).find(node => node.props?.['aria-label'] === (selectedSlot.scenarioId === saved.id ? saved.name : alternate.name) + ' sequence');
  const text = value => Array.isArray(value) ? value.map(text).join('') : value && typeof value === 'object' ? text(value.props?.children) : value == null || typeof value === 'boolean' ? '' : String(value);
  const cardRows = () => nodes(card()).filter(node => node.type === 'li');
  assert.deepEqual(cardRows().map(text), ['Member 26', 'Member 24', 'Member 26']);
  assert.equal(text(card()).split('Target · Soccer Ball: Generic 1k').length - 1, 1);
  disabledReason = 'Finish placing an asset.'; await rt.flush();
  assert(text(card()).includes(disabledReason));
  disabledReason = null; await rt.flush();
  const acknowledge = (index, status = 'saved') => {
    Object.assign(entries.get('test-' + index), {status, resultId: 100 + index});
    [...listeners].forEach(fn => fn());
  };
  const launchButtons = nodes(rt.tree).filter(node => node.type === 'Button' && node.props['aria-label'] === 'Run Scenario: Field sequence');
  assert.equal(launchButtons.length, 2, 'Both panels offer the selected sequence');
  launchButtons[1].props.onClick(); play(); await rt.flush();
  assert.deepEqual(launches, [26], 'Duplicate clicks and a pending save must not dispatch another member');
  assert.equal(cardRows()[0].props['aria-current'], 'step');
  assert(text(cardRows()[0]).includes('Saving Result'));
  acknowledge(1); await rt.flush(); assert.deepEqual(launches, [26, 24]);
  assert.equal(cardRows()[1].props['aria-current'], 'step');
  acknowledge(2); await rt.flush(); assert.deepEqual(launches, [26, 24, 26], 'A saved action failure is reported before the next member');
  acknowledge(3); await rt.flush();
  assert.deepEqual(active, [true, false]);
  assert.deepEqual(nodes(card()).filter(node => node.type === 'Link').map(node => node.props.href),
    [1, 2, 3].map(idx => '/admin/threed/simulation-results/test-' + idx), 'Selected Scenario links each exact Result in saved order, including repeated members');
  assert(text(cardRows()[1]).includes('failed'));
  assert.equal(nodes(nodes(rt.tree).find(node => node.props?.['aria-label'] === 'Scenario results')).filter(node => node.type === 'Link').length, 3);
  assert(nodes(rt.tree).some(node => node.props?.role === 'status' && node.props.children.includes('2 of 3')));
  selectedSlot.scenarioId = alternate.id; await rt.flush();
  assert.equal(nodes(card()).filter(node => node.type === 'Link').length, 0, 'Switching Scenarios does not attach another sequence’s results');
  assert.equal(cardRows().filter(row => text(row).includes('Target · Soccer Ball: Generic 1k')).length, 2, 'Distinct target markers with the same name are shown per member');
  rows = [{ ...saved, simulationIds:[24, 26, 26], members:[saved.members[1], saved.members[0], saved.members[2]] }, alternate];
  selectedSlot.scenarioId = saved.id; await rt.flush();
  assert.equal(nodes(card()).filter(node => node.type === 'Link').length, 0, 'A saved reorder under the same Scenario cannot inherit stale member outcomes');
  selectedSlot.scenarioId = alternate.id; await rt.flush();
  rows = [{ ...saved, members: saved.members.map(member => ({ ...member, targetMarkerId: 'another-ball-with-same-name' })) }, alternate];
  selectedSlot.scenarioId = saved.id; await rt.flush();
  assert.equal(nodes(card()).filter(node => node.type === 'Link').length, 0, 'The same sequence with new target markers cannot inherit stale outcomes, even when target labels match');
  rows = [saved, { ...alternate, members:[alternate.members[0], { ...alternate.members[1], targetMarkerId:null, targetName:null }] }];
  selectedSlot.scenarioId = alternate.id; await rt.flush();
  assert(text(cardRows()[1]).includes('Target unavailable'));
  assert(nodes(card()).find(node => node.type === 'Button').props.disabled, 'Unresolved member target disables replay');
  selectedSlot.scenarioId = saved.id; await rt.flush();
  play(); await rt.flush(); acknowledge(4, 'error'); await rt.flush();
  assert.equal(launches.length, 4, 'A save failure stops the sequence');
  assert(text(cardRows()[0]).includes('completed Result not saved'), 'Terminal outcome survives a Result save failure');
  assert(text(cardRows()[1]).includes('Not run'));
  play(); await rt.flush();
  nodes(rt.tree).find(node => node.type === 'Button' && node.props.children === 'Stop Scenario').props.onClick();
  await rt.flush();
  assert(text(cardRows()[0]).includes('Save unconfirmed'));
  acknowledge(5); await rt.flush();
  assert.equal(launches.length, 5, 'Stopping a sequence prevents later dispatch after save');
  assert(text(cardRows()[0]).includes('Result #105'), 'A later save acknowledgement updates the stopped attempt');
  preflightFailure = true;
  play(); await rt.flush();
  assert(text(cardRows()[0]).includes('Stopped') && text(cardRows()[1]).includes('Not run'), 'Attempted member is distinguished from remaining members after preflight failure');
  selectedSlot.scenarioId = 100; await rt.flush();
  assert(nodes(rt.tree).some(node => node.props?.children === 'No Simulations in this Scenario.'));
  const names = ['Farmer Boy', 'Farmer Girl', 'Farmer Joey', 'Farmer Kate', 'Gardener Marty', 'Scare Crow'];
  const six = names.map((name, index) => ({ id: index + 7, name: name + ' Run + Kick', targetMarkerId: 'soccer-ball', targetName: 'Soccer Ball: Generic 1k' }));
  rows = [{ ...saved, simulationIds: six.map(member => member.id), members: six }];
  preflightFailure = false;
  selectedSlot.scenarioId = saved.id;
  await rt.flush();
  assert.deepEqual(cardRows().map(text), six.map(member => member.name));
  for (const runFrom of ['selected Scenario', 'Simulations shortcut']) {
    const before = launches.length;
    if (runFrom === 'selected Scenario') nodes(card()).find(node => node.type === 'Button').props.onClick();
    else play();
    for (let step = 1; step <= six.length; step++) {
      await rt.flush();
      assert.equal(launches.length, before + step);
      acknowledge(before + step);
    }
    await rt.flush();
    assert.deepEqual(launches.slice(before), rows[0].simulationIds, runFrom);
    assert.equal(nodes(card()).filter(node => node.type === 'Link').length, six.length);
    assert(text(card()).includes('6 of 6 Simulations completed successfully.'));
  }
  assert.equal(listeners.size, 0);
  rt.cleanup();

  const launcher = launcherFixture();
  await launcher.rt.flush();
  const startMember = (target = 'ball') => launcher.find(node => node.type?.name === 'ProjectScenarioRuns').props.runSimulation(26, new AbortController().signal, target);
  await assert.rejects(startMember('a-different-ball'), /target changed/);
  assert.equal(launcher.prepares.length, 0, 'A retargeted definition must not dispatch to the new ball halfway through a Scenario');
  await launcher.rt.flush();
  const first = startMember(); await launcher.rt.flush();
  const old = launcher.find(node => node.type === 'ProjectSimulationControls').props.launch;
  assert.equal(old.request, 1);
  old.onStatus(false, {simulationId: 26, phase: 'completed', runId: 'first'});
  assert.equal((await first).state.runId, 'first');
  await launcher.rt.flush();
  const second = startMember(); await launcher.rt.flush();
  old.onStatus(false, {simulationId: 26, phase: 'completed', runId: 'first'});
  const next = launcher.find(node => node.type === 'ProjectSimulationControls').props.launch;
  next.onStatus(false, {simulationId: 26, phase: 'completed', runId: 'second'});
  assert.equal((await second).state.runId, 'second', 'Late terminal events from an earlier member cannot advance replay');
  launcher.rt.cleanup();
  console.log('PASS: one-click replay respects ordered members, saved outcomes, duplicate clicks, cancellation, and exact result identity.');
}
(async () => {
  await verifyUnsavedScenario();
  await verifyScenarioReplay();
  fixture(); let result = await read(); assert.equal(result.body.data.length, 1); assert.equal(result.body.data[0].id, 26);
  assert.deepEqual(Object.keys(result.body.data[0]).sort(), ['id', 'name']);
  result = await read('&id=26'); assert.equal(result.status, 200); assert.equal(result.body.data.simulation.id, 26);
  assert(!JSON.stringify(result.body).includes('never-public')); assert(!JSON.stringify(result.body).includes('owner'));
  assert(!JSON.stringify(result.body).includes('private_other')); assert(!JSON.stringify(result.body).includes('unassigned_foot'));
  assert.equal((await read('&id=99')).status, 404);
  records.project[0].isPublic = false; assert.equal((await read()).status, 404); viewer = 'stranger'; assert.equal((await read()).status, 404);
  viewer = 'owner'; assert.equal((await read('&id=26')).status, 200);
  for (const table of ['threedSimulations', 'projectThreed', 'threed']) { fixture(); records[table][0].isActive = false; assert.equal((await read('&id=26')).status, 404); }
  fixture(); records.projectThreedMarkers[0].threedId = 99; assert.equal((await read('&id=26')).status, 409);
  fixture(); records.projectAssets[0].isActive = false; assert.equal((await read('&id=26')).status, 409);
  fixture(); records.threedSimulations[0].definition = { ...definition, steps: [{ ...definition.steps[0], action: 'point' }] }; assert.equal((await read('&id=26')).status, 404);
  fixture(); assert.equal((await read('&offset=-1')).status, 400);
  fixture(); records.threedScenarios = []; assert.equal((await read('&id=26')).status, 200, 'No Scenario exists or is required');
  assert.equal((await read('&scenarioId=7')).status, 400); assert.equal((await read('&scenarioId=8')).status, 400);
  assert.equal((await read('&scenarioId=8&id=26')).status, 400); assert.equal((await read('&scenarioId=invalid')).status, 400);
  fixture();
  records.threedCharacters = [{ id: 9, modelId: 7, userId: 'owner' }];
  records.threedModels = [{ id: 7, userId: 'library', isActive: true, status: 'active', isPublic: true, isLibraryItem: true }];
  records.threedCharacterAnimationAssignments = [];
  records.threedModelAnimationAssignments = [{ modelId: 7, userId: 'library', actionKey: 'custom_foot', mode: 'assigned', animationId: null }];
  records.threedAnimationActionSlots.push({ actionKey: 'custom_foot', name: 'Right Foot Soccer', userId: 'library', isActive: true });
  records.threedAnimationActionSlots = records.threedAnimationActionSlots.filter(slot => slot.userId !== 'owner');
  for (viewer of ['owner', undefined]) {
    const shared = await read('&id=26');
    assert.equal(shared.status, 200);
    assert.equal(JSON.stringify(shared.body.data.kickMappings), JSON.stringify([{ action: 'custom_foot', points: ['right-foot'] }]));
  }
  records.threedModels[0].isPublic = false;
  assert.equal((await read('&id=26')).body.data.kickMappings.length, 0, 'A private foreign Model must not supply kick mappings');
  records.threedModels[0].isPublic = true;
  records.threedAnimationActionSlots.find(slot => slot.userId === 'library').isActive = false;
  assert.equal((await read('&id=26')).body.data.kickMappings.length, 0, 'An inactive inherited Action Slot must not launch a kick');
  console.log('PASS: actual Project launch API enforces public/owner access, active owned module bindings, no Scenario dependency, participant membership, supported Actions and minimal projection.');
  let ui = launcherFixture(); await ui.rt.flush(); assert.equal(ui.prepares.length, 0, 'Mount never starts'); assert.equal(ui.button().props.disabled, false);
  ui.find(node => node.props?.['aria-label'] === 'Close Simulations').props.onClick(); ui.rt.render();
  assert(ui.find(node => node.props?.['aria-label'] === 'Run Simulation').props.hidden);
  ui.toggle(999); assert(ui.find(node => node.props?.['aria-label'] === 'Run Simulation').props.hidden, 'Other Project event cannot reopen');
  ui.toggle(16); assert.equal(ui.find(node => node.props?.['aria-label'] === 'Run Simulation').props.hidden, false);
  ui.toggle(16); assert.equal(ui.find(node => node.props?.['aria-label'] === 'Run Simulation').props.hidden, false, 'Opening an open panel is idempotent');
  assert(ui.button().props.className.includes('bg-emerald-600'), 'Enabled Run uses the green action style');
  ui.button().props.onClick(); ui.button().props.onClick(); await ui.rt.flush(); assert.equal(ui.prepares.length, 1, 'One-click preparation locks duplicate clicks');
  let controls = ui.find(node => node.type === 'ProjectSimulationControls'); assert.equal(controls.props.launch.request, 1); assert.equal(controls.props.launch.saveResults, false);
  assert.equal(ui.timers.size, 0); controls.props.launch.onStatus(false, null); ui.rt.render(); ui.rt.cleanup();
  ui = launcherFixture(2); await ui.rt.flush(); assert.equal(ui.button().props.disabled, true, 'Multiple choices require explicit selection');
  assert.equal(ui.find(node => node.type?.name === 'ProjectScenarioRuns').props.disabled, false, 'A Scenario runs without an individual Simulation selection');
  assert.match(ui.find(node => node.type === 'ModelFieldHelp' && node.props.label === 'Run Simulation').props.children, /Multimedia commands/);
  assert(!ui.find(node => node.type === 'p' && String(node.props.children).includes('Multimedia commands')), 'Capabilities belong in Simulation help');
  ui.find(node => node.props?.['aria-label'] === 'Simulation').props.onChange({ target: { value: '26' } }); ui.rt.render(); ui.button().props.onClick(); await ui.rt.flush();
  controls = ui.find(node => node.type === 'ProjectSimulationControls'); controls.props.launch.onStatus(false, { phase: 'completed' }); ui.rt.render();
  ui.find(node => node.props?.['aria-label'] === 'Simulation').props.onChange({ target: { value: '' } }); ui.rt.render();
  assert(!ui.find(node => node.type === 'ProjectSimulationControls'), 'Changing selection removes the old controller without replay'); ui.rt.cleanup();
  ui = launcherFixture(); await ui.rt.flush(); ui.hold(true); ui.button().props.onClick(); ui.rt.render(); ui.button().props.onClick(); ui.release(); await ui.rt.flush();
  assert.equal(ui.prepares.length, 0, 'Stop rejects a delayed preparation reply'); ui.rt.cleanup();
  ui = launcherFixture(1, { ...context, settledCharacters: new Set() }); await ui.rt.flush(); ui.button().props.onClick(); await ui.rt.flush();
  controls = ui.find(node => node.type === 'ProjectSimulationControls'); assert.equal(controls.props.launch.request, 0, 'Lazy physics readiness blocks dispatch');
  ui.scene({ ...controls.props.context, settledCharacters: new Set(['kate']) }); await ui.rt.flush();
  assert.equal(ui.find(node => node.type === 'ProjectSimulationControls').props.launch.request, 1, 'The same click continues after physics is ready'); ui.rt.cleanup();
  ui = launcherFixture(1, { ...context, settledCharacters: new Set() }); await ui.rt.flush(); ui.button().props.onClick(); await ui.rt.flush();
  [...ui.timers.values()][0](); ui.rt.render(); assert.equal(ui.find(node => node.type === 'ProjectSimulationControls').props.launch.request, 0, 'Readiness timeout never runs Actions'); ui.rt.cleanup();
  ui = launcherFixture(); await ui.rt.flush(); ui.hold(true); ui.button().props.onClick(); ui.rt.cleanup(); ui.release(); await ui.rt.flush(); assert.equal(ui.prepares.length, 0, 'Unmount rejects late replies');
  ui = launcherFixture(); await ui.rt.flush(); ui.hold(true); ui.button().props.onClick(); ui.scene({ ...context, busy: true }); ui.release(); await ui.rt.flush();
  assert.equal(ui.prepares.length, 0, 'Placement started during the read prevents participant/control changes'); ui.rt.cleanup();
  const contactActors = ['kate', 'second', 'third'];
  const contactLaunches = contactActors.map((markerId, index) => ({ ...launch, simulation: { ...simulation, id: 26 + index,
    definition: { ...definition, steps: definition.steps.map(step => ({ ...step, actorMarkerId: markerId })) } } }));
  const contactContext = { ...context,
    markers: [...markers, ...contactActors.slice(1).map((id, i) => ({ ...markers[0], id, data: { ...markers[0].data, id: 30 + i } }))],
    settledCharacters: new Set(contactActors),
  };
  const bindings = [];
  ui = launcherFixture(3, contactContext, { onGroupPrepare: actors => bindings.push(actors) }, contactLaunches);
  await ui.rt.flush();
  const launchContactSequence = ui.find(node => node.type?.name === 'ProjectScenarioRuns').props.runContactSequence;
  const contactMembers = contactLaunches.map(item => ({ id: item.simulation.id, name: item.simulation.name, targetName: 'Ball', targetMarkerId: 'ball' }));
  const contactAbort = new AbortController();
  const released = [];
  const contactRuns = await launchContactSequence([contactMembers.slice(0, 2), contactMembers.slice(2)], contactAbort.signal, index => released.push(index));
  const settled = Promise.allSettled(contactRuns);
  await ui.rt.flush();
  const groupControls = () => nodes(ui.rt.tree).filter(node => node.type?.name === 'GroupSimulation');
  assert.deepEqual(released, [0]);
  assert.deepEqual(groupControls().map(item => item.props.enabled), [true, true, false]);
  assert.equal(ui.timers.size, 2, 'A queued group does not spend its readiness timeout');
  groupControls()[0].props.onTargetContact();
  groupControls()[0].props.onTargetContact();
  ui.rt.render();
  assert.deepEqual(released, [0], 'Duplicate contacts cannot release a group');
  groupControls()[1].props.onTargetContact();
  ui.rt.render();
  assert.deepEqual(released, [0, 1], 'The second group can start before either kick reports completion');
  assert(groupControls().every(item => item.props.enabled));
  contactAbort.abort();
  assert((await settled).every(item => item.status === 'rejected'));
  await ui.rt.flush();
  assert.equal(bindings.at(-1).length, 0, 'Stop releases all prepared participants');
  assert.equal(ui.timers.size, 0);
  assert.equal(await launchContactSequence([[contactMembers[0]], [contactMembers[0]]], new AbortController().signal, () => {}), null,
    'Repeated Characters use the ordinary ordered runner');
  ui.rt.cleanup();
  console.log('PASS: Target Contact starts the next group only after all prior contacts; duplicate contact, timeout and Stop stay scoped.');
  const textOf = value => Array.isArray(value) ? value.map(textOf).join(' ') : value && typeof value === 'object' ? textOf(value.props?.children) : value == null ? '' : String(value);
  const chosen = { id: 7, projectId: 16, threedId: 1, name: scenario.name, setup: { version: 1, kind: 'soccer', sensorGroupId: 'goals', environmentMarkerId: 'field' } };
  ui = launcherFixture(0, context, { saveResults: true }); await ui.rt.flush();
  assert.equal(ui.button().props.disabled, true); assert(textOf(ui.rt.tree).includes('No runnable Simulation is available in this Project.'));
  assert(!ui.requests[0].includes('scenarioId='), 'Opening a Scenario does not filter the Simulation list');
  assert(!ui.find(node => node.props?.['aria-label'] === 'Choose Scenario'), 'Scenario controls remain separate from Run Simulation');
  const prepare = ui.find(node => node.type === 'Link' && node.props.children === 'Prepare Simulation');
  const createLink = ui.find(node => node.type === 'Link' && node.props['aria-label'] === 'Create Simulation');
  assert.equal(prepare.props.href, '/admin/threed/simulations/new?projectId=16', 'Scene preparation opens the Admin editor directly');
  assert.equal(createLink.props.href, prepare.props.href, 'The Create icon shares the scoped Admin destination');
  assert.equal(ui.find(node => node.type === 'Link' && node.props.children === 'Review saved Simulations').props.href, '/admin/threed/simulations?projectId=16');
  assert(!nodes(ui.rt.tree).some(node => typeof node.props?.href === 'string' && node.props.href.startsWith('/dashboard/simulations')), 'Scene authoring links no longer open a Dashboard editor');
  const params = new URL(prepare.props.href, 'http://fixture').searchParams;
  assert.equal(params.get('projectId'), '16'); assert.equal(params.get('scenarioId'), null); assert.equal(params.get('recipe'), null);
  ui.available(1); ui.find(node => node.props?.['aria-label'] === 'Refresh Simulations').props.onClick(); await ui.rt.flush();
  assert.equal(ui.button().props.disabled, false, 'Refresh enables the sole eligible Simulation without reloading or running'); assert.equal(ui.prepares.length, 0);
  ui.available(0); ui.find(node => node.props?.['aria-label'] === 'Refresh Simulations').props.onClick(); await ui.rt.flush();
  assert.equal(ui.button().props.disabled, true, 'Refresh clears a removed or inactive selected definition'); ui.rt.cleanup();
  ui = launcherFixture(0); await ui.rt.flush(); assert(textOf(ui.rt.tree).includes('Project owner needs'));
  assert(!ui.find(node => node.type === 'Link')); assert(!ui.find(node => node.props?.['aria-label'] === 'Choose Scenario')); assert(ui.requests.every(url => url.startsWith('/api/project/simulations'))); ui.rt.cleanup();
  for (const [changes, message] of [[{busy: true}, 'Finish placing or editing'], [{ready: false}, 'Waiting for the Scene and physics']]) {
    ui = launcherFixture(1, {...context, ...changes}); await ui.rt.flush(); assert.equal(ui.button().props.disabled, true); assert(textOf(ui.rt.tree).includes(message)); ui.rt.cleanup();
  }
  ui = launcherFixture(); ui.fail(true); await ui.rt.flush(); assert.equal(ui.button().props.disabled, true); assert(textOf(ui.rt.tree).includes('Read unavailable'));
  ui.fail(false); ui.find(node => node.props?.['aria-label'] === 'Refresh Simulations').props.onClick(); await ui.rt.flush(); assert.equal(ui.button().props.disabled, false); ui.rt.cleanup();
  ui = launcherFixture(); await ui.rt.flush(); ui.button().props.onClick(); await ui.rt.flush();
  ui.find(node => node.type === 'ProjectSimulationControls').props.launch.onStatus(false, null, 'Result table is missing. Run db:push.'); ui.rt.render();
  assert(textOf(ui.rt.tree).includes('Result table is missing'), 'Preflight and result errors remain visible outside collapsed details'); ui.rt.cleanup();
  const guided = scenarioGuideFixture();
  const guideButton = label => guided.find(node => node.type === 'Button' && textOf(node).includes(label));
  const loadButton = () => guideButton('Open field guide');
  assert.equal(loadButton(), undefined);
  const newScenario = () => guided.find(node => node.type === 'Button' && textOf(node).includes('New Scenario'));
  newScenario().props.onClick(); guided.render();
  assert.equal(guided.find(node => node.type === 'ScenarioRunSlot').props.scenarioId, null);
  assert.equal(guided.selected.length, 0, 'A new Scenario does not replace or require a saved selection');
  assert(loadButton().props.disabled, 'The optional field guide has its own readiness checks');
  guideButton('New Sensor Group').props.onClick();
  assert.deepEqual(guided.goalActions.pop(), ['open-group', '']);
  guided.find(node => node.props?.['aria-label'] === 'Leave unsaved Scenario').props.onClick(); guided.render();
  guided.select({...chosen, threedName: 'Soccer'}); assert.equal(guided.starts.length, 0, 'Selecting fills guidance without starting or executing');
  assert.equal(guided.props().guide.environmentId, 'field'); assert.equal(guided.props().guide.groupId, 'goals');
  const disclosure = guided.find(node => node.type === 'details');
  assert(disclosure && !disclosure.props.open && textOf(disclosure).includes('Field and goal tracking'));
  const guideNodes = nodes(guided.rt.tree);
  const runSlotIndex = guideNodes.findIndex(node => node.type === 'ScenarioRunSlot');
  const editIndex = guideNodes.findIndex(node => node.props?.href === '/admin/threed/scenarios/7');
  assert(runSlotIndex >= 0 && editIndex > runSlotIndex && editIndex < guideNodes.indexOf(disclosure));
  assert(!nodes(disclosure).some(node => node.type === 'ScenarioRunSlot'), 'Optional guide checks cannot hide replay');
  assert.equal(loadButton().props.disabled, true); assert(textOf(disclosure).includes('remaining guide checks'));
  guideButton('Manage Group').props.onClick();
  guideButton('Add Goal Sensor to Field').props.onClick();
  guideButton('Watch Live Counts').props.onClick();
  assert.deepEqual(guided.goalActions, [
    ['open-group', 'goals'],
    ['open-sensor', 'field', '__new__', 'goals'],
    ['watch-group', 'goals'],
  ]);
  assert.equal(guided.starts.length, 0, 'Monitoring and editing goals does not start the guide or sequence');
  guided.sensors([{id: 'left', name: 'Left Goal', behavior: 'counter', detection: 'movable-ball', groupId: 'goals'}, {id: 'right', name: 'Right Goal', behavior: 'counter', detection: 'movable-ball', groupId: 'goals'}]);
  await guided.rt.flush();
  assert.match(textOf(guided.rt.tree), /2\s+ball-entry\s+counters\s+in\s+Goals/);
  guided.find(node => node.props?.['aria-label'] === 'Edit Left Goal on Field').props.onClick();
  assert.deepEqual(guided.goalActions.at(-1), ['open-sensor', 'field', 'left', undefined]);
  assert.equal(loadButton().props.disabled, true, 'Two counters in the group cannot substitute for two explicit selections');
  assert(guided.find(node => node.props?.href === '/admin/threed/simulations/26'), 'Missing assignment links to the member Simulation');
  guided.goals([{ ownerMarkerId: 55, id: 'left' }, { ownerMarkerId: 55, id: 'right' }]);
  guided.find(node => node.type === 'Button' && node.props.children === 'Refresh assignments').props.onClick();
  await guided.rt.flush();
  assert.equal(loadButton().props.disabled, false); loadButton().props.onClick(); assert.equal(guided.starts.length, 1);
  assert.equal(guided.starts[0].scenarioId, 7); assert.equal(guided.starts[0].environmentMarkerId, 'field'); assert.equal(guided.starts[0].groupId, 'goals');
  guided.props().onChooseTemplate(); guided.render();
  assert(nodes(guided.dialogRt.tree).some(node => node.type === 'Dialog' && node.props.open));
  const draftCard = nodes(guided.dialogRt.tree).find(node => node.type === 'button' && textOf(node).includes('New Scenario'));
  draftCard.props.onClick(); guided.render();
  assert(guided.props().editingDraft);
  assert(!nodes(guided.dialogRt.tree).find(node => node.type === 'Dialog').props.open);
  guided.props().onGuideChange({ kind: 'soccer', environmentId: 'field', groupId: 'goals', farmbotId: '' });
  guided.render(); assert.equal(loadButton().props.disabled, false);
  loadButton().props.onClick();
  assert.equal(guided.starts.at(-1).scenarioId, undefined);
  assert.equal(guided.starts.at(-1).projectId, 16);
  assert.equal(guided.starts.at(-1).groupId, 'goals');
  guided.props().onClearLoaded(); guided.render();
  assert.equal(guided.find(node => node.type === 'ScenarioRunSlot').props.scenarioId, chosen.id, 'Leaving a draft restores the saved selection');
  assert.equal(guided.props().duplicateAction.props.sourceId, chosen.id, 'The saved Scenario header exposes duplication independently of the runner.');
  assert(guided.find(node => node.props?.kind === 'scenario' && node.props?.sourceId === chosen.id));
  await assert.rejects(guided.openCopy({ ...chosen, id: 81, projectId: 19 }), /could not load/i);
  await guided.openCopy({ ...chosen, id: 81, name: 'Soccer copy', threedName: 'Soccer' });
  assert.equal(guided.find(node => node.type === 'ScenarioRunSlot').props.scenarioId, 81);
  assert.equal(guided.selected.at(-1).name, 'Soccer copy');

  guided.rt.cleanup(); guided.panelRt.cleanup(); guided.dialogRt.cleanup(); delete markers[2].metadata;
  console.log('PASS: actual Scenario selection fills exact setup without running; guidance explains blocked loading and enables only complete checks.');
  console.log('PASS: separate optional field guide and Run Simulation controls, unfiltered Simulation choices, empty/error/placement feedback and refresh without auto-execution. Scenario schema/runtime dependencies are removed.');
  console.log('PASS: actual launch UI selects a sole Simulation, requires multiple-choice selection, prepares exact participants once, waits for readiness, stops late replies and never auto-runs on mount.');
})().catch(error => { console.error(error); process.exitCode = 1; });
