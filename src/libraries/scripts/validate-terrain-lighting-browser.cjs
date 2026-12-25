// Optional offline pixel test. Run with node src/libraries/scripts/validate-terrain-lighting-browser.cjs.
// A browser with both WebGPU and WebGL 2 is required. No server, Project or HDR files.
const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
const { buildSync } = require('esbuild');

const fixture = `
  import * as THREE from 'three/webgpu';
  import { terrainColorNode, TerrainSurfaceMaterial } from './src/components/map/presentation/TerrainLevelMaterial';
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
    async function draw(lighting, settings = appearance) {
      const element = TerrainSurfaceMaterial({
        colorNode: terrainColorNode(settings),
        lighting,
      });
      const Material = element.type === 'meshBasicNodeMaterial' ? THREE.MeshBasicNodeMaterial : THREE.MeshStandardNodeMaterial;
      const material = new Material(element.props);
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
