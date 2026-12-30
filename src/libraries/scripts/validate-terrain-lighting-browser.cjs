// Optional offline pixel test. Run with node src/libraries/scripts/validate-terrain-lighting-browser.cjs.
// A browser with both WebGPU and WebGL 2 is required. No server, Project or HDR files.
const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
const { buildSync } = require('esbuild');

const fixture = `
  import * as THREE from 'three/webgpu';
  import { uniform } from 'three/tsl';
  import { createNaturalSky } from './src/components/map/presentation/natural-sky';
  import { terrainColorNode, terrainDetailNodes, TerrainSurfaceMaterial } from './src/components/map/presentation/TerrainLevelMaterial';
  import { paintTerrainContact } from './src/components/map/presentation/terrain-contact';
  import { sceneExposure } from './src/components/map/presentation/ground-photo-color';
  import { defaultTerrainElevationColors, terrainElevationColor } from './src/libraries/services/threed/terrains/terrain-core';

  window.checkTerrain = async forceWebGL => {
    const renderer = new THREE.WebGPURenderer({
      forceWebGL,
      antialias: true,
    });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = sceneExposure;
    renderer.setSize(700, 100);
    await renderer.init();
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-3.5, 3.5, .5, -.5, .1, 20);
    camera.position.z = 10;
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(0, 0, 5);
    const ambient = new THREE.AmbientLight(0xffffff, 1.5);
    scene.add(sun, ambient);

    const palette = defaultTerrainElevationColors();
    palette.seaLevelM = -3.15;
    const appearance = {
      color: '#527b38',
      elevationColors: palette,
    };
    const heights = [-.2, .05, .12, .45, .8, 1.45, 1.9].map(delta => palette.seaLevelM + delta);
    const panels = heights.map((height, index) => {
      const geometry = new THREE.PlaneGeometry(1, 1);
      geometry.setAttribute('terrainHeight', new THREE.Float32BufferAttribute(new Array(4).fill(height), 1));
      const mesh = new THREE.Mesh(geometry);
      mesh.position.x = index - 3;
      scene.add(mesh);
      return mesh;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 700;
    canvas.height = 100;
    const context = canvas.getContext('2d');
    async function draw(lighting, settings = appearance, nodes = {}) {
      const element = TerrainSurfaceMaterial({
        colorNode: terrainColorNode(settings),
        lighting,
      });
      const Material = element.type === 'meshBasicNodeMaterial' ? THREE.MeshBasicNodeMaterial : THREE.MeshStandardNodeMaterial;
      const material = new Material({ ...element.props, ...nodes });
      for (const panel of panels) panel.material = material;
      await new Promise(requestAnimationFrame);
      renderer.render(scene, camera);
      context.drawImage(renderer.domElement, 0, 0);
      material.dispose();
      return panels.map((_, index) => {
        const pixel = context.getImageData(50 + 100 * index, 50, 1, 1).data;
        return '#' + [...pixel.slice(0, 3)].map(v => v.toString(16).padStart(2, '0')).join('');
      });
    }

    const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2';
    const expected = heights.map(h => terrainElevationColor(palette, h, appearance.color));
    const saved = await draw('palette');
    const lit = await draw('scene');
    const surface = {
      definition: {
        widthM: 8,
        lengthM: 8,
        columns: 2,
        rows: 2,
        heightsM: [0, 0, 0, 0],
        appearance,
      },
      placement: {
        centerXM: 0,
        centerZM: 0,
        rotationYDeg: 90,
        scale: 1,
      },
    };
    const design = {
      nodes: [[.6, -.4], [1.4, -.4], [1.4, .4], [.6, .4]].map(([x, z], id) => ({ id, x, z })),
      levels: [{ id: 'base', elevation: 0 }],
      floors: [{
        vertices: [0, 1, 2, 3],
        levelId: 'base',
        thickness: .1,
        elevation: .2,
      }],
      walls: [],
    };
    const mask = new THREE.CanvasTexture(document.createElement('canvas'));
    mask.image.width = mask.image.height = 256;
    mask.flipY = false;
    async function detailed(level, strength = 1) {
      paintTerrainContact(mask.image, surface, design, level);
      mask.needsUpdate = true;
      return draw('scene', appearance, terrainDetailNodes(surface, 1, mask, uniform(strength)));
    }
    const contact = await detailed('base');
    const hidden = await detailed('other');
    const disabled = await detailed('base', 0);
    const sky = createNaturalSky();
    scene.background = sky;
    const distant = await draw('scene', appearance, terrainDetailNodes(surface, 5, mask, uniform(0), sky));
    // With the rotated site, panel 4 is five metres along local Z.
    // It must retain its full color half a metre inside an 11 m site.
    async function edgeSample(lengthM) {
      const site = {
        ...surface,
        definition: {
          ...surface.definition,
          lengthM,
        },
      };
      const samples = await draw('scene', appearance, terrainDetailNodes(site, 5, mask, uniform(0), sky));
      return samples[4];
    }
    const interior = await edgeSample(20);
    const nearEdge = await edgeSample(11);
    const atEdge = await edgeSample(10);
    scene.background = null;
    sky.dispose();
    const restored = await detailed('other');
    mask.dispose();
    sun.color.set('#68b8fc');
    sun.intensity = 3.6;
    ambient.intensity = .6;
    const blue = await draw('scene');
    const stable = await draw('palette');
    sun.intensity = ambient.intensity = 0;
    const dark = await draw('scene');
    const plain = await draw('palette', { color: '#586647' });
    palette.waterEnabled = false;
    palette.bands[2].enabled = false;
    const filtered = await draw('palette');
    const enabled = heights.map(h => terrainElevationColor(palette, h, appearance.color));
    for (const panel of panels) panel.geometry.dispose();
    renderer.dispose();
    return {
      backend,
      distant,
      interior,
      nearEdge,
      atEdge,
      restored,
      contact,
      hidden,
      disabled,
      expected,
      saved,
      lit,
      blue,
      stable,
      dark,
      plain,
      filtered,
      enabled,
    };
  };
`;

async function check() {
  const { outputFiles } = buildSync({
    stdin: {
      contents: fixture,
      resolveDir: process.cwd(),
    },
    jsx: 'automatic',
    bundle: true,
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined });
  try {
    const page = await browser.newPage({
      offline: true,
      serviceWorkers: 'block',
    });
    // WebGPU requires a secure context. Fulfill only this synthetic document in memory.
    const url = 'https://terrain.test/';
    await page.route('**/*', route => route.request().url() === url
      ? route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><title>Terrain colors</title>',
        })
      : route.abort());
    await page.goto(url);
    await page.addScriptTag({ content: outputFiles[0].text });
    for (const forceWebGL of [true, false]) {
      const result = await page.evaluate(flag => window.checkTerrain(flag), forceWebGL);
      assert.equal(result.backend, forceWebGL ? 'WebGL2' : 'WebGPU');
      assert.deepEqual(result.hidden, result.disabled);
      assert.notDeepEqual(result.distant, result.disabled);
      assert.equal(result.nearEdge, result.interior, 'Terrain detail survives near the perimeter');
      assert.notEqual(result.atEdge, result.interior, 'The perimeter still blends into the panorama');
      assert.deepEqual(result.restored, result.disabled);
      const brightness = hex => hex.slice(1).match(/../g).reduce((sum, value) => sum + parseInt(value, 16), 0);
      const shadows = result.hidden.map((color, i) => brightness(color) - brightness(result.contact[i]));
      assert(shadows[4] > 20, 'The rotated footprint darkens the panel at x = 1');
      assert(shadows.every((value, index) => index === 4 || Math.abs(value) <= 5),
        'Only a soft fringe may reach adjacent panels: ' + shadows);
      assert.equal(result.contact[0], result.lit[0], 'Water retains its original shading');
      assert.equal(new Set(result.expected).size, 7);
      assert.deepEqual(result.saved, result.expected);
      assert.deepEqual(result.stable, result.saved);
      assert.notDeepEqual(result.lit, result.blue);
      assert(result.dark.every(value => value === '#000000'));
      assert(result.plain.every(value => value === '#586647'));
      assert.deepEqual(result.filtered, result.enabled);
      console.log('PASS', result.backend, 'Terrain lighting, palette colors and disabled bands.');
    }
  } finally {
    await browser.close();
  }
}
check().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
