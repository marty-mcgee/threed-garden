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
import{projectArchitectureDraft,reconcileArchitectureSelection}from'./src/libraries/services/threed/design/project-architecture';import{INCH,validateDesign,newDesign}from'./src/libraries/services/threed/design/document';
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
window.__loadWindowLevelFixture=(showElevation=false)=>setDraft(()=>{
 const opening={id:'source-window',wallId:'wall',kind:'window',offset:.5,width:.75,height:.8,sill:1};
 const draft=projectArchitectureDraft({
  version:1,
  document:validateDesign({
   ...doc,
   levels:[...doc.levels,{id:'upper',name:'Upper',elevation:3}],
   nodes:[...doc.nodes,{id:'upper-a',x:1,z:2},{id:'upper-b',x:5,z:2}],
   walls:[showElevation?{...doc.walls[0],endHeight:3.6}:doc.walls[0],{id:'upper-wall',levelId:'upper',name:'Upper Wall',start:'upper-a',end:'upper-b',height:2.4,thickness:.15,elevation:0}],
   openings:showElevation?[opening,{...opening,id:'neighbor-window',offset:2.8},{...opening,id:'upstairs-window',wallId:'upper-wall'}]:[opening],
  }),
 });
 return {...draft,selected:'source-window',workspace:{...draft.workspace,selectedEntityId:'source-window'}};
});
window.__loadHostedLevelFixture=id=>setDraft(()=>{
 const roofNodes=[
  {id:'roof-a',x:1,z:1},
  {id:'roof-b',x:5,z:1},
  {id:'roof-c',x:5,z:5},
  {id:'roof-d',x:1,z:5},
 ];
 const upperRoofNodes=roofNodes.map(node=>({...node,id:'upper-'+node.id}));
 const roof={id:'roof',levelId:'ground',vertices:roofNodes.map(node=>node.id),kind:'flat',pitch:0,direction:0,thickness:.15,elevation:2.4};
 const draft=projectArchitectureDraft({
  version:1,
  document:validateDesign({
   ...doc,
   version:14,
   stairs:[],
   levels:[...doc.levels,{id:'upper',name:'Upper',elevation:3}],
   nodes:[...doc.nodes,{id:'upper-a',x:1,z:2},{id:'upper-b',x:5,z:2},...roofNodes,...upperRoofNodes],
   walls:[
    ...doc.walls.map(wall=>({...wall,appearance:{transparency:37}})),
    {id:'upper-wall',levelId:'upper',name:'Upper Wall',start:'upper-a',end:'upper-b',height:2.4,thickness:.15,elevation:0},
   ],
   openings:doc.openings.map(door=>({...door,operation:'outward',hingeSide:'end',isOpen:true})),
   roofs:[roof,{...roof,id:'upper-roof',levelId:'upper',name:'Upper Roof',vertices:upperRoofNodes.map(node=>node.id)}],
   roofOpenings:[{
    id:'roof-cutout',
    roofId:'roof',
    kind:'cutout',
    along:.5,
    across:.5,
    width:.75,
    length:.6,
    outline:[{x:0,z:0},{x:1,z:0},{x:.75,z:1},{x:0,z:1}],
   }],
  }),
 });
 return {...draft,selected:id,workspace:{...draft.workspace,selectedEntityId:id}};
});
window.__loadSlopedWindowFixture=()=>setDraft(()=>projectArchitectureDraft({
 version:1,
 document:validateDesign({
  ...newDesign(),
  version:6,
  nodes:[{id:'slope-start',x:1,z:2},{id:'slope-end',x:1+168*INCH,z:2}],
  walls:[{id:'sloped-wall',levelId:'ground',start:'slope-start',end:'slope-end',height:0,endHeight:84*INCH,thickness:6*INCH,elevation:0}],
 }),
}));
window.__loadReversedElevationFixture=()=>setDraft(()=>{
 const opening={id:'high-window',wallId:'reversed-wall',kind:'window',offset:123.25*INCH,width:40*INCH,height:48*INCH,sill:4*INCH};
 const draft=projectArchitectureDraft({
  version:1,
  document:validateDesign({
   ...newDesign(),
   version:6,
   nodes:[{id:'start',x:168*INCH,z:0},{id:'end',x:0,z:0}],
   walls:[{id:'reversed-wall',levelId:'ground',start:'start',end:'end',height:0,endHeight:84*INCH,thickness:6*INCH,elevation:0}],
   openings:[opening,{...opening,id:'low-window',offset:90*INCH,width:16*INCH,height:22*INCH}],
  }),
 });
 return {...draft,selected:opening.id,workspace:{...draft.workspace,selectedEntityId:opening.id}};
});
window.__loadGroupFixture=()=>setDraft(current=>{
 const groups=[{id:'5107caec-ea40-4de1-8ed1-49adcc778fb6',name:'Fixture Group',entityIds:['wall','door'],markerIds:[]}];
 return {...current,groups,savedGroups:JSON.stringify(groups)};
});
window.__designActive=setDesignActive;window.__draft=draft;window.__readOnly=setReadOnly;window.__containerWidth=setContainerWidth;window.__selectWall=()=>setDraft(d=>({...d,selected:'wall'}));
const change=React.useCallback(update=>setDraft(d=>reconcileArchitectureSelection(update(d))),[]),visibility=React.useCallback(()=>{},[]),preview=React.useCallback(document=>{window.__designPreview=document},[]);
return <main data-testid="project-scene-workspace" style={containerWidth?{width:containerWidth}:undefined} className="relative h-dvh overflow-hidden"><div className="threed-project-toolbar flex max-w-full flex-wrap items-center gap-1"><ProjectHeaderMenu selectedProjectId="15" projectName="A Project with a very long descriptive name that must never force the viewport wider" isOpen={headerOpen} onTrigger={()=>setHeaderOpen(v=>!v)} onDismiss={()=>setHeaderOpen(false)} environments={[]}/><button className="min-h-11 px-3" id="assets-toggle" onClick={()=>setAssets(v=>!v)}>Assets</button><ProjectSceneToolbar selectedProjectId="15" canEditProject={true} viewMode="design" presentationComplete={true} hasThreeDModule={true} projectAssetCount={1} sceneAddMenuOpen={addOpen} onToggleSceneAddMenu={()=>setAddOpen(v=>!v)} setupMenuOpen={toolsOpen} onSetupMenuOpenChange={setToolsOpen} onViewModeChange={()=>{}} onToggleWeather={()=>{}} onToggleMultimedia={()=>{}}/></div>
<section id="project-weather-overlay" className="pointer-events-none absolute right-2 top-[38px] h-96 w-80 max-w-[calc(100%-1rem)] overflow-hidden">Fixture overlay</section>
{host&&createPortal(assets?<div data-testid="assets" className="threed-workspace-panel threed-scene-sidebar-size h-full border p-2"><button id="assets-close" onClick={()=>setAssets(false)}>Close Assets</button><input aria-label="Asset search"/></div>:null,host)}
<div ref={setDetailsHost}/>
<DesignWorkspace active={designActive} assetsHostRef={setHost} split={45} onSplitChange={()=>{}} editor={<DesignEditor active={designActive} canSave={!readOnly} metersPerSceneUnit={1} paletteUserId="fixture-owner"
 detailsCard={detailsHost&&detailsId===draft.selected&&detailsId?{host:detailsHost,leftOffsetRem:assets?18:0,onClose:()=>setDetailsId(null)}:undefined}
 scene={{projectId:15,projectName:'Fixture',draft,onChange:change,onOpenDetailsCard:openDetails,getElevationCamera:()=>window.__elevationCamera,onSave:async()=>{window.__savedDesign=draft.history.present},saving:false,onPreview:preview,onVisibility:visibility}}/>}><Scene/></DesignWorkspace></main>}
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
    const duplicateSelectionItem = `[...(${designMenu}?.querySelectorAll('[role="menuitem"]') ?? [])].find(item=>item.textContent.trim()==='Duplicate Selection')`;
    const canDuplicateSelection = `(${duplicateSelectionItem})?.matches(':not([aria-disabled="true"],[data-disabled])')`;
    assert(await evaluate(`${designMenu}?.textContent.includes('Show Dimensions') && !${designMenu}?.textContent.includes('Duplicate Wall') && !${designMenu}?.textContent.includes('Open DetailsCard') && ${canDuplicateSelection}`), 'Blank space offers Duplicate Selection and view commands with a Wall selected.');
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    for (let i = 0; i < 20 && await evaluate(`!!${designMenu}`); i++) await delay(40);
    assert(!await evaluate(`!!${designMenu}`), 'Escape closes the 2D context menu.');
    const designBeforeCopy = await evaluate('window.__draft.history.present');
    const historyLengthBeforeCopy = await evaluate('window.__draft.history.past.length');
    await rightClick(blankPoint);
    for (let i = 0; i < 20 && !await evaluate(canDuplicateSelection); i++) await delay(40);
    const copyAction = await evaluate(`(()=>{const rect=(${duplicateSelectionItem}).getBoundingClientRect();return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};})()`);
    await call('Input.dispatchMouseEvent', { type: 'mousePressed', ...copyAction, button: 'left', clickCount: 1 });
    await call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...copyAction, button: 'left', clickCount: 1 });
    for (let i = 0; i < 20 && !await evaluate(`window.__draft.history.past.length===${historyLengthBeforeCopy + 1}`); i++) await delay(40);
    const designAfterCopy = await evaluate('window.__draft.history.present');
    assert.equal(designAfterCopy.walls.length, designBeforeCopy.walls.length + 1, 'Duplicate Selection copies the selected Wall.');
    assert.equal(designAfterCopy.openings.at(-1).wallId, designAfterCopy.walls.at(-1).id, 'The hosted Door follows the copied Wall.');
    assert.equal(await evaluate('window.__draft.history.past.length'), historyLengthBeforeCopy + 1, 'Duplication records one Undo step.');
    await evaluate(`${designButton('Undo')}.click()`);
    for (let i = 0; i < 20 && await evaluate(`window.__draft.history.past.length!==${historyLengthBeforeCopy}`); i++) await delay(40);
    assert.deepEqual(await evaluate('window.__draft.history.present'), designBeforeCopy, 'Undo restores the original Design.');
    console.log('PASS 2D native right-click targets an unselected Wall, duplicates the selection from blank space, and supports Undo and Escape.');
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
    await evaluate('window.__loadWindowLevelFixture()');
    for (let i = 0; i < 20 && !await evaluate(`!${designButton('Duplicate Selection')}?.disabled && window.__draft.selected==='source-window'`); i++) await delay(40);
    const beforeWindowCopy = await currentDesign();
    await evaluate(`${designButton('Duplicate Selection')}.click()`);
    for (let i = 0; i < 20 && !await evaluate('window.__draft.history.present.openings.length===2'); i++) await delay(40);
    const afterWindowCopy = await currentDesign();
    assert.equal(afterWindowCopy.openings.length, 2);
    const windowCopy = afterWindowCopy.openings[1];
    assert.notEqual(windowCopy.id, 'source-window');
    assert.equal(windowCopy.wallId, 'wall', 'The copied Window initially belongs to the source Wall.');
    assert.equal(await evaluate('window.__draft.selected'), windowCopy.id, 'Duplication selects the copy.');
    await moveToLevel('upper');
    const destinationWall = `${moveDialog}.querySelector('select[aria-label="Destination Wall"]')`;
    assert(await evaluate(`[...${destinationWall}.options].some(option=>option.value==='upper-wall')`), 'The destination Wall is offered.');
    await evaluate(`(()=>{const select=${destinationWall};if(select.value!=='upper-wall'){select.value='upper-wall';select.dispatchEvent(new Event('change',{bubbles:true}))}})()`);
    const windowOffset = `${moveDialog}.querySelector('input[aria-label="Offset along Wall (in)"]')`;
    await evaluate(`(()=>{const input=${windowOffset};input.focus();input.select()})()`);
    await call('Input.insertText', { text: '60' });
    await applyObjectMove();
    assert.equal(await activeLevel(), 'upper');
    assert.equal(await evaluate('window.__draft.selected'), windowCopy.id);
    assert.equal(await historySize(), 2, 'The Window move adds one Undo entry after the duplication.');
    assert.deepEqual(await currentDesign(), {
      ...beforeWindowCopy,
      openings: [beforeWindowCopy.openings[0], { ...windowCopy, wallId: 'upper-wall', offset: 1.524 }],
    }, 'Only the copied Window moves, retaining its identity and dimensions.');
    await evaluate(`${designButton('Undo')}.click()`);
    await delay(80);
    assert.deepEqual(await currentDesign(), afterWindowCopy, 'Undo returns the copied Window to its original Wall.');
    console.log('PASS Window Move to Level: duplicate a Window, move the copy to a Wall on another Level, and Undo.');
    await evaluate('window.__loadHostedLevelFixture("wall")');
    await delay(80);
    if (await evaluate(`${levelEye('Upper')}.getAttribute('aria-pressed')==='true'`)) {
      await evaluate(`${levelEye('Upper')}.click()`);
    }
    const clickPlanPolygon = async (id, horizontal, vertical) => {
      const point = await evaluate(`(()=>{
        const rect=window.__plan.querySelector('[data-entity="'+${JSON.stringify(id)}+'"] polygon').getBoundingClientRect();
        const x=rect.left+rect.width*${horizontal}, y=rect.top+rect.height*${vertical};
        return {x,y,hit:document.elementFromPoint(x,y)?.closest('[data-entity]')?.dataset.entity};
      })()`);
      assert.equal(point.hit, id, 'The click must reach the visible Design object.');
      await call('Input.dispatchMouseEvent', {type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});
      await call('Input.dispatchMouseEvent', {type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});
      assert.equal(await evaluate('window.__draft.selected'), id);
    };
    async function checkRoofPaint(expectedFillOpacity, expectedStroke) {
      const paint = await evaluate(`(()=>{
        const style = getComputedStyle(window.__plan.querySelector('[data-entity="roof"] polygon'));
        return {
          fillOpacity: Number(style.fillOpacity),
          strokeOpacity: Number(style.strokeOpacity),
          opacity: Number(style.opacity),
          stroke: style.stroke,
        };
      })()`);
      assert.deepEqual(paint, {
        fillOpacity: expectedFillOpacity,
        strokeOpacity: 1,
        opacity: 1,
        stroke: expectedStroke,
      });
    }
    await clickPlanPolygon('roof', 1, .5);
    await checkRoofPaint(.18, 'rgb(250, 204, 21)');
    const roofHex = `document.querySelector('[data-testid="design-properties-panel"] input[maxlength="7"]')`;
    await evaluate(`${roofHex}.focus();${roofHex}.select()`);
    await call('Input.insertText', {text:'#a85634'});
    await call('Input.dispatchKeyEvent', {type:'keyDown',key:'Enter',code:'Enter'});
    assert.equal((await currentDesign()).roofs[0].appearance.color, '#a85634', 'Editing the Roof color commits the appearance.');
    await checkRoofPaint(.8, 'rgb(250, 204, 21)');
    await evaluate('window.__selectWall()');
    await evaluate(`${levelEye('Upper')}.click()`);
    await delay(80);
    await checkRoofPaint(.8, 'rgb(168, 86, 52)');
    await clickPlanPolygon('roof', .6, .65);
    assert.equal(await activeLevel(), 'ground');
    await clickPlanPolygon('roof-cutout', .5, .5);
    console.log('PASS Roof paint and picking: 80% fill on selected and unselected colored Roofs, opaque outlines, interior selection and hosted Cutout picking.');
    const designProperties = 'document.querySelector(\'[data-testid="design-properties-panel"]\')';
    const colorDialog = `[...document.querySelectorAll('[role="dialog"]')].find(dialog=>dialog.querySelector('[data-slot="dialog-title"]')?.textContent==='Choose color')`;
    const hexInput = `[...${colorDialog}.querySelectorAll('input')].find(input=>input.getAttribute('aria-label')==='Hex color'||Array.from(input.labels).some(label=>label.textContent.trim()==='Hex color'))`;
    const pickerButton = label => `[...${colorDialog}.querySelectorAll('button')].find(button=>(button.getAttribute('aria-label')||button.textContent.trim())===${JSON.stringify(label)})`;
    const swatch = (group, color) => `${colorDialog}.querySelector('[aria-label="${group}"] button[aria-label="${color}"]')`;
    async function openColorPicker(panel) {
      await evaluate(`${panel}.querySelector('button[aria-label="Choose color"]').click()`);
      for (let i = 0; i < 20 && !await evaluate(`!!(${colorDialog})`); i++) await delay(40);
      assert(await evaluate(`!!(${colorDialog})`), 'Opening the App color picker shows a named dialog.');
    }
    async function dismissColorPicker(action) {
      await evaluate(`${pickerButton(action)}.click()`);
      for (let i = 0; i < 20 && await evaluate(`!!(${colorDialog})`); i++) await delay(40);
      assert(!await evaluate(`!!(${colorDialog})`), action + ' closes the picker.');
    }
    await evaluate('window.__selectWall()');
    await delay(80);
    const beforeColor = await currentDesign();
    const beforeColorHistory = await historySize();
    const roofColor = beforeColor.roofs[0].appearance.color;
    await openColorPicker(designProperties);
    await evaluate(`${swatch('Colors in this Design', roofColor)}.click()`);
    assert.equal((await evaluate(`${hexInput}.value`)).toLowerCase(), roofColor, 'The Wall can reuse the Roof color.');
    await evaluate(`${pickerButton('Save color')}.click()`);
    assert(await evaluate(`!!${swatch('Saved colors', roofColor)}`));
    await evaluate(`${colorDialog}.querySelector('input[aria-label="Saturation"]').focus()`);
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Home', code: 'Home', windowsVirtualKeyCode: 36 });
    await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Home', code: 'Home', windowsVirtualKeyCode: 36 });
    const grayscale = await evaluate(`${hexInput}.value.toLowerCase()`);
    assert.match(grayscale, /^#([0-9a-f]{2})\1\1$/, 'Keyboard adjustment to zero saturation gives a gray draft color.');
    const spectrum = await evaluate(`(()=>{const bounds=${colorDialog}.querySelector('[aria-label="Color spectrum"]').getBoundingClientRect();return {x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2}})()`);
    await call('Input.dispatchMouseEvent', { type: 'mousePressed', ...spectrum, button: 'left', buttons: 1, clickCount: 1 });
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: spectrum.x + 20, y: spectrum.y + 5, buttons: 1 });
    await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: spectrum.x + 20, y: spectrum.y + 5, button: 'left', clickCount: 1 });
    assert.notEqual(await evaluate(`${hexInput}.value.toLowerCase()`), grayscale, 'Dragging the spectrum changes the draft color.');
    await dismissColorPicker('Cancel');
    assert.deepEqual(await currentDesign(), beforeColor, 'Saving a swatch and cancelling leave the Design unchanged.');
    assert.equal(await historySize(), beforeColorHistory);
    await evaluate('window.__openDesignDetails("wall")');
    await delay(80);
    await openColorPicker(wallCard);
    await evaluate(`${hexInput}.focus();${hexInput}.select()`);
    await call('Input.insertText', { text: '#oops' });
    assert(await evaluate(`${pickerButton('Apply color')}.disabled`), 'An invalid hex draft cannot be applied.');
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await delay(100);
    assert(await evaluate(`!(${colorDialog}) && ${wallCard}.contains(document.activeElement)`), 'Escape dismisses only the picker and returns focus to the Wall DetailsCard.');
    await openColorPicker(wallCard);
    await evaluate(`${swatch('Saved colors', roofColor)}.click()`);
    await evaluate(`${swatch('Saved colors', roofColor)}.focus()`);
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 });
    await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 });
    assert(await evaluate(`!!(${colorDialog})`), 'A focused swatch keeps Delete inside the color picker.');
    assert.deepEqual(await currentDesign(), beforeColor, 'Choosing a saved swatch only updates the draft.');
    await dismissColorPicker('Apply color');
    assert.equal(await historySize(), beforeColorHistory + 1, 'Apply color creates one Undo entry.');
    assert.deepEqual(await currentDesign(), {
      ...beforeColor,
      walls: beforeColor.walls.map(wall => wall.id === 'wall'
        ? { ...wall, appearance: { ...wall.appearance, color: roofColor } }
        : wall),
    }, 'Apply changes only the selected Wall color and preserves its transparency.');
    await evaluate(`${wallCard}.querySelector('[aria-label="Close DetailsCard"]').click()`);
    await evaluate(`${designButton('Undo')}.click()`);
    assert.deepEqual(await currentDesign(), beforeColor, 'One Undo restores the original Wall appearance.');
    console.log('PASS Design color picker in Properties and DetailsCard: reuse the Roof color on a Wall, save a swatch, Cancel, invalid hex, Apply, and one Undo.');
    for (const opening of [
      {
        id: 'door',
        collection: 'openings',
        hostLabel: 'Destination Wall',
        hostId: 'upper-wall',
        inputs: [['Offset along Wall (in)', '60']],
        update: { wallId: 'upper-wall', offset: 1.524 },
      },
      {
        id: 'roof-cutout',
        collection: 'roofOpenings',
        hostLabel: 'Destination Roof',
        hostId: 'upper-roof',
        inputs: [['Along Roof (in)', '60'], ['Across Roof (in)', '40']],
        update: { roofId: 'upper-roof', along: 1.524, across: 1.016 },
      },
    ]) {
      await evaluate(`window.__loadHostedLevelFixture(${JSON.stringify(opening.id)})`);
      for (let i = 0; i < 20 && !await evaluate(`window.__draft.selected===${JSON.stringify(opening.id)} && !${designButton('Move to Level')}?.disabled`); i++) await delay(40);
      const beforeHostedMove = await currentDesign();
      if (opening.id === 'roof-cutout') {
        const polygon = `window.__plan.querySelector('[data-entity="roof-cutout"] polygon')`;
        assert.equal(await evaluate(`getComputedStyle(${polygon}).fill`), 'none', 'A selected Roof Cutout has an unpainted interior.');
        await evaluate('window.__selectWall()');
        await delay(80);
        const interior = await evaluate(`(()=>{
          const shape=${polygon}, bounds=shape.getBoundingClientRect();
          const x=bounds.left+bounds.width/2, y=bounds.top+bounds.height/2;
          return {x,y,hit:document.elementFromPoint(x,y)?.closest('[data-entity]')?.dataset.entity,fill:getComputedStyle(shape).fill};
        })()`);
        assert.equal(interior.fill, 'none');
        assert.equal(interior.hit, opening.id, 'The outline-only Roof Cutout receives interior clicks.');
        await call('Input.dispatchMouseEvent', {type:'mousePressed',x:interior.x,y:interior.y,button:'left',clickCount:1});
        await call('Input.dispatchMouseEvent', {type:'mouseReleased',x:interior.x,y:interior.y,button:'left',clickCount:1});
        assert.equal(await evaluate('window.__draft.selected'), opening.id);
        await moveToLevel('upper', async () => {
          await rightClick(interior);
          const moveItem = `[...(${designMenu}?.querySelectorAll('[role=menuitem]')??[])].find(item=>item.textContent.trim()==='Move to Level')`;
          for (let i = 0; i < 20 && !await evaluate(`Boolean(${moveItem})`); i++) await delay(40);
          assert(await evaluate(`Boolean(${moveItem})`), 'Right-clicking inside the Roof Cutout opens its context actions.');
          await evaluate(`(${moveItem}).click()`);
        });
      } else {
        await moveToLevel('upper');
      }
      const host = `${moveDialog}.querySelector(${JSON.stringify(`select[aria-label="${opening.hostLabel}"]`)})`;
      assert(await evaluate(`[...${host}.options].some(option=>option.value===${JSON.stringify(opening.hostId)})`));
      await evaluate(`(()=>{const select=${host};select.value=${JSON.stringify(opening.hostId)};select.dispatchEvent(new Event('change',{bubbles:true}))})()`);
      for (const [label, value] of opening.inputs) {
        await evaluate(`(()=>{const input=${moveDialog}.querySelector(${JSON.stringify(`input[aria-label="${label}"]`)});input.focus();input.select()})()`);
        await call('Input.insertText', { text: value });
      }
      await applyObjectMove();
      assert.equal(await activeLevel(), 'upper');
      assert.equal(await evaluate('window.__draft.selected'), opening.id);
      assert.equal(await historySize(), 1, 'The hosted move records one Undo step.');
      assert.deepEqual(await currentDesign(), {
        ...beforeHostedMove,
        [opening.collection]: beforeHostedMove[opening.collection].map(item => item.id === opening.id ? { ...item, ...opening.update } : item),
      }, 'Only the selected opening changes host and offset.');
      await evaluate(`${designButton('Undo')}.click()`);
      await delay(80);
      assert.deepEqual(await currentDesign(), beforeHostedMove, 'Undo restores the host and all opening settings.');
    }
    console.log('PASS Hosted Move to Level: transfer a configured Door and a polygon Roof Cutout independently, with Undo.');
    await evaluate('window.__loadSlopedWindowFixture()');
    const slopeLine = `window.__plan.querySelector('line[data-entity="sloped-wall"]')`;
    for (let i = 0; i < 20 && !await evaluate(`!!${slopeLine}`); i++) await delay(40);
    const beforeSlopedWindow = await currentDesign();
    await evaluate(`${designButton('Window')}.click()`);
    assert.equal(await evaluate(`${designButton('Window')}.getAttribute('aria-pressed')`), 'true');
    assert.equal(await evaluate("document.querySelectorAll('[data-opening-jamb]').length"), 0, 'The drawing tool does not expose resize handles.');
    const slopePoint = await evaluate(`(()=>{const rect=${slopeLine}.getBoundingClientRect();return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};})()`);
    assert(await evaluate(`document.elementFromPoint(${slopePoint.x},${slopePoint.y})?.closest('[data-entity]')?.dataset.entity==='sloped-wall'`), 'Window placement coordinates reach the tapered Wall.');
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', ...slopePoint });
    const windowFeedback = `document.querySelector('[data-testid="window-placement-feedback"]')`;
    for (let i = 0; i < 20 && !await evaluate(`${windowFeedback}?.textContent.includes('Fits the slope') && !!window.__designPreview?.openings.length`); i++) await delay(40);
    assert(await evaluate(`!!${windowFeedback}?.getClientRects().length && ${windowFeedback}.textContent.includes('Fits the slope')`), 'The Window tool displays the sized preview feedback.');
    assert.deepEqual(await currentDesign(), beforeSlopedWindow, 'Hover leaves the draft unchanged.');
    const slopedWindowPreview = await evaluate('window.__designPreview.openings[0]');
    assert.equal(slopedWindowPreview.wallId, 'sloped-wall');
    assert(Math.abs(slopedWindowPreview.width / .0254 - 36) < .005, 'The Window retains its default width.');
    assert(Math.abs(slopedWindowPreview.height / .0254 - 18.29) < .01, 'The preview fits the sloped opening height.');
    assert(Math.abs(slopedWindowPreview.sill / .0254 - 13.71) < .01, 'The preview adjusts the sill proportionally.');
    assert(Math.abs((slopedWindowPreview.sill + slopedWindowPreview.height) / .0254 - 32) < .005, 'The shorter opening edge retains one inch of clearance.');
    await call('Input.dispatchMouseEvent', { type: 'mousePressed', ...slopePoint, button: 'left', clickCount: 1 });
    await call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...slopePoint, button: 'left', clickCount: 1 });
    for (let i = 0; i < 20 && !await evaluate('window.__draft.history.present.openings.length===1'); i++) await delay(40);
    const placedSlopedWindow = (await currentDesign()).openings[0];
    assert.deepEqual(placedSlopedWindow, { ...slopedWindowPreview, id: placedSlopedWindow.id }, 'The placed Window matches the preview dimensions and position.');
    const origin = await evaluate(`(()=>{
      const marker = document.querySelector('[data-wall-opening-origin]');
      return marker && { label:marker.textContent, drawn:!!marker.getClientRects().length, pointerEvents:getComputedStyle(marker).pointerEvents };
    })()`);
    assert.deepEqual(origin, { label: 'Wall start (0)', drawn: true, pointerEvents: 'none' });
    assert.match(await evaluate(`document.querySelector('[data-testid="design-selected-properties"]').textContent`), /Sill height is measured up from the Wall base/);
    assert.equal(await historySize(), 1, 'Placement records one Undo step.');
    const jambCount = "document.querySelectorAll('[data-opening-jamb]').length";
    const jambPointer = async side => {
      const selector = JSON.stringify(`circle[data-opening-jamb="${side}"]`);
      const position = await evaluate(`(()=>{
        const handle=document.querySelector(${selector});
        const bounds=handle.getBoundingClientRect();
        const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
        return {x,y,hit:document.elementFromPoint(x,y)===handle,scale:window.__draft.workspace.plan.scale};
      })()`);
      assert(position.hit, `Pointer reaches the ${side} jamb.`);
      return position;
    };
    const dragJamb = (type, jamb, metres = 0) => call('Input.dispatchMouseEvent', {
      type,
      x: jamb.x + metres * jamb.scale,
      y: jamb.y,
      button: 'left',
      ...(type === 'mouseMoved' ? { buttons: 1 } : { clickCount: 1 }),
    });
    assert.equal(await evaluate(jambCount), 2, 'An editable selection shows both Window jambs.');
    const beforeWindowResize = await currentDesign();
    const windowStart = await jambPointer('start');
    await dragJamb('mousePressed', windowStart);
    await dragJamb('mouseMoved', windowStart, 8 * .0254);
    for (let i = 0; i < 20 && !await evaluate('!!window.__designPreview'); i++) await delay(40);
    const windowPreview = await evaluate('window.__designPreview.openings[0]');
    assert.deepEqual(windowPreview, {
      ...placedSlopedWindow,
      offset: Number((placedSlopedWindow.offset + 6 * .0254).toFixed(6)),
      width: Number((placedSlopedWindow.width - 6 * .0254).toFixed(6)),
    }, 'The moved jamb snaps six inches from its previous position and keeps the opposite jamb fixed.');
    assert.deepEqual(await currentDesign(), beforeWindowResize, 'Dragging a jamb previews without changing the saved draft.');
    assert.equal(await historySize(), 1);
    await dragJamb('mouseMoved', windowStart, -12 * .0254);
    assert.deepEqual(await evaluate('window.__designPreview.openings[0]'), windowPreview, 'An invalid position on the slope retains the last valid preview.');
    await dragJamb('mouseReleased', windowStart, -12 * .0254);
    for (let i = 0; i < 20 && await historySize() !== 2; i++) await delay(40);
    assert.equal(await historySize(), 2, 'Releasing the jamb adds one Undo step.');
    assert.deepEqual(await currentDesign(), { ...beforeWindowResize, openings: [windowPreview] });
    await evaluate(`${designButton('Undo')}.click()`);
    await delay(80);
    assert.deepEqual(await currentDesign(), beforeWindowResize, 'Undo restores the fitted Window before resizing.');
    assert.equal(await evaluate(jambCount), 0, 'Undo clears selection and hides the jambs.');
    await evaluate(`${designButton('Undo')}.click()`);
    await delay(80);
    assert.deepEqual(await currentDesign(), beforeSlopedWindow, 'Undo restores the tapered Wall and the original defaults.');
    console.log('PASS Sloped Wall Window: placement matches the fitted preview, the start jamb snaps and respects the slope, and Undo restores the previous opening and Wall.');

    await evaluate('window.__loadHostedLevelFixture("door")');
    for (let i = 0; i < 20 && await evaluate(jambCount) !== 2; i++) await delay(40);
    const gridToggle = `[...document.querySelectorAll('[aria-label="Drawing navigation"] label')].find(label=>label.textContent.includes('Snap to 6 in grid')).querySelector('input')`;
    await evaluate(`(${gridToggle}).click()`);
    assert.equal(await evaluate('window.__draft.workspace.gridSnap'), false);
    const beforeDoorResize = await currentDesign();
    const door = beforeDoorResize.openings[0];
    const doorEnd = await jambPointer('end');
    await dragJamb('mousePressed', doorEnd);
    await dragJamb('mouseMoved', doorEnd, .09);
    for (let i = 0; i < 20 && !await evaluate('!!window.__designPreview'); i++) await delay(40);
    const doorPreview = await evaluate('window.__designPreview.openings[0]');
    assert(Math.abs(doorPreview.width - door.width - .09) < .0254, 'Without grid snap, the Door uses the pointer position.');
    assert.equal(await historySize(), 0, 'Door preview creates no history step.');
    await dragJamb('mouseReleased', doorEnd, .2002);
    for (let i = 0; i < 20 && await historySize() !== 1; i++) await delay(40);
    assert.equal(await historySize(), 1);
    const resizedDoor = (await currentDesign()).openings[0];
    assert(Math.abs(resizedDoor.width - door.width - .2002) < .0254, 'Door resizing uses the release position even without an intermediate pointer move.');
    assert(resizedDoor.width > doorPreview.width);
    assert.deepEqual(await currentDesign(), {
      ...beforeDoorResize,
      openings: [{ ...door, width: resizedDoor.width }],
    }, 'Moving the Door end jamb only changes width, retaining settings and the fixed start jamb.');
    await evaluate(`${designButton('Undo')}.click()`);
    await delay(80);
    assert.deepEqual(await currentDesign(), beforeDoorResize, 'Undo restores the Door and its configuration.');
    console.log('PASS Door jambs: raw pointer placement at release, preserved settings, and one-step Undo.');
    const elevation = 'document.querySelector(\'[data-testid="opening-elevation"]\')';
    const elevationDialog = 'document.querySelector(\'[data-testid="opening-elevation-dialog"]\')';
    const snapControl = elevation + '.querySelector("select")';
    const gridControl = elevation + '.querySelector(\'input[type="checkbox"]\')';
    const gridPaint = elevation + '.querySelector("[data-elevation-grid]")';
    const chooseSnap = async metres => {
      await evaluate(`(()=>{
        const select = ${snapControl};
        const option = [...select.options].find(item => Math.abs(Number(item.value) - ${metres}) < 1e-9);
        if (!option) throw Error('Missing snap option at ' + ${metres} + ' metres');
        select.value = option.value;
        select.dispatchEvent(new Event('change', {bubbles: true}));
      })()`);
      assert(Math.abs(await evaluate('Number(' + snapControl + '.value)') - metres) < 1e-9);
    };
    const checkElevationGrid = async (wallLength, snapMetres) => {
      const grid = await evaluate(`(()=>{
        const section = ${elevation};
        const face = section.querySelector('[data-wall-face]');
        const pattern = section.querySelector('[data-elevation-grid-pattern]');
        const start = face.points[0], end = face.points[1];
        return {
          visible: Boolean(section.querySelector('[data-elevation-grid]')),
          originX: pattern.x.baseVal.value - start.x,
          originY: pattern.y.baseVal.value - start.y,
          gapX: pattern.width.baseVal.value,
          gapY: pattern.height.baseVal.value,
          pxPerMetre: Math.abs(end.x - start.x) / ${wallLength},
          spacing: Number(pattern.dataset.spacingMetres)
        };
      })()`);
      assert(grid.visible && Math.abs(grid.originX) < .001 && Math.abs(grid.originY) < .001, 'Grid starts at the Wall start and base.');
      assert(grid.gapX > 0 && Math.abs(grid.gapX - grid.gapY) < .001);
      assert(Math.abs(grid.gapX / grid.pxPerMetre - grid.spacing) < .00001, 'The visible grid spacing matches the scale on screen.');
      if (snapMetres) {
        const steps = grid.spacing / snapMetres;
        assert(steps >= .99999 && Math.abs(steps - Math.round(steps)) < .00001, 'Each grid line falls on a selectable snap position.');
      }
    };
    const clickElevationControl = async element => {
      await evaluate(element + '.scrollIntoView({block:"center"})');
      const position = await evaluate(`(()=>{
        const control = ${element};
        const bounds = control.getBoundingClientRect();
        const x = bounds.left + bounds.width / 2;
        const y = bounds.top + bounds.height / 2;
        return {x, y, hit: control.contains(document.elementFromPoint(x, y))};
      })()`);
      assert(position.hit, 'Pointer reaches the visible control: ' + element);
      for (const type of ['mousePressed', 'mouseReleased']) {
        await call('Input.dispatchMouseEvent', {type, x: position.x, y: position.y, button: 'left', clickCount: 1});
      }
    };
    const launchElevation = async container => {
      const trigger = container + '.querySelector(\'[data-testid="open-opening-elevation"]\')';
      await clickElevationControl(trigger);
      for (let i = 0; i < 20 && !await evaluate(`!!${elevationDialog}`); i++) await delay(40);
      await delay(220);
      assert(await evaluate(elevationDialog + '.contains(' + elevation + ')'), 'The Wall elevation is inside the overlay.');
      return trigger;
    };
    const fitButton = label => `[...${elevation}.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(label)})`;
    for (const kind of ['window', 'door']) {
      await evaluate(kind === 'window' ? 'window.__loadWindowLevelFixture(true)' : 'window.__loadHostedLevelFixture("door");window.__openDesignDetails("door")');
      await delay(80);
      const beforeShape = await currentDesign();
      const original = beforeShape.openings[0];
      assert.equal(original.kind, kind);
      assert(!await evaluate('!!'+elevationDialog), 'Selecting an opening preserves the workspace until its editor is requested.');
      if (kind === 'door') {
        await evaluate(`(()=>{
          const select = [...document.querySelectorAll('[data-testid="design-properties"] label')].find(label => label.textContent === 'Project Measurement Units').control;
          select.value = 'metric';
          select.dispatchEvent(new Event('change', {bubbles: true}));
        })()`);
      }
      const beforeGridWorkspace = await evaluate('window.__draft.workspace');
      const trigger = await launchElevation(kind === 'window' ? 'document.querySelector(\'[data-testid="design-properties-panel"]\')' : doorCard);
      assert.equal(await evaluate(fitButton('Fit Wall') + '.getAttribute("aria-pressed")'), 'true');
      const wallFace = await evaluate(`(()=>{
        const face = ${elevation}.querySelector('[data-wall-face="wall"]');
        const bounds = face.ownerSVGElement.getBoundingClientRect();
        const corners = Array.from(face.points, p => p.matrixTransform(face.getScreenCTM()));
        const [start, end, endTop, startTop] = corners;
        return {
          visible: corners.every(p => p.x >= bounds.left && p.x <= bounds.right && p.y >= bounds.top && p.y <= bounds.bottom),
          width: bounds.width,
          height: bounds.height,
          span: end.x - start.x,
          startHeight: start.y - startTop.y,
          endHeight: end.y - endTop.y,
          peers: [...${elevation}.querySelectorAll('[data-wall-opening]')].map(p => p.getAttribute('data-wall-opening')),
          selected: ${elevation}.querySelector('[data-selected-opening]').getAttribute('data-selected-opening')
        };
      })()`);
      assert(wallFace.visible && wallFace.span > 0, 'Both Wall endpoints, base and complete top are visible in the initial frame.');
      assert(wallFace.width > 550 && wallFace.height > 220, 'The desktop drawing area is larger than the compact Properties form.');
      assert.equal(wallFace.selected, original.id);
      assert.deepEqual(wallFace.peers, kind === 'window' ? ['neighbor-window'] : [], 'Only neighbors on the selected host are drawn.');
      const host = beforeShape.walls.find(wall => wall.id === original.wallId);
      const hostStart = beforeShape.nodes.find(node => node.id === host.start);
      const hostEnd = beforeShape.nodes.find(node => node.id === host.end);
      const wallLength = Math.hypot(hostEnd.x - hostStart.x, hostEnd.z - hostStart.z);
      assert(Math.abs(wallFace.startHeight / wallFace.span - host.height / wallLength) < .001);
      assert(Math.abs(wallFace.endHeight / wallFace.span - (host.endHeight ?? host.height) / wallLength) < .001, 'The face preserves the host slope and scale.');
      const chosenStep = kind === 'window' ? .0254 / 4 : .05;
      assert(Math.abs(await evaluate('Number(' + snapControl + '.value)') - gridStep) < 1e-9, 'The initial snap increment follows the Project even after switching units.');
      if (kind === 'window') {
        assert(await evaluate(gridControl + '.checked'), 'The Wall elevation starts with a visible grid.');
      } else {
        assert(!await evaluate(gridControl + '.checked'), 'Switching openings remembers the visibility choice.');
        await clickElevationControl(gridControl);
      }
      await checkElevationGrid(wallLength, gridStep);
      await chooseSnap(chosenStep);
      await checkElevationGrid(wallLength, chosenStep);
      if (kind === 'door') {
        await evaluate(fitButton('Fit Opening') + '.click()');
        assert.equal(await evaluate(fitButton('Fit Opening') + '.getAttribute("aria-pressed")'), 'true');
        await checkElevationGrid(wallLength, chosenStep);
      } else {
        await clickElevationControl(gridControl);
        assert(!await evaluate('!!' + gridPaint), 'Hiding grid lines preserves the selected snap setting.');
      }
      assert.deepEqual(await evaluate('window.__draft.workspace'), beforeGridWorkspace);
      assert.equal(await historySize(), 0);
      assert.deepEqual(await currentDesign(), beforeShape, 'Opening or zooming the elevation keeps the Design untouched.');
      const edge = elevation + '.querySelector(\'[data-opening-insert="2"]\')';
      const corners = elevation + '.querySelectorAll("[data-opening-corner]")';
      assert.equal(await evaluate(corners + '.length'), 4);
      const point = await evaluate(`(()=>{
        const edge = ${edge}, r = edge.getBoundingClientRect();
        const c0 = ${corners}[0].getBoundingClientRect(), c2 = ${corners}[2].getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        return {x, y, dy: Math.abs(c0.top - c2.top) * .4, hit: edge.contains(document.elementFromPoint(x,y))};
      })()`);
      assert(point.hit, 'The midpoint is reachable on the selected opening face.');
      if (kind === 'window') {
        await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 });
        await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
        await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 });
        assert.equal(await evaluate(corners + '.length'), 4, 'Escape cancels a pending point edit and keeps the overlay open.');
        assert.equal(await historySize(), 0);
      }
      await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 });
      assert.equal(await evaluate(corners + '.length'), 5, 'Pressing the midpoint previews the new corner.');
      await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y + point.dy, button: 'left', buttons: 1 });
      assert.equal(await evaluate(corners + '.length'), 5, 'Point edit remains previewed during drag.');
      assert.equal(await historySize(), 0, 'Dragging the inserted corner is one pending edit.');
      const releaseY = point.y + point.dy * (kind === 'window' ? 3 : 1);
      if (kind === 'window') {
        const lastValid = await evaluate('window.__designPreview.openings[0].outline');
        await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: releaseY, button: 'left', buttons: 1 });
        assert.deepEqual(await evaluate('window.__designPreview.openings[0].outline'), lastValid, 'Crossing the bottom edge retains the last valid shape.');
        assert(await evaluate(elevation + '.querySelector("[role=alert]")?.textContent.includes("cross")'));
      }
      await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: releaseY, button: 'left', clickCount: 1 });
      await delay(80);
      const shaped = await currentDesign();
      assert.equal(shaped.version, 16, kind + ' elevation after release: ' + await evaluate(elevation + '.innerText'));
      const { outline, ...fields } = shaped.openings[0];
      assert.deepEqual(fields, original, 'An interior top-edge edit preserves overall dimensions, settings and identity.');
      assert.deepEqual(shaped.openings.slice(1), beforeShape.openings.slice(1), 'Editing the selected opening preserves its neighbors.');
      assert.equal(outline.length, 5);
      assert(outline[3].z > 0 && outline[3].z < 1, 'The new corner forms an actual indentation.');
      assert.equal(await historySize(), 1);
      assert.equal(await evaluate('window.__draft.workspace.gridSnap'), true);
      const readout = await evaluate(elevation + '.querySelector("[data-opening-coordinates]").innerText');
      for (const [label, coordinate, raw] of [
        ['From Wall start', fields.offset + outline[3].x * fields.width, original.offset + original.width / 2],
        ['Above Wall base', fields.sill + outline[3].z * fields.height, original.sill + original.height * .6],
      ]) {
        const expected = Math.round(raw / chosenStep) * chosenStep;
        assert(Math.abs(coordinate - expected) < .000005, 'The corner snaps to the selected spacing measured from the Wall origin.');
        const measurement = kind === 'window' ? Number((expected / .0254).toFixed(2)) + ' in' : Number((expected * 100).toFixed(2)) + ' cm';
        assert(readout.includes(label + ' ' + measurement), 'The selected point reports its actual position in Project units.');
      }
      if (kind === 'window') {
        const corner = await evaluate(`(()=>{const r=${corners}[3].getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
        await rightClick(corner);
        const removeItem = "[...document.querySelectorAll('[role=menuitem]')].find(item=>item.textContent.trim()==='Remove Point')";
        for (let i = 0; i < 20 && !await evaluate('!!(' + removeItem + ')'); i++) await delay(40);
        await delay(150);
        await clickElevationControl(removeItem);
      } else {
        await evaluate(`[...${elevation}.querySelectorAll('button')].find(b=>b.textContent.trim()==='Remove Point').click()`);
      }
      await delay(60);
      assert.equal(await evaluate(corners + '.length'), 4);
      assert.equal(await historySize(), 2);
      if (kind === 'door') {
        await call('Input.dispatchKeyEvent', {type:'keyDown',key:'z',code:'KeyZ',modifiers:2});
        await delay(80);
        assert.deepEqual(await currentDesign(), shaped, 'Ctrl+Z in the Door overlay restores the last corner edit.');
        assert.equal(await evaluate(corners + '.length'), 5);
        await call('Input.dispatchKeyEvent', {type:'keyDown',key:'y',code:'KeyY',modifiers:2});
        await delay(80);
        assert.equal(await evaluate(corners + '.length'), 4);
        const beforeFreehand = await currentDesign();
        await chooseSnap(0);
        assert(await evaluate('!!' + gridPaint), 'A grid can remain visible during freehand editing.');
        assert.equal(await historySize(), 2);
        const target = await evaluate(`(()=>{
          const corner = ${corners}[2], bounds = corner.getBoundingClientRect();
          const face = ${elevation}.querySelector('[data-wall-face]');
          const [start, end] = Array.from(face.points, p => p.matrixTransform(face.getScreenCTM()));
          return {
            x: bounds.left + bounds.width / 2,
            y: bounds.top + bounds.height / 2,
            scale: (end.x - start.x) / ${wallLength}
          };
        })()`);
        const freeX = target.x - .031 * target.scale, freeY = target.y + .073 * target.scale;
        await call('Input.dispatchMouseEvent', {type:'mousePressed',x:target.x,y:target.y,button:'left',clickCount:1});
        await call('Input.dispatchMouseEvent', {type:'mouseMoved',x:freeX,y:freeY,button:'left',buttons:1});
        await call('Input.dispatchMouseEvent', {type:'mouseReleased',x:freeX,y:freeY,button:'left',clickCount:1});
        const edited = (await currentDesign()).openings[0];
        const corner = edited.outline[2];
        assert(Math.abs(edited.offset + corner.x * edited.width - (original.offset + original.width - .031)) < .001);
        assert(Math.abs(edited.sill + corner.z * edited.height - (original.sill + original.height - .073)) < .001);
        assert.equal(await historySize(), 3, 'Freehand pointer edits still use one Undo step.');
        await call('Input.dispatchKeyEvent', {type:'keyDown',key:'z',code:'KeyZ',modifiers:2});
        await delay(80);
        assert.deepEqual(await currentDesign(), beforeFreehand);
      }
      if (kind === 'window') await evaluate(elevationDialog + '.querySelector(\'[data-slot="dialog-close"]\').click()');
      else await call('Input.dispatchKeyEvent', {type:'keyDown',key:'Escape',code:'Escape'});
      await delay(220);
      assert(!await evaluate('!!'+elevationDialog), 'The overlay closes.');
      assert(await evaluate('document.activeElement==='+trigger), 'Focus returns to the launcher in the originating form.');
      if (kind === 'door') await evaluate(doorCard + '.querySelector(\'[aria-label="Close DetailsCard"]\').click()');
      await evaluate(`${designButton('Undo')}.click()`);
      await delay(60);
      assert.deepEqual(await currentDesign(), shaped);
    }
    console.log('PASS Window and Door outline overlays: Wall-aligned adaptive grid in both views, quarter-inch and 5 cm point snaps, freehand editing, independent visibility, context removal, focus return, and Undo.');
    await evaluate('window.__loadWindowLevelFixture(true)');
    await delay(80);
    await launchElevation('document.querySelector(\'[data-testid="design-properties-panel"]\')');
    assert(Math.abs(await evaluate('Number(' + snapControl + '.value)') - .0254 / 4) < 1e-9, 'Returning to an imperial opening restores its last snap increment.');
    await evaluate(elevationDialog + '.querySelector(\'[data-slot="dialog-close"]\').click()');
    await delay(220);
    await evaluate('window.__loadReversedElevationFixture()');
    await delay(100);
    const reversedDesign = await currentDesign();
    const reversedProperties = 'document.querySelector(\'[data-testid="design-properties-panel"]\')';
    const planOrder = await evaluate(`(()=>{
      const center=id=>{
        const rect=document.querySelector('[data-entity="'+id+'"] polygon').getBoundingClientRect();
        return rect.left+rect.width/2;
      };
      return Math.sign(center('high-window')-center('low-window'));
    })()`);
    assert.equal(planOrder, -1, 'The plan shows the Window near the high end on the left.');
    const checkReversedElevation = async (direction, fullWall) => {
      const profile = await evaluate(`(()=>{
        const section=${elevation}, face=section.querySelector('[data-wall-face="reversed-wall"]');
        const [start,end,endTop,startTop]=Array.from(face.points,p=>p.matrixTransform(face.getScreenCTM()));
        const center=polygon=>polygon.getBoundingClientRect().left+polygon.getBoundingClientRect().width/2;
        const startLabel=[...section.querySelectorAll('svg text')].find(text=>text.textContent==='Start (0)');
        const selected=section.querySelector('[data-selected-opening="high-window"]');
        const neighbor=section.querySelector('[data-wall-opening="low-window"]');
        return {
          span:end.x-start.x,
          startHeight:start.y-startTop.y,
          endHeight:end.y-endTop.y,
          selectedOffset:center(selected)-start.x,
          neighborOffset:center(neighbor)-start.x,
          startLabelX:startLabel?startLabel.getBBox().x+startLabel.getBBox().width/2:null,
          startX:face.points[0].x,
          endX:face.points[1].x
        };
      })()`);
      assert.equal(Math.sign(profile.span), direction, 'The Wall rises toward the same side as the high-end Window.');
      const pixelsPerInch = Math.abs(profile.span) / 168;
      assert(Math.abs(profile.startHeight) < .01 && Math.abs(profile.endHeight / pixelsPerInch - 84) < .001, 'The Wall rises from 0 to 84 inches over its 168-inch span.');
      assert(Math.abs(profile.selectedOffset / pixelsPerInch - direction * 143.25) < .001);
      assert(Math.abs(profile.neighborOffset / pixelsPerInch - direction * 98) < .001, 'Both Windows keep their measured offsets on the same Wall face.');
      if (fullWall) {
        assert(profile.startLabelX !== null && Math.abs(profile.startLabelX - profile.startX) < Math.abs(profile.startLabelX - profile.endX), 'Start (0) identifies the correct physical end.');
      }
      await checkElevationGrid(168 * .0254, .0254 / 4);
      return pixelsPerInch;
    };
    await launchElevation(reversedProperties);
    await chooseSnap(.0254 / 4);
    await checkReversedElevation(planOrder, true);
    await evaluate('window.__elevationCamera={cameraPosition:{x:2,y:1,z:-8},cameraTarget:{x:2,y:1,z:0}}');
    await evaluate(fitButton('Fit Opening') + '.click()');
    const pixelsPerInch = await checkReversedElevation(planOrder, false);
    const midpoint = await evaluate(`(()=>{
      const edge=${elevation}.querySelector('[data-opening-insert="2"]');
      const rect=edge.getBoundingClientRect();
      return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};
    })()`);
    const movedPoint = {x:midpoint.x - 7 * pixelsPerInch, y:midpoint.y + 6 * pixelsPerInch};
    await call('Input.dispatchMouseEvent', {type:'mousePressed',...midpoint,button:'left',clickCount:1});
    await call('Input.dispatchMouseEvent', {type:'mouseMoved',...movedPoint,button:'left',buttons:1});
    await call('Input.dispatchMouseEvent', {type:'mouseReleased',...movedPoint,button:'left',clickCount:1});
    const movedWindow = (await currentDesign()).openings[0];
    assert.equal(movedWindow.outline?.length, 5, 'Dragging the upper midpoint inserts a fifth corner.');
    const editedPoint = movedWindow.outline[3];
    assert(Math.abs((movedWindow.offset + editedPoint.x * movedWindow.width) / .0254 - 150.25) < .001, 'Dragging left increases the distance from the right-hand Wall start.');
    assert(Math.abs((movedWindow.sill + editedPoint.z * movedWindow.height) / .0254 - 46) < .001, 'Dragging down decreases the height above the Wall base.');
    assert.equal(await historySize(), 1);
    await call('Input.dispatchKeyEvent', {type:'keyDown',key:'z',code:'KeyZ',modifiers:2});
    await delay(80);
    assert.deepEqual(await currentDesign(), reversedDesign, 'Undo restores the original Wall and both rectangular Windows.');
    await evaluate(elevationDialog + '.querySelector(\'[data-slot="dialog-close"]\').click()');
    await delay(220);
    await launchElevation(reversedProperties);
    await checkReversedElevation(-planOrder, true);
    await evaluate(fitButton('Fit Opening') + '.click()');
    await checkReversedElevation(-planOrder, false);
    assert.equal(await historySize(), 0, 'Inspecting the opposite face leaves Design history untouched.');
    await evaluate(elevationDialog + '.querySelector(\'[data-slot="dialog-close"]\').click();delete window.__elevationCamera');
    await delay(220);
    console.log('PASS reversed sloped Wall: plan fallback, opposite Scene camera, both fit modes, physical Window positions, mirrored point drag, and Undo.');
    await call('Emulation.setDeviceMetricsOverride', { width: 375, height: 667, deviceScaleFactor: 1, mobile: false });
    await evaluate('window.__loadWindowLevelFixture(true);window.__readOnly(true);window.__openDesignDetails("source-window")');
    await delay(120);
    const windowCard = 'document.querySelector(\'[aria-label="Window DetailsCard"]\')';
    await launchElevation(windowCard);
    assert(await evaluate('!!' + gridPaint), 'Read-only inspection shows the grid.');
    await clickElevationControl(gridControl);
    assert(!await evaluate('!!' + gridPaint), 'Read-only inspection can hide its grid without creating a Design edit.');
    const mobileElevation = await evaluate(`(()=>{
      const dialog=${elevationDialog}.getBoundingClientRect(),face=${elevation}.querySelector('[data-wall-face]').getBoundingClientRect();
      return {
        fits:dialog.left>=0 && dialog.right<=innerWidth && dialog.top>=0 && dialog.bottom<=innerHeight,
        showsWall:face.left>=dialog.left && face.right<=dialog.right && face.top>=dialog.top && face.bottom<=dialog.bottom,
        handles:${elevation}.querySelectorAll('[data-opening-corner],[data-opening-insert]').length
      };
    })()`);
    assert.deepEqual(mobileElevation, { fits: true, showsWall: true, handles: 0 }, 'The read-only overlay and Wall fit on a phone with no editing handles.');
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    await delay(220);
    assert.equal(await historySize(), 0);
    await evaluate(`${windowCard}.querySelector('[aria-label="Close DetailsCard"]').click();window.__readOnly(false)`);
    console.log('PASS read-only Window inspection and full Wall elevation at 375px.');
    await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 844, deviceScaleFactor: 1, mobile: false });
    await evaluate('window.__loadLevelFixture();window.__selectWall()');
    await delay(80);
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
      await evaluate(`(() => {
        const panel = document.querySelector('[data-testid="design-properties-panel"]');
        const collapse = panel.querySelector('[aria-label="Collapse Design Properties"]');
        window.__propertiesBeforeCollapse = { panel, height: panel.getBoundingClientRect().height, field: panel.querySelector('input[aria-label="Height (in)"]') };
        collapse.click();
      })()`);
      assert(await evaluate(`(() => {
        const { panel, height, field } = window.__propertiesBeforeCollapse;
        const expand = panel.querySelector('[aria-label="Expand Design Properties"]');
        const controls = document.getElementById(expand.getAttribute('aria-controls'));
        return panel.isConnected && field.isConnected && controls.contains(field) && controls.hidden
          && getComputedStyle(controls).display === 'none' && expand.getAttribute('aria-expanded') === 'false'
          && panel.getBoundingClientRect().height < height;
      })()`), 'Collapsed Design Properties retains its header and form at ' + width);
      await evaluate(width > 896
        ? `document.querySelector('[aria-label="Expand Design Properties"]').click()`
        : `document.querySelector('button[aria-controls="design-properties-15"]').click()`);
      await delay(80);
      if (width <= 896) assert.equal(await evaluate('document.activeElement.id'), 'design-properties-15');
      assert(await evaluate(`(() => {
        const { panel, field } = window.__propertiesBeforeCollapse;
        const collapse = panel.querySelector('[aria-label="Collapse Design Properties"]');
        const controls = document.getElementById(collapse.getAttribute('aria-controls'));
        const actions = [...panel.querySelectorAll('button, [data-slot="button"]')].filter(button => button.getClientRects().length > 0);
        return !controls.hidden && field.getClientRects().length > 0 && collapse.getAttribute('aria-expanded') === 'true'
          && actions.length > 1 && actions.every(button => getComputedStyle(button).fontSize === '12px');
      })()`), 'Expanded Design Properties keeps the same field and uses 12px buttons at ' + width);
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
    assert(await evaluate(`${designProperties}.querySelector('button[aria-label="Choose color"]').matches(':disabled')`), 'Read-only Properties disable the color picker.');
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
    await call('Emulation.setDeviceMetricsOverride', { width: 375, height: 667, deviceScaleFactor: 1, mobile: false });
    await call('Page.reload');
    for (let i = 0; i < 40 && !await evaluate('!!document.querySelector(\'[data-testid="project-scene-workspace"]\')'); i++) await delay(50);
    await evaluate('window.__showWorkspaceFixture()');
    for (let i = 0; i < 40 && !await evaluate('!!window.__draft'); i++) await delay(50);
    await evaluate('window.__selectWall()');
    await delay(80);
    await evaluate(`document.querySelector('button[aria-controls="design-properties-15"]').click()`);
    await openColorPicker(designProperties);
    const pickerFits = await evaluate(`(()=>{const rect=${colorDialog}.getBoundingClientRect();return rect.left>=0&&rect.right<=innerWidth&&rect.top>=0&&rect.bottom<=innerHeight})()`);
    assert(pickerFits, 'The color picker fits the 375-pixel mobile viewport.');
    await evaluate(`${swatch('Saved colors', roofColor)}.click()`);
    await evaluate(`${pickerButton('Remove saved color')}.click()`);
    assert(!await evaluate(`!!${swatch('Saved colors', roofColor)}`), 'The swatch persists across reload and can be removed.');
    await dismissColorPicker('Cancel');
    console.log('PASS Saved Design colors survive a page reload and can be removed independently of the Design.');
  } finally { await send('Browser.close').catch(() => {}); child.kill(); }
}
const timeout = setTimeout(() => { console.error('Mobile panel fixture timeout: ' + temp); child?.kill(); process.exit(1); }, 60000);
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => clearTimeout(timeout));
