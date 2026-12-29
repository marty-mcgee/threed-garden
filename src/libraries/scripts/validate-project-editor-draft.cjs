// Offline only. Exercise the actual editor helpers with an in-memory HTTP boundary.
require('tsx/cjs');
const assert = require('node:assert/strict');
const {
  newProject,
  projectDraft,
  projectRequest,
  dirtyTabs,
  retainNewerEdits,
  EditorValidationError,
} = require('@/components/admin/projects/project-editor-draft');
const {
  loadProject,
  saveProject,
  ProjectSaveError,
} = require('@/components/admin/projects/project-editor-requests');
const { projectConfigurationPatch } = require('@/libraries/services/project/configuration');
const { emptyOrganization } = require('@/libraries/services/project/organization');

const owner = 'fixture-owner';
const id = 17;
const setting = {
  version: 1,
  latitude: 39.3,
  longitude: -123.5,
};
const project = {
  ...newProject(owner).project,
  id,
  name: 'Reading Room',
  description: null,
  metadata: { weatherLocation: setting },
  config: {
    measurementUnits: 'imperial',
    threeDArchitecture: { untouched: true },
  },
};
const organization = {
  projectId: id,
  revision: 4,
  details: {
    ...emptyOrganization,
    tags: [
      'Reading',
      'X'.repeat(32),
    ],
  },
};
const modules = {
  threed: [{
    id: 5,
    isActive: true,
    name: 'Workspace',
  }],
  multimedia: [],
  traffic: [],
};
const weather = {
  projectId: id,
  providerConfigured: false,
  locationSource: 'weather',
  location: setting,
  setting,
};
const signal = new AbortController().signal;
const requests = [];
const projectURL = '/api/project?id=' + id;
const moduleURL = '/api/project/modules?projectId=' + id;
const weatherURL = '/api/project/weather/settings?projectId=' + id;
const organizationURL = '/api/project/organization?ids=' + id;
const ok = data => ({
  success: true,
  data,
});

function mock(responses) {
  requests.length = 0;
  globalThis.fetch = async (url, init) => {
    requests.push({
      url,
      method: init.method,
      body: init.body && JSON.parse(init.body),
    });
    if (!Object.hasOwn(responses, url)) throw new Error('Unexpected request ' + url);
    const result = responses[url];
    if (result instanceof Error) throw result;
    return result instanceof Response ? result : Response.json(result);
  };
}

async function run() {
  const creating = newProject(owner);
  const blank = projectDraft(creating);
  const draft = structuredClone(blank);
  const build = () => projectRequest(creating, blank, draft);
  assert.throws(build, error => error instanceof EditorValidationError && error.tab === 'setup');
  draft.details.name = 'New Room';
  assert.deepEqual(build().modules, ['threed']);
  const tabsFor = update => {
    const changed = structuredClone(blank);
    update(changed);
    const flags = dirtyTabs(blank, changed);
    return Object.keys(flags).filter(key => flags[key]);
  };
  assert.deepEqual(tabsFor(value => { value.configuration.measurementUnits = 'metric'; }), ['setup']);
  assert.deepEqual(tabsFor(value => { value.moduleChanges.threed = false; }), ['setup']);
  assert.deepEqual(tabsFor(value => { value.configuration.viewMode = '2d'; }), ['advanced']);
  assert.deepEqual(tabsFor(value => { value.organization.favorite = true; }), ['options']);
  assert.deepEqual(tabsFor(value => { value.assignments.moduleAdditions.push({ type: 'traffic' }); }), ['modules']);
  draft.configuration.metaTags.tags.push({
    name: 'og:image',
    content: 'missing-url',
  });
  assert.throws(build, error => error instanceof EditorValidationError &&
    error.tab === 'advanced' && error.selector.includes('og:image'));
  draft.configuration.metaTags.tags.pop();
  draft.moduleChanges.threed = false;
  draft.moduleChanges.multimedia = true;
  draft.configuration.measurementUnits = 'metric';
  draft.weather.latitude = '0';
  assert.throws(build, error => error instanceof EditorValidationError && error.tab === 'advanced' &&
    error.selector.includes('#weather-settings') && /Weather coordinates/.test(error.message));
  draft.weather.longitude = '0';
  draft.organization.client = 'Sample';
  const create = build();
  assert.deepEqual(create.modules, ['multimedia']);
  assert.equal(create.isPublic, false);
  assert.equal(create.organization.revision, 0);
  assert.equal(create.weatherLocation.latitude, 0);
  assert.equal(create.weatherLocation.longitude, 0);
  const patch = projectConfigurationPatch(creating.project.config, create.configuration);
  assert.equal(patch.measurementUnits, 'metric');
  assert(!('threeDViewState' in patch || 'threeDArchitecture' in patch || 'config' in create));
  mock({
    '/api/project': {
      ...ok({
        ...project,
        name: create.name,
      }),
      organization: {
        projectId: id,
        revision: 1,
        details: {
          ...emptyOrganization,
          client: 'Sample',
        },
      },
    },
  });
  assert.equal((await saveProject(creating, create, signal)).project.id, id);
  assert.deepEqual(requests, [{
    url: '/api/project',
    method: 'POST',
    body: create,
  }]);
  mock({ '/api/project': new Error('lost response') });
  await assert.rejects(saveProject(creating, create, signal), /Check All Projects/);
  assert.equal(requests.length, 1);

  mock({
    [projectURL]: ok({
      ...project,
      userId: 'other-owner',
    }),
  });
  await assert.rejects(loadProject(id, owner, signal), /owner/);
  assert.equal(requests.length, 1);
  mock({
    [projectURL]: ok(project),
    [moduleURL]: ok(modules),
    [weatherURL]: ok(weather),
    [organizationURL]: [organization],
  });
  const data = await loadProject(id, owner, signal);
  assert.equal(requests.length, 4);
  assert(requests.every(request => request.method === 'GET'));
  const saved = projectDraft(data);
  const edit = structuredClone(saved);
  const request = () => projectRequest(data, saved, edit);
  assert.deepEqual(request(), {});
  assert(Object.values(dirtyTabs(saved, edit)).every(value => !value));
  assert(saved.details.featured_image, 'Showcase image may be displayed without persisting it');
  edit.details.featured_image = 'http://invalid.example/file.png';
  assert.throws(request, /HTTPS/);
  edit.details.featured_image = '';
  edit.details.description = 'Reading and study';
  edit.configuration.measurementUnits = 'metric';
  edit.configuration.showGrid = true;
  edit.weather = {
    latitude: '14',
    longitude: '24',
  };
  edit.organization.favorite = true;
  assert.deepEqual(request().organization.tags, organization.details.tags, 'Separating spaces do not count towards tag length');
  edit.organization.tags = 'Reading, Study, Reading';
  edit.moduleChanges.traffic = true;
  edit.assignments.moduleAdditions.push({
    type: 'multimedia',
    name: 'Music',
    description: '',
  });
  edit.assignments.moduleRemovals.push({
    type: 'threed',
    moduleId: 5,
  });
  edit.calibration.pointBLocalX = '10';
  assert.throws(request, error => error instanceof EditorValidationError && error.tab === 'advanced' &&
    error.selector.includes('#calibration-') && /Point A/.test(error.message));
  Object.assign(edit.calibration, {
    pointALatitude: '39',
    pointALongitude: '-123',
    pointBLocalZ: '0',
    pointBLatitude: '39',
    pointBLongitude: '-122.99995',
  });
  assert(Object.values(dirtyTabs(saved, edit)).every(Boolean));
  const body = request();
  assert.deepEqual(body.expectedDetails, {
    description: '',
    featured_image: null,
  });
  assert.deepEqual(body.expectedModules, {
    threed: [5],
    multimedia: [],
    traffic: [],
  });
  assert.deepEqual(body.moduleAdditions, edit.assignments.moduleAdditions);
  assert.deepEqual(body.moduleRemovals, edit.assignments.moduleRemovals);
  assert.deepEqual(body.moduleChanges, { traffic: true });
  assert.deepEqual(body.configuration.changes, {
    measurementUnits: 'metric',
    threeD: { showGrid: true },
  });
  assert.equal(body.expectedCalibration.originLatitude, null);
  assert.equal(body.coordinateCalibration.pointB.localX, '10');
  assert.deepEqual(body.weatherSettings.expected, setting);
  assert.deepEqual(body.organization.tags, [
    'Reading',
    'Study',
  ]);
  assert.equal(body.organization.revision, organization.revision);
  assert(!('config' in body || 'name' in body || 'metadata' in body));
  const updated = {
    ...project,
    description: body.description,
    metadata: {
      weatherLocation: body.weatherSettings.location,
      featured_image: null,
    },
    config: {
      ...project.config,
      ...projectConfigurationPatch(project.config, body.configuration),
    },
  };
  const reply = {
    ...ok(updated),
    modules: {
      threed: [],
      multimedia: [{
        id: 9,
        name: 'Music',
        isActive: true,
      }],
      traffic: [{
        id: 10,
        name: 'Traffic',
        isActive: true,
      }],
    },
    organization: {
      projectId: id,
      revision: 5,
      details: {
        ...organization.details,
        favorite: true,
        tags: body.organization.tags,
      },
    },
  };
  mock({ [projectURL]: reply });
  const result = await saveProject(data, body, signal);
  assert.deepEqual(requests, [{
    url: projectURL,
    method: 'PATCH',
    body,
  }]);
  assert.equal(result.organization.revision, 5);
  assert.equal(result.modules.multimedia[0].id, 9);
  assert.equal(result.weather.location.latitude, 14);
  assert.equal(projectDraft(result).details.featured_image, '');
  const newer = structuredClone(edit);
  newer.details.name = 'Newer name';
  newer.configuration.metaTags.enabled = true;
  const baseline = projectDraft(result);
  baseline.configuration.metaTags.revision = 'new-revision';
  const originalBaseline = structuredClone(baseline);
  const retained = retainNewerEdits(newer, edit, baseline);
  assert.deepEqual(baseline, originalBaseline, 'Newer edits cannot mutate the saved baseline');
  assert.equal(retained.details.name, 'Newer name');
  assert.equal(retained.configuration.metaTags.enabled, true);
  assert.equal(retained.configuration.metaTags.revision, 'new-revision');
  assert.deepEqual(dirtyTabs(baseline, retained), {
    setup: true,
    modules: false,
    options: false,
    advanced: true,
  });

  const before = structuredClone(data);
  for (const failed of [
    new Error('offline'),
    Response.json({ error: 'Conflict' }, { status: 409 }),
    new Response('invalid JSON'),
    ok({
      ...project,
      id: 99,
    }),
    ok({
      ...project,
      userId: 'other-owner',
    }),
    {
      ...reply,
      modules: null,
    },
    {
      ...reply,
      organization: null,
    },
    {
      ...reply,
      organization,
    },
  ]) {
    mock({ [projectURL]: failed });
    await assert.rejects(saveProject(data, body, signal),
      error => error instanceof ProjectSaveError && (error.status === 409 || /could not be confirmed/.test(error.message)));
    assert.equal(requests.length, 1, 'A lost or incomplete response must never replay a write');
    assert.deepEqual(data, before);
    assert.deepEqual(request(), body, 'Retry uses the same draft and conflict stamps');
  }
  mock({ [projectURL]: Response.json({}, { status: 401 }) });
  await assert.rejects(saveProject(data, body, signal),
    error => error instanceof ProjectSaveError && error.status === 401 && /Sign in again/.test(error.message));

  mock({
    [projectURL]: ok({
      ...project,
      metadata: { weatherLocation: null },
    }),
    [weatherURL]: new Error('unavailable'),
  });
  const cleared = await saveProject(data, {
    weatherSettings: {
      expected: setting,
      location: null,
    },
  }, signal);
  assert.equal(cleared.weather, null);
  assert.deepEqual(requests.map(request => request.method), ['PATCH', 'GET']);

  mock({
    [projectURL]: ok(project),
    [moduleURL]: ok({ threed: [] }),
    [weatherURL]: new Error('unavailable'),
    [organizationURL]: [{
      ...organization,
      projectId: 99,
    }],
  });
  const partial = await loadProject(id, owner, signal);
  assert.equal(partial.modules, null);
  assert.equal(partial.weather, null);
  assert.equal(partial.organization, null);
  const original = projectDraft(partial);
  const changed = structuredClone(original);
  changed.details.name = 'Rename';
  assert.equal(projectRequest(partial, original, changed).name, 'Rename');
  changed.moduleChanges.traffic = true;
  assert.throws(() => projectRequest(partial, original, changed),
    error => error instanceof EditorValidationError && error.tab === 'modules');
}

const initialFetch = globalThis.fetch;
run().then(() => {
  console.log('PASS Project editor draft, changed fields, validation, conflict stamps, retained edits and mocked load, create and save.');
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => { globalThis.fetch = initialFetch; });
