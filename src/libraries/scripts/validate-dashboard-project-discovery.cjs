const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '../../..');
const core = {};
const compile = text => ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
vm.runInNewContext(compile(fs.readFileSync(path.join(root, 'src/libraries/services/dashboard/project-discovery.ts'), 'utf8')), { exports: core });
const project = { id: 5, name: 'Demo Farm', description: 'Garden', slug: 'farm', isPublic: false, assetCount: '2', sceneAssetCount: '4', moduleCounts: { threed: 1, multimedia: 0, traffic: 0 } };
const page = (projects = [project], offset = 0, total = 30) => ({ success: true, projects, pagination: { offset, limit: 24, total } });
const parsed = core.readDashboardProjectPage(page(), 0);
assert.equal(parsed.projects[0].assetCount, 2);
assert.equal(parsed.projects[0].isOwned, false);
const collaboration = core.readDashboardProjectPage(page([
  { ...project, isOwned: true, directCollaborators: 2 },
  { ...project, id: 6, isOwned: true, directCollaborators: 0 },
  { ...project, id: 7, isShared: true, directCollaborators: 2 },
  { ...project, id: 8, isPublic: true, directCollaborators: 2 },
]), 0).projects;
assert.equal(collaboration[0].directCollaborators, 2);
assert.equal(collaboration[2].directCollaborators, undefined);
assert.equal(collaboration[3].directCollaborators, undefined);
assert.equal(core.filterDashboardProjects(collaboration, 'farm', 'threed', true).length, 1);
assert.equal(core.filterDashboardProjects(collaboration, '', 'multimedia', true).length, 0);
const timestamp = '2026-12-26T10:00:00.000Z';
const creation = '2026-12-20T10:00:00.000Z';
for (const [isOwned, updatedAt, createdAt, expected] of [
  [true, timestamp, creation, 'Updated'],
  [true, null, creation, 'Created'],
  [true, undefined, 'invalid', undefined],
  [false, null, creation, undefined],
  [false, timestamp, creation, undefined],
]) {
  const row = core.readDashboardProjectPage(page([{
    ...project,
    isOwned,
    updatedAt,
    createdAt,
  }]), 0).projects[0];
  const activity = core.projectActivity(row);
  assert.equal(activity?.label, expected);
  assert.equal(row.createdAt, expected === 'Created' ? creation : undefined);
  assert.equal(activity?.date, row.updatedAt ?? row.createdAt);
}
for (const [isOwned, updatedAt, expected] of [
  [true, timestamp, timestamp],
  [true, 'unknown', undefined],
  [false, timestamp, undefined],
]) {
  const row = core.readDashboardProjectPage(page([{
    ...project,
    isOwned,
    updatedAt,
  }]), 0).projects[0];
  assert.equal(row.updatedAt, expected);
}
assert.equal(parsed.projects[0].isShared, false);
assert.equal(core.readDashboardProjectPage(page([{ ...project, isShared: true }]), 0).projects[0].isShared, true);
assert.equal(core.readDashboardProjectPage(page([{ ...project, isOwned: true, isPublic: true }]), 0).projects[0].isOwned, true);
assert.equal(parsed.projects[0].sceneAssetCount, 4);
assert.equal(parsed.hasMore, true);
assert.equal(parsed.nextOffset, 1);
assert.equal(core.readDashboardProjectPage(page([], 0, 0), 0).hasMore, false);
for (const invalid of [{success: false}, page([{...project,id:0}]), page([{...project,moduleCounts:null}]), page([project], 24)]) assert.throws(() => core.readDashboardProjectPage(invalid, 0));
assert.equal(core.mergeDashboardProjects(parsed.projects, parsed.projects).length, 1);
assert.equal(core.filterDashboardProjects(parsed.projects, ' FARM ', 'threed').length, 1);
assert.equal(core.filterDashboardProjects(parsed.projects, '', 'multimedia').length, 0);
const source = ts.createSourceFile('page.tsx', fs.readFileSync(path.join(root, 'src/app/dashboard/page.tsx'), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let effect;
(function find(node) {
 if (ts.isCallExpression(node) && node.expression.getText(source) === 'useEffect' && node.arguments[0]?.getText(source).includes('AbortController')) effect = node.arguments[0];
 ts.forEachChild(node, find);
})(source);
assert.ok(effect);
let groupExpression;
(function findGroups(node) {
 if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'projectGroups') groupExpression = node.initializer.getText(source);
 ts.forEachChild(node, findGroups);
})(source);
const matchingProjects = [
 { id: 1, isPublic: true, isOwned: false },
 { id: 2, isPublic: true, isOwned: true },
 { id: 3, isPublic: false, isOwned: false },
 { id: 4, isPublic: false, isOwned: true },
 { id: 5, isPublic: true, isOwned: false, isShared: true },
];
const groups = vm.runInNewContext(groupExpression, { matchingProjects });
assert.equal(JSON.stringify(groups.map(group => [group.title, group.projects.map(project => project.id)])),
 JSON.stringify([['My Projects', [2, 4]], ['Shared With Me', [3, 5]], ['Public Projects', [1]]]));

const drain = () => new Promise(resolve => setImmediate(resolve));
function run(fetch, offset = 0, current = []) {
 const state = { projects: current, commits: 0 };
 const context = { ...core, AbortController, fetch, offset };
 for (const [setter, key] of [['setProjects','projects'],['setError','error'],['setLoading','loading'],['setTotal','total'],['setNextOffset','nextOffset'],['setHasMore','hasMore']]) context[setter] = value => { state[key] = typeof value === 'function' ? value(state[key]) : value; state.commits++; };
 const load = vm.runInNewContext(compile(`const effect = ${effect.getText(source)}; effect;`), context);
 return { state, cleanup: load() };
}
(async () => {
 const portfolio = Array.from({ length: 25 }, (_, index) => ({
   ...project,
   id: index + 1,
   name: index === 24 ? 'Orchard extension' : 'Garden ' + index,
 }));
 const first = run(async () => ({
   ok: true,
   json: async () => page(portfolio.slice(0, 24), 0, 25),
 }));
 await drain();
 assert.equal(first.state.hasMore, true);
 assert.equal(core.filterDashboardProjects(first.state.projects, 'orchard', 'all').length, 0);
 const second = run(async url => {
   assert.match(url, /offset=24$/);
   return {
     ok: true,
     json: async () => page(portfolio.slice(24), 24, 25),
   };
 }, first.state.nextOffset, first.state.projects);
 await drain();
 assert.equal(second.state.hasMore, false);
 assert.equal(second.state.projects.length, 25);
 assert.equal(core.filterDashboardProjects(second.state.projects, 'orchard', 'all')[0].id, 25);
 console.log('PASS: loaded-only search finds Project 25 after Load More Projects.');
 const success = run(async () => ({ ok: true, json: async () => page() })); await drain();
 assert.equal(success.state.projects.length, 1); assert.equal(success.state.loading, false);
 const failed = run(async () => ({ ok: false, json: () => { throw new Error('Must not parse failed response'); } })); await drain();
 assert.ok(failed.state.error); assert.equal(failed.state.projects.length, 0);
 const retry = run(async () => ({ ok: true, json: async () => page([], 0, 0) })); await drain();
 assert.equal(retry.state.error, null); assert.equal(retry.state.projects.length, 0);
 const more = run(async () => { throw new Error('offline'); }, 24, parsed.projects); await drain();
 assert.equal(more.state.projects.length, 1); assert.ok(more.state.error);
 let resolve;
 const cancelled = run(() => new Promise(r => { resolve = r; }));
 cancelled.cleanup(); const before = cancelled.state.commits;
 resolve({ok:true,json:async()=>page()}); await drain();
 assert.equal(cancelled.state.commits, before, 'Cancelled request cannot commit or clear newer loading state');
 console.log('PASS Dashboard discovery: response validation, paging, merge/filter, HTTP errors, retry, retained cards and cancellation');
})().catch(error => { console.error(error); process.exitCode = 1; });

// Compile the real route count expressions with installed Drizzle, without a database.
const { pgTable, integer, text, boolean } = require('drizzle-orm/pg-core');
const { drizzle } = require('drizzle-orm/node-postgres');
const orm = require('drizzle-orm');
const { and, eq, ne, or, sql, getTableName } = orm;
const projectTable = pgTable('project', { id: integer('id'), userId: text('user_id'), isPublic: boolean('is_public'), isActive: boolean('is_active') });
const assetsTable = pgTable('project_assets', {
  id: integer('id'),
  projectId: integer('project_id'),
  userId: text('user_id'),
  isActive: boolean('is_active'),
  assetType: text('asset_type'),
  assetId: integer('asset_id'),
});
const markersTable = pgTable('project_threed_markers', { id: integer('id'), projectId: integer('project_id'), userId: text('user_id'), isActive: boolean('is_active') });
const taskTable = pgTable('threed_tasks', { id: integer('id'), isPublic: boolean('is_public') });
const taskPrivacy = {};
vm.runInNewContext(compile(fs.readFileSync(path.join(root, 'src/libraries/services/threed/tasks/read-scope.ts'), 'utf8')), {
  exports: taskPrivacy,
  require(name) {
    if (name === 'drizzle-orm') return orm;
    assert.equal(name, '@/libraries/schema/threed');
    return { threedTasks: taskTable };
  },
});
const routeSource = ts.createSourceFile('route.ts', fs.readFileSync(path.join(root, 'src/app/api/map/projects/route.ts'), 'utf8'), ts.ScriptTarget.Latest, true);
const filterExpressions = {};
const queryContext = {
  and, eq,
  sql,
  getTableName,
  project: projectTable,
  projectAssets: assetsTable,
  projectThreedMarkers: markersTable,
  ne,
  or,
  scope: eq(taskTable.isPublic, true),
  readableTaskAssignment: taskPrivacy.readableTaskAssignment,
};
(function findOuter(node) {
 if (ts.isVariableDeclaration(node) && ['outerProjectId','outerProjectOwner','visibleAssets'].includes(node.name.getText(routeSource))) queryContext[node.name.getText(routeSource)] = vm.runInNewContext(compile(`(() => ${node.initializer.getText(routeSource)})()` ), queryContext);
 if (ts.isVariableDeclaration(node) && ['publicDiscovery','projectScope'].includes(node.name.getText(routeSource))) filterExpressions[node.name.getText(routeSource)] = node.initializer.getText(routeSource);
 ts.forEachChild(node, findOuter);
})(routeSource);
let countChecks = 0;
(function findCount(node) {
 if (ts.isPropertyAssignment(node) && ['sceneAssetCount','assetCount'].includes(node.name.getText(routeSource)) && ts.isCallExpression(node.initializer) && ts.isPropertyAccessExpression(node.initializer.expression) && ts.isTaggedTemplateExpression(node.initializer.expression.expression)) {
  countChecks++;
  const expression = vm.runInNewContext(compile(`(() => ${node.initializer.getText(routeSource)})()` ), queryContext);
  const query = drizzle({}).select({ count: expression }).from(projectTable).toSQL().sql;
  assert.match(query, /"project_id" = "project"\."id"/);
  assert.match(query, /"user_id" = "project"\."user_id"/);
  assert.match(query, /"is_active" = true/);
  if (node.name.getText(routeSource) === 'assetCount') {
   assert.match(query, /"project_assets"\."asset_type" <>/);
   assert.match(query, /"threed_tasks"\."id" = "project_assets"\."asset_id"/);
   assert.match(query, /"threed_tasks"\."is_public" =/);
  }
 }
 ts.forEachChild(node, findCount);
})(routeSource);
assert.equal(countChecks, 2, 'Both real route count expressions must be checked');
console.log('PASS Project count SQL retains outer Project identity, owner correlation and active filter');

const whereFor = userId => {
 const context = { ...queryContext, userId, includeInactive: false, hasProjectGrant: viewer => sql`test_grant(${viewer})` };
 context.publicDiscovery = vm.runInNewContext(compile(filterExpressions.publicDiscovery), context);
 const scope = vm.runInNewContext(compile(filterExpressions.projectScope), context);
 return drizzle({}).select().from(projectTable).where(scope).toSQL();
};
const guest = whereFor(undefined);
const signedIn = whereFor('viewer');
assert.match(guest.sql, /"project"."is_public" =.*EXISTS/s);
assert.match(signedIn.sql, /"project"."is_public" =.*EXISTS.* or "project"."user_id" =.* or test_grant/s);
for (const query of [guest, signedIn]) {
 assert.match(query.sql, /"project_assets"."project_id" = "project"."id"/);
 assert.match(query.sql, /"project_assets"."user_id" = "project"."user_id"/);
 assert.match(query.sql, /"project"."is_active" =/);
}
assert.equal(signedIn.params.filter(value => value === 'viewer').length, 2);
