// Offline native layout and interaction checks for Admin Projects. Route all
// requests inside Playwright. No Next server, account, database or uploads.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');
const { require: load } = require('tsx/cjs/api');
const { projectConfigurationPatch } = load('../services/project/configuration.ts', __filename);
const { resolveProjectWeatherLocation } = load('../services/threed/project-weather-core.ts', __filename);
const { parseOrganization } = load('../services/project/organization.ts', __filename);

const root = path.resolve(__dirname, '../../..');
const captures = process.argv.includes('--screenshots')
  ? fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'threed-project-editor-'))
  : null;
const origin = 'https://fixture.invalid';
const addPath = '/admin/projects/new';
const editPath = '/admin/projects/123';
const featuredImage = '/learn/videos/inglenook-exterior.webp';
const source = `
  import { createRoot } from 'react-dom/client';
  import { AdminLayout } from '@/components/admin/layout/AdminLayout';
  import { ThreeDHarvestsCRUD } from '@/components/admin/threed/harvests/ThreeDHarvestsCRUD';
  import Inventory from '@/app/admin/projects/page';
  import Add from '@/app/admin/projects/new/page';
  import Edit from '@/app/admin/projects/[id]/page';

  const pages = {
    '/admin/projects': <Inventory />,
    '/admin/threed/harvests': <ThreeDHarvestsCRUD scrollRecords />,
    '${addPath}': <Add />,
    '${editPath}': <Edit />,
  };
  createRoot(document.getElementById('root')).render(<AdminLayout>{pages[location.pathname]}</AdminLayout>);
`;
const stubs = {
  'next-auth/react': `
    const session = {
      status: 'authenticated',
      data: {
        user: {
          id: 'owner',
          name: 'Sample Owner',
        },
      },
    };
    export const useSession = () => session;
    export const signOut = () => { throw Error('Unexpected sign out'); };
  `,
  'next/navigation': `
    const navigate = href => { window.destination = href; };
    const router = {
      push: navigate,
      replace: navigate,
    };
    const params = { id: '123' };
    export const useParams = () => params;
    export const usePathname = () => location.pathname;
    export const useRouter = () => router;
    export const useSearchParams = () => new URLSearchParams(location.search);
  `,
  'next/link': 'export default ({prefetch, ...props}) => <a {...props} />;',
  '@/components/themes/provider': 'export const useTheme = () => ({ resolvedTheme: document.documentElement.className });',
  '@/components/settings/WorkspaceSettingsProvider': `
    export const useWorkspaceSettings = () => ({
      preferences: {
        modules: {
          threed: true,
          multimedia: true,
          traffic: true,
        },
      },
    });
  `,
};

async function documentHtml() {
  const bundle = await require('esbuild').build({
    stdin: {
      contents: source,
      loader: 'tsx',
      resolveDir: root,
    },
    bundle: true,
    write: false,
    jsx: 'automatic',
    platform: 'browser',
    define: {
      'process.env.NODE_ENV': '"production"',
      'process.env': '{}',
    },
    plugins: [{
      name: 'offline-admin',
      setup(build) {
        build.onResolve({ filter: /.*/ }, ({ path }) => {
          if (Object.hasOwn(stubs, path)) return {
            path,
            namespace: 'fixture',
          };
        });
        build.onLoad({
          filter: /.*/,
          namespace: 'fixture',
        }, ({ path }) => ({
          loader: 'tsx',
          resolveDir: root,
          contents: stubs[path],
        }));
      },
    }],
  });
  const from = path.join(root, 'src/app/globals.css');
  const { css } = await require('postcss')([require('@tailwindcss/postcss')({ base: root })])
    .process(fs.readFileSync(from, 'utf8'), { from });
  const font = fs.readFileSync(path.join(root, 'src/libraries/font-assets/InterVariable.woff2'), 'base64');
  return `<!doctype html><html><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';connect-src 'self';img-src 'self' data:;font-src data:">
    <style>@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font});font-weight:400 600}
    :root{--font-inter:Inter}${css}</style></head>
    <body><div id="root"></div><script>${bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
}

// Keep a tiny, per-browser Project in memory so Edit must read what Add sent.
// Backend transaction and authorization are covered by separate checks.
function fixtureApi() {
  const project = {
    id: 123,
    userId: 'owner',
    name: 'Sample garden',
    slug: 'sample-garden',
    createdAt: '2026-01-01T12:00:00.000Z',
    description: 'Courtyard',
    isActive: true,
    isPublic: false,
    metadata: {},
    config: { measurementUnits: 'imperial' },
    metersPerSceneUnit: '0.304800',
    headingDegrees: '0.000',
    originLatitude: null,
    originLongitude: null,
    originAltitude: '0',
  };
  const modules = {
    threed: [],
    multimedia: [],
    traffic: [],
  };
  let organization;
  const success = data => ({
    success: true,
    data,
  });
  const api = {
    writes: [],
    deletes: 0,
    conflict: false,
    async respond(request) {
      const url = new URL(request.url());
      const method = request.method();
      const key = url.pathname + url.search;
      if (method === 'GET') {
        if (url.pathname.startsWith('/api/threed/')) {
          assert(['plants', 'plantings', 'harvests'].includes(url.pathname.split('/').at(-1)));
          return {
            ...success([]),
            pagination: { total: 0 },
          };
        }
        if (key === '/api/admin/projects') return { rows: [] };
        if (key === '/api/project') return success([]);
        if (key === '/api/project?id=123') return success(project);
        if (key === '/api/project/modules?projectId=123') return success(modules);
        if (key === '/api/project/assets?projectId=123&moduleId=1&moduleType=threed&assetType=threed_plants') return success([]);
        if (key === '/api/project/organization?ids=123') return organization ? [organization] : [];
        if (key === '/api/project/comments?ids=123') return [];
        if (key === '/api/project/weather/settings?projectId=123') {
          return {
            success: true,
            data: {
              projectId: project.id,
              providerConfigured: false,
              ...resolveProjectWeatherLocation(project.originLatitude, project.originLongitude, project.metadata),
            },
          };
        }
      }
      if (method === 'DELETE') {
        assert.equal(key, '/api/project?id=123');
        api.deletes++;
        if (api.pending) await api.pending;
        return success(project);
      }
      assert.equal(method + ' ' + key, api.writes.length === 0 ? 'POST /api/project' : 'PATCH /api/project?id=123');
      const body = request.postDataJSON();
      api.writes.push(body);
      if (api.pending) await api.pending;
      if (api.conflict) {
        organization.revision++;
        organization.details.client = 'Updated elsewhere';
        return {
          success: false,
          error: 'Project organization changed. Reload and review your edits before saving.',
        };
      }
      for (const field of ['name', 'description', 'isActive', 'isPublic']) {
        if (field in body) project[field] = body[field];
      }
      if (body.configuration) Object.assign(project.config, projectConfigurationPatch(project.config, body.configuration));
      if ('featured_image' in body) project.metadata.featured_image = body.featured_image;
      if (body.weatherLocation) project.metadata.weatherLocation = body.weatherLocation;
      if (body.weatherSettings) project.metadata.weatherLocation = body.weatherSettings.location;
      if (body.coordinateCalibration) {
        for (const point of ['A', 'B']) {
          for (const key of ['localX', 'localZ', 'latitude', 'longitude']) {
            project['calibrationPoint' + point + key[0].toUpperCase() + key.slice(1)] =
              String(body.coordinateCalibration['point' + point][key]);
          }
        }
      }
      if (body.organization) {
        const { revision, ...details } = body.organization;
        assert.equal(revision, organization?.revision ?? 0);
        organization = {
          projectId: project.id,
          revision: revision + 1,
          details: parseOrganization(details),
        };
      }
      for (const [index, type] of Object.keys(modules).entries()) {
        if (body.modules?.includes(type) || body.moduleChanges?.[type]) {
          modules[type] = [{
            id: index + 1,
            name: 'Example ' + type,
            isActive: true,
            projectId: project.id,
          }];
        }
        if (body.moduleChanges?.[type] === false) modules[type] = [];
      }
      return {
        success: true,
        data: project,
        organization,
        modules,
        markerCount: body.coordinateCalibration ? 2 : 0,
      };
    },
  };
  return api;
}

async function open(page, route) {
  await page.goto(origin + route);
  const main = page.locator('main');
  await main.locator('h1').first().waitFor();
  await page.locator('#admin-sidebar').waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
  return main;
}

async function header(main) {
  const row = main.locator('header').filter({ has: main.page().locator('h1') }).first();
  return row.evaluate(element => {
    const style = getComputedStyle(element);
    const heading = element.querySelector('h1');
    const icon = heading.parentElement.querySelector('svg');
    const link = element.querySelector('a,button[data-variant="success"]');
    return {
      title: heading.innerText,
      height: element.offsetHeight,
      firstAction: link.innerText,
      buttonHeight: link.offsetHeight,
      metrics: {
        inset: icon.getBoundingClientRect().left - element.closest('main').getBoundingClientRect().left,
        icon: icon.getBoundingClientRect().width,
        title: getComputedStyle(heading).fontSize,
        gap: style.gap,
        padding: style.paddingBottom,
        border: style.borderBottomWidth,
        action: getComputedStyle(link).fontSize,
      },
    };
  });
}

async function layout(main) {
  const { overflow, clipped } = await main.evaluate(container => {
    const visible = [...container.querySelectorAll('input, button, select, textarea, a')]
      .filter(el => el.offsetWidth && !el.closest('[aria-hidden="true"]'));
    return {
      overflow: container.scrollWidth - container.clientWidth,
      clipped: visible.filter(el => {
        const rect = el.getBoundingClientRect();
        return rect.x < 0 || rect.right > document.documentElement.clientWidth + 1;
      }).map(el => el.id || el.textContent || el.outerHTML.slice(0, 90)),
    };
  });
  assert(overflow <= 1, 'Admin workspace must fit the viewport');
  assert.deepEqual(clipped, [], 'Editor actions and fields must remain visible');
}

async function capture(page, name, width, theme) {
  if (!captures) return;
  await page.screenshot({
    path: path.join(captures, name + '-' + width + '-' + theme + '.png'),
    animations: 'disabled',
  });
}

async function checkHeaders(page, width, theme) {
  const references = [
    '/admin/threed/harvests',
    '/admin/projects',
    addPath,
    editPath,
  ];
  let reference, projectHeight;
  for (const path of references) {
    const main = await open(page, path);
    const row = await header(main);
    await capture(page, path.split('/').at(-1), width, theme);
    if (!reference) reference = row;
    if (path === '/admin/projects') projectHeight = row.height;
    assert.deepEqual(row.metrics, reference.metrics, 'Workspace header spacing and sizes at ' + width + 'px on ' + path);
    // The Harvests select needs a taller row. Projects is the direct parent.
    if (width > 768) assert.equal(row.buttonHeight, reference.buttonHeight);
    if (path === editPath || path === addPath) {
      assert.equal(row.title, path === editPath ? 'Sample garden' : 'Add Project');
      await expect(main.locator('.project-setup-actions')).toHaveCount(1);
      if (width > 768) assert.equal(row.height, projectHeight, 'Match the single Project inventory row');
      else assert(row.buttonHeight >= reference.buttonHeight, 'Retain coarse-pointer sizing');
      assert.equal(row.firstAction, 'All Projects');
      await expect(main.getByRole('link', { name: 'All Projects' })).toHaveAttribute('href', '/admin/projects');
      await layout(main);
    }
  }
}

async function reveal(field) {
  const ancestors = field.locator('xpath=ancestor::details');
  for (const disclosure of await ancestors.all()) {
    if (!await disclosure.evaluate(el => el.open)) await disclosure.locator(':scope > summary').click();
  }
  await expect(field).toBeVisible();
  return field;
}

async function checkWeatherLink(page, api) {
  const main = await open(page, editPath + '#weather-settings');
  await expect(main.getByRole('tab', { name: 'Advanced' })).toHaveAttribute('aria-selected', 'true');
  const weather = main.locator('details#weather-settings');
  await expect(weather).toHaveJSProperty('open', true);
  await expect(weather.getByLabel('Weather Latitude')).toBeInViewport();
  await expect(main.locator('[data-dirty=true]')).toHaveCount(0);
  await expect(main.getByRole('button', { name: 'Save Changes' })).toBeDisabled();
  assert.deepEqual(api.writes, []);
}

async function createByName(page, api, width, theme) {
  const main = await open(page, addPath);
  const create = main.getByRole('button', { name: 'Create Project' });
  await expect(create).toBeDisabled();
  await main.locator('#new-project-name').fill('New garden');
  await expect(create).toBeEnabled();
  await create.click();
  await page.waitForFunction(path => window.destination === path, editPath);
  assert.equal(api.writes.length, 1);
  const [project] = api.writes;
  assert.equal(project.name, 'New garden');
  assert.equal(project.isPublic, false);
  assert.equal(project.isActive, true);
  assert.deepEqual(project.modules, ['threed']);
  assert(!project.featured_image && !project.coordinateCalibration && !project.weatherLocation && !project.organization);
  assert(!('config' in project) && !('threeDViewState' in project));

  await open(page, editPath);
  await expect(main.locator('#edit-name')).toHaveValue('New garden');
  await expect(main.locator('#edit-module-threed')).toBeChecked();
  await expect(main.getByRole('button', { name: 'Save Changes' })).toBeDisabled();
  await expect(main.getByText(/Add a Featured Image/)).toBeVisible();
  await capture(page, 'name-only', width, theme);
}

async function workflow(page, api, width, theme) {
  const main = await open(page, addPath);
  const action = name => main.getByRole('button', {
    name,
    exact: true,
  });
  const reset = action('Reset Changes');
  const save = action('Save Changes');
  const create = action('Create Project');
  const units = main.locator('select[data-project-units]');
  const latitude = main.locator('[aria-label="Weather Latitude"]');
  const longitude = main.locator('[aria-label="Weather Longitude"]');
  const client = main.locator('input[name="client"]');
  const tags = main.locator('input[name="tags"]');
  const organize = main.locator('[data-project-organization]');
  const projectActions = main.locator('[data-project-actions]');
  const name = main.locator('#edit-name');
  const addName = main.locator('#new-project-name');
  const traffic = main.locator('#edit-module-traffic');
  const preview = main.locator('img[src="' + featuredImage + '"]');
  const editImage = main.getByText('Edit Featured Image', { exact: true });
  const tabs = main.getByRole('tablist', { name: 'Project editor' });
  const tab = name => tabs.getByRole('tab', { name });
  async function checkTabs() {
    await expect(tabs.getByRole('tab')).toHaveText([
      'Setup',
      'Modules and Assets',
      'Management',
      'Advanced',
    ]);
    await expect(tab('Setup')).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.locator('[data-dirty=true]')).toHaveCount(0);
  }
  async function checkPreview() {
    await expect(preview).toBeVisible();
    await expect.poll(() => preview.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    const size = await preview.boundingBox();
    assert(Math.abs(size.width / size.height - 16 / 9) < 0.02, 'Use the Dashboard aspect ratio');
  }
  async function switchTab(label, submit, trigger = tab(label)) {
    await trigger.click();
    await expect(tab(label)).toHaveAttribute('aria-selected', 'true');
    await expect(submit).toBeVisible();
    await expect(submit).toBeInViewport();
    await expect(reset).toBeVisible();
    await expect(main.getByRole('button', { name: /^(save\b|create project|calibrate coordinates)/i })).toHaveCount(1);
    await layout(main);
  }

  await checkTabs();
  await expect(addName).toHaveValue('');
  await expect(create).toBeDisabled();
  await addName.fill('Discarded new Project');
  await expect(create).toBeEnabled();
  await reset.click();
  await expect(addName).toHaveValue('');
  await expect(create).toBeDisabled();
  await addName.fill('Courtyard plan');
  await expect(create).toBeEnabled();
  await units.selectOption('metric');
  await expect(main.locator('#new-project-module-threed')).toBeChecked();
  if (width < 768) {
    const centers = await main.locator('.project-module-switches [role="switch"]').evaluateAll(buttons =>
      buttons.map(button => button.getBoundingClientRect().y));
    const rows = [...new Set(centers)].sort((a, b) => a - b);
    assert(rows.every((y, i) => i === 0 || y - rows[i - 1] >= 44), 'Wrapped Module touch targets must not overlap');
  }
  await main.locator('#new-project-module-multimedia').click();
  await editImage.click();
  const newImage = main.locator('#new-project-featured-image');
  await newImage.fill(featuredImage);
  await expect(preview).toHaveCount(0);
  await newImage.blur();
  await checkPreview();
  if (width < 768) await newImage.evaluate(input => input.scrollIntoView({ block: 'center' }));
  await capture(page, 'new-preview', width, theme);
  await switchTab('Modules and Assets', create);
  const selected = main.getByRole('tabpanel', { name: 'Modules and Assets' });
  await expect(selected).toContainText('ThreeD Module');
  await expect(selected).toContainText('Multimedia Module');
  await expect(selected).not.toContainText('Traffic Module');
  await expect(selected.getByRole('switch')).toHaveCount(0);
  await capture(page, 'new-modules', width, theme);
  await switchTab('Setup', create, selected.getByRole('button', { name: /Setup/ }));
  await expect(tab('Setup')).toBeFocused();
  await expect(main.locator('#new-project-module-multimedia')).toBeChecked();
  await switchTab('Advanced', create);
  await expect(latitude).toBeHidden();
  await (await reveal(latitude)).fill('39.5');
  await longitude.fill('-123.5');
  await switchTab('Management', create);
  await expect(action('Delete Project')).toHaveCount(0);
  await expect(client).toBeHidden();
  await (await reveal(client)).fill('Sample client');
  await switchTab('Setup', create);
  await checkPreview();
  await expect(addName).toHaveValue('Courtyard plan');
  await expect(units).toHaveValue('metric');
  assert.deepEqual(api.writes, []);
  await expect(create).toHaveAttribute('data-variant', 'success');
  await create.click();
  await page.waitForFunction(path => window.destination === path, editPath);
  assert.equal(api.writes.length, 1);
  const [added] = api.writes;
  assert.equal(added.featured_image, featuredImage);
  assert.equal(added.configuration.changes.measurementUnits, 'metric');
  assert.equal(added.organization.client, 'Sample client');
  assert.deepEqual(added.modules.slice().sort(), ['multimedia', 'threed']);
  assert(!('config' in added) && !('threeDViewState' in added));

  await open(page, editPath);
  await checkTabs();
  await checkPreview();
  await expect(name).toHaveValue('Courtyard plan');
  await expect(save).toBeDisabled();
  await expect(main.locator('#edit-module-multimedia')).toBeChecked();
  await name.fill('Discarded name');
  await units.selectOption('imperial');
  await traffic.click();
  await switchTab('Advanced', save);
  await expect(latitude).toBeHidden();
  await capture(page, 'advanced', width, theme);
  await expect(await reveal(latitude)).toHaveValue('39.5');
  await latitude.fill('41');
  await switchTab('Management', save);
  await expect(organize).toHaveJSProperty('open', false);
  await expect(client).toBeHidden();
  await expect(main.getByRole('link', { name: 'Manage sharing' })).toHaveAttribute('href', '/admin/projects/123/share');
  await capture(page, 'management', width, theme);
  await expect(projectActions).toHaveJSProperty('open', false);
  await projectActions.locator('summary').first().click();
  await expect(projectActions.getByRole('link', { name: 'Project copies' })).toHaveAttribute('href', '/admin/projects/123/copies');
  await projectActions.locator('summary').first().click();
  await expect(action('Delete Project')).toBeDisabled();
  await expect(await reveal(client)).toHaveValue('Sample client');
  await client.fill('Discarded client');
  await switchTab('Modules and Assets', save);
  await expect(traffic).toBeHidden();
  await action('Example threed').click();
  await expect(main.getByRole('tab', { name: 'Assigned Assets' })).toHaveAttribute('aria-selected', 'true');
  await expect(main.getByText(/updates this Module immediately\. Reset Changes cannot undo asset assignments/)).toBeVisible();
  await expect(main.getByText('No matching assets.')).toBeVisible();
  await capture(page, 'assigned-assets', width, theme);
  await main.getByRole('tab', { name: 'Manage Assets' }).click();
  const catalog = main.getByRole('link', { name: /^Models / });
  await expect(catalog).toHaveAttribute('href', '/admin/threed/models');
  await expect(catalog).toHaveAttribute('target', '_blank');
  await action('Example threed').click();
  await action('Add Module').click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#new-module-name').fill('Staged module');
  await dialog.getByRole('button', { name: 'Add to Project' }).click();
  await expect(action('Undo adding Staged module')).toBeVisible();
  await expect(tabs.locator('[data-dirty=true]')).toHaveCount(4);
  await expect(tabs.locator('[role="tab"][aria-description="Unsaved Project changes"]')).toHaveCount(4);
  await capture(page, 'modules', width, theme);
  await reset.click();
  await expect(tabs.locator('[data-dirty=true]')).toHaveCount(0);
  await expect(save).toBeDisabled();
  await expect(action('Undo adding Staged module')).toHaveCount(0);
  await switchTab('Management', save);
  await expect(await reveal(client)).toHaveValue('Sample client');
  await action('Delete Project').click();
  await expect(dialog).toHaveAccessibleName('Delete Project #123?');
  await expect(dialog).toContainText('Courtyard plan');
  const cancel = dialog.getByRole('button', { name: 'Cancel' });
  await expect(cancel).toBeFocused();
  await cancel.click();
  await expect(dialog).toHaveCount(0);
  await expect(action('Delete Project')).toBeFocused();
  assert.equal(api.deletes, 0, 'Cancelling preserves the Project');
  await switchTab('Setup', save);
  await expect(traffic).not.toBeChecked();
  await expect(name).toHaveValue('Courtyard plan');
  await expect(units).toHaveValue('metric');

  const imageField = main.locator('#edit-featured-image');
  await editImage.click();
  await imageField.fill('not an image address');
  await editImage.click();
  await switchTab('Management', save);
  await save.click();
  await expect(tab('Setup')).toHaveAttribute('aria-selected', 'true');
  await expect(imageField).toBeFocused();
  await imageField.fill(featuredImage);
  await editImage.click();
  await checkPreview();
  await expect(save).toBeDisabled();
  await name.fill('Revised plan');
  await units.selectOption('imperial');
  await traffic.click();
  await switchTab('Advanced', save);
  await expect(await reveal(latitude)).toHaveValue('39.5');
  await latitude.fill('91');
  await latitude.locator('xpath=ancestor::details[1]/summary').click();
  await expect(latitude).toBeHidden();
  await switchTab('Management', save);
  await (await reveal(client)).fill('Revised client');
  await save.click();
  await expect(tab('Advanced')).toHaveAttribute('aria-selected', 'true');
  await expect(latitude).toBeFocused();
  await expect(main.getByRole('alert').first()).toBeVisible();
  await capture(page, 'weather-error', width, theme);
  assert.equal(api.writes.length, 1, 'Invalid fields in another tab cannot trigger writes');
  await latitude.fill('40');
  const coordinates = {
    pointALocalX: '0',
    pointALocalZ: '0',
    pointALatitude: '39.1',
    pointALongitude: '-123.2',
    pointBLocalX: '100',
    pointBLocalZ: '0',
    pointBLatitude: '39.1',
    pointBLongitude: '-123.1996',
  };
  for (const [key, value] of Object.entries(coordinates)) {
    await (await reveal(main.locator('#calibration-' + key))).fill(value);
  }
  await capture(page, 'calibration', width, theme);
  await switchTab('Management', save);
  await (await reveal(tags)).fill('x'.repeat(33));
  await organize.locator('summary').click();
  await switchTab('Setup', save);
  await save.click();
  await expect(tab('Management')).toHaveAttribute('aria-selected', 'true');
  await expect(tags).toBeFocused();
  await tags.clear();
  await switchTab('Modules and Assets', save);
  const confirmations = [];
  page.on('dialog', async dialog => {
    confirmations.push(dialog.message());
    await dialog.dismiss();
  });
  await main.getByRole('link', { name: 'All Projects' }).click();
  assert.equal(confirmations.length, 1);
  assert.equal(page.url(), origin + editPath);
  assert.equal(api.writes.length, 1, 'No writes while editing or navigating');

  const pending = Promise.withResolvers();
  api.pending = pending.promise;
  try {
    await save.click();
    await expect.poll(() => api.writes.length).toBe(2);
    await expect(save).toBeDisabled();
    await expect(reset).toBeDisabled();
  } finally {
    pending.resolve();
  }
  await expect(main.getByRole('status').filter({ hasText: 'Project saved. GPS coordinates updated for 2 markers.' })).toBeVisible();
  const patch = api.writes[1];
  assert.deepEqual(patch.expectedDetails, { name: 'Courtyard plan' });
  assert.deepEqual(patch.configuration.changes, { measurementUnits: 'imperial' });
  assert.deepEqual(patch.expectedModules, { traffic: [] });
  assert.deepEqual(patch.moduleChanges, { traffic: true });
  assert.equal(patch.organization.revision, 1);
  assert.equal(patch.organization.client, 'Revised client');
  assert.equal(patch.coordinateCalibration.pointB.localX, '100');
  assert.equal(patch.expectedCalibration.calibrationPointBLocalX, null);
  assert.deepEqual(patch.weatherSettings.expected, added.weatherLocation);
  assert.equal(patch.weatherSettings.location.latitude, 40);
  assert(!('config' in patch) && !('metadata' in patch));

  await open(page, editPath);
  await checkTabs();
  await checkPreview();
  await expect(name).toHaveValue('Revised plan');
  await expect(traffic).toBeChecked();
  await capture(page, 'reopened', width, theme);
  if (width < 768) {
    await preview.evaluate(image => image.scrollIntoView({ block: 'center' }));
    const image = await preview.boundingBox();
    const bar = await main.locator('.project-setup-actions').boundingBox();
    assert(image.y + image.height <= bar.y, 'The complete preview must be reachable above the action bar');
    await capture(page, 'reopened-preview', width, theme);
  }
  await expect(units).toHaveValue('imperial');
  await switchTab('Advanced', save);
  await expect(await reveal(latitude)).toHaveValue('40');
  await expect(await reveal(main.locator('#calibration-pointBLocalX'))).toHaveValue('100');
  await expect(save).toBeDisabled();
  await switchTab('Setup', save);
  await name.fill('Retained on conflict');
  await switchTab('Management', save);
  await expect(await reveal(client)).toHaveValue('Revised client');
  await client.fill('Retained client');
  await organize.locator('summary').click();
  await switchTab('Setup', save);
  api.conflict = true;
  await save.click();
  await expect(tab('Management')).toHaveAttribute('aria-selected', 'true');
  await expect(main.getByRole('alert').filter({ hasText: 'Updated elsewhere' })).toBeVisible();
  await expect(client).toHaveValue('Retained client');
  await capture(page, 'conflict', width, theme);
  await action('Keep editing my draft').click();
  await expect(client).toHaveValue('Retained client');
  await switchTab('Setup', save);
  await expect(name).toHaveValue('Retained on conflict');
  assert.equal(api.writes.length, 3, 'A conflict must not automatically repeat a write');
  await action('Reload Project').click();
  assert.equal(confirmations.length, 2);
  await expect(name).toHaveValue('Retained on conflict');

  api.conflict = false;
  await reset.click();
  await expect(name).toHaveValue('Revised plan');
  await switchTab('Management', save);
  await action('Delete Project').click();
  await expect(dialog).toHaveAccessibleName('Delete Project #123?');
  await expect(dialog).toContainText('Revised plan');
  await expect(cancel).toBeFocused();
  if (theme === 'dark') await expect(dialog).toHaveCSS('background-color', 'rgb(17, 26, 40)');
  await capture(page, 'delete', width, theme);
  assert.equal(api.deletes, 0, 'Only confirmation can delete the Project');
  const deletion = Promise.withResolvers();
  api.pending = deletion.promise;
  try {
    await dialog.getByRole('button', { name: 'Delete Project' }).click();
    await expect.poll(() => api.deletes).toBe(1);
    await expect(cancel).toBeDisabled();
    assert.equal(await page.evaluate(() => window.destination), undefined, 'Wait for deletion before leaving');
  } finally {
    deletion.resolve();
  }
  await page.waitForFunction(() => window.destination === '/admin/projects');
  assert.equal(api.deletes, 1);
  assert.equal(api.writes.length, 3, 'Deletion cannot trigger another save');
}

async function run(browser, html, width, theme) {
  const page = await browser.newPage({
    viewport: {
      width,
      height: 900,
    },
    hasTouch: width < 768,
    serviceWorkers: 'block',
  });
  const errors = [];
  let api = fixtureApi();
  page.setDefaultTimeout(4500);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    try {
      const request = route.request();
      const url = new URL(request.url());
      assert.equal(url.origin, origin);
      if (request.resourceType() === 'image') {
        assert.equal(url.pathname, featuredImage);
        return route.fulfill({
          path: path.join(root, 'public', featuredImage),
          contentType: 'image/webp',
        });
      }
      if (request.isNavigationRequest()) {
        return route.fulfill({
          contentType: 'text/html',
          body: html.replace('<html>', '<html class="' + theme + '">'),
        });
      }
      const json = await api.respond(request);
      return route.fulfill({
        status: json.success === false ? 409 : 200,
        json,
      });
    } catch (error) {
      errors.push(error.message);
      await route.abort();
    }
  });
  try {
    await checkWeatherLink(page, api);
    await checkHeaders(page, width, theme);
    await createByName(page, api, width, theme);
    api = fixtureApi();
    await workflow(page, api, width, theme);
  } finally {
    await page.close();
    assert.deepEqual(errors, [], 'Browser and mocked API errors');
  }
  console.log('PASS Admin Projects Add and Edit, ' + width + 'px ' + theme);
}

async function main() {
  if (captures) console.log('Offline Admin editor screenshots in ' + captures);
  const html = await documentHtml();
  const browser = await chromium.launch({
    channel: process.platform === 'win32' ? 'msedge' : undefined,
    args: ['--disable-background-networking'],
  });
  try {
    for (const width of [
      1440,
      390,
    ]) {
      for (const theme of [
        'dark',
        'light',
      ]) await run(browser, html, width, theme);
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
