const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const compile = source => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
function load(path, mocks) {
  const exports = {};
  vm.runInNewContext(compile(fs.readFileSync(path, 'utf8')), { exports, URL, URLSearchParams, console, require(name) { assert.ok(name in mocks, name); return mocks[name]; } });
  return exports;
}
const handoff = load('src/libraries/services/threed/physics/soccer-kick-handoff.ts', {});
const input = load('src/libraries/services/threed/scenarios/scenario-input.ts', { '../physics/soccer-kick-handoff': handoff });
const valid = { name: 'ThreeD Soccer', slug: 'threed-soccer', description: '', isActive: true };
assert.equal(input.scenarioFields(valid).description, null);
for (const bad of [{ ...valid, name: '' }, { ...valid, slug: '../soccer' }, { ...valid, isActive: 'yes' }]) assert.throws(() => input.scenarioFields(bad), input.ScenarioInputError);
const setup = { version: 1, kind: 'soccer', environmentMarkerId: 'models-51', sensorGroupId: 'group_1' };
assert.deepEqual(input.parseScenarioSetup(setup), setup);
assert.equal(input.parseScenarioSetup(null), null);
const sequence = { version: 1, kind: 'outline', environmentMarkerId: null, sensorGroupId: null, simulationIds: [8, 7, 8] };
assert.deepEqual(input.parseScenarioSetup(sequence).simulationIds, [8, 7, 8]);
assert.deepEqual(JSON.parse(JSON.stringify(input.scenarioGroups(sequence.simulationIds))), [[8], [7], [8]]);
assert.deepEqual(JSON.parse(JSON.stringify(input.scenarioGroups(sequence.simulationIds, [1]))), [[8, 7], [8]]);
assert.deepEqual(input.parseScenarioSetup({ ...sequence, parallelWithPrevious: [1] }).parallelWithPrevious, [1]);
for (const parallelWithPrevious of [[0], [3], [1, 1], [1, 2], ['1']]) {
  assert.throws(() => input.parseScenarioSetup({ ...sequence, parallelWithPrevious }), input.ScenarioInputError);
}
for (const ids of [[], [0], ['7'], Array(101).fill(7)]) {
  assert.throws(() => input.parseScenarioSetup({ ...sequence, simulationIds: ids }), input.ScenarioInputError);
}
assert.throws(() => input.parseScenarioSetup({ ...sequence, environmentMarkerId: 'models-1' }), input.ScenarioInputError);
for (const bad of [{ ...setup, version: 2 }, { ...setup, environmentMarkerId: '../wrong' }, { ...setup, kind: 'farming' }, { ...setup, sensorGroupId: 'bad/group' }]) assert.throws(() => input.parseScenarioSetup(bad), input.ScenarioInputError);
for (const query of ['limit=0', 'limit=101', 'offset=-1', 'sort=sql', 'direction=sideways', 'projectId=no', 'isActive=yes']) assert.throws(() => input.scenarioListQuery(new URLSearchParams(query)), input.ScenarioInputError);
const schema = Object.fromEntries(['threedScenarios', 'threedSimulations', 'project', 'projectThreed', 'projectAssets', 'projectThreedMarkers', 'threed'].map(name => [name, new Proxy({}, { get: (_, column) => `${name}.${column}` })]));
const orm = Object.fromEntries(['and', 'asc', 'desc', 'eq', 'ilike', 'inArray', 'or'].map(name => [name, (...args) => ({ name, args })]));
orm.sql = (strings, ...args) => ({ strings: [...strings], args });
let queue = [], queries = [], signedIn = true;
const db = {};
for (const method of ['select', 'insert', 'update', 'delete']) db[method] = (...args) => {
  const query = { method, args }; const chain = {};
  for (const step of ['from', 'innerJoin', 'where', 'orderBy', 'limit', 'offset', 'values', 'set', 'returning']) chain[step] = (...values) => { (query[step] ??= []).push(values); return chain; };
  chain.then = (resolve, reject) => { queries.push(query); assert.ok(queue.length, 'Expected mocked query response'); return Promise.resolve(queue.shift()).then(resolve, reject); };
  return chain;
};
const api = load('src/app/api/threed/scenarios/route.ts', {
  'next/server': { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } },
  '@/libraries/auth': { auth: async () => signedIn ? { user: { id: 'owner' } } : null },
  '@/libraries/db/client': { db }, '@/libraries/schema/project': schema, '@/libraries/schema/threed': schema,
  '@/libraries/services/threed/scenarios/scenario-input': input, 'drizzle-orm': orm,
  '@/libraries/services/threed/physics/sensor-group-core': { readSensorGroups: groups => groups },
  '@/libraries/services/threed/physics/sensor-legacy-compat': { IMPORTED_SENSOR_GROUP: { id: 'imported', name: 'Imported' } },
});
let accessible = null;
const readScope = load('src/app/api/project/simulations/read-scope.ts', {
  'drizzle-orm': orm,
  '@/libraries/schema/project': schema,
  '@/libraries/schema/threed': schema,
});
const targetPreviews = load('src/app/api/project/simulations/target-previews.ts', {
  'drizzle-orm': orm,
  '@/libraries/db/client': { db },
  '@/libraries/schema/project': schema,
  '@/libraries/schema/threed': schema,
  './read-scope': readScope,
});
const projectReadMocks = {
  '@/libraries/services/threed/physics/soccer-kick-handoff': handoff,
  'next/server': { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } },
  'drizzle-orm': orm,
  '@/libraries/auth': { auth: async () => signedIn ? { user: { id: 'owner' } } : null },
  '@/libraries/db/client': { db },
  '@/libraries/schema/project': schema,
  '@/libraries/schema/threed': schema,
  '@/libraries/services/project/read-access': { readableProject: async () => accessible },
  '../simulations/read-scope': readScope,
  '@/libraries/services/threed/scenarios/scenario-input': input,
};
const goalRequirements = load('src/libraries/services/threed/scenarios/scenario-goal-requirements.ts', {
  '../physics/sensor-counter-core': { sensorMemberKey: ({ ownerMarkerId, id }) => ownerMarkerId + ':' + id },
});
const sequenceList = load('src/app/api/project/simulation-sequences/route.ts', {
  ...projectReadMocks,
  '../simulations/target-previews': targetPreviews,
  '@/libraries/services/threed/simulations/simulation-input': { parseSimulationDefinition: value => value },
  '@/libraries/services/threed/scenarios/scenario-goal-requirements': goalRequirements,
});
const catalog = load('src/app/api/project/simulations/route.ts', {
  ...projectReadMocks,
  '@/libraries/services/project/scene-read-policy': load('src/libraries/services/project/scene-read-policy.ts', {}),
  '@/libraries/services/project/scene-character-animations': { sceneCharacterAnimations: async () => new Map() },
  './read-scope': readScope,
  './target-previews': targetPreviews,
  '@/libraries/services/threed/simulations/simulation-input': {
    simulationId: input.positiveId,
    SimulationInputError: input.ScenarioInputError,
  },
  '@/libraries/services/threed/simulations/multimedia-simulation': {},
  '@/libraries/services/threed/multimedia/scene-multimedia-read': { SceneMultimediaReadError: class extends Error {} },
  '@/libraries/services/threed/physics/sensor-group-core': { SensorGroupInputError: class extends Error {} },
  '@/libraries/services/threed/physics/sensor-legacy-compat': {},
  '@/libraries/services/threed/physics/action-collision-core': {},
  '@/libraries/services/threed/physics/soccer-goal-target': {},
  '@/libraries/services/threed/models/project-model-instance-core': {},
});
const request = (query = '') => ({ url: `http://localhost/api/threed/scenarios${query}`, json: async () => ({ ...valid, projectId: 15, threedId: 1, id: 9 }) });
async function run(method, query, responses) { queue = [...responses]; queries = []; const response = await api[method](request(query)); assert.equal(queue.length, 0); return response; }
(async () => {
  signedIn = false; for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) assert.equal((await run(method, '', [])).status, 401); signedIn = true;
  assert.equal((await run('GET', '?sort=invalid', [])).status, 400);
  assert.equal((await run('GET', '?id=invalid', [])).status, 400);
  assert.equal((await run('GET', '?id=9', [[]])).status, 404);
  const single = await run('GET', '?id=9', [[{ scenario: { id: 9, projectId: 15 }, projectName: 'Owned Project', threedName: 'Garden' }]]);
  assert.equal(single.body.data.id, 9); assert.equal(single.body.data.projectName, 'Owned Project');
  assert.equal(queries.length, 1); assert.equal(queries[0].limit[0][0], 1);
  assert.deepEqual(queries[0].where[0][0].args.map(condition => condition.args[0]), ['threedScenarios.id', 'threedScenarios.userId', 'project.userId', 'threed.userId']);
  assert.deepEqual(queries[0].where[0][0].args.map(condition => condition.args[1]), [9, 'owner', 'owner', 'owner']);
  const listed = await run('GET', '?projectId=15&search=Soccer&limit=25&offset=25&sort=project&direction=desc', [[{ total: '201' }], [{ scenario: { id: 9 }, projectName: 'Soccer', threedName: 'Garden' }]]);
  assert.equal(listed.body.pagination.total, 201); assert.equal(listed.body.data[0].id, 9); assert.equal(queries.length, 2);
  assert.deepEqual(queries[0].where, queries[1].where); assert.equal(queries[1].orderBy[0][0].name, 'desc'); assert.equal(queries[1].orderBy[0][1].args[0], 'threedScenarios.id');
  const where = queries[0].where[0][0]; assert.equal(where.args[0].args[0], 'threedScenarios.userId'); assert.equal(where.args[0].args[1], 'owner');
  await run('GET', '?projectId=15&isActive=true', [[{ total: '1' }], [{ scenario: { id: 9 }, projectName: 'Soccer', threedName: 'Garden' }]]);
  assert.equal(queries[0].where[0][0].args[2].args[0], 'threedScenarios.isActive');
  assert.equal(queries[0].where[0][0].args[2].args[1], true);
  assert.equal((await run('POST', '', [[]])).status, 404);
  const created = await run('POST', '', [[{ id: 1 }], [{ id: 9 }]]);
  assert.equal(created.status, 201); assert.equal(queries[1].values[0][0].userId, 'owner'); assert.equal(queries[1].values[0][0].setup, null);
  const configured = { ...valid, projectId: 15, threedId: 1, setup };
  const sequenceRequest = { json: async () => ({ ...configured, setup: sequence }) };
  queue = [[{ id: 1 }], [{ id: 7 }]]; queries = [];
  assert.equal((await api.POST(sequenceRequest)).status, 400, 'Reject missing, inactive or out-of-scope members.');
  assert.deepEqual(queries[1].where[0][0].args.map(condition => condition.args[0]),
    ['threedSimulations.userId', 'threedSimulations.projectId', 'threedSimulations.threedId', 'threedSimulations.isActive', 'threedSimulations.id']);
  queue = [[{ id: 1 }], [{ id: 7 }, { id: 8 }], [{ id: 9, setup: sequence }]]; queries = [];
  assert.equal((await api.POST(sequenceRequest)).status, 201);
  assert.deepEqual(queries.at(-1).values[0][0].setup.simulationIds, [8, 7, 8], 'Preserve order and intentional repeats.');
  const groupedSetup = { ...sequence, parallelWithPrevious: [1] };
  const copyRequest = { json: async () => ({ ...configured, name: 'Soccer copy', slug: 'soccer-copy', setup: groupedSetup }) };
  queue = [[{ id: 1 }], [{ id: 7 }, { id: 8 }], [{ id: 10, setup: groupedSetup }]]; queries = [];
  assert.equal((await api.POST(copyRequest)).status, 201);
  assert.deepEqual(queries.at(-1).values[0][0].setup, groupedSetup, 'Preserve simultaneous groups on copy.');
  assert.deepEqual(queries.map(query => query.method), ['select', 'select', 'insert']);

  const configuredRequest = { url: 'http://localhost/api/threed/scenarios', json: async () => configured };
  queue = [[{ id: 1 }], [], []]; queries = [];
  const rejectedModel = await api.POST(configuredRequest);
  assert.equal(rejectedModel.status, 400, 'Cross-Project or missing Model is rejected');
  queue = [[{ id: 1 }], [], [{ id: 1 }], [{ metadata: { physicsSensorGroups: [{ id: 'group_1', name: 'Goals' }] } }], [{ id: 9, setup }]]; queries = [];
  const savedSetup = await api.POST(configuredRequest);
  assert.equal(savedSetup.status, 201);
  assert.deepEqual(queries.at(-1).values[0][0].setup, setup);
  queue = [[{ id: 1 }], [], [{ id: 1 }], [{ metadata: { physicsSensorGroups: [] } }]]; queries = [];
  assert.equal((await api.POST(configuredRequest)).status, 400, 'Missing Project Sensor Group is rejected');
  assert.equal((await run('PATCH', '', [[]])).status, 404);
  const updated = await run('PATCH', '', [[{ id: 9 }]]); assert.equal(updated.status, 200);
  assert.equal(Object.hasOwn(queries[0].set[0][0], 'setup'), false, 'Outline-only PATCH preserves setup');
  assert.equal(queries[0].where[0][0].args[1].args[0], 'threedScenarios.userId');
  assert.equal((await run('DELETE', '?id=0', [])).status, 400);
  assert.equal((await run('DELETE', '?id=9', [[]])).status, 404);
  assert.equal((await run('DELETE', '?id=9', [[{ id: 9 }]])).status, 200);
  assert.equal(queries[0].where[0][0].args[1].args[1], 'owner');
  queries = []; queue = [];
  assert.equal((await sequenceList.GET(request('?projectId=bad'))).status, 400);
  assert.equal((await sequenceList.GET(request('?projectId=21'))).status, 404);
  assert.equal(queries.length, 0, 'Unavailable Projects do not reveal Sequence definitions');
  accessible = { userId: 'owner' };
  const summary = { id: 9, name: 'Field practice', threedId: 1, simulationIds: [8, 7, 8, 11, 12] };
  const second = { id: 10, name: 'Other field', threedId: 2, simulationIds: [12] };
  queue = [[summary, second], [
    { id: 7, threedId: 1, name: 'Second kick', targetMarkerId: 'missing-ball' },
    { id: 8, threedId: 1, name: 'First kick', targetMarkerId: 'ball' },
    { id: 12, threedId: 2, name: 'Other kick', targetMarkerId: 'ball' },
  ], [
    { id: 'ball', threedId: 1, name: 'Soccer Ball: Generic 1k' },
    { id: 'ball', threedId: 2, name: 'Other ball' },
  ]];
  const listedSequences = await sequenceList.GET(request('?projectId=21'));
  const data = JSON.parse(JSON.stringify(listedSequences.body.data));
  const kick = { id: 8, name: 'First kick', targetMarkerId: 'ball', targetName: 'Soccer Ball: Generic 1k' };
  assert.deepEqual(data[0].members, [
    kick,
    { id: 7, name: 'Second kick', targetMarkerId: null, targetName: null },
    kick,
    { id: 11, name: null, targetMarkerId: null, targetName: null },
    { id: 12, name: null, targetMarkerId: null, targetName: null },
  ]);
  assert.deepEqual(data[1].members, [{ id: 12, name: 'Other kick', targetMarkerId: 'ball', targetName: 'Other ball' }]);
  assert.deepEqual(Object.keys(data[0]).sort(), ['id', 'members', 'name', 'parallelWithPrevious', 'simulationIds']);
  assert.deepEqual(Object.keys(queries[1].args[0]).sort(), ['definition', 'id', 'name', 'targetMarkerId', 'threedId']);
  assert.match(queries[1].args[0].targetMarkerId.strings.join(''), /'steps'->0->>'targetMarkerId'/);
  assert.deepEqual(Object.keys(queries[2].args[0]).sort(), ['id', 'name', 'threedId']);
  assert.equal(queries[2].innerJoin[0][0], schema.projectAssets);
  assert.deepEqual(queries[1].where[0][0].args.slice(0, 3).map(rule => Array.from(rule.args)), [
    ['threedSimulations.projectId', 21], ['threedSimulations.userId', 'owner'], ['threedSimulations.isActive', true],
  ]);
  assert.deepEqual(queries[2].where[0][0].args.slice(0, 3).map(rule => Array.from(rule.args)), [
    ['projectThreedMarkers.projectId', 21], ['projectThreedMarkers.userId', 'owner'], ['projectThreedMarkers.isActive', true],
  ]);
  assert.deepEqual(queries[0].where[0][0].args.slice(0, 7).map(rule => Array.from(rule.args)), [
    ['threedScenarios.projectId', 21], ['threedScenarios.userId', 'owner'], ['threedScenarios.isActive', true],
    ['projectThreed.userId', 'owner'], ['projectThreed.isActive', true], ['threed.userId', 'owner'], ['threed.isActive', true],
  ]);
  const observations = [{ id: 'goals', kind: 'sensor-group', sensorGroupId: 'group_1',
    sensors: [{ ownerMarkerId: 31, id: 'home' }, { ownerMarkerId: 32, id: 'away' }] }];
  const targeted = { id: 8, threedId: 1, name: 'First kick', targetMarkerId: 'ball',
    definition: { steps: [{ action: 'kickBall', actorMarkerId: 'character' }], observations } };
  queue = [[{ ...summary, simulationIds: [8, 8] }], [targeted], [{ id: 'ball', threedId: 1, name: 'Ball' }]];
  queries = [];
  const inspected = await sequenceList.GET(request('?projectId=21&scenarioId=9'));
  const projected = JSON.parse(JSON.stringify(inspected.body.data[0]));
  assert.deepEqual(projected.goalAssignments, [{ simulationId: 8, simulationName: 'First kick', actorMarkerId: 'character', observations }]);
  assert(!Object.hasOwn(projected.members[0], 'definition'), 'Goal checks expose only needed observation references');
  assert(queries[0].where[0][0].args.some(predicate => predicate.name === 'eq' && predicate.args[0] === 'threedScenarios.id' && predicate.args[1] === 9));
  const checks = goalRequirements.checkScenarioGoalAssignments(projected.goalAssignments, 'group_1',
    observations[0].sensors.map(sensor => ({ ...sensor, groupId: 'group_1', name: sensor.id })));
  assert.equal(checks[0].complete, true);
  assert.equal(goalRequirements.checkScenarioGoalAssignments(projected.goalAssignments, 'different_group', [])[0].complete, false);
  const catalogRequest = request('?projectId=21&includeTargets=1&threedId=1&offset=25');
  queue = [[
    { id: 7, name: 'Missing target', threedId: 1, targetMarkerId: 'missing-ball' },
    { id: 8, name: 'Kick', threedId: 1, targetMarkerId: 'ball' },
  ], [{ id: 'ball', threedId: 1, name: 'Soccer Ball: Generic 1k' }], [{ total: 27 }]];
  queries = [];
  const page = await catalog.GET(catalogRequest);
  assert.equal(page.status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(page.body.data)), [
    { id: 7, name: 'Missing target', threedId: 1, targetName: null, targetMarkerId: null },
    { ...kick, name: 'Kick', threedId: 1 },
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(page.body.pagination)), { total: 27, limit: 25, offset: 25 });
  assert.equal(queries[0].offset[0][0], 25);
  assert.deepEqual(queries[0].where, queries[2].where);
  assert.deepEqual(Array.from(queries[0].where[0][0].args.at(-1).args), ['threedSimulations.threedId', 1]);
  accessible = null; queries = []; queue = [];
  assert.equal((await catalog.GET(catalogRequest)).status, 404);
  assert.equal(queries.length, 0);
  console.log('PASS: Scenario input bounds, setup parser, authorized list/count/sort, assignment-gated create, owner-scoped update/delete');
})().catch(error => { console.error(error); process.exitCode = 1; });
