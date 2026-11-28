// Real Model policies and PATCH handler, with owner/database boundaries mocked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const compile = source => ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  cache.set(file, exports);
  vm.runInNewContext(compile(fs.readFileSync(file, 'utf8')), {
    exports,
    require(name) {
      if (!name.startsWith('.')) return require(name);
      const target = path.resolve(path.dirname(file), name);
      return load(target.endsWith('.ts') ? target : target + '.ts');
    },
  });
  return exports;
}
const core = load('src/libraries/services/threed/models/project-model-instance-core.ts');
const plain = value => JSON.parse(JSON.stringify(value));
const initial = {
  id: 42,
  projectId: 15,
  userId: 'owner',
  markerType: 'models',
  markerId: 'radio-instance',
  sourceAssetId: 20,
  name: 'Radio',
  positionX: '1.000',
  positionY: '2.000',
  positionZ: '3.000',
  metadata: {
    transformLocked: true,
    retained: 'keep',
  },
  data: {
    scaleMultiplier: 1,
    rotationYInstance: 0,
  },
};
assert.deepEqual(plain(core.parseUpdateProjectModelInstance({ transformLocked: false })), { transformLocked: false });
for (const value of ['false', 1, null]) assert.throws(() => core.parseUpdateProjectModelInstance({ transformLocked: value }));
assert.throws(() => core.parseUpdateProjectModelInstance({ metadata: { transformLocked: false } }));
assert(core.isProjectModelCanvasLocked({ placementRole: 'environment' }));
assert(!core.isProjectModelTransformLocked({ placementRole: 'environment' }));
for (const update of [{ positionX: 5 }, { rotationY: 1 }, { scaleMultiplier: 2 }, { transformLocked: false, positionZ: 5 }]) {
  assert.throws(() => core.assertProjectModelTransformUpdate(initial, update), core.ProjectModelTransformLockedError);
}
core.assertProjectModelTransformUpdate(initial, { instanceName: 'Renamed', isVisible: false });
core.assertProjectModelTransformUpdate(initial, { positionX: 1, scaleMultiplier: 1 });
assert.throws(() => core.assertProjectModelTransformUpdate({ ...initial, metadata: { placementRole: 'environment' } }, { positionX: 9, canvasEdit: true }));
core.assertProjectModelTransformUpdate({ ...initial, metadata: { placementRole: 'environment' } }, { positionX: 9 });
const snapshot = { ...initial, metadata: { transformLocked: false, unrelated: 'retained' }, positionSource: 'asset' };
assert.equal(core.projectModelSnapshotLock(initial, snapshot).transformLocked, true);
assert.equal(core.projectModelSnapshotLock(initial, snapshot).unrelated, 'retained');
assert.throws(() => core.projectModelSnapshotLock(initial, { ...snapshot, positionX: 8 }));
const ball = { ...initial, metadata: { transformLocked: true, physicsMode: 'ball' } };
assert.equal(core.projectModelSnapshotLock(ball, { ...snapshot, positionX: 8, positionSource: 'runtime' }).transformLocked, true);
assert.throws(() => core.projectModelSnapshotLock(ball, { ...snapshot, data: { scaleMultiplier: 2 }, positionSource: 'runtime' }));

const copySource = {
  ...initial,
  threedId: 4,
  isActive: true,
  isVisible: true,
  data: { scale: '0.25', scaleMultiplier: 1.5375, rotationX: .25, rotationY: '45', rotationYInstance: 1.3, rotationZ: -.1 },
  metadata: {
    transformLocked: true,
    collisionMode: 'triangle-surface',
    assemblyPlacement: { requestId: 'assembly-request' },
    physicsSensorCuboids: [{ id: 'source-sensor' }],
  },
};
const copy = core.createProjectModelCopyRequest(15, copySource, [copySource], 4);
assert.deepEqual(plain(copy), {
  projectId: 15, threedId: 4, modelId: 20, copyFromMarkerId: 42, instanceName: 'Radio (Copy)',
  positionX: 5.5, positionY: 2, positionZ: 3,
});
assert.throws(() => core.createProjectModelCopyRequest(15, { ...copySource, id: undefined }, [], 0));
const existingCopy = { ...copySource, id: 43, markerId: 'radio-copy', positionX: copy.positionX };
assert.equal(core.createProjectModelCopyRequest(15, copySource, [copySource, existingCopy], 4).positionX, -3.5);
assert.equal(core.createProjectModelCopyRequest(15, { ...copySource, name: 'A'.repeat(120) }, [], 0).instanceName.length, 120);
const environmentCopy = core.readProjectModelCopySettings({ ...copySource, metadata: { placementRole: 'environment' } });
assert.equal(environmentCopy.placementRole, 'environment');
assert.equal(environmentCopy.metadata.collisionMode, 'triangle-surface');
console.log('PASS Model copy request identifies the saved placement and finds a separate position.');

const source = ts.createSourceFile('route.ts', fs.readFileSync('src/app/api/project/threed-markers/route.ts', 'utf8'), ts.ScriptTarget.Latest, true);
const declaration = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'updateProjectMarker');
let stored = structuredClone(initial);
let authenticated = true;
let owned = true;
let fail = false;
let updates = 0;
const order = [];
const table = new Proxy({}, { get: (_, key) => String(key) });
const context = {
  ...core,
  CharacterPhysicsInputError: class extends Error {},
  ProjectBedPlacementInputError: class extends Error {},
  ProjectPlantingPlacementInputError: class extends Error {},
  ProjectCharacterPlacementInputError: class extends Error {},
  ProjectFarmBotPlacementInputError: class extends Error {},
  Date,
  Number,
  console: { error() {} },
  auth: async () => authenticated ? { user: { id: 'owner' } } : null,
  readJsonBody: async request => request.body,
  // Deliberately stale unlocked cache; authorization and the transaction must read current state.
  readOwnedProjectMarker: async () => owned ? { ...stored, metadata: {} } : null,
  requireOwnedProject: async () => owned ? { id: 15 } : null,
  getMarkerGeographicValues: () => ({ latitude: 1, longitude: 2, altitude: 3 }),
  projectThreedMarkers: table,
  eq: (field, value) => [field, value],
  and: (...values) => values,
  sql: (strings, ...values) => ({ strings, values }),
  refreshModelMarkerData: data => ({ ...data }),
  readCurrentMarkerModel: async () => { order.push('source'); return {}; },
  NextResponse: { json: (body, options) => ({ body, status: options?.status ?? 200 }) },
  db: {
    async transaction(callback) {
      const working = structuredClone(stored);
      const tx = {
        execute: async statement => { assert.equal(statement.values[0], 'project-threed-markers:15'); order.push('advisory'); },
        select() {
          const query = {
            from: () => query,
            where(predicate) {
              assert.deepEqual(plain(predicate), [['id', 42], ['projectId', 15], ['userId', 'owner'], ['markerType', 'models']]);
              return query;
            },
            limit: () => query,
            for: async mode => { assert.equal(mode, 'update'); order.push('row'); return [working]; },
          };
          return query;
        },
        update: () => ({
          set: values => ({
            where: () => ({
              returning: async () => {
                order.push('write');
                if (fail) throw Error('Mock write failed');
                Object.assign(working, values);
                updates++;
                return [working];
              },
            }),
          }),
        }),
      };
      const result = await callback(tx);
      stored = working;
      return result;
    },
  },
};
const patch = vm.runInNewContext(compile(declaration.getText(source) + '\nupdateProjectMarker;'), context);
const request = body => patch({ body }, 42);
(async () => {
  assert.equal((await request({ positionX: 9, canvasEdit: true })).status, 409);
  assert.equal(updates, 0);
  assert.equal((await request({ transformLocked: false, positionX: 9 })).status, 409);
  order.length = 0;
  assert.equal((await request({ transformLocked: false })).status, 200);
  assert.deepEqual(order, ['advisory', 'row', 'source', 'write']);
  assert.equal(stored.metadata.transformLocked, false);
  assert.equal(stored.metadata.retained, 'keep');
  assert.equal(stored.positionX, '1.000');
  assert.equal((await request({ positionX: 9, scaleMultiplier: 2, canvasEdit: true })).status, 200);
  assert.equal(stored.positionX, '9.000');
  assert.equal(stored.data.scaleMultiplier, 2);
  assert.equal((await request({ transformLocked: true })).status, 200);
  assert.equal((await request({ positionX: 10 })).status, 409);
  const before = structuredClone(stored);
  fail = true;
  assert.equal((await request({ transformLocked: false })).status, 500);
  assert.deepEqual(plain(stored), plain(before), 'Failure retains the lock');
  fail = false;
  owned = false;
  assert.equal((await request({ transformLocked: false })).status, 404);
  authenticated = false;
  assert.equal((await request({ transformLocked: false })).status, 401);
  console.log('PASS: actual Project Model lock parsing/PATCH, current-row lock enforcement, stale unlock/move rejection, metadata preservation, failure/owner guards, Environment canvas protection and runtime-ball snapshot policy. Mock persistence only.');

  const workspace = ts.createSourceFile('SceneWorkspace.tsx', fs.readFileSync('src/app/dashboard/scene/SceneWorkspace.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const workspaceComponent = workspace.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'UnifiedMapPageInner');
  const copyHandler = workspaceComponent.body.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'duplicateModelInstance');
  const { applyThreeDProjectClientTransaction } = load('src/libraries/services/threed/markers/project-marker-client-state-core.ts');
  let resolveCopy, posts = 0;
  let modelData = {
    threed: {
      raw: {
        projectThreedMarkers: [copySource],
        models: [{ id: 20, filePath: 'current.glb', rotationY: '10' }],
      },
    },
  };
  const copyContext = {
    selectedProjectId: '15', modelCopySource: copySource, placedMarkers: [copySource], loading: false, modelCopyBusy: false,
    projectSaveBusy: { current: false }, placingModelRef: { current: false }, designModelSaveBusy: { current: false },
    saveRequestRef: { current: 1 }, planImageProjectRef: { current: '15' }, planModelImages: { projectId: 0, images: {} },
    unconfirmedModelCopies: { current: new Set() }, showToastRef: { current() {} }, setPlacingModel() {},
    setData: update => { modelData = update(modelData); },
    createProjectModelCopyRequest: core.createProjectModelCopyRequest,
    applyThreeDProjectClientTransaction,
    ...load('src/libraries/services/threed/models/model-snapshot-assets.ts'),
    libraryModels: [],
    fetch: async (url, options) => {
      posts++;
      assert.equal(url, '/api/project/threed-markers');
      assert.equal(options.method, 'POST');
      const body = JSON.parse(options.body);
      assert.equal(body.modelId, 20);
      assert.equal(body.copyFromMarkerId, 42);
      assert.equal(body.scaleMultiplier, undefined, 'Copy must read the saved settings on the server');
      assert.equal(body.positionX, 4);
      return new Promise(resolve => { resolveCopy = resolve; });
    },
  };
  const duplicate = vm.runInNewContext(compile(copyHandler.getText(workspace) + '\nduplicateModelInstance;'), copyContext);
  const pending = duplicate();
  await duplicate();
  assert.equal(posts, 1);
  const created = {
    ...copySource,
    id: 51,
    markerId: 'models-copy',
    name: 'Radio (Copy)',
    positionX: '4.000',
    data: { scale: '0.375', scaleMultiplier: 1.9625 },
    metadata: {},
  };
  resolveCopy({ ok: true, status: 201, json: async () => ({ success: true, data: created }) });
  await pending;
  const rows = modelData.threed.raw.projectThreedMarkers;
  assert.equal(rows.length, 2);
  assert.equal(rows[0], copySource);
  assert.equal(rows[1].markerId, 'models-copy');
  assert.equal(rows[1].name, 'Radio (Copy)');
  assert.equal(rows[1].data.scale, '0.375', 'The persisted source base scale takes precedence over a stale client row');
  assert.equal(rows[1].data.scaleMultiplier, 1.9625);
  assert.equal(rows[1].data.filePath, 'current.glb');
  assert.equal(rows[1].data.rotationY, '10', 'A stale client override must not reappear when the server omits it');
  const lostResponse = duplicate();
  resolveCopy(null);
  await lostResponse;
  await duplicate();
  assert.equal(posts, 2, 'No second create from an unconfirmed response');
  assert(copyContext.unconfirmedModelCopies.current.has('15'));
  assert.equal(modelData.threed.raw.projectThreedMarkers.length, 2);
  console.log('PASS actual DetailsCard copy handler issues one placement POST, upserts a distinct marker, and guards an unconfirmed create.');
})().catch(error => { console.error(error); process.exitCode = 1; });

async function checkModelCopyPost() {
  const catalog = {
    id: 20,
    modelName: 'Radio',
    scale: '2.00',
    rotationY: '10.00',
    filePath: 'current.glb',
  };
  const original = {
    ...initial,
    threedId: 4,
    color: '#ccaabb',
    icon: 'radio',
    label: 'Calibrated radio',
    isVisible: false,
    isActive: true,
    data: {
      scale: '0.25',
      offsetX: '1.75',
      offsetY: '0.25',
      offsetZ: '-4.50',
      rotationY: '55.50',
      rotationX: 0.135798642,
      rotationYInstance: -1.4567890123,
      rotationZ: 0.6436784567,
      scaleMultiplier: 3.0876543219,
      defaultAnimation: 'Turn dial',
      animationSpeed: 1.375,
      animations: ['Turn dial', 'Tune'],
      filePath: 'retired.glb',
      projectMarkerId: 42,
      instanceId: 42,
      instanceName: 'Radio',
      positionX: '1.000',
    },
    metadata: {
      placementRole: 'object',
      collisionMode: 'box',
      physicsMode: 'ball',
      transformLocked: true,
      presentation: { cue: 'Maintenance' },
      assemblyPlacement: { requestId: 'source-assembly' },
      ballPhysics: { mass: 2, gravityScale: 1.2, friction: 0.4, restitution: 0.6, damping: 2 },
    },
  };
  const before = structuredClone(original);
  let sourceRow = original;
  const events = [];
  const assetTable = {};
  const markerTable = table;
  let lastInsert;
  const db = {
    async transaction(callback) {
      return callback({
        execute: async statement => {
          assert.equal(statement.values[0], 'project-threed-markers:15');
          events.push('advisory');
        },
        select() {
          let predicates;
          const query = {
            from(selected) { assert.equal(selected, markerTable); return query; },
            where(condition) { predicates = condition; return query; },
            limit(count) { assert.equal(count, 1); return query; },
            async for(mode) {
              assert.equal(mode, 'share');
              events.push('read-source');
              return sourceRow && predicates.every(([key, value]) => sourceRow[key] === value) ? [sourceRow] : [];
            },
          };
          return query;
        },
        insert(target) {
          if (target === assetTable) {
            events.push('assign');
            return { values: () => ({ onConflictDoUpdate() {} }) };
          }
          assert.equal(target, markerTable);
          events.push('insert-marker');
          return { values(row) {
            lastInsert = { ...row, id: 52 };
            return { returning: async () => [lastInsert] };
          } };
        },
      });
    },
  };
  const actualPost = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'POST');
  const scope = {
    ...context,
    ...core,
    db,
    exports: {},
    auth: async () => ({ user: { id: 'owner' } }),
    requireOwnedProject: async () => ({ id: 15 }),
    requireActiveThreeDAssignment: async () => ({ id: 4 }),
    readEligibleModel: async () => catalog,
    retryDisconnectedRead: read => read(),
    projectThreedMarkers: markerTable,
    projectAssets: assetTable,
    crypto: require('node:crypto'),
    getSafeDatabaseError: () => ({}),
    databaseConnectionDiagnostic: () => ({}),
  };
  vm.runInNewContext(compile(actualPost.getText(source)), scope);
  const create = extra => scope.exports.POST({
    body: { projectId: 15, threedId: 4, modelId: 20, positionX: 9, positionY: 2, positionZ: 3, ...extra },
  });
  const copy = () => create({
    copyFromMarkerId: original.id,
    instanceName: 'Radio (Copy)',
    scaleMultiplier: 1,
    rotationY: 0,
    metadata: { collisionMode: 'triangle-surface' },
    isVisible: true,
    isActive: false,
  });
  assert.equal((await copy()).status, 201);
  assert.deepEqual(events, ['advisory', 'read-source', 'assign', 'insert-marker']);
  const saved = lastInsert;
  assert.equal(saved.name, 'Radio (Copy)');
  assert.equal(saved.positionX, '9.000');
  assert.notEqual(saved.id, original.id);
  assert.notEqual(saved.markerId, original.markerId);
  assert.equal(saved.sourceAssetId, original.sourceAssetId);
  assert.equal(saved.isVisible, original.isVisible);
  assert.equal(saved.isActive, original.isActive);
  assert.equal(saved.color, original.color);
  assert.equal(saved.icon, original.icon);
  for (const key of ['scale', 'offsetX', 'offsetY', 'offsetZ', 'rotationY', 'scaleMultiplier', 'rotationX', 'rotationYInstance', 'rotationZ']) {
    assert.equal(Number(saved.data[key]), Number(original.data[key]), key);
  }
  assert.equal(saved.metadata.collisionMode, original.metadata.collisionMode);
  assert.equal(saved.metadata.physicsMode, 'ball');
  assert.deepEqual(plain(saved.metadata.ballPhysics), original.metadata.ballPhysics);
  assert.equal(saved.metadata.transformLocked, true);
  assert.equal(saved.label, original.label);
  assert.deepEqual(plain(saved.metadata.presentation), original.metadata.presentation);
  assert.equal(saved.metadata.assemblyPlacement, undefined);
  assert.equal(saved.data.defaultAnimation, original.data.defaultAnimation);
  assert.equal(saved.data.animationSpeed, original.data.animationSpeed);
  assert.deepEqual(plain(saved.data.animations), original.data.animations);
  assert.equal(saved.data.projectMarkerId, undefined);
  assert.equal(saved.data.instanceId, undefined);
  assert.equal(saved.data.instanceName, undefined);
  assert.equal(saved.data.positionX, undefined);
  assert.notEqual(saved.data.filePath, original.data.filePath);
  const { refreshModelMarkerData } = load('src/libraries/services/threed/models/model-snapshot-assets.ts');
  const { calculateThreeDModelInstanceScale } = load('src/libraries/services/threed/markers/model-visual-fit-core.ts');
  const reopened = refreshModelMarkerData(saved.data, saved.sourceAssetId, catalog);
  assert.equal(reopened.filePath, catalog.filePath);
  assert.equal(calculateThreeDModelInstanceScale(reopened.scale, reopened.scaleMultiplier), 0.25 * original.data.scaleMultiplier);
  assert.deepEqual(original, before);

  const volume = {
    id: 'model-volume',
    name: 'Entrance',
    behavior: 'counter',
    detection: 'movable-ball',
    groupId: 'source-score',
  };
  const sensor = {
    id: 'gate',
    name: 'Side gate',
    behavior: 'trigger',
    detection: 'model',
    direction: 'unidirectional',
    directionSpace: 'local',
    entrySide: 'negative-x',
    groupId: 'source-score',
    position: { x: 1.5, y: -2, z: 3 },
    width: 3.5,
    height: 2,
    depth: 1,
    rotationY: 0.875,
  };
  sourceRow = {
    ...original,
    metadata: {
      physicsMode: 'fixed',
      physicsVolumeSensor: volume,
      physicsSensorCuboids: [sensor],
    },
  };
  assert.equal((await copy()).status, 201);
  assert.equal(lastInsert.metadata.physicsMode, 'fixed');
  assert.deepEqual(plain(lastInsert.metadata.physicsVolumeSensor), volume);
  assert.deepEqual(plain(lastInsert.metadata.physicsSensorCuboids), [sensor]);
  assert.equal(sourceRow.metadata.physicsVolumeSensor.groupId, 'source-score');
  assert.equal(sourceRow.metadata.physicsSensorCuboids[0].groupId, 'source-score');

  for (const patch of [null, { id: 99 }, { projectId: 16 }, { userId: 'someone-else' }, { threedId: 9 }, { markerType: 'characters' }, { sourceAssetId: 33 }]) {
    sourceRow = patch && { ...original, ...patch };
    events.length = 0;
    const result = await copy();
    assert.equal(result.status, 404, JSON.stringify(result.body));
    assert.deepEqual(events, ['advisory', 'read-source'], 'Missing or out-of-scope sources are rejected before writes');
  }
  events.length = 0;
  assert.equal((await create({})).status, 201);
  assert.deepEqual(events, ['advisory', 'assign', 'insert-marker']);
  assert.equal(lastInsert.data.scaleMultiplier, 1);
  assert.equal(lastInsert.data.rotationYInstance, 0);
  assert.equal(lastInsert.isVisible, true);
  assert.equal(lastInsert.metadata.placementRole, 'object');
  console.log('PASS Model copy POST and reload preserve saved placement settings, transform lock, labels and Sensor Groups. Source scope, independent identity and ordinary placement verified with mocked persistence.');
}
checkModelCopyPost().catch(error => { console.error(error); process.exitCode = 1; });
