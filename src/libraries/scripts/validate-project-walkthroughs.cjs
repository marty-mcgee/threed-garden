// Execute the route against an isolated transaction double. No pool or auth provider.
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
// Exercise the installation seed without contacting a configured database.
const { DatabaseSync } = require('node:sqlite');
const { walkthroughTemplates } = require('../../components/threed/tours/walkthroughs');
const { parseDefinition } = require('../services/project/walkthrough-contract');
const rename = fs.readFileSync('docs/releases/sql/rename-project-walkthroughs.sql', 'utf8');
const { getTableName } = require('drizzle-orm');
const { projectWalkthroughs } = require('../schema/project');
assert.equal(getTableName(projectWalkthroughs), 'project_walkthroughs');
for (const source of ['threed_walkthrough', 'threed_walkthroughs']) {
  const statement = 'ALTER TABLE ' + source + ' RENAME TO project_walkthroughs;';
  assert(rename.includes(statement));
  const original = new DatabaseSync(':memory:');
  original.exec('CREATE TABLE ' + source + ' (id INTEGER PRIMARY KEY, revision INTEGER, hints TEXT)');
  original.exec("INSERT INTO " + source + " VALUES (42, 7, '[]')");
  original.exec(statement);
  assert.equal(original.prepare("SELECT count(*) AS n FROM project_walkthroughs WHERE id=42 AND revision=7 AND hints='[]'").get().n, 1);
  original.close();
}
const starters = walkthroughTemplates().map(parseDefinition);
assert.equal(starters.length, 8);
const sql = fs.readFileSync('docs/releases/sql/project-walkthroughs-seed.sql', 'utf8');
assert.match(sql, /LOCK TABLE project_walkthroughs IN SHARE ROW EXCLUSIVE MODE;/);
const seed = sql.replace('LOCK TABLE project_walkthroughs IN SHARE ROW EXCLUSIVE MODE;', '')
  .replace('s.hints::jsonb', 's.hints');
const local = new DatabaseSync(':memory:');
local.exec(`CREATE TABLE project_walkthroughs (
  id INTEGER PRIMARY KEY, user_id TEXT, project_id INTEGER, name TEXT,
  objective TEXT, hints TEXT, revision INTEGER DEFAULT 1
)`);
const insert = local.prepare('INSERT INTO project_walkthroughs (user_id, project_id, name) VALUES (?, ?, ?)');
insert.run('alice', null, starters[0].name);
insert.run(null, 42, starters[1].name);
local.exec(seed);
const installed = local.prepare('SELECT name, objective, hints FROM project_walkthroughs WHERE user_id IS NULL AND project_id IS NULL');
const rows = installed.all();
assert.equal(rows.length, starters.length);
for (const starter of starters) {
  const row = rows.find(item => item.name === starter.name);
  assert.deepEqual(parseDefinition({
    ...row,
    hints: JSON.parse(row.hints),
  }), starter);
}
local.exec("UPDATE project_walkthroughs SET objective = 'Edited', revision = 7 WHERE name = '3D Scene'");
const snapshot = local.prepare('SELECT * FROM project_walkthroughs ORDER BY id');
const before = snapshot.all();
assert.equal(before.length, 10);
local.exec(seed);
assert.deepEqual(snapshot.all(), before);
local.close();
console.log('PASS: Eight installation templates match the editor. Repeat seed preserves scope, edits and revisions (SQLite adapter).');

const { PgDialect } = require('drizzle-orm/pg-core');
const dialect = new PgDialect();
let account = 'alice';
let role = 'user';
let owner;
let mutations = [];
const tx = {
  select(fields) {
    return {
      from: () => ({
        where: condition => ({
          for: () => fields.role ? [{ role }] : owner ? [{ owner }] : [],
          orderBy: () => {
            const { params } = dialect.sqlToQuery(condition);
            assert(!params.includes('bob'));
            return [];
          },
        }),
      }),
    };
  },
  insert: () => ({ values: data => mutations.push(data) }),
  delete: () => ({
    where: condition => ({
      returning: () => {
        const { params } = dialect.sqlToQuery(condition);
        mutations.push(params);
        return params.includes(99) ? [] : [{ id: 1 }];
      },
    }),
  }),
};
const db = {
  async transaction(run) {
    const count = mutations.length;
    try {
      return await run(tx);
    } catch (error) {
      mutations.length = count;
      throw error;
    }
  },
};
function load(file) {
  const source = fs.readFileSync(file, 'utf8');
  const result = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  Function('exports', 'require', result.outputText)(exports, name => {
    if (name === '@/libraries/auth') return { auth: () => ({ user: { id: account } }) };
    if (name === '@/libraries/db/client') return { db };
    return require(name);
  });
  return exports;
}

const route = load('src/app/api/threed/walkthroughs/route.ts');
const definition = {
  name: 'Example',
  objective: 'Draw',
  hints: [['Wall', 'Join corners']],
};
async function request(scope, method = 'POST', body = definition) {
  const origin = 'https://example.invalid';
  return route[method](new Request(origin + '/api/threed/walkthroughs?scope=' + scope, {
    method,
    headers: {
      origin,
      'content-type': 'application/json',
    },
    body: method === 'GET' ? undefined : JSON.stringify(body),
  }));
}
(async () => {
  account = null;
  assert.equal((await request('mine')).status, 401);
  account = 'alice';
  assert.equal((await request('mine')).status, 200);
  assert.equal(mutations[0].userId, account);
  assert.equal((await request('installation')).status, 403);
  const scope = 'project&projectId=42';
  assert.equal((await request(scope, 'GET')).status, 403);
  owner = 'bob';
  assert.equal((await (await request(scope, 'GET')).json()).editable, false);
  assert.equal((await request(scope)).status, 403);
  role = 'super_admin';
  assert.equal((await request(scope)).status, 403);
  assert.equal((await request('installation')).status, 200);
  assert.equal(mutations[1].userId, null);
  assert.equal(mutations[1].projectId, null);
  owner = account;
  role = 'user';
  assert.equal((await request(scope)).status, 200);
  assert.equal(mutations[2].projectId, 42);
  assert.equal((await request('mine', 'DELETE', {
    rows: [
      { id: 1, revision: 1 },
      { id: 99, revision: 1 },
    ],
  })).status, 409);
  assert.equal(mutations.length, 3);
  console.log('PASS: Walkthrough route scopes, contributor reads, owner writes and stale bulk rollback (mocked).');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
