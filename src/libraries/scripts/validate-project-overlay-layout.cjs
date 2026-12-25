const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
let slots = [], cursor = 0, effects = [], layout = { positions: {}, move(id, point) { this.positions[id] = point; } };
class Element {
  constructor(width, height, left = 0, top = 0) { Object.assign(this, { clientWidth: width, clientHeight: height, offsetWidth: width, offsetHeight: height, left, top }); }
  getBoundingClientRect() { return { left: this.left, top: this.top }; }
}
const parent = new Element(1000, 700);
const panel = new Element(350, 220, 325, 56); panel.offsetParent = parent;
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/map/panels/ProjectOverlayLayout.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: exportsObject, HTMLElement: Element,
  document: { querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 32 }) }) },
  window: { innerWidth: 1000, innerHeight: 700, addEventListener() {}, removeEventListener() {} },
  ResizeObserver: class { observe() {} disconnect() {} },
  require(name) { assert.equal(name, 'react'); return {
    createContext: value => value, useContext: () => layout,
    useRef: value => slots[cursor++] ??= { current: value },
    useState(value) { const index = cursor++; slots[index] ??= value; return [slots[index], next => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }]; },
    useLayoutEffect: effect => effects.push(effect),
  }; },
});
let overlayId = 'simulations';
function render() { cursor = 0; effects = []; const result = exportsObject.useProjectOverlayPosition(overlayId); result.ref.current = panel; effects.forEach(effect => effect()); return result; }
let result = render(); result = render(); assert.equal(result.style, undefined);
let captured = false;
const handle = { setPointerCapture() { captured = true; }, hasPointerCapture() { return captured; }, releasePointerCapture() { captured = false; } };
function event(x, y, target = { closest: () => null }) { return { button: 0, pointerId: 1, clientX: x, clientY: y, target, currentTarget: handle, preventDefault() {}, stopPropagation() {} }; }
result.handle.onPointerDown(event(0, 0));
result.handle.onPointerMove(event(9999, 9999));
assert.deepEqual(JSON.parse(JSON.stringify(layout.positions.simulations)), { x: 1, y: 1 });
result = render(); assert.equal(result.style.left, 650); assert.equal(result.style.top, 472);
assert.equal(result.style.left + panel.offsetWidth, parent.clientWidth, 'Right edge reaches viewport');
assert.equal(result.style.translate, 'none');
assert.equal(result.style.transform, 'none');
// Tailwind 4's independent translate must be overridden at both edges.
layout.positions.simulations = { x: 0, y: 0 };
result = render();
const translatedLeft = result.style.left + (result.style.translate === 'none' ? 0 : -panel.offsetWidth / 2);
assert.equal(translatedLeft, 0);
assert.equal(result.style.top, 32, 'Top edge touches the actual toolbar bottom');
layout.positions.simulations = { x: 1, y: 1 };
result = render();
result.handle.onPointerUp({ ...event(0, 0), pointerId: 2 });
assert.equal(captured, true, 'Another touch cannot release the drag.');
result.handle.onPointerCancel(event(0, 0));
assert.equal(captured, false);
result.handle.onPointerMove(event(-9999, -9999)); assert.equal(layout.positions.simulations.x, 1);
result.handle.onPointerDown(event(0, 0, { closest: () => ({}) })); result.handle.onPointerMove(event(-9999, -9999)); assert.equal(layout.positions.simulations.x, 1);
parent.clientWidth = 600; result = render(); result = render(); assert.equal(result.style.left, 250);
layout.positions = {}; result = render(); assert.equal(result.style, undefined);
panel.left = 250;
result.handle.onKeyDown({ key: 'ArrowLeft', currentTarget: handle, target: handle, preventDefault() {}, stopPropagation() {} });
assert.equal(layout.positions.simulations.x, 234 / 250);
console.log('PASS: actual overlay drag, viewport bounds, resizing, cancellation, control exclusion, keyboard movement and reset.');

overlayId = 'scenarios';
layout.positions.scenarios = { x: 0.5, y: 0.5 };
render();
const anchor = render().style;
const originalHeight = panel.offsetHeight;
for (const height of [900, 100]) {
  panel.offsetHeight = height;
  render();
  assert.equal(render().style.top, anchor.top, 'Scenario content grows and shrinks below the header');
  assert(anchor.maxHeight > 0 && anchor.top + anchor.maxHeight <= parent.clientHeight);
}
panel.offsetHeight = originalHeight;

// The active DetailsCard uses the same persisted slot and reset path.
overlayId = 'details'; layout.positions = {}; parent.clientWidth = 1000;
result = render(); result = render(); result.handle.onPointerDown(event(0, 0)); result.handle.onPointerMove(event(9999, 9999)); result.handle.onPointerUp(event(9999,9999));
assert.equal(layout.positions.details.x, 1); assert.equal(layout.positions.details.y, 1);
result = render(); assert.equal(result.style.left, 650);
layout.positions = JSON.parse(JSON.stringify(layout.positions)); result = render(); assert.equal(result.style.left,650);
layout.positions.weather = { x: 0.4, y: 0.1 };
result.reset();
result = render(); assert.equal(result.style,undefined,'Reset restores the DetailsCard default placement.');
assert.equal(layout.positions.weather.x, 0.4, 'Reset only changes the selected panel.');
overlayId = 'weather';
layout.canEditProject = false;
result = render();
assert.match(result.handle.title, /temporary/);
parent.clientWidth = panel.offsetWidth;
render();
result = render();
result.handle.onKeyDown({ key: 'ArrowDown', currentTarget: handle, target: handle, preventDefault() {}, stopPropagation() {} });
assert.equal(layout.positions.weather.x, 0.4, 'Moving vertically preserves the horizontal preference on narrow screens.');
parent.clientWidth = 1000;
layout.canEditProject = true;

overlayId = 'compass';
const pane = new Element(1000, 200);
panel.parentElement = { parentElement: pane };
pane.getBoundingClientRect = () => ({ bottom: pane.clientHeight });
panel.offsetWidth = panel.offsetHeight = 72;
panel.left = 912;
panel.top = 112;
result = render();
result = render();
result.handle.onPointerDown(event(912, 112));
result.handle.onPointerMove(event(2000, 2000));
result.handle.onPointerUp(event(2000, 2000));
assert.equal(layout.positions.compass.x, 1);
assert.equal(layout.positions.compass.y, 1);
result = render();
assert.equal(result.style.left, 928);
assert.equal(result.style.top, 120, 'Compass stays above the divider in a short split pane.');
pane.clientHeight = 100;
render();
assert.equal(render().bounds.top, 32, 'Keep the full toolbar reserve even when the dial cannot fit.');

const { placeCompass } = require('../../components/map/panels/compass-position.ts');
const limits = {
  left: 0,
  top: 32,
  right: 1000,
  bottom: 692,
};
const preferred = {
  left: 912,
  top: 612,
};
const setup = {
  left: 580,
  top: 38,
  right: 1000,
  bottom: 700,
};
const sensors = {
  left: 400,
  top: 550,
  right: 580,
  bottom: 700,
};
assert.deepEqual(placeCompass(preferred, limits, 72, [setup]), {
  left: 500,
  top: 612,
});
assert.deepEqual(placeCompass(preferred, limits, 72, [setup, sensors]), {
  left: 500,
  top: 470,
}, 'Use a free corner between two panels.');
assert.equal(placeCompass(preferred, limits, 72, [limits]), null);
assert.equal(placeCompass(preferred, { ...limits, bottom: 92 }, 72, []), null);
assert.deepEqual(placeCompass(preferred, limits, 72, []), {
  left: 912,
  top: 612,
}, 'Closing the panels restores the original preference.');
console.log('PASS: Compass travel, split pane clipping, overlapping panels and temporary displacement.');
