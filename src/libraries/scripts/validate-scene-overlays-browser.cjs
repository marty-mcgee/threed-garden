// Optional offline check. Mount the real overlay shell, hook and Compass over a mock split pane.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');
const { buildSync } = require('esbuild');
const postcss = require('postcss');
const tailwind = require('@tailwindcss/postcss');

const fixture = `
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import { CloudSun } from 'lucide-react';
import { SceneCompass } from './src/components/map/panels/SceneCompass';
import { SceneOverlay, SceneOverlayPositionActions } from './src/components/map/panels/SceneOverlay';
import { GroundMapInspector, GroundMapInspectorWorkspace, useGroundMapInspector } from './src/components/map/details/GroundMapInspectorWorkspace';
import { ProjectOverlayLayoutContext, useProjectOverlayPosition } from './src/components/map/panels/ProjectOverlayLayout';
import { parseThreeDProjectViewState } from './src/libraries/services/threed/markers/project-view-state-core';

window.helpClicks = 0;
window.canvasKeys = 0;
window.stops = 0;
window.saves = 0;
window.resets = 0;
window.addEventListener('keydown', event => {
  if (event.key.startsWith('Arrow')) window.canvasKeys++;
});

function Runner() {
  const [draft, setDraft] = useState('');
  useEffect(() => () => { window.stops++; }, []);
  return (
    <div className="h-52 overflow-y-auto">
      <input aria-label="Draft" value={draft} onChange={event => setDraft(event.target.value)} />
    </div>
  );
}

function Panel({ id, label, onClose }) {
  const overlay = useProjectOverlayPosition(id);
  const placement = {
    weather: 'right-2 top-10 w-80',
    scenarios: 'left-2 top-10 w-64',
    graphicsUsage: 'bottom-10 left-3 w-72',
  };
  return (
    <SceneOverlay
      overlay={overlay}
      className={'threed-workspace-panel absolute z-40 flex max-w-[calc(100%-1rem)] flex-col overflow-hidden ' + placement[id]}
      label={label}
      icon={<CloudSun size={14} />}
      help={id === 'weather' && <button type="button" aria-label={label + ' help'} onClick={() => window.helpClicks++}>?</button>}
      close={<button type="button" aria-label={'Close ' + label} onClick={onClose}>&times;</button>}
    >
      {id === 'weather' ? <Runner /> : <div>Panel content</div>}
    </SceneOverlay>
  );
}

function snapshot(overlayPositions) {
  return parseThreeDProjectViewState({
    version: 1,
    viewMode: 'combined',
    cameraMode: 'orbit',
    panelHeight: 40,
    savedAt: '2026-12-25T00:00:00Z',
    overlayPositions,
  });
}

function Setup() {
  const { openSection, host } = useGroundMapInspector();
  window.openGround = () => openSection('ground');
  return (
    <>
      <GroundMapInspector available onSave={() => window.saves++} saving={false} />
      {host && createPortal(<div style={{ height: 920 }}><input data-setup-section="ground" aria-label="Ground draft" /></div>, host)}
    </>
  );
}

function Workspace() {
  const [weather, setWeather] = useState(true);
  const [scenarios, setScenarios] = useState(true);
  const [graphics, setGraphics] = useState(true);
  const [projectKey, setProjectKey] = useState('editable');
  const [positions, setPositions] = useState(() => snapshot({
    compass: {
      x: 0.9,
      y: 0.8,
    },
  }).overlayPositions);
  const move = (id, point) => setPositions(previous => {
    const next = { ...previous };
    if (point) next[id] = point;
    else delete next[id];
    return next;
  });
  window.positions = positions;
  window.save = () => JSON.stringify(snapshot(positions));
  window.restore = saved => setPositions(parseThreeDProjectViewState(JSON.parse(saved)).overlayPositions);
  window.switchProject = () => {
    setPositions({});
    setProjectKey('read-only');
  };
  const layout = {
    positions,
    move,
    projectKey,
    resetAll: () => setPositions({}),
    canEditProject: projectKey === 'editable',
  };
  return (
    <ProjectOverlayLayoutContext.Provider value={layout}>
      <div data-testid="project-scene-workspace" className="relative h-screen w-screen overflow-hidden">
        <div className="threed-project-toolbar absolute inset-x-0 top-0 z-50 flex h-[38px] overflow-hidden">
          <SceneOverlayPositionActions onReset={() => window.resets++} />
        </div>
        <GroundMapInspectorWorkspace><Setup /></GroundMapInspectorWorkspace>
        <div className="relative h-[280px]">
          <div className="relative h-full min-h-[300px]" data-threed-presentation-phase="ready">
            <SceneCompass visible showGizmoCube={false} heading={73} canEditProject={layout.canEditProject}>N</SceneCompass>
            {graphics && <Panel id="graphicsUsage" label="Graphics Usage" onClose={() => setGraphics(false)} />}
          </div>
        </div>
        {weather && <Panel id="weather" label="Weather" onClose={() => setWeather(false)} />}
        {scenarios && <Panel id="scenarios" label="Scenarios" onClose={() => setScenarios(false)} />}
      </div>
    </ProjectOverlayLayoutContext.Provider>
  );
}
createRoot(document.querySelector('main')).render(<Workspace />);
`;

async function documentMarkup() {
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
  return '<!doctype html><html class="dark" lang="en"><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'">'
    + '<style>' + css + '</style><body><main></main><script>'
    + outputFiles[0].text.replace(/<\/script/gi, '<\\/script') + '</script></body></html>';
}

function checkMove(before, after, dx, dy) {
  assert(Math.abs(after.x - before.x - dx) < 1, 'Expected horizontal movement of ' + dx + ', got ' + (after.x - before.x));
  assert(Math.abs(after.y - before.y - dy) < 1, 'Expected vertical movement of ' + dy + ', got ' + (after.y - before.y));
}

async function checkOverlays(page) {
  const panel = page.locator('[data-scene-overlay="weather"]');
  const compass = page.locator('[data-scene-compass]');
  const control = label => page.locator('[aria-label="' + label + '"]');
  const handle = control('Move Weather panel');
  const positions = () => page.evaluate(() => window.positions);
  const settle = () => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))));
  await panel.waitFor();
  await settle();
  const initial = await panel.boundingBox();
  const saved = await positions();
  assert.match(await handle.getAttribute('title'), /Save Project/);
  assert(await control('Reset Weather Position').isDisabled());
  assert.equal(await control('Collapse Weather').getAttribute('aria-expanded'), 'true');
  const displaced = await compass.boundingBox();
  assert(!(await compass.evaluate(el => el.inert)), 'There is room for the Compass beside the panel');
  assert(displaced.x + displaced.width <= initial.x, 'Compass must clear the open panel');
  await control('Weather help').tap();
  assert.equal(await page.evaluate(() => window.helpClicks), 1);
  await control('Draft').fill('Unsaved text');
  await control('Collapse Weather').click();
  await settle();
  assert.equal(await control('Expand Weather').getAttribute('aria-expanded'), 'false');
  assert(!(await control('Draft').isVisible()));
  assert((await panel.boundingBox()).height < initial.height);
  const restored = await compass.boundingBox();
  assert(Math.abs(restored.x - (desktop.width - restored.width) * saved.compass.x) < 1, 'Compass should return to its saved position after collapse');
  await control('Expand Weather').click();
  await settle();
  assert.equal(await control('Draft').inputValue(), 'Unsaved text');
  assert.equal(await page.evaluate(() => window.stops), 0, 'Collapsing must keep the runner mounted');
  checkMove(displaced, await compass.boundingBox(), 0, 0);
  assert.deepEqual(await positions(), saved, 'Header actions and automatic Compass movement must not change positions');

  await control('Move Scenarios panel').press('ArrowRight');
  const graphics = page.locator('[data-scene-overlay="graphicsUsage"]');
  const anchored = await graphics.boundingBox();
  assert(anchored.y + anchored.height <= 280, 'Graphics Usage must stay within the visible pane');
  await control('Move Graphics Usage panel').press('ArrowUp');
  await settle();
  checkMove(anchored, await graphics.boundingBox(), 0, -16);
  const other = await positions();
  assert(other.scenarios.x > 0);
  assert(other.graphicsUsage.y > 0);
  const start = await handle.boundingBox();
  await page.mouse.move(start.x + 10, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x - 150, start.y + start.height / 2 + 100, { steps: 6 });
  await page.mouse.up();
  await settle();
  checkMove(initial, await panel.boundingBox(), -160, 100);
  await handle.press('ArrowLeft');
  await handle.press('ArrowDown');
  await settle();
  const moved = await panel.boundingBox();
  checkMove(initial, moved, -176, 116);
  assert.equal(await page.evaluate(() => window.canvasKeys), 0, 'Panel keys must not reach the Canvas');

  const touch = await page.context().newCDPSession(page);
  const grip = await handle.boundingBox();
  for (let i = 0; i <= 5; i++) {
    await touch.send('Input.dispatchTouchEvent', {
      type: i ? 'touchMove' : 'touchStart',
      touchPoints: [{
        x: grip.x + 10 - 20 * i,
        y: grip.y + grip.height / 2 + 12 * i,
      }],
    });
  }
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await touch.detach();
  await settle();
  const touched = await panel.boundingBox();
  checkMove(moved, touched, -100, 60);
  const preferred = await positions();
  const snapshot = await page.evaluate(() => window.save());
  assert.deepEqual(preferred.scenarios, other.scenarios, 'Moving one panel must leave the other in place');
  await control('Close Scenarios').click();
  await control('Close Graphics Usage').click();
  await page.evaluate(() => document.documentElement.classList.remove('dark'));
  await page.setViewportSize({
    width: 320,
    height: 560,
  });
  await settle();
  const phone = await panel.boundingBox();
  assert(phone.x >= 0 && phone.x + phone.width <= 320 && phone.y >= 38 && phone.y + phone.height <= 560);
  assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth), 'Panel overflows at phone width');
  assert(await page.evaluate(() => matchMedia('(any-pointer: coarse)').matches));
  for (const name of [
    'Move Weather panel',
    'Weather help',
    'Reset Weather Position',
    'Collapse Weather',
    'Close Weather',
  ]) {
    const button = panel.getByRole('button', {
      name,
      exact: true,
    });
    const box = await button.boundingBox();
    assert(box.width >= 44 && box.height >= 44, name + ' needs a 44 px touch target');
    assert(box.x >= phone.x && box.x + box.width <= phone.x + phone.width, name + ' is clipped');
  }
  assert.deepEqual(await positions(), preferred, 'Resizing must preserve preferred positions');
  await control('Reset Weather Position').click();
  await settle();
  assert(await compass.evaluate(el => el.inert), 'Full-width panel leaves no room for the Compass');
  await page.evaluate(value => window.restore(value), snapshot);
  await page.setViewportSize(desktop);
  await settle();
  assert(!(await compass.evaluate(el => el.inert)), 'Compass should return as soon as room is available');
  checkMove(touched, await panel.boundingBox(), 0, 0);
  await control('Reset Weather Position').click();
  await settle();
  assert(await control('Reset Weather Position').isDisabled());
  checkMove(initial, await panel.boundingBox(), 0, 0);
  assert.deepEqual(await positions(), other, 'Reset must affect only the selected panel');
  await page.evaluate(value => window.restore(value), snapshot);
  await settle();
  assert.deepEqual(await positions(), preferred, 'Project snapshot should restore independent panel positions');
  checkMove(touched, await panel.boundingBox(), 0, 0);
  const resetAll = page.getByRole('button', { name: 'Reset All Overlay Positions' });
  await page.getByRole('button', { name: 'Reset Compass Position' }).click();
  await settle();
  const { compass: ignored, ...panels } = preferred;
  assert.deepEqual(await positions(), panels, 'Compass reset must leave every other preference intact');
  await resetAll.click();
  await settle();
  assert.deepEqual(await positions(), {}, 'Collective reset includes closed panels');
  assert.equal(await page.evaluate(() => window.resets), 2);
  assert.equal(await resetAll.count(), 0);
  checkMove(initial, await panel.boundingBox(), 0, 0);
  await page.evaluate(value => window.restore(value), snapshot);
  await settle();
  await control('Collapse Weather').click();
  await page.evaluate(() => window.switchProject());
  await settle();
  assert(await control('Draft').isVisible(), 'A new Project must not inherit the collapsed panel');
  assert.match(await handle.getAttribute('title'), /temporary/);
  checkMove(initial, await panel.boundingBox(), 0, 0);
  await control('Close Weather').click();
  await panel.waitFor({ state: 'detached' });
  await page.waitForFunction(() => window.stops === 1);

  await page.evaluate(() => window.openGround());
  await control('Ground draft').fill('Pending change');
  const setup = page.locator('[data-scene-overlay="sceneSetup"]');
  const beforeMove = await setup.boundingBox();
  await control('Move Scene Setup panel').press('ArrowDown');
  await settle();
  const afterMove = await setup.boundingBox();
  checkMove(beforeMove, afterMove, 0, 16);
  assert(afterMove.y + afterMove.height <= desktop.height, 'Tall Scene Setup must scroll within the workspace');
  await control('Collapse Scene Setup').click();
  await settle();
  checkMove(afterMove, await setup.boundingBox(), 0, 0);
  const save = page.getByRole('button', { name: 'Save Project', exact: true });
  assert(!(await save.isVisible()));
  assert.equal(await page.evaluate(() => window.saves), 0, 'Collapse must never save a Project');
  await page.evaluate(() => window.openGround());
  await settle();
  assert(await control('Ground draft').evaluate(el => el === document.activeElement));
  assert.equal(await control('Ground draft').inputValue(), 'Pending change');
  await save.click();
  assert.equal(await page.evaluate(() => window.saves), 1, 'Explicit Save remains connected');
  await control('Close Scene Setup').click();
  await control('Ground draft').waitFor({ state: 'hidden' });
}

const desktop = {
  width: 1100,
  height: 700,
};

async function run() {
  const html = await documentMarkup();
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
      offline: true,
      viewport: desktop,
      hasTouch: true,
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => route.abort());
    page.setDefaultTimeout(5000);
    await page.setContent(html);
    await checkOverlays(page);
    assert.deepEqual(errors, []);
    console.log('PASS offline Scene overlays, mouse/touch/keyboard, draft retention, snapshot restoration, split pane, phone resize and Compass clearance.');
  } finally {
    await browser.close();
  }
}
run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
