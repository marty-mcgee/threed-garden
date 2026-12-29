// Execute the real creation/assignment routes and Project callback with mocked persistence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const orm = require('drizzle-orm');
const pg = require('drizzle-orm/pg-core');

const multimedia = pg.pgTable('multimedia', {
  id: pg.integer('id'),
  userId: pg.text('user_id'),
});
const project = pg.pgTable('project', {
  id: pg.integer('id'),
  userId: pg.text('user_id'),
});
const projectMultimedia = pg.pgTable('project_multimedia', {
  projectId: pg.integer('project_id'),
  multimediaId: pg.integer('multimedia_id'),
});
const dialect = new pg.PgDialect();
let userId = 'owner';
let failCreate = false;
const modules = [];
const assignments = [];
const slugs = new Set(['multimedia-module']); // A previously used name must not block creation.
const db = {
  select() {
    let table;
    let params;
    const query = {
      from(value) { table = value; return query; },
      where(condition) { params = dialect.sqlToQuery(condition).params; return query; },
      limit() { return query; },
      then(resolve, reject) {
        const rows = table === project ? params[0] === 15 && params[1] === 'owner' ? [{ id: 15 }] : []
          : table === multimedia ? modules.filter(row => row.id === params[0] && row.userId === params[1])
          : table === projectMultimedia ? assignments.filter(row => row.projectId === params[0] && row.multimediaId === params[1]) : [];
        return Promise.resolve(rows).then(resolve, reject);
      },
    };
    return query;
  },
  insert(table) {
    return { values(value) { return { async returning() {
      if (table === multimedia) {
        if (failCreate) throw Error('Mock storage failure');
        if (slugs.has(value.slug)) throw Object.assign(Error('Duplicate slug'), { code: '23505' });
        slugs.add(value.slug);
        const row = { id: modules.length + 1, ...value };
        modules.push(row);
        return [row];
      }
      assert.equal(table, projectMultimedia);
      assignments.push(value);
      return [value];
    } }; } };
  },
};
function load(file) {
  const exports = {};
  const dependencies = {
    'next/server': { NextResponse: { json: (body, options = {}) => ({ status: options.status ?? 200, body }) } },
    '@/libraries/auth': { auth: async () => userId ? { user: { id: userId } } : null },
    '@/libraries/db/client': { db },
    '@/libraries/services/project/install-project-modules': {},
    '@/libraries/schema/multimedia': { multimedia },
    '@/libraries/schema/project': { project, projectMultimedia },
    '@/libraries/schema/threed': {},
    '@/libraries/schema/traffic': {},
    'drizzle-orm': orm,
    'node:crypto': require('node:crypto'),
  };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    exports,
    URL,
    console: { error() {} },
    require(name) { assert(name in dependencies, 'Unmocked dependency: ' + name); return dependencies[name]; },
  });
  return exports;
}
const create = load('src/app/api/multimedia/route.ts').POST;
const assign = load('src/app/api/project/modules/route.ts').POST;
const request = (body, projectId = 15) => ({ url: `https://fixture.invalid/api/project/modules?projectId=${projectId}`, json: async () => body });

(async () => {
  const name = 'Multimedia Module';
  for (let i = 0; i < 2; i++) {
    const result = await create(request({ name }));
    assert.equal(result.status, 200, 'Repeated module names must create separate identities');
    assert.equal(result.body.data.name, name);
    assert.notEqual(result.body.data.slug, 'multimedia-module');
    assert.equal(result.body.data.userId, 'owner');
    assert.equal(result.body.data.isPublic, false);
    const added = await assign(request({ type: 'multimedia', moduleId: result.body.data.id }));
    assert.equal(added.status, 200);
    assert.equal(added.body.data.userId, 'owner');
    assert.equal(added.body.data.projectId, 15);
  }
  assert.notEqual(modules[0].slug, modules[1].slug);
  assert.equal((await assign(request({ type: 'multimedia', moduleId: 1 }))).status, 409);
  assert.equal((await assign(request({ type: 'multimedia', moduleId: 1 }, 99))).status, 404);
  userId = 'other-owner';
  const other = await create(request({ name }));
  assert.equal(other.status, 200, 'Another owner can reuse the display name');
  userId = 'owner';
  assert.equal((await assign(request({ type: 'multimedia', moduleId: other.body.data.id }))).status, 404);
  const before = modules.length;
  for (const invalid of [undefined, '', '   ', 123, {}]) assert.equal((await create(request({ name: invalid }))).status, 400);
  userId = null;
  assert.equal((await create(request({ name }))).status, 401);
  assert.equal((await assign(request({ type: 'multimedia', moduleId: 1 }))).status, 401);
  assert.equal(modules.length, before, 'Rejected writes never reach persistence');
  userId = 'owner';

  failCreate = true;
  const failed = await create(request({ name }));
  assert.equal(failed.status, 500);
  assert.equal(modules.length, before);

  // Exercise the actual editor and dialog callbacks without loading any live catalogs.
  const editor = {};
  const writes = [];
  const notices = [];
  const busy = [];
  const statuses = [];
  let confirm = false;
  let confirmStatus = true;
  const jsx = (type, props) => ({ type, props });
  const symbols = new Proxy({}, { get: (_, key) => key });
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/admin/projects/ProjectModulesEditor.tsx', 'utf8'), {
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText, {
    exports: editor,
    window: { confirm: () => confirm },
    sessionStorage: {
      getItem: () => JSON.stringify({
        threed_module_1: true,
        multimedia_module_1: true,
        traffic_module_1: true,
      }),
    },
    FormData: class {
      constructor(values) { this.values = values; }
      get(key) { return this.values[key]; }
    },
    require(id) {
      if (id === 'react/jsx-runtime') return { jsx, jsxs: jsx };
      if (id === 'react') return { useState: value => [typeof value === 'function' ? value() : value, () => {}] };
      if (id === '@/libraries/services/project/project-templates') return { PROJECT_MODULE_TYPES: ['threed', 'multimedia', 'traffic'] };
      if (id === '@/components/ui/toast') return { useToast: () => ({ showToast: message => notices.push(message) }) };
      assert(!id.endsWith('CRUD'), 'Asset catalogs belong to their dedicated Admin routes');
      if (id.startsWith('@/components/') || id === 'lucide-react') return symbols;
      throw new Error('Unexpected dependency ' + id);
    },
    fetch: async (url, options) => {
      writes.push([url, options.method, JSON.parse(options.body)]);
      return {
        ok: true,
        json: async () => ({
          success: true,
          data: {
            id: confirmStatus ? 1 : 2,
            isActive: false,
          },
        }),
      };
    },
  });
  let changes = editor.emptyProjectModuleChanges();
  const render = (moduleChanges = {}, allTypes = false) => editor.ProjectModulesEditor({
    projectId: 15,
    userId: 'owner',
    modules: {
      threed: allTypes ? [modules[0]] : [],
      multimedia: [modules[0]],
      traffic: allTypes ? [modules[0]] : [],
    },
    enabled: {
      multimedia: true,
      threed: allTypes,
      traffic: allTypes,
    },
    moduleChanges,
    changes,
    disabled: false,
    onChange: next => { changes = next; },
    onStatusChange: (...args) => statuses.push(args),
    onStatusBusyChange: value => busy.push(value),
  });
  function nodes(value) {
    if (Array.isArray(value)) return value.flatMap(nodes);
    return value?.props ? [value, ...nodes(value.props.children)] : [];
  }
  const dialog = (tree) => {
    const trigger = nodes(tree).find(item => item.type?.name === 'AddModule');
    return trigger.type(trigger.props);
  };
  const submit = (tree, type, inputName) => nodes(dialog(tree)).find(item => item.type === 'form').props.onSubmit({
    currentTarget: {
      type,
      name: inputName,
      description: 'Project audio',
    },
    preventDefault() {},
    stopPropagation() {},
  });
  const removal = tree => nodes(tree).find(item => item.props.children === 'Remove from Project');
  const undo = label => nodes(render()).find(item => item.props['aria-label'] === label).props.onClick();

  // Each Module opens its own assignments first. Only the links to the
  // dedicated catalogs leave this editor, preserving its draft in this tab.
  const groupSizes = {
    threed: 9,
    multimedia: 4,
    traffic: 8,
  };
  const tree = nodes(render({}, true));
  assert.equal(tree.filter(item => item.type === 'a').length, 0);
  const panels = tree.filter(item => item.type?.name === 'ModuleAssets');
  assert.equal(panels.length, 3);
  for (const panel of panels) {
    const type = panel.props.type;
    const tabs = panel.type(panel.props);
    assert.equal(tabs.props.defaultValue, 'assets');
    const children = nodes(tabs);
    const assignments = children.find(item => item.type === 'ProjectAssetManager');
    assert.equal(assignments.props.moduleType, type);
    assert.equal(assignments.props.projectId, 15);
    assert.equal(assignments.props.moduleId, 1);
    assert.equal(assignments.props.userId, 'owner');
    const links = children.filter(item => item.type === 'a');
    assert.equal(new Set(links.map(link => link.props.href)).size, groupSizes[type]);
    for (const { props } of links) {
      assert(props.href.startsWith('/admin/' + type + '/'));
      assert(fs.existsSync('src/app' + props.href + '/page.tsx'), 'Missing catalog ' + props.href);
      assert.equal(props.target, '_blank');
      assert.equal(props.rel, 'noopener noreferrer');
    }
  }

  const switching = render({ multimedia: false });
  assert.equal(removal(switching).props.disabled, true);
  submit(switching, 'multimedia', name);
  submit(render(), 'multimedia', '  ');
  submit(render(), 'multimedia', 'x'.repeat(256));
  assert.equal(changes.moduleAdditions.length, 0);
  submit(render(), 'multimedia', '  ' + name + ' ');
  submit(render(), 'traffic', 'New traffic');
  assert.deepEqual({ ...changes.moduleAdditions[0] }, {
    type: 'multimedia',
    name,
    description: 'Project audio',
  });
  assert.equal(changes.moduleAdditions[1].type, 'traffic', 'Add is available for a previously disabled type');
  const rows = nodes(render());
  assert(rows.findIndex(item => item.props['aria-label'] === 'Actions for ' + name)
    < rows.findIndex(item => item.props['aria-label'] === 'Undo adding ' + name), 'Assigned Modules appear before additions');
  removal(render()).props.onSelect();
  assert.deepEqual({ ...changes.moduleRemovals[0] }, {
    type: 'multimedia',
    moduleId: 1,
  });
  undo('Undo adding ' + name);
  assert.equal(changes.moduleAdditions.length, 1);
  assert.equal(changes.moduleRemovals.length, 1);
  undo('Undo removing ' + name);
  assert.equal(changes.moduleRemovals.length, 0);
  assert.equal(writes.length, 0, 'Assignment changes must stay in the parent draft until Save Changes');

  const status = nodes(render()).find(item => item.type === 'DropdownMenuItem' && item.props.children[0] === 'Deactivate');
  status.props.onSelect();
  assert.equal(writes.length, 0, 'Canceled global status action cannot write');
  confirm = true;
  confirmStatus = false;
  status.props.onSelect();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(statuses, [], 'Mismatched responses cannot change a displayed Module');
  assert.match(notices.at(-1), /could not be confirmed/);
  confirmStatus = true;
  status.props.onSelect();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(statuses, [['multimedia', 1, false]]);
  assert.deepEqual(busy, [true, false, true, false]);
  assert.equal(writes.length, 2, 'No full Project reload after a Module status action');
  assert.deepEqual(writes.at(-1), ['/api/multimedia?id=1', 'PATCH', { isActive: false }]);
  assert.equal(changes.moduleAdditions[0].name, 'New traffic', 'Independent status change keeps the pending Project draft');
  console.log('PASS Multimedia Module creation, assignment guards, 21 Admin catalogs, Project draft staging and undo, independent status updates (mock DB/HTTP).');
})().catch(error => { console.error(error); process.exitCode = 1; });
