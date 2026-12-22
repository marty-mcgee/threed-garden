// Exercise the actual GET handler with a queued database double; never connects to a database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '../../..');
const transpile = (file) => ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const queryModule = { exports: {} };
vm.runInNewContext(transpile('src/libraries/services/threed/models/model-list-query.ts'), { exports: queryModule.exports });
const lightingModule = { exports: {} };
vm.runInNewContext(transpile('src/libraries/services/threed/models/model-lighting-core.ts'), { exports: lightingModule.exports });
const fallbackModule = { exports: {} };
vm.runInNewContext(transpile('src/libraries/services/threed/models/model-fallback-core.ts'), { exports: fallbackModule.exports });
const readinessModule = { exports: {} };
const sourceCore = require('../services/threed/models/model-source-core.ts');
vm.runInNewContext(transpile('src/libraries/services/threed/models/model-library-readiness-core.ts'), { exports: readinessModule.exports, URL, require: name => { assert.equal(name, './model-source-core.ts'); return sourceCore; } });
const schema = new Proxy({}, { get: (_, table) => new Proxy({ table }, { get: (value, column) => column === 'table' ? table : `${table}.${String(column)}` }) });
const op = (kind) => (...args) => ({ kind, args });
const orm = Object.fromEntries(['eq', 'and', 'or', 'desc', 'inArray', 'asc'].map((kind) => [kind, op(kind)]));
orm.sql = (strings, ...args) => ({ strings: [...strings], args, as() { return this; } });
let queue = [], queries = [], signedIn = true, transactionCalls = 0, transactionUpdates = [], fixtureRows = null;
const db = { select(selection) {
  const query = { selection };
  const chain = {};
  for (const method of ['from', 'where', 'orderBy', 'limit', 'offset', 'innerJoin']) {
    chain[method] = (...args) => { query[method] = args; return chain; };
  }
  chain.then = (resolve, reject) => {
    queries.push(query);
    if (fixtureRows && query.from[0].table === 'threedModels') {
      const filtered = fixtureRows.filter(row => matches(query.where[0], row));
      const result = Object.hasOwn(selection, 'count') ? [{ count: filtered.length }]
        : query.limit ? filtered.slice(query.offset[0], query.offset[0] + query.limit[0])
          : filtered.map(({ id }) => ({ id }));
      return Promise.resolve(result).then(resolve, reject);
    }
    assert.ok(queue.length, 'Unexpected extra database query');
    return Promise.resolve(queue.shift()).then(resolve, reject);
  };
  return chain;
}, async transaction(callback) {
  transactionCalls += 1;
  return callback({ update() {
    return { set(values) {
      transactionUpdates.push(values);
      return { where() { return { returning: async () => [{ id: 5 }] }; } };
    } };
  } });
} };
function loadPublicLibrary(orm, schema) {
  const exports = {};
  const dependencies = {
    'drizzle-orm': orm, '@/libraries/schema/threed': schema,
    './model-fallback-core': fallbackModule.exports, './model-source-core': sourceCore,
  };
  vm.runInNewContext(transpile('src/libraries/services/threed/models/model-library-public.ts'), {
    exports, require(name) { assert.ok(name in dependencies, name); return dependencies[name]; },
  });
  return exports;
}
const moduleExports = {};
const mocks = {
  '@/libraries/db/connection-diagnostics': { databaseConnectionDiagnostic: () => ({}) },
  '@/libraries/db/read-retry': { retryDisconnectedRead: (read) => read() },
  '@/libraries/services/threed/models/model-list-query': queryModule.exports,
  '@/libraries/services/threed/models/model-library-public': loadPublicLibrary(orm, schema),
  '@/libraries/services/threed/models/model-thumbnail-attachment': { attachModelThumbnail: () => { throw Error('GET must not register thumbnails'); } },
  '@/libraries/services/threed/models/model-primary-file': { modelSelection: () => ({ id: 'id', fileSize: { sql: 'resolved_size' } }) },
  'next/server': { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200, headers: init?.headers }) } },
  '@/libraries/auth': { auth: async () => signedIn ? { user: { id: 'owner' } } : null },
  '@/libraries/db/client': { db },
  '@/libraries/schema/threed': schema,
  '@/libraries/schema/auth': schema,
  '@/libraries/auth/super-admin': { activeSuperAdminScope: () => ({ kind: 'activeSuperAdminScope' }) },
  '@/libraries/services/threed/models/model-library-collections-core': require('../services/threed/models/model-library-collections-core.ts'),
  'drizzle-orm': orm,
  '@/libraries/db/sequence': {},
  '@/libraries/services/threed/models/model-companion-core': {},
  '@vercel/blob': {},
  '@/libraries/services/threed/models/model-file-integrity': { runtimeModelTypeFromFileName: () => 'gltf' },
  '@/libraries/services/threed/models/model-library-readiness-core': readinessModule.exports,
  '@/libraries/services/threed/models/model-source-core': sourceCore,
  '@/libraries/services/threed/models/model-material-override-core': require('../services/threed/models/model-material-override-core.ts'),
  '@/libraries/services/threed/models/model-lighting-core': lightingModule.exports,
  '@/libraries/services/threed/models/model-fallback-core': fallbackModule.exports,
};
function loadCategoryRead(dependencies) {
  const exports = {};
  vm.runInNewContext(transpile('src/libraries/services/threed/models/read-model-categories.ts'), {
    exports,
    require(name) {
      if (name === './model-library-collections-core') return dependencies['@/libraries/services/threed/models/model-library-collections-core'];
      assert.ok(name in dependencies, `Unexpected category reader import: ${name}`);
      return dependencies[name];
    },
  });
  return exports;
}
mocks['@/libraries/services/threed/models/read-model-categories'] = loadCategoryRead(mocks);
vm.runInNewContext(transpile('src/app/api/threed/models/route.ts'), {
  exports: moduleExports, URL, console,
  require(name) { assert.ok(name in mocks, `Unexpected import: ${name}`); return mocks[name]; },
});
const plain = (value) => JSON.parse(JSON.stringify(value));
async function run(query, responses) {
  queue = responses; queries = [];
  const result = await moduleExports.GET({ url: `http://localhost/api/threed/models?${query}` });
  assert.equal(queue.length, 0, 'Expected database queries were skipped');
  return plain(result);
}
async function runPrimaryPatch(primaryFile, expectedStatus, { currentPrimaryFileId = null, updates = {} } = {}) {
  queue = [
    [{ id: 5, userId: 'owner', modelType: 'gltf', filePath: '', mainModelFileId: currentPrimaryFileId }],
    [primaryFile],
    ...(expectedStatus === 200 ? [[{ id: 5, mainModelFileId: primaryFile.id, ...updates }]] : []),
  ];
  queries = [];
  const result = await moduleExports.PATCH({
    url: 'http://localhost/api/threed/models?id=5',
    json: async () => ({ mainModelFileId: primaryFile.id, ...updates }),
  });
  assert.equal(queue.length, 0, 'Expected primary-file queries were skipped');
  return plain(result);
}
// Evaluate only the handler's filtering vocabulary; unsupported raw OR fragments
// fail rather than accidentally treating them as grouped expressions.
function matches(expression, row) {
  if (typeof expression === 'string' && expression.startsWith('threedModels.')) return row[expression.split('.')[1]];
  if (!expression || typeof expression !== 'object') return expression;
  const args = expression.args;
  if (expression.kind === 'eq') return matches(args[0], row) === matches(args[1], row);
  if (expression.kind === 'and') return args.every(item => matches(item, row));
  if (expression.kind === 'or') return args.some(item => matches(item, row));
  const pattern = expression.strings.join('?').replace(/\s+/g, ' ').trim();
  if (pattern === '? IS NOT TRUE') return matches(args[0], row) !== true;
  if (pattern === '? ILIKE ?' || pattern === '?::text ILIKE ?') {
    const regex = String(args[1]).split('').map(character => character === '%' ? '.*' : character === '_' ? '.' : character.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('');
    return new RegExp(`^${regex}$`, 'is').test(matches(args[0], row) ?? '');
  }
  if (pattern.startsWith('not exists (')) return !(row.materialAssignments ?? []).some(item => item.modelId === row.id && item.userId === row.userId);
  if (pattern === "nullif(trim(?), '') is null")return !String(matches(args[0],row) ?? '').trim();
  if (pattern === "nullif(trim(to_jsonb(?)->>'image_top_view_url'), '') is null")return !String(row.imageTopViewUrl ?? '').trim();
  if (pattern.startsWith('exists (')) {
    assert.equal(pattern, 'exists ( select 1 from ? inner join ? on ? = ? where ? = ? and ? = ? and ? = true )');
    assert.equal(args[6], 'threedModelCategories.slug');
    assert.equal(args[8], 'threedModelCategories.isActive');
    return row.categories.some(category => category.slug === args[7] && category.isActive);
  }
  throw new Error(`Unsupported filtering SQL: ${pattern}`);
}
async function searchOwnershipChecks() {
  const actualORM = require('drizzle-orm');
  const { pgTable, text, boolean, integer, PgDialect } = require('drizzle-orm/pg-core');
  const actualSchema = {
    threedModels: pgTable('fixture_models', {
      id: integer('id'), userId: text('user_id'), modelName: text('model_name'), modelType: text('model_type'),
      isActive: boolean('is_active'), status: text('status'), usedByCharacters: boolean('used_by_characters'),
      isPublic: boolean('is_public'), isLibraryItem: boolean('is_library_item'), thumbnailUrl: text('thumbnail_url'),
    }),
    threedModelCategoryAssignments: pgTable('fixture_assignments', { modelId: integer('model_id'), categoryId: integer('category_id') }),
    threedModelCategories: pgTable('fixture_categories', { id: integer('id'), slug: text('slug'), isActive: boolean('is_active') }),
  };
  actualSchema.threedModelMaterialAssignments = pgTable('fixture_material_assignments', {modelId:integer('model_id'),userId:text('user_id')});
  let captures = [];
  const compilerDB = { select(selection) {
    const query = { selection }, chain = {};
    for (const method of ['from', 'where', 'orderBy', 'limit', 'offset']) {
      chain[method] = (...args) => { query[method] = args; return chain; };
    }
    chain.then = (resolve, reject) => {
      captures.push(query);
      return Promise.resolve(Object.hasOwn(selection, 'count') ? [{ count: 0 }] : []).then(resolve, reject);
    };
    return chain;
  } };
  const compilerExports = {};
  const compilerMocks = { ...mocks, 'drizzle-orm': actualORM, '@/libraries/schema/threed': actualSchema, '@/libraries/db/client': { db: compilerDB },
    '@/libraries/services/threed/models/model-library-public': loadPublicLibrary(actualORM, actualSchema),
    '@/libraries/services/threed/models/read-model-categories': { readModelCategories: async () => new Map() },
  };
  vm.runInNewContext(transpile('src/app/api/threed/models/route.ts'), {
    exports: compilerExports, URL, console,
    require(name) { assert.ok(name in compilerMocks, `Unexpected compiler import: ${name}`); return compilerMocks[name]; },
  });
  const base = { userId: 'owner', isActive: true, status: 'active', usedByCharacters: false,
    isPublic: false, isLibraryItem: false, categories: [{ slug: 'props', isActive: true }] };
  for (const branch of ['name', 'type']) {
    const fields = branch === 'name' ? { modelName: 'Needle Prop', modelType: 'obj' } : { modelName: 'Unrelated', modelType: 'fbx' };
    const search = branch === 'name' ? 'nEeDlE' : 'FBX';
    let nextId = 0;
    const row = overrides => ({ id: ++nextId, ...base, ...fields, ...overrides });
    const rows = [row({}), row({ userId: 'foreign' }), row({ userId: 'foreign', isPublic: true, isLibraryItem: true }),
      row({ isActive: false }), row({ status: 'draft' }), row({ categories: [] }),
      row({ categories: [{ slug: 'props', isActive: false }] }), row({ usedByCharacters: true }),
      row({ userId: 'foreign', isPublic: true }), row({ userId: 'foreign', isLibraryItem: true }),
      row({ userId: 'foreign', isPublic: true, isLibraryItem: true, isActive: false }),
      row({ userId: 'foreign', isPublic: true, isLibraryItem: true, status: 'draft' }),
      row({ userId: 'foreign', isPublic: true, isLibraryItem: true, usedByCharacters: true }),
      row({ modelName: 'Unrelated', modelType: 'obj' })];
    for (const scope of ['', 'scope=library&']) {
      for (const selector of ['', '&view=selector']) {
        for (const [filters, expectedAdmin] of [
          ['&isActive=true&status=active&category=props', [0, 7]],
          ['&category=props', [0, 3, 4, 7]],
          ['&isActive=true&category=props', [0, 4, 7]],
          ['&status=active&category=props', [0, 3, 7]],
        ]) {
          fixtureRows = rows;
          const result = await run(`${scope}search=${search}${filters}${selector}`, selector ? [] : [[], [], []]);
          fixtureRows = null;
          const predicate = queries[0].where[0];
          assert.equal(predicate, queries[1].where[0], 'Count and page must share the exact predicate');
          const accepted = rows.map((value, index) => matches(predicate, value) ? index : -1).filter(index => index !== -1);
          const expected = scope ? [0, 2] : expectedAdmin;
          assert.deepEqual(accepted, expected, `${branch}: owner/library and every eligibility filter (${filters})`);
          assert.equal(result.body.pagination.total, expected.length);
          assert.deepEqual(result.body.data.map(row => row.id), expected.map(index => rows[index].id));
          captures = [];
          const actual = await compilerExports.GET({ url: `http://fixture.invalid/api/threed/models?${scope}search=${search}${filters}${selector}` });
          assert.equal(actual.status, 200);
          assert.equal(captures.length, 2);
          assert.equal(captures[0].where[0], captures[1].where[0]);
          const compiled = new PgDialect().sqlToQuery(captures[0].where[0]);
          assert.match(compiled.sql, /and \("fixture_models"\."model_name" ILIKE \$\d+ or "fixture_models"\."model_type"::text ILIKE \$\d+\) and exists/);
          assert.equal(compiled.params.filter(value => value === `%${search}%`).length, 2);
        }
      }
    }
  }
  for(const filter of ['missingTextures','missingThumbnail','missingTopView']) {
    const rows = [
      {id:1,...base,modelName:'Needs review',modelType:'obj',thumbnailUrl:' ',imageTopViewUrl:null,materialAssignments:[]},
      {id:2,...base,modelName:'Complete',modelType:'obj',thumbnailUrl:'https://image',imageTopViewUrl:'https://top',materialAssignments:[{modelId:2,userId:'owner'}]},
      {id:3,...base,userId:'foreign',modelName:'Foreign',modelType:'obj',materialAssignments:[]},
      {id:4,...base,modelName:'Wrong owner assignment',modelType:'obj',materialAssignments:[{modelId:4,userId:'foreign'}]},
    ];
    fixtureRows=rows;const response=await run(filter+'=true',[[],[],[]]);fixtureRows=null;
    assert.deepEqual(response.body.data.map(m=>m.id),[1,4]);assert.equal(queries[0].where[0],queries[1].where[0]);
    captures=[];const compiledResponse=await compilerExports.GET({url:'http://fixture.invalid/api/threed/models?'+filter+'=true&search=table&category=props'});assert.equal(compiledResponse.status,200);
    const q=new PgDialect().sqlToQuery(captures[0].where[0]);assert(q.params.includes('owner'));assert(q.params.includes('props'));assert.equal(captures[0].where[0],captures[1].where[0]);
    if(filter==='missingTextures'){assert(q.sql.includes('not exists'));assert(q.sql.includes('"fixture_material_assignments"."user_id" = "fixture_models"."user_id"'));}
    if(filter==='missingThumbnail')assert(q.sql.includes(`nullif(trim("fixture_models"."thumbnail_url"), '') is null`));
    if(filter==='missingTopView')assert(q.sql.includes(`to_jsonb("fixture_models")->>'image_top_view_url'`));
    assert.equal((await run(filter+'=maybe',[])).status,400);
  }
  fixtureRows=[{id:1,...base,thumbnailUrl:'',imageTopViewUrl:null,materialAssignments:[]},{id:2,...base,thumbnailUrl:'yes',imageTopViewUrl:null,materialAssignments:[]}];
  const combined=await run('missingThumbnail=true&missingTopView=true&missingTextures=true',[[],[],[]]);fixtureRows=null;assert.deepEqual(combined.body.data.map(m=>m.id),[1]);
  // Preserve wildcard matching and owned inactive records when no eligibility filter is requested.
  await run('search=N_ed%&view=selector', [[{ count: 0 }], []]);
  assert.equal(matches(queries[0].where[0], { ...base, modelName: 'Needle', modelType: 'obj', isActive: false }), true);
  console.log('PASS: both Model search branches retain owner, active/status/category and public Library eligibility; count/list/selector share predicates; installed Drizzle compiles grouped OR; case and wildcard behavior preserved');
}
(async () => {
  await searchOwnershipChecks();
  const activeModel = { userId: 'owner', modelName: 'Fixture model', modelType: 'procedural', isActive: true, status: 'active' };
  const publishedModel = { ...activeModel, userId: 'another-owner', isPublic: true, isLibraryItem: true };
  fixtureRows = [
    { id: 1, ...activeModel },
    { id: 2, ...publishedModel },
    { id: 3, ...publishedModel, isLibraryItem: false },
    { id: 4, ...publishedModel, isPublic: false },
    { id: 5, ...publishedModel, isActive: false },
    { id: 6, ...publishedModel, usedByCharacters: true },
    { id: 7, ...activeModel, status: 'draft' },
  ];
  const listings = await run('scope=library', [[], [], []]);
  assert.deepEqual(listings.body.data.map(({ id }) => id), [1, 2]);
  const listingWhere = plain(queries[1].where[0]);
  const categoryIndex = await run('scope=library&view=categories&limit=1&offset=1', [[
    { modelId: 1, id: 124, userId: 'owner', name: 'Tools', slug: 'tools', parentId: null },
    { modelId: 2, id: 236, userId: 'another-owner', name: 'Seating', slug: 'seating', parentId: null },
  ]]);
  fixtureRows = null;
  assert.equal(categoryIndex.status, 200);
  assert.equal(categoryIndex.headers['Cache-Control'], 'private, no-store');
  assert.deepEqual(plain(queries[0].where[0]), listingWhere, 'Metadata uses the same Model eligibility predicate as the full Library');
  assert.deepEqual(plain(queries[0].selection), { id: 'threedModels.id' });
  assert.deepEqual(plain(queries[1].where[0].args[0]), { kind: 'inArray', args: ['threedModelCategoryAssignments.modelId', [1, 2]] });
  assert.deepEqual(queries.map(query => query.from[0].table), ['threedModels', 'threedModelCategoryAssignments'], 'Only Model identities and their Categories are queried');
  assert.deepEqual(categoryIndex.body.data.map(({ slug, path, modelCount }) => ({ slug, path, modelCount })), [
    { slug: 'category:236', path: 'Seating', modelCount: 1 },
    { slug: 'category:124', path: 'Tools', modelCount: 1 },
  ]);
  console.log('PASS: Library Category metadata uses the authorized full-catalog scope without reading Model files, materials, or a paginated count');
  for (const size of [1, 50, 200]) {
    const models = Array.from({ length: size }, (_, index) => ({ id: index + 1, modelName: `Model ${index + 1}` }));
    const file = { id: 99, modelId: size, fileName: 'shared.png', filePath: 'shared-url', loadOrder: 0 };
    const category = { modelId: size, id: 7, name: 'Props', slug: 'props', parentId: null };
    const assignment = { modelId: size, targetKey: 'mesh', channel: 'baseColor', textureId: 2, textureName: 'Shared', textureFileName: 'shared.png', textureUrl: 'shared-url' };
    const result = await run(`limit=${size}&offset=200&sort=name&direction=asc`, [
      [{ count: 452 }], models, [category], [file], [assignment],
    ]);
    assert.equal(result.status, 200);
    assert.equal(queries.length, 5, 'List query count must not grow with page size');
    assert.equal(result.body.pagination.total, 452);
    assert.deepEqual(result.body.data.at(-1).files, [file]);
    assert.deepEqual(result.body.data.at(-1).categories, [{ id: 7, name: 'Props', slug: 'props', parentId: null }]);
    const { modelId, ...expectedAssignment } = assignment;
    assert.deepEqual(result.body.data.at(-1).materialAssignments, [expectedAssignment]);
    if (size > 1) assert.deepEqual(result.body.data[0].files, []);
    assert.deepEqual(plain(queries[3].where[0]), { kind: 'inArray', args: ['threedModelFiles.modelId', models.map((model) => model.id)] });
    assert.deepEqual(plain(queries[4].where[0]), { kind: 'inArray', args: ['threedModelMaterialAssignments.modelId', models.map((model) => model.id)] });
    assert.ok(JSON.stringify(queries[1].where).includes('owner'));
  }
  const detail = await run('id=5', [
    [{ id: 5, userId: 'owner', modelType: 'obj' }],
    [{ id: 9, modelId: 5, fileName: 'model.obj' }], [],
    [{ modelId: 5, targetKey: 'mesh', channel: 'baseColor', textureId: 2, textureName: 'Shared', textureFileName: 'shared.png', textureUrl: 'shared-url' }],
  ]);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.files[0].id, 9);
  assert.equal(detail.body.data.materialAssignments[0].textureUrl, 'shared-url');
  assert.equal('modelId' in detail.body.data.materialAssignments[0], false);
  const shared = {
    id: 1159, userId: 'another-owner', modelName: 'ThreeD Pyramid',
    modelType: 'procedural', filePath: '', mainModelFileId: null,
    isPublic: true, isLibraryItem: true, isActive: true, status: 'active', usedByCharacters: false,
    metadata: { fallbackShape: 'pyramid', privateNotes: 'owner only' },
  };
  const library = await run('scope=library', [[{ count: 1 }], [shared], [], [], []]);
  assert.equal(library.status, 200);
  assert.deepEqual(library.body.data[0].metadata, { fallbackShape: 'pyramid' });
  assert.equal(library.body.data[0].libraryReadiness.status, 'ready');
  assert.equal(library.body.data[0].canManage, false);
  const colorOnlyObj = { ...shared, id: 1160, modelName: 'Solid-color ball', modelType: 'obj',
    filePath: 'https://fixture.test/ball.obj', mainModelFileId: 82 };
  const colorOnlyFiles = [
    { id: 82, modelId: 1160, fileName: 'ball.obj', fileType: 'model', filePath: colorOnlyObj.filePath },
    { id: 83, modelId: 1160, fileName: 'ball.mtl', relativePath: 'ball.mtl', fileType: 'other', filePath: 'https://fixture.test/ball.mtl' },
  ];
  const colorOnlyLibrary = await run('scope=library', [[{ count: 1 }], [colorOnlyObj], [], colorOnlyFiles, []]);
  assert.equal(colorOnlyLibrary.body.data[0].libraryReadiness.status, 'ready');
  assert.equal(colorOnlyLibrary.body.data[0].libraryReadiness.textureFileCount, 0);
  assert.deepEqual(colorOnlyLibrary.body.data[0].materialAssignments, []);
  assert.equal(colorOnlyLibrary.body.data[0].files[1].fileType, 'other', 'MTL remains a material attachment, never a Texture or thumbnail');
  assert.deepEqual(colorOnlyLibrary.body.data[0].metadata, { fallbackShape: 'pyramid' }, 'Readiness does not expose private metadata');
  const missingMtlLibrary = await run('scope=library', [[{ count: 1 }], [colorOnlyObj], [], colorOnlyFiles.slice(0, 1), []]);
  assert.equal(missingMtlLibrary.body.data[0].libraryReadiness.status, 'needs_configuration');
  console.log('PASS: Library serialization accepts saved solid-color OBJ materials while preserving missing-resource and public metadata boundaries');
  const sharedDetail = await run('id=1159', [[shared], [], [], []]);
  assert.deepEqual(sharedDetail.body.data.metadata, { fallbackShape: 'pyramid' });
  const branch = { id: 12, userId: shared.userId, name: 'Animals', slug: 'animals', parentId: 10, sortOrder: 20 };
  const leaf = { id: 14, userId: shared.userId, name: 'Animals', slug: 'animals-2', parentId: 12, sortOrder: 30 };
  const rootCategory = { id: 10, userId: shared.userId, name: 'ThreeDs', slug: 'threeds', parentId: null, sortOrder: 2 };
  const taxonomy = await run('scope=library', [[{ count: 1 }], [shared], [{ ...leaf, modelId: shared.id }], [branch], [rootCategory], [], []]);
  const publicCategory = ({ userId, ...category }) => category;
  assert.equal(taxonomy.status, 200);
  assert.deepEqual(taxonomy.body.data[0].categories, [{
    ...publicCategory(leaf),
    ancestors: [publicCategory(rootCategory), publicCategory(branch)],
  }]);
  assert.equal(queries[2].from[0].table, 'threedModelCategoryAssignments');
  assert.deepEqual(plain(queries[2].where[0].args), [
    { kind: 'inArray', args: ['threedModelCategoryAssignments.modelId', [shared.id]] },
    { kind: 'eq', args: ['threedModelCategories.isActive', true] },
  ]);
  for (const [index, parentId] of [branch.id, rootCategory.id].entries()) {
    const query = queries[index + 3];
    assert.equal(query.from[0].table, 'threedModelCategories');
    assert.deepEqual(plain(query.where[0].args), [
      { kind: 'eq', args: ['threedModelCategories.isActive', true] },
      { kind: 'or', args: [{ kind: 'and', args: [
        { kind: 'eq', args: ['threedModelCategories.userId', shared.userId] },
        { kind: 'inArray', args: ['threedModelCategories.id', [parentId]] },
      ] }] },
    ]);
  }
  const brokenParent = await run('scope=library', [[{ count: 1 }], [shared], [{ ...leaf, modelId: shared.id }], [], [], []]);
  assert.deepEqual(brokenParent.body.data[0].categories, [publicCategory(leaf)]);
  const directlyAssignedPath = await run('scope=library', [[{ count: 1 }], [shared],
    [rootCategory, branch, leaf].map(category => ({ ...category, modelId: shared.id, isActive: true })), [], []]);
  assert.equal(queries.length, 5, 'Directly assigned active ancestors need no extra lookup');
  assert.deepEqual(directlyAssignedPath.body.data[0].categories.at(-1).ancestors, [publicCategory(rootCategory), publicCategory(branch)]);
  const cycle = await run('scope=library', [[{ count: 1 }], [shared], [{ ...leaf, modelId: shared.id }], [{ ...branch, parentId: leaf.id }], [leaf], [], []]);
  assert.deepEqual(cycle.body.data[0].categories[0].ancestors, [publicCategory({ ...branch, parentId: leaf.id })]);
  console.log('PASS: Model Category reads retain assigned IDs, load only active same-owner ancestors, and preserve a usable category for missing or cyclic legacy parents');
  const retainedRigShape = { ...shared, modelType: 'fbx', filePath: 'https://fixture.test/rig.fbx', mainModelFileId: 81,
    metadata: { activeSource: 'shape', fallbackShape: 'box', privateNotes: 'owner only', animationMap: { idle: 'Idle' } } };
  const sourceLibrary = await run('scope=library', [[{ count: 1 }], [retainedRigShape], [],
    [{ id: 81, modelId: 1159, fileType: 'model', filePath: retainedRigShape.filePath }], []]);
  assert.deepEqual(sourceLibrary.body.data[0].metadata, { activeSource: 'shape', fallbackShape: 'box' });
  assert.equal(sourceLibrary.body.data[0].libraryReadiness.status, 'ready', 'Inactive retained FBX does not require texture configuration for active Shape');
  const starterCategory = {
    id: 8,
    name: 'Starter Objects',
    slug: 'starter-objects',
    parentId: null,
    isStarterCategory: true,
  };
  const starter = await run('scope=library', [
    [{ count: 2 }], [
      { ...shared, id: 42, isPublic: true, isLibraryItem: true },
      { ...shared, id: 43, userId: 'owner', isPublic: false, isLibraryItem: true },
    ], [
      { ...starterCategory, modelId: 42 },
      { ...starterCategory, modelId: 43 },
    ], [], [],
  ]);
  assert.deepEqual(starter.body.data[0].categories, [starterCategory]);
  assert.equal(starter.body.data[1].categories[0].isStarterCategory, undefined);
  assert.deepEqual(plain(queries[2].selection.isStarterCategory.args), [
    { kind: 'eq', args: ['threedModelCategories.slug', 'starter-objects'] },
    { kind: 'eq', args: ['threedModelCategories.isActive', true] },
    { kind: 'activeSuperAdminScope' },
  ]);

  const invalidShape = await run('scope=library', [
    [{ count: 1 }], [{ ...shared, metadata: { fallbackShape: 'unknown', privateNotes: 'owner only' } }], [], [], [],
  ]);
  assert.deepEqual(invalidShape.body.data[0].metadata, { fallbackShape: 'sphere' });
  const candidateFile = { id: 9, modelId: 5, userId: 'owner', fileType: 'model', fileName: 'shoe.gltf', filePath: 'https://assets.example.test/shoe.gltf', fileSize: 100 };
  for (const brokenFile of [
    { ...candidateFile, filePath: '' },
    { ...candidateFile, filePath: '   ' },
    { ...candidateFile, fileSize: null },
    { ...candidateFile, fileSize: 0 },
    { ...candidateFile, fileSize: -1 },
    { ...candidateFile, fileSize: 1.5 },
    { ...candidateFile, fileSize: Number.NaN },
  ]) {
    const result = await runPrimaryPatch(brokenFile, 400);
    assert.equal(result.status, 400);
    assert.match(result.body.error, /saved URL and a positive file size/);
  }
  assert.equal(transactionCalls, 0, 'Broken legacy files must not be assigned or mutated');
  const validPrimary = await runPrimaryPatch(candidateFile, 200);
  assert.equal(validPrimary.status, 200);
  assert.equal(validPrimary.body.data.mainModelFileId, candidateFile.id);
  assert.equal(transactionCalls, 1);
  const metadata = { fallbackShape: 'pyramid' };
  const unchangedBrokenPrimary = await runPrimaryPatch(
    { ...candidateFile, filePath: '', fileSize: 0 }, 200,
    { currentPrimaryFileId: candidateFile.id, updates: { metadata } },
  );
  assert.equal(unchangedBrokenPrimary.status, 200, 'Unrelated edits may retain a legacy broken primary file');
  assert.deepEqual(plain(transactionUpdates.at(-1).metadata), metadata);
  assert.equal(transactionCalls, 2);
  for (const activeSource of ['shape', 'character', 'model']) {
    await runPrimaryPatch(candidateFile, 200, { currentPrimaryFileId: candidateFile.id, updates: { metadata: { activeSource, fallbackShape: 'box', animationMap: { idle: 'Idle' } } } });
    const update = transactionUpdates.at(-1);
    assert.equal(update.mainModelFileId, candidateFile.id, 'Source toggle retains the owner-checked saved primary');
    assert.equal(update.modelType, 'gltf');
    assert.equal(update.metadata.activeSource, activeSource);
    assert.equal(update.metadata.animationMap.idle, 'Idle');
  }
  async function convertToProcedural(updates, expectedStatus, existingOverrides = {}) {
    queue = [[{ id: 5, userId: 'owner', modelType: 'gltf', mainModelFileId: 9, filePath: 'https://assets.example.test/model.gltf', ...existingOverrides }],
      ...(expectedStatus === 200 ? [[{ id: 5, modelType: 'procedural', mainModelFileId: null, filePath: '' }]] : [])];
    const result = await moduleExports.PATCH({ url: 'http://localhost/api/threed/models?id=5', json: async () => updates });
    assert.equal(result.status, expectedStatus);
    assert.equal(queue.length, 0);
  }
  const conversion = { modelType: 'procedural', mainModelFileId: null, filePath: '', fileSize: null, metadata: { fallbackShape: 'box', privateNotes: 'retained' } };
  await convertToProcedural(conversion, 200);
  assert.equal(transactionUpdates.at(-1).mainModelFileId, null);
  assert.equal(transactionUpdates.at(-1).modelType, 'procedural');
  assert.deepEqual(plain(transactionUpdates.at(-1).metadata), conversion.metadata);
  assert.equal('filePath' in transactionUpdates.at(-1), false);
  const conversionTransactions = transactionCalls;
  await convertToProcedural({ ...conversion, metadata: { fallbackShape: 'invalid' } }, 400);
  await convertToProcedural({ ...conversion, filePath: 'https://assets.example.test/model.gltf' }, 400);
  await convertToProcedural(conversion, 400, { usedByCharacters: true });
  await convertToProcedural({ ...conversion, mainModelFileId: undefined }, 400);
  assert.equal(transactionCalls, conversionTransactions, 'Rejected source changes must not mutate the Model');
  // Execute attachment POST with fake Blob/database adapters: uploading must not select geometry.
  const uploadExports = {};
  let uploadQueue = [], uploadUpdates = [];
  const uploadQuery = () => {
    const chain = {};
    for (const method of ['from', 'where', 'limit', 'for', 'orderBy']) chain[method] = () => chain;
    chain.then = (resolve, reject) => {
      assert.ok(uploadQueue.length, 'Unexpected upload query');
      return Promise.resolve(uploadQueue.shift()).then(resolve, reject);
    };
    return chain;
  };
  const uploadDb = {
    select: uploadQuery,
    insert: () => ({ values: value => ({ returning: async () => [{ id: 22, ...value }] }) }),
    update: () => ({ set: value => { uploadUpdates.push(value); return { where: async () => {} }; } }),
    transaction: async callback => callback(uploadDb),
  };
  const uploadMocks = { ...mocks,
    '@/libraries/db/client': { db: uploadDb },
    '@/libraries/db/sequence': { ensureTableSequence: async () => {} },
    '@/libraries/services/threed/models/model-blob-paths': { createThreeDAttachmentBlobPath: () => 'fixture/model.glb' },
    '@/libraries/services/threed/models/model-companion-core': { normalizeThreeDModelRelativePath: value => value },
    '@/libraries/services/threed/models/model-texture-link-core': require('../services/threed/models/model-texture-link-core.ts'),
    '@vercel/blob': { put: async () => ({ url: 'https://fixture.test/model.glb' }) },
  };
  vm.runInNewContext(transpile('src/app/api/threed/models/files/route.ts'), {
    exports: uploadExports, console, crypto: { randomUUID: () => 'fixture' },
    require(name) { assert.ok(name in uploadMocks, `Unexpected upload import: ${name}`); return uploadMocks[name]; },
  });
  for (const [modelType, primaryId] of [['procedural', null], ['gltf', null], ['gltf', 22]]) {
    const model = { id: 5, userId: 'owner', modelType, mainModelFileId: primaryId, filePath: '' };
    uploadQueue = [[model], [], [model], [{ id: 22, fileType: 'model', fileName: 'model.glb' }]];
    const uploaded = await uploadExports.POST({
      headers: { get: () => 'multipart/form-data' },
      formData: async () => ({ get: key => key === 'modelId' ? '5' : null,
        getAll: key => key === 'files' ? [{ name: 'model.glb', size: 100 }] : key === 'relativePaths' ? ['geometry/model.glb'] : [] }),
    });
    assert.equal(uploaded.status, 200);
    assert.equal(uploadQueue.length, 0);
    assert.equal(uploadUpdates.at(-1).mainModelFileId, primaryId, 'Upload must retain primary selection');
    if (primaryId === null) assert.equal('modelType' in uploadUpdates.at(-1), false, 'Upload must retain the chosen source');
    assert.equal(uploadUpdates.at(-1).hasExternalFiles, true);
  }
  const choices = [{ id: 201, modelName: 'Beyond first page', modelType: 'fbx' }];
  const selector = await run('view=selector&limit=200&offset=200', [[{ count: 452 }], choices]);
  assert.equal(queries.length, 2);
  assert.deepEqual(Object.keys(queries[1].selection), ['id', 'modelName', 'modelType']);
  assert.deepEqual(selector.body.data, choices);
  assert.deepEqual(queries[1].offset, [200]);
  assert.ok(JSON.stringify(queries[1].where).includes('owner'));
  const empty = await run('offset=1000', [[{ count: 0 }], []]);
  assert.equal(queries.length, 2);
  assert.deepEqual(empty.body.data, []);
  assert.equal((await run('limit=201', [])).status, 400);
  signedIn = false;
  assert.equal((await run('scope=library&view=categories', [])).status, 401);
  assert.equal((await run('view=selector', [])).status, 401);
  assert.equal(queries.length, 0);
  console.log('PASS: explicit procedural conversion, rejected source changes, and attachment uploads preserving primary selection; actual Model GET handler uses five queries for 1/50/200 rows, preserves related data and owner scope, uses two selector queries, and handles empty/invalid/unauthenticated requests; shared Library responses expose only a validated fallback shape, and new primary assignments reject blank URLs and invalid sizes while unchanged legacy assignments permit unrelated edits');
})().catch((error) => { console.error(error); process.exitCode = 1; });
