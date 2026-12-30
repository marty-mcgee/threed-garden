// Optional software-only pixel check. THREED_LIGHTING_CAPTURE=1 saves matched PNGs under the OS temp folder.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('@playwright/test');
const { buildSync } = require('esbuild');

const fixture = `
  import * as THREE from 'three/webgpu';
  import { createRoot, extend, flushSync } from '@react-three/fiber';
  import { exteriorLighting } from './src/libraries/services/threed/architectural-lighting';
  import { SceneLighting } from './src/components/map/presentation/SceneEnvironment';
  import { createNaturalSky } from './src/components/map/presentation/natural-sky';
  import { DesignSceneObjects } from './src/components/threed/design/DesignSceneObjects';
  import { sceneExposure } from './src/components/map/presentation/ground-photo-color';
  import { resolveThreeDEnvironmentPreset } from './src/libraries/services/threed/environment-presets';
  import { DEFAULT_SCENE_SUNLIGHT, sceneVisualControls } from './src/libraries/services/threed/markers/project-view-state-core';
  import { newDesign, validateDesign } from './src/libraries/services/threed/design/document';

  // Synthetic house in metres, with the real Design parser, stacked walls and hosted openings.
  function house() {
    const doc = newDesign();
    const nodes = [];
    function node(id, x, z) {
      nodes.push({
        id,
        x,
        z,
      });
      return id;
    }
    const corners = (prefix, x, back, front) => [
      node(prefix + 'A', -x, back),
      node(prefix + 'B', x, back),
      node(prefix + 'C', x, front),
      node(prefix + 'D', -x, front),
    ];
    const base = corners('stone', 3, -2.5, 2.5);
    const [a, b, c, d] = corners('wall', 3, -2.5, 2.5);
    const ridge = node('ridge', 0, 2.5);
    const rear = node('rear', 0, -2.5);
    function wall(id, start, end, height, endHeight = height) {
      const foundation = id.startsWith('base');
      return {
        id,
        start,
        end,
        height,
        endHeight,
        levelId: foundation ? 'foundation' : 'ground',
        thickness: .18,
        elevation: 0,
        appearance: { color: foundation ? '#a79584' : '#316096' },
      };
    }
    const opening = (wallId, offset, width) => ({
      id: 'window-' + wallId,
      kind: 'window',
      wallId,
      offset,
      width,
      height: 1.5,
      sill: .42,
    });
    return validateDesign({
      ...doc,
      version: 20,
      stairs: [],
      levels: [
        ...doc.levels,
        {
          id: 'foundation',
          name: 'Foundation',
          elevation: -.9,
        },
      ],
      nodes,
      walls: [
        ...base.map((start, i) => wall('base' + i, start, base[(i + 1) % 4], .9)),
        wall('right', b, c, 2.4),
        wall('front-right', c, ridge, 2.4, 3.9),
        wall('front-left', ridge, d, 3.9, 2.4),
        wall('left', d, a, 2.4),
        wall('back-left', a, rear, 2.4, 3.9),
        wall('back-right', rear, b, 3.9, 2.4),
      ],
      openings: [
        opening('front-left', .16, 1.85),
        opening('front-right', .99, 1.85),
        opening('right', 1.5, 2),
      ],
      roofs: [
        {
          id: 'roof',
          levelId: 'ground',
          vertices: corners('roof', 3.4, -2.9, 2.9),
          thickness: .18,
          elevation: 2.2,
          kind: 'gable',
          direction: 90,
          pitch: 6,
          appearance: { color: '#404957' },
        },
      ],
      floors: [
        {
          id: 'patio',
          levelId: 'ground',
          vertices: corners('paving', 3.8, -3, 4.6),
          surface: 'patio',
          thickness: .14,
          elevation: -.89,
        },
        {
          id: 'floor',
          levelId: 'ground',
          vertices: [a, b, c, d],
          thickness: .14,
          elevation: 0,
          appearance: { color: '#967451' },
        },
      ],
    });
  }

  window.checkLighting = async capture => {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2', { antialias: true });
    const info = context?.getExtension('WEBGL_debug_renderer_info');
    if (!info || !/SwiftShader/i.test(context.getParameter(info.UNMASKED_RENDERER_WEBGL))) {
      throw new Error('This check requires the SwiftShader software renderer.');
    }
    const width = 1080;
    const height = 720;
    const doc = house();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#41464c');
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: '#597143' }));
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -1;
    grass.receiveShadow = true;
    scene.add(grass);
    const camera = new THREE.PerspectiveCamera(30, width / height, .1, 80);
    const preset = resolveThreeDEnvironmentPreset('threed-default');
    const frame = document.createElement('canvas');
    frame.width = width;
    frame.height = height;
    const pixels = frame.getContext('2d', { willReadFrequently: true });
    const images = {};
    extend(THREE);
    const root = createRoot(canvas);
    try {
      await root.configure({
        scene,
        camera,
        dpr: 1,
        size: {
          width,
          height,
          left: 0,
          top: 0,
        },
        frameloop: 'never',
        renderer: {
          context,
          forceWebGL: true,
          antialias: true,
          toneMappingExposure: sceneExposure,
          shadows: { type: THREE.PCFShadowMap },
        },
      });
      async function render(settings, name, sunlight = DEFAULT_SCENE_SUNLIGHT) {
        const store = flushSync(() => root.render(<>
          <DesignSceneObjects
            document={doc}
            projectId={1}
            metersPerSceneUnit={1}
            masonryLevelId="foundation"
            sky={settings.sky}
            reflections={settings.reflections}
            relief={settings.relief}
          />
          <SceneLighting
            preset={preset}
            sunlight={sunlight}
            settings={settings}
            ambient={settings.ambient ?? sceneVisualControls.ambient.initial}
            sun={settings.sun ?? sceneVisualControls.sun.initial}
            shadows={settings.shadow ?? sceneVisualControls.shadow.initial}
            layout={doc}
            centerX={0}
            centerZ={0}
          />
        </>));
        const { renderer } = store.getState();
        // Three updates light and material uniforms once per animation frame.
        await new Promise(requestAnimationFrame);
        renderer.render(scene, camera);
        const shadowLights = scene.children.filter(child => child.isLight && child.castShadow);
        if (settings.shadow === 0) {
          if (shadowLights.length) throw new Error('Zero shadows must disable the sun shadow map.');
        } else if (shadowLights.length !== 1 || shadowLights[0].shadow.map?.width !== 4096) {
          throw new Error('Expected the Scene sun to be the only shadow caster with a 4096 px map.');
        }
        pixels.drawImage(canvas, 0, 0);
        if (capture && name) images[name] = frame.toDataURL();
        return pixels.getImageData(0, 0, width, height).data;
      }
      function changed(a, b, [left, top, right, bottom] = [0, 0, width, height]) {
        let count = 0;
        for (let y = top; y < bottom; y++) {
          for (let x = left; x < right; x++) {
            const i = 4 * (y * width + x);
            if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) >= 3) count++;
          }
        }
        return count;
      }
      const before = {
        skyFill: 0,
        accent: 0,
        relief: undefined,
      };
      const after = { relief: sceneVisualControls.relief.initial };
      const views = {};
      async function compare(name, eye, target, crops = {}) {
        camera.position.set(...eye);
        camera.lookAt(...target);
        const original = await render(before, name + '-before');
        const lighting = await render({ relief: before.relief });
        const enhanced = await render(after, name + '-after');
        const flat = await render({ relief: 0 }, name + '-no-relief');
        const exterior = {};
        let glazing = 0;
        if (name === 'house') {
          // Keep the background fixed to isolate the glass response.
          const sky = createNaturalSky();
          const reflected = await render({
            ...after,
            sky,
          });
          const muted = await render({
            ...after,
            sky,
            reflections: 0,
          });
          glazing = changed(reflected, muted);
          await render(after);
          sky.dispose();
        }
        if (name === 'house') {
          for (const [key, option] of Object.entries(exteriorLighting)) {
            const lit = await render(option.settings, key, option.sunlight);
            const unshadowed = await render({
              ...option.settings,
              shadow: 0,
            }, key + '-no-shadow', option.sunlight);
            exterior[key] = changed(lit, unshadowed);
          }
        }
        const restored = await render(before);
        views[name] = {
          glazing,
          exterior,
          lighting: changed(original, lighting),
          relief: changed(flat, enhanced),
          restored: changed(original, restored),
          // A change to the stone in the corner of the roof view cannot pass the shingles check.
          crops: Object.fromEntries(Object.entries(crops).map(([key, box]) => [key, changed(flat, enhanced, box)])),
        };
        if (name === 'roof') {
          const fascia = [836, 555, 850, 570];
          views[name].fascia = changed(original, lighting, fascia);
          views[name].trimRelief = changed(flat, enhanced, fascia);
        }
      }
      // Start with the original mode. Changing presets must work after the first shader compilation.
      await compare('house', [10, 7, 15], [0, .9, .55]);
      await compare('roof', [5.4, 4.4, 6], [1.85, 2.55, 2.3], {
        shingles: [600, 20, 1040, 300],
      });
      await compare('patio', [4.6, 1.25, 5.25], [2.25, -.4, 2.7], {
        stone: [30, 190, 380, 250],
        pavers: [20, 470, 350, 690],
      });
      return {
        views,
        images,
      };
    } finally {
      root.unmount();
      grass.geometry.dispose();
      grass.material.dispose();
    }
  };
`;

async function check() {
  const { outputFiles } = buildSync({
    stdin: {
      contents: fixture,
      resolveDir: process.cwd(),
      loader: 'jsx',
    },
    jsx: 'automatic',
    bundle: true,
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const browser = await chromium.launch({
    channel: process.platform === 'win32' ? 'msedge' : undefined,
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--disable-background-networking',
    ],
  });
  try {
    const page = await browser.newPage({
      offline: true,
      serviceWorkers: 'block',
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.route('**/*', route => route.abort());
    await page.setContent('<!doctype html><title>Architectural lighting</title>');
    await page.addScriptTag({ content: outputFiles[0].text });
    const capture = process.env.THREED_LIGHTING_CAPTURE === '1';
    const { views, images } = await page.evaluate(flag => window.checkLighting(flag), capture);
    if (capture) {
      const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'threed-lighting-'));
      for (const [name, data] of Object.entries(images)) {
        fs.writeFileSync(path.join(folder, name + '.png'), Buffer.from(data.split(',')[1], 'base64'));
      }
      console.log('Matched architectural views', folder);
    }
    assert.deepEqual(errors, []);
    for (const [name, view] of Object.entries(views)) {
      if (name === 'house') {
        assert(view.glazing > 100, 'Window glass should respond to environment intensity, changed pixels ' + view.glazing);
        assert(view.exterior.daylight > 1000, 'Daylight must cast visible shadows: ' + view.exterior.daylight);
        assert(view.exterior.afternoon > 1000, 'Late afternoon must cast visible shadows: ' + view.exterior.afternoon);
      }
      assert(view.lighting > 1000, name + ' should respond to lighting');
      assert(view.relief > 100, name + ' should respond to relief');
      assert.equal(view.restored, 0, name + ' should return to its original appearance');
      if (name === 'roof') {
        assert(view.fascia > 100, 'Side light should reveal the fascia');
        assert.equal(view.trimRelief, 0, 'Shingle relief should leave the fascia smooth');
      }
      for (const [material, count] of Object.entries(view.crops)) {
        assert(count > 100, material + ' should respond to relief, changed pixels ' + count);
      }
      console.log('PASS SwiftShader WebGL 2', name, view);
    }
  } finally {
    await browser.close();
  }
}

check().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
