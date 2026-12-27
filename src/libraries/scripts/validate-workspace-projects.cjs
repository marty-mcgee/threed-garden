const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const { sql } = require('drizzle-orm');
require('tsx/cjs');

async function check(pg) {
  await pg.exec(`
    create table "user" (id text primary key, is_active boolean, is_deleted boolean);
    create table project (id integer primary key, user_id text, name text, is_public boolean default false, is_active boolean default true);
    create table project_assets (project_id integer, user_id text, is_active boolean, asset_type text);
    create table project_user_permissions (project_id integer, user_id text, role text);
    insert into "user" values ('owner', true, false), ('editor', true, false);
    insert into project (id, user_id, name) select i, 'owner', 'Garden ' || i from generate_series(1,103) i;
    update project set is_active=false where id=103;
    update project set is_public=true where id in (1,2,3);
    insert into project_assets values (1,'owner',true,'threed_models'), (2,'owner',true,'threed_tasks');
    insert into project_user_permissions values (102,'editor','editor');
  `);
  let viewer = 'owner';
  const mocks = {
    '@/libraries/auth': { auth: async () => viewer ? { user: { id: viewer } } : null },
    '@/libraries/db/client': { db: drizzle(pg) },
    '@/libraries/services/threed/tasks/read-scope': {
      readThreeDTasks: async (_, surface, run) => {
        assert.equal(surface, 'project');
        return run(sql`false`);
      },
      readableTaskAssignment: () => sql`false`,
    },
    'next/server': { NextResponse: Response },
  };
  const route = {};
  const source = fs.readFileSync('src/app/api/map/projects/route.ts', 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  new Function('exports', 'require', js)(route, name => Object.hasOwn(mocks, name) ? mocks[name] : require(name));
  const get = (extra = '') => route.GET(new Request('https://fixture.invalid/api/map/projects?fields=names&includeInactive=true' + extra));
  const first = await get();
  assert.equal(first.headers.get('cache-control'), 'private, no-store');
  const page = await first.json();
  assert.equal(page.projects.length, 100);
  assert.deepEqual(page.projects[0], {
    id: 102,
    name: 'Garden 102',
  });
  assert.equal(page.next, 3);
  const last = await (await get('&before=' + page.next)).json();
  assert.deepEqual(last.projects.map(row => row.id), [2, 1]);
  assert.equal(last.next, null);
  assert.equal((await get('&before=0')).status, 400);
  assert.equal((await get('&before=2147483648')).status, 400);
  viewer = 'editor';
  const ids = async () => (await (await get()).json()).projects.map(row => row.id);
  assert.deepEqual(await ids(), [102, 1]);
  await pg.exec("update project_user_permissions set role='blocked'");
  assert.deepEqual(await ids(), [1]);
  viewer = null;
  assert.deepEqual(await ids(), [1]);
  console.log('PASS: Project name paging, active scope, owner, editor, revocation, guest and private response fields.');
}

const pg = new PGlite();
check(pg).catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => pg.close());
