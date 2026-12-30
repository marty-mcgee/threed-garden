// Optional native Edge/CDP acceptance of the actual React editor and WebGL preview.
// Routes a standalone bundle in memory; no App/auth/database/storage connections.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('@playwright/test');
const esbuild = require('esbuild');
const ts = require('typescript');
const root = path.resolve(__dirname,'../../..');
// Read the actual Dashboard positioning contracts: a full-height standalone host
// otherwise masks a collapsed Scene host when its normal-flow content is hidden.
const sceneAst = ts.createSourceFile('scene.tsx', fs.readFileSync(path.join(root,'src/components/map/presentation/ProjectPresentationBoundary.tsx'),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let sceneWorkspaceClass;
function findHost(node) {
 if(ts.isJsxOpeningElement(node)) {
  const attributes = Object.fromEntries(node.attributes.properties.filter(ts.isJsxAttribute).filter(a=>a.initializer&&ts.isStringLiteral(a.initializer)).map(a=>[a.name.getText(sceneAst),a.initializer.text]));
  if(attributes['data-testid']==='project-scene-workspace') sceneWorkspaceClass=attributes.className;

 }
 ts.forEachChild(node,findHost);
}
findHost(sceneAst); assert(sceneWorkspaceClass,'Dashboard Design host must be discoverable.');
const browser = process.env.THREED_TEST_BROWSER || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
if (!browser) throw new Error('Set THREED_TEST_BROWSER to an installed Chromium/Edge executable.');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(),'threed-home-design-browser-'));
const delay = milliseconds => new Promise(resolve=>setTimeout(resolve,milliseconds));
const assetsClass=fs.readFileSync(path.join(root,'src/components/map/panels/ProjectAssetsPanel.tsx'),'utf8').match(/className="(threed-workspace-panel threed-scene-panel-surface threed-scene-sidebar-size[^\"]*)"/)[1];
const libraryClass=fs.readFileSync(path.join(root,'src/components/map/panels/ThreeDModelLibraryPanel.tsx'),'utf8').match(/className="(threed-workspace-panel threed-scene-panel-surface threed-scene-sidebar-size[^\"]*)"/)[1];
const fixture=`import React from 'react';import {createRoot} from 'react-dom/client';import {Canvas,useThree} from '@react-three/fiber';import {OrbitControls} from '@react-three/drei';
import {DesignEditor} from './src/components/threed/design/DesignEditor';
import {DesignWorkspace} from './src/components/threed/design/DesignWorkspace';
import {ProjectHeaderMenu} from './src/components/map/header/ProjectHeaderMenu';
import {ProjectSceneToolbar} from './src/components/map/header/ProjectSceneToolbar';
import {ProjectAssetsPanel} from './src/components/map/panels/ProjectAssetsPanel';
import {ProjectDetailsSections} from './src/components/map/details/PersistentDetails';
import {SceneTransformWorkspace} from './src/components/threed/transform/SceneTransformWorkspace';
import {ProjectSimulationLauncher} from './src/components/map/panels/ProjectSimulationLauncher';
import {ProjectOverlayLayoutContext} from './src/components/map/panels/ProjectOverlayLayout';
window.fetch=async url=>{if(String(url).startsWith('/api/project/simulations') || String(url)==='/api/project/simulation-sequences?projectId=15')return {ok:true,json:async()=>({success:true,data:[],pagination:{total:0}})};throw Error('Unexpected native fixture request: '+url)};
import {DesignSceneObjects} from './src/components/threed/design/DesignSceneObjects';
import {projectArchitectureDraft,acknowledgeArchitecture} from './src/libraries/services/threed/design/project-architecture';
window.__projectSaved={config:{keep:'settings'},markers:[{markerId:'existing-model',position:{x:10,y:0,z:5},data:{filePath:'saved.glb',rotationY:25,scale:2,materials:{map:'saved.png'}}}]};
function Probe(){const state=useThree();React.useLayoutEffect(()=>{window.__projectScene=state.scene;window.__projectCamera=state.camera;},[state.scene]);return null;}
function ProjectFixture(){const[draft,setDraft]=React.useState(()=>projectArchitectureDraft()),[preview,setPreview]=React.useState(null),[mode,setMode]=React.useState('design'),[saving,setSaving]=React.useState(false),[error,setError]=React.useState('');
 const [toolbarHost,setToolbarHost]=React.useState(null),[historyHost,setHistoryHost]=React.useState(null),[assetsHost,setAssetsHost]=React.useState(null),[assetsOpen,setAssetsOpen]=React.useState(true),[assetSearch,setAssetSearch]=React.useState(''),[actionsBusy,setActionsBusy]=React.useState(false); const draftRef=React.useRef(draft);draftRef.current=draft;const busy=React.useRef(false);
 const [assetsCollapsed,setAssetsCollapsed]=React.useState(false);
 const designMode=mode==='design';
 const assetsExpanded=designMode?!assetsCollapsed:assetsOpen;
 const toggleAssets=()=>{if(designMode)setAssetsCollapsed(value=>!value);else setAssetsOpen(value=>!value)};
 window.__setAssetsOpen=setAssetsOpen;window.__setProjectMode=setMode;window.__projectDraft=draft;window.__projectPreview=preview;window.__reopenProject=()=>{setDraft(projectArchitectureDraft(window.__projectSaved.config.threeDArchitecture,window.__projectSaved.config.threeDViewState?.design));setMode('design')};
 const save=async()=>{if(busy.current)return;busy.current=true;setSaving(true);setError('');const captured={version:1,document:draftRef.current.history.present},workspace=draftRef.current.workspace;
  try{if(window.__projectSaveMode==='pending')await new Promise(resolve=>window.__finishProjectSave=resolve);if(window.__projectSaveMode==='fail')throw Error('Mock Project Save failure. Draft retained.');
   window.__projectSaved={...window.__projectSaved,config:{...window.__projectSaved.config,threeDArchitecture:captured,threeDViewState:{design:workspace}}};setDraft(current=>acknowledgeArchitecture(current,captured,workspace));
  }catch(error){setError(error.message)}finally{busy.current=false;setSaving(false)}};
 const visibility=React.useCallback(()=>{},[]),dismissAssets=React.useCallback(()=>setAssetsOpen(false),[]);
 const fixtureAssets=[{id:'existing-model',type:'models',name:'Existing Model',position:{x:10,y:0,z:5},data:{id:1},metadata:{source:'project-marker'}}];
 return <ProjectDetailsSections.Provider value={{sections:draft.workspace.sections,change:(key,open)=>setDraft(current=>({...current,workspace:{...current.workspace,sections:{...current.workspace.sections,[key]:open}}}))}}><SceneTransformWorkspace><ProjectOverlayLayoutContext.Provider value={{positions:{simulations:{x:1,y:0}},move:()=>{}}}><div className=${JSON.stringify(sceneWorkspaceClass)} data-testid="project-scene-workspace">
  <div data-testid="assets-sizing-reference" aria-hidden="true" className=${JSON.stringify(assetsClass)} style={{visibility:"hidden",pointerEvents:"none"}}/><div data-testid="library-sizing-reference" aria-hidden="true" className=${JSON.stringify(libraryClass)} style={{visibility:"hidden",pointerEvents:"none"}}/>
  <div className="threed-project-toolbar pointer-events-auto absolute inset-x-0 top-0 z-50 m-0 flex flex-wrap items-center justify-between gap-2 px-1 py-1"><ProjectHeaderMenu selectedProjectId="15" projectName="Existing Project" isOpen={false} trafficItemCount={0} threeDItemCount={1} hasRealData={true} isStale={false} dataAge="now" lastUpdated={null} savingProject={saving} projectAssetCount={1} projectAssetsOpen={assetsExpanded} environments={[]} onTrigger={()=>{}} onDismiss={()=>{}} onChooseProject={()=>{}} onCreateProject={()=>{}} onSaveProject={save} onOpenProjectAssets={()=>{setAssetsOpen(true);setAssetsCollapsed(false)}} onOpenEnvironment={()=>{}} onOpenProjectTour={()=>{}} onOpenProjectSettings={()=>{}}/><div ref={setToolbarHost} hidden={mode!=='design'} data-testid="project-design-actions" className="flex min-w-0 max-w-full flex-1 flex-wrap items-center justify-center gap-1 [&_button]:h-7 [&_button]:w-7"/><ProjectSceneToolbar canEditProject={true} savingProject={saving} designHistoryHostRef={setHistoryHost} projectAssetsOpen={assetsExpanded} saveDisabled={actionsBusy} selectedProjectId="15" viewMode={mode} onViewModeChange={setMode} presentationComplete={true} hasThreeDModule={true} projectAssetCount={1} onSaveProject={save} onSetupMenuOpenChange={()=>{}} onToggleSceneAddMenu={()=>{}} onToggleProjectAssets={toggleAssets} /></div>
  <ProjectAssetsPanel canEditProject={true} dockHost={designMode?assetsHost:null} selectedProjectId="15" isOpen={assetsExpanded} onToggleExpanded={designMode?toggleAssets:undefined} search={assetSearch} setSearch={setAssetSearch} typeFilter="all" setTypeFilter={()=>{}} projectAssetTypes={['models']} visibleProjectAssets={fixtureAssets.filter(marker=>marker.name.toLowerCase().includes(assetSearch.toLowerCase()))} selectedMarker={null} resolveRuntimeMarkerPosition={()=>null} onDismiss={dismissAssets} onSelectAsset={()=>{}} onSelectGroup={()=>{}} onSelectSensor={()=>{}} onOpenGroundMap={()=>{}}/>
  <DesignWorkspace split={draft.workspace.split} onSplitChange={split=>setDraft(current=>({...current,workspace:{...current.workspace,split}}))} assetsHostRef={setAssetsHost} active={mode==='design'} editor={<DesignEditor active={mode==='design'} toolbarHost={toolbarHost} historyHost={historyHost} onActionsBusyChange={setActionsBusy} scene={{projectId:15,projectName:'Existing Project',draft,onChange:setDraft,onSave:save,saving,onPreview:setPreview,onVisibility:visibility,error}}/>}>
  <div data-testid="existing-scene" className="relative h-full">
   <ProjectSimulationLauncher context={{projectId:15,allowed:true,ready:true,busy:false,markers:[],layers:new Set(),settledCharacters:new Set(),groups:[],sensorMembers:[],position:()=>undefined,counts:()=>({})}} saveResults={true} onPrepare={()=>{}} subscribeSensors={()=>()=>{}}/>
   <Canvas camera={{position:[20,20,20],fov:45}}><ambientLight intensity={2}/><directionalLight position={[10,20,10]} intensity={2}/><mesh name="existing-model" position={[10,0,5]} rotation={[0,25*Math.PI/180,0]} scale={2}><boxGeometry/><meshStandardMaterial color="#be6852"/></mesh>
   <DesignSceneObjects projectId={15} metersPerSceneUnit={.3048} document={preview??draft.history.present} selected={draft.selected} onSelect={selected=>setDraft(current=>({...current,selected}))}/><OrbitControls target={[5,0,5]}/><Probe/></Canvas>
  </div></DesignWorkspace>
 </div></ProjectOverlayLayoutContext.Provider></SceneTransformWorkspace></ProjectDetailsSections.Provider>;
}
function Fixture(){const[project,setProject]=React.useState(false);window.__mountProject=()=>setProject(true);return project?<ProjectFixture/>:<div style={{height:'100%'}}><DesignEditor/></div>}
import { SessionProvider } from 'next-auth/react';
createRoot(document.getElementById('root')).render(<SessionProvider session={{user:{id:'owner'}}} refetchOnWindowFocus={false}><Fixture/></SessionProvider>);`;
const bundle=esbuild.buildSync({stdin:{contents:fixture,resolveDir:root,sourcefile:'home-browser.tsx',loader:'tsx'},bundle:true,write:false,format:'esm',platform:'browser',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'},logLevel:'silent'}).outputFiles[0].contents;
let stylesheet='';
const html = `<html class="dark"><head><link rel="stylesheet" href="./app.css"><style>body{margin:0;font-family:Arial}#root{padding:12px;height:100dvh}</style></head><body><div id="root"></div><script type=module src="./bundle.js"></script></body></html>`;
async function main(){
  const cssPath=path.join(root,'src/app/globals.css');
  stylesheet=(await require('postcss')([require('@tailwindcss/postcss')({base:root})]).process(fs.readFileSync(cssPath,'utf8'),{from:cssPath})).css;
  const edge = await chromium.launch({
    executablePath: browser,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--in-process-gpu',
    ],
  });
  try {
    const page = await edge.newPage();
    const exceptions = [];
    page.on('pageerror', error => exceptions.push(error.stack));
    await page.route('**/*', route => {
      switch (route.request().url()) {
        case 'https://fixture.invalid/': return route.fulfill({ contentType: 'text/html', body: html });
        case 'https://fixture.invalid/app.css': return route.fulfill({ contentType: 'text/css', body: stylesheet });
        case 'https://fixture.invalid/bundle.js': return route.fulfill({ contentType: 'application/javascript', body: Buffer.from(bundle) });
        default: return route.abort();
      }
    });
    const session = await page.context().newCDPSession(page);
    const send = (method, params = {}) => session.send(method, params);
    const evaluate=async(expression)=>{const reply=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(reply.exceptionDetails)throw new Error(reply.exceptionDetails.exception?.description||reply.exceptionDetails.text);return reply.result.value;};
    await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1250,height:1400,deviceScaleFactor:1,mobile:false});
    await page.goto('https://fixture.invalid/');
    for(let i=0;i<100;i++){if(await evaluate(`!!document.querySelector('[data-testid="home-plan"]') && !!document.querySelector('[data-testid="home-preview"] canvas')`))break;await delay(100);}
    assert(await evaluate(`!!document.querySelector('[data-testid="home-plan"]')`),'Native editor did not mount: '+JSON.stringify(exceptions));
    const rect=await evaluate(`(()=>{const r=document.querySelector('[data-testid="home-plan"]').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()`);
    assert(rect.width>200&&rect.height>300,'Plan viewport must grow beyond the old 280px height.');
    const fillsWorkspace=()=>evaluate(`(()=>{const views=document.querySelector('[data-testid="home-viewports"]').getBoundingClientRect(),workspace=document.querySelector('[data-testid="home-workspace"]').getBoundingClientRect(),preview=document.querySelector('[data-testid="home-preview"]').getBoundingClientRect();return Math.abs(views.bottom-workspace.bottom)<2&&Math.abs(preview.bottom-views.bottom)<2&&preview.height>200})()`);
    assert(await fillsWorkspace(),'Plan and live preview must fill the available workspace height.');
    const click=async(x,y)=>{await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});await delay(70);};
    const button=async(text)=>{const point=await evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||b.textContent.trim())===${JSON.stringify(text)});if(!b||b.disabled)throw Error('Button unavailable: '+${JSON.stringify(text)});b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);await click(point.x,point.y);};
    const waitDialogClosed=async()=>{for(let i=0;i<50;i++){if(!await evaluate(`!!document.querySelector('[data-slot="dialog-overlay"], [data-slot="dialog-content"]') || getComputedStyle(document.body).pointerEvents==='none'`))return;await delay(100);}throw Error('Import dialog did not release the canvas');};
    const counts=()=>evaluate(`document.body.textContent.match(/(\\d+) walls · (\\d+) floors · \\d+ stair flights · (\\d+) nodes/).slice(1).map(Number)`);
    const point=(x,z)=>({x:rect.x+80+x*45,y:rect.y+80+z*45});
    const updatePlanBounds = async () => Object.assign(rect, await evaluate(`document.querySelector('[data-testid="home-plan"]').getBoundingClientRect().toJSON()`));
    const corners=[[0,0],[3.048,0],[3.048,3.048],[0,3.048],[0,0]];
    if (process.argv.includes('--assembly')) {
      await button('Floor');
      await updatePlanBounds();
      for (const corner of corners.slice(0, 4)) {
        const p = point(...corner);
        await click(p.x, p.y);
      }
      await button('Finish Floor');
      assert.deepEqual(await counts(), [0, 1, 4]);
      await button('Select');
      await updatePlanBounds();
      const center = point(1.524, 1.524);
      await click(center.x, center.y);
      await evaluate(`window.__exports = [];
        const makeURL = URL.createObjectURL;
        URL.createObjectURL = blob => { window.__exports.push(blob); return makeURL(blob); };
        HTMLAnchorElement.prototype.click = () => {};`);
      const priorExports = await evaluate('window.__exports.length');
      await evaluate('window.confirm=()=>false');
      await button('Export assembly');
      assert.equal(await evaluate('window.__exports.length'), priorExports);
      await evaluate('window.confirm=()=>true');
      await button('Export assembly');
      assert.equal(await evaluate('window.__exports.length'), priorExports + 1);
      const assembly = await evaluate('window.__exports.at(-1).text().then(JSON.parse)');
      assert.equal(assembly.floors.length, 1);
      assert.equal(assembly.walls.length, 0);
      assert.equal(assembly.units, 'metres');
      console.log('Passed: assembly cancellation and selected Floor export.');
      assert.deepEqual(await counts(), [0, 1, 4]);
      await button('Import JSON');
      await evaluate(`(() => {
        const transfer = new DataTransfer();
        transfer.items.add(new File([window.__exports[0]], 'threed-assembly.json', { type: 'application/json' }));
        const input = document.querySelector('input[type=file]');
        input.files = transfer.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await delay(150);
      await button('Import');
      await waitDialogClosed();
      assert.deepEqual(await counts(), [0, 2, 8]);
      await button('Undo');
      assert.deepEqual(await counts(), [0, 1, 4]);
      assert.deepEqual(exceptions, []);
      console.log('Passed: assembly merge and Undo in the Design editor.');
      return;
    }
    async function drawWalls() {
      await button('Wall');
      for (const [index, corner] of corners.entries()) {
        if (index > 1) assert(await evaluate("!!document.querySelector('[data-draft-corner]')"), 'Connected Wall must retain its next starting point');
        const p = point(...corner);
        await click(p.x, p.y);
      }
    }
    await drawWalls();
    assert.deepEqual(await counts(), [4, 0, 4]);
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
    await button('Floor');for(const corner of corners.slice(0,4)){const p=point(...corner);await click(p.x,p.y);}
    assert.deepEqual(await counts(),[4,0,4],'A floor draft must remain separate until Finish.');
    await button('Finish Floor');assert.deepEqual(await counts(),[4,1,4]);
    assert.equal(await evaluate(`[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Select').getAttribute('aria-pressed')`),'true','Finishing a floor must exit drawing into Select.');
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});assert.deepEqual(await counts(),[4,1,4],'Escape after Finish must retain the completed floor.');
    await button('Undo');assert.deepEqual(await counts(),[4,0,4]);await button('Redo');assert.deepEqual(await counts(),[4,1,4]);
    await button('Floor');for(const corner of corners.slice(0,3)){const p=point(...corner);await click(p.x,p.y);}
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter'});await delay(70);assert.deepEqual(await counts(),[4,2,4]);await button('Undo');assert.deepEqual(await counts(),[4,1,4]);
    await button('Floor');for(const corner of corners){const p=point(...corner);await click(p.x,p.y);}assert.deepEqual(await counts(),[4,2,4]);await button('Undo');assert.deepEqual(await counts(),[4,1,4]);
    await button('Select');const midpoint=point(1.524,0);await click(midpoint.x,midpoint.y);
    await evaluate(`(()=>{const input=document.querySelector('input[aria-label="Height (in)"]');if(!input)throw Error('Wall selection missing');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'120');input.dispatchEvent(new Event('input',{bubbles:true}));})()`);await delay(100);
    assert.equal(await evaluate(`document.querySelector('input[aria-label="Height (in)"]').value`),'120','Numeric wall properties did not update');
    const before=await evaluate(`document.querySelector('[data-testid="home-plan"] polygon[data-entity]').getAttribute('points')`);
    const node=point(3.048,0);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:node.x,y:node.y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:node.x+6.096*45/12,y:node.y+6.096*45/12,button:'left',buttons:1});await delay(80);
    const moving=await evaluate(`document.querySelector('[data-testid="home-plan"] polygon[data-entity]').getAttribute('points')`);
    assert.notEqual(moving,before,'Shared corner did not update during drag');
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:node.x+6.096*45/12,y:node.y+6.096*45/12,button:'left'});await delay(80);
    await button('Undo');assert.equal(await evaluate(`document.querySelector('[data-testid="home-plan"] polygon[data-entity]').getAttribute('points')`),before,'One Undo must restore the entire drag');
    await button('Redo');assert.equal(await evaluate(`document.querySelector('[data-testid="home-plan"] polygon[data-entity]').getAttribute('points')`),moving);
    // Local export/import uses the actual editor handlers; file download is captured in memory.
    await evaluate(`window.__exports=[];const original=URL.createObjectURL;URL.createObjectURL=blob=>{window.__exports.push(blob);return original(blob)};HTMLAnchorElement.prototype.click=function(){};window.confirm=()=>true;`);
    await button('Export JSON');const design=await evaluate(`window.__exports[0].text().then(JSON.parse)`);assert.equal(design.walls.length,4);assert.equal(design.floors.length,1);assert.equal(design.units,'metres');
    assert(Math.abs(design.walls[0].height-3.048)<1e-6,'Imperial numeric height did not reach editable geometry');
    await button('Wall');const p=point(5,1);await click(p.x,p.y);await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x+50,y:p.y+25});await delay(50);await button('Export JSON');assert.equal(await evaluate(`window.__exports[1].text().then(text=>JSON.parse(text).walls.length)`),4,'Draft must not leak into export');
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});assert.deepEqual(await counts(),[4,1,4]);
    await button('Import JSON');
    await evaluate(`(async()=>{const file=new File([await window.__exports[0].text()],'design.json',{type:'application/json'});const data=new DataTransfer();data.items.add(file);const input=document.querySelector('input[type=file]');input.files=data.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);await delay(150);assert.deepEqual(await counts(),[4,1,4]);await button('Cancel');await waitDialogClosed();assert.deepEqual(await counts(),[4,1,4]);
    // Native wheel stays local; pan/zoom cannot rewrite world dimensions.
    const originalCount=await counts();await send('Input.dispatchMouseEvent',{type:'mouseWheel',x:rect.x+350,y:rect.y+150,deltaX:0,deltaY:-100});await delay(80);assert.deepEqual(await counts(),originalCount);
    assert.equal(await evaluate(`document.querySelector('[role="alert"]')?.textContent ?? ''`),'');
    const canvasBefore=await evaluate(`window.__canvas=document.querySelector('[data-testid="home-preview"] canvas');!!window.__canvas`);
    assert(canvasBefore);await button('Fit');await button('Fit Plan');await delay(100);
    assert.equal(await evaluate(`window.__canvas===document.querySelector('[data-testid="home-preview"] canvas')`),true,'Camera framing remounted the Canvas');
    const canvas=await evaluate(`(()=>{const r=window.__canvas.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    await click(canvas.x,canvas.y);assert.match(await evaluate(`document.querySelector('aside').textContent`),/Selected (Wall|Floor)/,'3D picking did not update shared properties');
    // A malformed import must preserve the existing editable design.
    await button('Import JSON');
    await evaluate(`(()=>{const data=new DataTransfer();data.items.add(new File(['{"version":99}'],'invalid.json',{type:'application/json'}));const input=document.querySelector('input[type=file]');input.files=data.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);await delay(100);
    assert.deepEqual(await counts(),[4,1,4]);assert.match(await evaluate(`document.querySelector('[role="alert"]').textContent`),/fields|version/);
    await evaluate(`(async()=>{const data=new DataTransfer();data.items.add(new File([await window.__exports[0].text()],'valid.json',{type:'application/json'}));const input=document.querySelector('input[type=file]');input.files=data.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);await delay(100);
    await button('Cancel');await waitDialogClosed();
    await button('Select');const floorPoint=await evaluate(`(()=>{const r=document.querySelector('[data-testid="home-plan"] polygon[data-entity]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);for(let i=0;i<50;i++){if(await evaluate(`document.elementFromPoint(${floorPoint.x},${floorPoint.y})===document.querySelector('[data-testid="home-plan"] polygon[data-entity]')`))break;await delay(100);}assert(await evaluate(`document.elementFromPoint(${floorPoint.x},${floorPoint.y})===document.querySelector('[data-testid="home-plan"] polygon[data-entity]')`),'Modal must release the actual floor hit target');await click(floorPoint.x,floorPoint.y);
    assert.match(await evaluate(`document.querySelector('aside').textContent`),/Selected Floor/,'Floor must be selected before delete');await button('Delete Selected');assert.deepEqual(await counts(),[4,0,4]);await button('Undo');assert.deepEqual(await counts(),[4,1,4]);
    // Stage 2: actual host-bound placement, draft exclusion, property edits and pointer transactions.
    await button('Reset View');
    const exported=async()=>{await button('Export JSON');return evaluate(`window.__exports.at(-1).text().then(JSON.parse)`);};
    const edit=async(label,value)=>{await evaluate(`(()=>{const input=document.querySelector('input[aria-label="${label} (in)"]');if(!input)throw Error('Missing field: ${label}');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'${value}');input.dispatchEvent(new Event('input',{bubbles:true}));})()`);await delay(80);};
    const wallStart=design.nodes.find(n=>n.id===design.walls[0].start),wallEnd=design.nodes.find(n=>n.id===design.walls[0].end),length=Math.hypot(wallEnd.x-wallStart.x,wallEnd.z-wallStart.z),dx=(wallEnd.x-wallStart.x)/length,dz=(wallEnd.z-wallStart.z)/length;
    const doorPoint=point(wallStart.x+dx*36*.0254,wallStart.z+dz*36*.0254);
    await button('Door');
    await send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: doorPoint.x,
      y: doorPoint.y,
    });
    await page.locator('[data-opening="door"]').first().waitFor({
      state: 'attached',
      timeout: 3000,
    });
    assert.equal(await evaluate(`document.querySelectorAll('[data-opening="door"]').length`),1,'Hover must preview the door.');
    assert.equal((await exported()).openings.length,0,'An unplaced opening must not leak into JSON.');
    await click(doorPoint.x,doorPoint.y);assert.match(await evaluate(`document.querySelector('aside').textContent`),/Selected Door/);
    await edit('Width',40);let openingDoc=await exported();assert.equal(openingDoc.version,5);assert.equal(openingDoc.openings.length,1);assert(Math.abs(openingDoc.openings[0].width-40*.0254)<1e-6);
    const frameSelect = page.getByRole('combobox', { name: 'Frame position' });
    assert.equal(await frameSelect.inputValue(), 'inset');
    await frameSelect.selectOption({ label: 'Flush/Plumb' });
    assert.equal((await exported()).openings[0].framePosition, 'flush');
    await button('Undo');
    assert.equal((await exported()).version, 5);
    await button('Redo');
    assert.equal((await exported()).openings[0].framePosition, 'flush');
    await button('Undo');
    const oldOffset=openingDoc.openings[0].offset;
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:doorPoint.x,y:doorPoint.y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:doorPoint.x+dx*6*.0254*45,y:doorPoint.y+dz*6*.0254*45,button:'left',buttons:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:doorPoint.x+dx*6*.0254*45,y:doorPoint.y+dz*6*.0254*45,button:'left'});await delay(80);
    openingDoc=await exported();assert(openingDoc.openings[0].offset>oldOffset,'Opening drag must slide along its captured host wall.');
    await button('Undo');assert.equal((await exported()).openings[0].offset,oldOffset,'One Undo restores the entire opening drag.');await button('Redo');
    const nextWall=design.walls[1],wa=design.nodes.find(n=>n.id===nextWall.start),wb=design.nodes.find(n=>n.id===nextWall.end),windowPoint=point((wa.x+wb.x)/2,(wa.z+wb.z)/2);
    await button('Window');await click(windowPoint.x,windowPoint.y);assert.match(await evaluate(`document.querySelector('aside').textContent`),/Selected Window/);
    await edit('Sill height',42);await edit('Height',100);assert.match(await evaluate(`document.querySelector('[role="alert"]').textContent`),/taller/);
    openingDoc=await exported();assert.equal(openingDoc.openings.length,2);const savedWindow=openingDoc.openings.find(o=>o.kind==='window');assert(Math.abs(savedWindow.sill-42*.0254)<1e-6);assert(Math.abs(savedWindow.height-48*.0254)<1e-6,'Invalid dimensions must retain the previous valid opening.');await edit('Height',48);
    await frameSelect.selectOption({ label: 'Outset' });
    const positioned = await exported();
    assert.equal(positioned.openings.find(item => item.kind === 'window').framePosition, 'outset');
    assert.equal(positioned.openings.find(item => item.kind === 'door').framePosition, undefined);
    await button('Undo');
    await button('Select');const hostPoint=point(wallStart.x+dx*length*.9,wallStart.z+dz*length*.9);await click(hostPoint.x,hostPoint.y);await button('Delete Selected');
    assert.equal((await exported()).openings.length,1,'Deleting a host must remove its opening.');await button('Undo');assert.equal((await exported()).openings.length,2);
    const importDesign=async value=>{await button('Import JSON');await evaluate(`(()=>{const select=document.querySelector('[aria-label="JSON import behavior"]');select.value='replace';select.dispatchEvent(new Event('change',{bubbles:true}));})()`);await evaluate(`(()=>{const data=new DataTransfer();data.items.add(new File([${JSON.stringify(JSON.stringify(value))}],'design.json',{type:'application/json'}));const input=document.querySelector('input[type=file]');input.files=data.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);await delay(100);await button('Import');await waitDialogClosed();};
    await importDesign(openingDoc);assert.equal((await exported()).openings.length,2,'Version 2 import must retain editable openings.');
    const legacy={...design,version:1};delete legacy.openings;delete legacy.levels;delete legacy.roofs;delete legacy.roofOpenings;legacy.walls=legacy.walls.map(({levelId,...wall})=>wall);legacy.floors=legacy.floors.map(({levelId,...floor})=>floor);legacy.defaults={...legacy.defaults};for(const key of ['windowHeight','windowWidth','windowSill'])delete legacy.defaults[key];
    await importDesign(legacy);assert.equal((await exported()).version,5,'Version 1 import must upgrade to version 5.');assert.equal((await exported()).openings.length,0);await button('Undo');assert.equal((await exported()).openings.length,2);
    // Stage 3: native active-level drawing, independent corners, naming/elevation and recovery.
    const chooseLevel=async name=>{await evaluate(`(()=>{const select=document.querySelector('select[aria-label="Active level"]');const option=[...select.options].find(o=>o.textContent.startsWith(${JSON.stringify(name)}+' ·'));if(!option)throw Error('Missing level');select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));})()`);await delay(100);};
    const toggleLevel = name => button('Show ' + name + ' in 2D and 3D');
    const polygons = () => evaluate(`document.querySelectorAll('[data-testid="home-plan"] polygon[data-entity]').length`);
    await button('Add Level');
    assert.equal((await exported()).levels.length, 2);
    assert.equal(await polygons(), 5, 'Adding a Level keeps visible Ground geometry.');
    await toggleLevel('Ground');
    assert.equal(await polygons(), 0, 'The new Level alone is empty.');
    await evaluate(`(()=>{const input=document.querySelector('input[aria-label="Level name"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Upper');input.dispatchEvent(new Event('input',{bubbles:true}));})()`);await edit('Level elevation',120);
    const groundSnapshot=await exported();assert(Math.abs(groundSnapshot.levels[1].elevation-120*.0254)<1e-6);
    await button('Reset View');await drawWalls();
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
    let stacked=await exported();assert.equal(stacked.walls.length,8);assert.equal(stacked.nodes.length,8,'Coincident upper corners must not reuse Ground IDs.');assert.deepEqual(stacked.nodes.slice(0,4),groundSnapshot.nodes);
    await button('Floor');for(const corner of corners.slice(0,4)){const p=point(...corner);await click(p.x,p.y);}await button('Finish Floor');
    await button('Door');const upperDoorPoint=point(36*.0254,0);await click(upperDoorPoint.x,upperDoorPoint.y);stacked=await exported();assert.equal(stacked.openings.length,3);
    assert.equal(stacked.walls.find(w=>w.id===stacked.openings.at(-1).wallId).levelId,stacked.levels[1].id);
    await toggleLevel('Ground');
    assert.equal(await polygons(), 10);
    await chooseLevel('Ground');
    await toggleLevel('Upper');
    assert.equal(await polygons(), 5);
    await toggleLevel('Upper');
    await chooseLevel('Upper');
    await toggleLevel('Ground');
    assert.equal(await polygons(), 5);
    await toggleLevel('Ground');
    await button('Floor');for(const corner of corners.slice(0,2)){const p=point(...corner);await click(p.x,p.y);}await chooseLevel('Ground');await chooseLevel('Upper');assert.equal((await exported()).floors.length,2,'Level changes discard incomplete drawings, not committed geometry.');
    await toggleLevel('Ground');await button('Fit');assert.equal(await evaluate(`window.__canvas===document.querySelector('[data-testid="home-preview"] canvas')`),true,'Level visibility must retain the Canvas.');
    await evaluate(`window.confirm=()=>false`);await button('Delete Level');assert.equal((await exported()).levels.length,2,'Cancelling populated-level deletion must preserve all geometry.');
    await evaluate(`window.confirm=()=>true`);await button('Delete Level');assert.deepEqual(await counts(),[4,1,4]);assert.equal((await exported()).openings.length,2);
    await button('Undo');assert.equal((await exported()).levels.length,2);assert.equal((await exported()).openings.length,3);await button('Redo');assert.equal((await exported()).levels.length,1);await button('Undo');
    await importDesign(stacked);assert.deepEqual((await exported()).levels.map(({id,levelId,wallId,roofId,vertices,...item})=>item),stacked.levels.map(({id,levelId,wallId,roofId,vertices,...item})=>item));await chooseLevel('Upper');
    const v2={...openingDoc,version:2};delete v2.levels;delete v2.roofs;delete v2.roofOpenings;v2.walls=v2.walls.map(({levelId,...wall})=>wall);v2.floors=v2.floors.map(({levelId,...floor})=>floor);await importDesign(v2);const upgraded=await exported();assert.equal(upgraded.version,5);assert.equal(upgraded.levels.length,1);assert.equal(upgraded.openings.length,2);await button('Undo');await chooseLevel('Upper');
    await chooseLevel('Upper');
    if (await evaluate(`document.querySelector('[aria-label="Show Ground in 2D and 3D"]').getAttribute('aria-pressed') === 'true'`)) {
      await toggleLevel('Ground');
    }
    assert.equal(await polygons(), 5);
    console.log('Passed: level create/name/elevation, isolated same-coordinate upper drawing, active plan filtering, draft cancellation, retained Canvas visibility, confirmed/cancelled cascading deletion/Undo/Redo and editable v1/v2/v3 recovery.');

    // Roof tools share the active level's existing corners, without consuming floor hits.
    await button('Reset View');
    await button('Roof');
    assert(await evaluate(`document.querySelector('[aria-label="Roof"]').getAttribute('aria-pressed') === 'true'`), 'Roof tool active');
    for (const corner of corners.slice(0, 4)) {
      await updatePlanBounds();
      const p = point(...corner);
      await click(p.x, p.y);
    }
    await button('Finish Roof');
    let roofDoc=await exported();assert.equal(roofDoc.version,5);assert.equal(roofDoc.roofs.length,1);assert.equal(roofDoc.nodes.length,8);assert.equal(roofDoc.roofs[0].levelId,roofDoc.levels[1].id);
    assert.equal(await evaluate(`[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Select').getAttribute('aria-pressed')`),'true');
    const scalar=async(label,value)=>{await evaluate(`(()=>{const input=document.querySelector('input[aria-label='+JSON.stringify(${JSON.stringify(label)})+']');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(String(value))});input.dispatchEvent(new Event('input',{bubbles:true}));})()`);await delay(50)};
    const roofKind=async(kind)=>{await evaluate(`(()=>{const select=document.querySelector('select[aria-label="Roof type"]');select.value=${JSON.stringify(kind)};select.dispatchEvent(new Event('change',{bubbles:true}));})()`);await delay(50)};
    await scalar('Pitch (rise / 12)',8);await scalar('Direction (degrees)',45);await edit('Eave offset',108);await edit('Roof thickness',8);
    await roofKind('shed');roofDoc=await exported();assert.equal(roofDoc.roofs[0].kind,'shed');assert.equal(roofDoc.roofs[0].pitch,8);assert.equal(roofDoc.roofs[0].direction,45);assert(Math.abs(roofDoc.roofs[0].elevation-108*.0254)<1e-6);
    await roofKind('flat');assert.equal((await exported()).roofs[0].kind,'flat');await roofKind('gable');roofDoc=await exported();
    await evaluate(`document.querySelector('input[aria-label="Show roofs in 3D"]').click()`);await button('Fit');assert.equal(await evaluate(`window.__canvas===document.querySelector('[data-testid="home-preview"] canvas')`),true);await evaluate(`document.querySelector('input[aria-label="Show roofs in 3D"]').click()`);

    await button('Reset View');
    // Unpainted roofs intentionally pass interior hits through to the Floor.
    const unpainted = roofDoc;
    const painted = structuredClone(roofDoc);
    painted.version = 11;
    painted.roofs[0].appearance = {
      color: '#654321',
      transparency: 0,
    };
    await importDesign(painted);
    await chooseLevel('Upper');
    roofDoc = await exported();
    const roofCenter = () => evaluate(`(() => {
      const r = document.querySelector('[data-roof] polygon').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`);
    const roofBody = await roofCenter();
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...roofBody,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:roofBody.x+14,y:roofBody.y+14,button:'left',buttons:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:roofBody.x+14,y:roofBody.y+14,button:'left',clickCount:1});await delay(80);
    let draggedRoof=await exported();assert.notDeepEqual(draggedRoof.nodes.slice(4),roofDoc.nodes.slice(4));assert.deepEqual(draggedRoof.nodes.slice(0,4),roofDoc.nodes.slice(0,4));await button('Undo');assert.deepEqual((await exported()).nodes,roofDoc.nodes);
    await click(roofBody.x,roofBody.y);
    const roofCorner=await evaluate(`(()=>{const r=document.querySelector('[data-node]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...roofCorner,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:roofCorner.x-14,y:roofCorner.y+14,button:'left',buttons:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:roofCorner.x-14,y:roofCorner.y+14,button:'left',clickCount:1});await delay(80);assert.notDeepEqual((await exported()).nodes,roofDoc.nodes);await button('Undo');assert.deepEqual((await exported()).nodes,roofDoc.nodes);await click(roofBody.x,roofBody.y);
    await scalar('Pitch (rise / 12)',25);assert.match(await evaluate(`document.querySelector('[role="alert"]').textContent`),/pitch/i);assert.equal((await exported()).roofs[0].pitch,8);await scalar('Pitch (rise / 12)',8);
    await edit('Corner 2 X',132);assert.notDeepEqual((await exported()).nodes,roofDoc.nodes);await button('Undo');assert.deepEqual((await exported()).nodes,roofDoc.nodes);
    await importDesign(roofDoc);assert.deepEqual((await exported()).roofs.map(({id,levelId,wallId,roofId,vertices,...item})=>item),roofDoc.roofs.map(({id,levelId,wallId,roofId,vertices,...item})=>item));await chooseLevel('Upper');
    const roofLabel = await roofCenter();
    await click(roofLabel.x,roofLabel.y);await button('Delete Selected');assert.equal((await exported()).roofs.length,0);await button('Undo');assert.equal((await exported()).roofs.length,1);
    await chooseLevel('Upper');await button('Delete Level');assert.equal((await exported()).roofs.length,0);await button('Undo');assert.equal((await exported()).roofs.length,1);await chooseLevel('Upper');
    await importDesign(unpainted);
    await chooseLevel('Upper');
    roofDoc = await exported();
    const version3={...roofDoc,version:3};delete version3.roofs;delete version3.roofOpenings;await importDesign(version3);assert.equal((await exported()).version,5);assert.equal((await exported()).roofs.length,0);await button('Undo');await chooseLevel('Upper');
    console.log('Passed: native Roof completion, level corner reuse, pitch/direction/eave/thickness and all roof kinds, retained roof visibility, roof body/corner dragging and numeric Undo, invalid pitch guidance, roof/level deletion Undo and v3-v4 editable recovery.');

    // Roof openings: exact host, hover-only drafts, slope guards and atomic recovery.
    {
    const roofOpeningDesign={...roofDoc,roofs:roofDoc.roofs.map(roof=>({...roof,direction:0})),roofOpenings:[]};
    await importDesign(roofOpeningDesign);await chooseLevel('Upper');await button('Reset View');
    const skyPoint=point(72*.0254,30*.0254);await button('Skylight');await send('Input.dispatchMouseEvent',{type:'mouseMoved',...skyPoint});await delay(100);
    assert.equal((await exported()).roofOpenings.length,0,'Hover must never export a roof opening.');
    await click(skyPoint.x,skyPoint.y);let withSky=await exported();assert.equal(withSky.roofOpenings.length,1);assert.equal(withSky.roofOpenings[0].kind,'skylight');assert.equal(withSky.roofOpenings[0].roofId,withSky.roofs[0].id);
    await edit('Width',30);withSky=await exported();assert(Math.abs(withSky.roofOpenings[0].width-30*.0254)<1e-6);
    await edit('Across offset',48);assert.match(await evaluate(`document.querySelector('[role="alert"]').textContent`),/one roof plane/);assert.deepEqual((await exported()).roofOpenings,withSky.roofOpenings);await edit('Across offset',12);
    await button('Roof Cutout');
    for (const [x, z] of [[12,48],[36,48],[36,72],[12,72]]) {
      await updatePlanBounds();
      const vertex = point(x * .0254, z * .0254);
      await click(vertex.x, vertex.y);
    }
    await button('Finish Cutout');
    const withRoofOpenings = await exported();
    assert.equal(withRoofOpenings.roofOpenings[1]?.outline?.length, 4);
    assert.equal(withRoofOpenings.roofOpenings.length,2);assert.equal(withRoofOpenings.roofOpenings[1].kind,'cutout');
    await evaluate(`(()=>{const select=document.querySelector('select[aria-label="Roof opening type"]');select.value='skylight';select.dispatchEvent(new Event('change',{bubbles:true}));})()`);await delay(80);assert.match(await evaluate(`document.querySelector('[role="alert"]').textContent`),/Only Roof Cutouts support a custom outline/);assert.equal((await exported()).roofOpenings[1].kind,'cutout');
    await click(skyPoint.x,skyPoint.y);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...skyPoint,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:skyPoint.x+6*.0254*45,y:skyPoint.y,button:'left',buttons:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:skyPoint.x+6*.0254*45,y:skyPoint.y,button:'left',clickCount:1});await delay(80);
    assert((await exported()).roofOpenings[0].along>withRoofOpenings.roofOpenings[0].along);await button('Undo');assert.deepEqual((await exported()).roofOpenings,withRoofOpenings.roofOpenings);
    await click(skyPoint.x,skyPoint.y);await button('Delete Selected');assert.equal((await exported()).roofOpenings.length,1);await button('Undo');assert.equal((await exported()).roofOpenings.length,2);
    await importDesign(withRoofOpenings);assert.deepEqual((await exported()).roofOpenings.map(({id,levelId,wallId,roofId,vertices,...item})=>item),withRoofOpenings.roofOpenings.map(({id,levelId,wallId,roofId,vertices,...item})=>item));await chooseLevel('Upper');
    await evaluate(`document.querySelector('input[aria-label="Show roofs in 3D"]').click()`);await button('Fit');assert.equal(await evaluate(`window.__canvas===document.querySelector('[data-testid="home-preview"] canvas')`),true);await evaluate(`document.querySelector('input[aria-label="Show roofs in 3D"]').click()`);
    const paintedHost = structuredClone(withRoofOpenings);
    paintedHost.version = 11;
    paintedHost.roofs[0].appearance = painted.roofs[0].appearance;
    await importDesign(paintedHost);
    await chooseLevel('Upper');
    await button('Reset View');
    await updatePlanBounds();
    const hostPoint=point(60*.0254,60*.0254);await click(hostPoint.x,hostPoint.y);await button('Delete Selected');assert.equal((await exported()).roofs.length,0);assert.equal((await exported()).roofOpenings.length,0);await button('Undo');assert.equal((await exported()).roofOpenings.length,2);
    await chooseLevel('Upper');await button('Delete Level');assert.equal((await exported()).roofOpenings.length,0);await button('Undo');assert.equal((await exported()).roofOpenings.length,2);await chooseLevel('Upper');
    const version4={...withRoofOpenings,version:4};delete version4.roofOpenings;await importDesign(version4);assert.equal((await exported()).version,5);assert.equal((await exported()).roofOpenings.length,0);await button('Undo');await chooseLevel('Upper');
    await button('Skylight');const ridgePoint=point(60*.0254,60*.0254);await click(ridgePoint.x,ridgePoint.y);assert.match(await evaluate(`document.querySelector('[role="status"]').textContent`),/overlap|plane/);assert.equal((await exported()).roofOpenings.length,2);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
    console.log('Passed: native Skylight/Cutout hover/placement/properties, ridge conversion guidance, captured roof-opening drag/Undo, deletion/host/level cascades, retained Canvas and v4/v5 recovery.');
    }
    await button('Fit');await button('Fit Plan');
    await send('Emulation.setDeviceMetricsOverride',{width:1250,height:1200,deviceScaleFactor:1,mobile:false});await delay(150);
    assert(await fillsWorkspace(),'Resized desktop workspace must still be filled by the viewports.');
    assert.equal(await evaluate(`window.__canvas===document.querySelector('[data-testid="home-preview"] canvas')`),true,'Viewport resize remounted the Canvas');
    await send('Emulation.setDeviceMetricsOverride',{width:1250,height:600,deviceScaleFactor:1,mobile:false});await delay(150);
    assert(await evaluate(`(() => {
      const scroll = document.querySelector('[data-testid="home-workspace"]').parentElement;
      const status = document.querySelector('[data-testid="design-status-section"]').getBoundingClientRect();
      return status.bottom <= innerHeight && scroll.scrollHeight > scroll.clientHeight;
    })()`), 'Short viewports must scroll the workspace while keeping Design status visible.');
    await send('Emulation.setDeviceMetricsOverride',{width:1250,height:1000,deviceScaleFactor:1,mobile:false});await delay(100);
    // Same Project room + existing Model, using the actual shared Scene geometry owner.
    await send('Emulation.setDeviceMetricsOverride',{width:1800,height:1100,deviceScaleFactor:1,mobile:false});
    await evaluate('window.__mountProject()');await delay(600);assert.match(await evaluate(`document.querySelector('[data-testid=design-save-status]').textContent`),/No unsaved/,'Fresh Project placeholder starts clean.');
    const projectStyles=()=>evaluate(`[document.querySelector('.threed-project-toolbar'),document.querySelector('.threed-project-toolbar button'),document.querySelector('.threed-project-toolbar [aria-label="Project Assets"]')].map(el=>{const c=getComputedStyle(el);return Object.fromEntries(['fontFamily','fontSize','fontWeight','lineHeight','color','backgroundColor','borderColor','borderWidth','padding','margin','height','alignItems'].map(k=>[k,c[k]]))})`);
    const designStyles=await projectStyles();await evaluate("window.__setProjectMode('3d')");await delay(130);assert.deepEqual(await projectStyles(),designStyles,'Project Header and Toolbar CSS must match the established 3D mode.');await evaluate("window.__setProjectMode('design')");await delay(130);
    const splitRect=()=>evaluate(`(()=>{const r=document.querySelector('[data-testid="home-plan"]').getBoundingClientRect();return {width:r.width,height:r.height}})()`);
    const layoutCheck=()=>evaluate(`(()=>{const bottom=document.querySelector('[data-testid="design-bottom-panel"]').getBoundingClientRect(),scene=document.querySelector('[data-testid="existing-scene"]').getBoundingClientRect(),plan=document.querySelector('[data-testid="home-plan"]').getBoundingClientRect(),divider=document.querySelector('.threed-design-divider').getBoundingClientRect();return Math.abs(divider.top-scene.bottom)<1&&Math.abs(divider.bottom-bottom.top)<1&&Math.abs(divider.height-6)<1&&Math.abs(divider.left-scene.left)<1&&plan.top>=bottom.top&&plan.bottom<=bottom.bottom&&Math.abs(scene.left-plan.left)<2&&Math.abs(scene.right-plan.right)<2&&bottom.bottom<=innerHeight})()`);
    assert(await layoutCheck(),'The Scene and Plan align in the right column with a 6px resize target.');
    const sidebarCheck=()=>evaluate(`(()=>{const properties=document.querySelector('[data-testid="design-properties-panel"]').getBoundingClientRect(),sidebar=document.querySelector('.threed-design-sidebar').getBoundingClientRect(),bottom=document.querySelector('[data-testid="design-bottom-panel"]').getBoundingClientRect(),assets=document.querySelector('[data-testid="assets-sizing-reference"]').getBoundingClientRect(),library=document.querySelector('[data-testid="library-sizing-reference"]').getBoundingClientRect();return Math.abs(properties.width-assets.width)<2&&Math.abs(properties.width-library.width)<2&&Math.abs(properties.left-sidebar.left)<1&&Math.abs(sidebar.right-bottom.left)<1&&Math.abs(sidebar.bottom-bottom.bottom)<1})()`);
    console.log('Rendered column bounds:',await evaluate(`['#project-assets-panel','[data-testid="design-properties-panel"]','[data-testid="existing-scene"]','[data-testid="home-plan"]'].map(selector=>({selector,...document.querySelector(selector).getBoundingClientRect().toJSON()}))`));
    assert(await evaluate(`(()=>{const assets=document.querySelector('#project-assets-panel').getBoundingClientRect(),properties=document.querySelector('[data-testid="design-properties-panel"]').getBoundingClientRect(),scene=document.querySelector('[data-testid="existing-scene"]').getBoundingClientRect();return Math.abs(assets.left-properties.left)<1&&Math.abs(assets.right-properties.right)<1&&properties.top-assets.bottom>=0&&properties.top-assets.bottom<=1&&Math.abs(scene.top-assets.top)<1})()`),'Project Assets and Design Properties stack directly in the shared sidebar.');
    assert(await sidebarCheck(),'The sidebar retains the established panel width and spans both right-hand views.');
    assert(await evaluate(`(()=>{const controls=document.querySelector('[data-testid="design-controls"]'),properties=document.querySelector('[data-testid="design-properties-panel"]').getBoundingClientRect(),bounds=controls.getBoundingClientRect();return controls.scrollWidth<=controls.clientWidth+1&&getComputedStyle(controls).overflowY==='auto'&&bounds.height>0&&bounds.bottom<=properties.bottom})()`),'Properties can scroll vertically within the sidebar and fit horizontally.');
    assert(await evaluate(`['Select','Wall','Floor','Roof','Roof Cutout','Skylight','Door','Window','Pan','Fit Plan','Zoom to Selection','Reset View'].every(label=>!!document.querySelector('[data-testid="design-canvas-tools"] [aria-label="'+label+'"]'))&&['Undo','Redo','Import JSON','Export JSON','Export assembly'].every(label=>!!document.querySelector('[data-testid="design-canvas-tools"] [aria-label="'+label+'"]'))&&document.querySelectorAll('[aria-label="Save ThreeD Project"]').length===1`),'Drawing, view, history and JSON tools in Plan with one Save in the Project toolbar.');
    assert(await evaluate(`(()=>{const tools=document.querySelector('[data-testid="design-canvas-tools"]').getBoundingClientRect(),plan=document.querySelector('[data-testid="home-plan"]').getBoundingClientRect();return tools.left>=plan.left+28&&tools.top>=plan.top+28&&!document.querySelector('[data-testid="design-plan-header"]')&&document.querySelector('[data-testid="design-rulers"]')&&!document.querySelector('[aria-label="JSON import behavior"]')})()`),'Toolbar clears rulers, redundant header and permanent Import settings are absent.');
    await evaluate(`void(window.__simulationPanel=document.querySelector('[aria-label="Run Simulation"]'))`);
    await evaluate(`void(window.__assetsPanel=document.querySelector('#project-assets-panel'))`);
    await button('Collapse Project Assets');
    assert(await evaluate(`document.querySelector('#project-assets-panel')===window.__assetsPanel&&document.querySelector('#project-assets-content').hidden`),'Collapsing Assets retains the Design dock header.');
    await button('Expand Project Assets');
    assert(!await evaluate(`document.querySelector('#project-assets-content').hidden`));
    assert(await layoutCheck());
    assert(await evaluate(`window.__simulationPanel===document.querySelector('[aria-label="Run Simulation"]')&&!window.__simulationPanel.hidden`),'Assets collapse and expand retain the floating Simulation panel.');
    assert(await evaluate(`document.querySelector('[data-testid="design-canvas-tools"] [aria-label="Select"]').dataset.variant==='secondary'&&document.querySelector('[data-testid="design-canvas-tools"] [aria-label="Undo"]').disabled`),'Active/disabled Design states use existing toolbar theme variants.');
    const propertiesTop=await evaluate(`document.querySelector('[data-testid="design-properties-panel"]').getBoundingClientRect().top`);
    await evaluate(`document.querySelector('[aria-label="Resize bottom Design workspace"]').focus()`);
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowUp',code:'ArrowUp'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowUp',code:'ArrowUp'});await delay(100);
    await page.waitForFunction(() => {
      const rect = document.querySelector('[data-testid="existing-scene"] canvas').getBoundingClientRect();
      return Math.abs(window.__projectCamera.aspect - rect.width / rect.height) < .01;
    }, undefined, { timeout: 5000 });
    assert.equal(await evaluate(`document.querySelector('[data-testid="design-properties-panel"]').getBoundingClientRect().top`),propertiesTop,'Resizing the Scene and Plan leaves the sidebar stack in place.');
    await evaluate(`document.querySelector('[aria-label="Wall"]').focus()`);await delay(300);
    assert(await evaluate(`[...document.querySelectorAll('[role="tooltip"]')].some(e=>e.textContent==='Wall')`),'Icon tooltip opens on keyboard focus.');
    assert(await evaluate(`['Tools','Add'].every(text=>[...document.querySelectorAll('.threed-project-toolbar button')].some(b=>b.textContent.includes(text)))&&!!document.querySelector('.threed-project-toolbar [aria-label="Project Assets"]')`),'Project toolbar actions remain visible in Design.');
    await evaluate(`document.activeElement.blur()`);
    const projectRect=await evaluate(`(()=>{const r=document.querySelector('[data-testid="home-plan"]').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()`);
    assert(projectRect.height>250,'Project plan fills its bottom workspace: '+JSON.stringify(projectRect));
    const pp=(x,z)=>({x:projectRect.x+80+x*45,y:projectRect.y+80+z*45});
    await button('Wall');
    for (const [index, corner] of corners.entries()) {
      if (index > 1) assert(await evaluate("!!document.querySelector('[data-draft-corner]')"), 'Connected Wall must retain its next starting point');
      const p = pp(...corner);
      await click(p.x, p.y);
    }
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
    await button('Floor');for(const corner of corners.slice(0,4)){const p=pp(...corner);await click(p.x,p.y);}await button('Finish Floor');
    await button('Door');const projectDoorPoint=pp(.9144,0);await click(projectDoorPoint.x,projectDoorPoint.y);
    assert.deepEqual(await counts(),[4,1,4]);assert.equal(await evaluate('window.__projectDraft.history.present.openings.length'),1);
    // A square needs one width and one depth even though their text matches.
    // Neither the opposite Walls nor the Floor should repeat those values.
    await button('Show Dimensions');
    const squareDimensions = await page.getByTestId('home-plan').evaluate(plan => {
      const visible = Array.from(plan.querySelectorAll('[data-plan-geometry] text'))
        .filter(label => getComputedStyle(label).visibility === 'visible');
      return {
        spans: visible.map(label => label.dataset.planSpan).filter(Boolean).sort(),
        summaries: visible.filter(label => label.hasAttribute('data-floor-spans')).length,
      };
    });
    assert.deepEqual(squareDimensions.spans, [
      'x:0:3048',
      'z:0:3048',
    ]);
    assert.equal(squareDimensions.summaries, 0, 'The Floor must not repeat both visible spans.');
    await button('Hide Dimensions');
    await evaluate(`window.__roomBefore=window.__projectDraft.history.present;window.__projectCanvas=document.querySelector('[data-testid="existing-scene"] canvas');window.__model=window.__projectScene.getObjectByName('existing-model');window.__wall=window.__projectScene.getObjectByName(window.__roomBefore.walls[0].id);window.__setProjectMode('3d')`);await delay(200);
    assert(await evaluate(`window.__projectCanvas===document.querySelector('[data-testid="existing-scene"] canvas')&&window.__model===window.__projectScene.getObjectByName('existing-model')&&window.__wall===window.__projectScene.getObjectByName(window.__roomBefore.walls[0].id)`),'Mode switching retains the Canvas, Model and generated wall owners');
    assert(await evaluate(`window.__wall.userData.sceneObjectId==='project:15:architecture:'+window.__roomBefore.walls[0].id&&Math.abs(window.__wall.parent.parent.scale.x-1/.3048)<1e-6`),'Stable entity identity and Project Scene scale');
    for(const mode of ['2d','combined','design']){await evaluate(`window.__setProjectMode(${JSON.stringify(mode)})`);await delay(120);assert(await evaluate(`window.__projectCanvas===document.querySelector('[data-testid="existing-scene"] canvas')`));}await button('Save ThreeD Project');await delay(100);
    assert.equal(await evaluate('window.__projectSaved.config.keep'),'settings');assert.equal(await evaluate('window.__projectSaved.markers.length'),1);assert.equal(await evaluate('window.__projectSaved.markers[0].data.filePath'),'saved.glb');
    assert.match(await evaluate(`document.querySelector('[data-testid="design-save-status"]').textContent`),/No unsaved/);
    await evaluate('window.__reopenProject()');await delay(150);assert.deepEqual(await counts(),[4,1,4]);assert.equal(await evaluate('window.__projectDraft.history.present.openings.length'),1);
    await button('Select');await click(projectDoorPoint.x,projectDoorPoint.y);assert.match(await evaluate('document.querySelector("aside").textContent'),/Selected Door/);
    const nameEdit = async name => {
      const field = page.getByRole('textbox', { name: 'Design name', exact: true });
      await field.fill(name, { timeout: 3000 });
      await field.press('Enter');
      assert.equal(await evaluate('window.__projectDraft.history.present.name'), name);
    };
    await nameEdit('Captured Project edit');await evaluate("window.__projectSaveMode='pending'");await button('Save ThreeD Project');assert(await evaluate(`document.querySelector('[aria-label="Save ThreeD Project"]').disabled`),'Pending Project Save disables its sole toolbar control.');await nameEdit('Newer Project edit');
    await evaluate("window.__finishProjectSave();window.__projectSaveMode='normal'");await delay(120);
    assert.match(await evaluate(`document.querySelector('[data-testid="design-save-status"]').textContent`),/Unsaved Project/);assert.equal(await evaluate('window.__projectSaved.config.threeDArchitecture.document.name'),'Captured Project edit');
    await evaluate("window.__projectSaveMode='fail'");await button('Save ThreeD Project');await delay(120);assert.match(await evaluate('document.querySelector("[data-testid=design-status-section] [role=alert]").textContent'),/Mock Project Save failure/);
    assert.equal(await evaluate('window.__projectDraft.history.present.name'),'Newer Project edit');
    const bottomPoint=await evaluate(`(()=>{const r=document.querySelector('[aria-label="Resize bottom Design workspace"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    const originalHeight=(await splitRect()).height;
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...bottomPoint,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:bottomPoint.x,y:bottomPoint.y-90,button:'left',buttons:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:bottomPoint.x,y:bottomPoint.y-90,button:'left',clickCount:1});await delay(180);
    assert((await splitRect()).height>originalHeight+65,'Raising the divider grows the bottom Plan and resizes the Scene above.');assert(await layoutCheck());
    assert(await evaluate(`(()=>{const r=document.querySelector('[data-testid="existing-scene"] canvas').getBoundingClientRect();return Math.abs(window.__projectCamera.aspect-r.width/r.height)<.01})()`));
    // Select a wall through the real Project 3D geometry click handler.
    const scenePick=await evaluate(`(()=>{const wall=window.__projectScene.getObjectByName(window.__projectDraft.history.present.walls[0].id);wall.geometry.computeBoundingBox();const p=wall.geometry.boundingBox.getCenter(wall.position.clone()).applyMatrix4(wall.matrixWorld).project(window.__projectCamera),r=document.querySelector('[data-testid="existing-scene"] canvas').getBoundingClientRect();return {x:r.x+(p.x+1)*r.width/2,y:r.y+(1-p.y)*r.height/2}})()`);
    await click(scenePick.x,scenePick.y);
    assert.match(await evaluate('document.querySelector("[data-testid=design-selected-properties]").textContent'),/Selected Wall/,'3D picking exposes the selected wall properties.');
    const editNumber=async(label,value)=>{await evaluate(`(()=>{const input=document.querySelector('input[aria-label="'+${JSON.stringify(label)}+'"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(String(value))});input.dispatchEvent(new Event('input',{bubbles:true}));})()`);await delay(90)};
    await evaluate('window.__selectedWall=window.__projectDraft.selected;window.__heightBefore=window.__projectDraft.history.present.walls.find(w=>w.id===window.__selectedWall).height');
    await editNumber('Height (in)',120);
    assert.equal(await evaluate('window.__projectDraft.history.present.walls.find(w=>w.id===window.__selectedWall).height'),3.048);
    assert(await evaluate(`(()=>{const wall=window.__projectScene.getObjectByName(window.__selectedWall);wall.geometry.computeBoundingBox();return Math.abs(wall.geometry.boundingBox.max.y-3.048)<.001&&!!document.querySelector('[data-entity="'+window.__selectedWall+'"]')})()`),'Numeric property edits update the shared 2D entity and actual 3D geometry.');
    assert.match(await evaluate('document.querySelector("[data-testid=design-save-status]").textContent'),/Unsaved|edits retained/);
    await evaluate(`document.querySelector('[aria-label="Height (in)"]').focus()`);
    const historyBeforeInput=await evaluate('window.__projectDraft.history.past.length');
    for(const key of ['Delete','Backspace','Escape']){await send('Input.dispatchKeyEvent',{type:'keyDown',key,code:key});await send('Input.dispatchKeyEvent',{type:'keyUp',key,code:key});}
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'z',code:'KeyZ',modifiers:2});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'z',code:'KeyZ',modifiers:2});
    assert.equal(await evaluate('window.__projectDraft.history.past.length'),historyBeforeInput,'Property inputs retain their native editing shortcuts.');
    assert.equal(await evaluate('window.__projectDraft.history.present.walls.length'),4);
    await evaluate('document.activeElement.blur()');await button('Undo');assert.equal(await evaluate('window.__projectDraft.history.present.walls.find(w=>w.id===window.__selectedWall).height'),await evaluate('window.__heightBefore'));await button('Redo');
    // Ruler samples expose their world positions; the same SVG transformation paints geometry and grid.
    const rulerCheck=()=>evaluate(`(()=>{const svg=document.querySelector('[data-testid="home-plan"]'),g=[...svg.children].find(e=>e.hasAttribute('transform')),matrix=g.transform.baseVal.consolidate().matrix;return [...svg.querySelectorAll('[data-world]')].every(t=>Math.abs(Number(t.dataset.pixel)-(t.dataset.axis==='x'?matrix.e:matrix.f)-Number(t.dataset.world)*matrix.a)<.001)})()`);
    assert(await rulerCheck());await click(scenePick.x,scenePick.y);await button('Zoom to Selection');assert(await rulerCheck());await button('Fit Plan');assert(await rulerCheck());
    const zoomPointer=await evaluate(`(()=>{const svg=document.querySelector('[data-testid="home-plan"]'),r=svg.getBoundingClientRect(),g=[...svg.children].find(e=>e.hasAttribute('transform')),m=g.transform.baseVal.consolidate().matrix;const x=Math.round(r.x+r.width*.6),y=Math.round(r.y+r.height*.6);return {x,y,localX:x-r.x,localY:y-r.y,worldX:(x-r.x-m.e)/m.a,worldZ:(y-r.y-m.f)/m.a}})()`);
    await send('Input.dispatchMouseEvent',{type:'mouseWheel',x:zoomPointer.x,y:zoomPointer.y,deltaX:0,deltaY:-200});await delay(120);
    assert(await evaluate(`(()=>{const svg=document.querySelector('[data-testid="home-plan"]'),g=[...svg.children].find(e=>e.hasAttribute('transform')),m=g.transform.baseVal.consolidate().matrix;return Math.abs((${zoomPointer.localX}-m.e)/m.a-${zoomPointer.worldX})<1e-6&&Math.abs((${zoomPointer.localY}-m.f)/m.a-${zoomPointer.worldZ})<1e-6})()`),'Native wheel zoom preserves the world point beneath the cursor.');
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:zoomPointer.x,y:zoomPointer.y,button:'left',clickCount:1,modifiers:1});await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:zoomPointer.x+30,y:zoomPointer.y+20,button:'left',buttons:1,modifiers:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:zoomPointer.x+30,y:zoomPointer.y+20,button:'left',clickCount:1,modifiers:1});await delay(100);assert(await rulerCheck());
    const panOutside=await evaluate(`(()=>{const r=document.querySelector('[data-testid="home-plan"]').getBoundingClientRect();return {x:Math.round(r.x+r.width*.7),y:Math.round(r.y+r.height*.7),outX:Math.round(r.right+40),outY:Math.round(r.bottom+20)}})()`);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:panOutside.x,y:panOutside.y,button:'left',clickCount:1,modifiers:1});await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:panOutside.outX,y:panOutside.outY,button:'left',buttons:1,modifiers:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:panOutside.outX,y:panOutside.outY,button:'left',clickCount:1,modifiers:1});await delay(90);
    const releasedTransform=await evaluate(`[...document.querySelector('[data-testid="home-plan"]').children].find(e=>e.hasAttribute('transform')).getAttribute('transform')`);
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:panOutside.x,y:panOutside.y});await delay(60);
    assert.equal(await evaluate(`[...document.querySelector('[data-testid="home-plan"]').children].find(e=>e.hasAttribute('transform')).getAttribute('transform')`),releasedTransform,'Releasing a captured pan outside the SVG cleans up the gesture.');assert(await rulerCheck());
    await button('Fit Plan');await button('Wall');
    const drawPoint=await evaluate(`(()=>{const r=document.querySelector('[data-testid="home-plan"]').getBoundingClientRect();return {x:Math.round(r.x+r.width*.6),y:Math.round(r.y+r.height*.3)}})()`);
    await click(drawPoint.x,drawPoint.y);await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:drawPoint.x+70,y:drawPoint.y+20,modifiers:8});await delay(80);
    assert(await evaluate(`(()=>{const d=window.__projectPreview,w=d?.walls.at(-1);if(!w)return false;const a=d.nodes.find(n=>n.id===w.start),b=d.nodes.find(n=>n.id===w.end);return a.x===b.x||a.z===b.z})()`),'Shift drawing constrains the wall to a Project axis.');
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});await delay(80);assert.equal(await evaluate('window.__projectPreview'),null);assert.equal(await evaluate('window.__projectDraft.history.present.walls.length'),4);await button('Select');
    await send('Emulation.setDeviceMetricsOverride',{width:1800,height:1100,deviceScaleFactor:2,mobile:false});await delay(120);assert(await rulerCheck());
    console.log('Passed: bottom height resizing/camera aspect, actual Project 3D selection, Imperial property/geometry/history/dirty updates, input keyboard isolation, selection framing, pointer-centered zoom, Alt pan and rulers at DPR 2.');
    console.log('Passed: native Project room/floor/door drawing alongside existing Model, Scene-unit scale/stable IDs, retained Canvas/owners on mode switching, mocked Project Save/reopen/editability and pending/failing Save retention.');
    await page.setViewportSize({
      width: 375,
      height: 812,
    });
    const phoneTools = page.getByTestId('design-canvas-tools');
    const showDimensions = phoneTools.getByRole('button', { name: 'Show Dimensions', exact: true });
    await phoneTools.getByRole('button', { name: 'Fit Plan', exact: true }).click();
    await showDimensions.click();
    await page.waitForFunction(() => Array.from(document.querySelectorAll('[data-measurement], [data-plan-span]'))
      .some(node => getComputedStyle(node).visibility === 'visible'), undefined, { timeout: 4000 });
    const visibleLabels = await page.getByTestId('home-plan').evaluate(plan => {
      const bounds = plan.getBoundingClientRect();
      const obstacles = Array.from(plan.closest('section').querySelectorAll('[data-testid="design-canvas-tools"], [aria-label="Design levels"]'),
        node => node.getBoundingClientRect());
      const labels = [];
      const spans = new Set();
      for (const text of plan.querySelectorAll('[data-plan-geometry] text')) {
        if (getComputedStyle(text).visibility === 'hidden') continue;
        const r = text.getBoundingClientRect();
        if (r.left < bounds.left + 28 || r.top < bounds.top + 28 || r.right > bounds.right || r.bottom > bounds.bottom ||
            obstacles.some(box => r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom)) {
          throw Error('Clipped or overlapping plan label: ' + text.textContent);
        }
        const span = text.dataset.planSpan;
        if (span && spans.has(span)) throw Error('Repeated visible dimension: ' + span);
        if (span) spans.add(span);
        obstacles.push(r);
        labels.push(text.textContent);
      }
      return labels;
    });
    assert(visibleLabels.length > 0, 'The phone drawing must retain readable dimensions.');
    await phoneTools.getByRole('button', { name: 'Hide Dimensions', exact: true }).click();
    await button('Select');
    const phonePlan = page.getByTestId('home-plan');
    const originalPlanHeight = await phonePlan.evaluate(plan => plan.clientHeight);
    await button('Floor');
    await page.getByTestId('home-floor-draft').waitFor();
    assert.equal(await phonePlan.evaluate(plan => plan.clientHeight), originalPlanHeight, 'Floor controls must leave the same drawing height on phones.');
    await button('Select');
    await phoneTools.getByRole('button', { name: 'Undo', exact: true }).scrollIntoViewIfNeeded();
    assert(await phoneTools.evaluate(toolbar => {
      const drawing = toolbar.querySelector('nav');
      const navigation = toolbar.querySelector('[aria-label="Design plan navigation"]');
      const end = Math.max(...Array.from(drawing.querySelectorAll('button'), button => button.getBoundingClientRect().right));
      return end <= navigation.getBoundingClientRect().left && toolbar.scrollWidth > toolbar.clientWidth;
    }), 'The phone toolbar must scroll without plan navigation covering Undo or Redo.');
    await send('Emulation.setDeviceMetricsOverride',{width:800,height:650,deviceScaleFactor:1,mobile:false});await delay(200);
    assert(await evaluate(`(()=>{const plan=document.querySelector('[data-testid="home-plan"]').getBoundingClientRect(),toolbar=document.querySelector('.threed-project-toolbar').getBoundingClientRect(),split=document.querySelector('[data-testid="design-scene-split"]').getBoundingClientRect();return plan.width>150&&plan.height>150&&Math.abs(split.top-toolbar.bottom)<2})()`),'Narrow layout follows the actual wrapped toolbar and retains a usable drawing surface.');
    assert(await evaluate(`(()=>{const scene=document.querySelector('[data-testid="design-scene-column"]').getBoundingClientRect(),plan=document.querySelector('.threed-design-plan-column').getBoundingClientRect(),assets=document.querySelector('#project-assets-panel').getBoundingClientRect(),properties=document.querySelector('[data-testid="design-properties-panel"]').getBoundingClientRect();return plan.top>=scene.bottom-1&&assets.top>=plan.bottom-1&&properties.top>=assets.bottom-1&&Math.abs(assets.width-properties.width)<1})()`),'Narrow layout puts both canvases before Assets and Properties.');
    assert(await evaluate(`(()=>{const c=document.querySelector('[data-testid="design-controls"]');return c.scrollWidth<=c.clientWidth+1})()`),'Responsive sidebar controls must not require horizontal scrolling.');
    assert(await evaluate(`window.__projectCanvas===document.querySelector('[data-testid="existing-scene"] canvas')&&window.__projectDraft.history.present.walls.length===4`));
    await send('Emulation.setDeviceMetricsOverride',{width:1800,height:1100,deviceScaleFactor:1,mobile:false});await delay(120);
    console.log('Passed: mockup-aligned Assets/Properties and Scene/Plan columns, actual docked Assets close/reopen and retained Simulations, canvas tools/Project actions, no redundant Plan header, transparent theme wrappers, complete bottom Design workspace, native height divider/keyboard resizing, SVG bounds and camera aspect, toolbar CSS parity/availability, keyboard-focus tooltip and bounded responsive properties.');
    await evaluate(`window.__projectSaveMode='ok';window.__workspaceBeforeSave=JSON.stringify(window.__projectDraft.workspace)`);await button('Save ThreeD Project');await delay(100);await evaluate('window.__reopenProject()');await delay(150);
    assert.equal(await evaluate('JSON.stringify(window.__projectDraft.workspace)'),await evaluate('window.__workspaceBeforeSave'),'Mock reopen restores Plan transform, selected entity, split and section preferences.');
    assert.match(await evaluate('document.querySelector("[data-testid=design-save-status]").textContent'),/No unsaved/);
    console.log('Passed: native mocked reopen restores saved Design workspace preferences cleanly.');
    assert.deepEqual(exceptions,[]);
    await delay(500);const capture=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(temporary,'home-design.png'),Buffer.from(capture.data,'base64'));
    console.log('Passed: native wall/floor drawing, Finish/Enter/closure completion into Select, completed floor retention/Undo, endpoint reuse, live shared-corner drag, numeric height, single-step Undo/Redo, cancellation, JSON export/import/rejection, deletion, isolated wheel zoom, retained Canvas Fit/shared 3D picking and real App CSS viewport fill/resize/short-height scrolling.');
    console.log('Standalone capture: '+path.join(temporary,'home-design.png'));
    console.log('Passed: Door/Window hover/place/properties, invalid-height guidance, captured opening drag/Undo, host deletion cascade/Undo and editable v1/v2 JSON import/export.');
  }finally{await edge.close();}
}
const deadline=setTimeout(()=>{console.error('Browser acceptance timed out.');process.exit(1);},150000);
main().then(()=>clearTimeout(deadline)).catch(error=>{clearTimeout(deadline);console.error(error);process.exitCode=1;});
