// Execute the actual procedural Scene components with commit/replay scheduling
// and installed Three.js textures. No renderer, API, database or storage access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const THREE = require('three');

const file = 'src/components/map/presentation/SceneEnvironment.tsx';
const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const names = [
  'createGrassTexture',
  'ProceduralDaylightBackground',
  'HighResolutionEnvironmentBackground',
  'SceneBackdrop',
  'SceneLighting',
  'InteractiveGround',
  'ShadowLight',
];
const declarations = names.map(name => {
  const node = source.statements.find(value => ts.isFunctionDeclaration(value) && value.name?.text === name);
  assert(node, `Actual Scene component/helper ${name} must exist`);
  return node.getText(source).replace(/^export\s+/, '');
});
const records = [];
class ObservedCanvasTexture extends THREE.CanvasTexture {
  constructor(canvas) {
    super(canvas);
    const record = { texture: this, disposals: 0, canvas };
    this.addEventListener('dispose', () => { record.disposals += 1; });
    records.push(record);
  }
}
function canvas() {
  const commands = [];
  const context = {};
  for (const method of ['fillRect', 'beginPath', 'moveTo', 'lineTo', 'stroke', 'ellipse', 'fill']) {
    context[method] = (...args) => commands.push([method, ...args]);
  }
  for (const property of ['fillStyle', 'strokeStyle', 'lineWidth']) {
    Object.defineProperty(context, property, { set(value) { commands.push([property, value]); } });
  }
  for (const method of ['createLinearGradient', 'createRadialGradient']) {
    context[method] = (...args) => {
      const gradient = { method, args, stops: [] };
      commands.push(gradient);
      return { addColorStop(...stop) { gradient.stops.push(stop); } };
    };
  }
  return { width: 0, height: 0, commands, getContext(type) { assert.equal(type, '2d'); return context; } };
}
let active;
const sameDeps = (a, b) => a && b && a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
function effect(setup, deps, phase) {
  const index = active.cursor++;
  const previous = active.slots[index];
  active.next[index] = { setup, deps, phase, cleanup: previous?.cleanup };
  if (!previous || !sameDeps(previous.deps, deps)) active.changed.push(index);
}
const context = vm.createContext({
  ...require('../services/threed/architectural-lighting.ts'),
  groundTextureTint: '#c6c6c6',
  THREE: { ...THREE, CanvasTexture: ObservedCanvasTexture },
  document: { createElement(type) { assert.equal(type, 'canvas'); return canvas(); } },
  React: { createElement(type, props, ...children) { return { type, props: { ...props, children } }; } },
  Plane: 'Plane',
  Environment: 'Environment',
  useThree(selector = state => state) { return selector({ scene: active.scene }); },
  useRef(initial) {
    const index = active.cursor++;
    const value = active.slots[index] ?? { current: initial };
    active.next[index] = value;
    return value;
  },
  useMemo(create, deps) {
    const index = active.cursor++;
    const previous = active.slots[index];
    const value = previous && sameDeps(previous.deps, deps) ? previous : { value: create(), deps };
    active.next[index] = value;
    return value.value;
  },
  useEffect: (setup, deps) => effect(setup, deps, 'passive'),
  useLayoutEffect: (setup, deps) => effect(setup, deps, 'layout'),
});
vm.runInContext(ts.transpileModule(declarations.join('\n'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
}).outputText, context);

function harness(name, scene = new THREE.Scene()) {
  const host = { scene, slots: [], next: [], cursor: 0, changed: [], materials: new Map(), output: null };
  function render(props = {}, commit = true) {
    host.cursor = 0;
    host.next = [];
    host.changed = [];
    active = host;
    const output = context[name](props);
    active = null;
    if (!commit) return output;
    const refs = new Set();
    function attach(node) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(attach); return; }
      if (node.type === 'directionalLight') node.props.ref.current ??= new THREE.DirectionalLight();
      if (node.type === 'meshStandardMaterial') {
        const ref = node.props.ref;
        assert(ref, 'Procedural grass material has an explicit owner');
        refs.add(ref);
        const material = host.materials.get(ref) ?? new THREE.MeshStandardMaterial();
        material.setValues({ color: node.props.color, roughness: node.props.roughness, metalness: node.props.metalness });
        host.materials.set(ref, material);
        ref.current = material;
      }
      attach(node.props?.children);
    }
    attach(output);
    for (const [ref, material] of host.materials) {
      if (!refs.has(ref)) { ref.current = null; material.dispose(); host.materials.delete(ref); }
    }
    // React releases all changed effects before setting up their successors.
    for (const index of host.changed) host.slots[index]?.cleanup?.();
    host.slots = host.next;
    for (const index of host.changed) host.slots[index].cleanup = host.slots[index].setup();
    host.output = output;
    return output;
  }
  function cleanup(phase) {
    for (const slot of host.slots) {
      if (phase && slot?.phase !== phase) continue;
      slot?.cleanup?.();
      if (slot && 'cleanup' in slot) slot.cleanup = undefined;
    }
  }
  return {
    host, render,
    cleanupEffects: cleanup,
    replay() {
      cleanup();
      for (const slot of host.slots) if (slot?.setup) slot.cleanup = slot.setup();
    },
    unmount() {
      cleanup();
      for (const [ref, material] of host.materials) { ref.current = null; material.dispose(); }
      host.materials.clear();
      host.slots = [];
    },
    material() { return [...host.materials.values()][0]; },
  };
}
const record = texture => {
  const value = records.find(item => item.texture === texture);
  assert(value, 'Expected an owned procedural texture');
  return value;
};
const live = texture => assert.equal(record(texture).disposals, 0, 'Active texture must not have been disposed');
const released = texture => assert.equal(record(texture).disposals, 1, 'Owned texture must be disposed exactly once');
const shared = new THREE.Texture();
let sharedDisposals = 0;
shared.addEventListener('dispose', () => { sharedDisposals += 1; });
const sharedObservers = new Set();
const addSharedListener = shared.addEventListener.bind(shared);
const removeSharedListener = shared.removeEventListener.bind(shared);
shared.addEventListener = (type, listener) => {
  if (type === 'dispose') sharedObservers.add(listener);
  return addSharedListener(type, listener);
};
shared.removeEventListener = (type, listener) => {
  if (type === 'dispose') sharedObservers.delete(listener);
  return removeSharedListener(type, listener);
};

// A blank Environment without a color would silently start a cube texture load.
const neutral = { lightingPreset: null };
const backdrop = context.SceneBackdrop({
  preset: neutral,
  intensity: 1,
});
assert.equal(backdrop.type, 'Environment');
assert.match(backdrop.props.color, /^#[\da-f]{6}$/i);
assert(!backdrop.props.preset && !backdrop.props.files && !backdrop.props.map);
const rig = (ambient, settings, preset = neutral) => {
  const [base, sun, fill] = context.SceneLighting({
    preset,
    settings,
    sunlight: {
      azimuth: 24,
      elevation: 52,
    },
    ambient,
    sun: 1.5,
    shadows: 0.3,
  }).props.children;
  return [base, sun, ...fill.props.children];
};
const lights = rig(0);
assert.deepEqual(lights.map(light => light.type), [
  'ambientLight',
  context.ShadowLight,
  'hemisphereLight',
  'directionalLight',
]);
assert(lights.slice(2).every(light => !light.props.castShadow && light.props.intensity === 0));
const [base, , sky, accent] = rig(1);
assert(base.props.intensity < 1 && base.props.intensity > 0);
assert(sky.props.intensity > 0 && accent.props.intensity > 0);
assert(!accent.props.castShadow);
const aligned = rig(2, {
  skyFill: 1,
  accent: 0.4,
  accentDirection: 90,
});
assert.equal(aligned[0].props.intensity, 0);
assert.equal(aligned[3].props.intensity, 0.8);
const [x, y, z] = aligned[3].props.position;
assert(x > .9 && y > 0 && y < .5 && Math.abs(z) < 1e-8);
const flat = rig(1, {
  skyFill: 0,
  accent: 0,
});
assert.equal(flat[0].props.intensity, 1);
assert(flat.slice(2).every(light => light.props.intensity === 0));
const forest = rig(1, {
  accent: 1,
  skyFill: 1,
}, { lightingPreset: 'forest' });
assert.equal(forest[0].props.intensity, 1);
assert.equal(forest[2].props.intensity, .22);
assert.equal(forest[3].props.intensity, .4);
assert.equal(lights[0].props.intensity, 0);
assert.equal(lights[1].props.intensity, 1.5);
assert.equal(lights[1].props.strength, 0.3);
assert.equal(lights[1].props.azimuth, 24);
assert.equal(lights[1].props.elevation, 52);

const shadowScene = new THREE.Scene();
const caster = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
caster.castShadow = true;
shadowScene.add(caster);
const sun = harness('ShadowLight', shadowScene);
const sunSettings = { centerX: 2, centerZ: 3, azimuth: 90, elevation: 45, layout: {}, intensity: 1 };
const noShadow = sun.render({ ...sunSettings, strength: 0 });
const light = noShadow.props.ref.current;
const direction = light.position.clone().sub(light.target.position).normalize();
assert.equal(noShadow.props.castShadow, false);
assert.equal(caster.geometry.boundingBox, null, 'Reduced Graphics must skip shadow caster measurements');
assert(direction.distanceTo(new THREE.Vector3(1, 1, 0).normalize()) < 1e-10, 'Reduced Graphics must retain the configured sun direction');
assert.equal(sun.render({ ...sunSettings, intensity: 0, strength: 1 }).props.castShadow, false);
assert.equal(caster.geometry.boundingBox, null, 'A sun with zero intensity must skip shadow caster measurements');
assert.equal(sun.render({ ...sunSettings, strength: 1 }).props.castShadow, true);
assert(caster.geometry.boundingBox, 'Enabling shadows must update caster bounds');
assert(light.position.clone().sub(light.target.position).normalize().distanceTo(direction) < 1e-10);
assert.equal(noShadow.props.color.getHex(), 0xffffff, 'Default 45 degree sun stays neutral');
const lowSun = sun.render({
  ...sunSettings,
  elevation: 22,
  strength: 1,
});
assert(lowSun.props.color.r > lowSun.props.color.g && lowSun.props.color.g > lowSun.props.color.b,
  'Low direct light should warm without tinting the whole Scene');
sun.unmount();
light.dispose();
caster.geometry.dispose();
caster.material.dispose();

// No effect commit means no GPU-resource ownership, including discarded renders.
const abandoned = harness('ProceduralDaylightBackground');
abandoned.render({}, false);
const abandonedGround = harness('InteractiveGround');
abandonedGround.render({ size: 40 }, false);
assert.equal(records.length, 0, 'Abandoned render must not allocate a procedural texture');

const scene = new THREE.Scene();
scene.background = shared;
const daylight = harness('ProceduralDaylightBackground', scene);
daylight.render();
const firstSky = scene.background;
live(firstSky);
assert.equal(firstSky.mapping, THREE.EquirectangularReflectionMapping);
assert.equal(firstSky.colorSpace, THREE.SRGBColorSpace);
assert.equal(firstSky.image.width, 2048);
assert.equal(firstSky.image.height, 1024);
assert.deepEqual(firstSky.image.commands.find(command => command.method === 'createLinearGradient'), {
  method: 'createLinearGradient', args: [0, 0, 0, 1024],
  stops: [[0, '#397bb8'], [0.42, '#78add4'], [0.72, '#c7d9df'], [1, '#ead8b9']],
});
daylight.render();
assert.equal(scene.background, firstSky, 'Unchanged render must preserve the active texture');
daylight.replay();
const replaySky = scene.background;
released(firstSky);
live(replaySky);
assert.notEqual(replaySky, firstSky, 'Effect replay must acquire a fresh texture');
assert.equal(JSON.stringify(replaySky.image.commands), JSON.stringify(firstSky.image.commands), 'Sky drawing stays deterministic across replay');
daylight.unmount();
released(replaySky);
assert.equal(scene.background, shared, 'A usable shared previous background is restored');
assert.equal(sharedDisposals, 0);
assert.equal(sharedObservers.size, 0, 'Background cleanup removes its previous-texture listener');

// Fiber updates/restores its environment in layout effects. Exercise its actual
// helper: departing layout cleanup must finish before the successor captures
// the previous background; passive cleanup would run too late.
const fiberShared = path.join(path.dirname(require.resolve('@react-three/fiber')), 'shared');
const environmentFile = fs.readdirSync(fiberShared).filter(file => file.endsWith('.mjs')).map(file => path.join(fiberShared, file)).find(file => fs.readFileSync(file, 'utf8').includes('function setEnvProps('));
assert(environmentFile, 'Installed Fiber environment helper must exist');
const environmentSource = ts.createSourceFile(environmentFile, fs.readFileSync(environmentFile, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const setEnvPropsNode = environmentSource.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'setEnvProps');
assert(setEnvPropsNode, 'Installed Fiber environment ownership helper must exist');
const setEnvironment = vm.runInNewContext(`(${setEnvPropsNode.getText(environmentSource)})`, {
  resolveScene: value => value,
  applyProps: require('@react-three/fiber').applyProps,
});
const environmentScene = new THREE.Scene();
environmentScene.background = shared;
const presetTexture = new THREE.Texture();
let presetDisposals = 0;
presetTexture.addEventListener('dispose', () => { presetDisposals += 1; });
let releaseEnvironment = setEnvironment(false, undefined, environmentScene, presetTexture);
for (let index = 0; index < 4; index += 1) {
  const owner = harness('ProceduralDaylightBackground', environmentScene);
  owner.render();
  const sky = environmentScene.background;
  owner.cleanupEffects('layout');
  releaseEnvironment();
  releaseEnvironment = setEnvironment(true, undefined, environmentScene, presetTexture);
  owner.cleanupEffects('passive');
  owner.unmount();
  released(sky);
  assert.equal(environmentScene.background, presetTexture, 'Fiber preset remains active after outgoing cleanup');
  releaseEnvironment();
  assert.equal(environmentScene.background, shared, 'Fiber cleanup must never restore the disposed procedural sky');
  releaseEnvironment = setEnvironment(false, undefined, environmentScene, presetTexture);
}
releaseEnvironment();
assert.equal(presetDisposals, 0, 'The procedural owner must not dispose the Fiber environment texture');

// Switching HD → image preset → ThreeD Default must release both textures
// in the layout phase, before the next background reads the previous value.
const hdTexture = new THREE.Texture();
context.useTexture = () => hdTexture;
const hd = harness('HighResolutionEnvironmentBackground', environmentScene);
hd.render({ url: 'offline.jpg' });
assert.equal(environmentScene.background, hdTexture);
hd.cleanupEffects('layout');
const releaseImage = setEnvironment(true, undefined, environmentScene, presetTexture);
hd.unmount();
releaseImage();
assert.equal(environmentScene.background, shared);
assert.equal(environmentScene.environment, null);
hdTexture.dispose();

// Cleanup must not overwrite/dispose a newer owner, or later restore an old
// procedural background that was disposed while its successor was active.
const older = harness('ProceduralDaylightBackground', scene);
const newer = harness('ProceduralDaylightBackground', scene);
older.render();
const olderSky = scene.background;
newer.render();
const newerSky = scene.background;
older.unmount();
released(olderSky);
assert.equal(scene.background, newerSky);
live(newerSky);
newer.unmount();
released(newerSky);
assert.equal(scene.background, null, 'Do not restore a disposed previous background');

const disposablePrior = new THREE.Texture();
scene.background = disposablePrior;
const priorOwner = harness('ProceduralDaylightBackground', scene);
priorOwner.render();
const priorSky = scene.background;
disposablePrior.dispose();
priorOwner.unmount();
released(priorSky);
assert.equal(scene.background, null, 'An externally disposed predecessor is also never restored');

scene.background = new THREE.Color('#123456');
const previousColor = scene.background;
const colorOwner = harness('ProceduralDaylightBackground', scene);
colorOwner.render();
const colorSky = scene.background;
colorOwner.unmount();
released(colorSky);
assert.equal(scene.background, previousColor, 'Non-texture backgrounds retain their identity');

const successorOwner = harness('ProceduralDaylightBackground', scene);
successorOwner.render();
const supersededSky = scene.background;
scene.background = shared;
successorOwner.unmount();
released(supersededSky);
assert.equal(scene.background, shared, 'Cleanup preserves an externally assigned successor');
assert.equal(sharedDisposals, 0);

const oldScene = new THREE.Scene();
oldScene.background = previousColor;
const changingScene = harness('ProceduralDaylightBackground', oldScene);
changingScene.render();
const oldSceneSky = oldScene.background;
changingScene.host.scene = scene;
changingScene.render();
released(oldSceneSky);
assert.equal(oldScene.background, previousColor);
const changedSceneSky = scene.background;
live(changedSceneSky);
changingScene.unmount();
released(changedSceneSky);
assert.equal(scene.background, shared);

const ground = harness('InteractiveGround');
ground.render({ size: 40, centerX: 3, centerZ: 7 });
const material = ground.material();
const firstGrass = material.map;
live(firstGrass);
assert.equal(firstGrass.image.width, 512);
assert.equal(firstGrass.image.height, 512);
assert.equal(firstGrass.wrapS, THREE.RepeatWrapping);
assert.equal(firstGrass.wrapT, THREE.RepeatWrapping);
assert.equal(firstGrass.colorSpace, THREE.SRGBColorSpace);
assert.equal(firstGrass.anisotropy, 8);
assert.deepEqual(firstGrass.repeat.toArray(), [10, 10]);
assert.deepEqual(firstGrass.image.commands[0], ['fillStyle', '#426b32']);
assert.equal(firstGrass.image.commands.filter(command => command[0] === 'stroke').length, 4200);
assert.equal(material.color.getHexString(), context.groundTextureTint.slice(1));
assert.equal(material.roughness, 0.85);
assert.equal(material.metalness, 0);
ground.render({ size: 40, centerX: 4, centerZ: 8 });
assert.equal(material.map, firstGrass, 'Position-only changes must retain the texture');
const beforeAbortedUpdate = records.length;
ground.render({ size: 120 }, false);
assert.equal(records.length, beforeAbortedUpdate, 'Abandoned resize must not allocate a replacement');
assert.equal(material.map, firstGrass);
live(firstGrass);
ground.replay();
const replayGrass = material.map;
released(firstGrass);
live(replayGrass);
assert.notEqual(replayGrass, firstGrass);
ground.render({ size: 2 });
const smallGrass = material.map;
assert.equal(smallGrass, replayGrass, 'A committed resize must reuse the texture');
live(smallGrass);
assert.deepEqual(smallGrass.repeat.toArray(), [1, 1]);
ground.render({ size: 60, tileSize: 6 });
assert.equal(material.map, smallGrass, 'Tile-size changes keep the same texture');
assert.deepEqual(smallGrass.repeat.toArray(), [10, 10]);
assert.equal(JSON.stringify(smallGrass.image.commands), JSON.stringify(firstGrass.image.commands), 'Size changes alter repeat, not procedural pixels');

ground.render({ size: 60, showVisualGround: false });
released(smallGrass);
assert.equal(material.map, null, 'Hidden ground detaches its disposed texture');
assert.equal(ground.material(), undefined);
const hiddenCount = records.length;
ground.render({ size: 80, showVisualGround: false });
assert.equal(records.length, hiddenCount, 'Hidden ground needs no texture allocation');
ground.render({ size: 80, showVisualGround: true });
const visibleMaterial = ground.material();
const visibleGrass = visibleMaterial.map;
live(visibleGrass);
assert.deepEqual(visibleGrass.repeat.toArray(), [20, 20]);
ground.unmount();
released(visibleGrass);
assert.equal(visibleMaterial.map, null);

// A material can acquire a shared successor independently; release only the
// texture this effect created, without clearing or disposing that successor.
const successorGround = harness('InteractiveGround');
successorGround.render({ size: 8 });
const successorMaterial = successorGround.material();
const ownedGrass = successorMaterial.map;
successorMaterial.map = shared;
successorGround.unmount();
released(ownedGrass);
assert.equal(successorMaterial.map, shared);
assert.equal(sharedDisposals, 0);

// Rapid resizing retains one grass texture and still releases it at unmount.
const rapidGround = harness('InteractiveGround');
for (let index = 0; index < 12; index += 1) {
  const sky = harness('ProceduralDaylightBackground', scene);
  sky.render();
  const texture = scene.background;
  sky.unmount();
  released(texture);
  rapidGround.render({ size: 8 + index });
  live(rapidGround.material().map);
}
rapidGround.unmount();
assert(records.every(value => value.disposals === 1), 'Every acquired resource must have exactly one release');
assert.equal(scene.background, shared);
assert.equal(sharedDisposals, 0, 'Shared backgrounds/maps never belong to the procedural owners');
assert.equal(sharedObservers.size, 0, 'Rapid changes leave no previous-texture listeners');
console.log('PASS: actual Scene procedural resources cover abandoned render, replay, unchanged render, replacement, hidden ground and unmount');
console.log('PASS: predecessor/successor background and map safety, unchanged texture presentation, rapid changes and shared-resource non-disposal');
console.log('PASS: actual installed Fiber environment transitions cannot capture and restore a disposed procedural background');

// Exercise the Scene effect with late Design data, without loading a saved Project.
{
  const sceneSource = fs.readFileSync('src/components/map/ThreeDScene.tsx', 'utf8');
  const start = sceneSource.indexOf('  useEffect(', sceneSource.indexOf('const framedTourRequest ='));
  const end = sceneSource.indexOf('  const markerWithCurrentPosition', start);
  assert(start > 0 && end > start);
  const script = ts.transpileModule(sceneSource.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const { getProjectTourFrame } = require('../services/project/project-tour-core.ts');
  for (const aspect of [375 / 800, 1440 / 860]) {
    const camera = new THREE.PerspectiveCamera(45, aspect, 0.01, 10000);
    const target = new THREE.Vector3();
    let updates = 0;
    const controls = {
      object: camera,
      target,
      update() {
        camera.lookAt(target);
        camera.updateMatrixWorld();
        updates++;
      },
    };
    let previous;
    const state = {
      THREE,
      getProjectTourFrame,
      useEffect(run, deps) {
        if (!sameDeps(previous, deps)) run();
        previous = deps;
      },
      controlsRef: { current: controls },
      controlsReady: true,
      scenePostProduction: true,
      transforming: false,
      placementLabel: null,
      projectId: 32,
      tourFrameRequest: {
        projectId: 32,
        design: 'auto',
      },
      framedTourRequest: { current: null },
      sceneMarkers: [],
      settledModels: new Map(),
      visibleMarkers: [],
      selectedMarker: null,
      terrain: true,
      architecture: undefined,
      architectureLevelId: undefined,
      activeLayers: new Set(['designs']),
      metersPerSceneUnit: 0.3048,
      entityElevation: () => 0,
      setIsAnimating() {},
      setFocusTarget() {},
    };
    const render = () => vm.runInNewContext(script, state);
    render();
    assert.equal(updates, 0);
    const nodes = [0, 1, 2, 3].map(id => ({
      id,
      x: 80 + (id === 1 || id === 2 ? 4.27 : 0),
      z: 50 + (id >= 2 ? 3.05 : 0),
    }));
    state.architecture = {
      nodes,
      walls: nodes.map(({ id }) => ({
        start: id,
        end: (id + 1) % 4,
        height: 2.5,
      })),
      floors: [{ vertices: nodes.map(node => node.id) }],
    };
    render();
    assert.equal(updates, 1, 'The pending frame must run when the Design arrives');
    for (const node of nodes) {
      for (const y of [0, 2.5]) {
        const point = new THREE.Vector3(node.x, y, node.z).divideScalar(state.metersPerSceneUnit).project(camera);
        assert(Math.abs(point.x) < 0.92 && Math.abs(point.y) < 0.92 && Math.abs(point.z) <= 1);
      }
    }
    state.architecture = { ...state.architecture };
    render();
    state.tourFrameRequest = { ...state.tourFrameRequest };
    render();
    assert.equal(updates, 1, 'Neither replay nor an already visible room should move the camera');
  }
  console.log('PASS: delayed off-origin Design framing and visible-room stability at phone and desktop aspect ratios.');
}
