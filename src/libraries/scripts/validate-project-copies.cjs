const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const { renderToStaticMarkup } = require('react-dom/server');
require('tsx/cjs');

function checkSceneIntent() {
  const file = 'src/app/dashboard/scene/SceneWorkspace.tsx';
  const tree = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  let callback;
  function visit(node) {
    if (ts.isCallExpression(node) && node.expression.getText(tree) === 'useEffect' &&
      node.arguments[0]?.getText(tree).includes("searchParams.get('saveAs')")) {
      const statement = node.parent;
      assert(ts.isExpressionStatement(statement) && ts.isBlock(statement.parent));
      const loading = statement.parent.statements.find(item => ts.isIfStatement(item) && item.expression.getText(tree) === 'loading');
      assert(loading && statement.getStart() < loading.getStart(), 'Save As hook must run before the Scene loading return');
      callback = node.arguments[0].getText(tree);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert(callback);
  const opened = [];
  const location = new URL('https://fixture.invalid/dashboard/scene?projectId=2&saveAs=1&view=design');
  const context = {
    URL,
    searchParams: location.searchParams,
    projectIdParam: '2',
    selectedProjectId: '2',
    canEditProject: true,
    duplicateDisabled: false,
    duplicateDialogProject: null,
    supportView: null,
    transform: { session: null },
    activeSceneOperation: null,
    movingModelInstance: null,
    architecturePreview: null,
    setIsProjectSummaryOpen: () => {},
    setDuplicateDialogProject: id => opened.push(id),
    window: {
      location,
      history: {
        replaceState: (_, __, url) => { location.href = url.href; },
      },
    },
  };
  const run = overrides => vm.runInNewContext('(' + callback + ')()', { ...context, ...overrides });
  run({ canEditProject: false });
  run({ supportView: {} });
  run({ selectedProjectId: '3' });
  run({ duplicateDisabled: true });
  run({ transform: { session: {} } });
  assert.deepEqual(opened, []);
  run();
  run();
  assert.deepEqual(opened, ['2']);
  assert.equal(location.search, '?projectId=2&view=design');
}

async function verify(pg) {
  checkSceneIntent();
  await pg.exec(`
    create table "user" (id text primary key, is_active boolean default true, is_deleted boolean default false);
    create table project (id integer primary key, name text, user_id text, source_project_id integer,
      is_active boolean default true, created_at timestamp default now(), updated_at timestamp default now());
    insert into "user" (id) values ('owner'), ('viewer');
    insert into project (id, name, user_id, source_project_id) values
      (1, 'Private source', 'viewer', null),
      (2, 'Current', 'owner', 1),
      (3, 'Private copy', 'viewer', 2),
      (4, 'Inactive copy', 'owner', 2);
    update project set is_active=false where id=4;
    insert into project (id, name, user_id, source_project_id)
      select n, 'Version ' || n, 'owner', 2 from generate_series(5,25) n;
  `);
  let viewer = 'owner';
  const mocks = {
    '@/libraries/auth': { auth: async () => viewer ? { user: { id: viewer } } : null },
    '@/libraries/db/client': { db: drizzle(pg) },
    'next/link': props => require('react').createElement('a', props),
    'next/navigation': {
      notFound() { throw Error('404'); },
      redirect(url) { throw Error('Redirect ' + url); },
    },
  };
  const page = {};
  const source = fs.readFileSync('src/app/dashboard/projects/[projectId]/copies/page.tsx', 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  new Function('exports', 'require', js)(page, name => Object.hasOwn(mocks, name) ? mocks[name] : require(name));
  const render = async (id, before) => renderToStaticMarkup(await page.default({
    params: Promise.resolve({ projectId: id }),
    searchParams: Promise.resolve({ before }),
  }));
  const first = await render('2');
  assert.match(first, /Version 25/);
  assert.match(first, /projectId=25&amp;saveAs=1/);
  assert.match(first, /before=6/);
  assert.doesNotMatch(first, /Private|Inactive|Version 5 /);
  const last = await render('2', '6');
  assert.match(last, /Version 5 /);
  assert.doesNotMatch(last, /Private|Inactive|Version 6 /);
  assert.match(await render('5'), /Copied from[\s\S]*Current/);
  await assert.rejects(render('4'), /404/);
  await assert.rejects(render('2', '-1'), /404/);
  await assert.rejects(render('2147483648'), /404/);
  viewer = 'viewer';
  await assert.rejects(render('2'), /404/);
  viewer = null;
  await assert.rejects(render('2'), /Redirect/);
  console.log('PASS: Owner-only copy history, source visibility, pagination and Scene Save As links.');
}

const pg = new PGlite();
verify(pg).catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => pg.close());
