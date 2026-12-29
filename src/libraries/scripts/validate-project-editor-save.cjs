// Real route and Drizzle statements, isolated in-memory PostgreSQL and a fixture session.
require('tsx/cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const { getTableName, getTableColumns } = require('drizzle-orm');
const schema = require('@/libraries/schema');
const { projectCalibrationStamp } = require('@/libraries/services/project/editor-stamps');
const { projectConfigurationStamp } = require('@/libraries/services/project/configuration');
const { emptyOrganization } = require('@/libraries/services/project/organization');
const { resolveProjectWeatherLocation } = require('@/libraries/services/threed/project-weather-core');

async function setup(pg) {
  // Use the App's column names and types, including decimal precision and JSONB.
  for (const key of [
    'project',
    'threed',
    'traffic',
    'multimedia',
    'projectThreed',
    'projectTraffic',
    'projectMultimedia',
  ]) {
    const table = schema[key];
    const columns = Object.values(getTableColumns(table)).map(column => {
      const value = column.default;
      const fallback = value === undefined ? '' : ' default ' + (
        typeof value === 'string' ? "'" + value + "'" :
        typeof value !== 'object' ? String(value) :
        column.getSQLType() === 'jsonb' ? "'{}'::jsonb" : 'now()'
      );
      return '"' + column.name + '" ' + column.getSQLType() + (column.primary ? ' primary key' : '') + fallback;
    });
    await pg.exec('create table "' + getTableName(table) + '" (' + columns.join(', ') + ')');
  }
  await pg.exec(`
    create table "user" (id text primary key, is_active boolean default true, is_deleted boolean default false);
    insert into "user" (id) values ('owner'), ('editor'), ('other');
    create table project_user_permissions (project_id integer, user_id text, role text);
    create table project_threed_markers (
      id serial primary key, project_id integer, user_id text, position_x numeric, position_y numeric,
      position_z numeric, latitude numeric, longitude numeric, altitude numeric, updated_at timestamp
    );
  `);
  await pg.exec(fs.readFileSync('docs/releases/sql/project-organization-reviews.sql', 'utf8'));
}

async function verify(pg) {
  await setup(pg);
  const db = drizzle(pg);
  let actor = 'owner';
  const injected = {
    '@/libraries/auth': { auth: async () => actor ? { user: { id: actor } } : null },
    '@/libraries/db/client': { db },
    '@/libraries/services/threed/ground-maps/project-ground-map-storage': {},
  };
  function route(file) {
    const api = {};
    const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
    }).outputText;
    new Function('exports', 'require', js)(api, key => injected[key] ?? require(key));
    return api;
  }
  const api = route('src/app/api/project/route.ts');
  const moduleRoute = route('src/app/api/project/modules/route.ts');
  const origin = 'https://offline.invalid';
  const submit = async (method, body, status = 200, from = origin, id = 1) => {
    const response = await api[method](new Request(origin + '/api/project?id=' + id, {
      method,
      headers: {
        origin: from,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    }));
    const data = await response.json();
    assert.equal(response.status, status, method + ' returned ' + response.status + ' ' + data.error);
    return data;
  };
  const read = async () => {
    const response = await api.GET(new Request(origin + '/api/project?id=1'));
    assert.equal(response.status, 200);
    return (await response.json()).data;
  };
  const readModules = async () => {
    const response = await moduleRoute.GET(new Request(origin + '/api/project/modules?projectId=1'));
    assert.equal(response.status, 200);
    return (await response.json()).data;
  };
  const original = {
    name: 'Reading Room',
    modules: ['threed', 'multimedia'],
    organization: {
      ...emptyOrganization,
      revision: 0,
      client: 'Test client',
    },
    isPublic: true,
  };
  const created = await submit('POST', original);
  assert.equal(created.organization.revision, 1);
  assert.equal(created.data.id, 1);
  assert.equal(created.data.config.threeDViewState, undefined);
  await submit('POST', {
    ...original,
    isActive: false,
  }, 400);
  assert.equal((await db.select().from(schema.project)).length, 1);
  assert.equal((await db.select().from(schema.threed)).length, 1);
  await pg.exec(`
    insert into project_user_permissions values (1, 'editor', 'editor'), (1, 'other', 'contributor');
    update project set metadata = '{"kept":true}', origin_altitude = 12,
      config = config || '{"threeDEstimate":{"private":true},"threeDArchitecture":{"retained":true}}'::jsonb;
    insert into project_threed_markers(project_id,user_id,position_x,position_y,position_z)
      values (1,'owner',0,2,0), (1,'other',0,2,0), (2,'owner',0,2,0);
    insert into multimedia (id, user_id, name, is_active) values (90,'other','Foreign',true), (91,'owner','Inactive',false);
    insert into project_multimedia (project_id,user_id,multimedia_id) values (1,'owner',90), (1,'owner',91), (1,'other',1);
  `);
  assert.deepEqual((await readModules()).multimedia.map(row => row.id), [1]);
  const before = await read();
  const weather = {
    version: 1,
    latitude: 0,
    longitude: 0,
  };
  const request = {
    name: 'Two rooms',
    featured_image: '/images/rooms.png',
    expectedDetails: {
      name: before.name,
      featured_image: null,
    },
    configuration: {
      expected: projectConfigurationStamp(before.config),
      changes: {
        measurementUnits: 'metric',
        viewMode: 'design',
      },
    },
    coordinateCalibration: {
      pointA: {
        localX: 0,
        localZ: 0,
        latitude: 37,
        longitude: -122,
      },
      pointB: {
        localX: 100,
        localZ: 0,
        latitude: 37,
        longitude: -121.999,
      },
    },
    expectedCalibration: projectCalibrationStamp(before),
    weatherSettings: {
      expected: null,
      location: weather,
    },
    moduleChanges: { traffic: true },
    moduleAdditions: [{
      type: 'multimedia',
      name: 'New soundtrack',
      description: 'First take',
    }],
    moduleRemovals: [{
      type: 'threed',
      moduleId: 1,
    }],
    expectedModules: {
      threed: [1],
      traffic: [],
      multimedia: [1],
    },
    organization: {
      ...original.organization,
      revision: 1,
      favorite: true,
    },
  };
  const snapshot = async () => Promise.all([
    'project',
    'project_threed_markers',
    'project_organization',
    'threed',
    'traffic',
    'multimedia',
    'project_threed',
    'project_traffic',
    'project_multimedia',
  ].map(async key => (await pg.query('select * from ' + key + ' order by 1')).rows));
  const baseline = await snapshot();
  await submit('PATCH', request, 403, 'https://other.invalid');
  await submit('PATCH', request, 400, origin, '1a');
  actor = null;
  await submit('PATCH', request, 401);
  for (actor of ['editor', 'other']) {
    await submit('PATCH', request, 404);
    await submit('PATCH', { isPublic: false }, 404);
  }
  await submit('PATCH', { name: 'Forbidden' }, 404);
  actor = 'owner';
  for (const invalid of [
    { config: { unrestricted: true } },
    { expectedDetails: { name: 'Missing image' } },
    { coordinateCalibration: { pointA: request.coordinateCalibration.pointA } },
    { weatherSettings: { expected: null, location: { ...weather, latitude: 91 } } },
    { configuration: { ...request.configuration, changes: { threeDArchitecture: {} } } },
    { organization: { ...request.organization, ownerId: 'other' } },
    { moduleChanges: { multimedia: false } },
    { moduleAdditions: [{ type: 'threed', name: '  ' }] },
    { moduleRemovals: [...request.moduleRemovals, ...request.moduleRemovals] },
    { expectedModules: { threed: [] } },
  ]) await submit('PATCH', { ...request, ...invalid }, 400);
  for (const stale of [
    { expectedDetails: { ...request.expectedDetails, featured_image: '/changed.png' } },
    { expectedCalibration: { ...request.expectedCalibration, originAltitude: '1.000' } },
    { weatherSettings: { expected: weather, location: null } },
    { expectedModules: { ...request.expectedModules, traffic: [2] } },
    { moduleRemovals: [{ type: 'threed', moduleId: 99 }] },
    { moduleRemovals: [{ type: 'multimedia', moduleId: 90 }] },
    { moduleRemovals: [{ type: 'multimedia', moduleId: 91 }] },
    { organization: { ...request.organization, revision: 0 } },
  ]) await submit('PATCH', { ...request, ...stale }, 409);
  assert.deepEqual(await snapshot(), baseline, 'A late revision conflict rolls back every table, including GPS and new module links');

  const saved = await submit('PATCH', request);
  assert.equal(saved.markerCount, 1);
  const markers = (await pg.query('select * from project_threed_markers order by id')).rows;
  assert.equal(Number(markers[0].latitude), 37);
  assert.equal(markers[1].latitude, null);
  assert.equal(markers[2].latitude, null);
  assert.equal(saved.modules.threed.length, 0);
  assert.equal((await db.select().from(schema.threed)).length, 1, 'Removing an assignment preserves the Module');
  assert.equal(saved.modules.traffic.length, 1);
  assert.equal(saved.modules.multimedia.length, 2);
  assert.equal(saved.modules.multimedia[1].name, 'New soundtrack');
  assert.equal(saved.modules.multimedia[1].isPublic, false);
  assert.deepEqual(await readModules(), saved.modules);
  assert.equal(saved.organization.details.favorite, true);
  assert.equal(saved.organization.revision, 2);
  const reopened = await read();
  assert.deepEqual(reopened, saved.data);
  assert.deepEqual(reopened.metadata, {
    kept: true,
    featured_image: request.featured_image,
    weatherLocation: weather,
  });
  assert.equal(reopened.config.measurementUnits, 'metric');
  assert.equal(reopened.config.threeDArchitecture.retained, true);
  assert.equal(reopened.config.threeDEstimate, undefined);
  assert.equal((await db.select().from(schema.project))[0].config.threeDEstimate.private, true);
  await submit('PATCH', request, 409);
  const cleared = await submit('PATCH', {
    weatherSettings: {
      expected: weather,
      location: null,
    },
    moduleChanges: { traffic: false },
    expectedModules: { traffic: [saved.modules.traffic[0].id] },
  });
  assert.equal(cleared.modules.traffic.length, 0);
  assert.equal(cleared.data.metadata.weatherLocation, null);
  assert.equal(cleared.data.metadata.featured_image, request.featured_image);
  assert.equal(resolveProjectWeatherLocation(cleared.data.originLatitude, cleared.data.originLongitude, cleared.data.metadata).locationSource, 'project');
  const restored = await submit('PATCH', {
    moduleChanges: { traffic: true },
    expectedModules: { traffic: [] },
  });
  assert.equal(restored.modules.traffic[0].id, saved.modules.traffic[0].id);
  actor = 'editor';
  await submit('PATCH', {
    description: 'Edited by a collaborator',
    expectedDetails: { description: '' },
  });
  actor = 'owner';
  const changed = await submit('PATCH', {
    name: 'Updated title',
    expectedDetails: { name: 'Two rooms' },
  });
  assert.equal(changed.data.description, 'Edited by a collaborator');
  // Two tabs submit the same original assignment. Only the first save can create a Module.
  const concurrent = {
    moduleAdditions: [{
      type: 'threed',
      name: 'Another room',
    }],
    expectedModules: { threed: [] },
  };
  const race = await Promise.all([1, 2].map(() => api.PATCH(new Request(origin + '/api/project?id=1', {
    method: 'PATCH',
    headers: {
      origin,
      'content-type': 'application/json',
    },
    body: JSON.stringify(concurrent),
  }))));
  assert.deepEqual(race.map(response => response.status).sort(), [200, 409]);
  assert.equal((await readModules()).threed.length, 1);
  const finalState = await snapshot();
  await submit('PATCH', {
    isActive: false,
    organization: {
      ...request.organization,
      revision: 2,
    },
  }, 400);
  await pg.exec("update \"user\" set is_active=false where id='owner'");
  await submit('PATCH', { organization: { ...request.organization, revision: 2 } }, 400);
  assert.deepEqual(await snapshot(), finalState);
  console.log('PASS: Project creation, unified edits, calibration, Weather fallback, Module assignments, permissions, conflicts and rollback in isolated PostgreSQL.');
}

const pg = new PGlite();
verify(pg).catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => pg.close());
