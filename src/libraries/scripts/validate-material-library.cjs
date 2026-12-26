// Execute real route queries against a disposable SQLite adapter. No Neon connection.
require('tsx/cjs');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { drizzle } = require('drizzle-orm/pg-proxy');
const { NextRequest } = require('next/server');
const { buildAssembly, measureEstimate, calculateEstimate, landscapeRules } = require('../services/threed/design/material-estimate');
const { libraryEntries, libraryTargets, copyLibraryEntry } = require('../services/threed/design/material-library');
const { emptyEstimate } = require('../services/threed/design/estimate-contract');
const { newDesign } = require('../services/threed/design/document');

async function run() {
  const db = new DatabaseSync(':memory:');
  db.exec([
    'CREATE TABLE user (id TEXT, is_active INTEGER, is_deleted INTEGER)',
    'CREATE TABLE project (id INTEGER PRIMARY KEY, user_id TEXT)',
    'CREATE TABLE project_user_permissions (user_id TEXT, project_id INTEGER, role TEXT)',
    'CREATE TABLE threed_material_library (id INTEGER PRIMARY KEY, user_id TEXT, name TEXT, kind TEXT, items TEXT, is_public INTEGER, shared_project_id INTEGER, revision INTEGER, updated_at TEXT)',
    "INSERT INTO user VALUES ('a',1,0),('b',1,0),('c',1,0),('d',1,0)",
    "INSERT INTO project VALUES (1,'a'),(2,'b')",
    "INSERT INTO project_user_permissions VALUES ('b',1,'contributor'),('c',NULL,'editor'),('c',1,'blocked'),('d',1,'editor')",
  ].join(';'));
  let actor = 'a';
  const driver = drizzle(async (statement, params) => {
    const defaults = ['NULL', '0', 'NULL', '1', 'CURRENT_TIMESTAMP'];
    const query = db.prepare(statement.replace(/\bdefault\b/gi, () => defaults.shift()).replace(/\bilike\b/gi, 'like'));
    query.setReturnArrays(true);
    const values = Object.fromEntries(params.map((v, i) => ['$' + (i + 1), typeof v === 'boolean' ? Number(v) : v]));
    const columns = query.columns();
    const rows = query.all(values).map(row => row.map((value, index) => columns[index].name === 'is_public' ? Boolean(value) : value));
    return { rows };
  });
  function mock(name, exports) {
    const id = require.resolve(name);
    require.cache[id] = {
      id,
      loaded: true,
      exports,
    };
  }
  mock('@/libraries/db/client', { db: driver });
  mock('@/libraries/auth', { auth: async () => actor ? { user: { id: actor } } : null });
  const api = require('@/app/api/threed/material-library/route');
  async function call(method, body, status = 200, query = '', origin = 'https://fixture.invalid') {
    const response = await api[method](new NextRequest('https://fixture.invalid/api/threed/material-library?' + query, {
      method,
      headers: { origin },
      body: body ? JSON.stringify(body) : undefined,
    }));
    const json = await response.json();
    assert.equal(response.status, status, JSON.stringify(json));
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    return json;
  }
  const list = async scope => (await call('GET', null, 200, 'scope=' + scope)).entries;
  const rules = buildAssembly('Slab foundation', 'metric');
  for (const rule of rules) {
    rule.sources = ['secret-source'];
    rule.level = 'secret-level';
    rule.price = '120';
    rule.supplier = 'secret supplier';
    rule.sku = 'secret SKU';
    rule.region = 'secret region';
  }
  const entry = libraryEntries(rules).find(item => item.kind === 'Assembly');
  assert(!JSON.stringify(entry).includes('secret-source'));
  assert(!JSON.stringify(entry).includes('secret-level'));
  assert.equal(libraryEntries([...rules, ...rules.map(item => ({ ...item, level: 'another' }))]).length, 3);
  await call('POST', { entry }, 403, '', 'https://other.invalid');
  await call('POST', { entry, userId: 'b' }, 400);
  await call('POST', { entry, isPublic: true }, 400);
  await call('POST', { entry: { ...entry, items: rules } }, 400);
  const ref = await call('POST', { entry }, 201);
  const [mine] = await list('mine');
  assert.equal(mine.items[0].price, '120');
  assert.equal(mine.isPublic, false);
  assert.equal(mine.sharedProjectId, null);
  assert.equal((await list('public')).length, 0);
  const share = {
    ...ref,
    entry,
    sharedProjectId: 1,
    isPublic: false,
  };
  await call('PATCH', { ...share, sharedProjectId: 2 }, 409);
  await call('PATCH', { ...share, isPublic: true }, 400);
  const shared = await call('PATCH', share);
  await call('PATCH', share, 409);
  for (actor of ['b', 'c', 'd']) {
    const items = await list('shared');
    assert.equal(items.length, actor === 'c' ? 0 : 1);
    assert(!JSON.stringify(items).includes('secret'));
    assert.equal((await list('mine')).length, 0);
    await call('DELETE', shared, 409);
    await call('PATCH', { ...share, ...shared, sharedProjectId: null }, 409);
  }
  db.exec("DELETE FROM project_user_permissions WHERE user_id = 'b'");
  actor = 'b';
  assert.equal((await list('shared')).length, 0);
  actor = 'a';
  const published = await call('PATCH', {
    ...shared,
    entry,
    sharedProjectId: null,
    isPublic: true,
  });
  actor = null;
  await call('GET', null, 401);
  await call('POST', { entry }, 401);
  const [publishedEntry] = await list('public');
  assert.equal(publishedEntry.items[0].price, '');
  assert(!JSON.stringify(publishedEntry).includes('secret'));
  assert(!Object.hasOwn(publishedEntry, 'userId'));
  actor = 'b';
  await call('POST', { entry: {
    items: publishedEntry.items,
    kind: publishedEntry.kind,
    name: 'My copy',
  } }, 201);
  assert.equal((await list('mine'))[0].isPublic, false);
  const design = newDesign();
  design.nodes = [
    { id: 'a', x: 0, z: 0 },
    { id: 'b', x: 4, z: 0 },
    { id: 'c', x: 0, z: 3 },
  ];
  design.floors = [{
    id: 'slab',
    levelId: 'ground',
    vertices: ['a', 'b', 'c'],
    thickness: .2,
  }];
  const rows = measureEstimate(design);
  const garden = landscapeRules('Raised beds', ['slab'], 'metric');
  for (const item of garden) item.price = '10';
  const bed = libraryEntries(garden).find(item => item.kind === 'Assembly');
  await call('POST', { entry: bed }, 201);
  const savedBed = (await list('mine')).find(item => item.name === 'Raised beds');
  const gardenEstimate = emptyEstimate();
  gardenEstimate.rules = copyLibraryEntry(savedBed, rows, ['slab']);
  assert.equal(calculateEstimate(gardenEstimate, rows).totals.Total, 13200);
  assert.equal(libraryTargets(mine, rows).length, 1);
  assert.throws(() => copyLibraryEntry(mine, rows, ['secret-source']));
  const draft = emptyEstimate();
  draft.rules = copyLibraryEntry(mine, rows, ['slab']);
  assert.notEqual(draft.rules[0].id, rules[0].id);
  assert.equal(calculateEstimate(draft, rows).totals.Total, 86400);
  actor = 'a';
  entry.items[0].price = '500';
  const changed = await call('PATCH', {
    ...published,
    entry,
    sharedProjectId: null,
    isPublic: false,
  });
  assert.equal((await list('public')).length, 0);
  assert.equal((await list('mine'))[0].items[0].price, '500');
  await call('DELETE', published, 409);
  await call('DELETE', changed);
  assert.equal(calculateEstimate(draft, rows).totals.Total, 86400);
  assert.equal((await list('mine')).length, 0);
  db.close();
  console.log('PASS: Material Library owner writes, sharing, blocked and revoked grants, public redaction, private copies, stale edits, slab quantities and stable quotes. Offline SQLite adapter.');
}
run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
