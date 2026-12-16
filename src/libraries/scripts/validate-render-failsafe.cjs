// Offline fail-safe checks: fake event targets/render stores; no WebGL or servers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, deps, extras = '', globals = {}) {
 const exports = {};
 const code = ts.transpileModule(fs.readFileSync(file, 'utf8') + extras, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX }
 }).outputText;
 vm.runInNewContext(code, { exports, require: name => { assert(name in deps, name); return deps[name]; }, Error, setTimeout, console, ...globals });
 return exports;
}
const policy = load('src/components/threed/shared/render-failsafe.ts', {});
const pending = [];
const breaker = policy.createRenderFailsafe(fn => pending.push(fn));
const stops = [];
let notices = 0;
breaker.subscribe(() => notices++);
const remove = breaker.register(() => stops.push('removed'));
remove();
breaker.register(() => { stops.push('first'); throw new Error('already disposed'); });
breaker.register(() => stops.push('second'));
breaker.trip('lost');
assert.deepEqual(stops, ['first', 'second']);
assert.equal(notices, 0, 'unmount notifications must wait for the physics stack');
breaker.trip('again');
assert.equal(pending.length, 1, 'failure is latched');
pending.shift()();
assert.equal(notices, 1);
breaker.register(() => stops.push('late'));
assert.equal(stops.at(-1), 'late', 'late renderers cannot resume');
assert.equal(breaker.getSnapshot(), 'lost');
assert.equal(policy.createRenderFailsafe().getSnapshot(), null, 'separate documents are independent');
for (const value of ['too much recursion', new Error('Maximum call stack size exceeded'), 'Maximum update depth exceeded']) assert(policy.isRecursionFailure(value));
for (const value of [null, {}, new Error('network request failed')]) assert(!policy.isRecursionFailure(value));

const tasks = [];
const circuit = policy.createRenderFailsafe(fn => tasks.push(fn));
const cleanups = [];
const canvas = new EventTarget();
const windowMock = new EventTarget();
const modes = [];
const state = { renderer: { domElement: canvas }, setFrameloop: mode => modes.push(mode) };
class Component { constructor(props) { this.props = props; } }
const jsx = (type, props) => ({ type, props });
let displayedBackend = null;
let frame;
const components = load('src/components/threed/shared/SafeCanvas.tsx', {
 '@react-three/fiber': { Canvas: 'GPUCanvas', useThree: fn => fn(state), useFrame: (callback, options) => { frame = { callback, options }; } },
 '@react-three/fiber/legacy': { Canvas: 'Canvas', useThree: fn => fn(state) },
 react: { Component, useRef: initial => ({ current: initial }), useEffect: fn => { const cleanup = fn(); if (cleanup) cleanups.push(cleanup); }, useState: () => [displayedBackend, backend => { displayedBackend = backend; }], useSyncExternalStore: (_, get) => get() },
 'react/jsx-runtime': { jsx, jsxs: jsx },
 './render-failsafe': { ...policy, renderFailsafe: circuit },
 './SceneSurfaceViewport': { SceneSurfaceViewport: 'SceneSurfaceViewport' },
}, '\nexports.Guard = RenderGuard; exports.SceneGuard = SceneRenderGuard; exports.GraphicsSampler = SceneGraphicsSampler; exports.Boundary = CanvasBoundary;', { window: windowMock });
const ready = components.SafeCanvas({ dpr: [1, 2], gl: { alpha: true, antialias: true }, children: 'scene' });
assert.deepEqual(ready.props.children.props.dpr, [1, 2]);
assert.equal(ready.props.children.props.gl.antialias, true);
assert.equal(ready.props.children.props.gl.alpha, true);
const scene = components.SceneCanvas({ showGraphicsBackend: true, children: 'scene' });
const presented = [];
const gpuCanvas = scene.props.children[0].props.children((width, height) => presented.push([width, height]));
assert.equal(gpuCanvas.props.resize.debounce, 0, 'Scene resize observations must reach Fiber during a Surface Mode transition');
assert.equal(scene.props.children[1], null, 'The indicator waits for the initialized renderer');
const frameStyles = new Map();
const sceneCanvas = Object.assign(new EventTarget(), { dataset: {}, style: { setProperty: (key, value) => frameStyles.set(key, value) } });
const originalDeviceLost = () => {};
const legacyRenderer = state.renderer;
for (const [backend, expected, label] of [
 [{ isWebGPUBackend: true }, 'webgpu', 'WebGPU'],
 [{ isWebGLBackend: true }, 'webgl2', 'WebGL 2 fallback'],
]) {
 state.renderer = { domElement: sceneCanvas, backend, getContext: () => ({}), onDeviceLost: originalDeviceLost };
 components.SceneGuard(gpuCanvas.props.children[0].props);
 assert.equal(frame.options.phase, 'finish', 'Canvas geometry follows the rendered frame');
 frame.callback({size: {width: 1152, height: 300}});
 assert.equal(frameStyles.get('--threed-scene-frame-width'), '1152px');
 assert.equal(frameStyles.get('--threed-scene-frame-height'), '300px');
 frame.callback({size: {width: 0, height: 0}});
 assert.equal(frameStyles.get('--threed-scene-frame-height'), '300px', 'Hidden views retain the last valid frame');
 frame.callback({size: {width: 1440, height: 852}});
 assert.equal(frameStyles.get('--threed-scene-frame-width'), '1440px');
 assert.equal(frameStyles.get('--threed-scene-frame-height'), '852px');
 assert.deepEqual(presented.slice(-2), [[1152, 300], [1440, 852]], 'Only valid rendered sizes advance the transition');
 assert.equal(sceneCanvas.dataset.graphicsContext, expected);
 const visible = components.SceneCanvas({ showGraphicsBackend: true }).props.children[1];
 assert.equal(visible.props.role, 'status');
 assert.equal(visible.props.children, label);
 const hidden = components.SceneCanvas({ showGraphicsBackend: false });
 assert.equal(hidden.props.children[1], false, 'Hiding the label removes the status element');
 assert.equal(hidden.props.children[0].props.children(() => {}).type, gpuCanvas.type, 'Hiding the label keeps the Canvas in place');
 assert.equal(sceneCanvas.dataset.graphicsContext, expected, 'The canvas still identifies its active backend');
 assert.equal(components.SceneCanvas({}).props.children[1], false, 'Preview canvases can omit the indicator');
 cleanups.pop()();
 assert.equal(sceneCanvas.dataset.graphicsContext, undefined);
 assert.equal(displayedBackend, null);
 assert.equal(state.renderer.onDeviceLost, originalDeviceLost);
}
const samples = [];
let tick;
let stoppedSampling = false;
windowMock.setInterval = (callback, milliseconds) => {
 assert.equal(milliseconds, 1000);
 tick = callback;
 return 1;
};
windowMock.clearInterval = handle => {
 assert.equal(handle, 1);
 stoppedSampling = true;
};
state.renderer = {
 info: { memory: { total: 64 * 1024 * 1024, textures: 19, geometries: 20 } },
 domElement: { width: 900, height: 600 },
};
components.GraphicsSampler({ onSample: sample => samples.push(sample) });
assert.equal(samples[0].bytes, 64 * 1024 * 1024);
assert.equal(samples[0].textures, 19);
assert.equal(samples[0].width, 900);
assert.equal(samples[0].height, 600);
delete state.renderer.info.memory.total;
tick();
assert.equal(samples[1].bytes, null, 'Unsupported byte totals remain unavailable');
cleanups.pop()();
assert.equal(stoppedSampling, true, 'Closing the readout clears its sampling timer');
state.renderer = legacyRenderer;
components.Guard();
const lost = new Event('webglcontextlost', { cancelable: true });
canvas.dispatchEvent(lost);
assert(lost.defaultPrevented);
assert.deepEqual(modes, ['never']);
assert.equal(tasks.length, 1);
tasks.shift()();
const stopped = components.SafeCanvas({ children: 'scene' });
assert.equal(components.Boundary(stopped.props).type, components.StoppedViewport, 'fallback replaces the Canvas boundary');
for (const cleanup of cleanups) cleanup();
canvas.dispatchEvent(new Event('webglcontextlost'));
assert.deepEqual(modes, ['never'], 'cleanup removes context listener');
const viewportRefs = [];
const layoutEffects = [];
const animations = [];
let onResize;
let applyQuietSize;
let reducedMotion = false;
const viewportModule = load('src/components/threed/shared/SceneSurfaceViewport.tsx', {
 react: {
  createContext: () => ({}),
  useCallback: fn => fn,
  useContext: () => null,
  useRef: value => { const ref = { current: value }; viewportRefs.push(ref); return ref; },
  useLayoutEffect: fn => layoutEffects.push(fn),
 },
 'react/jsx-runtime': { jsx, jsxs: jsx },
}, '', {
 window: {
  matchMedia: () => ({ matches: reducedMotion }),
  clearTimeout: () => {},
  setTimeout: fn => { applyQuietSize = fn; return 1; },
 },
 getComputedStyle: () => ({ opacity: '1' }),
 ResizeObserver: class { constructor(callback) { onResize = callback; } observe() {} disconnect() {} },
});
const viewport = viewportModule.SceneSurfaceViewport({ children: onFrame => onFrame });
const onPresented = viewport.props.children.props.children;
const base = { width: 800, height: 400 };
let bounds = base;
viewportRefs[0].current = { getBoundingClientRect: () => bounds };
const style = { width: '', height: '', removeProperty(key) { this[key] = ''; } };
viewportRefs[1].current = { style, animate(keyframes) {
 const animation = { keyframes, cancel() { this.cancelled = true; } };
 animations.push(animation);
 return animation;
} };
layoutEffects.shift()();
onResize([{ contentRect: { width: 1000, height: 500 } }]);
assert.equal(animations.length, 0, 'A proportional resize does not trigger a fade');
onResize([{ contentRect: { width: 1200, height: 800 } }]);
assert.equal(style.width, '1000px', 'Hold the outgoing width while fading out');
assert.equal(style.height, '500px', 'Hold the outgoing height while fading out');
assert.equal(animations[0].keyframes.opacity[1], 0);
bounds = { width: 1240, height: 840 };
onResize([{ contentRect: bounds }]);
assert.equal(animations.length, 1, 'A resize burst uses one fade');
animations[0].onfinish();
applyQuietSize();
assert.equal(style.width, '', 'Release the held dimensions after the burst while hidden');
onPresented(1200, 800);
assert.equal(animations.length, 1, 'A stale frame cannot fade in');
onPresented(1240, 840);
assert.equal(animations[1].keyframes.opacity[1], 1);
animations[1].onfinish();
reducedMotion = true;
onResize([{ contentRect: { width: 1300, height: 920 } }]);
assert.equal(animations.length, 2, 'Reduced motion skips the fade');

console.log('Rendering fail-safe and Scene resize fade checks passed.');
