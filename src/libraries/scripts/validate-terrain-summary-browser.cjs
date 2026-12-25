// Optional offline check. No dev server, saved sessions or live API calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');
const { buildSync } = require('esbuild');
const postcss = require('postcss');
const tailwind = require('@tailwindcss/postcss');

const fixture = `
  import { useState } from 'react';
  import { createRoot } from 'react-dom/client';
  import { ProjectTerrainDialog } from './src/components/map/panels/ProjectTerrainDialog';
  import { TerrainSummary } from './src/components/threed/terrains/TerrainSummary';
  import { ProjectTerrainSummary } from './src/components/admin/projects/ProjectTerrainSummary';
  import { terrainPreviewSurface } from './src/components/admin/threed/terrains/terrain-preview';
  import { SceneAppearanceControls } from './src/components/map/panels/SceneAppearanceControls';
  import { TerrainDetailsCard } from './src/components/map/details/TerrainDetailsCard';
  import { generateTerrainDefinition, defaultTerrainElevationColors, savedTerrainSurface } from './src/libraries/services/threed/terrains/terrain-core';

  const site = {
    centerXM: 8,
    centerZM: -10,
    rotationYDeg: 0,
    scale: 1,
  };
  const terrain = {
    id: 9,
    name: 'Sample garden',
  };
  const revisions = [14, 13, 12].map(revision => {
    const row = generateTerrainDefinition(revision, 38.4, 38.4, 65, 65);
    row.appearance.elevationColors = defaultTerrainElevationColors();
    row.appearance.site = {
      ...site,
      perimeter: {
        centerXM: -7.9248,
        centerZM: 22.5552,
        widthM: revision === 12 ? 151 : 164.592,
        lengthM: 69.4944,
        rotationYDeg: 73,
      },
    };
    if (revision > 12) row.appearance.color = '#61824f';
    return {
      ...row,
      revision,
    };
  });
  const assigned = {
    name: terrain.name,
    definition: revisions[2],
    placement: {
      id: '99ef5524-58e1-4c94-8521-bad97a0257a3',
      threedId: 3,
      terrainId: 9,
      terrainRevision: 12,
      ...site,
    },
  };
  window.latest = 13;
  window.requests = [];
  window.fetch = async (url, options = {}) => {
    window.requests.push([url, options.method ?? 'GET']);
    const item = {
      ...terrain,
      revision: window.latest,
    };
    const ok = data => Response.json({
      success: true,
      data,
    });
    if (url === '/api/map/threed?projectId=20&terrainOnly=true') return Response.json({
      success: true,
      projectContext: {
        projectId: 20,
        canEdit: true,
        terrain: assigned,
      },
    });
    if (url === '/api/threed/terrains') return ok([item]);
    if (url === '/api/threed/terrains?id=9&summary=true') return window.fail ? Response.error() : ok(item);
    if (url === '/api/threed/terrains?id=9') return ok({
      ...terrain,
      revisions: revisions.filter(value => value.revision <= window.latest),
    });
    if (url.startsWith('/api/project/assets?') && url.includes('checkAssignment=true')) {
      return new Promise(resolve => {
        window.confirmAssignment = () => resolve(Response.json({
          success: true,
          assigned: true,
        }));
      });
    }
    throw new Error(url);
  };
  function Fixture() {
    const [open, setOpen] = useState(false);
    const [owner, setOwner] = useState(false);
    const [draft, setDraft] = useState(assigned);
    return <div className="mx-auto max-w-sm space-y-4 p-4">
      <button onClick={() => setOwner(true)}>Owner</button>
      <button onClick={() => setOpen(true)}>Compare</button>
      {draft && <TerrainSummary surface={draft} savedPlacement={assigned.placement} checkLatest={owner} />}
      <ProjectTerrainDialog open={open} projectId={20} modules={[{id: 3, name: 'Garden'}, {id: 4, name: 'House'}]}
        surface={draft} savedSurface={assigned} onChange={setDraft} onClose={() => setOpen(false)} />
    </div>;
  }
  const root = createRoot(document.getElementById('root'));
  root.render(<Fixture />);
  window.showHosts = () => {
    const resolved = savedTerrainSurface(assigned);
    const editor = {
      id: 9,
      revision: 12,
      map: { definition: terrainPreviewSurface(assigned.definition).definition },
    };
    const value = {
      environment: 'threed-default',
      cameraMode: 'stationary',
      azimuth: 0,
      elevation: 45,
      activeLayers: [],
      autoRotate: false,
      showGizmo: true,
      showGrid: false,
      showSimulations: false,
      designTransparency: false,
    };
    const ground = {
      enabled: false,
      available: false,
      unitsPerSceneUnit: 1,
      unitLabel: 'm',
      size: 200,
      height: 0,
    };
    root.render(<div className="grid grid-cols-4 gap-3 p-3">
      <div><TerrainSummary surface={assigned} editor={editor} label="Saved" /></div>
      <div><ProjectTerrainSummary projectId={20} /></div>
      <div><SceneAppearanceControls disabled={false} settings={{}} toggles={{}} value={value} ground={ground}
        terrain={resolved} cameraFov={45} terrainLighting="scene" savedTerrainPlacement={assigned.placement} /></div>
      <div className="relative"><TerrainDetailsCard surface={assigned} fitted={resolved} projectId="20"
        savedPlacement={assigned.placement} canEdit leftOffsetRem={0} /></div>
    </div>);
  };
`;

async function check() {
  const { outputFiles } = buildSync({
    stdin: {
      resolveDir: process.cwd(),
      loader: 'tsx',
      contents: fixture,
    },
    bundle: true,
    write: false,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const from = path.resolve('src/app/globals.css');
  const { css } = await postcss([tailwind()]).process(fs.readFileSync(from, 'utf8'), { from });
  const browser = await chromium.launch({
    channel: process.platform === 'win32' ? 'msedge' : undefined,
    args: [
      '--disable-gpu',
      '--disable-webgl',
      '--disable-background-networking',
    ],
  });
  try {
    const page = await browser.newPage({
      viewport: {
        width: 1280,
        height: 980,
      },
      hasTouch: true,
      offline: true,
    });
    const errors = [];
    page.setDefaultTimeout(5000);
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.abort());
    await page.setContent('<html class="dark"><body><main id="root"></main></body></html>');
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: outputFiles[0].text });
    const button = name => page.getByRole('button', { name });
    const dialog = page.getByRole('dialog');
    const assigned = page.getByRole('region', { name: 'Assigned Terrain' });
    await assigned.waitFor();
    assert.deepEqual(await page.evaluate(() => window.requests), [], 'Guest summary must not call the owner API');
    await button('Owner').click();
    await assigned.getByText(/Newer revision available.*13/).waitFor();
    await page.evaluate(() => { window.fail = true; });
    const refresh = button('Check latest Terrain revision');
    await refresh.click();
    await assigned.getByText('Latest revision unavailable').waitFor();
    assert(await refresh.evaluate(element => element === document.activeElement));
    await page.evaluate(() => { window.fail = false; });
    await refresh.click();
    await assigned.getByText(/Newer revision available.*13/).waitFor();
    await button('Compare').click();
    await button(/Preview latest.*13/).click();
    const preview = dialog.getByRole('region', { name: 'Preview Terrain' });
    const saved = dialog.getByRole('region', { name: 'Saved in Project Terrain' });
    await preview.getByText('164.592 × 69.4944 m').waitFor();
    await saved.getByText('151 × 69.4944 m').waitFor();
    assert.equal(await dialog.getByText('38.4 × 38.4 m').count(), 2);
    assert.equal(await dialog.getByText('73° / 1×').count(), 2);
    assert.equal(await preview.getByRole('listitem').count(), 8);
    const map = preview.getByRole('application');
    const output = preview.locator('output');
    await map.hover();
    await output.getByText(/Elevation/).waitFor();
    await map.focus();
    await page.keyboard.press('Home');
    const center = await output.textContent();
    await page.keyboard.press('Shift+ArrowRight');
    await page.waitForFunction(initial => document.querySelector('[aria-label="Preview Terrain"] output').textContent !== initial, center);
    await page.keyboard.press('Home');
    assert.equal(await output.textContent(), center);
    await preview.locator('summary').click();
    await preview.getByText('#61824f', { exact: true }).last().waitFor();
    await preview.locator('summary').click();
    await page.mouse.move(0, 0);
    await dialog.locator('.project-setup-body').evaluate(node => { node.scrollTop = 0; });
    for (const width of [1280, 320]) {
      await page.setViewportSize({
        width,
        height: width === 320 ? 720 : 980,
      });
      await page.evaluate(dark => document.documentElement.classList.toggle('dark', dark), width !== 320);
      assert(await dialog.evaluate(node => [node, ...node.querySelectorAll('.project-setup-body, section')].every(el => el.scrollWidth <= el.clientWidth + 1)), 'No horizontal overflow');
      const before = await saved.boundingBox();
      const after = await preview.boundingBox();
      assert(width === 320 ? after.y > before.y + before.height : before.y === after.y);
      if (width > 320) {
        const left = await saved.getByText('Footprint').boundingBox();
        const right = await preview.getByText('Footprint').boundingBox();
        assert.equal(left.y, right.y, 'Measurements line up even with different footprints');
      }
      if (process.env.TERRAIN_REVIEW_DIR) await dialog.screenshot({ path: path.join(process.env.TERRAIN_REVIEW_DIR, 'terrain-' + width + '.png') });
    }
    await map.tap();
    await output.getByText(/Elevation/).waitFor();
    const remove = page.getByRole('button', { name: 'Remove Terrain', exact: true });
    await remove.click();
    const confirmation = page.getByRole('dialog', { name: /Remove Terrain from/ });
    await confirmation.getByText(/Save Project to keep/).waitFor();
    await page.keyboard.press('Escape');
    await confirmation.waitFor({ state: 'detached' });
    await page.waitForFunction(() => document.activeElement.textContent === 'Remove Terrain');
    assert(await dialog.isVisible(), 'Cancel preserves the preview in the parent dialog');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    assert(await button('Compare').evaluate(element => element === document.activeElement));
    await assigned.getByText(/Assigned.*Revision 12/).waitFor();
    await button('Compare').click();
    await button(/Preview latest.*13/).click();
    await page.evaluate(() => {
      window.latest = 14;
      window.dispatchEvent(new Event('focus'));
    });
    await button(/Preview latest.*14/).waitFor();
    await preview.getByText(/Preview.*Revision 13/).waitFor();
    assert(await page.evaluate(() => window.requests.every(([url, method]) => method === 'GET' && url.startsWith('/api/threed/terrains'))));
    await button('Use in Project').click();
    await page.waitForFunction(() => Boolean(window.confirmAssignment));
    assert(await dialog.getByRole('combobox', { name: /ThreeD Module/ }).isDisabled());
    await page.evaluate(() => window.confirmAssignment());
    await dialog.waitFor({ state: 'detached' });
    const draft = page.getByRole('region', { name: 'Project draft Terrain' });
    await draft.getByText(/Project draft.*Revision 13/).waitFor();
    await draft.getByText(/Saved in Project.*Revision 12/).waitFor();
    await draft.getByText(/Newer revision available.*14/).waitFor();
    assert(await page.evaluate(() => window.requests.every(([, method]) => method === 'GET')));
    await page.setViewportSize({
      width: 1280,
      height: 960,
    });
    await page.evaluate(() => window.showHosts());
    await page.getByText('Assigned Terrain', { exact: false }).first().click();
    await page.waitForFunction(() => document.querySelectorAll('section[aria-label$=" Terrain"] figure').length === 4);
    const sections = page.locator('section[aria-label$=" Terrain"]');
    for (const dark of [false, true]) {
      await page.evaluate(active => document.documentElement.classList.toggle('dark', active), dark);
      const summaries = await sections.evaluateAll(nodes => nodes.map(node => ({
        dimensions: node.querySelector('dl').innerText,
        palette: Array.from(node.querySelectorAll('[data-terrain-level]'), row => row.title),
        map: node.querySelector('figure svg').getAttribute('viewBox'),
        fits: node.scrollWidth <= node.clientWidth + 1,
      })));
      assert.equal(summaries.length, 4);
      assert(summaries[0].fits);
      for (const summary of summaries.slice(1)) assert.deepEqual(summary, summaries[0]);
    }
    assert.deepEqual(errors, []);
    console.log('PASS Four Terrain summaries share measurements, height map dimensions and Level Colors in both themes.');
    console.log('PASS Terrain preview, inspection, responsive comparison, stale revision refresh, cancellation and explicit use with mocked reads.');
  } finally {
    await browser.close();
  }
}

check().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
