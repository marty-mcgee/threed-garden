// The real POST handler and Drizzle copy queries run against an in-memory transaction.
// PostgreSQL lock scheduling, Blob storage and authentication are external boundaries.
require('tsx/cjs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { getTableColumns, getTableName } = require('drizzle-orm');
const { drizzle } = require('drizzle-orm/pg-proxy');
const schema = require('@/libraries/schema');
const groups = require('@/libraries/schema/threed/groups');
const { newDesign } = require('@/libraries/services/threed/design/document');

async function main() {
  const sql = new DatabaseSync(':memory:');
  sql.exec('pragma foreign_keys = on');
  const tables = [
    'User',
    'threedDuplicateReceipts', 'threedModelFiles', 'threedModelMaterialAssignments', 'threedModelCategoryAssignments',
    'threedModelAnimationAssignments', 'threedCharacters', 'threedCharacterModels', 'threedCharacterAnimationAssignments',
    'project', 'threed', 'projectThreed', 'projectMultimedia', 'projectTraffic', 'multimedia', 'traffic',
    'threedModelTextures', 'threedModels', 'threedLayers', 'threedWeatherLogs', 'trafficChpCases',
    'projectVersion', 'projectAssets', 'projectThreedMarkers', 'threedGroups', 'threedGroupDesignMembers', 'threedGroupModelMembers',
    'projectTerrainPlacements', 'threedTerrains', 'threedTerrainRevisions', 'threedGroundMaps',
    'threedDesigns', 'threedScenarios', 'threedSimulations', 'threedSimulationResults',
    'multimediaMedia', 'multimediaMediaProjects', 'multimediaLyrics', 'multimediaLyricsProjects', 'multimediaAlbums', 'threedMultimediaAlbums',
  ];
  for (const key of tables) {
    const table = schema[key] ?? groups[key] ?? require('@/libraries/schema/threed/album-associations')[key];
    const tableName = getTableName(table);
    const columns = Object.values(getTableColumns(table)).map(column => {
      const numericId = column.name === 'id' && column.primary && /serial|integer/i.test(column.getSQLType());
      let relation = '';
      if (column.name === 'source_project_id') relation = ' references project(id) on delete set null';
      if (column.name === 'project_id') relation = ' references project(id) on delete ' + (tableName === 'threed_designs' ? 'set null' : 'cascade');
      if (column.name === 'threed_id') relation = ' references threed(id) on delete cascade';
      return '"' + column.name + '" ' + (numericId ? 'integer primary key' : '') + relation;
    });
    sql.exec('create table "' + getTableName(table) + '" (' + columns.join(',') + ')');
  }
  sql.exec(`create unique index receipts on project(user_id, duplicate_request_key);
    create unique index object_receipts on threed_duplicate_receipts(user_id, request_key);
    create unique index texture_owner_path on threed_model_textures(user_id, file_path);
    create unique index scenario_slug on threed_scenarios(project_id, threed_id, slug);
    create unique index projection on threed_designs(user_id,create_key);
    create trigger placement_id after insert on project_terrain_placements when new.id is null
    begin update project_terrain_placements set id=lower(hex(randomblob(16))) where rowid=new.rowid; end;`);
  let actor = 'owner';
  let injectFailure = false;
  let interruptBeforeCommit = false;
  let loseCommitReceipt = false;
  const driver = drizzle(async (statement, parameters) => {
    const query = sql.prepare(statement.replace(/ for (share|update)$/i, '').replace(/\bdefault\b/gi, 'NULL')
      .replace(/\bILIKE\b/g, 'LIKE')
      .replace(/to_jsonb\("threed_models"\) ->> 'image_top_view_url'/g, '"threed_models"."image_top_view_url"'));
    query.setReturnArrays(true);
    const values = Object.fromEntries(parameters.map((v, i) => ['$' + (i + 1), typeof v === 'boolean' ? Number(v) : v]));
    const columns = query.columns();
    const rows = query.all(values).map(row => row.map((value, i) =>
      value !== null && (columns[i].name.startsWith('is_') || columns[i].name === 'used_by_characters') ? Boolean(value) : value));
    if (injectFailure && statement.startsWith('insert into "threed_designs"')) throw Error('fixture projection failure');
    return { rows };
  });
  driver.transaction = async (operation, config) => {
    if (config) assert.equal(config.isolationLevel, 'repeatable read');
    sql.exec('BEGIN');
    let result;
    try {
      result = await operation(driver);
      if (interruptBeforeCommit) {
        interruptBeforeCommit = false;
        throw Object.assign(new Error('fixture serialization conflict'), { code: '40001' });
      }
      sql.exec('COMMIT');
    } catch (error) {
      sql.exec('ROLLBACK');
      if (!injectFailure && !error.status && !error.code && error.constructor.name !== 'ProjectConfigurationConflict') console.error(error);
      throw error;
    }
    if (loseCommitReceipt) {
      loseCommitReceipt = false;
      throw new Error('fixture connection lost after commit');
    }
    return result;
  };
  function mock(specifier, exports) {
    const id = require.resolve(specifier);
    require.cache[id] = { id, loaded: true, exports };
  }
  const blobCopies = [], deletedBlobs = [];
  mock('@vercel/blob', { del: async url => deletedBlobs.push(url), copy: async (source, path) => {
    blobCopies.push({ source, path });
    return { url: 'https://fixture.public.blob.vercel-storage.com/' + path };
  } });
  mock('@/libraries/db/client', { db: driver });
  mock('@/libraries/auth', { auth: async () => actor ? { user: { id: actor } } : null });
  // Next supplies the server-only import marker in the deployed route.
  const NodeModule = require('node:module');
  const load = NodeModule._load;
  let POST;
  try {
    NodeModule._load = function(specifier, ...rest) {
      return specifier === 'server-only' ? {} : load.call(this, specifier, ...rest);
    };
    ({ POST } = require('@/app/api/project/duplicate/route'));
  } finally {
    NodeModule._load = load;
  }
  const send = value => POST(new Request('http://fixture/api/project/duplicate', { method: 'POST', body: JSON.stringify(value) }));
  const row = (query, ...params) => sql.prepare(query).get(...params);
  function seed(table, object) {
    const keys = Object.keys(object);
    const values = Object.values(object).map(value => typeof value === 'object' && value !== null ? JSON.stringify(value) : value);
    sql.prepare('insert into ' + table + '(' + keys.join(',') + ') values (' + keys.map(() => '?').join(',') + ')').run(...values);
  }
  const base = newDesign();
  base.nodes = [{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 3, z: 0 }, { id: 'c', x: 3, z: 3 }];
  base.walls = [{ id: 'wall', start: 'a', end: 'b', height: 2.4, thickness: 0.1, elevation: 0, levelId: 'ground' }];
  const sourceConfig = { measurementUnits: 'metric', threeDArchitecture: { version: 1, document: base } };
  seed('project', { id: 18, name: 'House', user_id: 'owner', is_public: 1, is_active: 1, config: sourceConfig, meters_per_scene_unit: '1', metadata: { featured_image: '/house.png' } });
  seed('threed', { id: 3, user_id: 'owner', project_id: 18, name: 'House module', is_active: 1 });
  seed('project_threed', { project_id: 18, user_id: 'owner', threed_id: 3, is_active: 1 });
  seed('threed_models', { id: 52, user_id: 'library-owner', is_active: 1, is_public: 1, is_library_item: 1, status: 'active' });
  seed('project_assets', { project_id: 18, user_id: 'owner', module_id: 3, module_type: 'threed', asset_type: 'threed_models', asset_id: 52, is_active: 1 });
  seed('project_threed_markers', { id: 74, marker_id: 'house-model', project_id: 18, user_id: 'owner', threed_id: 3, marker_type: 'models', source_asset_id: 52, position_x: '1.000', position_y: '0.000', position_z: '0.000', metadata: {}, data: {} });
  seed('threed_models', { id: 53, user_id: 'library-owner', is_active: 1, is_public: 1, is_library_item: 1, status: 'active' });
  seed('project_threed_markers', { id: 75, marker_id: 'legacy-marker-only', project_id: 18, user_id: 'owner', threed_id: 3, marker_type: 'models', source_asset_id: 53, metadata: {}, data: {} });
  seed('threed_ground_maps', { id: 2, project_id: 18, user_id: 'owner', file_path: 'fixture-ground.png' });
  seed('threed_terrains', { id: 4, name: 'Site', user_id: 'owner' });
  seed('threed_terrain_revisions', { terrain_id: 4, revision: 2 });
  seed('project_assets', { project_id: 18, user_id: 'owner', module_id: 3, module_type: 'threed', asset_type: 'threed_terrains', asset_id: 4, is_active: 1 });
  const placementId = randomUUID();
  seed('project_terrain_placements', { id: placementId, user_id: 'owner', project_id: 18, threed_id: 3, terrain_id: 4, terrain_revision: 2, center_x_m: 1, center_z_m: 2, rotation_y_deg: 0, scale: 1 });
  seed('multimedia_media', { id: 8, user_id: 'owner' });
  seed('multimedia_media_projects', { project_id: 18, media_id: 8 });
  seed('multimedia', { id: 5, user_id: 'owner', name: 'Reference library' });
  seed('project_multimedia', { project_id: 18, multimedia_id: 5, user_id: 'owner', is_active: 0 });
  for (const module_id of [5, 99]) {
    seed('project_assets', { project_id: 18, user_id: 'owner', module_type: 'multimedia', module_id, asset_type: 'multimedia_media', asset_id: 8, is_active: 1 });
  }
  seed('traffic', { id: 6, user_id: 'owner' });
  seed('project_traffic', { project_id: 18, traffic_id: 6, user_id: 'owner', is_active: 1 });
  seed('traffic_chp_cases', { id: 101, user_id: 'traffic-owner', is_active: 1, is_public: 1 });
  seed('traffic_chp_cases', { id: 102, user_id: 'owner', is_active: 0, is_public: 0 });
  for (const [asset_id, is_active] of [[101, 1], [102, 0]]) {
    seed('project_assets', { project_id: 18, user_id: 'owner', module_type: 'traffic', module_id: 6, asset_type: 'traffic_chp_cases', asset_id, is_active });
  }
  seed('threed_layers', { id: 27, user_id: 'owner' });
  seed('threed_weather_logs', { id: 44, user_id: 'owner' });
  for (const [asset_type, asset_id] of [['threed_layers', 27], ['threed_weather_logs', 44], ['threed_markers', 15]]) {
    seed('project_assets', { project_id: 18, user_id: 'owner', module_type: 'threed', module_id: 3, asset_type, asset_id, is_active: 0 });
  }
  seed('multimedia_lyrics', { id: 20, user_id: 'owner' });
  seed('multimedia_lyrics_projects', { project_id: 18, lyrics_id: 20 });
  seed('multimedia_albums', { id: 3, user_id: 'owner' });
  seed('threed_scenarios', { id: 2, project_id: 18, threed_id: 3, name: 'Study', user_id: 'owner' });
  seed('threed_multimedia_albums', { album_id: 3, entity_id: '2', module_type: 'scenario', sort_order: 1 });
  const definition = { version: 1, steps: [], observations: [] };
  seed('threed_simulations', { id: 3, project_id: 18, threed_id: 3, user_id: 'owner', definition });
  seed('threed_simulation_results', { project_id: 18, user_id: 'owner' });
  const edited = structuredClone(base);
  edited.nodes[1].x = 6;
  edited.version = 13;
  edited.stairs = [{ id: 'stairs', levelId: 'ground', anchor: 'c', direction: 90, startY: 0, endY: 1, width: 1, stepHeight: 0.2, stepLength: 0.3 }];
  const groupId = randomUUID();
  const input = {
    sourceProjectId: 18,
    name: "Marty's Project 18 v001",
    requestKey: randomUUID(),
    snapshot: {
      architecture: { version: 1, document: edited },
      estimate: {
        version: 1,
        rules: [],
        revisions: [],
        costs: {
          labor: '1200',
          equipment: '0',
          delivery: '0',
          tax: '0',
          overhead: '0',
          contingency: '0',
        },
      },
      markers: [{
        markerId: 'house-model', moduleType: 'models', assetId: 52, name: 'House', label: 'Entrance', icon: 'box', color: '#fff',
        position: { x: 6, y: 0, z: 0 }, isActive: true, isVisible: false,
        metadata: { collisionMode: 'triangle-surface', physicsVolumeSensor: false },
        data: { scale: '0.55', scaleMultiplier: 1.2375, rotationYInstance: 0.725 },
      }],
      viewState: { version: 1, savedAt: new Date().toISOString(), viewMode: 'design', panelHeight: 50, cameraMode: 'orbit', multimedia: { open: true, albumId: null, trackId: null, reference: { mediaId: 8 } } },
      groups: [{ id: groupId, name: 'Entrance', entityIds: ['wall', 'stairs'], markerIds: ['house-model'] }],
      terrain: { id: placementId, threedId: 3, terrainId: 4, terrainRevision: 2, centerXM: 9, centerZM: 2, rotationYDeg: 12.75, scale: 1.125 },
      expectedConfiguration: { savedAt: null, measurementUnits: 'metric' },
    },
  };
  interruptBeforeCommit = true;
  const { GET: listProjects } = require('@/app/api/admin/projects/route');
  const inventory = await (await listProjects()).json();
  assert.equal(inventory.rows.length, 1);
  assert.equal(inventory.rows[0].threed, 1);
  assert.equal(inventory.rows[0].multimedia, 0);
  assert.equal('config' in inventory.rows[0], false);
  actor = 'visitor';
  assert.deepEqual((await (await listProjects()).json()).rows, []);
  actor = null;
  assert.equal((await listProjects()).status, 401);
  actor = 'owner';
  const res = await send(input);
  const receipt = await res.json();
  assert.equal(res.status, 201, JSON.stringify(receipt));
  const id = receipt.data.projectId;
  assert.notEqual(id, 18);
  const copy = row('select * from project where id=?', id);
  assert.equal(copy.name, input.name);
  assert.equal(copy.is_public, 0);
  assert.equal(copy.source_project_id, 18);
  const settings = JSON.parse(copy.config);
  assert.equal(settings.threeDArchitecture.document.nodes[1].x, 6);
  assert.equal(settings.threeDEstimate.costs.labor, '1200');
  assert.equal(settings.threeDArchitecture.document.stairs.length, 1);
  assert.equal(settings.threeDViewState.multimedia.reference.mediaId, 8);
  assert.equal(row('select media_id from multimedia_media_projects where project_id=?', id).media_id, 8);
  assert.equal(row('select is_active from project_multimedia where project_id=?', id).is_active, 0);
  assert.equal(row('select traffic_id from project_traffic where project_id=?', id).traffic_id, 6);
  assert.equal(row("select is_active from project_assets where project_id=? and asset_type='traffic_chp_cases' and asset_id=101", id).is_active, 1);
  assert.equal(row("select is_active from project_assets where project_id=? and asset_type='traffic_chp_cases' and asset_id=102", id).is_active, 0);
  assert.equal(row("select count(*) as n from project_assets where project_id=? and asset_type in ('threed_layers','threed_weather_logs')", id).n, 2);
  assert.equal(row("select count(*) as n from project_assets where project_id=? and asset_type='threed_markers'", id).n, 0);
  assert.equal(row("select count(*) as n from project_assets where project_id=? and module_type='multimedia' and module_id=5", id).n, 1);
  assert.equal(row("select count(*) as n from project_assets where project_id=? and module_type='multimedia' and module_id=99", id).n, 0);
  assert.equal(row("select source_asset_id from project_threed_markers where project_id=? and marker_id='legacy-marker-only'", id).source_asset_id, 53);
  assert.equal(row('select lyrics_id from multimedia_lyrics_projects where project_id=?', id).lyrics_id, 20);
  const scenario = row('select id from threed_scenarios where project_id=?', id);
  assert.notEqual(scenario.id, 2);
  assert.equal(row("select album_id from threed_multimedia_albums where entity_id=? and module_type='scenario'", String(scenario.id)).album_id, 3);
  assert.deepEqual(JSON.parse(row('select definition from threed_simulations where project_id=?', id).definition), definition);
  assert.equal(row('select count(*) as n from threed_group_design_members where project_id=?', id).n, 2);
  assert.equal(row('select marker_id from threed_group_model_members where project_id=?', id).marker_id, 'house-model');
  const marker = row("select * from project_threed_markers where project_id=? and marker_id='house-model'", id);
  assert.notEqual(marker.threed_id, 3);
  assert.notEqual(marker.id, 74);
  assert.equal(marker.source_asset_id, 52);
  assert.equal(Number(marker.position_x), 6);
  assert.equal(marker.label, 'Entrance');
  assert.equal(marker.is_visible, 0);
  assert.deepEqual(JSON.parse(marker.data), input.snapshot.markers[0].data);
  assert.deepEqual(JSON.parse(marker.metadata), input.snapshot.markers[0].metadata);
  const terrain = row('select * from project_terrain_placements where project_id=?', id);
  assert.notEqual(terrain.id, placementId);
  assert.equal(terrain.terrain_revision, 2);
  assert.equal(terrain.center_x_m, 9);
  assert.equal(terrain.rotation_y_deg, 12.75);
  assert.equal(terrain.scale, 1.125);
  assert.equal(row('select file_path from threed_ground_maps where project_id=?', id).file_path, 'fixture-ground.png');
  assert.equal(row('select count(*) as n from threed_simulation_results where project_id=?', id).n, 0);
  assert.equal(JSON.parse(row('select document from threed_designs where project_id=?', id).document).nodes[1].x, 6);
  assert.deepEqual(JSON.parse(row('select config from project where id=18').config), sourceConfig);
  assert.equal(row('select position_x from project_threed_markers where id=74').position_x, '1.000');
  sql.prepare("update project set name='Later rename' where id=?").run(id);
  const replay = await send(input);
  assert.equal(replay.status, 200);
  assert.deepEqual((await replay.json()).data, receipt.data);
  assert.equal((await send({ ...input, name: 'Different' })).status, 409);
  const stale = structuredClone(input);
  stale.requestKey = randomUUID();
  stale.snapshot.expectedConfiguration.measurementUnits = 'imperial';
  assert.equal((await send(stale)).status, 409);
  // A foreign public asset can change access after its assignment. A version
  // must recheck availability, expose no catalog details and roll back cleanly.
  for (const [table, field, id] of [
    ['traffic_chp_cases', 'is_public', 101],
    ['traffic_chp_cases', 'is_active', 101],
    ['threed_models', 'is_library_item', 52],
    ['threed_models', 'is_public', 53],
  ]) {
    sql.prepare(`update ${table} set ${field}=0 where id=?`).run(id);
    const rejected = await send({ ...input, requestKey: randomUUID() });
    assert.equal(rejected.status, 409);
    assert.match((await rejected.json()).error, /^A source Project asset is unavailable for copying\./);
    sql.prepare(`update ${table} set ${field}=1 where id=?`).run(id);
  }
  sql.exec("update multimedia set user_id='other' where id=5");
  const inaccessibleModule = await send({ ...input, requestKey: randomUUID() });
  assert.equal(inaccessibleModule.status, 409);
  assert.match((await inaccessibleModule.json()).error, /source Project Module is unavailable/);
  sql.exec("update multimedia set user_id='owner' where id=5");
  injectFailure = true;
  assert.equal((await send({ ...input, requestKey: randomUUID() })).status, 500);
  injectFailure = false;
  assert.equal(row('select count(*) as n from project').n, 2);
  assert.equal(row('select count(*) as n from project_threed_markers').n, 4);
  actor = 'visitor';
  assert.equal((await send(input)).status, 404);
  actor = null;
  assert.equal((await send(input)).status, 401);
  actor = 'owner';
  seed('project', { id: 30, user_id: 'owner', config: { projectSetup: { viewMode: 'design' } } });
  const blankRequest = { sourceProjectId: 30, name: 'Blank copy', requestKey: randomUUID() };
  loseCommitReceipt = true;
  assert.equal((await send(blankRequest)).status, 500);
  const empty = await send(blankRequest);
  assert.equal(empty.status, 200);
  assert.equal(row('select count(*) as n from project where source_project_id=30').n, 1);
  const emptyId = (await empty.json()).data.projectId;
  assert.deepEqual(JSON.parse(row('select config from project where id=?', emptyId).config), { projectSetup: { viewMode: 'design' } });
  const { expectedConfiguration, ...versionData } = input.snapshot;
  seed('user', { id: 'owner', is_active: 1, is_deleted: 0 });
  seed('project_version', {
    id: 88,
    project_id: 18,
    owner_id: 'owner',
    snapshot: {
      version: 1,
      metersPerSceneUnit: 1,
      ...versionData,
    },
  });
  const recover = {
    sourceProjectId: 18,
    name: 'Recovered House',
    requestKey: randomUUID(),
    recovery: {
      versionId: 88,
      expectedConfiguration,
    },
  };
  assert.equal((await send({ ...recover, snapshot: input.snapshot })).status, 400);
  assert.equal((await send({ ...recover, sourceProjectId: 30 })).status, 404);
  const staleRecovery = structuredClone(recover);
  staleRecovery.recovery.expectedConfiguration.measurementUnits = 'imperial';
  assert.equal((await send(staleRecovery)).status, 409);
  sql.exec("update user set is_active=0 where id='owner'");
  assert.equal((await send(recover)).status, 404);
  sql.exec("update user set is_active=1 where id='owner'");
  sql.exec("update project set meters_per_scene_unit='2' where id=18");
  assert.equal((await send(recover)).status, 409);
  sql.exec("update project set meters_per_scene_unit='1' where id=18");
  const sourceBeforeRecovery = row('select * from project where id=18');
  const versionBeforeRecovery = row('select * from project_version where id=88');
  const placementsBeforeRecovery = sql.prepare('select * from project_threed_markers where project_id=18 order by id').all();
  actor = 'visitor';
  assert.equal((await send(recover)).status, 404);
  actor = 'owner';
  const recovered = await send(recover);
  assert.equal(recovered.status, 201);
  const recoveredId = (await recovered.json()).data.projectId;
  assert.equal((await (await send(recover)).json()).data.projectId, recoveredId);
  const restored = row('select * from project where id=?', recoveredId);
  assert.notEqual(recoveredId, recover.sourceProjectId);
  assert.equal(restored.source_project_id, recover.sourceProjectId);
  assert.equal(restored.user_id, 'owner');
  assert.deepEqual(row('select * from project where id=18'), sourceBeforeRecovery);
  assert.deepEqual(row('select * from project_version where id=88'), versionBeforeRecovery);
  assert.deepEqual(sql.prepare('select * from project_threed_markers where project_id=18 order by id').all(), placementsBeforeRecovery);
  assert.equal(restored.is_public, 0);
  assert.equal(JSON.parse(restored.config).threeDArchitecture.document.nodes[1].x, 6);
  assert.equal(row('select count(*) as n from project_threed_markers where project_id=?', recoveredId).n, 1);
  assert.deepEqual(JSON.parse(row('select config from project where id=18').config), sourceConfig);
  sql.exec('delete from project where id=18');
  assert.equal(row('select source_project_id from project where id=?', id).source_project_id, null);
  assert.equal(row('select name from threed where id=?', marker.threed_id).name, 'House module');
  assert.equal(row("select count(*) as n from project_threed_markers where project_id=? and marker_id='house-model'", id).n, 1);
  assert.equal(row('select file_path from threed_ground_maps where project_id=?', id).file_path, 'fixture-ground.png');
  const { POST: duplicateObject } = require('@/app/api/threed/duplicate/route');
  // Replay the same request after migrating a renamed v0.38.0 destination
  // whose original Project has since been deleted.
  const migrated = row('select request_hash from threed_duplicate_receipts where request_key=?', input.requestKey);
  assert.equal(migrated.request_hash.length, 64);
  sql.prepare('delete from threed_duplicate_receipts where request_key=?').run(input.requestKey);
  sql.prepare('update project set duplicate_request_key=?, duplicate_request_hash=? where id=?').run(input.requestKey, migrated.request_hash, id);
  const migration = require('node:fs').readFileSync('docs/releases/sql/threed-object-duplication.sql', 'utf8');
  sql.exec(migration.match(/INSERT INTO threed_duplicate_receipts[\s\S]*?DO NOTHING;/)[0]);
  assert.equal((await (await send(input)).json()).data.projectId, id);
  const scenarioSetup = { version: 1, kind: 'soccer', environmentMarkerId: 'field-marker', sensorGroupId: 'goals',
    simulationIds: [7, 8, 9, 10], parallelWithPrevious: [1, 3] };
  seed('threed_scenarios', { id: 501, project_id: id, threed_id: marker.threed_id, user_id: 'owner',
    name: 'Soccer Run + Kick', slug: 'soccer-run-kick', description: 'Saved field drill', setup: scenarioSetup, is_active: 1 });
  const scenarioCopy = { kind: 'scenario', sourceId: 501, name: 'Soccer Run + Kick (Copy)', requestKey: randomUUID() };
  const sendScenario = (body = scenarioCopy) => duplicateObject(new Request('http://fixture/api/threed/duplicate', {
    method: 'POST', body: JSON.stringify(body),
  }));
  actor = null;
  assert.equal((await sendScenario()).status, 401);
  actor = 'other';
  assert.equal((await sendScenario()).status, 404);
  actor = 'owner';
  loseCommitReceipt = true;
  assert.equal((await sendScenario()).status, 503);
  const scenarioRetry = await sendScenario();
  assert.equal(scenarioRetry.status, 200);
  const copiedScenario = (await scenarioRetry.json()).id;
  assert.notEqual(copiedScenario, 501);
  const scenarioRecord = row('select * from threed_scenarios where id=?', copiedScenario);
  assert.deepEqual(JSON.parse(scenarioRecord.setup), scenarioSetup);
  assert.equal(scenarioRecord.description, 'Saved field drill');
  assert.equal(scenarioRecord.project_id, id);
  assert.equal(scenarioRecord.threed_id, marker.threed_id);
  assert.equal(scenarioRecord.is_active, 1);
  assert.equal(row('select slug from threed_scenarios where id=501').slug, 'soccer-run-kick');
  assert.equal(row("select count(*) as n from threed_scenarios where name=?", scenarioCopy.name).n, 1);
  assert.equal((await sendScenario({ ...scenarioCopy, name: 'Different copy' })).status, 409);
  const another = await sendScenario({ ...scenarioCopy, requestKey: randomUUID() });
  assert.equal(another.status, 201);
  assert.notEqual((await another.json()).id, copiedScenario);
  const collision = await duplicateObject(new Request('http://fixture/api/threed/duplicate', {
    method: 'POST', body: JSON.stringify({ kind: 'terrain', name: input.name, sourceId: 18, requestKey: input.requestKey }),
  }));
  assert.equal(collision.status, 409);
  seed('threed_models', { id: 110, user_id: 'owner', model_name: 'Door', main_model_file_id: 120, is_public: 1, scale: '2.50', rotation_y: '37.25', offset_z: '-1.25' });
  seed('threed_model_files', { id: 120, model_id: 110, user_id: 'owner', file_path: '/door.glb' });
  seed('threed_characters', { id: 110, user_id: 'owner', character_id: 'guide', model_id: 110, scale: '0.75', scale_multiplier: '1.50', color_tint: '#abcdef', movement_pattern: 'patrol' });
  seed('threed_character_animation_assignments', { character_id: 110, user_id: 'owner', mode: 'disabled', action_key: 'walk' });
  seed('threed_terrains', { id: 110, user_id: 'owner' });
  const appearance = { display: { showWater: false }, camera: { target: [1, 2, 3] } };
  seed('threed_terrain_revisions', { terrain_id: 110, revision: 5, heights_m: [0, 1, 2, 3], appearance });
  const terrainRequest = {
    kind: 'terrain',
    sourceId: 110,
    name: 'Reviewed Terrain',
    requestKey: randomUUID(),
    terrainRevision: 5,
  };
  const sendTerrain = (changes = {}) => duplicateObject(new Request('http://fixture/api/threed/duplicate', {
    method: 'POST',
    body: JSON.stringify({ ...terrainRequest, ...changes }),
  }));
  for (const terrainRevision of [0, -1, 1.5, 2147483648, '5', null]) {
    assert.equal((await sendTerrain({ terrainRevision })).status, 400);
  }
  assert.equal((await sendTerrain({ kind: 'model' })).status, 400);
  const reviewed = await sendTerrain();
  assert.equal(reviewed.status, 201);
  const reviewedId = (await reviewed.json()).id;
  seed('threed_terrain_revisions', { terrain_id: 110, revision: 6, heights_m: [4, 5, 6, 7] });
  const readSurface = id => JSON.parse(row('select heights_m from threed_terrain_revisions where terrain_id=? and revision=1', id).heights_m);
  const terrainReplay = await sendTerrain();
  assert.equal(terrainReplay.status, 200);
  assert.deepEqual(await terrainReplay.json(), { id: reviewedId, created: false });
  assert.deepEqual(readSurface(reviewedId), [0, 1, 2, 3]);
  const freshKey = randomUUID();
  const beforeStale = row('select count(*) as n from threed_terrains').n;
  const missingRevision = await sendTerrain({ requestKey: freshKey, terrainRevision: 4 });
  assert.equal(missingRevision.status, 409);
  assert.match((await missingRevision.json()).error, /refresh/i);
  assert.equal(row('select count(*) as n from threed_terrains').n, beforeStale);
  assert.equal(row('select count(*) as n from threed_duplicate_receipts where request_key=?', freshKey).n, 0);
  const pinnedTerrain = await sendTerrain({ requestKey: randomUUID() });
  assert.equal(pinnedTerrain.status, 201);
  const pinnedId = (await pinnedTerrain.json()).id;
  assert.deepEqual(readSurface(pinnedId), [0, 1, 2, 3]);
  assert.deepEqual(JSON.parse(row('select appearance from threed_terrain_revisions where terrain_id=?', pinnedId).appearance), appearance);
  const refreshed = await sendTerrain({ requestKey: freshKey, terrainRevision: 6 });
  assert.equal(refreshed.status, 201);
  assert.deepEqual(readSurface((await refreshed.json()).id), [4, 5, 6, 7]);
  const textureUrl = 'https://fixture.public.blob.vercel-storage.com/threed/users/owner/textures/source/wood.png';
  seed('threed_model_textures', { id: 110, user_id: 'owner', file_name: 'wood.png', file_path: textureUrl, mime_type: 'image/png' });
  for (const kind of ['model', 'character', 'terrain', 'texture']) {
    const body = { kind, sourceId: 110, name: 'Alternative', requestKey: randomUUID() };
    const call = () => duplicateObject(new Request('http://fixture/api/threed/duplicate', { method: 'POST', body: JSON.stringify(body) }));
    const response = await call();
    assert.equal(response.status, 201);
    const { id } = await response.json();
    assert.notEqual(id, 110);
    assert.equal((await (await call()).json()).id, id);
    if (kind === 'model') {
      const file = row('select id, file_path from threed_model_files where model_id=?', id);
      assert.notEqual(file.id, 120);
      assert.equal(file.file_path, '/door.glb');
      assert.equal(row('select main_model_file_id from threed_models where id=?', id).main_model_file_id, file.id);
      assert.deepEqual(row('select scale, rotation_y, offset_z from threed_models where id=?', id),
        row('select scale, rotation_y, offset_z from threed_models where id=110'));
    } else if (kind === 'character') {
      assert.notEqual(row('select character_id from threed_characters where id=?', id).character_id, 'guide');
      assert.equal(row('select mode from threed_character_animation_assignments where character_id=?', id).mode, 'disabled');
      assert.deepEqual(row('select scale, scale_multiplier, color_tint, movement_pattern from threed_characters where id=?', id),
        row('select scale, scale_multiplier, color_tint, movement_pattern from threed_characters where id=110'));
    } else {
      if (kind === 'texture') {
        assert.equal(blobCopies.length, 1);
        assert.equal(blobCopies[0].source, textureUrl);
        assert.ok(blobCopies[0].path.startsWith('threed/users/owner/textures/copies/'));
        assert.notEqual(row('select file_path from threed_model_textures where id=?', id).file_path, textureUrl);
      } else {
        assert.equal(row('select revision from threed_terrain_revisions where terrain_id=?', id).revision, 1);
        assert.deepEqual(readSurface(id), [4, 5, 6, 7], 'Admin duplication without a revision still copies latest.');
      }
    }
    actor = 'visitor';
    assert.equal((await call()).status, 404);
    actor = 'owner';
  }
  const { GET: listCharacters } = require('@/app/api/threed/characters/route');
  const list = (query = '') => listCharacters(new Request(`http://fixture/api/threed/characters?${query}`));
  const publishModel = (id, values = {}) => seed('threed_models', {
    id, user_id: 'owner', model_name: 'Public Model', model_type: 'fbx',
    is_active: 1, status: 'active', is_public: 1, is_library_item: 1,
    metadata: { privateNotes: 'owner notes' }, ...values,
  });
  const publishCharacter = (id, values = {}) => seed('threed_characters', {
    id, user_id: 'owner', character_id: `character-${id}`, name: `Character ${id}`,
    model_id: 301, is_active: 1, status: 'active', visible: 1,
    description: 'private description', follow_target: 'private target',
    ...values,
  });
  publishModel(301, { used_by_characters: 1, main_model_file_id: 401 });
  seed('threed_model_files', { id: 401, model_id: 301, user_id: 'owner', file_path: '/farmer.fbx', file_type: 'model' });
  publishCharacter(501, { name: 'Farmer Kate', is_movable: 1 });
  publishCharacter(502, { name: 'Unrelated owner', user_id: 'someone-else' });
  publishCharacter(503, { name: 'Hidden Character', visible: 0 });
  publishCharacter(504, { name: 'Private Copy', metadata: { libraryVisibility: 'private' } });
  publishCharacter(505, { name: 'Inactive Character', is_active: 0 });
  publishModel(304, { used_by_characters: 1, main_model_file_id: 499 });
  publishCharacter(506, { name: 'Broken rig', model_id: 304 });

  actor = null;
  assert.equal((await list('scope=library')).status, 401);
  actor = 'visitor';
  const library = await (await list('scope=library&limit=1')).json();
  assert.equal(library.pagination.total, 1);
  assert.equal(library.data[0].name, 'Farmer Kate');
  assert.equal(library.data[0].canManage, false);
  assert.equal(library.data[0].libraryAccess.runtime, 'ecctrl');
  for (const field of ['description', 'followTarget', 'userId', 'metadata', 'model']) {
    assert.equal(field in library.data[0], false, field);
  }
  assert.deepEqual((await (await list('scope=library&search=private%20description')).json()).data, []);
  assert.deepEqual((await (await list()).json()).data, [], 'Admin list remains owned');
  assert.equal((await list('id=501')).status, 404, 'Public template detail stays private');

  const submitPublic = (kind, sourceId, requestKey = randomUUID()) => duplicateObject(new Request('http://fixture/api/threed/duplicate', {
    method: 'POST', body: JSON.stringify({ kind, sourceId, name: 'New Library Copy', requestKey }),
  }));
  for (const id of [502, 503, 504, 505, 506]) {
    assert.equal((await submitPublic('character', id)).status, 404);
  }
  const characterKey = randomUUID();
  const publicCharacterCopy = await submitPublic('character', 501, characterKey);
  assert.equal(publicCharacterCopy.status, 201);
  const characterId = (await publicCharacterCopy.json()).id;
  assert.equal((await (await submitPublic('character', 501, characterKey)).json()).id, characterId);
  const copiedCharacter = row('select * from threed_characters where id=?', characterId);
  assert.equal(copiedCharacter.user_id, 'visitor');
  assert.equal(copiedCharacter.model_id, 301);
  assert.equal(copiedCharacter.follow_target, null);
  assert.equal(copiedCharacter.description, null);
  assert.equal((await (await list(`id=${characterId}`)).json()).data.model.metadata.privateNotes, undefined);
  assert.equal((await (await list('scope=library&search=New%20Library')).json()).data[0].canManage, true);

  publishModel(302, { main_model_file_id: 402 });
  seed('threed_model_files', { id: 402, model_id: 302, user_id: 'owner', file_path: '/shed.fbx', file_type: 'model' });
  seed('threed_model_files', { id: 403, model_id: 302, user_id: 'someone-else', file_path: '/other.fbx', file_type: 'model' });
  seed('threed_model_material_assignments', { user_id: 'owner', model_id: 302, texture_id: 110, target_key: 'shed:wall', channel: 'baseColor' });
  publishModel(303, { is_library_item: 0 });
  assert.equal((await submitPublic('model', 303)).status, 404);
  for (let index = 0; index < 2; index++) {
    const response = await submitPublic('model', 302);
    assert.equal(response.status, 201);
    const modelId = (await response.json()).id;
    const model = row('select * from threed_models where id=?', modelId);
    assert.equal(model.user_id, 'visitor');
    assert.equal(model.is_public, 0);
    assert.equal(JSON.parse(model.metadata).privateNotes, undefined);
    assert.equal(row('select count(*) as n from threed_model_files where model_id=?', modelId).n, 1);
    assert.deepEqual({ ...row('select user_id, file_path from threed_model_files where id=?', model.main_model_file_id) },
      { user_id: 'visitor', file_path: '/shed.fbx' });
    const material = row('select user_id, texture_id from threed_model_material_assignments where model_id=?', modelId);
    assert.equal(material.user_id, 'visitor');
    assert.notEqual(material.texture_id, 110);
    assert.equal(row('select file_path from threed_model_textures where id=?', material.texture_id).file_path, textureUrl);
  }
  assert.equal(row("select count(*) as n from threed_model_textures where user_id='visitor'").n, 1);
  actor = 'another-user';
  assert.equal((await list(`id=${characterId}`)).status, 404);
  assert.equal((await submitPublic('character', characterId)).status, 404);
  assert.equal((await (await list('scope=library&search=New%20Library')).json()).pagination.total, 0);
  const { DELETE: deleteTexture } = require('@/app/api/threed/model-textures/route');
  const removeTexture = id => deleteTexture(new Request(`http://fixture/api/threed/model-textures?id=${id}`, { method: 'DELETE' }));
  const sharedTexture = row("select id from threed_model_textures where user_id='visitor'").id;
  sql.exec('delete from threed_model_material_assignments where texture_id=110');
  actor = 'owner';
  assert.equal((await removeTexture(110)).status, 200);
  assert.deepEqual(deletedBlobs, [], 'Owner deletion retains the published Texture used by the copy');
  actor = 'visitor';
  assert.equal((await removeTexture(sharedTexture)).status, 409, 'The copy still uses the Texture');
  sql.prepare('delete from threed_model_material_assignments where texture_id=?').run(sharedTexture);
  assert.equal((await removeTexture(sharedTexture)).status, 200);
  assert.deepEqual(deletedBlobs, [], 'The copied Texture cannot delete a source-owned blob');
  console.log('PASS: Public Library Character access and copies, Model copies with owned Texture assignments, private-source exclusion, and safe readback.');

  sql.close();
  console.log('PASS: Project duplication POST, captured Design and Model, Group, pinned Terrain, Media, Ground Map, projection, source isolation, rollback, retry, access and setup-only copy (offline SQLite fixture).');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
