// Run the scoped GET handlers and their Drizzle joins against an in-memory fixture.
require('tsx/cjs');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { runInNewContext } = require('node:vm');
const orm = require('drizzle-orm');
const { drizzle } = require('drizzle-orm/pg-proxy');
const ts = require('typescript');
const schema = require('../schema');
const { DEFAULT_PROJECT_GROUND_MAP_TRANSFORM } = require('../services/threed/ground-maps/project-ground-map-core');

const fixture = new DatabaseSync(':memory:');
const reads = [];
const db = drizzle(async (sql, params) => {
  assert.match(sql, /^select /i);
  reads.push(sql);
  const query = fixture.prepare(sql);
  query.setReturnArrays(true);
  const bindings = Object.fromEntries(params.map((value, index) =>
    ['$' + (index + 1), typeof value === 'boolean' ? Number(value) : value]));
  return { rows: query.all(bindings) };
});

let viewer = 'owner';
const modules = {
  'drizzle-orm': orm,
  'next/server': { NextResponse: Response },
  '@/libraries/auth': { auth: async () => viewer ? { user: { id: viewer } } : null },
  '@/libraries/db/client': { db },
  '@/libraries/db/connection-diagnostics': { databaseConnectionDiagnostic: () => ({}) },
  '@/libraries/schema/project': schema,
  '@/libraries/schema/threed': schema,
  '@/libraries/services/project/project-grants': require('../services/project/project-grants'),
  '@/libraries/services/project/support-view': { readProjectSupportView: async () => ({ userId: 'owner' }) },
  '@/libraries/services/threed/markers/project-view-state-core': require('../services/threed/markers/project-view-state-core'),
  '@/libraries/services/threed/terrains/terrain-core': require('../services/threed/terrains/terrain-core'),
};

function loadRoute(route, database = db) {
  const exports = {};
  const { outputText } = ts.transpileModule(readFileSync(`src/app/api/${route}/route.ts`, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  runInNewContext(outputText, {
    exports,
    Buffer,
    URL,
    console,
    // Leave unrelated Scene and Admin services unavailable.
    require: name => name === '@/libraries/db/client' ? { db: database } : modules[name] ?? {},
  });
  return exports;
}

const readProject = loadRoute('map/threed').GET;
const readTerrain = loadRoute('threed/terrains').GET;

async function verifySaveLimits() {
  const { generateTerrainDefinition } = modules['@/libraries/services/threed/terrains/terrain-core'];
  let transactions = 0;
  const revisions = [];
  const tx = {
    select: () => tx,
    from: () => tx,
    where: () => tx,
    limit: () => tx,
    for: () => [{ id: 8 }],
    orderBy: () => ({ limit: () => [{ revision: 1 }] }),
    update: () => tx,
    set: () => tx,
    insert: table => ({
      values(row) {
        if (table === schema.threedTerrains) return { returning: () => [{ id: 10 }] };
        assert.equal(table, schema.threedTerrainRevisions);
        revisions.push(row);
      },
    }),
  };
  const { POST } = loadRoute('threed/terrains', {
    transaction(callback) {
      transactions++;
      return callback(tx);
    },
  });
  for (const existing of [false, true]) {
    const save = definition => POST({
      text: async () => JSON.stringify({
        name: 'Garden',
        definition,
        ...(existing && {
          terrainId: 8,
          expectedRevision: 1,
        }),
      }),
    });
    const before = transactions;
    for (const size of [130, 257, 258]) {
      for (const axis of ['columns', 'rows']) {
        const draft = generateTerrainDefinition(17, 800, 800,
          axis === 'columns' ? Math.min(size, 257) : 129,
          axis === 'rows' ? Math.min(size, 257) : 129);
        const response = await save({
          ...draft,
          [axis]: size,
        });
        assert.equal(response.status, 400);
        assert.match((await response.json()).error, size === 258 ? /257/ : /129/);
        assert.equal(transactions, before);
      }
    }
    const retry = generateTerrainDefinition(17, 800, 800, 129, 129);
    assert.equal((await save(retry)).status, 200);
    assert.equal(transactions, before + 1);
    assert.equal(revisions.at(-1).revision, existing ? 2 : 1);
    // Compare the wire payload across VM realms, including JSON normalization of negative zero.
    assert.equal(JSON.stringify(revisions.at(-1).heightsM), JSON.stringify(retry.heightsM));
  }
  assert.equal(revisions.length, 2);
  console.log('PASS: Terrain create and revision reject oversized axes before writes and accept 129 × 129 retries.');
}
const project = (id = 18, extra = '') => readProject({
  url: `https://fixture.invalid/api/map/threed?projectId=${id}&terrainOnly=true${extra}`,
});
const terrain = (id = 8, extra = '&summary=true') => readTerrain({
  nextUrl: new URL(`https://fixture.invalid/api/threed/terrains?id=${id}${extra}`),
});

function seed() {
  for (const table of [
    schema.User,
    schema.projectUserPermissions,
    schema.project,
    schema.projectAssets,
    schema.projectThreed,
    schema.projectTerrainPlacements,
    schema.threedTerrains,
    schema.threedTerrainRevisions,
  ]) {
    const fields = Object.values(orm.getTableColumns(table)).map(column => `"${column.name}"`);
    fixture.exec(`create table "${orm.getTableName(table)}" (${fields.join(', ')})`);
  }
  fixture.exec(`
    insert into "user" (id, is_active, is_deleted) values ('editor', 1, 0);
    insert into project_user_permissions (project_id, user_id, role) values (18, 'editor', 'editor');
    insert into project (id, user_id, is_public, meters_per_scene_unit) values (18, 'owner', 0, 0.5), (19, 'owner', 1, 1);
    insert into threed_terrains (id, user_id, name) values (8, 'owner', 'Garden'), (9, 'owner', 'Empty'), (10, 'other', 'Private');
    insert into threed_terrain_revisions (terrain_id, revision, format_version, width_m, length_m, columns, rows, heights_m, appearance) values
      (8, 2, 1, 12, 10, 2, 2, '[0,0,0,0]', '{"color":"#113355"}'),
      (8, 5, 1, 22, 20, 2, 2, '[0,0,0,0]', '{"color":"#779933","site":{"centerXM":1,"centerZM":2,"rotationYDeg":30,"scale":1.5}}'),
      (10, 7, 1, 1, 1, 2, 2, '[0,0,0,0]', '{"color":"#ffffff"}');
    insert into project_threed (project_id, user_id, threed_id, is_active) values (18, 'owner', 3, 1);
    insert into project_assets (project_id, user_id, module_id, module_type, asset_type, asset_id, is_active)
      values (18, 'owner', 3, 'threed', 'threed_terrains', 8, 1);
    insert into project_terrain_placements (id, project_id, user_id, threed_id, terrain_id, terrain_revision, center_x_m, center_z_m, rotation_y_deg, scale)
      values ('00000000-0000-4000-8000-000000000001', 18, 'owner', 3, 8, 2, 1, 2, 30, 1.5);
  `);
  const threeDViewState = {
    version: 1,
    savedAt: '2026-12-25T00:00:00Z',
    viewMode: '3d',
    panelHeight: 50,
    cameraMode: 'stationary',
    threeD: {
      cameraPosition: {
        x: 2,
        y: 3,
        z: 4,
      },
      cameraTarget: {
        x: 0,
        y: 0,
        z: 0,
      },
      activeLayers: [],
      environment: 'threed-default',
      autoRotate: false,
      showGrid: false,
      showGizmo: false,
      groundMap: {
        ...DEFAULT_PROJECT_GROUND_MAP_TRANSFORM,
        visualMode: 'image',
        groundMapId: 1,
        fitTerrain: true,
        centerX: 8,
        centerZ: -6,
        width: 120,
        length: 80,
        rotationY: 73,
      },
    },
  };
  fixture.prepare('update project set config = ? where id = 18').run(JSON.stringify({ threeDViewState }));
}

async function success(request) {
  const response = await request;
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  return response.json();
}

async function denied(request, status = 404) {
  const response = await request;
  assert.equal(response.status, status);
  const body = await response.json();
  assert.equal(body.success, false);
  assert.equal(body.projectContext, undefined);
  assert.equal(body.data, undefined);
}

async function verify() {
  await verifySaveLimits();
  seed();
  await denied(terrain(0), 400);
  await denied(project(0), 400);
  await denied(terrain(9));
  await denied(terrain(10));
  await denied(terrain(99));
  await denied(project(99));
  viewer = null;
  await denied(terrain(), 401);
  await denied(project(19));
  viewer = 'editor';
  await denied(terrain());
  await denied(project());
  await denied(project(19));
  await denied(project(18, '&support=active'));
  assert.doesNotMatch(reads.join('\n'), /heights_m|appearance|project_terrain_placements/);

  viewer = 'owner';
  reads.length = 0;
  assert.deepEqual(await success(terrain()), {
    success: true,
    data: {
      id: 8,
      name: 'Garden',
      revision: 5,
    },
  });
  assert.doesNotMatch(reads.join('\n'), /heights_m|appearance/);
  const full = await success(terrain(8, ''));
  assert.deepEqual(full.data.revisions.map(item => item.revision), [5, 2]);

  const transform = {
    centerXM: 1,
    centerZM: 2,
    rotationYDeg: 30,
    scale: 1.5,
  };
  const expected = {
    name: 'Garden',
    placement: {
      id: '00000000-0000-4000-8000-000000000001',
      threedId: 3,
      terrainId: 8,
      terrainRevision: 2,
      ...transform,
    },
    definition: {
      formatVersion: 1,
      widthM: 12,
      lengthM: 10,
      columns: 2,
      rows: 2,
      heightsM: [0, 0, 0, 0],
      appearance: {
        color: '#113355',
        site: {
          ...transform,
          perimeter: {
            centerXM: 4,
            centerZM: -3,
            widthM: 60,
            lengthM: 40,
            rotationYDeg: 73,
          },
        },
      },
    },
  };
  assert.deepEqual(await success(project()), {
    success: true,
    projectContext: {
      projectId: 18,
      canEdit: true,
      terrain: expected,
    },
  });
  assert.deepEqual(await success(project(19)), {
    success: true,
    projectContext: {
      projectId: 19,
      canEdit: true,
      terrain: null,
    },
  });
  fixture.exec('update project_terrain_placements set terrain_revision = 5');
  const revised = (await success(project())).projectContext.terrain;
  assert.equal(revised.placement.terrainRevision, 5);
  assert.deepEqual(revised.definition.appearance.site, transform, 'Admin site takes precedence over legacy map fit');
  for (const table of ['project_assets', 'project_threed']) {
    fixture.exec(`update ${table} set is_active = 0`);
    assert.equal((await success(project(18, '&includeInactive=true'))).projectContext.terrain, null);
    fixture.exec(`update ${table} set is_active = 1`);
  }
  fixture.exec("update threed_terrains set user_id = 'other' where id = 8");
  assert.equal((await success(project())).projectContext.terrain, null);
  console.log('PASS Terrain summary and Project Terrain reads, owner access, pinned revision, placement and active assignments.');
}

verify().finally(() => fixture.close()).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
