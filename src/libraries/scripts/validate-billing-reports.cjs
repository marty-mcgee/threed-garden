// Set NODE_PATH to the isolated fixture's node_modules directory. No network or DATABASE_URL.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const ts = require('typescript');
require('tsx/cjs');

function load(file, modules) {
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const exports = {};
  new Function('exports', 'require', js)(exports, name => Object.hasOwn(modules, name) ? modules[name] : require(name));
  return exports;
}

async function verify(pg) {
  await pg.exec(`
    CREATE TABLE "user" (id text primary key, is_active boolean default true, is_deleted boolean default false);
    CREATE TABLE project (id integer primary key, user_id text, name text);
    CREATE TABLE threed (id integer primary key, user_id text, is_active boolean);
    CREATE TABLE project_threed (project_id integer, threed_id integer, user_id text, is_active boolean);
    CREATE TABLE threed_scenarios (id integer primary key, project_id integer, user_id text, threed_id integer, name text, setup jsonb, is_active boolean);
    CREATE TABLE threed_simulations (id integer primary key, project_id integer, user_id text, threed_id integer, name text, is_active boolean);
    CREATE TABLE threed_simulation_results (id serial primary key, project_id integer, user_id text, threed_id integer, simulation_id integer, run_id uuid, snapshot jsonb, status text);
    CREATE TABLE project_assets (project_id integer, user_id text, module_id integer, module_type text, asset_type text, asset_id integer, is_active boolean);
    CREATE TABLE threed_models (id integer primary key, user_id text, model_name text);
    CREATE TABLE threed_model_files (id serial primary key, user_id text, file_size integer, file_type text, model_id integer, file_name text);
    INSERT INTO "user"(id) VALUES ('a'),('b'),('empty');
    INSERT INTO project VALUES (21,'a','Soccer'), (42,'b','Private');
    INSERT INTO threed VALUES (1,'a',true);
    INSERT INTO project_threed VALUES (21,1,'a',true);
    INSERT INTO threed_scenarios VALUES
      (6,21,'a',1,'Soccer','{"simulationIds":[7,8,7],"parallelWithPrevious":[1]}',true),
      (9,21,'a',1,'Other','{"simulationIds":[7]}',true);
    INSERT INTO threed_simulations VALUES (7,21,'a',1,'Boy',true),(8,21,'a',1,'Girl',true);
    INSERT INTO threed_model_files(user_id,file_size,file_type) VALUES ('a',100,'mesh'),('a',null,'mesh'),('a',0,'mesh'),('b',9999,'mesh');
    INSERT INTO threed_models VALUES (11,'a','Garden'),(12,'b','Hidden');
    UPDATE threed_model_files SET model_id=11, file_name='garden.glb';
    UPDATE threed_model_files SET model_id=12 WHERE id=3;
    INSERT INTO threed VALUES (2,'a',true);
    INSERT INTO project_threed VALUES (21,2,'a',true);
    INSERT INTO project_assets VALUES
      (21,'a',1,'threed','threed_models',11,true),
      (21,'a',2,'threed','threed_models',11,true),
      (21,'a',2,'threed','threed_models',12,true);
  `);
  await pg.exec(fs.readFileSync('docs/developers/sql/billing.sql', 'utf8'));
  await pg.exec(fs.readFileSync('docs/developers/sql/billing-unique-owner.sql', 'utf8'));
  const { billing } = require('../schema');
  const accounts = drizzle(pg);
  assert.deepEqual(await accounts.select().from(billing), []);
  const [paid] = await accounts.insert(billing).values({userId: 'b'}).returning();
  assert(Number.isInteger(paid.id));
  assert.equal(paid.userId, 'b');
  await assert.rejects(pg.query('INSERT INTO billing (user_id) VALUES (NULL)'), {code: '23502'});
  await assert.rejects(pg.query("INSERT INTO billing (user_id) VALUES ('missing')"), {code: '23503'});
  await pg.exec(fs.readFileSync('docs/developers/sql/billing-scenario-runs.sql', 'utf8'));
  let viewer = 'a';
  const modules = {
    'server-only': {},
    '@/libraries/auth': { auth: async () => viewer ? { user: { id: viewer } } : null },
    '@/libraries/db/client': { db: drizzle(pg) },
  };
  const route = load('src/app/api/project/scenario-runs/route.ts', modules);
  const { readBillingReports, readOwnedFileStorage } = load('src/libraries/services/billing/reports.ts', modules);
  assert.deepEqual(await readOwnedFileStorage('a'), {
    knownBytes: '100',
    unknownSizes: 1,
  });
  assert.deepEqual(await readOwnedFileStorage('empty'), {
    knownBytes: '0',
    unknownSizes: 0,
  });
  assert.equal(await readOwnedFileStorage('missing'), null);
  await pg.exec("update \"user\" set is_active=false where id='empty'");
  assert.equal(await readOwnedFileStorage('empty'), null);
  await pg.exec("update \"user\" set is_active=true where id='empty'");
  const start = { projectId: 21, runId: randomUUID(), scenarioId: 6, simulationIds: [7,8,7], parallelWithPrevious: [1] };
  async function call(method, payload, expected) {
    const response = await route[method](new Request('http://fixture.test/api/project/scenario-runs', {
      method, body: JSON.stringify(payload),
    }));
    const body = await response.json();
    assert.equal(response.status, expected, JSON.stringify(body));
    return body;
  }
  const result = (simulationId, uuid, status) => pg.query(
    "INSERT INTO threed_simulation_results(project_id,user_id,threed_id,simulation_id,run_id,snapshot,status) VALUES (21,'a',1,$1,$2,jsonb_build_object('simulationId',$1::int),$3)",
    [simulationId, uuid, status]);
  await result(7, randomUUID(), 'failed');
  viewer = null;
  await call('POST', start, 401);
  viewer = 'b';
  await call('POST', start, 404);
  viewer = 'a';
  await call('POST', {...start, simulationIds:[8]}, 400);
  await call('POST', {...start, parallelWithPrevious:[]}, 409);
  const { resultRunIds } = await call('POST', start, 200);
  assert.equal(new Set(resultRunIds).size, 3);
  assert.deepEqual((await call('POST', start, 200)).resultRunIds, resultRunIds);
  const end = {runId: start.runId, projectId: 21, status:'completed'};
  await call('PATCH', end, 409);
  for (const [i, id] of start.simulationIds.entries()) await result(id, resultRunIds[i], 'completed');
  await call('PATCH', end, 200);
  await call('PATCH', end, 200);
  await call('PATCH', {...end, status:'cancelled'}, 409);
  const draft = {...start, scenarioId:null, runId:randomUUID()};
  await call('POST', draft, 200);
  await call('PATCH', {...end, runId:draft.runId, status:'cancelled'}, 200);
  const report = await readBillingReports(viewer);
  assert.equal(report.projects.length, 1);
  assert.equal(report.projects[0].runs, 2);
  assert.deepEqual(report.storage, [{
    projectId: 21,
    total: 2,
    knownBytes: '100',
    unknownSizes: 1,
  }]);
  assert.deepEqual(report.largestFiles.map(file => file.id), [1]);
  assert.deepEqual((await readBillingReports('b')).largestFiles, []);
  assert.equal(report.projects[0].results, 4);
  assert.deepEqual(report.fileTypes, [{type:'mesh', total:3, knownBytes:'100', unknownSizes:1}]);
  assert.deepEqual(report.memberOutcomes.filter(row => row.id === 6).map(row => row.total), [3,1]);
  assert.deepEqual(report.memberOutcomes.filter(row => row.id === 9).map(row => row.total), [2,1]);
  const recorded = report.history.find(run => run.id === start.runId);
  assert.deepEqual(recorded.steps.map(step => step.result.runId), resultRunIds);
  assert.deepEqual(recorded.steps.map(step => step.parallelWithPrevious), [false,true,false]);
  assert(report.history.find(run => run.id === draft.runId).steps.every(step => step.result === null));
  const page = load('src/app/dashboard/billing/page.tsx', {
    ...modules,
    '@/libraries/services/billing/reports': { readBillingReports },
    'next/link': ({children, ...props}) => require('react').createElement('a', props, children),
    'next/navigation': {
      notFound() { throw Error('404'); },
      redirect(url) { throw Error('Redirect ' + url); },
    },
  }).default;
  const render = async () => require('react-dom/server').renderToStaticMarkup(await page({searchParams: Promise.resolve({})}));
  const html = await render();
  assert(html.includes('/admin/threed/simulation-results/' + resultRunIds[1]));
  assert(html.includes('simultaneous with previous') && html.includes('Unsaved Scenario'));
  // Run UUIDs in result links can contain 9999. Check the rendered byte values.
  assert(html.includes('Total recorded size is 100 bytes.'));
  assert.doesNotMatch(html, />\s*9,?999\s*<\/td>|\b9,?999 bytes\b/);
  assert(html.includes('/admin/threed/models/11/files/1') && !html.includes('Hidden'));
  await pg.exec(`
    INSERT INTO project VALUES (22,'a','Garden');
    INSERT INTO project_threed VALUES (22,2,'a',true);
    INSERT INTO project_assets VALUES (22,'a',2,'threed','threed_models',11,true);
  `);
  const reused = await readBillingReports(viewer);
  assert.deepEqual(reused.fileTypes, report.fileTypes);
  assert.deepEqual(reused.storage.map(row => row.projectId).sort(), [21, 22]);
  assert(reused.storage.every(row => row.knownBytes === '100' && row.total === 2));
  await pg.exec("UPDATE project_threed SET is_active=false WHERE project_id=22");
  assert.deepEqual((await readBillingReports(viewer)).storage, report.storage);
  await pg.exec("INSERT INTO threed_model_files(user_id,file_size,file_type,model_id) VALUES ('a',-1,'mesh',11)");
  const invalidSize = await readBillingReports(viewer);
  assert.deepEqual(await readOwnedFileStorage(viewer), {
    knownBytes: '100',
    unknownSizes: 2,
  });
  assert.equal(invalidSize.storage[0].unknownSizes, 2);
  assert.equal(invalidSize.storage[0].knownBytes, '100');
  assert.equal(invalidSize.largestFiles.length, 1);
  await pg.exec("UPDATE project_assets SET is_active=false WHERE asset_id=11");
  assert.deepEqual((await readBillingReports(viewer)).storage, []);
  viewer = null;
  await assert.rejects(render, /Redirect \/auth\/sign-in/);
  viewer = 'b';
  assert(!(await render()).includes(resultRunIds[1]));
  viewer = 'a';
  assert.equal((await readBillingReports('b')).history.length, 0);
  assert.equal((await readBillingReports('empty')).projects.length, 0);
  await pg.exec('UPDATE threed_simulation_results SET simulation_id = null WHERE simulation_id = 7');
  assert.deepEqual((await readBillingReports(viewer)).memberOutcomes.filter(row => row.id === 6).map(row => row.total), [3,1]);
  await pg.exec('DELETE FROM threed_scenarios WHERE id = 6');
  const retained = (await readBillingReports(viewer)).history.find(run => run.id === start.runId);
  assert.equal(retained.scenarioId, null);
  assert.equal(retained.name, 'Soccer');
  assert.equal(retained.steps.length, 3);
  await pg.exec("DELETE FROM \"user\" WHERE id = 'a'");
  assert.deepEqual(await accounts.select().from(billing), [paid]);
  await pg.exec("DELETE FROM \"user\" WHERE id = 'b'");
  assert.deepEqual(await accounts.select().from(billing), []);
  console.log('PASS Paid Account ownership constraints and deletion, independent usage reports, Scenario run attribution and retained snapshots.');
}

const pg = new PGlite();
verify(pg).catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pg.close());

