// Exercise the real Drizzle selects against two local owners. The connection adapter
// translates positional parameters for an in-memory database and never opens a socket.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { drizzle } = require('drizzle-orm/node-postgres');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
require('tsx/cjs');

function load(file, dependencies) {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });
  const local = { exports: {} };
  new Function('require', 'module', 'exports', outputText)(
    name => Object.hasOwn(dependencies, name) ? dependencies[name] : require(name), local, local.exports,
  );
  return local.exports;
}

const memory = new DatabaseSync(':memory:');
const db = drizzle({
  client: {
    async query({ text }, values) {
      const bound = [];
      const query = text.replace(/\$(\d+)/g, (_, n) => {
        const value = values[Number(n) - 1];
        bound.push(typeof value === 'boolean' ? Number(value) : value);
        return '?';
      });
      const statement = memory.prepare(query);
      statement.setReturnArrays(true);
      return { rows: statement.all(...bound) };
    },
  },
});

memory.exec(`
  CREATE TABLE user (id TEXT PRIMARY KEY, is_active INTEGER, is_deleted INTEGER);
  INSERT INTO user VALUES ('a',1,0),('b',1,0),('empty',1,0),('inactive',0,0),('deleted',1,1);
  CREATE TABLE project (id INTEGER PRIMARY KEY, user_id TEXT, name TEXT);
  CREATE TABLE threed_scenarios (id INTEGER PRIMARY KEY, user_id TEXT, name TEXT);
  CREATE TABLE threed_simulations (id INTEGER PRIMARY KEY, user_id TEXT, name TEXT);
  CREATE TABLE threed_simulation_results (id INTEGER PRIMARY KEY, user_id TEXT, run_id TEXT, status TEXT);
  CREATE TABLE learn_guides (id INTEGER PRIMARY KEY, user_id TEXT, title TEXT, slug TEXT);
  INSERT INTO threed_scenarios VALUES (1,'a','A scenario'),(2,'b','B scenario');
  INSERT INTO threed_simulations VALUES (1,'a','A simulation'),(2,'b','B simulation');
  INSERT INTO threed_simulation_results VALUES (1,'a','a-run','failed'),(2,'b','b-run','completed');
  INSERT INTO learn_guides VALUES (1,'a','A guide','a-guide'),(2,'b','B guide','b-guide');
`);
const insert = memory.prepare('INSERT INTO project VALUES (?,?,?)');
for (let id = 1; id <= 23; id++) insert.run(id, 'a', 'Project ' + id);
insert.run(24, 'b', 'Private project B');
insert.run(25, null, 'Unowned project');

const servicePath = '@/libraries/services/account/usage';
const service = load('src/libraries/services/account/usage.ts', {
  'server-only': {},
  '@/libraries/db/client': { db },
});
let session;
const page = load('src/app/dashboard/account/page.tsx', {
  './AccountSubscription': { AccountSubscription: () => null },
  './ResearchHistory': { ResearchHistory: () => null },
  '@/libraries/config/user-roles': load('src/libraries/config/user-roles.ts', {}),
  [servicePath]: service,
  '@/libraries/auth': { auth: async () => session },
  'next/navigation': {
    notFound() { throw Error('404'); },
    redirect(url) { throw Error('Redirect ' + url); },
  },
  'next/link': ({ children, ...props }) => React.createElement('a', props, children),
}).default;
async function render(params = {}) {
  return renderToStaticMarkup(await page({ searchParams: Promise.resolve(params) }));
}

(async () => {
  await assert.rejects(render(), /Redirect \/auth\/sign-in/);
  session = { user: { id: 'a', email: 'a@example.test', role: 'admin' } };
  const projects = await service.readAccountUsage('a', 'projects');
  assert.equal((await service.readAccountTotals('a')).projects, 23);
  assert.equal((await service.readAccountTotals('empty')).projects, 0);
  assert.deepEqual(projects.totals, { projects: 23, scenarios: 1, simulations: 1, results: 1, guides: 1 });
  assert.equal(projects.rows.length, 20);
  assert.equal(projects.next, 4);
  const older = await service.readAccountUsage('a', 'projects', projects.next);
  assert.deepEqual(older.rows.map(row => row.id), [3, 2, 1]);
  assert.equal(older.next, null);
  const links = {
    projects: '/dashboard/scene?projectId=23',
    scenarios: '/admin/threed/scenarios/1',
    simulations: '/admin/threed/simulations/1',
    results: '/admin/threed/simulation-results/a-run',
    guides: '/learn/guides/a-guide',
  };
  for (const [collection, href] of Object.entries(links)) {
    const html = await render({ collection, userId: 'b' });
    assert.ok(html.includes('href="' + href + '"'));
    assert.doesNotMatch(html, /Private project B|Unowned project|B scenario|B simulation|b-run|b-guide/);
    assert.match(html, /Personal Preferences/);
    assert.match(html, /My Account/);
    assert.match(html, /Billing Reports/);
  }
  session.user.role = 'user';
  assert.doesNotMatch(await render(), /Personal Preferences/);
  session.user.id = 'b';
  assert.match(await render(), /Private project B/);
  session.user.id = 'empty';
  assert.match(await render(), /You have no saved Projects/);
  for (const id of ['inactive', 'deleted', 'missing']) {
    assert.equal(await service.readAccountTotals(id), null);
    session.user.id = id;
    await assert.rejects(render(), /404/);
  }
  for (const params of [{ collection: 'toString' }, { before: '2147483648' }, { before: '0' }]) {
    await assert.rejects(render(params), /404/);
  }
  console.log('Account usage passed for ownership, guest access, empty accounts, record links and pagination.');
})().finally(() => memory.close()).catch(error => { console.error(error); process.exitCode = 1; });
