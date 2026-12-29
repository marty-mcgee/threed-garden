// Optional offline review. Mount the actual fields, keep all requests and callbacks in memory.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');
const { buildSync } = require('esbuild');
const postcss = require('postcss');
const tailwind = require('@tailwindcss/postcss');
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { Sprout, TreeDeciduous } = require('lucide-react');

function sampleIcon(icon) {
  const svg = renderToStaticMarkup(createElement(icon, {
    color: '#10b981',
    size: 112,
    strokeWidth: 1.4,
  }));
  return JSON.stringify('data:image/svg+xml,' + encodeURIComponent(svg));
}

const fixture = `
import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { Box } from 'lucide-react';
import { AssetLibrary } from './src/components/threed/shared/AssetLibrary';
import { ProjectAssetManager } from './src/components/admin/projects/ProjectAssetManager';
import { ProjectSelectorDialog } from './src/components/map/panels/ProjectSelectorDialog';
import { ProjectTemplateDialog } from './src/components/map/panels/ProjectTemplateDialog';
import { PlantSummary } from './src/components/threed/plants/PlantSummary';
import { SimulationResults } from './src/components/threed/simulations/SimulationResults';
import { DesignAppearanceFields } from './src/components/threed/design/DesignAppearanceFields';
import { newDesign } from './src/libraries/services/threed/design/document';
import { ConfirmAction } from './src/components/threed/shared/FormControls';

const records = [{
  id: 1,
  name: 'Tomato',
  thumbnail: ${sampleIcon(Sprout)},
  categories: ['Edibles'],
  personal: true,
  publicLibrary: true,
}, {
  id: 2,
  name: 'Orchard tree',
  thumbnail: ${sampleIcon(TreeDeciduous)},
  categories: ['Trees'],
  personal: true,
}];
const plant = {
  commonName: 'Tomato',
  scientificName: 'Solanum lycopersicum',
  variety: 'Roma',
  family: 'Solanaceae',
  modelId: 1,
  model: {
    id: 1,
    modelName: 'Tomato',
    thumbnailUrl: records[0].thumbnail,
  },
  daysToGermination: 7,
  daysToMaturity: 75,
  daysToHarvest: 80,
  spacingInches: 18,
  harvestInstructions: 'Pick ripe fruit.',
};
const definition = {
  version: 1,
  steps: [{
    id: 'run',
    action: 'runToTarget',
    actorMarkerId: 'player',
    targetMarkerId: 'ball',
    timeoutMs: 30000,
    onFailure: 'stop',
  }],
  observations: [{
    id: 'goals',
    kind: 'sensor-group',
    sensorGroupId: 'north',
  }],
};
const state = {
  simulationId: 17,
  revision: 3,
  phase: 'completed',
  outcomes: [{
    stepId: 'run',
    action: 'runToTarget',
    startedAt: 1000,
    endedAt: 2200,
    status: 'completed',
  }],
  observations: [{
    groupId: 'north',
    name: 'North goal',
    baseline: 0,
    final: 1,
    delta: 1,
    events: 1,
    sensors: [],
  }],
};
const initial = {
  color: '#405060',
  front: {
    texture: 'masonry',
    color: '#84aadd',
  },
  back: { color: '#ffffff' },
};
const doc = newDesign();
window.calls = [];
let assigned = true;
window.fetch = async (url, init) => {
  window.calls.push([url, init?.method || 'GET']);
  const { pathname, searchParams } = new URL(url, 'https://fixture.invalid');
  if (pathname === '/api/project/assets') {
    if (init?.method === 'DELETE') assigned = false;
    if (init?.method === 'POST') {
      window.assignment = JSON.parse(init.body);
      assigned = true;
    }
    return Response.json({
      success: true,
      assigned,
      data: assigned ? [{
        projectId: 20,
        moduleId: 3,
        assetId: 1,
        moduleType: 'threed',
        assetType: searchParams.get('assetType'),
        isActive: true,
      }] : [],
    });
  }
  if (pathname.startsWith('/api/multimedia/')) return Response.json({
    success: true,
    data: ['owner', 'other'].map((userId, index) => ({
      id: index + 1,
      title: userId,
      fileName: userId,
      userId,
    })),
  });
  if (pathname === '/api/threed/plants' || pathname === '/api/threed/models' || pathname === '/api/threed/characters') return Response.json({
    success: true,
    data: [{
      id: 1,
      commonName: 'Roma',
      modelName: 'Tomato',
      name: 'Gardener',
    }],
    pagination: { total: 1 },
  });
  if (url === '/api/map/projects') return Response.json({
    projects: Array.from({ length: 26 }, (_, index) => ({
      id: index + 1,
      name: 'Project ' + (index + 1),
      assetCount: index,
    })),
  });
  if (url === '/api/threed/model-textures') return Response.json({ data: [] });
  if (url === '/api/project/templates') {
    window.projectRequest = JSON.parse(init.body);
    window.templateRequests = (window.templateRequests ?? 0) + 1;
    if (window.stallCreation) {
      return new Promise((_, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
      });
    }
    if (window.holdCreation) await new Promise(resolve => { window.finishCreation = resolve; });
    if (window.nextProject) return Response.json({
      success: true,
      data: { project: { id: window.nextProject } },
    });
    return Response.json({
      success: false,
      error: 'Demo save failed. Your draft is available.',
    }, { status: 409 });
  }
  throw new Error('Unexpected request ' + url);
};
function Pair({ admin }) {
  const [selected, select] = useState(1);
  const [confirm, ask] = useState(false);
  const [appearance, change] = useState(initial);
  const roof = {
    id: 'roof',
    pitch: 5,
    direction: 0,
    elevation: 3,
    kind: 'gable',
    appearance,
  };
  return <article className="grid min-w-0 items-start gap-4 rounded-xl border bg-card p-3 text-xs text-card-foreground md:row-span-7 md:grid-rows-subgrid">
    <h2 className="text-base font-semibold">{admin ? 'Admin' : 'Dashboard'}</h2>
    <AssetLibrary label="Models" icon={Box} entries={records.map(item => ({
      ...item,
      selected: !admin && selected === item.id,
      assigned: admin ? selected === item.id : undefined,
      action: admin ? (selected === item.id ? 'Remove' : 'Add') : 'Place',
      onAction: () => admin && selected === item.id ? ask(true) : select(item.id),
    }))} />
    {confirm && <ConfirmAction title="Remove assigned asset?" confirmLabel="Remove" onCancel={() => ask(false)}
      onConfirm={() => { ask(false); select(0); }}>Remove from this example Module only.</ConfirmAction>}
    <PlantSummary plant={plant} />
    <h3 className="border-t pt-3 font-semibold">Simulation Results</h3>
    {admin ? <SimulationResults source="history" definition={definition} report={state} />
      : <SimulationResults source="scene" simulation={{ id: 17, revision: 3, definition }} state={state} observations={state.observations} />}
    <h3 className="border-t pt-3 font-semibold">Roof</h3>
    <DesignAppearanceFields doc={doc} namedObject={roof} change={admin ? undefined : change} />
  </article>;
}
function Fixture() {
  const [open, setOpen] = useState('');
  const close = value => { if (!value) setOpen(''); };
  return <div className="mx-auto max-w-4xl space-y-3 p-2 sm:p-5">
    <h1 className="text-lg font-semibold">ThreeD Shared Components</h1>
    <p className="text-sm text-muted-foreground">Offline examples with sample records and icon thumbnails. All edits stay in this tab. Create simulates a failed save to test draft recovery.</p>
    <nav className="flex flex-wrap gap-2 text-sm">
      <button className="rounded border px-3 py-2" onClick={() => setOpen('choose')}>Select a Project</button>
      <button className="rounded border px-3 py-2" onClick={() => setOpen('create')}>Create Project</button>
      <button className="rounded border px-3 py-2" onClick={() => document.documentElement.classList.toggle('dark')}>Change theme</button>
    </nav>
    <ProjectSelectorDialog open={open === 'choose'} onOpenChange={close} onSelect={() => {}} onCreateNew={() => setOpen('create')} />
    <ProjectTemplateDialog open={open === 'create'} onOpenChange={close} onCreated={(id, view, purpose) => {
      window.openedProjects = (window.openedProjects ?? 0) + 1;
      window.createdProject = {
        id,
        view: view ?? null,
        purpose,
      };
    }} />
    <div className="grid min-w-0 gap-3 md:grid-cols-2"><Pair admin /><Pair admin={false} /></div>
  </div>;
}
const root = createRoot(document.querySelector('main'));
root.render(<Fixture />);
window.showModule = (type = 'threed') => root.render(<ProjectAssetManager key={type} projectId={20} moduleType={type} moduleId={3} userId="owner" />);
`;

async function run() {
  const { outputFiles } = buildSync({
    stdin: {
      contents: fixture,
      loader: 'tsx',
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const from = path.resolve('src/app/globals.css');
  const { css } = await postcss([tailwind()]).process(fs.readFileSync(from, 'utf8'), { from });
  const html = '<!doctype html><html lang="en" class="dark"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data: blob:">'
    + '<title>ThreeD Shared Components</title><style>' + css + '</style><body><main></main><script>'
    + outputFiles[0].text.replace(/<\/script/gi, '<\\/script') + '</script></body></html>';
  const browser = await chromium.launch({
    channel: process.platform === 'win32' ? 'msedge' : undefined,
    args: [
      '--disable-gpu',
      '--disable-webgl',
      '--disable-background-networking',
    ],
  });
  try {
    const page = await browser.newPage({ offline: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.abort());
    page.setDefaultTimeout(5000);
    await page.setContent(html);
    await page.evaluate(() => {
      const base = document.createElement('base');
      base.href = 'https://fixture.invalid/';
      document.head.append(base);
    });
    const button = (name, scope = page) => scope.getByRole('button', { name });
    const pair = page.getByRole('article');
    const admin = pair.first();
    const dashboard = pair.last();
    await admin.waitFor();
    if (process.env.THREED_REVIEW_DIR) await page.screenshot({
      path: path.join(process.env.THREED_REVIEW_DIR, 'shared-fields.png'),
      fullPage: true,
    });
    for (const width of [1120, 320]) {
      await page.setViewportSize({ width, height: 830 });
      for (const dark of [false, true]) {
        await page.evaluate(value => document.documentElement.classList.toggle('dark', value), dark);
        assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
        const sizes = await pair.evaluateAll(nodes => nodes.map(el => el.clientWidth));
        assert.equal(sizes[0], sizes[1]);
        assert(await pair.evaluateAll(nodes => nodes.every(el => el.scrollWidth <= el.clientWidth + 1)));
        if (width > 320) {
          const [left, right] = await pair.evaluateAll(nodes => nodes.map(el => el.querySelector('fieldset').offsetTop));
          assert.equal(left, right, 'Compare identical sides on the same row');
        }
      }
    }
    await button('Grid view', admin).click();
    await admin.getByLabel('Search Models').fill('Tomato');
    assert.equal(await admin.getByText('Orchard tree', { exact: true }).count(), 0);
    const remove = button('Remove Tomato', admin);
    await remove.click();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement.title === 'Remove Tomato');
    await remove.click();
    await button('Remove', page.getByRole('dialog')).click();
    await button('Add Tomato', admin).waitFor();
    await button('Place Orchard tree', dashboard).click();
    for (const host of [admin, dashboard]) {
      const preview = button('Model preview', host);
      await preview.click();
      await host.locator('figure img').first().waitFor();
      assert.equal(await preview.getAttribute('aria-expanded'), 'true');
      await preview.click();
      await host.getByText('Plant Growth Scenario', { exact: true }).click();
      await button(/Maturity/, host).click();
      assert.equal(await host.getByLabel('Preview growth day').inputValue(), '75');
      await host.getByText('1 of 1 outcomes').waitFor();
      await button(/Inside \/ ceiling/, host).click();
    }
    assert.equal(await admin.locator('select[aria-label$="finish"]').count(), 0);
    await dashboard.getByLabel('Inside / ceiling finish').selectOption('masonry');
    await dashboard.getByLabel('Roughness', { exact: true }).fill('0.25');
    await page.keyboard.press('Tab');
    await dashboard.getByText('Sensor observations during run').click();
    for (const host of [admin, dashboard]) await host.getByText(/North goal/).first().waitFor();
    await button('Select a Project').click();
    const dialog = page.getByRole('dialog');
    await button('Next', dialog).click();
    await button(/Project 26/, dialog).click();
    await button('Select a Project').click();
    await dialog.getByLabel('Project assets').selectOption('empty');
    await dialog.getByText('Project 1', { exact: true }).waitFor();
    assert.equal(await dialog.getByText(/^Project \d+$/).count(), 1);
    await button('Create New Project', dialog).click();
    await dialog.getByLabel('What would you like to do?').selectOption('Construction Estimate');
    const sample = button('Use sample name and description', dialog);
    await sample.click();
    assert.equal(await dialog.getByRole('textbox').first().inputValue(), 'Studio flooring');
    assert.match(await dialog.getByRole('textbox').nth(1).inputValue(), /12 m²/);
    assert(await sample.isDisabled());
    await dialog.getByRole('textbox').nth(1).fill('');
    await dialog.getByRole('textbox').first().fill('Draft garden');
    assert(await sample.isDisabled());
    const purpose = dialog.getByLabel('What would you like to do?');
    const originalViewport = page.viewportSize();
    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 720 });
      await purpose.selectOption('Start from Scratch');
      await dialog.locator('button[aria-pressed="true"]').filter({ hasText: 'Blank Project' }).waitFor();
      await dialog.getByRole('button', { name: /ThreeD Starter/ }).click();
      assert.equal(await purpose.inputValue(), '');
      await purpose.selectOption('FarmBot Installation');
      await dialog.getByText(/estimates materials only/).waitFor();
      assert(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
      await purpose.selectOption('Garden Planning');
      assert.equal(await dialog.getByRole('textbox').first().inputValue(), 'Draft garden');
    }
    await page.setViewportSize(originalViewport);
    await dialog.getByText('Project usage and plans', { exact: true }).click();
    const compare = dialog.getByRole('link', { name: 'Review usage and plans in a new tab' });
    const fixturePages = new Map([
      ['https://fixture.invalid/plans?from=create-project', '<a href="https://checkout.invalid/session">Fixture plans</a>'],
      ['https://checkout.invalid/session', '<a href="https://fixture.invalid/plans?session_id=cs_demo">Finish checkout</a>'],
      ['https://fixture.invalid/plans?session_id=cs_demo', '<h1>Returned to Plans</h1>'],
    ]);
    for (const [url, body] of fixturePages) {
      await page.context().route(url, route => route.fulfill({
        contentType: 'text/html',
        body,
      }));
    }
    const opening = page.context().waitForEvent('page', { timeout: 5000 });
    await compare.click();
    const comparison = await opening;
    await comparison.getByText('Fixture plans').waitFor({ timeout: 5000 });
    assert.equal(await comparison.evaluate(() => window.opener), null);
    await comparison.getByText('Fixture plans').click();
    await comparison.getByText('Finish checkout').click();
    await comparison.getByText('Returned to Plans').waitFor({ timeout: 5000 });
    assert.equal(await page.evaluate(() => window.projectRequest), undefined);
    await comparison.close();
    assert.equal(await dialog.getByRole('textbox').first().inputValue(), 'Draft garden');
    assert.equal(await purpose.inputValue(), 'Garden Planning');
    await dialog.getByText('Project usage and plans', { exact: true }).click();
    await button('Create & Open Project', dialog).click();
    await dialog.getByRole('alert').waitFor();
    assert.deepEqual(await page.evaluate(() => window.projectRequest), {
      name: 'Draft garden',
      description: '',
      isPublic: false,
      templateKey: 'threed-starter',
    });
    assert.equal(await dialog.getByRole('textbox').first().inputValue(), 'Draft garden');
    assert.equal(await purpose.inputValue(), 'Garden Planning');
    await button('Cancel', dialog).click();
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => window.createdProject), undefined);
    assert.equal(await page.evaluate(() => window.templateRequests), 1);
    await button('Create Project').click();
    await purpose.selectOption('Home Design');
    await sample.click();
    await button('Cancel', dialog).click();
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => window.templateRequests), 1);
    const starts = [
      ['Home Design', 'Reading room', 'design'],
      ['Garden Planning', 'Kitchen garden', '3d'],
      ['Construction Estimate', 'Studio flooring', 'design'],
      ['Interactive Experience', 'Garden walk', '3d'],
      ['FarmBot Installation', 'Bed materials study', 'design'],
      ['Start from Scratch', 'Site study', null],
    ];
    for (const width of [360, 1280]) {
      await page.setViewportSize({
        width,
        height: 720,
      });
      for (const [index, [choice, name, view]] of starts.entries()) {
        const id = width + index;
        await page.evaluate(value => { window.nextProject = value; }, id);
        await button('Create Project').click();
        assert.equal(await purpose.inputValue(), '');
        await purpose.selectOption(choice);
        const selectedName = view ? 'ThreeD Starter' : 'Blank Project';
        assert.equal(await purpose.evaluate(el => el.selectedOptions[0].text), choice + ' \u00b7 ' + selectedName);
        assert(await dialog.locator('button[aria-pressed="true"]').innerText().then(text => text.includes(selectedName)));
        await sample.click();
        const description = await dialog.getByRole('textbox').nth(1).inputValue();
        assert(description.trim());
        assert(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
        const submit = button('Create & Open Project', dialog);
        if (choice === 'Home Design') {
          assert.equal(await dialog.getByRole('switch').getAttribute('aria-checked'), 'false');
          assert.equal(await dialog.getByRole('textbox').first().inputValue(), name);
          await page.evaluate(() => {
            window.holdCreation = true;
            window.templateRequests = 0;
            window.openedProjects = 0;
          });
          await submit.dblclick();
          assert(await submit.isDisabled());
          assert(await button('Cancel', dialog).isDisabled());
          assert.equal(await page.evaluate(() => window.templateRequests), 1);
          await page.evaluate(() => {
            window.holdCreation = false;
            window.finishCreation();
          });
        } else {
          await submit.click();
        }
        await dialog.waitFor({ state: 'detached' });
        if (choice === 'Home Design') assert.equal(await page.evaluate(() => window.openedProjects), 1);
        assert.deepEqual(await page.evaluate(() => window.projectRequest), {
          name,
          description,
          isPublic: false,
          templateKey: view ? 'threed-starter' : 'blank',
        });
        assert.deepEqual(await page.evaluate(() => window.createdProject), {
          id: String(id),
          view,
          purpose: choice,
        });
      }
    }
    await page.setViewportSize(originalViewport);
    await page.evaluate(() => { delete window.nextProject; });
    await page.evaluate(() => {
      window.stallCreation = true;
      window.templateRequests = 0;
      window.openedProjects = 0;
    });
    await button('Create Project').click();
    await purpose.selectOption('Home Design');
    await sample.click();
    const stalled = button('Create & Open Project', dialog);
    await stalled.click();
    await dialog.getByRole('status').filter({ hasText: 'Creating Project' }).waitFor();
    assert(await stalled.isDisabled());
    await dialog.getByRole('alert').filter({ hasText: 'could not be confirmed' }).waitFor({ timeout: 40000 });
    assert(await stalled.isEnabled());
    assert(await button('Cancel', dialog).isEnabled());
    assert.equal(await dialog.getByRole('textbox').first().inputValue(), 'Reading room');
    assert.equal(await purpose.inputValue(), 'Home Design');
    assert.equal(await dialog.getByRole('link', { name: 'Check Dashboard in a new tab' }).getAttribute('href'), '/dashboard');
    assert.equal(await page.evaluate(() => window.templateRequests), 1);
    assert.equal(await page.evaluate(() => window.openedProjects), 0);
    await page.evaluate(() => { window.stallCreation = false; });
    await button('Cancel', dialog).click();
    await dialog.waitFor({ state: 'detached' });
    console.log('PASS: stalled ThreeD Starter creation releases the draft after one request without navigating.');
    console.log('PASS: six Project starts at phone and desktop widths with simulated creation and workspace callbacks.');
    await page.evaluate(() => window.showModule());
    async function checkEditorLink(name, path) {
      const link = page.getByRole('link', { name: 'Edit ' + name + ' in a new tab' });
      await link.waitFor();
      assert.equal(await link.getAttribute('href'), '/admin/' + path);
      assert.equal(await link.getAttribute('target'), '_blank');
      assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
    }
    await checkEditorLink('Roma', 'threed/plants/1');
    await page.getByRole('tab', { name: 'Characters' }).click();
    await checkEditorLink('Gardener', 'threed/characters/1');
    await page.getByRole('tab', { name: 'Models' }).click();
    await button('Remove Tomato').waitFor();
    await checkEditorLink('Tomato', 'threed/models/1');
    assert(await page.getByRole('tablist').evaluate(el => el.scrollHeight <= el.clientHeight + 1), 'Wrapped tabs must stay inside the tab list');
    await button('Remove Tomato').click();
    await button('Remove', dialog).click();
    await button('Add Tomato').waitFor();
    assert.equal(await page.getByRole('link', { name: 'Edit Tomato in a new tab' }).count(), 0);
    await button('Add Tomato').click();
    await button('Remove Tomato').waitFor();
    assert.deepEqual(await page.evaluate(() => window.assignment), {
      projectId: 20,
      moduleId: 3,
      moduleType: 'threed',
      assetType: 'threed_models',
      assetId: 1,
    });
    await page.evaluate(() => window.showModule('multimedia'));
    for (const [tab, editor] of [
      ['Albums', 'albums/1/edit'],
      ['Tracks', 'tracks/1/edit'],
      ['Media', 'media/1'],
      ['Links', 'links/1'],
    ]) {
      await page.getByRole('tab', { name: tab, exact: true }).click();
      await checkEditorLink('owner', 'multimedia/' + editor);
      assert.equal(await page.getByRole('link', { name: 'Edit other in a new tab' }).count(), 0);
    }
    assert.deepEqual(errors, []);
    if (process.env.THREED_REVIEW_DIR) fs.writeFileSync(path.join(process.env.THREED_REVIEW_DIR, 'shared-components.html'), html);
    console.log('PASS Shared library, Project paging, confirmation, failed draft, Plant timing, Simulation and Roof fields in offline browser.');
  } finally {
    await browser.close();
  }
}
run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
