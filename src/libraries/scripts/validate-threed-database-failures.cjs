// Offline execution of the real connection module and map GET with controlled doubles.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '../../..');
const code = (file) => ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
let created = 0, attached = 0;
const sharedGlobal = {};
class Pool {
  constructor() { created++; }
  on(event, handler) { assert.equal(event, 'error'); this.handler = handler; }
}
function evaluatePool(mode) {
  const exports = {};
  vm.runInNewContext(code('src/libraries/db/client.ts'), {
    exports, globalThis: sharedGlobal, process: { env: { NODE_ENV: mode } }, console,
    require(name) {
      if (name === 'pg') return { Pool };
      if (name === '@vercel/functions') return { attachDatabasePool: () => attached++ };
      if (name === 'drizzle-orm/node-postgres') return { drizzle: (pool) => pool };
      if (name === '@/libraries/schema') return {};
      throw new Error(`Unexpected import ${name}`);
    },
  });
  return exports.db;
}
assert.equal(evaluatePool('development'), evaluatePool('development'));
assert.equal(created, 1);
assert.equal(attached, 1);
assert.notEqual(evaluatePool('production'), sharedGlobal.threeDDatabasePool);
assert.equal(attached, 2);
const schema = new Proxy({}, { get: (_, table) => new Proxy({}, { get: (_, column) => `${table}.${String(column)}` }) });
const orm = { getTableColumns: () => ({}), sql: () => ({}) };
for (const name of ['eq', 'and', 'or', 'asc', 'desc', 'inArray']) orm[name] = (...args) => args;
let queue = [];
const db = { select() {
  const chain = {};
  for (const method of ['from', 'where', 'innerJoin', 'orderBy', 'limit']) chain[method] = () => chain;
  chain.then = (resolve, reject) => {
    assert.ok(queue.length, 'Unexpected query');
    const next = queue.shift();
    return (next instanceof Error ? Promise.reject(next) : Promise.resolve(next)).then(resolve, reject);
  };
  return chain;
} };
const readRetry = {};
vm.runInNewContext(code('src/libraries/db/read-retry.ts'), { exports: readRetry });
const scenePolicy = {};
vm.runInNewContext(code('src/libraries/services/project/scene-read-policy.ts'), { exports: scenePolicy });
const api = {};
const sceneUnits = {}, measurementUnits = {};
vm.runInNewContext(code('src/libraries/services/threed/scene-units.ts'), { exports: sceneUnits });
vm.runInNewContext(code('src/libraries/services/project/measurement-units.ts'), {
  exports: measurementUnits, require(name) { assert.equal(name, '../threed/scene-units'); return sceneUnits; },
});
vm.runInNewContext(code('src/app/api/map/threed/route.ts'), {
  exports: api, URL, console: { error() {} },
  require(name) {
    if (name === '@/libraries/services/project/measurement-units') return measurementUnits;
    if (name === '@/libraries/services/project/configuration') return { projectConfigurationStamp: () => ({ savedAt: null, measurementUnits: 'metric' }) };
    if (name === '@/libraries/services/threed/tasks/read-scope') return { readThreeDTasks: () => { throw new Error('Fixture supplies no Tasks'); } };
    if (name === '@/libraries/services/threed/terrains/terrain-core') return { parseProjectTerrainSurface: value => value ?? null };
    if (name === '@/libraries/services/threed/design/project-architecture') return { readProjectArchitecture: config => config?.threeDArchitecture };
    if (name === '@/libraries/services/project/scene-texture-resources') return { sceneTextureResources: async () => [] };
    if (name === '@/libraries/services/project/scene-character-animations') return { sceneCharacterAnimations: async () => new Map() };
    if (name === '@/libraries/services/project/scene-read-policy') return scenePolicy;
    if (name === '@/libraries/services/threed/models/model-material-override-core') return require('../services/threed/models/model-material-override-core.ts');
    if (name === '@/libraries/services/threed/models/read-model-categories') return { readModelCategories: async () => new Map() };
    if (name === '@/libraries/db/read-retry') return readRetry;
    if (name === '@/libraries/db/connection-diagnostics') return { databaseConnectionDiagnostic: () => ({}) };
    if (name === 'next/server') return { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } };
    if (name === '@/libraries/auth') return { auth: async () => ({ user: { id: 'owner' } }) };
    if (name === '@/libraries/db/client') return { db };
    if (name.startsWith('@/libraries/schema/')) return schema;
    if (name === '@/libraries/services/project/project-grants') return { hasProjectGrant: () => false };
    if (name === 'drizzle-orm') return orm;
    if (name.endsWith('/model-primary-file')) return { modelSelection: () => ({}) };
    if (name.endsWith('/project-view-state-core')) return { readProjectSetup:()=>undefined,readThreeDProjectViewStateFromConfig: () => null };
    if (name.endsWith('/model-snapshot-assets') || name.endsWith('/sanitize')) return {};
    throw new Error(`Unexpected import ${name}`);
  },
});
(async () => {
  const prefix = () => [[{ id: 5, userId: 'owner' }], [{ threedId: 1, name: 'Garden' }], [], [{ moduleId: 1, assetType: 'threed_plantings', assetId: 1 }]];
  queue = [...prefix(), Object.assign(new Error('Connection timed out'), { code: 'ETIMEDOUT' })];
  const failed = await api.GET({ url: 'http://localhost/api/map/threed?projectId=5' });
  assert.equal(failed.status, 500);
  assert.equal(failed.body.success, false);
  assert.equal(failed.body.data, undefined);
  assert.equal(queue.length, 0);
  const disconnect = () => new Error('Failed query', { cause: new Error('Connection terminated unexpectedly') });
  const emptyMapReads = () => [[], [], [], []]; // Plantings, markers, terrain placements, ThreeD Groups
  queue = [...prefix(), disconnect(), ...emptyMapReads()];
  const recovered = await api.GET({ url: 'http://localhost/api/map/threed?projectId=5' });
  assert.equal(recovered.status, 200);
  assert.equal(recovered.body.success, true);
  assert.equal(queue.length, 0);
  queue = [...prefix(), disconnect(), disconnect()];
  const persistent = await api.GET({ url: 'http://localhost/api/map/threed?projectId=5' });
  assert.equal(persistent.status, 500);
  assert.equal(persistent.body.data, undefined);
  assert.equal(queue.length, 0);
  queue = [...prefix(), Object.assign(new Error('Missing column'), { code: '42703' })];
  const schemaFailure = await api.GET({ url: 'http://localhost/api/map/threed?projectId=5' });
  assert.equal(schemaFailure.status, 500);
  assert.equal(queue.length, 0);
  queue = [...prefix(), ...emptyMapReads()];
  const empty = await api.GET({ url: 'http://localhost/api/map/threed?projectId=5' });
  assert.equal(empty.status, 200);
  assert.equal(empty.body.success, true);
  assert.equal(empty.body.data.plantings.length, 0);
  assert.equal(queue.length, 0);
  const modelsApi = {};
  vm.runInNewContext(code('src/app/api/threed/models/route.ts'), {
    exports: modelsApi, URL, console: { error() {} },
    require(name) {
      if (name.endsWith('/model-library-public')) {
        const exports = {};
        vm.runInNewContext(code('src/libraries/services/threed/models/model-library-public.ts'), {
          exports, require: module => module === 'drizzle-orm' ? orm : module.startsWith('@/libraries/schema/') ? schema : {},
        });
        return exports;
      }
      if (name === '@/libraries/db/read-retry') return readRetry;
      if (name === '@/libraries/auth/super-admin') return { activeSuperAdminScope: () => ({}) };
      if (name === '@/libraries/services/threed/models/model-material-override-core') return require('../services/threed/models/model-material-override-core.ts');
      if (name === '@/libraries/services/threed/models/read-model-categories') return { readModelCategories: async ids => {
        await db.select().from(schema.threedModelCategoryAssignments);
        return new Map(ids.map(id => [id, []]));
      } };
      if (name === '@/libraries/db/connection-diagnostics') return diagnostics;
      if (name === 'next/server') return { NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) } };
      if (name === '@/libraries/auth') return { auth: async () => ({ user: { id: 'owner' } }) };
      if (name === '@/libraries/db/client') return { db };
      if (name.startsWith('@/libraries/schema/')) return schema;
      if (name === '@/libraries/services/project/project-grants') return { hasProjectGrant: () => false };
    if (name === 'drizzle-orm') return orm;
      if (name.endsWith('/model-primary-file')) return { modelSelection: () => ({}) };
      if (name.endsWith('/model-list-query')) return { parseModelListQuery: () => ({limit:50,offset:0}), parseModelMissingFilters: () => ({}) };
      // Mutation-only imports are not used by GET.
      return {};
    },
  });
  const model = {id:61,userId:'owner',modelType:'fbx',modelName:'SM Bld Barn 03'};
  const modelRead = () => [[model], [], []]; // Model, files, categories
  const request = {url:'http://localhost/api/threed/models?id=61'};
  queue = [...modelRead(), disconnect(), ...modelRead(), [{modelId:61,targetKey:'mesh:0:material:0',channel:'baseColor',textureId:7}], []];
  const recoveredModel = await modelsApi.GET(request);
  assert.equal(recoveredModel.status,200);
  assert.equal(recoveredModel.body.data.materialAssignments[0].textureId,7);
  assert.equal(queue.length,0);
  queue = [...modelRead(), disconnect(), ...modelRead(), disconnect()];
  assert.equal((await modelsApi.GET(request)).status,500);
  assert.equal(queue.length,0);
  queue = [...modelRead(), Object.assign(new Error('Missing relation'), {code:'42P01'})];
  assert.equal((await modelsApi.GET(request)).status,500);
  assert.equal(queue.length,0);
  queue = [[]];
  assert.equal((await modelsApi.GET(request)).status,404);
  assert.equal(queue.length,0);
  console.log('PASS: Model material-assignment disconnect recovers once with textures intact; repeated disconnect, schema error and missing Model retain failure responses');
  console.log('PASS: one disconnected asset-read retry recovers, repeated disconnect/schema failure remains 500; development reloads reuse one attached pool; production creates its own; map read failure returns 500 while a valid empty result remains 200');
})().catch((error) => { console.error(error); process.exitCode = 1; });

const diagnostics = {};
vm.runInNewContext(code('src/libraries/db/connection-diagnostics.ts'), { exports: diagnostics, require: () => readRetry });
const wrapped = { message: 'SECRET', query: 'SECRET', cause: { code: 'ETIMEDOUT', errors: [
  { code: 'ETIMEDOUT', syscall: 'connect', address: '192.0.2.1', message: 'SECRET' },
  { code: 'ENETUNREACH', syscall: 'connect', address: '2001:db8::1' },
] } };
const summary = JSON.stringify(diagnostics.databaseConnectionDiagnostic(wrapped));
assert.ok(summary.includes('IPv4') && summary.includes('IPv6') && summary.includes('ENETUNREACH'));
assert.ok(!summary.includes('SECRET') && !summary.includes('192.0.2.1') && !summary.includes('2001:db8'));
const cycle = {}; cycle.cause = cycle;
assert.doesNotThrow(() => JSON.stringify(diagnostics.databaseConnectionDiagnostic(cycle)));

assert.equal(diagnostics.databaseConnectionDiagnostic({cause: new Error('Connection terminated unexpectedly')}).disconnected, true);
