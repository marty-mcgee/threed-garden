// Optional native React/CSS layout check. Local file only: no HTTP server.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '../../..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'threed-mobile-panels-'));
const browser = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let child;

async function main() {
  assert(browser, 'Installed Edge is required');
  const source = `import React from 'react';import{createRoot}from'react-dom/client';import{createPortal}from'react-dom';
import{DesignEditor}from'./src/components/threed/design/DesignEditor';import{DesignWorkspace}from'./src/components/threed/design/DesignWorkspace';
import{ProjectHeaderMenu}from'./src/components/map/header/ProjectHeaderMenu';import{ProjectSceneToolbar}from'./src/components/map/header/ProjectSceneToolbar';
import{ProjectMediaViewer}from'./src/components/map/panels/ProjectMediaViewer';
import{ProjectMultimediaOverlay}from'./src/components/map/panels/ProjectMultimediaOverlay';
import{ProjectSelectorDialog}from'./src/components/map/panels/ProjectSelectorDialog';
import{bindSceneContextPointer,pickSceneContextTarget,SceneContextMenu}from'./src/components/map/panels/SceneContextMenu';
import{BoxGeometry,Group,Mesh,MeshBasicMaterial,PerspectiveCamera,Raycaster,Scene as ThreeScene,Vector2}from'three';
import{OrbitControls}from'three-stdlib';
import{projectArchitectureDraft,reconcileArchitectureSelection}from'./src/libraries/services/threed/design/project-architecture';import{validateDesign,newDesign}from'./src/libraries/services/threed/design/document';
const doc=validateDesign({...newDesign(),version:10,nodes:[{id:'a',x:1,z:1},{id:'b',x:5,z:1}],walls:[{id:'wall',levelId:'ground',start:'a',end:'b',height:2.4,thickness:.15,elevation:0}],
 openings:[{id:'door',wallId:'wall',kind:'door',offset:.5,width:.9,height:2,sill:0,operation:'inward',isOpen:false}]});
window.__mounts=0;function Scene(){const[token]=React.useState(()=>++window.__mounts);return <div data-testid="scene">Scene {token}</div>}
function ProjectChooserFixture(){
 const [open,setOpen]=React.useState(false);
 const [menuOpen,setMenuOpen]=React.useState(false);
 const [multimediaOpen,setMultimediaOpen]=React.useState(true);
 const [viewerOpen,setViewerOpen]=React.useState(true);
 return <main data-testid="project-scene-workspace" className="relative h-dvh backdrop-blur-sm">
  <div className="threed-project-toolbar relative z-50">
   <ProjectHeaderMenu selectedProjectId="15" projectName="Current Project" isOpen={menuOpen} environments={[]}
    onTrigger={()=>setMenuOpen(value=>!value)} onDismiss={()=>setMenuOpen(false)}
    onChooseProject={()=>{setMenuOpen(false);setOpen(true)}}/>
  </div>
  <ProjectSelectorDialog open={open} onOpenChange={setOpen} onSelect={()=>{}} onCreateNew={()=>{}}/>
  <ProjectMultimediaOverlay projectId="15" open={multimediaOpen} onClose={()=>setMultimediaOpen(false)}/>
  {viewerOpen&&<ProjectMediaViewer presented kind="image" name="Floor plan" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10'%3E%3C/svg%3E"
   initialView={{left:30,top:52,width:960,height:420,zoom:225}} onClose={()=>setViewerOpen(false)}/>}
 </main>;
}
function Fixture(){const[draft,setDraft]=React.useState(()=>projectArchitectureDraft({version:1,document:doc})),[host,setHost]=React.useState(null),[assets,setAssets]=React.useState(false),[readOnly,setReadOnly]=React.useState(false),[containerWidth,setContainerWidth]=React.useState(null),[designActive,setDesignActive]=React.useState(true),[headerOpen,setHeaderOpen]=React.useState(false),[addOpen,setAddOpen]=React.useState(false),[toolsOpen,setToolsOpen]=React.useState(false);
const [detailsHost,setDetailsHost]=React.useState(null),[detailsId,setDetailsId]=React.useState(null);
const openDetails=id=>{setDraft(current=>({...current,selected:id}));setDetailsId(id)};
window.__openDesignDetails=openDetails;
window.__loadStairFixture=()=>setDraft(current=>{
 const document=current.history.present;
 const stairs={id:'stairs',anchor:'stair-start',levelId:'ground',direction:0,startY:0,endY:.75,stepLength:.28,stepHeight:.2,width:1.2};
 return projectArchitectureDraft({version:1,document:validateDesign({...document,nodes:[...document.nodes,{id:stairs.anchor,x:2,z:2}],stairs:[stairs]})});
});
window.__loadLevelFixture=()=>setDraft(()=>projectArchitectureDraft({
 version:1,
 document:validateDesign({
  ...doc,
  levels:[...doc.levels,{id:'upper',name:'Upper',elevation:3}],
  nodes:[...doc.nodes,{id:'upper-a',x:4,z:4},{id:'upper-b',x:8,z:4}],
  walls:[...doc.walls,{id:'upper-wall',levelId:'upper',start:'upper-a',end:'upper-b',height:2.4,thickness:.15,elevation:0}],
 }),
}));
window.__loadGroupFixture=()=>setDraft(current=>{
 const groups=[{id:'5107caec-ea40-4de1-8ed1-49adcc778fb6',name:'Fixture Group',entityIds:['wall','door'],markerIds:[]}];
 return {...current,groups,savedGroups:JSON.stringify(groups)};
});
window.__designActive=setDesignActive;window.__draft=draft;window.__readOnly=setReadOnly;window.__containerWidth=setContainerWidth;window.__selectWall=()=>setDraft(d=>({...d,selected:'wall'}));
const change=React.useCallback(update=>setDraft(d=>reconcileArchitectureSelection(update(d))),[]),visibility=React.useCallback(()=>{},[]),preview=React.useCallback(()=>{},[]);
return <main data-testid="project-scene-workspace" style={containerWidth?{width:containerWidth}:undefined} className="relative h-dvh overflow-hidden"><div className="threed-project-toolbar flex max-w-full flex-wrap items-center gap-1"><ProjectHeaderMenu selectedProjectId="15" projectName="A Project with a very long descriptive name that must never force the viewport wider" isOpen={headerOpen} onTrigger={()=>setHeaderOpen(v=>!v)} onDismiss={()=>setHeaderOpen(false)} environments={[]}/><button className="min-h-11 px-3" id="assets-toggle" onClick={()=>setAssets(v=>!v)}>Assets</button><ProjectSceneToolbar selectedProjectId="15" canEditProject={true} viewMode="design" presentationComplete={true} hasThreeDModule={true} projectAssetCount={1} sceneAddMenuOpen={addOpen} onToggleSceneAddMenu={()=>setAddOpen(v=>!v)} setupMenuOpen={toolsOpen} onSetupMenuOpenChange={setToolsOpen} onViewModeChange={()=>{}} onToggleWeather={()=>{}} onToggleMultimedia={()=>{}}/></div>
<section id="project-weather-overlay" className="pointer-events-none absolute right-2 top-[38px] h-96 w-80 max-w-[calc(100%-1rem)] overflow-hidden">Fixture overlay</section>
{host&&createPortal(assets?<div data-testid="assets" className="threed-workspace-panel threed-scene-sidebar-size h-full border p-2"><button id="assets-close" onClick={()=>setAssets(false)}>Close Assets</button><input aria-label="Asset search"/></div>:null,host)}
<div ref={setDetailsHost}/>
<DesignWorkspace active={designActive} assetsHostRef={setHost} split={45} onSplitChange={()=>{}} editor={<DesignEditor active={designActive} canSave={!readOnly}
 detailsCard={detailsHost&&detailsId===draft.selected&&detailsId?{host:detailsHost,leftOffsetRem:assets?18:0,onClose:()=>setDetailsId(null)}:undefined}
 scene={{projectId:15,projectName:'Fixture',draft,onChange:change,onOpenDetailsCard:openDetails,onSave:async()=>{window.__savedDesign=draft.history.present},saving:false,onPreview:preview,onVisibility:visibility}}/>}><Scene/></DesignWorkspace></main>}
window.fetch=async url=>{
 if(url==='/api/map/projects')return Response.json({projects:[{id:15,name:'Fixture Project'}]});
 throw Error('Unexpected fixture request: '+url);
};
const root=createRoot(document.getElementById('root'));
function SceneMenuFixture(){
 const canvasRef=React.useRef(null), enabled=React.useRef(true);
 const [request,setRequest]=React.useState(null);
 React.useEffect(()=>{
  const canvas=canvasRef.current, scene=new ThreeScene(), camera=new PerspectiveCamera(45,2,.1,100);
  const controls=new OrbitControls(camera,canvas);
  camera.position.set(0,0,6);controls.update();camera.updateMatrixWorld();
  const geometry=new BoxGeometry(1,1,1), material=new MeshBasicMaterial();
  const add=(userData,z,entityId)=>{
    const group=new Group();group.userData=userData;group.position.z=z;
    const mesh=new Mesh(geometry,material);if(entityId)mesh.userData.designEntityId=entityId;
    group.add(mesh);scene.add(group);return group;
  };
  add({sceneContextArchitecture:true},-2,'wall');
  const rear=add({sceneContextMarkerId:'rear'},-1);
  const front=add({sceneContextMarkerId:'front'},0);
  scene.updateMatrixWorld(true);
  window.__hideFront=()=>{front.visible=false};
  window.__hideRear=()=>{rear.visible=false};
  window.__blockSceneMenu=()=>{enabled.current=false};
  window.__panTarget=()=>controls.target.toArray().join(',');
  const stop=bindSceneContextPointer(canvas,()=>enabled.current,(x,y,keyboard)=>{
   const {left,top,width,height}=canvas.getBoundingClientRect();
   const pointer=new Vector2(2*(x-left)/width-1,1-2*(y-top)/height);
   const target=keyboard?{kind:'marker',id:'selected'}:pickSceneContextTarget(scene,camera,pointer,new Raycaster());
   setRequest({x,y,target,restoreFocus:()=>canvas.focus()});
  });
  return()=>{stop();controls.dispose();geometry.dispose();material.dispose()};
 },[]);
 return <div className="relative">
  <canvas ref={canvasRef} id="scene-menu-canvas" width="800" height="400" />
  <aside id="scene-menu-blocker" className="absolute left-[300px] top-1 z-50 h-20 w-40">Overlay</aside>
  {request&&<SceneContextMenu request={request} label={request.target?.id??'3D Scene'} onClose={()=>setRequest(null)}
    actions={[{label:request.target?'Focus':'Scene Setup',icon:()=>null,run:()=>{window.__sceneAction=request.target?.id??'setup'}}]}/>}
 </div>;
}
window.__showSceneMenuFixture=()=>root.render(<SceneMenuFixture/>);
window.__showWorkspaceFixture=()=>root.render(<Fixture/>);
root.render(<ProjectChooserFixture/>);`;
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
        build.onLoad({ filter: /src[\\/]components[\\/]threed[\\/]design[\\/].*\.tsx$/ }, async args => ({ contents: (await require('next/dist/compiled/babel/core').transformAsync(fs.readFileSync(args.path, 'utf8'), { filename: args.path, configFile: false, babelrc: false, parserOpts: { plugins: ['typescript', 'jsx'] }, plugins: [['babel-plugin-react-compiler', {}]] })).code, loader: 'tsx' }));
        build.onResolve({ filter: /^next\/dynamic$/ }, args => ({ path: args.path, namespace: 'mock' }));
        build.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({ contents: 'export default()=>()=>null;', loader: 'js' }));
        build.onResolve({ filter: /^next\/link$/ }, args => ({ path: args.path, namespace: 'mock-link' }));
        build.onLoad({ filter: /.*/, namespace: 'mock-link' }, () => ({ resolveDir: root, contents: 'import React from "react";export default p=>React.createElement("a",p,p.children);', loader: 'js' }));
        build.onResolve({ filter: /^next-auth\/react$/ }, () => ({ path: 'session', namespace: 'mock-session' }));
        build.onLoad({ filter: /.*/, namespace: 'mock-session' }, () => ({ contents: 'export function useSession(){return {status:"loading"}}' }));
      },
    }],
    logLevel: 'silent',
  })).outputFiles[0].text;
  const cssPath = path.join(root, 'src/app/globals.css');
  const css = (await require('postcss')([require('@tailwindcss/postcss')({ base: root })]).process(fs.readFileSync(cssPath, 'utf8'), { from: cssPath })).css;
  const fixture = path.join(temp, 'fixture.html');
  fs.writeFileSync(fixture, `<html class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src data:;font-src data:"><style>${css}</style></head><body><div id="root"></div><script>window.onerror=(message)=>window.__error=String(message);${bundle.replace(/<\/script/gi, '<\\/script')}</script></body></html>`);
  child = spawn(browser, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND', `--user-data-dir=${path.join(temp, 'profile')}`, '--remote-debugging-pipe'], { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  let next = 0, buffer = '';
  const pending = new Map();
  child.on('error', error => { for (const task of pending.values()) task.reject(error); pending.clear(); });
  child.on('exit', code => { for (const task of pending.values()) task.reject(Error('Browser exited: ' + code)); pending.clear(); });
  child.stdio[4].on('data', chunk => {
    buffer += chunk.toString(); let end;
    while ((end = buffer.indexOf('\0')) >= 0) {
      const message = JSON.parse(buffer.slice(0, end)); buffer = buffer.slice(end + 1);
      const task = pending.get(message.id);
      if (task) { pending.delete(message.id); message.error ? task.reject(Error(JSON.stringify(message.error))) : task.resolve(message.result); }
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const id = ++next; pending.set(id, { resolve, reject }); child.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0'); });
  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params = {}) => send(method, params, sessionId);
    const evaluate = async expression => { const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); assert(!r.exceptionDetails, JSON.stringify(r.exceptionDetails)); return r.result.value; };
    await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 844, deviceScaleFactor: 1, mobile: false });
    await call('Page.navigate', { url: pathToFileURL(fixture).href });
    const viewer = "document.querySelector('button[aria-label=\"Close Media viewer\"]')?.closest('section')";
    for (let i = 0; i < 80 && !await evaluate(`!!${viewer}`); i++) await delay(100);
    const viewerPoint = 'document.elementFromPoint(330, 125)';
    const multimedia = "document.getElementById('project-multimedia-overlay')";
    const multimediaPoint = 'document.elementFromPoint(innerWidth - 32, 55)';
    assert(await evaluate(`(window.__viewer=${viewer})?.contains(${viewerPoint})`), 'The open Media viewer owns the backdrop test point before opening Choose Project');
    assert(await evaluate(`(window.__multimedia=${multimedia})?.contains(${multimediaPoint})`), 'The open Project Multimedia panel owns its backdrop test point before opening Choose Project');
    const clickProjectMenuButton = async label => {
      const point = await evaluate(`(()=>{
        const button=[...document.querySelectorAll('button')].find(item=>item.textContent.trim()===${JSON.stringify(label)});
        const bounds=button.getBoundingClientRect(), x=bounds.x+bounds.width/2, y=bounds.y+bounds.height/2;
        const media=window.__viewer.getBoundingClientRect();
        return {x,y,hit:button.contains(document.elementFromPoint(x,y)),overlapsViewer:x>media.left&&x<media.right&&y>media.top&&y<media.bottom};
      })()`);
      if (label === 'Choose Project') assert(point.overlapsViewer, 'The Media viewer overlaps the Choose Project row in this fixture');
      assert(point.hit, `A pointer click reaches the ${label} button`);
      await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 });
      await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 });
    };
    await clickProjectMenuButton('Current Project');
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab' });
    assert(await evaluate("!!document.activeElement.closest('[popover=manual]')"), 'Tab from the Project button enters the open menu');
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    assert(await evaluate("!document.querySelector('[popover=manual]')&&document.activeElement.textContent.trim()==='Current Project'"), 'Escape closes the menu and returns focus to the Project button');
    await clickProjectMenuButton('Current Project');
    await clickProjectMenuButton('Choose Project');
    const dialog = "document.querySelector('[data-slot=dialog-content]')";
    for (let i = 0; i < 40 && !await evaluate(`Boolean(${dialog}?.textContent.includes('Fixture Project'))`); i++) await delay(50);
    await delay(250);
    assert(await evaluate(`(()=>{
      const input=${dialog}.querySelector('input');
      const {x,y,width,height}=input.getBoundingClientRect();
      return input===document.elementFromPoint(x+width/2,y+height/2);
    })()`), 'Choose Project search is physically reachable in front of the open Media viewer');
    assert(await evaluate(`${viewerPoint}?.dataset.slot==='dialog-overlay'`), 'Choose Project backdrop covers the open Media viewer');
    assert(await evaluate(`${multimediaPoint}?.dataset.slot==='dialog-overlay'`), 'Choose Project backdrop covers the Project Multimedia panel');
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    for (let i = 0; i < 40 && await evaluate(`!!${dialog}`); i++) await delay(50);
    assert(await evaluate(`!(${dialog})&&window.__viewer===${viewer}&&window.__viewer.contains(${viewerPoint})`), 'Escape dismisses Choose Project and exposes the same Media viewer');
    assert(await evaluate(`window.__multimedia===${multimedia}&&window.__multimedia.contains(${multimediaPoint})`), 'Escape exposes the same Project Multimedia panel');
    console.log('PASS Project menu opens Choose Project above both Multimedia overlays. Escape reveals both.');
    await evaluate('window.__showWorkspaceFixture()');
    for (let i = 0; i < 80 && !await evaluate('!!window.__draft'); i++) await delay(100);
    assert(await evaluate('!!window.__draft'), 'Actual editor mounts: '+await evaluate('window.__error')); await delay(150);
    await evaluate(`window.__plan=document.querySelector('[data-testid="home-plan"]');window.__scene=document.querySelector('[data-testid="scene"]');void 0;`);
    const designToolbar = 'document.querySelector(\'[data-testid="design-canvas-tools"]\')';
    const designButton = label => `${designToolbar}.querySelector(${JSON.stringify(`button[aria-label="${label}"]`)})`;
    const toolbarLayout = () => evaluate(`(()=>{
      const toolbar=${designToolbar};
      return {
        width:toolbar.getBoundingClientRect().width,
        scrollWidth:toolbar.scrollWidth,
        controls:[...toolbar.querySelectorAll('button,select')].map(control=>{
          const label=control.getAttribute('aria-label');
          return label==='Duplicate Wall'?'Duplicate Selection':label;
        }),
      };
    })()`);
    const idleToolbar = await toolbarLayout();
    assert(await evaluate(`${designButton('Duplicate Selection')}.disabled && ${designButton('Move to Level')}.disabled && ${designButton('Ungroup')}.disabled`), 'Selection commands stay visible and disabled with nothing selected.');
    await evaluate('window.__selectWall()');
    await delay(80);
    assert.deepEqual(await toolbarLayout(), idleToolbar, 'Selecting a Wall keeps toolbar width, button count and order.');
    assert(await evaluate(`!${designButton('Duplicate Wall')}.disabled && !${designButton('Move to Level')}.disabled && !${designButton('Connect Wall Endpoints')}.disabled`), 'A selected Wall enables its edit commands.');
    for (const name of ['Wall', 'Floor', 'Roof', 'Select Objects']) {
      await evaluate(`${designButton(name)}.click()`);
      await delay(80);
      assert.equal(await evaluate(`${designButton(name)}.getAttribute('aria-pressed')`), 'true');
      assert.deepEqual(await toolbarLayout(), idleToolbar, `${name} keeps toolbar width, control count and order.`);
    }
    await evaluate(`${designButton('Select')}.click();window.__loadGroupFixture()`);
    const groupPicker = "document.querySelector('[data-testid=design-properties-panel] select[aria-label=\"Select ThreeD Group\"]')";
    for (let i = 0; i < 20 && !await evaluate(`Boolean(${groupPicker})`); i++) await delay(40);
    await evaluate(`(()=>{
      const picker=${groupPicker}, section=picker.closest('details');
      if(section&&!section.open)section.querySelector('summary').click();
    })()`);
    assert(await evaluate(`Boolean(${groupPicker}.getBoundingClientRect().width) && !${designToolbar}.querySelector('select')`), 'The saved ThreeD Group picker is visible in Design Properties.');
    await evaluate(`(()=>{
      const picker=${groupPicker};
      picker.value=[...picker.options].find(option=>option.textContent==='Fixture Group').value;
      picker.dispatchEvent(new Event('change',{bubbles:true}));
    })()`);
    for (let i = 0; i < 20 && !await evaluate(`window.__plan.querySelector('[data-selection-handle="move"]')?.textContent.includes('2 selected')`); i++) await delay(40);
    assert(await evaluate(`${designButton('Select Objects')}.getAttribute('aria-pressed')==='true' && window.__plan.querySelector('[data-selection-handle="move"]')?.textContent.includes('2 selected') && !${designButton('Ungroup')}.disabled`), 'Choosing the Group enters Select Objects and selects both members.');
    assert.deepEqual(await toolbarLayout(), idleToolbar, 'Selecting a saved ThreeD Group leaves the toolbar layout stable.');
    await evaluate(`${designButton('Select')}.click()`);
    await delay(80);
    console.log('PASS Design toolbar keeps its width, control count and order across tools and selections. Choose a saved ThreeD Group in Design Properties.');
    const wallPoint = await evaluate(`(()=>{
      const rect=window.__plan.querySelector('line[data-entity="wall"]').getBoundingClientRect();
      return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};
    })()`);
    const rightClick = async ({ x, y }) => {
      await call('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', clickCount: 1 });
      await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', clickCount: 1 });
    };
    const designMenu = 'document.querySelector(\'[data-slot="context-menu-content"][aria-label="2D Design Tools"]\')';
    assert(await evaluate(`document.elementFromPoint(${wallPoint.x},${wallPoint.y})?.closest('[data-entity]')?.dataset.entity==='wall'`), 'Right-click coordinates reach the Wall.');
    await rightClick(wallPoint);
    for (let i = 0; i < 20 && !await evaluate(`!!${designMenu}`); i++) await delay(40);
    assert(await evaluate(`${designMenu}?.textContent.includes('Duplicate Wall')`), 'The unselected Wall exposes its action in the real browser menu.');
    assert(await evaluate(`${designMenu}?.textContent.includes('Open DetailsCard')`), 'The unselected Wall exposes Open DetailsCard.');
    const detailsAction = await evaluate(`(()=>{const row=[...${designMenu}.querySelectorAll('[role=menuitem]')].find(item=>item.textContent.trim()==='Open DetailsCard');
      const rect=row.getBoundingClientRect();
      return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};
    })()`);
    await call('Input.dispatchMouseEvent', { type: 'mousePressed', ...detailsAction, button: 'left', clickCount: 1 });
    await call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...detailsAction, button: 'left', clickCount: 1 });
    const wallCard = 'document.querySelector(\'[aria-label="Wall DetailsCard"]\')';
    for (let i = 0; i < 20 && !await evaluate(`!!${wallCard}`); i++) await delay(40);
    assert(await evaluate(`${wallCard}?.contains(document.querySelector('input[aria-label="Height (in)"]')) && document.querySelectorAll('input[aria-label="Height (in)"]').length===1`), 'The same Wall editor moves into DetailsCard.');
    await evaluate(`${wallCard}.querySelector('input[aria-label="Object name"]').focus()`);
    await call('Input.insertText', { text: 'Fixture Wall' });
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter' });
    await delay(100);
    assert.equal(await evaluate('window.__draft.history.present.walls[0].name'), 'Fixture Wall');
    assert.equal(await evaluate('window.__draft.history.past.length'), 1, 'The DetailsCard edit has one Design Undo step.');
    await evaluate(`[...${wallCard}.querySelectorAll('button')].find(button=>button.textContent==='Save Project').click()`);
    assert.equal(await evaluate('window.__savedDesign.walls[0].name'), 'Fixture Wall', 'The card saves through the Project handler.');
    await evaluate(`${wallCard}.querySelector('[aria-label="Close DetailsCard"]').focus()`);
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    await delay(80);
    assert(await evaluate(`!${wallCard} && document.querySelector('input[aria-label="Object name"]').value==='Fixture Wall'`), 'Escape closes the card and the shared sidebar retains the edit.');
    await evaluate('window.__designActive(false);window.__readOnly(true);window.__openDesignDetails("wall")');
    await delay(120);
    assert(await evaluate(`${wallCard} && !${wallCard}.closest('[hidden],[inert]') && ${wallCard}.querySelector('input[aria-label="Object name"]').matches(':disabled') && !${wallCard}.textContent.includes('Save Project')`), 'The read-only DetailsCard stays accessible outside the hidden Design panel.');
    await evaluate(`${wallCard}.querySelector('[aria-label="Close DetailsCard"]').click();window.__readOnly(false);window.__designActive(true)`);
    await delay(100);
    console.log('PASS Design DetailsCard: native menu click, one shared form, Design Undo step, Project Save callback, Escape, and read-only inspection with the Design panel hidden.');
    const blankPoint = await evaluate(`(()=>{
      const rect=window.__plan.getBoundingClientRect();
      return {x:rect.x+rect.width/2,y:rect.y+rect.height*0.7};
    })()`);
    assert(await evaluate(`document.elementFromPoint(${blankPoint.x},${blankPoint.y})?.closest('svg')===window.__plan`), 'Blank coordinates reach the plan.');
    await rightClick(blankPoint);
    for (let i = 0; i < 20 && !await evaluate(`!!${designMenu}`); i++) await delay(40);
    assert(await evaluate(`${designMenu}?.textContent.includes('Show Dimensions') && !${designMenu}?.textContent.includes('Duplicate Wall') && !${designMenu}?.textContent.includes('Open DetailsCard')`), 'Blank space shows view commands with a Wall selected.');
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    for (let i = 0; i < 20 && await evaluate(`!!${designMenu}`); i++) await delay(40);
    assert(!await evaluate(`!!${designMenu}`), 'Escape closes the 2D context menu.');
    console.log('PASS 2D native right-click targets an unselected Wall, shows view commands on blank space, and dismisses with Escape.');
    const doorCard = 'document.querySelector(\'[aria-label="Door DetailsCard"]\')';
    await evaluate('window.__openDesignDetails("door")');
    for (let i = 0; i < 20 && !await evaluate(`!!${doorCard}`); i++) await delay(40);
    const flipHinge = `${doorCard}.querySelector('[aria-label="Flip hinge side"]')`;
    await evaluate(`${flipHinge}.click()`);
    await delay(80);
    const doorState = () => evaluate('(()=>{const d=window.__draft.history.present;const o=d.openings[0];return [d.version,o.operation,o.hingeSide,o.isOpen]})()');
    assert.deepEqual(await doorState(), [14, 'inward', 'end', false]);
    await evaluate(`(()=>{const operation=${doorCard}.querySelector('select:has(option[value="outward"])');operation.value='outward';operation.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await delay(80);
    assert.deepEqual(await doorState(), [14, 'outward', 'end', false]);
    await evaluate(`${flipHinge}.click()`);
    await delay(80);
    assert.deepEqual(await doorState(), [14, 'outward', 'start', false]);
    await evaluate(`${doorCard}.querySelector('[aria-label="Close DetailsCard"]').click();window.__selectWall()`);
    console.log('PASS Door DetailsCard: Flip Side changes only the hinge, and Inwards/Outwards changes only the swing.');
    await evaluate('window.__loadStairFixture()');
    await delay(80);
    const stairBody = await evaluate(`(()=>{
      const bounds=window.__plan.querySelector('[data-stairs="stairs"] rect').getBoundingClientRect();
      return {x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2};
    })()`);
    assert(await evaluate('!window.__plan.querySelector(\'[data-stair-outline-point]\')'));
    await call('Input.dispatchMouseEvent', { type: 'mousePressed', ...stairBody, button: 'left', clickCount: 1 });
    await call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...stairBody, button: 'left', clickCount: 1 });
    await delay(80);
    assert(await evaluate('window.__draft.selected==="stairs" && window.__plan.querySelectorAll(\'circle[data-stair-outline-point]\').length===4'));
    const add = await evaluate(`(()=>{
      const bounds=window.__plan.querySelector('[data-insert][data-stair-outline-point="1"]').getBoundingClientRect();
      return {x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2};
    })()`);
    await call('Input.dispatchMouseEvent', { type: 'mousePressed', ...add, button: 'left', clickCount: 1 });
    await delay(80);
    const target = await evaluate(`(()=>{
      const point=window.__plan.querySelector('circle[data-stair-outline-point="2"]');
      const destination=new DOMPoint(Number(point.getAttribute('cx'))+.1,Number(point.getAttribute('cy'))+.36).matrixTransform(point.getScreenCTM());
      return {x:destination.x,y:destination.y};
    })()`);
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', ...target, button: 'left', buttons: 1 });
    await delay(80);
    await call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...target, button: 'left', clickCount: 1 });
    await delay(80);
    const stairEdit = await evaluate('window.__draft.history.present');
    assert.equal(stairEdit.version, 15);
    assert.equal(stairEdit.stairs[0].outline.length, 5);
    assert(stairEdit.stairs[0].width > 1.2, JSON.stringify(stairEdit.stairs[0]));
    const snappedPoint = await evaluate(`(()=>{
      const point=window.__plan.querySelector('circle[data-stair-outline-point="2"]');
      return [Number(point.getAttribute('cx')),Number(point.getAttribute('cy'))];
    })()`);
    const gridStep = .1524;
    assert(snappedPoint.every(coordinate => Math.abs(coordinate - Math.round(coordinate / gridStep) * gridStep) < .000005), JSON.stringify(snappedPoint));
    assert(await evaluate('window.__draft.history.past.length===1 && !!window.__plan.querySelector(\'[data-stairs="stairs"] clipPath\')'));
    const originalCorner = await evaluate(`(()=>{
      const point=window.__plan.querySelector('circle[data-stair-outline-point="0"]');
      const center=new DOMPoint(Number(point.getAttribute('cx')),Number(point.getAttribute('cy'))).matrixTransform(point.getScreenCTM());
      return {x:center.x,y:center.y};
    })()`);
    await rightClick(originalCorner);
    for (let i = 0; i < 20 && !await evaluate(`[...${designMenu}?.querySelectorAll('[role=menuitem]')??[]].some(item=>item.textContent.trim()==='Remove Point')`); i++) await delay(40);
    await evaluate(`[...${designMenu}.querySelectorAll('[role=menuitem]')].find(item=>item.textContent.trim()==='Remove Point').click()`);
    await delay(80);
    assert(await evaluate('window.__draft.history.past.length===2 && window.__draft.history.present.stairs[0].outline.length===4'));
    await evaluate('window.__selectWall()');
    await delay(80);
    assert(await evaluate('!window.__plan.querySelector(\'[data-stair-outline-point]\')'));
    console.log('PASS Stair outline: click the flight to expose points, snap a dragged point to the grid beyond the old footprint, and remove an original corner by context menu.');
    await evaluate('window.__loadLevelFixture()');
    await delay(80);
    const levelSelect = 'document.querySelector(\'select[aria-label="Active level"]\')';
    assert.equal(await evaluate(`${levelSelect}.value`), 'ground');
    await evaluate(`${levelSelect}.focus()`);
    for (const type of ['keyDown', 'keyUp']) {
      await call('Input.dispatchKeyEvent', { type, key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
    }
    await delay(80);
    assert.equal(await evaluate(`${levelSelect}.value`), 'upper', 'The native Level dropdown chooses the move target.');
    const levelBefore = await evaluate('window.__draft.history.present');
    const moveLevel = 'document.querySelector(\'form[aria-label="Move Level"]\')';
    for (const [axis, value] of [['X', '12'], ['Y', '-6'], ['Z', '3.125']]) {
      const selector = JSON.stringify(`input[aria-label="${axis} offset (in)"]`);
      await evaluate(`(()=>{const input=${moveLevel}.querySelector(${selector});input.focus();input.select()})()`);
      await call('Input.insertText', { text: value });
      assert.equal(await evaluate(`${moveLevel}.querySelector(${selector}).value`), value);
    }
    assert.equal(await evaluate('window.__draft.history.past.length'), 0, 'Typing offsets leaves the Level and history unchanged.');
    await evaluate(`Array.from(${moveLevel}.querySelectorAll('button')).find(button=>button.textContent.trim()==='Apply Move').click()`);
    await delay(80);
    const levelAfter = await evaluate('window.__draft.history.present');
    assert.equal(await evaluate('window.__draft.history.past.length'), 1, 'Apply Move adds one Design Undo entry.');
    assert.equal(await evaluate(`${levelSelect}.value`), 'upper', 'The moved Level stays active.');
    assert.deepEqual(levelAfter.levels, [levelBefore.levels[0], { ...levelBefore.levels[1], elevation: 2.8476 }]);
    assert.deepEqual(levelAfter.nodes, [
      ...levelBefore.nodes.slice(0, 2),
      { id: 'upper-a', x: 4.3048, z: 4.079375 },
      { id: 'upper-b', x: 8.3048, z: 4.079375 },
    ]);
    assert.deepEqual(levelAfter.walls, levelBefore.walls, 'Moving a Level keeps the Walls and their references.');
    assert.deepEqual(levelAfter.openings, levelBefore.openings, 'The other Level keeps its openings.');
    await evaluate('document.querySelector(\'button[aria-label="Undo"]\').click()');
    await delay(80);
    assert.deepEqual(await evaluate('window.__draft.history.present'), levelBefore, 'Undo restores all three axes together.');
    await evaluate('window.__selectWall()');
    await delay(80);
    console.log('PASS Move Level: the Level dropdown targets the signed XYZ move, Apply Move records one edit, and Undo restores it.');
    const levelEye = name => `document.querySelector('button[aria-label="Show ${name} in 2D and 3D"]')`;
    const moveDialog = 'document.querySelector(\'[role="dialog"]\')';
    const destinationLevel = `${moveDialog}.querySelector('select[aria-label="Destination Level"]')`;
    const openMoveFromToolbar = () => evaluate('document.querySelector(\'button[aria-label="Move to Level"]\').click()');
    const moveToLevel = async (destination, open = openMoveFromToolbar) => {
      await open();
      for (let i = 0; i < 20 && !await evaluate(`Boolean(${moveDialog}?.textContent.includes('Move to Level'))`); i++) await delay(40);
      await evaluate(`(()=>{const select=${destinationLevel};select.value=${JSON.stringify(destination)};select.dispatchEvent(new Event('change',{bubbles:true}))})()`);
    };
    const applyObjectMove = async () => {
      await evaluate(`[...${moveDialog}.querySelectorAll('button')].find(button=>button.textContent.trim()==='Move Objects').click()`);
      await delay(80);
      assert(await evaluate(`!${moveDialog}`), 'An applied object move closes the dialog.');
    };
    const activeLevel = () => evaluate(`${levelSelect}.value`);
    const historySize = () => evaluate('window.__draft.history.past.length');
    const currentDesign = () => evaluate('window.__draft.history.present');
    const undoObjectMove = async () => {
      await evaluate('document.querySelector(\'button[aria-label="Undo"]\').click()');
      await delay(80);
      assert.deepEqual(await currentDesign(), levelBefore, 'One Undo restores all original Level memberships and geometry.');
    };
    await evaluate(`${levelEye('Upper')}.click()`);
    assert.equal(await evaluate(`${levelEye('Upper')}.getAttribute('aria-pressed')`), 'false');
    await moveToLevel('upper', async () => {
      const point = await evaluate(`(()=>{
        const bounds=window.__plan.querySelector('line[data-entity="wall"]').getBoundingClientRect();
        const x=bounds.left+bounds.width*.75,y=bounds.top+bounds.height/2;
        return {x,y,hit:document.elementFromPoint(x,y)?.closest('[data-entity]')?.dataset.entity};
      })()`);
      assert.equal(point.hit, 'wall', JSON.stringify(point));
      await rightClick(point);
      const item = `[...${designMenu}?.querySelectorAll('[role=menuitem]')??[]].find(item=>item.textContent.trim()==='Move to Level')`;
      for (let i = 0; i < 20 && !await evaluate(`Boolean(${item})`); i++) await delay(40);
      assert(await evaluate(`Boolean(${item})`), JSON.stringify(await evaluate(`${designMenu}?.textContent`)));
      await evaluate(`(${item}).click()`);
    });
    assert(await evaluate(`![...${destinationLevel}.options].some(option=>option.value==='ground')`), 'The picker omits the single source Level.');
    await applyObjectMove();
    const reassigned = await currentDesign();
    assert.equal(await activeLevel(), 'upper');
    assert.equal(await evaluate(`${levelEye('Upper')}.getAttribute('aria-pressed')`), 'true', 'The destination becomes visible.');
    assert.equal(await evaluate('window.__draft.selected'), 'wall');
    assert.equal(await historySize(), 1);
    assert.deepEqual(reassigned, {
      ...levelBefore,
      walls: [{ ...levelBefore.walls[0], levelId: 'upper' }, levelBefore.walls[1]],
    }, 'The Wall and its opening retain identity and X/Z geometry after changing Levels.');
    await undoObjectMove();

    await evaluate('document.querySelector(\'button[aria-label="Select Objects"]\').click()');
    await delay(80);
    for (const id of ['wall', 'upper-wall']) {
      const point = await evaluate(`(()=>{
        const line=window.__plan.querySelector('line[data-entity="${id}"]');
        const rect=line.getBoundingClientRect(), x=rect.left+rect.width/2, y=rect.top+rect.height/2;
        return {x,y,hit:document.elementFromPoint(x,y)?.closest('[data-entity]')?.dataset.entity};
      })()`);
      assert.equal(point.hit, id);
      await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 });
      await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 });
    }
    await moveToLevel('New Level');
    for (const [label, value] of [['New Level name', 'Mezzanine'], ['New Level elevation (in)', '144.5']]) {
      await evaluate(`(()=>{const input=${moveDialog}.querySelector(${JSON.stringify(`input[aria-label="${label}"]`)});input.focus();input.select()})()`);
      await call('Input.insertText', { text: value });
    }
    await applyObjectMove();
    const relevelled = await currentDesign();
    const mezzanine = relevelled.levels.find(item => item.name === 'Mezzanine');
    assert(mezzanine, 'Moving to New Level creates the requested Level.');
    assert.equal(mezzanine.elevation, 3.6703);
    assert.equal(await activeLevel(), mezzanine.id);
    assert.equal(await evaluate(`${levelEye('Mezzanine')}.getAttribute('aria-pressed')`), 'true');
    assert.equal(await historySize(), 1);
    assert.deepEqual(relevelled, {
      ...levelBefore,
      levels: [...levelBefore.levels, mezzanine],
      walls: levelBefore.walls.map(item => ({ ...item, levelId: mezzanine.id })),
    }, 'Both Walls and their hosted opening move together with unchanged identities and X/Z positions.');
    await undoObjectMove();
    await evaluate('document.querySelector(\'button[aria-label="Select"]\').click();window.__selectWall()');
    await delay(80);
    console.log('PASS Move to Level: move one Wall into a hidden Level and two selected Walls into a new Level. Each operation is undoable in one step.');
    for (const width of [280, 300, 320, 360, 375, 390, 430, 480, 540, 600, 667, 700, 701, 740, 768, 820, 844, 895, 896, 897, 960, 1024, 1100, 1200, 1280, 1440, 1600, 1920]) {
      await call('Emulation.setDeviceMetricsOverride', { width, height: [667, 844, 1024].includes(width) ? 320 : 844, deviceScaleFactor: 1, mobile: false }); await delay(100);
      const state = await evaluate(`(()=>{const plan=document.querySelector('[data-testid="home-plan"]'),scene=document.querySelector('[data-testid="design-scene-column"]'),props=document.querySelector('[data-testid="design-properties-panel"]');return {planWidth:plan.getBoundingClientRect().width,sceneWidth:scene.getBoundingClientRect().width,display:getComputedStyle(props).display,stable:window.__plan===plan&&window.__scene===document.querySelector('[data-testid="scene"]'),mounts:window.__mounts,overflow:document.documentElement.scrollWidth>innerWidth}})()`);
      assert(state.stable && state.mounts === 1, 'Editor/Scene owners persist'); assert(!state.overflow, 'No document overflow');
      if (width <= 896) {
        assert(state.planWidth >= width - 17, 'Phone plan width: ' + JSON.stringify({width,...state})); assert(state.sceneWidth >= width - 17, 'Phone Scene width'); assert.equal(state.display, 'flex');
        assert(await evaluate(`(()=>{const scene=document.querySelector('[data-testid="design-scene-column"]').getBoundingClientRect(),plan=document.querySelector('.threed-design-plan-column').getBoundingClientRect(),props=document.querySelector('[data-testid="design-properties-panel"]').getBoundingClientRect();return plan.top>=scene.bottom-1&&props.top>=plan.bottom-1})()`), 'Canvases precede Properties');
        await evaluate(`document.querySelector('button[aria-controls="design-properties-15"]').click()`); await delay(80);
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-testid="design-properties-panel"]')).display`), 'flex');
        assert.equal(await evaluate('document.activeElement.id'), 'design-properties-15');
        await evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Back to canvases').click()`); await delay(80);
        assert.equal(await evaluate('document.activeElement.dataset.testid'), 'design-scene-column');
      } else {
        const panelWidth = Math.max(224, Math.min(288, width * 0.24));
        assert.equal(state.display, 'flex'); assert(Math.abs(state.sceneWidth - (width - panelWidth)) <= 2, 'Fluid desktop Assets dock'); assert(Math.abs(state.planWidth - (width - panelWidth)) <= 2, 'Fluid desktop Properties dock');
      }
      const placement = await evaluate(`(()=>{const shell=document.querySelector('[data-testid="project-scene-workspace"]').getBoundingClientRect(),toolbar=document.querySelector('.threed-project-toolbar').getBoundingClientRect(),panel=document.querySelector('#project-weather-overlay').getBoundingClientRect();return {top:panel.top,bottom:panel.bottom,toolbarBottom:toolbar.bottom,shellBottom:shell.bottom}})()`);
      assert(placement.top >= placement.toolbarBottom - 1 && placement.bottom <= placement.shellBottom + 1, 'Overlay follows wrapped toolbar and available height');
      await evaluate(`document.querySelector('#assets-toggle').click()`); await delay(60);
      assert(await evaluate(`!!document.querySelector('[data-testid="assets"]')`)); assert.equal(await evaluate('window.__mounts'), 1);
      if (width <= 896) assert(await evaluate(`(()=>{const plan=document.querySelector('.threed-design-plan-column').getBoundingClientRect(),assets=document.querySelector('[data-testid="design-assets-host"]').getBoundingClientRect(),props=document.querySelector('[data-testid="design-properties-panel"]').getBoundingClientRect();return assets.top>=plan.bottom-1&&props.top>=assets.bottom-1})()`), 'Assets follow both canvases and precede Properties');
      await evaluate(`document.querySelector('#assets-close').click()`); await delay(60);
      console.log('PASS actual responsive panel layout at ' + width + 'px');
      for (const label of ['Add', 'A Project with']) {
        await evaluate(`Array.from(document.querySelectorAll('.threed-project-toolbar button')).find(b=>b.textContent.trim().startsWith(${JSON.stringify(label)})).click()`); await delay(80);
        const menuSelector = '.threed-project-toolbar .threed-workspace-panel' + (label === 'Add' ? ':not([popover])' : '[popover=manual]');
        assert(await evaluate(`(()=>{const menu=document.querySelector(${JSON.stringify(menuSelector)});if(!menu)return false;const b=menu.getBoundingClientRect();return b.left>=7&&b.right<=innerWidth-7&&b.top>=0&&b.bottom<=innerHeight-7&&menu.scrollHeight>=menu.clientHeight})()`), 'Custom menu stays reachable at ' + width + ': ' + label);
        await evaluate(`Array.from(document.querySelectorAll('.threed-project-toolbar button')).find(b=>b.textContent.trim().startsWith(${JSON.stringify(label)})).click()`);
      }
    }
    await call('Emulation.setTouchEmulationEnabled', { enabled: true });
    await call('Emulation.setDeviceMetricsOverride', { width: 375, height: 667, deviceScaleFactor: 1, mobile: true }); await delay(150);
    assert(await evaluate(`matchMedia('(any-pointer: coarse)').matches`), 'Touch emulation enabled');
    assert(await evaluate(`Array.from(document.querySelectorAll('.threed-project-toolbar button')).filter(b=>b.getBoundingClientRect().width>0).every(b=>b.getBoundingClientRect().width>=44&&b.getBoundingClientRect().height>=44)`), 'Touch toolbar targets are at least 44px');
    const toolsPoint = await evaluate(`(()=>{const box=Array.from(document.querySelectorAll('.threed-project-toolbar button')).find(b=>b.textContent.trim()==='Tools').getBoundingClientRect();return {x:box.left+box.width/2,y:box.top+box.height/2}})()`);
    await call('Input.dispatchMouseEvent', {type:'mousePressed',button:'left',clickCount:1,...toolsPoint});
    await call('Input.dispatchMouseEvent', {type:'mouseReleased',button:'left',clickCount:1,...toolsPoint}); await delay(150);
    assert(await evaluate(`(()=>{const menu=document.querySelector('[role="menu"]');if(!menu)return false;const box=menu.getBoundingClientRect();return box.left>=0&&box.right<=innerWidth&&box.bottom<=innerHeight&&Array.from(menu.querySelectorAll('[role="menuitem"]')).every(item=>item.getBoundingClientRect().height>=43.9)})()`), 'Radix Tools menu is bounded with touch targets: '+await evaluate(`(()=>{const m=document.querySelector('[role=menu]');return JSON.stringify({box:m?.getBoundingClientRect().toJSON(),width:innerWidth,height:innerHeight,items:Array.from(m?.querySelectorAll('[role=menuitem]')??[]).map(e=>e.getBoundingClientRect().height)})})()`));
    await call('Input.dispatchKeyEvent', {type:'keyDown',key:'Escape',code:'Escape'}); await delay(100);
    await call('Emulation.setTouchEmulationEnabled', { enabled: false });
    await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 844, deviceScaleFactor: 1, mobile: false });
    await evaluate('window.__containerWidth(375)'); await delay(150);
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-testid="design-properties-panel"]')).display`), 'flex');
    assert(await evaluate(`document.querySelector('[data-testid="home-plan"]').getBoundingClientRect().width >= 358`), 'Narrow embedded workspace uses its own width, not device width');
    await evaluate(`document.querySelector('button[aria-controls="design-properties-15"]').click()`); await delay(100);
    assert.equal(await evaluate('document.activeElement.id'), 'design-properties-15');
    await evaluate('window.__containerWidth(null)'); await delay(100);
    for (const height of [240, 320, 480, 667, 844, 1080]) {
      await call('Emulation.setDeviceMetricsOverride', { width: 375, height, deviceScaleFactor: 1, mobile: false }); await delay(100);
      await evaluate(`document.querySelector('button[aria-controls="design-properties-15"]').click()`); await delay(60);
      const fit = await evaluate(`(()=>{const plan=document.querySelector('[data-testid="home-plan"]').getBoundingClientRect(),panel=document.querySelector('[data-testid="design-properties-panel"]').getBoundingClientRect(),shell=document.querySelector('[data-testid="project-scene-workspace"]').getBoundingClientRect();return {planHeight:plan.height,panelHeight:panel.height,fieldsHeight:document.querySelector('[data-testid="design-controls"]').clientHeight,bottom:panel.bottom,limit:shell.bottom}})()`);
      assert(fit.planHeight > 0 && fit.panelHeight > 0 && fit.fieldsHeight > 0, 'Canvases and scrollable fields remain usable at height ' + height + ': ' + JSON.stringify(fit));
      await evaluate(`document.querySelector('button[aria-controls="design-properties-15"]').click()`);
    }
    await call('Emulation.setDeviceMetricsOverride', { width: 375, height: 844, deviceScaleFactor: 1, mobile: false });
    await evaluate(`window.__selectWall();document.querySelector('button[aria-controls="design-properties-15"]').click()`); await delay(120);
    assert(await evaluate(`(()=>{const e=document.querySelector('input[aria-label="Height (in)"]');e.focus();e.select();return !!e})()`));
    await call('Input.insertText', { text: '96' }); await delay(100);
    assert(Math.abs(await evaluate('window.__draft.history.present.walls[0].height') - 2.4384) < 1e-6, 'Field edit updates existing draft');
    await evaluate(`document.querySelector('button[aria-controls="design-properties-15"]').click();document.querySelector('button[aria-controls="design-properties-15"]').click()`); await delay(100);
    assert.equal(await evaluate(`document.querySelector('input[aria-label="Height (in)"]').value`), '96'); assert.equal(await evaluate('window.__draft.selected'), 'wall');
    for (const width of [1024, 375]) {
      await call('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false }); await delay(100);
      assert.equal(await evaluate(`document.querySelector('input[aria-label="Height (in)"]').value`), '96');
      assert.equal(await evaluate('window.__draft.selected'), 'wall');
      assert(await evaluate(`window.__plan===document.querySelector('[data-testid="home-plan"]')&&window.__scene===document.querySelector('[data-testid="scene"]')&&window.__mounts===1`));
    }
    await evaluate('window.__designActive(false)'); await delay(100);
    await evaluate(`document.querySelector('#assets-toggle').click()`); await delay(80);
    assert(await evaluate(`(()=>{const scene=document.querySelector('[data-testid="design-scene-column"]').getBoundingClientRect(),assets=document.querySelector('[data-testid="design-assets-host"]').getBoundingClientRect();return assets.top>=scene.bottom-1})()`), 'Single Scene view also places Assets below canvas');
    await evaluate('window.__openDesignDetails("wall")'); await delay(100);
    assert(await evaluate(`(()=>{const card=${wallCard}.getBoundingClientRect();return card.left>=0&&card.right<=innerWidth})()`), 'DetailsCard remains inside the mobile viewport with Assets open');
    await evaluate(`${wallCard}.querySelector('[aria-label="Close DetailsCard"]').click()`);
    await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 844, deviceScaleFactor: 1, mobile: false }); await delay(100);
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-testid="design-assets-host"]')).position`), 'absolute');
    assert(await evaluate(`document.querySelector('[data-testid="design-scene-column"]').getBoundingClientRect().width>=1438`), 'Desktop single Scene retains full width');
    await evaluate(`document.querySelector('#assets-close').click();window.__designActive(true)`); await delay(100);
    await call('Emulation.setDeviceMetricsOverride', { width: 375, height: 844, deviceScaleFactor: 1, mobile: false }); await delay(100);
    assert(await evaluate(`window.__plan===document.querySelector('[data-testid="home-plan"]')&&window.__scene===document.querySelector('[data-testid="scene"]')&&window.__mounts===1`), 'View changes retain Scene and plan owners');
    await evaluate('window.__readOnly(true)'); await delay(80);
    assert(await evaluate(`document.querySelector('input[aria-label="Height (in)"]').matches(':disabled')`));
    const capture = await call('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(temp, 'mobile-properties.png'), Buffer.from(capture.data, 'base64'));
    console.log('PASS native draft/selection retention and read-only guard; real editor/CSS, fixture Scene/Assets. ' + temp);
    await call('Emulation.setDeviceMetricsOverride', { width: 1100, height: 750, deviceScaleFactor: 1, mobile: false });
    await evaluate('window.__showSceneMenuFixture()');
    const sceneMenu = 'document.querySelector(\'[aria-label="3D Scene context menu"]\')';
    for (let i = 0; i < 40 && !await evaluate('Boolean(window.__panTarget)'); i++) await delay(50);
    const center = { x: 400, y: 200 };
    const waitForMenu = async label => {
      for (let i = 0; i < 20 && !await evaluate(`!!${sceneMenu}`); i++) await delay(40);
      assert(await evaluate(`${sceneMenu}?.textContent.includes(${JSON.stringify(label)})`), 'Scene context menu shows ' + label);
    };
    const closeSceneMenu = async () => {
      await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
      await delay(100);
      assert(await evaluate(`!${sceneMenu} && document.activeElement.id==='scene-menu-canvas'`), 'Escape closes the menu and restores Canvas focus');
    };
    await rightClick(center);
    await waitForMenu('front');
    assert(await evaluate(`(()=>{const item=${sceneMenu}.querySelector('[role=menuitem]');const r=item.getBoundingClientRect();return item.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})()`), 'The pointer can reach the portaled menu');
    await closeSceneMenu();
    await evaluate('window.__hideFront()');
    await rightClick(center);
    await waitForMenu('rear');
    await closeSceneMenu();
    await evaluate('window.__hideRear()');
    await rightClick(center);
    await waitForMenu('wall');
    await closeSceneMenu();
    await rightClick({ x: 715, y: 210 });
    await waitForMenu('Scene Setup');
    await closeSceneMenu();
    await rightClick({ x: 370, y: 44 });
    await delay(80);
    assert(!await evaluate(`!!${sceneMenu}`), 'Right-clicking an overlay leaves the Canvas menu closed');
    await evaluate("document.getElementById('scene-menu-canvas').focus()");
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'F10', code: 'F10', modifiers: 8 });
    await waitForMenu('selected');
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown' });
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter' });
    await delay(100);
    assert.equal(await evaluate('window.__sceneAction'), 'selected', 'Keyboard activates an action for the selected target');
    const beforePan = await evaluate('window.__panTarget()');
    await call('Input.dispatchMouseEvent', { type: 'mousePressed', ...center, button: 'right', buttons: 2, clickCount: 1 });
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 420, y: 210, button: 'right', buttons: 2 });
    await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 420, y: 210, button: 'right', clickCount: 1 });
    await delay(80);
    assert.notEqual(await evaluate('window.__panTarget()'), beforePan, 'Right-drag pans with the existing OrbitControls');
    assert(!await evaluate(`!!${sceneMenu}`), 'Right-drag does not open a context menu');
    await evaluate('window.__blockSceneMenu()');
    await rightClick(center);
    await delay(80);
    assert(!await evaluate(`!!${sceneMenu}`), 'An active Scene operation suppresses the context menu');
    console.log('PASS 3D Scene gesture and menu: nearest visible mesh, blank Canvas, overlay hit, Escape/focus, keyboard activation, right-drag pans, and blocked interaction. File-only Scene fixture.');
  } finally { await send('Browser.close').catch(() => {}); child.kill(); }
}
const timeout = setTimeout(() => { console.error('Mobile panel fixture timeout: ' + temp); child?.kill(); process.exit(1); }, 60000);
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => clearTimeout(timeout));
