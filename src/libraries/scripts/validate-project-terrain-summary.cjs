// Exercise the Admin disclosure and the production parser with in-memory HTTP responses.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { Children } = require('react');

const file = 'src/components/admin/projects/ProjectTerrainSummary.tsx';
const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
  },
});
const requests = [];
const ref = { current: null };
let state, dispose;
const dependencies = {
  'react/jsx-runtime': require('react/jsx-runtime'),
  react: {
    useState(initial) {
      state ??= initial;
      return [state, next => { state = next; }];
    },
    useRef: () => ref,
    useEffect: effect => { dispose ??= effect(); },
  },
  '@/components/ui/button': { Button: 'button' },
  '@/components/threed/terrains/TerrainSummary': { TerrainSummary: 'terrain-summary' },
  '@/libraries/services/threed/terrains/terrain-core': require('../services/threed/terrains/terrain-core.ts'),
};
const component = {};
vm.runInNewContext(outputText, {
  exports: component,
  AbortController,
  require: name => dependencies[name],
  fetch(url, options) {
    const { promise, resolve } = Promise.withResolvers();
    requests.push({
      url,
      options,
      resolve,
    });
    return promise;
  },
}, { filename: file });

const render = () => component.ProjectTerrainSummary({ projectId: 20 });
const find = type => Children.toArray(render().props.children).find(node => node.type === type)?.props;
const toggle = open => render().props.onToggle({ currentTarget: { open } });
const reload = () => find('button').onClick();
const reply = async (terrain, overrides = {}, status = 200) => {
  requests.at(-1).resolve({
    ok: status === 200,
    status,
    json: async () => ({
      success: true,
      projectContext: {
        projectId: 20,
        canEdit: true,
        terrain,
        ...overrides,
      },
    }),
  });
  await new Promise(resolve => setImmediate(resolve));
};

const placement = {
  id: '7c056edf-805e-453b-a826-3aae0c3b0bc7',
  threedId: 15,
  terrainId: 8,
  terrainRevision: 2,
  centerXM: 3,
  centerZM: -2,
  rotationYDeg: 10,
  scale: 1,
};
const assigned = {
  name: 'Garden',
  placement,
  definition: {
    formatVersion: 1,
    widthM: 8,
    lengthM: 7,
    columns: 2,
    rows: 2,
    heightsM: [0, 0, 0, 0],
    appearance: {
      color: '#2f7040',
      site: {
        centerXM: 3,
        centerZM: -2,
        rotationYDeg: 10,
        scale: 1,
        perimeter: {
          centerXM: 1,
          centerZM: 2,
          rotationYDeg: 73,
          widthM: 32,
          lengthM: 28,
        },
      },
    },
  },
};

(async () => {
  assert.equal(render().type, 'details');
  assert(find('summary'));
  assert.equal(find('button').type, 'button', 'Reload must never submit the Project form');
  toggle(false);
  assert.equal(requests.length, 0);
  toggle(true);
  assert.equal(find('p').role, 'status');
  assert.equal(find('button')['aria-disabled'], true);
  reload();
  assert.equal(requests.length, 1);
  await reply(assigned);
  const summary = find('terrain-summary');
  assert.deepEqual(summary.surface, assigned, 'Preserve the pinned revision and projected map perimeter');
  assert.equal(summary.checkLatest, true);
  assert.equal(summary.label, 'Assigned');
  toggle(false);
  toggle(true);
  assert.equal(requests.length, 1, 'Keep the result on re-render and reopen');

  reload();
  assert(!find('terrain-summary'));
  await reply(null);
  assert.match(find('p').children, /No active Terrain is assigned/);
  for (const failure of [
    () => reply(assigned, {}, 403),
    () => reply(assigned, { canEdit: false }),
    () => reply(assigned, { projectId: 21 }),
    () => reply(undefined),
    () => reply({ ...assigned, definition: {} }),
    () => reply(assigned, {}, 500),
  ]) {
    reload();
    await failure();
    assert.equal(find('p').role, 'alert');
    assert.equal(find('button').children, 'Retry');
    assert(!find('terrain-summary'));
  }
  reload();
  await reply(assigned);
  assert.equal(find('terrain-summary').surface.placement.terrainRevision, 2);

  reload();
  dispose();
  assert(requests.at(-1).options.signal.aborted);
  await reply(assigned);
  assert(!find('terrain-summary'), 'Do not publish a late result after leaving the Project');
  for (const { url, options } of requests) {
    assert.equal(url, '/api/map/threed?projectId=20&terrainOnly=true');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.method ?? 'GET', 'GET');
    assert.equal(options.body, undefined);
  }
  console.log('PASS Admin Project Terrain disclosure, owner and Project checks, pinned perimeter, retry, cancellation and read-only requests.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
