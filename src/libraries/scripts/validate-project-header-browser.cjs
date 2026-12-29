// Optional native React/CSS layout check. Local file only: no HTTP server.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '../../..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'threed-project-header-'));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));


async function main() {

  // Read the active Scene menu shell rather than duplicating its height/overflow classes.
  const scene = fs.readFileSync(path.join(root, 'src/components/map/ThreeDScene.tsx'), 'utf8');
  const menuClass = scene.match(/className="(threed-workspace-panel threed-toolbar-dropdown-surface absolute[^\"]+)"/)[1];
  const boundedScene = scene.includes('ref={sceneMenuBounds.ref}');
  const source = `import React from 'react';import{createRoot}from'react-dom/client';
import{ProjectHeaderMenu}from'./src/components/map/header/ProjectHeaderMenu';
import{ProjectSceneToolbar}from'./src/components/map/header/ProjectSceneToolbar';
import{ProjectTourHints}from'./src/components/threed/tours/ProjectTourHints';
import{WorkspaceSearch}from'./src/components/map/header/WorkspaceSearch';
import{useToolbarMenuBounds}from'./src/components/map/header/useToolbarMenuBounds';
import{SceneViewPresetsMenu}from'./src/components/map/panels/SceneViewPresetsMenu';
import{SceneLayersMenu}from'./src/components/map/panels/SceneLayersMenu';
function Fixture(){const[mode,setMode]=React.useState('design');const[opened,setOpened]=React.useState('title');const bounds=useToolbarMenuBounds(opened==='scene','end');
window.__open=setOpened;window.__ready=true;
const presets=Array.from({length:8},(_,i)=>({id:String(i),name:'Saved view '+i}));
const layers=['models','characters','terrains','beds','plants','plantings','farmbots','waterings','designs','environments'];
return <><header style={{height:'var(--threed-app-header-height)'}}>App Header</header><div className="bg-background/50 backdrop-blur-sm"><main className="relative threed-scene-height">
<div className="threed-project-toolbar flex flex-wrap items-center justify-between gap-2 px-1 py-1">
<ProjectHeaderMenu selectedProjectId="17" projectName="ThreeD Plan Demo: Fun House" isOpen={opened==='title'} onTrigger={()=>setOpened('title')} onDismiss={()=>setOpened('')} environments={[]} />
<div className="flex flex-wrap items-center gap-1"><ProjectSceneToolbar selectedProjectId="17" canEditProject={true} viewMode={mode} presentationComplete={true} hasThreeDModule={true} projectAssetCount={64}
 weatherOpen={opened==='weather'} onToggleWeather={()=>setOpened(opened==='weather'?'':'weather')}
 multimediaOpen={opened==='multimedia'} onToggleMultimedia={()=>setOpened(opened==='multimedia'?'':'multimedia')} sceneAddMenuOpen={opened==='add'} onToggleSceneAddMenu={()=>setOpened('add')} setupMenuOpen={opened==='tools'} onSetupMenuOpenChange={open=>setOpened(open?'tools':'')} onViewModeChange={setMode}
 commandPalette={<WorkspaceSearch projectId="17" disabled={false} entries={()=>[]} showChecklist />}
 onOpenEstimate={()=>window.__estimate=true} onSaveProject={()=>window.__saved=true} />
<div className="relative"><button data-testid="scene-trigger" className="h-7" onClick={()=>setOpened('scene')}>Scene</button>{opened==='scene'&&<div data-testid="scene-menu" ref={${boundedScene ? 'bounds.ref' : 'undefined'}} style={${boundedScene ? 'bounds.style' : 'undefined'}} className={${JSON.stringify(menuClass)}}>
<div style={{height:360}}>Scene settings</div>
<SceneViewPresetsMenu viewPresets={presets} selectedPresetId={null} onLoadPreset={()=>{}} onDeletePreset={()=>{}} />
<SceneLayersMenu availableLayers={layers} activeLayers={new Set(layers)} allAvailableLayersVisible={true} availableTypeCounts={{}} getMarkerColor={()=>'#00aa00'} onToggleAllLayers={()=>{}} onToggleLayer={()=>{}} />
</div>}</div></div></div></main></div>
<div data-testid="project-scene-workspace" style={{position:'fixed',left:60,top:210,zIndex:20}}>
<section data-scene-overlay="tour">
<ProjectTourHints showPointers hints={[[ "Terrain", "Choose Terrain" ]]} />
<button data-tour-action="terrain" style={{width:120,height:32}}>Choose Terrain</button>
</section>
<section data-scene-overlay="weather" style={{position:'absolute',left:140,bottom:0,width:100,height:50}}>Weather</section>
</div></>}
createRoot(document.getElementById('root')).render(<Fixture/>);`;
  const bundle = (await require('esbuild').build({
    stdin: { contents: source, resolveDir: root, loader: 'tsx' },
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
    plugins: [{
      name: 'offline-preview',
      setup(build) {
        build.onResolve({ filter: /^next-auth\/react$/ }, args => ({ path: args.path, namespace: 'session' }));
        build.onLoad({ filter: /.*/, namespace: 'session' }, () => ({ contents: 'export const useSession=()=>({status:"unauthenticated"});' }));
        build.onLoad({ filter: /src[\\/]components[\\/]threed[\\/]design[\\/].*\.tsx$/ }, async args => ({ contents: (await require('next/dist/compiled/babel/core').transformAsync(fs.readFileSync(args.path, 'utf8'), { filename: args.path, configFile: false, babelrc: false, parserOpts: { plugins: ['typescript', 'jsx'] }, plugins: [['babel-plugin-react-compiler', {}]] })).code, loader: 'tsx' }));
        build.onResolve({ filter: /^next\/dynamic$/ }, args => ({ path: args.path, namespace: 'mock' }));
        build.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: 'export default()=>()=>null;', loader: 'js' }));
        build.onResolve({ filter: /^next\/link$/ }, args => ({ path: args.path, namespace: 'mock-link' }));
        build.onLoad({ filter: /.*/, namespace: 'mock-link' }, () => ({ resolveDir: root, contents: 'import React from "react";export default p=>React.createElement("a",p,p.children);', loader: 'js' }));
      },
    }],
    logLevel: 'silent',
  })).outputFiles[0].text;
  const cssPath = path.join(root, 'src/app/globals.css');
  const css = (await require('postcss')([require('@tailwindcss/postcss')({ base: root })]).process(fs.readFileSync(cssPath, 'utf8'), { from: cssPath })).css;
  const fixture = path.join(temp, 'fixture.html');
  fs.writeFileSync(fixture, `<html class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src data:;font-src data:"><style>${css}</style></head><body><div id="root"></div><script>window.onerror=(message)=>window.__error=String(message);${bundle.replace(/<\/script/gi, '<\\/script')}</script></body></html>`);
  const browser = await chromium.launch({
    channel: process.platform === 'win32' ? 'msedge' : undefined,
    args: ['--disable-background-networking'],
  });
  try {
    const page = await browser.newPage();
    await page.route(/^https?:/, route => route.abort());
    const evaluate = expression => page.evaluate(expression);
    await page.goto(pathToFileURL(fixture).href);
    for (let i = 0; i < 80 && !await evaluate('!!window.__ready'); i++) await delay(100);
    assert(await evaluate('!!window.__ready'), 'Fixture mounted: '+await evaluate('window.__error'));
    const failures = [];
    const pointers = page.locator('.tour-pointers');
    await evaluate(`window.__open('');window.__historyHost=document.querySelector('[data-testid="project-design-history"]')`);
    const target = page.locator('[data-tour-pointer="Terrain"]');
    const weather = page.locator('[data-scene-overlay="weather"]');
    await target.waitFor({ state: 'visible' });
    await weather.evaluate(el => el.style.left = '100px');
    await target.waitFor({ state: 'hidden', timeout: 2500 });
    await weather.evaluate(el => el.style.left = '140px');
    await target.waitFor({ state: 'visible', timeout: 2500 });
    for (const width of [360, 768, 1440, 2152]) {
      await page.setViewportSize({ width, height: 900 });
      const toolbar = page.locator('.threed-project-toolbar');
      const order = await toolbar.locator('button[aria-label]').evaluateAll(buttons =>
        buttons.map(button => button.getAttribute('aria-label')));
      assert(!order.includes('Save As: New Version'));
      assert.equal(order.at(-1), 'Save ThreeD Project');
      const search = order.indexOf('Search workspace');
      assert.deepEqual(order.slice(search, search + 4), [
        'Search workspace',
        'Project Weather',
        'Project Multimedia',
        'Project Assets',
      ]);
      assert.equal(await toolbar.getByLabel('Workspace tools').count(), 0);
      const modes = toolbar.locator('.threed-view-modes button');
      const layout = () => toolbar.evaluate(el => {
        const selectors = ['.threed-view-modes', '[aria-label="Search workspace"]', '[aria-label="Project Weather"]', '[aria-label="Project Multimedia"]', '[aria-label="Project Assets"]', '[data-project-add]', '[data-tour-tools]', '.threed-scene-control-slot', '[aria-label="Save ThreeD Project"]'];
        return selectors.map(selector => {
          const { x, y, width, height } = el.querySelector(selector).getBoundingClientRect();
          return [x, y, width, height];
        });
      });
      const baseline = await layout();
      assert(await pointers.isVisible());
      assert.equal(await toolbar.evaluate(el => getComputedStyle(el).getPropertyValue('--threed-control-color').trim()), '#1e293b');
      for (const index of [1, 2, 3, 0]) {
        await modes.nth(index).click();
        assert.equal(await modes.nth(index).getAttribute('aria-pressed'), 'true');
        assert.equal((await toolbar.locator('[data-project-add]').innerText()).trim(), 'Add');
        assert.deepEqual(await layout(), baseline, 'Stable toolbar at ' + width + 'px, mode ' + index);
      }
      const gaps = await toolbar.locator('.threed-view-modes button').evaluateAll(buttons =>
        buttons.slice(1).map((button, i) => button.getBoundingClientRect().left - buttons[i].getBoundingClientRect().right));
      assert.deepEqual(gaps, [4, 4, 4]);
      const save = await toolbar.getByLabel('Save ThreeD Project', { exact: true }).boundingBox();
      assert(save.x >= 0 && save.x + save.width <= width);
      if (width >= 1440) {
        const modes = await toolbar.locator('.threed-view-modes').boundingBox();
        assert(Math.abs(modes.y - save.y) <= 4, 'Desktop view modes and Save share one row');
      }
      assert(await page.evaluate(() => window.__historyHost === document.querySelector('[data-testid="project-design-history"]') && document.documentElement.scrollWidth <= innerWidth));
    }
    for (const [width, height] of [[1440, 900], [375, 667], [375, 320]]) {
      await page.setViewportSize({ width, height });
      for (const menu of ['title', 'add', 'scene']) {
        await evaluate(`window.__open(${JSON.stringify(menu)})`);
        await delay(150);
        assert(await pointers.isHidden(), menu + ' must cover tour pointers');
        const fit = await evaluate(`(()=>{const m=document.querySelector('.threed-project-toolbar .threed-workspace-panel');const b=m.getBoundingClientRect();const toolbar=document.querySelector('.threed-project-toolbar').getBoundingClientRect();return {top:b.top,toolbarBottom:toolbar.bottom,bottom:b.bottom,left:b.left,right:b.right,scroll:m.scrollHeight>m.clientHeight+1,anchorRight:document.querySelector('[data-testid=scene-trigger]').getBoundingClientRect().right,nested:[...m.querySelectorAll('[role=group]')].filter(e=>['auto','scroll'].includes(getComputedStyle(e).overflowY)).length,horizontal:m.scrollWidth>m.clientWidth+1}})()`);
        console.log(JSON.stringify({width,height,menu,...fit}));
        if(Math.abs(fit.top-fit.toolbarBottom)>1)failures.push(menu+' does not meet toolbar at '+width+'x'+height);
        if(fit.bottom>height-7||fit.left<0||fit.right>width)failures.push(menu+' exceeds viewport at '+width+'x'+height);
        if(menu==='scene'&&width===1440&&Math.abs(fit.right-Math.min(fit.anchorRight,width-8))>1)failures.push('Scene lost right alignment');
        if(fit.nested)failures.push(menu+' has nested scrolling');
        if(fit.horizontal)failures.push(menu+' has horizontal overflow');
        if(menu==='scene'&&width===1440&&fit.scroll)failures.push('Desktop Scene unnecessarily scrolls');
        if(menu==='scene'&&height===320){
          await evaluate(`document.querySelector('[data-testid=scene-menu]').scrollTop=10000`);
          assert(await evaluate(`(()=>{const m=document.querySelector('[data-testid=scene-menu]');const last=m.querySelector('[aria-label="Scene visibility"] button:last-child');const a=m.getBoundingClientRect(),b=last.getBoundingClientRect();return b.bottom<=a.bottom+1&&b.top>=a.top})()`), 'Last layer remains reachable on a short screen');
        }
      }
    }
    assert.deepEqual(failures, []);
    await page.evaluate(() => window.__open(''));
    await pointers.waitFor({ state: 'visible' });
    const touch = await browser.newPage({
      hasTouch: true,
      viewport: { width: 360, height: 720 },
    });
    await touch.route(/^https?:/, route => route.abort());
    await touch.goto(pathToFileURL(fixture).href);
    await touch.waitForFunction(() => window.__ready);
    await touch.evaluate(() => window.__open(''));
    assert.equal(await touch.getByLabel('Workspace tools').count(), 0);
    for (const dark of [false, true]) {
      await touch.evaluate(value => document.documentElement.classList.toggle('dark', value), dark);
      const controls = touch.locator('.threed-view-modes button, [aria-label="Search workspace"], [aria-label="Save ThreeD Project"], [data-tour-tools], [aria-label="Project Assets"], [aria-label="Project Weather"], [aria-label="Project Multimedia"]');
      const boxes = await controls.evaluateAll(items => items.map(item => {
        const rect = item.getBoundingClientRect();
        return {
          label: item.getAttribute('aria-label') || item.title,
          width: rect.width,
          height: rect.height,
          fits: rect.left >= 0 && rect.right <= innerWidth,
        };
      }));
      assert.equal(boxes.length, 10);
      for (const box of boxes) assert(box.width >= 44 && box.height >= 44 && box.fits, JSON.stringify(box));
      for (const label of ['Project Weather', 'Project Multimedia']) {
        const toggle = touch.getByRole('button', { name: label });
        assert.equal((await toggle.textContent()).trim(), '');
        await toggle.tap();
        assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
        await toggle.tap();
        assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      }
      await touch.evaluate(() => { window.__estimate = false; });
      await touch.locator('[data-tour-tools]').tap();
      await touch.getByRole('menuitem', { name: 'Materials & Estimates' }).tap();
      assert(await touch.evaluate(() => window.__estimate));
      await touch.getByRole('menu').waitFor({ state: 'hidden' });
      await touch.getByLabel('Search workspace').tap();
      await touch.getByRole('button', { name: 'First Project checklist' }).tap();
      await touch.getByRole('button', { name: 'Return to Project' }).tap();
      await touch.getByRole('dialog').waitFor({ state: 'hidden' });
      assert(await touch.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await touch.close();
    console.log('PASS: 360px touch toolbar in light and dark themes, 44px controls and checklist round trips.');
    console.log('PASS: Title/Add/Scene align beneath the toolbar in a blurred Dashboard parent; one bounded scroll owner, no horizontal overflow and last layer reachable. '+temp);
  } finally {
    await browser.close();
  }
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
