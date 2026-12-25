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
const parser = load('src/libraries/services/threed/characters/character-list-query.ts', {});
const schema = Object.fromEntries(['threedCharacters', 'threedModels'].map(name => [name, new Proxy({}, { get: (_, column) => `${name}.${column}` })]));
schema.characterTypeEnum = { enumValues: ['animal', 'bird', 'insect', 'mythical', 'human', 'robot', 'decoration'] };
schema.characterStatusEnum = { enumValues: ['active', 'idle', 'sleeping', 'moving', 'hidden'] };
const orm = Object.fromEntries(['eq', 'and', 'asc', 'desc', 'inArray', 'or', 'exists'].map(name => [name, (...args) => ({ name, args })]));
orm.sql = (strings, ...args) => ({ strings: [...strings], args });
let queries = [], queue = [], signedIn = true;
const db = { select(selection) { const query = { selection }; const chain = {};
  for (const method of ['from', 'where', 'orderBy', 'limit', 'offset']) chain[method] = (...args) => { query[method] = args; return chain; };
  chain.then = (resolve, reject) => { queries.push(query); assert.ok(queue.length); return Promise.resolve(queue.shift()).then(resolve, reject); }; return chain;
} };
let written;
db.update = () => ({ set(value) { written = value; return { where() { return { returning: async () => { assert.ok(queue.length); return queue.shift(); } }; } }; } });
const modelSelection = () => ({ id: 'model.id', filePath: { sql: 'resolved_file_path' } });
const publicModels = load('src/libraries/services/threed/models/model-library-public.ts', {
  'drizzle-orm': orm, '@/libraries/schema/threed': schema,
  './model-fallback-core': { readModelFallbackShape: () => null },
  './model-source-core': { validModelSource: () => false },
});
const api = load('src/app/api/threed/characters/route.ts', {
  '@/libraries/services/threed/characters/character-library-query': load('src/libraries/services/threed/characters/character-library-query.ts', {
    'drizzle-orm': orm, '@/libraries/schema/threed': schema,
    '../models/model-primary-file': { modelSelection }, '../models/model-library-public': publicModels,
  }),
  '@/libraries/services/threed/models/model-library-public': publicModels,
  '@/libraries/services/threed/characters/character-list-query': parser,
  '@/libraries/services/threed/models/model-primary-file': { modelSelection },
  '@/libraries/services/threed/characters/character-library-access-core': load('src/libraries/services/threed/characters/character-library-access-core.ts', {}),
  'next/server': { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } },
  '@/libraries/auth': { auth: async () => signedIn ? { user: { id: 'owner' } } : null }, '@/libraries/db/client': { db }, '@/libraries/schema/threed': schema, 'drizzle-orm': orm, '@/libraries/db/sequence': {},
});
async function run(query, responses = []) { queries = []; queue = responses; const result = await api.GET({ url: `http://localhost/api/threed/characters?${query}` }); assert.equal(queue.length, 0); return result; }
(async () => {
  for (const query of ['limit=0', 'limit=201', 'offset=-1', 'sort=sql', 'direction=sideways', 'isActive=yes', 'type=wrong', 'status=wrong', `search=${'a'.repeat(201)}`]) assert.equal((await run(query)).status, 400);
  signedIn = false; assert.equal((await run('')).status, 401); signedIn = true;
  for (const id of ['0', '1x', '-1', '9007199254740992']) assert.equal((await run(`id=${id}`)).status, 400);
  const privateModel = await run('id=11', [[{ id: 11, userId: 'owner', modelId: 7 }], [{ id: 7, userId: 'other', isPublic: false, isLibraryItem: true }]]);
  assert.equal(privateModel.body.data.model, null, 'single Character read excludes an inaccessible linked Model');
  assert.equal(queries[0].where[0].args[1].args[1], 'owner');
  const ownedModel = await run('id=11', [[{ id: 11, userId: 'owner', modelId: 7 }], [{ id: 7, userId: 'owner' }]]);
  assert.equal(ownedModel.body.data.model.id, 7);
  async function patch(body, responses) { queries = []; queue = responses; written = undefined; const result = await api.PATCH({ url: 'http://localhost/api/threed/characters?id=11', json: async () => body }); assert.equal(queue.length, 0); return result; }
  const retained = await patch({ modelId: 7, name: 'Retained', activeStartHour: 0, animations: [], patrolWaypoints: [], teleportPositions: [] }, [[{ id: 11, modelId: 7 }], [{ id: 11, modelId: 7 }]]);
  assert.equal(retained.status, 200); assert.equal(queries.length, 1, 'unchanged relationship is retained without a replacement Model query');
  assert.equal(written.modelId, 7); assert.equal(written.activeStartHour, 0);
  const deniedReplacement = await patch({ modelId: 8 }, [[{ id: 11, modelId: 7 }], []]);
  assert.equal(deniedReplacement.status, 404); assert.equal(written, undefined);
  assert.equal(queries[1].where[0].args[1].args[1], 'owner', 'replacement remains owner-scoped');
  for (const size of [1, 50, 200]) {
    const rows = Array.from({ length: size }, (_, id) => ({ id, modelId: 7 }));
    const result = await run(`limit=${size}&offset=200&search=Rose&type=human&status=active&isActive=true&sort=name&direction=asc`, [[{ count: '452' }], rows, [{ id: 7, userId: 'owner' }]]);
    assert.equal(result.body.pagination.total, 452); assert.equal(queries.length, 3);
    assert.equal(queries[1].limit[0], size); assert.equal(queries[1].offset[0], 200);
    assert.deepEqual(queries[0].where, queries[1].where);
    const where = queries[0].where[0]; assert.equal(where.name, 'and');
    assert.equal(where.args[0].args[0], 'threedCharacters.userId'); assert.equal(where.args[0].args[1], 'owner');
    const search = where.args.at(-1); assert.ok(search.strings[0].startsWith('(')); assert.ok(search.strings.at(-1).endsWith(')'));
    assert.equal(queries[1].orderBy[1].args[0], 'threedCharacters.id');
    assert.equal(result.body.data[0].model.id, 7);
  }
  for (const sort of parser.CHARACTER_LIST_SORTS) for (const direction of ['asc', 'desc']) {
    await run(`sort=${sort}&direction=${direction}`, [[{ count: 0 }], []]);
    assert.equal(queries[1].orderBy[0].name, direction);
  }
  const base = { isActive: true, status: 'active', visible: true };
  const rows = [1, 2, 3].map(id => ({ ...base, id, userId: id === 2 ? 'other' : 'owner', modelId: id, isMovable: id === 2 }));
  const models = [
    { ...base, id: 1, userId: 'owner', usedByCharacters: true, filePath: '/one.fbx' },
    { ...base, id: 2, userId: 'other', isPublic: true, isLibraryItem: true, usedByCharacters: true, filePath: '/two.fbx', thumbnailUrl: '/two.png' },
    { ...base, id: 3, userId: 'other', isPublic: false, isLibraryItem: true, usedByCharacters: true, filePath: '/private.fbx' },
  ];
  const library = await run('scope=library', [[{ count: 2 }], rows.slice(0, 2), models.slice(0, 2)]);
  assert.equal(library.body.data[1].thumbnailUrl, '/two.png');
  for (const key of ['userId', 'metadata', 'model', 'filePath']) assert.equal(key in library.body.data[1], false);
  assert.equal(library.body.data.length, 2); assert.equal(library.body.data[0].libraryAccess.runtime, 'garden'); assert.equal(library.body.data[1].libraryAccess.runtime, 'ecctrl');
  const admin = await run('', [[{ count: 3 }], rows, models]); assert.equal(admin.body.data[2].model, null);
  assert.equal(queries[1].orderBy[0].name, 'desc'); assert.equal(queries[1].orderBy[0].args[0], 'threedCharacters.createdAt');
  // Exercise the real bulk-delete handler with a partial failure and off-page selection.
  const text = fs.readFileSync('src/components/admin/threed/characters/ThreeDCharactersCRUD.tsx', 'utf8');
  const ast = ts.createSourceFile('characters.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let handler;
  function visit(node) { if (ts.isFunctionDeclaration(node) && node.name?.text === 'deleteSelected') handler = node; ts.forEachChild(node, visit); } visit(ast);
  const requests = []; let notice, refreshed = 0;
  const context = { characters: [{ id: 1, name: 'Rose' }, { id: 2, name: 'Mint' }], selected: new Set([1, 2, 999]), bulkBusy: false, loading: false, isSubmitting: false,
    confirm: () => true, setBulkBusy() {}, setBulkNotice: value => { notice = value; }, setSelected() {}, fetchCharacters: () => refreshed++, onModuleUpdate() {},
    fetch: async url => { requests.push(url); return { ok: !url.endsWith('=1'), json: async () => ({ success: !url.endsWith('=1'), error: 'Protected' }) }; },
  };
  const remove = vm.runInNewContext(compile(`(${handler.getText(ast)})`), context); await remove();
  assert.deepEqual(requests, ['/api/threed/characters?id=1', '/api/threed/characters?id=2']); assert.match(notice, /Deleted 1 of 2/); assert.match(notice, /Rose: Protected/); assert.equal(refreshed, 1);
  console.log('PASS: bounded/authorized Character list, grouped search, filter/count parity, every sort direction, constant Model lookup count, partial bulk deletion and page-local targets');
})().catch(error => { console.error(error); process.exitCode = 1; });
