// Optional offline Leaflet check. Run with node src/libraries/scripts/validate-terrain-map-browser.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('@playwright/test');
const { buildSync } = require('esbuild');

const fixture = `
  import {createRoot} from 'react-dom/client';
  import L from 'leaflet';
  import {LeafletMap} from './src/components/map/LeafletMap';
  import {generateTerrainDefinition, defaultTerrainElevationColors, savedTerrainSurface} from './src/libraries/services/threed/terrains/terrain-core';
  import {projectLocalPositionToGeographicPosition} from './src/libraries/services/threed/markers/map-coordinate-core';

  L.TileLayer.prototype.createTile = () => document.createElement('div');
  L.Map.addInitHook(function() { window.map = this; });
  const definition = generateTerrainDefinition(91, 38.4, 38.4, 129, 129);
  const placement = {
    centerXM: 14,
    centerZM: -2,
    rotationYDeg: 0,
    scale: 1.1,
  };
  const perimeter = {
    centerXM: 20,
    centerZM: 6,
    widthM: 164.592,
    lengthM: 69.4944,
    rotationYDeg: 73,
  };
  definition.appearance.elevationColors = defaultTerrainElevationColors();
  definition.appearance.site = {
    ...placement,
    perimeter,
  };
  const terrain = savedTerrainSurface({
    name: 'Fixture',
    definition,
    placement,
  });
  const origin = {
    latitude: 39.5,
    longitude: -123.7,
    altitude: 10,
    headingDegrees: 22,
    metersPerSceneUnit: .3048,
  };
  const project = ({x,z}) => {
    const point = projectLocalPositionToGeographicPosition({
      x: x / origin.metersPerSceneUnit,
      y: 0,
      z: z / origin.metersPerSceneUnit,
    }, origin);
    return [point.latitude, point.longitude];
  };
  const center = project({x: 20, z: 6});
  const architecture = [{
    id: 'wall',
    closed: false,
    positions: [project({x: 15, z: 6}), project({x: 25, z: 6})],
  }];
  window.cornerError = rect => {
    const transform = rect.getScreenCTM();
    const angle = perimeter.rotationYDeg * Math.PI / 180;
    let error = 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * perimeter.widthM / 2;
      const z = sz * perimeter.lengthM / 2;
      const expected = map.latLngToContainerPoint(project({
        x: perimeter.centerXM + x * Math.cos(angle) + z * Math.sin(angle),
        z: perimeter.centerZM + z * Math.cos(angle) - x * Math.sin(angle),
      }));
      const corner = new DOMPoint(sx * rect.width.baseVal.value / 2, sz * rect.height.baseVal.value / 2).matrixTransform(transform);
      error = Math.max(error, Math.hypot(corner.x - expected.x, corner.y - expected.y));
    }
    return error;
  };
  const root = createRoot(document.getElementById('root'));
  window.actions = [];
  window.show = enabled => root.render(<LeafletMap terrain={enabled ? terrain : null} mapPoint={project}
    architectureLines={architecture} center={center} zoom={18} markers={[]} incidents={[]} placementActive
    onPlacement={() => actions.push('place')} onArchitectureSelect={id => actions.push(id)} />);
  show(true);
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
    format: 'iife',
    loader: { '.css': 'empty' },
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined });
  try {
    const page = await browser.newPage({
      viewport: {
        width: 1100,
        height: 760,
      },
      offline: true,
    });
    const errors = [];
    page.setDefaultTimeout(5000);
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.abort());
    await page.setContent('<style>body{margin:0}#root{width:1100px;height:760px;display:none}</style><div id="root"></div>');
    const css = fs.readFileSync(require.resolve('leaflet/dist/leaflet.css'), 'utf8');
    await page.addStyleTag({ content: css.replace(/url\(.*?\)/g, 'none') });
    await page.addScriptTag({ content: outputFiles[0].text });
    assert.deepEqual(errors, []);
    const overlay = page.locator('svg.leaflet-image-layer');
    const base = overlay.locator('rect').first();
    await page.locator('.leaflet-container').waitFor({ state: 'attached' });
    assert.equal(await overlay.count(), 0, 'Do not build the overlay while hidden');
    await page.evaluate(() => { document.getElementById('root').style.display = 'block'; });
    await overlay.waitFor({ state: 'visible' });
    assert.equal(await overlay.locator('path').count(), 6);
    assert.equal(await overlay.evaluate(element => getComputedStyle(element).pointerEvents), 'none');
    assert(await base.evaluate(rect => window.cornerError(rect)) < 1.6);
    await page.mouse.click(550, 380);
    await page.mouse.click(566, 433);
    assert.deepEqual(await page.evaluate(() => window.actions), ['wall', 'place']);
    await page.evaluate(() => { window.map.setZoom(20, { animate: false }); });
    assert(await base.evaluate(rect => window.cornerError(rect)) < 1.6);
    const wall = page.locator('path.leaflet-interactive');
    const before = await wall.boundingBox();
    await page.evaluate(() => { document.getElementById('root').style.height = '450px'; });
    await page.waitForFunction(() => window.map.getSize().y === 450);
    const after = await wall.boundingBox();
    assert(Math.abs(after.y - before.y + 155) < 1, 'Resizing Combined keeps the geographic center');
    await page.evaluate(() => window.show(false));
    await overlay.waitFor({ state: 'detached' });
    assert.equal(await wall.count(), 1);
    await page.evaluate(() => window.show(true));
    await overlay.waitFor({ state: 'visible' });
    assert.equal(await overlay.count(), 1);
    assert.deepEqual(errors, []);
    console.log('PASS Leaflet Terrain registration, deferred rendering, interactions, resizing and cleanup with offline tiles.');
  } finally {
    await browser.close();
  }
}
check().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
