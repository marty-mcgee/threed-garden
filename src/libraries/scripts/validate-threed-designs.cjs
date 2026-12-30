// Execute actual Project snapshot transaction, loader, editor state and geometry with mocked persistence.
require('./validate-threed-design-plan-pointer.cjs');
require('./validate-design-properties-status.cjs');
require('./validate-threed-design-legacy-import.cjs');
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
function load(file, deps = {}) {
 const exports = {};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText,
  { exports, Buffer, TextEncoder, URL, Date, AbortController, crypto: require('node:crypto').webcrypto, console, require(name) { assert(name in deps, name); return deps[name]; } }); return exports;
}
const root = 'src/libraries/services/threed/design/';
const sceneUnits = load('src/libraries/services/threed/scene-units.ts');
const measurementUnits = load('src/libraries/services/project/measurement-units.ts', {'../threed/scene-units':sceneUnits});
const metaTags = load('src/libraries/config/meta-tags.ts', { './module-appearance': load('src/libraries/config/module-appearance.ts', { '@/libraries/utils/input-validation': require('../utils/input-validation.ts') }), '@/libraries/utils/input-validation': require('../utils/input-validation.ts')});
const { confirmsProjectMarkerSnapshot } = require('../services/threed/markers/project-marker-snapshot-core.ts');
const viewStateCore = require('../services/threed/markers/project-view-state-core.ts');
const terrainCore = require('../services/threed/terrains/terrain-core.ts');
const configuration = load('src/libraries/services/project/configuration.ts', {'@/libraries/config/meta-tags':metaTags,'./measurement-units':measurementUnits,'../threed/markers/project-view-state-core':viewStateCore});
const document = load(root+'document.ts', {'../scene-units':sceneUnits}), history = load(root+'history.ts', {'./document':document});
const workspace = load(root+'workspace-state.ts');
const architecture = load(root+'project-architecture.ts', {'./document':document,'./history':history,'./workspace-state':workspace});
const source = document.validateDesign({...document.newDesign(), nodes:[{id:'a',x:0,z:0},{id:'b',x:3.048,z:0},{id:'c',x:3.048,z:3.048},{id:'d',x:0,z:3.048}],
 walls:[['a','b'],['b','c'],['c','d'],['d','a']].map(([start,end],i)=>({id:'w'+i,levelId:'ground',start,end,height:2.4384,thickness:.1524,elevation:0})),
 floors:[{id:'floor',levelId:'ground',vertices:['a','b','c','d'],thickness:.1524,elevation:0}],
 openings:[{id:'door',wallId:'w0',kind:'door',offset:.3048,width:.9144,height:2.032,sill:0}]});
const captured={version:1,document:source};
assert(!architecture.architectureIsDirty(architecture.projectArchitectureDraft()), 'A new empty draft must be clean before hydration; otherwise Dashboard refuses to restore saved architecture.');
const properties = load(root+'object-properties.ts', {'./document':document});
const navigation = load(root+'plan-navigation.ts', {'./document':document});
const inventory = load(root+'asset-inventory.ts', {'./document':document,'./object-properties':properties});
const complete = document.validateDesign({...source, roofs:[{id:'roof',levelId:'ground',vertices:['a','b','c','d'],kind:'flat',pitch:0,direction:0,thickness:.1524,elevation:2.4384}],
 roofOpenings:[{id:'skylight',roofId:'roof',kind:'skylight',along:.4,across:.4,width:.6,length:.8},{id:'cutout',roofId:'roof',kind:'cutout',along:1.5,across:.4,width:.6,length:.8}],
 openings:[...source.openings,{id:'window',wallId:'w2',kind:'window',offset:.4,width:.6,height:.6,sill:1}]});
const assets = inventory.architectureAssets(complete);
{
  const { materialQuantities, formatQuantity } = load(root + 'material-quantities.ts', {
    './document': document,
    '../scene-units': sceneUnits,
  });
  const total = (doc, label, level) => materialQuantities(doc, level).find(row => row.label === label)?.total;
  const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' vs ' + expected);
  const area = 3.048 ** 2;
  assert.equal(formatQuantity(total(complete, 'Floor area'), 2, 'imperial'), '100.00 ft²');
  assert.equal(formatQuantity(total(complete, 'Floor volume'), 3, 'imperial'), '50.00 ft³');
  assert.equal(formatQuantity(total(complete, 'Wall length'), 1, 'metric'), '12.19 m');
  close(total(complete, 'Net roof area'), area - 2 * .6 * .8);
  const walls = 4 * 3.048 * 2.4384 - .9144 * 2.032 - .6 ** 2;
  close(total(complete, 'Wall volume'), walls * .1524);
  for (const label of ['Doors', 'Windows', 'Skylights']) assert.equal(total(complete, label), 1);
  const edited = history.commitDesign(history.designHistory(complete), {
    ...complete,
    version: 6,
    nodes: [
      ...complete.nodes,
      ...complete.nodes.map(node => ({
        ...node,
        id: 'upper-' + node.id,
      })),
    ],
    levels: [
      ...complete.levels,
      {
        id: 'upper',
        name: 'Upper',
        elevation: 4,
      },
    ],
    walls: complete.walls.map(wall => ({
      ...wall,
      endHeight: 3,
    })),
    roofs: complete.roofs.map(roof => ({
      ...roof,
      vertices: roof.vertices.map(id => 'upper-' + id),
      levelId: 'upper',
      kind: 'gable',
      pitch: 9,
    })),
  });
  const roof = 'Net roof area';
  close(total(edited.present, 'Net wall area · one face'), walls + 4 * 3.048 * (3 - 2.4384) / 2);
  assert.equal(total(edited.present, roof, 'ground'), undefined);
  assert.equal(total(edited.present, 'Skylights', 'upper'), 1);
  close(total(edited.present, roof, 'upper'), (area - .96) * 1.25);
  const undone = history.undoDesign(edited);
  close(total(undone.present, roof), area - .96);
  close(total(history.redoDesign(undone).present, roof), (area - .96) * 1.25);
  assert.equal(materialQuantities(document.newDesign()).length, 0);
}
assert.equal(assets.length,10);assert.equal(new Set(assets.map(a=>a.id)).size,10);
assert.deepEqual(Array.from(new Set(assets.map(a=>a.type))).sort(),['Door','Floor','Roof','Roof Cutout','Skylight','Wall','Window']);
assert.equal(inventory.architectureAssets(complete,'skylight')[0].id,'skylight');
assert.equal(inventory.architectureAssets(complete,'ground').length,10);
assert.equal(inventory.architectureAssets(complete,'Architecture').length,10);
assert.equal(inventory.architectureAssets(complete,'not a match').length,0);
assert.equal(inventory.architectureAssets(complete,'window')[0].levelId,'ground');
assert.equal(inventory.architectureAssets({...complete,walls:complete.walls.map(w=>w.id==='w0'?{...w,height:3}:w)}).find(a=>a.id==='w0').position.y,1.5);
const resizedWallAsset = properties.editObject(source,'w0',{field:'length',value:4});
assert.notEqual(inventory.architectureAssets(resizedWallAsset)[0].dimensions,inventory.architectureAssets(source)[0].dimensions);
let removed = document.removeEntity(complete,'roof');
assert.equal(inventory.architectureAssets(removed).length,7,'Roof deletion removes hosted cutout/skylight inventory entries.');
const invalidSelection={...architecture.projectArchitectureDraft({version:1,document:removed}),selected:'skylight',workspace:{...workspace.defaultDesignWorkspace(),selectedEntityId:'skylight'}};
assert.equal(architecture.reconcileArchitectureSelection(invalidSelection).selected,null);
assert.equal(architecture.reconcileArchitectureSelection(invalidSelection).workspace.selectedEntityId,null);
// Execute real Assets row callbacks and selected-state rendering without browser/persistence.
const jsx=(type,props)=>({type,props});
const section=load('src/components/map/panels/ArchitectureAssetsSection.tsx',{
 'react/jsx-runtime':{jsx,jsxs:jsx},'lucide-react':{Building2:'icon',Crosshair:'icon'},
 '@/components/map/details/PersistentDetails':{PersistentDetails:'details'},
 '@/components/threed/design/DesignAction':{DesignAction:'action'},
});
function flatten(tree){if(!tree||typeof tree!=='object')return [];return [tree,...[tree.props?.children].flat(Infinity).flatMap(flatten)];}
let selectedAsset,locatedAsset;
const rows=flatten(section.ArchitectureAssetsSection({assets,selectedId:'w0',locateAvailable:true,onSelect:id=>selectedAsset=id,onLocate:id=>locatedAsset=id}));
const selectedRow=rows.find(n=>n.type==='button'&&n.props['aria-pressed']);assert(selectedRow);selectedRow.props.onClick();assert.equal(selectedAsset,'w0');
rows.find(n=>n.type==='action'&&n.props.label==='Locate Wall w0').props.onClick();assert.equal(locatedAsset,'w0');
const disabledRows=flatten(section.ArchitectureAssetsSection({assets,locateAvailable:false,onSelect:()=>{},onLocate:()=>{}}));assert(disabledRows.filter(n=>n.type==='action').every(n=>n.props.disabled));
console.log('PASS: Derived architecture Assets types/search/dimensions/selection/cascading deletion and actual row callbacks.');

const moved = properties.editObject(source,'floor',{field:'x',value:6.096});
assert.equal(moved.floors[0].id,'floor');assert.deepEqual(moved.nodes.map(n=>n.id),source.nodes.map(n=>n.id));
assert.equal(moved.nodes[0].x,4.572);assert.equal(moved.openings[0].wallId,'w0');
assert.equal(source.nodes[0].x,0,'Property edits must not mutate the prior history entry.');
const rotated = properties.editObject(source,'floor',{field:'rotation',value:90});
assert(Math.abs(properties.objectProperties(rotated,'floor').rotation-90)<.001);
const resized = properties.editObject(source,'floor',{field:'width',value:6.096});assert.equal(properties.objectProperties(resized,'floor').width,6.096);
assert.throws(()=>properties.editObject(source,'floor',{field:'depth',value:0}));
assert.throws(()=>properties.editObject(source,'w0',{field:'length',value:.5}),'Hosted door must reject an invalid short wall atomically.');
const flipped = properties.editObject(source,'floor',{field:'flipX'});assert.equal(flipped.nodes[0].x,3.048);
const withRoof = document.validateDesign({...source,roofs:[{id:'roof',levelId:'ground',vertices:['a','b','c','d'],kind:'flat',pitch:0,direction:0,thickness:.1524,elevation:2.4384}],roofOpenings:[{id:'hole',roofId:'roof',kind:'cutout',along:.5,across:.5,width:.254,length:.254}]});
for(const edit of [{field:'rotation',value:90},{field:'flipX'},{field:'flipZ'},{field:'x',value:6.096}]) {
 const transformed=properties.editObject(withRoof,'roof',edit);assert.equal(transformed.roofOpenings[0].roofId,'roof');
 assert(Math.abs(properties.entityPoints(transformed,'hole')[1].x-properties.entityPoints(transformed,'hole')[0].x) <= .255);
}
assert.throws(()=>properties.editObject(withRoof,'roof',{field:'width',value:6.096}),/Roof-frame/);
const v={x:80,y:80,scale:45},cursor={x:217,y:139},world=document.screenToPlan(cursor,v),zoom=navigation.zoomPlan(v,cursor,-350);
assert(Math.abs(document.screenToPlan(cursor,zoom).x-world.x)<1e-10);assert(Math.abs(document.screenToPlan(cursor,zoom).z-world.z)<1e-10);
for(const size of [{width:600,height:400},{width:310,height:200}]) {
 const frame=navigation.framePlan(properties.entityPoints(source,'door'),size);assert(frame);
 for(const p of properties.entityPoints(source,'door')){assert(p.x*frame.scale+frame.x>navigation.RULER_SIZE);assert(p.x*frame.scale+frame.x<size.width);assert(p.z*frame.scale+frame.y>navigation.RULER_SIZE);assert(p.z*frame.scale+frame.y<size.height);}
 for(const origin of [80,-137,zoom.x])for(const tick of navigation.rulerTicks(origin,zoom.scale,size.width)) {
  assert(Math.abs((tick.pixel-origin)/zoom.scale-tick.world)<1e-9);assert(tick.pixel>=navigation.RULER_SIZE-.001);assert(tick.pixel<=size.width+.001);
  assert(Math.abs(tick.world/(navigation.gridFeet(zoom.scale)*12*document.INCH)-Math.round(tick.world/(navigation.gridFeet(zoom.scale)*12*document.INCH)))<1e-9);
 }
}
console.log('PASS: immutable selected-object position/size/rotation/flip, stable shared corners/hosted openings, atomic rejection, roof-opening transform frames, pointer-centered zoom, selection framing and world-aligned Imperial ruler/grid ticks at resized bounds.');
{
  const grid = load(root + 'opening-elevation-grid.ts', { './document': document });
  for (const units of ['imperial', 'metric']) {
    const options = grid.openingSnapOptions(units);
    assert.equal(options[0].metres, 0);
    assert(options.some(option => option.metres === grid.defaultOpeningSnapMetres));
    for (const { metres } of options) {
      for (const scale of [0.1, 36, 240, 20000]) {
        const visible = grid.openingGridSpacing(units, metres, scale);
        assert(visible.metres * scale >= 14 - 1e-8, 'Lines stay legible on long Walls and at close range.');
        if (metres) {
          const multiple = visible.metres / metres;
          assert(Math.abs(multiple - Math.round(multiple)) < 1e-8, 'Every visible line falls on a snap increment.');
        }
      }
    }
  }
  assert.equal(grid.formatElevationCoordinate(1.25 * document.INCH, 'imperial'), '1.25 in');
  assert.equal(grid.formatElevationCoordinate(0.1524, 'metric'), '15.24 cm');
}
let draft=architecture.projectArchitectureDraft(); draft={...draft,history:history.commitDesign(draft.history,source),selected:'door'};
assert(architecture.architectureIsDirty(draft));
const newer={...draft,history:history.commitDesign(draft.history,{...source,name:'Edited during Save'})};
const acknowledged=architecture.acknowledgeArchitecture(newer,captured);
assert.equal(acknowledged.history.present.name,'Edited during Save');assert(architecture.architectureIsDirty(acknowledged));assert.equal(acknowledged.selected,'door');
let n=0;const imported=architecture.importProjectArchitecture(source,source,'merge',()=> 'import'+(++n));
assert.equal(imported.walls.length,8);assert.equal(imported.floors.length,2);assert.notEqual(imported.openings[1].wallId,source.openings[0].wallId);
assert.equal(imported.levels[1].name,'Ground (2)');
const replaced=architecture.importProjectArchitecture(source,source,'replace',()=> 'replace'+(++n));assert.equal(replaced.walls.length,4);assert.notEqual(replaced.walls[0].id,'w0');
for(const bad of [{...source,userId:'other',projectId:99},{...source,walls:[{...source.walls[0],id:123}]},{...source,openings:[{...source.openings[0],wallId:'missing'}]}])assert.throws(()=>architecture.importProjectArchitecture(source,bad,'replace',()=> 'bad'+(++n)));
assert.throws(()=>architecture.parseProjectArchitecture({...captured,userId:'other'}));
const estimateContract = load(root + 'estimate-contract.ts');
const session=load('src/libraries/services/map/threed-project-session-core.ts',{
 '../threed/design/estimate-contract': estimateContract,
 '../threed/design/project-architecture':architecture,
 '@/libraries/services/threed/terrains/terrain-core': terrainCore,
});
async function checkStaleLoads(){
 const pending=[];const loader=load('src/components/map/hooks/useThreeDProjectSessionLoader.ts',{
 'react':{useRef:value=>({current:value}),useState:value=>[value,()=>{}],useCallback:fn=>fn,useEffect:()=>{}},
 '@/libraries/services/map/threed-project-session-core':{fetchThreeDProjectSession:(id,signal)=>new Promise(resolve=>pending.push({id,signal,resolve}))},
 });
 const hooks=loader.useThreeDProjectSessionLoader(),outcomes=[];
 const old=hooks.loadProjectSession('15',result=>outcomes.push(result));hooks.beginProjectTransition();assert(pending[0].signal.aborted);
 pending[0].resolve({success:true,session:{projectName:'old'}});await old;assert.equal(outcomes.length,0,'Transition immediately invalidates old Project loads, before the next effect.');
 const next=hooks.loadProjectSession('16',result=>outcomes.push(result));pending[1].resolve({success:true,session:{projectName:'new'}});await next;
 assert.equal(outcomes.length,1);assert.equal(outcomes[0].session.projectName,'new');
}
for (const view of [null, '', 'unknown']) assert.equal(viewStateCore.resolveSceneViewMode(view), 'design');
for (const view of ['design', '2d', '3d', 'combined']) assert.equal(viewStateCore.resolveSceneViewMode(view), view);
// Execute the actual Dashboard mode callback, including busy-transition cancellation.
const sceneSource = fs.readFileSync('src/app/dashboard/scene/SceneWorkspace.tsx', 'utf8');
const sceneAst = ts.createSourceFile('page.tsx', sceneSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let modeCallback, modeHandler;
function findMode(node) {
  if (ts.isJsxAttribute(node) && node.name.getText(sceneAst) === 'onViewModeChange') modeCallback = node.initializer.expression.getText(sceneAst);
  if (ts.isFunctionDeclaration(node) && node.name?.text === 'handleViewModeChange') modeHandler = node.getText(sceneAst);
  ts.forEachChild(node, findMode);
}
findMode(sceneAst);
assert.equal(modeCallback, 'handleViewModeChange');
assert(modeHandler);
const calls = []; let allowTransition = false;
const changeMode = vm.runInNewContext(ts.transpileModule(`(${modeHandler})`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText, {
  Event, URL,
  window: { dispatchEvent(event) { calls.push(event.type); return event.type !== 'threed:design:transition' || allowTransition; }, location: { href: 'http://local/dashboard/scene?projectId=15' }, history: { state: {}, replaceState(state, title, url) { calls.push(url.searchParams.get('view')); } } },
  cancelActiveSceneOperation: () => calls.push('cancel'), setControlledCharacterId: id => calls.push(['control', id]), setLiveControlledCharacterPosition: position => calls.push(['position', position]),
  groundMapInspector: { setOpen: open => calls.push(['ground map', open]) },
  transform: { cancel: () => calls.push('transform') },
  setIsSceneAddMenuOpen: open => calls.push(['add menu', open]),
  setViewMode: mode => calls.push(['mode', mode]),
});
changeMode('design'); assert.equal(calls.length, 1, 'Busy editor must prevent the entire transition.');
calls.length = 0; allowTransition = true; changeMode('design');
assert(calls.includes('cancel')); assert(calls.includes('threed:design:entered')); assert(calls.includes('design')); assert.deepEqual(calls.at(-1), ['mode', 'design']);
calls.length = 0;
changeMode('2d');
assert.deepEqual(calls, ['threed:design:transition', '2d', ['ground map', false], 'transform', ['add menu', false], ['mode', '2d']]);
const react = require('react');
const toolbar = load('src/components/map/header/ProjectSceneToolbar.tsx', {
  './useToolbarMenuBounds': { useToolbarMenuBounds: () => ({ ref: null, style: undefined }) },
  '@/components/map/panels/ProjectMultimediaOverlay': { ProjectMultimediaToolbarButton: 'multimedia-button' },
  'react/jsx-runtime': require('react/jsx-runtime'), 'lucide-react': new Proxy({}, { get: () => 'svg' }),
  '@/components/map/panels/SceneOperationStatus': { SceneOperationStatus: 'status' }, '@/components/ui/button': { Button: 'button' },
  '@/components/ui/dropdown-menu': { DropdownMenu: 'menu', DropdownMenuContent: 'menu-content', DropdownMenuItem: 'menu-item', DropdownMenuTrigger: 'menu-trigger' },
  '@/components/ui/tooltip': { Tooltip: 'tooltip', TooltipContent: 'tooltip-content', TooltipProvider: 'tooltip-provider', TooltipTrigger: 'tooltip-trigger' },
});
const elements = []; function walk(element) { if (!react.isValidElement(element)) return; elements.push(element); react.Children.forEach(element.props.children, walk); }
walk(toolbar.ProjectSceneToolbar({ canEditProject: true, selectedProjectId: '15', viewMode: 'design', onViewModeChange: mode => calls.push(mode), presentationComplete: true, projectAssetCount: 0 }));
const modeButtons = elements.filter(element => element.type === 'button' && 'aria-pressed' in element.props);
assert.equal(modeButtons.length, 4, 'All four view modes must be reachable from the toolbar.');
const designButton = modeButtons.find(button => button.props['aria-label'] === 'ThreeD Design View'); assert(designButton.props['aria-pressed']);
designButton.props.onClick(); assert.equal(calls.at(-1), 'design');
assert(elements.some(element => element.props.id === 'project-environment-controls-host' && !element.props.hidden), 'Design mode keeps the environment portal available.');
assert(elements.some(element => element.props['aria-label'] === 'Project Assets'));
assert(elements.some(element => element.type === 'menu'));
assert(elements.some(element => element.type === 'button' && react.Children.toArray(element.props.children).includes('Add')));
assert(elements.some(element => element.props['aria-label'] === 'Save ThreeD Project'), 'Design mode must use the existing Project Save control.');
const previewToolbar = toolbar.ProjectSceneToolbar({ canEditProject: true, selectedProjectId: '15', viewMode: 'design', onViewModeChange() {}, presentationComplete: true, projectAssetCount: 0, multimediaOpen: true, onToggleMultimedia: () => calls.push('project-multimedia') });
elements.length = 0; walk(previewToolbar);
const multimediaButton = elements.find(element => element.type === 'multimedia-button');
assert(multimediaButton && multimediaButton.props.open, 'Project Multimedia is reachable without Model selection');
multimediaButton.props.onClick(); assert.equal(calls.at(-1), 'project-multimedia');

// Execute the actual separator events with native-shaped pointer capture and keyboard doubles.
const divider = load('src/components/map/panels/ScenePanelDivider.tsx', {'react': {useRef:()=>({current:null})}, 'react/jsx-runtime':require('react/jsx-runtime')});
for(const axis of ['horizontal','vertical']){
 let value=50;const captures=new Set();const target={setPointerCapture:id=>captures.add(id),hasPointerCapture:id=>captures.has(id),releasePointerCapture:id=>captures.delete(id)};
 const panel=divider.ScenePanelDivider({containerRef:{current:{getBoundingClientRect:()=>({left:100,top:40,width:1000,height:500})}},value,onChange:next=>value=next,axis,label:'Resize panels'});
 assert.equal(panel.props.role,'separator');assert.equal(panel.props.tabIndex,0);
 panel.props.onPointerDown({button:0,pointerId:7,currentTarget:target,preventDefault(){}});
 panel.props.onPointerMove({pointerId:7,clientX:750,clientY:365});assert.equal(value,65);
 panel.props.onPointerMove({pointerId:8,clientX:0,clientY:0});assert.equal(value,65,'Other pointers cannot resize.');
 panel.props.onPointerMove({pointerId:7,clientX:5000,clientY:5000});assert.equal(value,80);
 panel.props.onPointerUp({pointerId:7,currentTarget:target});assert.equal(captures.size,0);
 panel.props.onPointerMove({pointerId:7,clientX:100,clientY:40});assert.equal(value,80,'Released drag must stop.');
 panel.props.onKeyDown({key:axis==='horizontal'?'ArrowLeft':'ArrowUp',preventDefault(){}});assert.equal(value,48);
 panel.props.onKeyDown({key:'Home',preventDefault(){}});assert.equal(value,20);
 panel.props.onKeyDown({key:'End',preventDefault(){}});assert.equal(value,80);panel.props.onDoubleClick();assert.equal(value,50);
}
const action = load('src/components/threed/design/DesignAction.tsx', {'react/jsx-runtime':require('react/jsx-runtime'),'@/components/ui/button':{Button:'button'},'@/components/ui/tooltip':{Tooltip:'tooltip',TooltipProvider:'provider',TooltipTrigger:'trigger',TooltipContent:'content'}});
elements.length=0;walk(action.DesignAction({label:'Wall',children:react.createElement('svg'),'aria-pressed':true}));
assert(elements.some(e=>e.type==='button'&&e.props['aria-label']==='Wall'&&e.props['aria-pressed']));assert(elements.some(e=>e.type==='content'&&e.props.children==='Wall'));

// Run the actual Project-keyed edit callback for two Projects, including a read-only context.
let editSource;
function findEdit(node){if(ts.isVariableDeclaration(node)&&node.name.getText(sceneAst)==='changeArchitecture')editSource=node.initializer.arguments[0].getText(sceneAst);ts.forEachChild(node,findEdit);}findEdit(sceneAst);
const frames = [];
const editContext={
  viewMode: 'design',
  setTourFrameRequest: request => frames.push(request),
  reconcileArchitectureSelection:architecture.reconcileArchitectureSelection,canEditProject:true,loading:false,selectedProjectId:'15',architectureDrafts:{current:new Map([['15',draft],['16',architecture.projectArchitectureDraft()]])},renderArchitecture:()=>{}};
const edit=vm.runInNewContext(ts.transpileModule('('+editSource+')',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,editContext);
edit(current=>({...current,selected:'w0'}));const firstProject=editContext.architectureDrafts.current.get('15');editContext.selectedProjectId='16';
edit(current=>({...current,selected:'other'}));assert.equal(editContext.architectureDrafts.current.get('15'),firstProject);assert.equal(editContext.architectureDrafts.current.get('16').history.present.walls.length,0);
assert.equal(frames.length, 0);
edit(current => ({
  ...current,
  history: draft.history,
}));
assert.equal(frames.length, 1);
assert.equal(frames[0].projectId, 16);
assert.equal(frames[0].design, 'auto');
editContext.canEditProject=false;edit(current=>({...current,selected:'denied'}));assert.equal(editContext.architectureDrafts.current.get('16').selected,null);

// Verify both real adapters receive the authoritative source and selection; a standalone fixture alone cannot prove forwarding.
const unifiedAst=ts.createSourceFile('UnifiedMapView.tsx',fs.readFileSync('src/components/map/UnifiedMapView.tsx','utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const adapters={};
function visitAdapter(node){if((ts.isJsxSelfClosingElement(node)||ts.isJsxOpeningElement(node))&&['LeafletMap','ThreeDScene'].includes(node.tagName.getText(unifiedAst)))adapters[node.tagName.getText(unifiedAst)]=Object.fromEntries(node.attributes.properties.filter(ts.isJsxAttribute).map(attr=>[attr.name.getText(unifiedAst),attr.initializer?.expression?.getText(unifiedAst)]));ts.forEachChild(node,visitAdapter);}
visitAdapter(unifiedAst);
for(const name of ['LeafletMap','ThreeDScene'])for(const prop of ['selectedArchitectureId','onArchitectureSelect'])assert.equal(adapters[name][prop],prop);
for(const prop of ['architecture','metersPerSceneUnit','architectureLevelId','architectureShowRoofs'])assert.equal(adapters.ThreeDScene[prop],prop);
assert.equal(adapters.LeafletMap.architectureLines,'architectureLines');


function functionSource(file, name) {
 const source=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let found;
 function visit(node){if(ts.isFunctionDeclaration(node)&&node.name?.text===name)found=node.getText(source);ts.forEachChild(node,visit);}visit(source);assert(found,name);return found;
}
const route='src/app/api/project/threed-markers/route.ts';
const tables=Object.fromEntries(['project','projectAssets','projectThreed','projectThreedMarkers','projectTerrainPlacements','threedGroups','threedGroupModelMembers','threedGroupDesignMembers'].map(name=>[name,new Proxy({name},{get:(o,key)=>key==='name'?name:name+'.'+String(key)})]));
const orm=Object.fromEntries(['and','eq','inArray','notInArray'].map(name=>[name,(...args)=>({name,args})]));
orm.sql=(strings,...values)=>({strings:[...strings],values});
let signedIn=true,owned=true,fail=false,missingUpdate=false,workspaceWriteFault=null,writes=0,conditions=[],assignments=[{moduleId:7,assetType:'threed_models',assetId:20}];
let stored={config:{unrelated:{keep:true}},markers:[]};
function reorderJsonbKeys(value) {
 if (Array.isArray(value)) return value.map(reorderJsonbKeys);
 if (!value || typeof value !== 'object') return value;
 return Object.fromEntries(Object.keys(value)
  .sort((a, b) => a.length - b.length || a.localeCompare(b))
  .map(key => [key, reorderJsonbKeys(value[key])]));
}
const modelPolicyNames = ['isProjectModelEnvironment', 'isProjectModelTransformLocked', 'isProjectModelCanvasLocked', 'isProjectModelMovableBall', 'ProjectModelTransformLockedError', 'assertProjectModelTransformUpdate', 'projectModelSnapshotLock'];
const modelPolicyAst = ts.createSourceFile('model.ts', fs.readFileSync('src/libraries/services/threed/models/project-model-instance-core.ts', 'utf8'), ts.ScriptTarget.Latest, true);
const modelPolicy = {};
vm.runInNewContext(ts.transpileModule(modelPolicyAst.statements.filter(node => modelPolicyNames.includes(node.name?.text)).map(node => node.getText(modelPolicyAst)).join('\n'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: modelPolicy });
const db={select(){const q={};const chain={from(table){q.table=table;return chain;},innerJoin(){return chain;},limit(){return chain;},where(condition){conditions.push(condition);return chain;},then(resolve,reject){return Promise.resolve(q.table===tables.project?(owned?[{id:15,userId:'owner',metersPerSceneUnit:'.3048'}]:[]):assignments).then(resolve,reject);}};return chain;},
 async transaction(fn){writes++;const pending=structuredClone(stored);const tx={select(){let table;const query={from(value){table=value;return query;},where(){return query;},limit(){return query;},for:async()=>table===tables.projectThreedMarkers?pending.markers.filter(row=>row.markerType==='models'):[{config:pending.config}]};return query;},execute:async()=>{},insert(table){return{values(rows){if ([tables.threedGroups,tables.threedGroupDesignMembers,tables.threedGroupModelMembers].includes(table)) { pending[table.name]=structuredClone(rows);return; } pending.markers=structuredClone(rows);return{onConflictDoUpdate(){return{returning:async()=>rows};}}}};},delete(table){return{where:async()=>{if(table===tables.threedGroups) for(const name of ['threedGroups','threedGroupDesignMembers','threedGroupModelMembers']) pending[name]=[];}};},update(){return{set(values){const delta=JSON.parse(values.config.values[1]);return{where(){return{returning:async()=>{
   if (fail) throw Error('mock transaction failure');
   if (missingUpdate) return [];
   pending.config = { ...pending.config, ...delta };
   if (workspaceWriteFault === 'reordered') pending.config = reorderJsonbKeys(pending.config);
   const returned = structuredClone(pending.config);
   if (workspaceWriteFault === 'missing') delete returned.threeDViewState;
   if (workspaceWriteFault === 'estimate') returned.threeDEstimate.costs.labor = '555';
   if (workspaceWriteFault === 'stale') returned.threeDViewState.panelHeight = 33;
   if (workspaceWriteFault === 'changed-appearance') returned.threeDArchitecture.document.walls[0].appearance.transparency = 36;
   return [{config: returned}];
 }};}};}};}};
 tx.recordVersion = snapshot => {
   pending.version = structuredClone(snapshot);
   return 1;
 };
 const result=await fn(tx);stored=pending;return result;}};
class MarkerError extends Error{};class PlantingError extends Error{};
const scope={...tables,...orm,...modelPolicy,db,Buffer,Date,console:{error(){}},NextResponse:{json:(body,options)=>({body,status:options?.status??200})},
 ...measurementUnits, ...configuration, ...viewStateCore, ...load(root+'groups.ts',{}), ...estimateContract,
 // Projection storage has its own focused validator; this fixture isolates the Project roundtrip.
 recordProjectVersion: async (tx, owner, projectId, snapshot) => {
   assert.equal(owner, 'owner');
   assert.equal(projectId, 15);
   return tx.recordVersion(snapshot);
 },
 saveProjectDesignProjection:async()=>{},ProjectDesignProjectionError:class extends Error{},CharacterPhysicsInputError:class extends Error{},
 TerrainInputError:class extends Error{},
 auth:async()=>signedIn?{user:{id:'owner'}}:null,MAX_REQUEST_BYTES:1048576,
 parsePositiveId:value=>Number.isSafeInteger(Number(value))&&Number(value)>0?Number(value):null,
 parseTerrainPlacement:value=>value,
 parseProjectThreeDMarkerSnapshot:value=>value,
 parseProjectArchitecture:architecture.parseProjectArchitecture,ProjectArchitectureError:architecture.ProjectArchitectureError,
 ProjectMarkerSnapshotError:MarkerError,ProjectPlantingPlacementInputError:PlantingError,
 PROJECT_ASSET_TYPE_BY_MARKER:{models:'threed_models'},getMarkerGeographicValues:()=>({latitude:null,longitude:null}),
};
const compile=text=>ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const snapshotMarkers='src/libraries/services/project/project-snapshot-markers.ts';
const save=vm.runInNewContext(compile([functionSource(route,'requireOwnedProject'),
 ...['buildProjectSnapshotMarkers','resolveSnapshotPlacements'].map(name=>functionSource(snapshotMarkers,name).replace(/^export /,'')),
 functionSource(route,'saveSnapshot'), 'saveSnapshot;'].join('\n')),scope);
// Run the real GET route against the SAME in-memory Project row written by PUT.
const mapRoute='src/app/api/map/threed/route.ts';
const mapAst=ts.createSourceFile(mapRoute,fs.readFileSync(mapRoute,'utf8'),ts.ScriptTarget.Latest,true);
for(const node of mapAst.statements)if(ts.isImportDeclaration(node)&&node.moduleSpecifier.text.startsWith('@/libraries/schema/')) {
 for(const item of node.importClause.namedBindings.elements)if(!tables[item.name.text])tables[item.name.text]=new Proxy({name:item.name.text},{get:(o,key)=>key==='name'?o.name:o.name+'.'+String(key)});
}
const mapDb={select(selection){let table;const chain={from(value){table=value;return chain},where(){return chain},innerJoin(){return chain},orderBy(){return chain},limit(){return chain},then(resolve,reject){
 const records=table===tables.project?[{id:15,userId:'owner',name:'Existing Project',config:structuredClone(stored.config),metersPerSceneUnit:'.3048',originLatitude:null,originLongitude:null}]
 :table===tables.projectThreed?[{threedId:7,name:'Garden'}]:table===tables.projectAssets?assignments:table===tables.projectThreedMarkers?stored.markers
 :table===tables.projectTerrainPlacements && stored.terrain ? [stored.terrain]
 :table===tables.threedGroups?(stored.threedGroups??[]).map(group=>({
   id:group.id,name:group.name,
   entityIds:stored.threedGroupDesignMembers.filter(row=>row.groupId===group.id).map(row=>row.entityId),
   markerIds:stored.threedGroupModelMembers.filter(row=>row.groupId===group.id).map(row=>row.markerId),
 })):table===tables.threedModels?[{id:20,userId:'owner',filePath:'saved.glb',positionX:10,positionY:0,positionZ:5,isActive:true}]:[];
 return Promise.resolve(records).then(resolve,reject);}};return chain;}};
const get=vm.runInNewContext(compile([
 functionSource(mapRoute, 'readAssignedTerrain'),
 functionSource(mapRoute, 'readGroups'),
 functionSource(mapRoute, 'GET'),
 'GET;',
].join('\n')),{...scope,...tables,exports:{},db:mapDb,URL,
 hasProjectGrant:()=>orm.eq(1,0),or:(...args)=>({args}),desc:value=>value,sql:orm.sql,getTableColumns:table=>table,modelSelection:()=>({}),retryDisconnectedRead:fn=>fn(),
 readProjectArchitecture:architecture.readProjectArchitecture,
 readProjectMeasurementUnits:measurementUnits.readProjectMeasurementUnits,
 legacyTerrainSite: terrainCore.legacyTerrainSite,
 canRenderAssignedModel:()=>true,currentModelAssets:model=>({filePath:model.filePath}),sceneTextureResources:async()=>[],
 sceneCharacterAnimations:async()=>new Map(),
 readModelCategories:async()=>new Map(),
 MARKER_ASSET_TYPE_BY_MODULE:{models:'threed_models'},databaseConnectionDiagnostic:()=>({}),
});
let clientLoadSource;
function findLoad(node){if(ts.isVariableDeclaration(node)&&node.name.getText(sceneAst)==='loadData')clientLoadSource=node.initializer.arguments[0].getText(sceneAst);ts.forEachChild(node,findLoad);}findLoad(sceneAst);
async function hydrateDashboard(loaded, drafts, projectId='15', observed={}){
 const context={projectConfigurationRef:{current:null},selectedProjectId:projectId,architectureDrafts:drafts,architectureIsDirty:architecture.architectureIsDirty,hydrateArchitectureDraft:architecture.hydrateArchitectureDraft,
 supportView:undefined,
 console:{error(_message,error){throw error;}},
 defaultDesignWorkspace:workspace.defaultDesignWorkspace,
 unconfirmedModelCopies:{current:new Set([projectId])},
 loadProjectSession:async(id,receive)=>receive({status:'loaded',session:loaded}),URL,window:{location:{href:'http://local/dashboard/scene?view=design'}},
 lastProjectThreeDViewStateRef:{current:null},lastProjectMapViewStateRef:{current:null},showToastRef:{current:()=>{}},Date,
 emptyProjectScenarioPanelState:()=>({})};
 for(const name of new Set(clientLoadSource.match(/\bset[A-Z]\w+|renderArchitecture/g)))context[name]=value=>{observed[name]=value};
 await vm.runInNewContext(compile('('+clientLoadSource+')'),context)();
 assert.equal(context.unconfirmedModelCopies.current.has(projectId),false,'Loading the current Project clears an unconfirmed Model copy guard.');
 return drafts.current.get(projectId);
}
let clientSaveSource, captureWorkspaceSource, captureSnapshotSource, openCopySource;
function findClientSave(node) {
 if(ts.isVariableDeclaration(node)&&node.name.getText(sceneAst)==='captureProjectWorkspace') captureWorkspaceSource=node.initializer.arguments[0].getText(sceneAst);
 if(ts.isVariableDeclaration(node)&&node.name.getText(sceneAst)==='captureProjectSnapshot') captureSnapshotSource=node.initializer.arguments[0].getText(sceneAst);
 if(ts.isVariableDeclaration(node)&&node.name.getText(sceneAst)==='handleSaveThreeDProject') clientSaveSource=node.initializer.arguments[0].getText(sceneAst);
 if(ts.isVariableDeclaration(node)&&node.name.getText(sceneAst)==='openDuplicatedProject') openCopySource=node.initializer.getText(sceneAst);
 ts.forEachChild(node,findClientSave);
}
findClientSave(sceneAst);assert(clientSaveSource);
const savedFileOverlay = {
  mediaId: 93,
  view: {
    left: 120,
    top: 75,
    width: 860,
    height: 520,
    zoom: 150,
  },
};
async function checkClientSave(model,view) {
 let finish, transportCount=0, body, feedback;
 const drafts={current:new Map([['15',draft]])};
 const scene = {
   ...view.threeD,
   designTransparency: false,
   designTransparencyValue: 37,
   visualSettings: {
     skyFill: 0.75,
     accent: 0,
     accentDirection: 310,
     relief: 2.15,
   },
 };
const context={projectConfigurationRef:{current:{projectId:'15',stamp:{savedAt:null,measurementUnits:'imperial'}}},selectedProjectId:'15',canEditProject:true,loading:false,savingProjectMarkers:false,projectSaveBusy:{current:false},saveRequestRef:{current:0},architectureDrafts:drafts,acknowledgeArchitecture:architecture.acknowledgeArchitecture,parseProjectArchitecture:architecture.parseProjectArchitecture,
 placingModelRef:{current:false},placingCharacterRef:{current:false},confirmsProjectMarkerSnapshot,setLastProjectSaveId:()=>{},unconfirmedModelCopies:{current:new Set()},
 physicsSensorSaveBusy:{current:false},pendingPhysicsSensorSave:{current:null},placingPhysicsSensor:null,
 projectTerrain: null,
 confirmsTerrainPlacement: terrainCore.confirmsTerrainPlacement,
 setSavedProjectTerrain() {},
 projectMarkerSnapshotProviderRef:{current:()=>[model]},showToastRef:{current:()=>{}},setSavingProjectMarkers:()=>{},setArchitectureSaveError:value=>feedback=value,
 projectThreeDViewStateProviderRef:{current:()=>scene},lastProjectThreeDViewStateRef:{current:null},projectMapViewStateProviderRef:{current:null},lastProjectMapViewStateRef:{current:null},initialProjectViewState:null,
 multimediaProjectId:'15',multimediaWorkspaceProviderRef:{current:()=>({albumId:28,trackId:71,reference:savedFileOverlay})},
 PROJECT_VIEW_STATE_VERSION:viewStateCore.PROJECT_VIEW_STATE_VERSION,viewMode:'design',panelHeight:50,cameraMode:'stationary',groundMapInspector:null,groupInspector:null,sensorInspector:null,defaultDesignWorkspace:workspace.defaultDesignWorkspace,selectedMarker:null,isProjectAssetsOpen:false,isModelLibraryOpen:false,projectAssetSearch:'',projectAssetType:'all',isProjectSetupOpen:false,
 projectTour: {
   guide: 'connected',
   stepIndex: 1,
   showPointers: false,
   progress: {
     home: {
       stepIndex: 3,
       completed: [0],
     },
     connected: {
       stepIndex: 1,
       completed: [],
     },
   },
 },
 overlayPositions:{},scenarioPanelState:viewStateCore.emptyProjectScenarioPanelState(),isScenariosOpen:false,
 fetch:async(url,options)=>{assert.equal(url,'/api/project/threed-markers');assert.equal(options.method,'PUT');transportCount++;body=JSON.parse(options.body);return new Promise(resolve=>finish=resolve);},
 setData:()=>{},applyThreeDProjectClientTransaction:()=>{},renderArchitecture:()=>{},setLastUpdated:()=>{},Date,JSON,console:{error(){}}
 };
 context.captureProjectWorkspace=vm.runInNewContext(compile('('+captureWorkspaceSource+')'),context);
 context.captureProjectSnapshot=vm.runInNewContext(compile('('+captureSnapshotSource+')'),context);
 const dormantModelGroup = { entityIds: [], markerIds: ['model-dormant'] };
 drafts.current.set('15', { ...draft, groups: [dormantModelGroup] });
 assert.deepEqual(JSON.parse(JSON.stringify(context.captureProjectSnapshot(true).snapshot.groups)), [dormantModelGroup], 'Save As preserves group members from inactive Model placements.');
 assert.equal(context.captureProjectSnapshot().groups.length, 0, 'Ordinary Save retains its active marker filter.');
 drafts.current.set('15', draft);
 context.workspaceFeedback = { acknowledge: () => false };
 context.architectureIsDirty = architecture.architectureIsDirty;
 let activeTerrain;
 context.latestTerrain = { get current() { return activeTerrain ?? context.projectTerrain; } };
 const saveNotices = [];
 context.showToastRef.current = (message, kind) => saveNotices.push({ message, kind });
 context.parseEstimate = estimateContract.parseEstimate;
 const callback=vm.runInNewContext(compile('('+clientSaveSource+')'),context);
 context.placingModelRef.current=true;await callback();assert.equal(transportCount,0,'Project Save waits for a Model placement.');
 context.placingModelRef.current=false;
 context.placingCharacterRef.current=true;await callback();assert.equal(transportCount,0,'Project Save waits for a Character placement.');
 context.placingCharacterRef.current=false;
 context.unconfirmedModelCopies.current.add('15');await callback();assert.equal(transportCount,0,'Project Save waits for an unconfirmed Model copy.');
 context.unconfirmedModelCopies.current.clear();
 context.physicsSensorSaveBusy.current = true;
 await callback();
 assert.equal(transportCount, 0, 'Project Save waits for an in-flight Sensor update.');
 context.physicsSensorSaveBusy.current = false;
 context.pendingPhysicsSensorSave.current = async () => false;
 await callback();
 assert.match(feedback, /Sensor edit could not be saved/);
 assert.equal(transportCount, 0, 'Project Save does not report success or send a snapshot when the Sensor draft fails to save.');
 context.pendingPhysicsSensorSave.current = null;
 const pending=callback();await callback();assert.equal(transportCount,1,'Duplicate click must not start a second Project Save.');
 assert.equal(body.projectId,15);assert.equal(body.markers[0].data.filePath,model.data.filePath);assert.equal(body.architecture.document.openings[0].id,'door');
 assert.deepEqual(body.viewState.multimedia,{open:true,albumId:28,trackId:71,reference:savedFileOverlay},'Project Save captures the selected Track and the open reference file');
 drafts.current.set('15',newer);
 finish({ok:true,json:async()=>({success:true,data:{projectId:15,markers:[{ markerId:model.markerId, markerType:model.moduleType, sourceAssetId:model.assetId, positionX:10, positionY:0, positionZ:5, data:model.data }],markerCount:1,architecture:captured,terrain:null}})});await pending;
 assert.equal(feedback,'');assert.equal(drafts.current.get('15').saved,JSON.stringify(source),'Successful Save must acknowledge the captured source.');
 assert.equal(saveNotices.at(-1).kind, 'info');
 assert.match(saveNotices.at(-1).message, /Save again to include newer edits/);
 assert(architecture.architectureIsDirty(drafts.current.get('15')));assert.equal(drafts.current.get('15').history.present.name,'Edited during Save');assert.equal(context.projectSaveBusy.current,false);
 context.canEditProject=false;await callback();assert.equal(transportCount,1,'Nonowners cannot dispatch Project Save.');context.canEditProject=true;
 const failed=callback();finish({ok:false,status:500,json:async()=>({success:false,error:'Project Save failed'})});await failed;
 assert.equal(feedback,'Project Save failed');assert(architecture.architectureIsDirty(drafts.current.get('15')));
 const obsolete=callback();context.saveRequestRef.current++;finish({ok:true,json:async()=>({success:true,data:{markers:[],markerCount:0}})});await obsolete;
 assert(architecture.architectureIsDirty(drafts.current.get('15')),'Late old-Project replies must not acknowledge the draft.');
 context.projectSaveBusy.current=false;context.loading=true;await callback();assert.match(feedback,/loading/);context.loading=false;
 const unconfirmed=callback();finish({ok:true,json:async()=>({success:true,data:{projectId:15,markers:[],markerCount:0}})});await unconfirmed;
 assert.match(feedback,/did not confirm/);assert(architecture.architectureIsDirty(drafts.current.get('15')));
 const incomplete=callback();finish({ok:true,json:async()=>({success:true,data:{projectId:15,markers:[],markerCount:0,architecture:body.architecture}})});await incomplete;
 assert.match(feedback,/could not confirm the saved placements/);assert(architecture.architectureIsDirty(drafts.current.get('15')));

 // A successful HTTP response can still acknowledge a different Terrain revision.
 const selection = {
   name: 'North Garden',
   placement: {
     id: null,
     threedId: 7,
     terrainId: 8,
     terrainRevision: 4,
     centerXM: 3,
     centerZM: -5,
     rotationYDeg: 73,
     scale: 1.5,
   },
   definition: {
     formatVersion: 1,
     widthM: 24,
     lengthM: 12,
     columns: 2,
     rows: 2,
     heightsM: [0, 0, 0, 0],
     appearance: { color: '#365f3a' },
   },
 };
 const pendingDraft = drafts.current.get('15');
 const previousStamp = context.projectConfigurationRef.current;
 const acknowledgedTerrains = [];
 context.projectTerrain = selection;
 context.setSavedProjectTerrain = value => acknowledgedTerrains.push(value);
 context.setProjectTerrain = update => { context.projectTerrain = update(context.projectTerrain); };
 function respondWithTerrain(terrainRevision) {
   const placement = {
     ...body.terrain,
     id: 'e9011fa3-21fe-4d32-b587-42dfc7a87bcc',
     terrainRevision,
   };
   finish(Response.json({
     success: true,
     data: {
       projectId: body.projectId,
       architecture: body.architecture,
       markers: stored.markers,
       terrain: placement,
     },
   }));
   return placement;
 }
 const mismatched = callback();
 assert.deepEqual(body.terrain, selection.placement, 'Project Save sends only the selected placement.');
 respondWithTerrain(3);
 await mismatched;
 assert.match(feedback, /did not confirm the Terrain placement/);
 assert.equal(acknowledgedTerrains.length, 0);
 assert.equal(context.projectTerrain, selection);
 assert.equal(context.projectTerrain.placement.id, null);
 assert.equal(context.projectConfigurationRef.current, previousStamp);
 assert.equal(drafts.current.get('15'), pendingDraft);
 assert(architecture.architectureIsDirty(pendingDraft));

 const retry = callback();
 assert.deepEqual(body.terrain, selection.placement);
 const persisted = {
   ...selection,
   placement: respondWithTerrain(4),
 };
 await retry;
 assert.equal(feedback, '');
 assert.deepEqual(structuredClone(acknowledgedTerrains), [persisted]);
 assert.equal(context.projectTerrain, acknowledgedTerrains[0], 'The Scene adopts the confirmed placement ID.');
 assert(!architecture.architectureIsDirty(drafts.current.get('15')));
 assert.equal(saveNotices.at(-1).kind, 'success');

 context.projectTerrain = selection;
 const moving = callback();
 // The callback closes over the submitted render. The ref and state updater see the latest render.
 activeTerrain = {
   ...selection,
   placement: {
     ...selection.placement,
     centerXM: 27,
   },
 };
 context.setProjectTerrain = update => { activeTerrain = update(activeTerrain); };
 respondWithTerrain(4);
 await moving;
 assert.equal(activeTerrain.placement.id, persisted.placement.id);
 assert.equal(activeTerrain.placement.centerXM, 27);
 assert.equal(acknowledgedTerrains.at(-1).placement.centerXM, 3);
 assert.equal(saveNotices.at(-1).kind, 'info');
 activeTerrain = undefined;
 context.projectTerrain = persisted;

 // Supply the confirmed row to the real map GET, session parser and Dashboard loader.
 const previous = stored;
 stored = {
   ...stored,
   terrain: persisted,
   config: {
     ...stored.config,
     threeDArchitecture: body.architecture,
     threeDViewState: body.viewState,
   },
 };
 const terrainRead = await get({ url: 'http://local/api/map/threed?projectId=15' });
 stored = previous;
 assert.equal(terrainRead.status, 200);
 const reopened = session.buildThreeDProjectSession(terrainRead.body, '15');
 assert(reopened.success);
 const terrainState = {};
 await hydrateDashboard(reopened.session, { current: new Map() }, '15', terrainState);
 assert.deepEqual(terrainState.setProjectTerrain, persisted);
 assert.equal(terrainState.setSavedProjectTerrain, terrainState.setProjectTerrain);
 context.projectTerrain = null;
 console.log('PASS: Dashboard Save retains the draft after a mismatched Terrain revision. Retry and reload restore the confirmed revision and placement ID. Mocked HTTP and persistence.');

 // Latest editor state -> actual client Save -> PUT transaction -> GET -> session -> actual Dashboard hydration.
 const multimediaSection = 'threed:details:v1:assets:15:multimedia';
 drafts.current.set('15',{...draft,workspace:{...workspace.defaultDesignWorkspace(),plan:{x:-321,y:224,scale:73},showMeasurements:true,visibleLevelIds:[],lockedLevelIds:['ground'],selectedEntityId:'door',split:62,sections:{'design:properties':false,[multimediaSection]:false}}});
 context.overlayPositions = {
   details: {
     x: 0.7,
     y: 0.2,
   },
   compass: {
     x: 0.2,
     y: 0.95,
   },
   weather: {
     x: 0.25,
     y: 0.5,
   },
   graphicsUsage: {
     x: 0.1,
     y: 0.7,
   },
 };
 context.projectConfigurationRef.current={projectId:'15',stamp:configuration.projectConfigurationStamp(stored.config)};
 const estimate = estimateContract.emptyEstimate();
 const [board] = estimateContract.parseCatalog(JSON.parse(fs.readFileSync('public/templates/materials-catalog.json', 'utf8')));
 estimate.rules.push({
   ...board,
   id: 'board',
   sources: ['w0'],
   level: 'ground',
   waste: '5',
   layers: '1',
   assembly: 'Interior',
 });
 estimate.revisions.push({
   date: '2026-12-25T00:00:00.000Z',
   name: 'Original',
   quantities: [80],
   rules: estimate.rules,
   costs: estimate.costs,
 });
 drafts.current.get('15').estimate = estimate;
 context.fetch=async(url,options)=>{body=JSON.parse(options.body);const result=await save(request(body));return {ok:result.status===200,status:result.status,json:async()=>result.body};};
 await callback();assert.equal(feedback,'');assert(!architecture.architectureIsDirty(drafts.current.get('15')));
 const response=await get({url:'http://local/api/map/threed?projectId=15'});assert.equal(response.status,200);
 const loaded=session.buildThreeDProjectSession(response.body,'15');assert(loaded.success);assert.equal(loaded.session.savedViewState.design.showMeasurements,true);
 assert.equal(loaded.session.savedViewState.projectTourOpen, false);
 assert.deepEqual(JSON.parse(JSON.stringify(loaded.session.savedViewState.projectTour)), context.projectTour,
   'A closed Project Tour retains the saved guide, Home Design step and pointer visibility through the Project API');
 assert.equal(loaded.session.savedViewState.threeD.designTransparency,false);
 assert.equal(loaded.session.savedViewState.threeD.designTransparencyValue,37,'Project Save retains the transparency percentage while the toggle is off.');
 assert.deepEqual({ ...loaded.session.savedViewState.threeD.visualSettings }, scene.visualSettings,
   'Dashboard Save, the snapshot transaction, GET and Project reopen must preserve architectural lighting.');
 const fresh={current:new Map([['15',architecture.projectArchitectureDraft()]])};
 const hydration={};const restored=await hydrateDashboard(loaded.session,fresh,'15',hydration);
 assert.equal(restored.estimate.rules[0].sku, board.sku);
 assert.equal(restored.estimate.revisions[0].quantities[0], 80);
 assert.equal(context.captureProjectSnapshot().snapshot.estimate, undefined, 'Unchanged estimates do not overwrite the saved field.');
 assert.equal(context.captureProjectSnapshot(true).snapshot.estimate.rules[0].price, board.price);
 {
   const confirmedDraft = drafts.current.get('15');
   const savedFetch = context.fetch;
   const edited = {
     ...confirmedDraft,
     estimate: structuredClone(estimate),
   };
   edited.estimate.costs.delivery = '45';
   drafts.current.set('15', edited);
   context.fetch = async (url, options) => {
     const submitted = JSON.parse(options.body);
     assert.equal(submitted.estimate.costs.delivery, '45');
     const inFlight = structuredClone(edited.estimate);
     inFlight.costs.delivery = '95';
     drafts.current.set('15', { ...edited, estimate: inFlight });
     return Response.json({
       success: true,
       data: {
         projectId: 15,
         markers: stored.markers,
         architecture: submitted.architecture,
         estimate: submitted.estimate,
         terrain: null,
       },
     });
   };
   const previousConfiguration = context.projectConfigurationRef.current;
   await callback();
   assert.equal(feedback, '');
   const retained = drafts.current.get('15');
   assert.equal(retained.estimate.costs.delivery, '95');
   assert.equal(JSON.parse(retained.savedEstimate).costs.delivery, '45');
   assert(architecture.architectureIsDirty(retained));
   context.fetch = savedFetch;
   context.projectConfigurationRef.current = previousConfiguration;
   drafts.current.set('15', confirmedDraft);
 }
 assert.deepEqual(JSON.parse(JSON.stringify(loaded.session.savedViewState.multimedia)),{open:true,albumId:28,trackId:71,reference:savedFileOverlay},'Multimedia state survives the actual mocked PUT/GET/session roundtrip');
 assert.equal(hydration.setMultimediaProjectId,'15','Dashboard restores the saved open Multimedia overlay');
 assert.deepEqual(Array.from(restored.workspace.lockedLevelIds), ['ground'], 'Level locks survive Project Save and reopen.');
 assert.equal(restored.workspace.sections[multimediaSection],false,'The Project Assets Multimedia section restores closed independently of the overlay.');
 assert.equal(JSON.stringify(inventory.architectureAssets(restored.history.present)),JSON.stringify(inventory.architectureAssets(source)),'Assets reconstruct from the actual mocked Project Save/GET/hydration roundtrip.');
 assert.equal(JSON.stringify(restored.history.present),JSON.stringify(source));assert(!architecture.architectureIsDirty(restored));
 const forkedDocument = structuredClone(restored.history.present);
 const savedX = forkedDocument.nodes[0].x;
 forkedDocument.nodes[0].x += 12;
 const forkedDraft = { ...restored, history: { ...restored.history, present: forkedDocument } };
 fresh.current.set('15', forkedDraft);
 let allowNavigation = false;
 const openCopy = vm.runInNewContext(compile('(' + openCopySource + ')'), {
   selectedProjectId: '15',
   architectureDrafts: fresh,
   handleProjectSelect: id => allowNavigation && id === '80',
 });
 assert.equal(openCopy(80, forkedDraft), false);
 assert.equal(fresh.current.get('15'), forkedDraft, 'A veto keeps the original unsaved wall in the editor.');
 allowNavigation = true;
 assert.equal(openCopy(80, forkedDraft), true);
 assert.equal(fresh.current.has('15'), false);
 const returnedSource = await hydrateDashboard(loaded.session, fresh, '15');
 assert.equal(returnedSource.history.present.nodes[0].x, savedX, 'Returning to the original after opening the copy shows the saved wall endpoint.');
 fresh.current.set('15', newer);
 assert.equal(openCopy(80, forkedDraft), true);
 assert.equal(fresh.current.get('15'), newer, 'A newer source draft survives confirmed navigation.');
 assert.equal(loaded.session.data.threed.raw.models[0].filePath,'saved.glb');assert.equal(loaded.session.data.threed.raw.projectThreedMarkers[0].markerId,model.markerId);
 assert.equal(stored.config.unrelated.keep,true);
 assert.equal(loaded.session.savedViewState.overlayPositions.details.x,0.7);assert.equal(loaded.session.savedViewState.overlayPositions.details.y,0.2);
 assert.deepEqual(JSON.parse(JSON.stringify(loaded.session.savedViewState.overlayPositions)), context.overlayPositions,
   'Project Save and reload restore the DetailsCard, Compass, Weather and Graphics Usage independently.');
 assert.equal(restored.workspace.plan.x,-321);assert.equal(restored.workspace.plan.scale,73);assert.equal(restored.workspace.split,62);assert.equal(restored.workspace.sections['design:properties'],false);
 assert.deepEqual(Array.from(restored.workspace.visibleLevelIds), []);
 assert.equal(restored.selected, null, 'A saved selection on a hidden Level stays cleared after Project reload');
 assert.equal(restored.workspace.selectedEntityId, null);
 const workspaceEdit={...restored,workspace:{...restored.workspace,split:55}};assert(architecture.architectureIsDirty(workspaceEdit));assert(architecture.architectureIsDirty(architecture.acknowledgeArchitecture(workspaceEdit,captured,restored.workspace)),'A workspace edit during Save must remain unsaved.');
 const pendingDesign = {
   ...newer,
   estimate: restored.estimate,
   savedEstimate: restored.savedEstimate,
 };
 fresh.current.set('15', pendingDesign);
 assert.equal(await hydrateDashboard(loaded.session, fresh), pendingDesign, 'Reload may not overwrite genuine unsaved edits.');
 fresh.current.set('16',architecture.projectArchitectureDraft());await hydrateDashboard({...loaded.session,architecture:undefined,estimate:undefined},fresh,'16');
 assert.equal(inventory.architectureAssets(fresh.current.get('16').history.present).length,0,'Project switch must not leak inventory.');
 assert.equal(fresh.current.get('15'), pendingDesign);
 assert.equal(fresh.current.get('16').estimate, undefined);
 assert.equal(fresh.current.get('16').history.present.walls.length,0);assert(!architecture.architectureIsDirty(fresh.current.get('16')));

 // Execute the editor action on a hidden, locked source, then save and reopen the active copy.
 let current = restored;
 const editorPath = 'src/components/threed/design/DesignEditor.tsx';
 const editor = {
   ...history,
   ...workspace,
   duplicateDesignLevel: architecture.duplicateDesignLevel,
   changesLockedLevels: document.changesLockedLevels,
   get doc() { return current.history.present; },
   get history() { return current.history; },
   get levelChoice() { return current.workspace.levelId; },
   get lockedLevelIds() { return current.workspace.lockedLevelIds; },
   get visibleLevelIds() { return current.workspace.visibleLevelIds; },
   active: true,
   canSave: true,
   saving: false,
   importing: false,
   levelCopyByHistoryStep: new WeakMap(),
   moveByHistoryStep: new WeakMap(),
   groupsByHistoryStep: new WeakMap(),
   crypto: require('node:crypto').webcrypto,
   cancel() {},
   setSelected() {},
   setTool() {},
   setError() {},
   setMessage() {},
   updateDraft(update) { current = architecture.reconcileArchitectureSelection(update(current)); },
 };
 const actions = vm.runInNewContext(compile([functionSource(editorPath, 'copyLevel'), functionSource(editorPath, 'stepHistory'), '({copyLevel, stepHistory})'].join('\n')), editor);
 actions.copyLevel('ground', 'Second Floor', 3);
 const copiedDocument = current.history.present;
 const copyId = copiedDocument.levels.at(-1).id;
 assert(architecture.architectureIsDirty(current));
 assert.equal(current.workspace.levelId, copyId);
 assert.deepEqual(Array.from(current.workspace.visibleLevelIds), [copyId]);
 assert.deepEqual(Array.from(current.workspace.lockedLevelIds), ['ground']);
 actions.stepHistory(false);
 assert.equal(JSON.stringify(current.history.present), JSON.stringify(restored.history.present));
 assert.deepEqual(Array.from(current.workspace.visibleLevelIds), []);
 actions.stepHistory(true);
 assert.equal(current.workspace.levelId, copyId);
 assert.deepEqual(Array.from(current.workspace.visibleLevelIds), [copyId]);
 drafts.current.set('15', current);
 context.projectConfigurationRef.current = { projectId: '15', stamp: configuration.projectConfigurationStamp(stored.config) };
 await callback();
 assert.equal(feedback, '');
 const copyResponse = await get({ url: 'http://local/api/map/threed?projectId=15' });
 const copySession = session.buildThreeDProjectSession(copyResponse.body, '15');
 assert(copySession.success);
 const copyDraft = await hydrateDashboard(copySession.session, { current: new Map() }, '15');
 assert.equal(JSON.stringify(copyDraft.history.present), JSON.stringify(copiedDocument));
 assert.equal(copyDraft.workspace.levelId, copyId);
 assert.deepEqual(Array.from(copyDraft.workspace.visibleLevelIds), [copyId]);
 assert.deepEqual(Array.from(copyDraft.workspace.lockedLevelIds), ['ground']);
 assert(!architecture.architectureIsDirty(copyDraft));
 console.log('PASS: Duplicate Level from a locked, hidden source, activation, Undo/Redo and Project Save/reopen. Mocked persistence.');

 // Exercise the production callback against a committed fixture with a lost reply.
 const beforeInterruption = stored;
 const priorConfiguration = context.projectConfigurationRef.current;
 const interruptedDraft = drafts.current.get('15');
 const deliveryEdit = structuredClone(interruptedDraft.estimate);
 deliveryEdit.costs.delivery = '61';
 const unsaved = {
   ...interruptedDraft,
   estimate: deliveryEdit,
 };
 drafts.current.set('15', unsaved);
 assert(architecture.architectureIsDirty(unsaved));
 const notices = [];
 context.showToastRef.current = (message, kind) => notices.push({ message, kind });
 let attempts = 0;
 const assertRetained = () => {
   assert.equal(context.projectConfigurationRef.current, priorConfiguration);
   assert.equal(drafts.current.get('15'), unsaved);
   assert(architecture.architectureIsDirty(unsaved));
   assert.equal(context.projectSaveBusy.current, false);
   assert.equal(notices.at(-1)?.kind, 'error');
   assert(!notices.some(notice => notice.kind === 'success'));
   assert(feedback);
 };
 for (const status of [
   0,
   401,
   403,
   404,
   200,
 ]) {
   context.navigator = { onLine: status !== 0 };
   context.fetch = async () => {
     attempts++;
     if (!status) throw new TypeError('Failed to fetch');
     if (status === 200) return new Response('truncated', { status });
     return Response.json({
       success: false,
       error: status === 401 ? 'Sign in required.' : 'Forbidden',
     }, { status });
   };
   const previous = attempts;
   await callback();
   assert.equal(attempts, previous + 1);
   assert.equal(stored, beforeInterruption);
   assertRetained();
   if (status === 0) assert.match(feedback, /offline.*Reconnect/);
   else if (status === 401) assert.match(feedback, /Sign in again.*same account/);
   else if (status === 200) assert.match(feedback, /Save unconfirmed.*another tab/);
   else assert.match(feedback, /check your account and Project access/);
 }
 const beforeLostReply = attempts;
 let lostReplyStatus;
 context.fetch = async (url, options) => {
   attempts++;
   const submitted = JSON.parse(options.body);
   const result = await save(request(submitted));
   lostReplyStatus = result.status;
   throw new TypeError('Failed to fetch');
 };
 await callback();
 assert.equal(lostReplyStatus, 200);
 assert.equal(attempts, beforeLostReply + 1);
 assert.match(feedback, /Save unconfirmed.*another tab/);
 assertRetained();
 assert.equal(stored.config.threeDEstimate.costs.delivery, '61');
 const committed = stored;
 let retryStatus;
 context.fetch = async (url, options) => {
   attempts++;
   const result = await save(request(JSON.parse(options.body)));
   retryStatus = result.status;
   return Response.json(result.body, { status: retryStatus });
 };
 await callback();
 assert.equal(retryStatus, 409, 'Retry must respect the committed revision');
 assert.equal(attempts, beforeLostReply + 2);
 assert.match(feedback, /Project settings changed.*edits are retained/);
 assertRetained();
 assert.equal(stored, committed);
 stored = beforeInterruption;
 console.log('PASS: Project Save retains drafts through offline, expired access, lost confirmation and stale retry without an automatic second write.');
}
const model={markerId:'model-20',moduleType:'models',assetId:20,name:'Existing Model',position:{x:10,y:0,z:5},positionSource:'project',isVisible:true,isActive:true,data:{rotationY:25,scale:2,filePath:'saved.glb',materials:{map:'saved.png'}},metadata:{keep:'settings'}};
const savedViewPreset={id:'room-view',name:'Room view',position:{x:10,y:8,z:12},target:{x:4,y:0,z:4},layers:['models','designs'],createdAt:'2026-10-09T00:00:00.000Z'};
const view={version:1,savedAt:'2026-10-09T00:00:00.000Z',viewMode:'design',panelHeight:50,cameraMode:'stationary',threeD:{cameraPosition:savedViewPreset.position,cameraTarget:savedViewPreset.target,activeLayers:['models','designs'],availableLayers:['models','designs'],environment:'sunset',autoRotate:false,showGrid:false,showGizmo:true,designTransparency:true,designTransparencyValue:63,viewPresets:[savedViewPreset]}};
const request=(body)=>({text:async()=>JSON.stringify(body)});
async function run(){
 await checkStaleLoads();
 const input={projectId:15,markers:[model],viewState:view,architecture:captured};
 signedIn=false;assert.equal((await save(request(input))).status,401);signedIn=true;assert.equal(writes,0);
 owned=false;assert.equal((await save(request(input))).status,404);owned=true;assert.equal(writes,0);
 assert.equal((await save(request({...input,architecture:{...captured,document:{...source,userId:'other'}}}))).status,400);assert.equal(writes,0);
 assert.equal((await save(request({...input,pad:'x'.repeat(1048576)}))).status,413);assert.equal(writes,0);
 const saved=await save(request(input));assert.equal(saved.status,200);assert.equal(writes,1);
 assert.equal(JSON.stringify(saved.body.data.architecture),JSON.stringify(captured),'Save response must describe the returned stored Project row.');
 assert(JSON.stringify(conditions).includes('project.userId'));assert(JSON.stringify(conditions).includes('owner'));
 assert.deepEqual(stored.config.unrelated,{keep:true});assert.equal(stored.markers[0].markerId,model.markerId);assert.deepEqual(stored.markers[0].data,model.data);assert.deepEqual(stored.markers[0].metadata,model.metadata);
 const mixed={id:'cafebabe-1111-4444-8888-000000000001',name:'Room',entityIds:[source.walls[0].id],markerIds:[model.markerId]};
 const expectedConfiguration=configuration.projectConfigurationStamp(stored.config);
 const mixedSave=await save(request({...input,groups:[mixed],expectedConfiguration}));
 assert.equal(mixedSave.status,200,JSON.stringify(mixedSave.body));
 assert.deepEqual(JSON.parse(JSON.stringify(mixedSave.body.data.groups)),[mixed]);
 const mixedGet=await get({url:'http://local/api/map/threed?projectId=15'});
 assert.equal(mixedGet.status,200,JSON.stringify(mixedGet.body));
 assert.deepEqual(JSON.parse(JSON.stringify(mixedGet.body.projectContext.groups)),[mixed]);
 assert.equal(mixedGet.body.projectContext.viewState.threeD.designTransparency,true);
 assert.equal(mixedGet.body.projectContext.viewState.threeD.designTransparencyValue,63,'The Project GET route restores the enabled Scene transparency and percentage.');
 const beforeInvalid=JSON.stringify(stored);
 assert.equal((await save(request({...input,groups:[{...mixed,markerIds:['missing']}],expectedConfiguration}))).status,400);
 assert.equal(JSON.stringify(stored),beforeInvalid);
 const beforeSensorChecks = structuredClone(stored);
 const goal = {
  id: 'goal-home',
  name: 'Goal Home',
  behavior: 'counter',
  detection: 'movable-ball',
  groupId: null,
  position: { x: -77.871, y: 2.314, z: -20.132 },
  width: 14.934,
  height: 4.799,
  depth: .383,
  rotationY: 90,
 };
 const staleGoal = { ...goal, position: { x: 0, y: 1, z: 0 }, width: 2, height: 2, depth: .35, rotationY: 0 };
 const staleSensorInput = { ...input, markers: [{ ...model, metadata: { ...model.metadata, physicsSensorCuboids: [staleGoal] } }] };
 stored.markers[0].metadata.physicsSensorCuboids = [goal];
 assert.equal((await save(request(staleSensorInput))).status, 200);
 const sensorReload = await get({url:'http://local/api/map/threed?projectId=15'});
 assert.deepEqual(JSON.parse(JSON.stringify(sensorReload.body.markerSnapshot[0].metadata.physicsSensorCuboids)), [goal], 'Project Save and Scene reload retain the last saved Sensor dimensions, position and rotation');
 stored.markers[0].metadata.physicsSensorCuboids = [];
 assert.equal((await save(request(staleSensorInput))).status, 200);
 assert.deepEqual(stored.markers[0].metadata.physicsSensorCuboids, [], 'Project Save cannot restore a deleted Sensor from a stale snapshot');
 stored = beforeSensorChecks;
 const beforeLockChecks=structuredClone(stored);
 stored.markers[0].metadata.transformLocked=true;
 assert.equal((await save(request(input))).status,200);
 assert.equal(stored.markers[0].metadata.transformLocked,true,'Project Save cannot drop a persisted lock from stale metadata');
 const lockedBefore=JSON.stringify(stored);
 assert.equal((await save(request({...input,markers:[{...model,position:{...model.position,x:19}}]}))).status,409);
 assert.equal(JSON.stringify(stored),lockedBefore,'Rejected locked edits preserve the complete Project transaction');
 assert.equal((await save(request({...input,markers:[{...model,data:{...model.data,scaleMultiplier:2}}]}))).status,409);
 stored.markers[0].metadata.physicsMode='ball';
 assert.equal((await save(request({...input,markers:[{...model,position:{x:19,y:1,z:8},positionSource:'runtime',metadata:{...model.metadata,physicsMode:'ball'}}]}))).status,200);
 assert.equal(stored.markers[0].positionX,'19.000','Locked ball runtime positions remain saveable');
 assert.equal(stored.markers[0].metadata.transformLocked,true);
 stored=beforeLockChecks;
 const guardedBefore=JSON.stringify(stored),stamp=configuration.projectConfigurationStamp(stored.config);
 assert.equal((await save(request({...input,expectedConfiguration:{...stamp,savedAt:null}}))).status,409,'Stale Scene cannot overwrite Admin workspace changes.');
 assert.equal((await save(request({...input,expectedConfiguration:{...stamp,measurementUnits:'metric'}}))).status,409,'Stale Scene cannot overwrite Admin measurement changes.');
 assert.equal(JSON.stringify(stored),guardedBefore,'Conflict rolls back before marker/content writes.');
 const reopened=session.buildThreeDProjectSession({success:true,total:1,data:{models:[{id:20,filePath:'saved.glb',positionX:10,positionY:0,positionZ:5}]},markerSnapshot:stored.markers,projectContext:{canEdit:true,projectName:'Existing Project',metersPerSceneUnit:.3048,architecture:stored.config.threeDArchitecture,viewState:stored.config.threeDViewState}},'15');
 assert(reopened.success);assert.equal(reopened.session.data.threed.raw.models.length,1);assert.equal(reopened.session.architecture.document.openings[0].wallId,'w0');assert.equal(reopened.session.metersPerSceneUnit,.3048);
 assert(!architecture.architectureIsDirty(architecture.projectArchitectureDraft(reopened.session.architecture)));
 assert.deepEqual(reopened.session.savedViewState.threeD.viewPresets,[savedViewPreset],'Named views must survive Project snapshot Save/load.');
 assert.deepEqual(reopened.session.savedViewState.threeD.activeLayers,['models','designs']);
 const emptyProject=session.buildThreeDProjectSession({success:true,data:{},projectContext:{canEdit:true}},'16');assert(emptyProject.success);assert.equal(emptyProject.session.architecture,undefined,'Architecture-free Projects load normally.');
 const previous=JSON.stringify(stored);fail=true;assert.equal((await save(request({...input,architecture:{version:1,document:{...source,name:'Failed'}}}))).status,500);assert.equal(JSON.stringify(stored),previous);fail=false;
 const legacy={...input};delete legacy.architecture;assert.equal((await save(request(legacy))).status,200);assert.equal(JSON.stringify(stored.config.threeDArchitecture.document),JSON.stringify(source),'Legacy Project Save must preserve architecture.');
 const invalid=session.buildThreeDProjectSession({success:true,projectContext:{architecture:{version:99}}},'15');assert.equal(invalid.success,false);
 assert.equal(session.buildThreeDProjectSession({success:true,projectContext:{projectId:16,architecture:captured}},'15').success,false);
 const beforeMissing=JSON.stringify(stored);missingUpdate=true;assert.equal((await save(request(input))).status,500);assert.equal(JSON.stringify(stored),beforeMissing);missingUpdate=false;
 for(const fault of ['missing','stale']) {
  const beforeFault=JSON.stringify(stored);workspaceWriteFault=fault;
  const rejected=await save(request({...input,architecture:{version:1,document:{...source,name:'Must roll back'}}}));
  assert.equal(rejected.status,500,'Unconfirmed workspace must fail Save: '+fault);
  assert.equal(JSON.stringify(stored),beforeFault,'Markers, architecture and workspace must roll back together.');
 }
 workspaceWriteFault='reordered';assert.equal((await save(request(input))).status,200,'JSONB key order must not cause false Save failures.');
 workspaceWriteFault=null;
 await checkClientSave(model,view);
 assert.deepEqual(stored.version.architecture, stored.config.threeDArchitecture);
 assert.deepEqual(stored.version.rows, stored.markers);
 {
  const before = structuredClone(stored);
  const estimate = estimateContract.emptyEstimate();
  estimate.costs.labor = '125';
  const payload = {
    ...input,
    estimate,
    expectedConfiguration: configuration.projectConfigurationStamp(stored.config),
  };
  assert.equal((await save(request({ ...input, estimate }))).status, 400);
  assert.equal((await save(request({ ...payload, estimate: { ...estimate, extra: 'no' } }))).status, 400);
  workspaceWriteFault = 'estimate';
  assert.equal((await save(request(payload))).status, 500);
  assert.deepEqual(stored, before);
  workspaceWriteFault = 'reordered';
  const response = await save(request(payload));
  assert.equal(response.status, 200);
  assert.equal(response.body.data.estimate.costs.labor, '125');
  const result = await get({ url: 'http://local/api/map/threed?projectId=15' });
  const owner = session.buildThreeDProjectSession(result.body, '15');
  assert(owner.success);
  const hydrated = await hydrateDashboard(owner.session, { current: new Map() });
  assert.equal(hydrated.estimate.costs.labor, '125');
  assert(!architecture.architectureIsDirty(hydrated));
  hydrated.estimate.costs.labor = '250';
  assert(architecture.architectureIsDirty(hydrated));
  const concurrent = architecture.hydrateArchitectureDraft(hydrated, captured, undefined, estimateContract.emptyEstimate());
  assert.equal(concurrent.estimate.costs.labor, '250');
  assert.equal(concurrent.estimateConflict, true);
  result.body.projectContext.canEdit = false;
  assert.equal(session.buildThreeDProjectSession(result.body, '15').session.estimate, undefined);
  assert.equal((await save(request(input))).status, 200);
  assert.equal(stored.config.threeDEstimate.costs.labor, '125');
  stored = before;
  workspaceWriteFault = null;
  console.log('PASS: owner estimate snapshot, JSONB confirmation, legacy omission, rollback and dirty draft hydration.');
 }
 const unnamed=document.validateDesign({...withRoof,version:8,openings:[...withRoof.openings,{id:"upper-cutout",wallId:"upper-wall",kind:"wall-cutout",offset:0,sill:0,width:1,height:1,outline:[{x:0,z:0},{x:1,z:0},{x:0,z:1}]}],roofOpenings:withRoof.roofOpenings.map(o=>({...o,kind:'cutout',outline:[{x:0,z:0},{x:1,z:0},{x:0,z:1}]})),levels:[...withRoof.levels,{id:'upper',name:'Upper',elevation:3.048}],nodes:[...withRoof.nodes,{id:'up-a',x:5,z:0},{id:'up-b',x:8,z:0}],walls:[...withRoof.walls,{...withRoof.walls[0],id:'upper-wall',levelId:'upper',start:'up-a',end:'up-b'}]});
 const { materialQuantities } = load(root + 'material-quantities.ts', {
   './document': document,
   '../scene-units': sceneUnits,
 });
 const upperArea = materialQuantities(unnamed, 'upper').find(row => row.label === 'Net wall area · one face');
 assert.ok(Math.abs(upperArea.total - (3 * 2.4384 - .5)) < 1e-8, 'Subtract triangular wall cutout');
 const roofArea = materialQuantities(unnamed).find(row => row.label === 'Net roof area');
 assert.ok(Math.abs(roofArea.total - (3.048 ** 2 - .254 ** 2 / 2)) < 1e-8, 'Subtract triangular roof cutout');
 const labeled = {...unnamed, version:10};
 for (const key of ["walls","floors","roofs","openings","roofOpenings"]) labeled[key] = unnamed[key].map(item => ({...item,name:"Named " + item.id}));
 labeled.openings = labeled.openings.map(o => o.kind === 'door' ? {...o,operation:'slidingWood',isOpen:true} : o);
 const appearance = {color:'#804020',transparency:35,texture:'https://demo.public.blob.vercel-storage.com/brick.png'};
 const styled = {...labeled,version:11};
 for (const key of ['walls','floors','roofs','openings','roofOpenings']) styled[key] = labeled[key].map(item => ({...item,appearance}));
 const complete = document.validateDesign(styled);
 assert.deepEqual({...complete.walls[0].appearance},appearance);
 assert.throws(() => document.validateDesign({...styled,version:10}));
 for (const invalid of [{transparency:-1},{transparency:101},{color:'invalid'},{texture:'javascript:invalid'}])
   assert.throws(() => document.validateDesign({...styled,walls:styled.walls.map(wall => ({...wall,appearance:invalid}))}));
 for (const key of ["walls","floors","roofs","openings","roofOpenings"]) assert(complete[key].every(item => item.name === "Named " + item.id));
 assert.throws(()=>document.validateDesign({...labeled,version:8}));
 const styledInput = { ...input, architecture: { version: 1, document: complete } };
 workspaceWriteFault = 'reordered';
 assert.equal((await save(request(styledInput))).status, 200, 'Reordered JSONB keys in object appearance must survive Project Save.');
 const beforeAppearanceFault = structuredClone(stored);
 workspaceWriteFault = 'changed-appearance';
 assert.equal((await save(request(styledInput))).status, 500, 'Changed appearance values must still fail Save confirmation.');
 assert.deepEqual(stored, beforeAppearanceFault, 'A changed appearance value rolls back the full snapshot.');
 workspaceWriteFault = null;
 const fullResponse=await get({url:'http://local/api/map/threed?projectId=15'}),fullSession=session.buildThreeDProjectSession(fullResponse.body,'15');assert(fullSession.success);
 const fullDraft=await hydrateDashboard(fullSession.session,{current:new Map([['15',architecture.projectArchitectureDraft()]])});
 assert.equal(JSON.stringify(fullDraft.history.present),JSON.stringify(complete),'Stable level/entity IDs, dimensions, doors, roofs and roof openings survive PUT/GET/hydration.');assert(!architecture.architectureIsDirty(fullDraft));
 console.log('PASS: reordered JSONB appearance keys survive Project Save/reopen; changed appearance values roll back the snapshot.');
 const outdoorFloors = ['deck', 'patio', 'driveway'].map(surface => ({
   ...complete.floors[0],
   id: surface + '-1',
   name: 'Front ' + surface,
   surface,
   elevation: surface === 'deck' ? 0.6096 : 0.0254,
 }));
 const outdoorDesign = document.validateDesign({
   ...complete,
   version: 12,
   floors: [...complete.floors, ...outdoorFloors],
 });
 assert.equal(document.floorSurfaceLabel(outdoorDesign.floors[0]), 'Floor');
 assert.throws(() => document.validateDesign({ ...outdoorDesign, version: 11 }), /Unsupported/);
 for (const surface of ['roof', 'constructor', null]) {
   assert.throws(() => document.validateDesign({
     ...outdoorDesign,
     floors: [{ ...outdoorFloors[0], surface }],
   }), /Choose Deck, Patio or Driveway/);
 }
 assert.equal((await save(request({ ...input, architecture: { version: 1, document: outdoorDesign } }))).status, 200);
 const outdoorResponse = await get({ url: 'http://local/api/map/threed?projectId=15' });
 const outdoorSession = session.buildThreeDProjectSession(outdoorResponse.body, '15');
 assert(outdoorSession.success);
 assert.equal(JSON.stringify(outdoorSession.session.architecture.document), JSON.stringify(outdoorDesign));
 for (const mode of ['replace', 'merge']) {
   let suffix = 0;
   const imported = architecture.importProjectArchitecture(source, outdoorDesign, mode, () => 'imported-' + ++suffix);
   assert.equal(imported.version, 12);
   for (const floor of outdoorFloors) {
     const restored = imported.floors.find(item => item.surface === floor.surface);
     assert(restored);
     assert.notEqual(restored.id, floor.id);
     assert.equal(restored.name, floor.name);
     assert.equal(restored.elevation, floor.elevation);
     assert.deepEqual({ ...restored.appearance }, appearance);
   }
 }
 console.log('PASS: v12 Deck, Patio and Driveway Project Save/reopen, merge/replace imports, existing Floors and strict surface validation (mock persistence).');
 const stair = {
   id: 'entry-flight',
   levelId: outdoorDesign.levels[0].id,
   anchor: 'stair-origin',
   direction: 90,
   startY: 0.0254,
   endY: 0.5588,
   stepHeight: 0.1778,
   stepLength: 0.2794,
   width: 0.9144,
   name: 'Entry Stairs',
   appearance,
 };
 const stairDesign = document.validateDesign({
   ...outdoorDesign,
   version: 13,
   nodes: [...outdoorDesign.nodes, { id: stair.anchor, x: 5, z: 10 }],
   stairs: [stair],
 });
 assert.equal(document.stairLayout(stair).count, 3, 'An integral number of risers survives metre conversion.');
 assert.equal(document.stairLayout({ ...stair, endY: -0.5 }).count, 3);
 assert(document.stairLayout({ ...stair, endY: -0.5 }).rise < 0);
 assert.equal(document.stairLayout({ ...stair, endY: 0.6 }).count, 4, 'Partial rises are evenly distributed.');
 for (const invalid of [{ startY: stair.endY }, { width: 0 }, { stepLength: -1 }, { stepHeight: Infinity }, { endY: 100, stepHeight: 0.0254 }, { anchor: 'missing' }, { id: stair.anchor }, { extra: true }]) {
   assert.throws(() => document.validateDesign({ ...stairDesign, stairs: [{ ...stair, ...invalid }] }));
 }
 assert.throws(() => document.validateDesign({ ...stairDesign, version: 12 }), /Unsupported/);
 assert.equal(document.entityLevelId(stairDesign, stair.id), stair.levelId);
 assert(document.levelDocument(stairDesign, stair.levelId).nodes.some(node => node.id === stair.anchor));
 assert.equal(document.visibleLevelsDocument(stairDesign, []).stairs.length, 0);
 assert(!document.removeEntity(stairDesign, stair.id).nodes.some(node => node.id === stair.anchor));
 assert.equal((await save(request({ ...input, architecture: { version: 1, document: stairDesign } }))).status, 200);
 const stairResponse = await get({ url: 'http://local/api/map/threed?projectId=15' });
 const stairSession = session.buildThreeDProjectSession(stairResponse.body, '15');
 assert(stairSession.success);
 assert.equal(JSON.stringify(stairSession.session.architecture.document), JSON.stringify(stairDesign));
 for (const mode of ['replace', 'merge']) {
   let suffix = 0;
   const imported = architecture.importProjectArchitecture(outdoorDesign, stairDesign, mode, () => 'stair-import-' + ++suffix);
   const [flight] = imported.stairs;
   assert.notEqual(flight.id, stair.id);
   assert.notEqual(flight.levelId, stair.levelId);
   assert.notEqual(flight.anchor, stair.anchor);
   assert.deepEqual(Array.from(document.stairFootprint(imported, flight)), Array.from(document.stairFootprint(stairDesign, stair)));
 }
 console.log('PASS: Design v13 Stairs validation, equal risers, Level visibility, node cleanup, fresh import IDs and Project Save/reopen (mock persistence).');
 const hingedDesign = document.validateDesign({
   ...stairDesign,
   version: 14,
   openings: stairDesign.openings.map(opening => opening.kind === 'door'
     ? { ...opening, operation: 'inward', hingeSide: 'end', isOpen: false }
     : opening),
 });
 const hingeInput = { ...input, architecture: { version: 1, document: hingedDesign } };
 const projectBeforeHingeSave = structuredClone(stored);
 const saveProjection = scope.saveProjectDesignProjection;
 scope.saveProjectDesignProjection = async () => { throw new Error('v14 constraint unavailable'); };
 const rejectedHinge = await save(request(hingeInput));
 scope.saveProjectDesignProjection = saveProjection;
 assert.equal(rejectedHinge.status, 503);
 assert.match(rejectedHinge.body.error, /version-14 database constraint update/);
 assert.deepEqual(stored, projectBeforeHingeSave);
 assert.equal((await save(request(hingeInput))).status, 200);
 const hingedResponse = await get({ url: 'http://local/api/map/threed?projectId=15' });
 const hingedSession = session.buildThreeDProjectSession(hingedResponse.body, '15');
 assert(hingedSession.success);
 assert.equal(JSON.stringify(hingedSession.session.architecture.document), JSON.stringify(hingedDesign));
 for (const mode of ['replace', 'merge']) {
   let suffix = 0;
   const imported = architecture.importProjectArchitecture(outdoorDesign, hingedDesign, mode, () => 'door-import-' + ++suffix);
   const door = imported.openings.find(opening => opening.id.startsWith('door-import-') && opening.kind === 'door');
   assert.equal(door.hingeSide, 'end');
   assert.equal(door.operation, 'inward');
   assert.equal(door.isOpen, false);
 }
 console.log('PASS: Design v14 keeps Door hinge side, swing, and open state through Project Save/reopen and merge/replace imports (mock persistence).');
 const positionedDesign = document.validateDesign({
   ...hingedDesign,
   version: 21,
   openings: hingedDesign.openings.map(item => item.kind === 'wall-cutout' ? item : ({
     ...item,
     framePosition: item.kind === 'door' ? 'flush' : 'outset',
   })),
 });
 assert.equal((await save(request({
   ...input,
   architecture: {
     version: 1,
     document: positionedDesign,
   },
 }))).status, 200);
 const frameResponse = await get({ url: 'http://local/api/map/threed?projectId=15' });
 const frameSession = session.buildThreeDProjectSession(frameResponse.body, '15');
 assert(frameSession.success);
 assert.equal(JSON.stringify(frameSession.session.architecture.document), JSON.stringify(positionedDesign));
 for (const mode of ['replace', 'merge']) {
   let suffix = 0;
   const imported = architecture.importProjectArchitecture(outdoorDesign, positionedDesign, mode, () => 'frame-import-' + ++suffix);
   assert.equal(imported.openings.find(item => item.id.startsWith('frame-import-') && item.kind === 'door').framePosition, 'flush');
 }
 console.log('PASS: Frame position survives mocked Project Save, reopen and both import modes.');
 const stairOutline = [
   { x: 0, z: 0 },
   { x: 0, z: 1 },
   { x: 1, z: .75 },
   { x: 1, z: .25 },
 ];
 const outlinedDesign = document.validateDesign({ ...hingedDesign, version: 15, stairs: [{ ...stair, outline: stairOutline }] });
 assert.equal((await save(request({ ...input, architecture: { version: 1, document: outlinedDesign } }))).status, 200);
 const outlinedResponse = await get({ url: 'http://local/api/map/threed?projectId=15' });
 const outlinedSession = session.buildThreeDProjectSession(outlinedResponse.body, '15');
 assert(outlinedSession.success);
 assert.equal(JSON.stringify(outlinedSession.session.architecture.document), JSON.stringify(outlinedDesign));
 const flipped = properties.editObject(outlinedDesign, stair.id, { field: 'flipX' });
 assert.equal(JSON.stringify(flipped.stairs[0].outline), JSON.stringify(stairOutline.map(point => ({ ...point, z: 1 - point.z }))));
 let outlineImportId = 0;
 const importedOutline = architecture.importProjectArchitecture(source, outlinedDesign, 'merge', () => 'stair-outline-import-' + ++outlineImportId);
 assert.equal(JSON.stringify(importedOutline.stairs[0].outline), JSON.stringify(stairOutline));
 assert.notEqual(importedOutline.stairs[0].anchor, stair.anchor);
 console.log('PASS: Design v15 keeps stair outlines through Project Save/reopen, mirroring, and JSON merge (mock persistence).');
 const taperedWindow = {
   id: 'tapered-window',
   wallId: 'sloped-host',
   name: 'Gable window',
   kind: 'window',
   offset: 0.5,
   width: 2,
   sill: 0.2,
   height: 1.5,
   outline: [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 1 }, { x: 0, z: 0.5 }],
   appearance,
 };
 const peakedDoor = {
   id: 'peaked-door',
   wallId: 'sloped-host',
   name: 'Entry',
   kind: 'door',
   offset: 3.4,
   width: 1,
   sill: 0,
   height: 2,
   operation: 'outward',
   hingeSide: 'end',
   isOpen: true,
   outline: [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 0.8 }, { x: 0.5, z: 1 }, { x: 0, z: 0.8 }],
   appearance,
 };
 const slopedHost = {
   ...document.newDesign(),
   version: 16,
   stairs: [],
   nodes: [{ id: 'start', x: 0, z: 0 }, { id: 'end', x: 6, z: 0 }],
   walls: [{
     ...source.walls[0],
     id: 'sloped-host',
     start: 'start',
     end: 'end',
     height: 1.2,
     endHeight: 3,
   }],
 };
 const framedDesign = document.validateDesign({ ...slopedHost, openings: [taperedWindow, peakedDoor] });
 const { outline: windowRing, ...rectangularWindow } = taperedWindow;
 assert.throws(() => document.validateDesign({ ...slopedHost, openings: [rectangularWindow] }), /taller than/);
 assert.throws(() => document.validateDesign({ ...framedDesign, version: 15 }), /Unsupported/);
 for (const change of [
   { outline: [] }, { outline: [...windowRing, windowRing[0]] }, { outline: Array(65).fill(windowRing[0]) },
   { outline: [windowRing[0], windowRing[2], windowRing[1], windowRing[3]] },
   { outline: windowRing.map(p => ({ ...p, x: p.x / 2 })) },
   { outline: windowRing.map(p => ({ ...p, z: -p.z })) },
   { outline: windowRing.map(p => ({ ...p, extra: true })) },
   { offset: 0 }, { sill: 0 }, { height: 1.8 },
 ]) {
   assert.throws(() => document.validateDesign({ ...slopedHost, openings: [{ ...taperedWindow, ...change }] }));
 }
 assert.throws(() => document.validateDesign({ ...slopedHost, openings: [{ ...peakedDoor, sill: 0.1 }] }), /Door sill/);
 assert.throws(() => document.validateDesign({ ...slopedHost, openings: [taperedWindow, { ...peakedDoor, offset: 2.51, height: 1.4 }] }), /overlap/);
 const lowerTriangle = {
   ...taperedWindow,
   offset: 3,
   width: 1,
   height: 1,
   outline: [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 0, z: 1 }],
 };
 const upperTriangle = {
   ...lowerTriangle,
   id: 'upper-window',
   offset: 3.1,
   sill: lowerTriangle.sill + 0.1,
   outline: [{ x: 1, z: 1 }, { x: 1, z: 0 }, { x: 0, z: 1 }],
 };
 assert.doesNotThrow(() => document.validateDesign({ ...slopedHost, openings: [lowerTriangle, upperTriangle] }),
   'Two triangular Windows fit when their bounds overlap and their actual edges clear one another.');
 assert.throws(() => document.validateDesign({
   ...slopedHost,
   openings: [lowerTriangle, { ...upperTriangle, offset: 3.005, sill: lowerTriangle.sill + 0.005 }],
 }), /overlap/);
 for (const operation of Object.keys(document.doorOperations)) {
   assert.equal(document.validateDesign({ ...slopedHost, openings: [{ ...peakedDoor, operation }] }).openings[0].operation, operation);
 }
 const framedInput = { ...input, architecture: { version: 1, document: framedDesign } };
 const priorFramedProject = structuredClone(stored);
 scope.saveProjectDesignProjection = async () => { throw new Error('v16 constraint unavailable'); };
 try {
   const rejected = await save(request(framedInput));
   assert.equal(rejected.status, 503);
   assert.match(rejected.body.error, /version-16 database constraint update/);
   assert.deepEqual(stored, priorFramedProject);
 } finally {
   scope.saveProjectDesignProjection = saveProjection;
 }
 assert.equal((await save(request(framedInput))).status, 200);
 const framedResponse = await get({ url: 'http://local/api/map/threed?projectId=15' });
 const framedSession = session.buildThreeDProjectSession(framedResponse.body, '15');
 assert(framedSession.success);
 assert.equal(JSON.stringify(framedSession.session.architecture.document), JSON.stringify(framedDesign));
 for (const mode of ['merge', 'replace']) {
   let suffix = 0;
   const imported = architecture.importProjectArchitecture(source, document.parseDesign(JSON.stringify(framedDesign)), mode, () => 'framed-import-' + ++suffix);
   for (const original of framedDesign.openings) {
     const copied = imported.openings.find(item => item.name === original.name);
     assert(copied && copied.id !== original.id && copied.wallId !== original.wallId);
     assert(imported.walls.some(wall => wall.id === copied.wallId));
     assert.equal(JSON.stringify({ ...copied, id: original.id, wallId: original.wallId }), JSON.stringify(original));
   }
 }
 console.log('PASS: Design v16 polygonal Windows and Doors validate per-corner Wall clearance, reject invalid rings, retain every Door operation, and round-trip Project Save/reopen and both JSON imports (mock persistence).');
 const originalAnchor = stairDesign.nodes.find(node => node.id === stair.anchor);
 const movedX = properties.setStairPosition(stairDesign, stair.id, 'x', -12 * document.INCH);
 const movedXZ = properties.setStairPosition(movedX, stair.id, 'z', 0.45);
 assert.deepEqual({ ...movedX.nodes.find(node => node.id === stair.anchor) }, {
   ...originalAnchor,
   x: -0.3048,
 });
 assert.deepEqual({ ...movedXZ.nodes.find(node => node.id === stair.anchor) }, {
   ...originalAnchor,
   x: -0.3048,
   z: 0.45,
 });
 assert.deepEqual(movedXZ.stairs, stairDesign.stairs, 'Moving the anchor preserves flight ID, elevations and step dimensions.');
 const beforePosition = history.designHistory(stairDesign);
 const afterPosition = history.commitDesign(beforePosition, movedX);
 assert.deepEqual(history.undoDesign(afterPosition).present, stairDesign);
 assert.deepEqual(history.redoDesign(history.undoDesign(afterPosition)).present, movedX);
 assert.throws(() => properties.setStairPosition(stairDesign, stair.id, 'x', 1001));
 const sharedDesign = {
   ...stairDesign,
   stairs: [{ ...stair, anchor: stairDesign.walls[0].start }],
 };
 let sharedId = 0;
 const sharedImport = architecture.importProjectArchitecture(outdoorDesign, sharedDesign, 'replace', () => 'shared-' + ++sharedId);
 const sharedFlight = sharedImport.stairs[0];
 const wallBefore = properties.entityPoints(sharedImport, sharedImport.walls[0].id);
 assert.equal(sharedFlight.anchor, sharedImport.walls[0].start);
 const sharedAnchor = sharedImport.nodes.find(node => node.id === sharedFlight.anchor);
 assert.equal(properties.setStairPosition(sharedImport, sharedFlight.id, 'x', sharedAnchor.x), sharedImport);
 const detached = properties.setStairPosition(sharedImport, sharedFlight.id, 'x', 2.54);
 assert.equal(detached.stairs[0].id, sharedFlight.id);
 assert.notEqual(detached.stairs[0].anchor, sharedFlight.anchor);
 assert.equal(detached.nodes.find(node => node.id === detached.stairs[0].anchor).x, 2.54);
 assert.deepEqual(properties.entityPoints(detached, sharedImport.walls[0].id), wallBefore);
 console.log('PASS: Stairs start X/Z metre offsets, preserved flight geometry, isolated shared anchors and Undo/Redo.');
 const rotatedStairs = document.validateDesign({ ...stairDesign, stairs: [{ ...stair, direction: 33 }] });
 const flightId = stair.id;
 const original = properties.objectProperties(rotatedStairs, flightId);
 const near = (actual, expected) => assert(Math.abs(actual - expected) < 0.000002, `Expected ${actual} to be within two micrometres of ${expected}`);
 near(original.width, stair.width);
 near(original.depth, 3 * stair.stepLength);
 assert.equal(original.rotation, 33);
 let transformedFlight = rotatedStairs;
 for (const [field, value] of [['x', -3.25], ['z', 1.72], ['rotation', 123], ['depth', 2.1], ['width', 1.35]]) {
   const old = properties.objectProperties(transformedFlight, flightId);
   transformedFlight = properties.editObject(transformedFlight, flightId, { field, value });
   const current = properties.objectProperties(transformedFlight, flightId);
   for (const name of ['x', 'z', 'rotation', 'width', 'depth']) near(current[name], name === field ? value : old[name]);
   assert.equal(document.stairLayout(transformedFlight.stairs[0]).count, 3);
   assert.equal(transformedFlight.stairs[0].startY, stair.startY);
   assert.equal(transformedFlight.stairs[0].endY, stair.endY);
   assert.equal(transformedFlight.stairs[0].anchor, stair.anchor);
 }
 for (const [field, axis] of [['flipX', 'x'], ['flipZ', 'z']]) {
   const before = properties.entityPoints(transformedFlight, flightId);
   const center = properties.objectProperties(transformedFlight, flightId);
   const flipped = properties.editObject(transformedFlight, flightId, { field });
   const after = properties.entityPoints(flipped, flightId);
   // Reflection reverses left and right on both the starting and ending edges.
   for (const [from, to] of [[0, 1], [1, 0], [2, 3], [3, 2]]) {
     for (const coordinate of ['x', 'z']) near(after[to][coordinate], coordinate === axis ? 2 * center[axis] - before[from][axis] : before[from][coordinate]);
   }
   assert.equal(flipped.stairs[0].endY, stair.endY);
   assert.deepEqual(history.undoDesign(history.commitDesign(history.designHistory(transformedFlight), flipped)).present, transformedFlight);
 }
 assert.throws(() => properties.editObject(transformedFlight, flightId, { field: 'width', value: 0 }));
 assert.throws(() => properties.editObject(transformedFlight, flightId, { field: 'depth', value: -2 }));
 const sharedRotated = properties.editObject(sharedImport, sharedFlight.id, { field: 'rotation', value: 180 });
 assert.notEqual(sharedRotated.stairs[0].anchor, sharedAnchor.id);
 assert.deepEqual(properties.entityPoints(sharedRotated, sharedImport.walls[0].id), wallBefore);
 console.log('PASS: centered Stairs position, rotated local width/run, rotation and world-axis flips, isolated anchors and Undo.');
 for (const units of ['metric','imperial']) {
  const unitInput={...input,viewState:{...view,design:{...workspace.defaultDesignWorkspace(),measurementUnits:units}}};
  assert.equal((await save(request(unitInput))).status,200);
  assert.equal(stored.config.measurementUnits,units);
  const response=await get({url:'http://local/api/map/threed?projectId=15'});
  const reopenedUnits=session.buildThreeDProjectSession(response.body,'15');assert(reopenedUnits.success);
  const restoredUnits=await hydrateDashboard(reopenedUnits.session,{current:new Map()});
  assert.equal(restoredUnits.workspace.measurementUnits,units);
  assert(!architecture.architectureIsDirty(restoredUnits),'Restored unit preferences start clean.');
  assert.equal(JSON.stringify(restoredUnits.history.present),JSON.stringify(source),'Display preference never rescales geometry.');
  assert.deepEqual(stored.config.unrelated,{keep:true});
 }
 const beforeInvalidUnits=JSON.stringify(stored);
 assert.equal((await save(request({...input,viewState:{...view,design:{...workspace.defaultDesignWorkspace(),measurementUnits:'yards'}}}))).status,400);
 assert.equal(JSON.stringify(stored),beforeInvalidUnits,'Invalid units leave the complete Project unchanged.');
 const THREE=require('three'),merge=await import('three/examples/jsm/utils/BufferGeometryUtils.js');
 const textureUrl = 'https://demo.public.blob.vercel-storage.com/deck.png';
 const texture = new THREE.Texture();
 class FixtureTextureLoader {
   load(url) {
     assert.equal(url, textureUrl);
     return texture;
   }
 }
 const geometry=load(root+'geometry.ts',{
   three: { ...THREE, TextureLoader: FixtureTextureLoader },
   'three/examples/jsm/utils/BufferGeometryUtils.js': merge,
   './document': document,
   './surface-texture': load(root+'surface-texture.ts', {
     './surface-pixels': load(root+'surface-pixels.ts', {}),
     three: THREE,
     './document': document,
   }),
 });
 const cache=new geometry.DesignGeometryCache();cache.update(reopened.session.architecture.document,'door');
 const world=new THREE.Scene(),existing=new THREE.Mesh(new THREE.BoxGeometry(1,1,1));existing.position.set(10,0,5);world.add(existing);cache.group.scale.setScalar(1/reopened.session.metersPerSceneUnit);world.add(cache.group);world.updateMatrixWorld(true);
 const wall=cache.group.getObjectByName('w1');assert(wall);const bounds=new THREE.Box3().setFromObject(wall);assert(Math.abs(bounds.max.x-10.25)<.01,'A 10 ft room must occupy 10 Scene units plus half-wall thickness.');
 const nativeColor = wall.material.color.getHexString();
 for (const transparency of [0, 25, 100, undefined]) {
   const appearance = { color: '#ab3456' };
   if (transparency !== undefined) appearance.transparency = transparency;
   const styledDocument = {...source, version:11, walls:source.walls.map(item => item.id === 'w1' ? {...item, appearance} : item)};
   cache.update(styledDocument, null, undefined, true, true, 75);
   assert.equal(wall.material.opacity, transparency === undefined ? .25 : 1 - transparency / 100);
   assert.equal(wall.material.color.getHexString(), 'ab3456');
 }
 cache.update(source, null, undefined, true, true, 75);
 assert.equal(wall.material.color.getHexString(), nativeColor);
 assert.equal(wall.material.opacity, .25);
 const surfaceMesh = cache.group.getObjectByName('floor');
 const outdoor = {
   ...source,
   levels: [{ ...source.levels[0], elevation: 3 }],
 };
 const brownDeck = {
   ...outdoor,
   floors: [{ ...source.floors[0], surface: 'deck', appearance: { color: '#694932' } }],
 };
 cache.update(brownDeck, 'floor');
 const deckMaterial = surfaceMesh.material;
 const deckGeometry = surfaceMesh.geometry;
 assert.equal(deckMaterial.color.getHexString(), '694932');
 const highlightedDeck = deckMaterial.color.clone().add(deckMaterial.emissive);
 assert(highlightedDeck.r > deckMaterial.color.r, 'Selection adds a visible highlight.');
 assert(highlightedDeck.r > highlightedDeck.g && highlightedDeck.g > highlightedDeck.b, 'Selected brown Deck stays warm.');
 cache.update(brownDeck, null);
 assert.equal(deckMaterial.emissive.getHex(), 0, 'Deselecting clears the glow.');
 assert.equal(deckMaterial.color.getHexString(), '694932');
 assert.equal(surfaceMesh.geometry, deckGeometry, 'Selection reuses the Deck geometry.');
 console.log('PASS: brown Deck retains its material hue on 3D selection and deselection.');
 for (const [surface, elevation, color] of [['deck', .6, 'ac7852'], ['patio', .05, 'b4a596'], ['driveway', .05, '66717a']]) {
   const floor = { ...source.floors[0], surface, elevation };
   cache.update({ ...outdoor, floors: [floor] }, null);
   assert.equal(cache.group.getObjectByName('floor'), surfaceMesh);
   assert.equal(surfaceMesh.material.color.getHexString(), color);
   assert.ok(Math.abs(surfaceMesh.geometry.boundingBox.max.y - (3 + elevation)) < 1e-5);
   const expectedBottom = 3 + elevation - floor.thickness - (surface === 'deck' ? 36 * .0254 : 0);
   assert.ok(Math.abs(surfaceMesh.geometry.boundingBox.min.y - expectedBottom) < 1e-5);
   const solid = surfaceMesh.geometry;
   if (surface === 'driveway') {
     assert.equal(surfaceMesh.material.map, null);
   } else {
     assert(surfaceMesh.material.map?.isDataTexture, surface + ' should use its built-in finish.');
     cache.update({ ...outdoor, floors: [floor] }, 'floor');
     const { color: base, emissive: glow } = surfaceMesh.material;
     assert(glow.r > 0);
     assert(Math.abs(glow.g / glow.r - base.g / base.r) < 1e-5, 'Selection preserves the finish tint.');
     assert(Math.abs(glow.b / glow.r - base.b / base.r) < 1e-5, 'Selection preserves the finish tint.');
   }
   const appearance = { color: '#223344', texture: textureUrl, transparency: 40 };
   cache.update({ ...outdoor, floors: [{ ...floor, appearance }] }, null, undefined, true, true, 75);
   assert.equal(surfaceMesh.material.color.getHexString(), '223344');
   assert.equal(surfaceMesh.material.map, texture);
   assert.equal(surfaceMesh.material.opacity, .6);
   assert.equal(surfaceMesh.geometry, solid, 'Appearance changes retain outdoor polygon geometry.');
 }
 const preview = load('src/components/threed/design/DesignPreview.tsx', {
   react: {
     useRef: () => ({ current: null }),
     useState: value => [value, () => {}],
     useLayoutEffect() {},
   },
   'react/jsx-runtime': { jsx, jsxs: jsx },
   '@react-three/fiber': {},
   '@/components/threed/shared/SafeCanvas': { SafeCanvas: 'Canvas' },
   '@react-three/drei': { OrbitControls: 'OrbitControls' }, '@react-three/drei/legacy': { Grid: 'Grid' },
   three: THREE,
   '@/components/ui/button': { Button: 'button' },
   '@/libraries/services/threed/design/document': document,
   '@/libraries/services/threed/design/geometry': geometry,
 });
 for (const [visibleLevelId, elevation] of [[['ground'], 3], [[], 0], ['ground', 3]]) {
   const tree = preview.DesignPreview({
     document: outdoor,
     visibleLevelId,
     selected: null,
     onSelect() {},
   });
   assert.equal(flatten(tree).find(node => node.type === 'Grid').props.position[1], elevation - .16);
 }
 cache.update(source, null);
 const geometryIdentity=wall.geometry;cache.update(source,'floor');assert.equal(wall.geometry,geometryIdentity);assert.equal(existing.parent,world);assert.equal(existing.position.x,10);cache.dispose();assert.equal(existing.parent,world,'Architecture cleanup must retain the Model owner.');
 console.log('PASS: actual Project snapshot transaction and load roundtrip with existing Model, room/floor/door, Scene transparency, owner guards, malformed/oversized input rejection, atomic failure, legacy Save preservation, pending-edit acknowledgment, safe merge/replace IDs and real Scene-unit geometry. No database connection.');
}
run().catch(error=>{console.error(error);process.exitCode=1;});

// Execute the Dashboard restoration effect against delayed and missing Scene references.
let restoreEffect;
function findRestore(node){if(ts.isCallExpression(node)&&node.expression.getText(sceneAst)==='useEffect'&&node.arguments[0]?.getText(sceneAst).includes('restoredWorkspaceRef.current = initialProjectViewState'))restoreEffect=node.arguments[0].getText(sceneAst);ts.forEachChild(node,findRestore);}findRestore(sceneAst);assert(restoreEffect);
const restoredUI={};const restoreContext={loading:false,canEditProject:true,viewMode:'design',isThreeDPresentationComplete:false,restoredWorkspaceRef:{current:null},initialProjectViewState:{workspace:{selectedMarkerId:'model-1',inspector:{kind:'sensor',id:'sensor-1'},panel:'assets',assetSearch:'',assetType:'models'}},projectRuntimeMarkers:[{id:'model-1',type:'models',metadata:{sensors:[{id:'sensor-1'}]}}],sensorGroupsWorkspace:{loading:false,groups:[]},readPhysicsSensorCuboids:metadata=>metadata.sensors,groundMapInspector:{setOpen:value=>restoredUI.ground=value},openModelLibrary:()=>{restoredUI.library=true}};
for(const name of ['SelectedMarker','SensorInspector','GroupInspector','IsProjectSummaryOpen','IsProjectAssetsOpen','ProjectAssetSearch','ProjectAssetType','IsScenariosOpen','IsProjectSetupOpen'])restoreContext['set'+name]=value=>restoredUI[name]=value;
restoreContext.isModelCategorySelection = require('../services/threed/models/model-library-collections-core.ts').isModelCategorySelection;
const restore=vm.runInNewContext(compile('('+restoreEffect+')'),restoreContext);restore();assert.equal(Object.keys(restoredUI).length,0,'Do not restore before Scene readiness.');restoreContext.isThreeDPresentationComplete=true;restore();assert.equal(restoredUI.SelectedMarker.id,'model-1');assert.equal(restoredUI.SensorInspector.sensorId,'sensor-1');
assert.equal(restoredUI.ProjectAssetType, 'models', 'Existing Project Assets filters still restore');
restoreContext.initialProjectViewState = { workspace: { panel: 'assets', assetSearch: 'tools', assetType: 'category:11' } };
restore();
assert.equal(restoredUI.ProjectAssetType, 'category:11', 'Saved catalog categories restore by ID');
assert.equal(restoredUI.ProjectAssetSearch, 'tools');
restoreContext.initialProjectViewState={workspace:{selectedMarkerId:'deleted',inspector:{kind:'sensor',id:'missing'},panel:'none',assetSearch:'',assetType:'models'}};restore();assert.equal(restoredUI.SelectedMarker,null);assert.equal(restoredUI.SensorInspector,null);
restoreContext.initialProjectViewState={workspace:{selectedMarkerId:null,inspector:{kind:'group',id:'missing'},panel:'none',assetSearch:'',assetType:'all'}};restore();assert.equal(restoredUI.GroupInspector,null);
console.log('PASS: actual inspector hydration waits for Scene readiness and ignores missing marker, Sensor and Group references.');

const cameraFile='src/components/map/ThreeDScene.tsx',cameraAst=ts.createSourceFile(cameraFile,fs.readFileSync(cameraFile,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let cameraEffect;
function findCamera(node){if(ts.isCallExpression(node)&&node.expression.getText(cameraAst)==='useEffect'&&node.arguments[0]?.getText(cameraAst).includes('restoredProjectViewKeyRef.current = key'))cameraEffect=node.arguments[0].getText(cameraAst);ts.forEachChild(node,findCamera);}findCamera(cameraAst);assert(cameraEffect);
const compatible=vm.runInNewContext(compile(functionSource(cameraFile,'isSavedCameraCompatibleWithScene')+';isSavedCameraCompatibleWithScene;'),{});
const projection={position:{set(...values){this.values=values}},isPerspectiveCamera:true,updateProjectionMatrix(){this.updated=true}};const target={set(...values){this.values=values}};
const cameraContext={controlsReady:false,controlsRef:{current:{object:projection,target,update(){}}},initialViewState:{cameraPosition:{x:10000,y:10,z:10000},cameraTarget:{x:9990,y:0,z:9990},cameraZoom:1.5,cameraFov:60,activeLayers:['models'],environment:'sunset',autoRotate:false,showGrid:false,showGizmo:true},projectId:15,restoredProjectViewKeyRef:{current:null},isSavedCameraCompatibleWithScene:compatible,availableLayers:['models'],autoRotate:false,resolveRestoredThreeDActiveLayers:value=>value,updateGeographicCompass(){},zoomToPosition(){throw Error('Saved camera must not auto-fit to Model bounds')}};
for(const name of new Set(cameraEffect.match(/\bset[A-Z]\w+/g)))cameraContext[name]=()=>{};
const restoreCamera=vm.runInNewContext(compile('('+cameraEffect+')'),cameraContext);restoreCamera();assert.equal(projection.updated,undefined);cameraContext.controlsReady=true;restoreCamera();assert.deepEqual(projection.position.values,[10000,10,10000]);assert.deepEqual(target.values,[9990,0,9990]);assert.equal(projection.zoom,1.5);assert.equal(projection.fov,60);assert(projection.updated);projection.position.values=[12,13,14];restoreCamera();assert.deepEqual(projection.position.values,[12,13,14],'Later renders must not reapply saved camera over user navigation.');
cameraContext.DEFAULT_SCENE_CAMERA_FOV = viewStateCore.DEFAULT_SCENE_CAMERA_FOV;
cameraContext.projectId = 16;
delete cameraContext.initialViewState.cameraFov;
delete cameraContext.initialViewState.cameraZoom;
restoreCamera();
assert.equal(projection.fov, 45, 'An older snapshot must not inherit the previous Project field of view.');
assert.equal(projection.zoom, 1);
projection.fov = 73;
cameraContext.projectId = 17;
cameraContext.initialViewState = undefined;
cameraContext.projectAppearance = viewStateCore.defaultProjectSetup().threeD;
restoreCamera();
assert.equal(projection.fov, 45, 'Project Setup starts with the Canvas lens.');
projection.fov = 53;
restoreCamera();
assert.equal(projection.fov, 53, 'Scene Setup adjustments survive rerenders.');
console.log('PASS: camera restoration waits for controls, preserves navigation and isolates the lens across saved, legacy and new Projects.');

const { defaultProjectSetup, resolveProjectSimulationVisibility } = viewStateCore;
assert.equal(defaultProjectSetup().threeD.showSimulations, false);
assert.equal(resolveProjectSimulationVisibility(undefined, undefined), false, 'A new Scene starts with Simulations hidden.');
for (const showSimulations of [false, true]) {
  assert.equal(resolveProjectSimulationVisibility(undefined, { showSimulations }), showSimulations);
  assert.equal(resolveProjectSimulationVisibility({ showSimulations }, { showSimulations: !showSimulations }), showSimulations);
}
assert.equal(resolveProjectSimulationVisibility({}, undefined), true, 'Older saved Scenes retain their visible default.');
console.log('PASS: new Projects start with Simulations hidden and saved visibility takes precedence.');

// Run the actual Assets -> Project selection and Locate callbacks in each visible mode.
let selectionSource, locateSource;
function findInventoryCallbacks(node){
 if(ts.isVariableDeclaration(node)&&node.name.getText(sceneAst)==='selectArchitecture')selectionSource=node.initializer.arguments[0].getText(sceneAst);
 if(ts.isJsxAttribute(node)&&node.name.getText(sceneAst)==='onLocateArchitecture')locateSource=node.initializer.expression.getText(sceneAst);
 ts.forEachChild(node,findInventoryCallbacks);
}findInventoryCallbacks(sceneAst);
const selectionContext={selectedProjectId:'15',architectureDrafts:{current:new Map([['15',architecture.projectArchitectureDraft(captured)],['16',architecture.projectArchitectureDraft()]])},entityLevelId:document.entityLevelId,defaultDesignWorkspace:workspace.defaultDesignWorkspace,renderArchitecture:()=>{},setSelectedMarker:value=>assert.equal(value,null),setSelectedIncident:value=>assert.equal(value,null),setSensorInspector:value=>assert.equal(value,null),setGroupInspector:value=>assert.equal(value,null),setIsTerrainDetailsOpen:value=>assert.equal(value,false),groundMapInspector:{setOpen:value=>assert.equal(value,false)}};
const selectFromAssets=vm.runInNewContext(compile('('+selectionSource+')'),selectionContext);
selectFromAssets('door');assert.equal(selectionContext.architectureDrafts.current.get('15').selected,'door');assert(selectionContext.architectureDrafts.current.get('15').workspace.sections['threed:details:v1:design:15:selected-properties']);
selectFromAssets('missing');assert.equal(selectionContext.architectureDrafts.current.get('15').selected,'door');
selectionContext.selectedProjectId='16';selectFromAssets('door');assert.equal(selectionContext.architectureDrafts.current.get('16').selected,null);
for(const mode of ['design','2d','3d','combined']){
 let frame=null,position=null,requests=0,selectedId;
 const locateContext={transform:{session:null},viewMode:mode,selectedProjectId:'15',architectureDraft:architecture.projectArchitectureDraft(captured),architectureAssets:inventory.architectureAssets,metersPerSceneUnit:.3048,selectArchitecture:id=>selectedId=id,setArchitectureFrame:fn=>frame=fn(frame),setSensorFocusPosition:value=>position=value,setSensorFocusRequest:fn=>requests=fn(requests)};
 locateContext.activeSceneOperation = false;
 locateContext.isThreeDPresentationComplete = mode !== '2d';
 locateContext.pendingMaterialFocus = { current: null };
 locateContext.loading = false;
 locateContext.handleViewModeChange = target => {
   locateContext.viewMode = target;
   return true;
 };
 locateContext.locateArchitecture = vm.runInNewContext(compile('(' + functionSource('src/app/dashboard/scene/SceneWorkspace.tsx', 'locateArchitecture') + ')'), locateContext);
 const locate=vm.runInNewContext(compile('('+locateSource+')'),locateContext);locate('w0');assert.equal(selectedId,'w0');assert.equal(locateContext.viewMode,mode);
 if(mode==='design'||mode==='2d'){assert.equal(frame.id,'w0');assert.equal(frame.projectId,'15');assert.equal(requests,0);}else {assert.equal(position.x,5);assert.equal(position.y,4);assert.equal(requests,1);}
 locate('missing');locateContext.transform.session={};locate('floor');assert.equal(selectedId,'w0');
 assert.equal(locateContext.locateArchitecture('w0', '3d'), false);
 locateContext.transform.session = null;
 assert(locateContext.locateArchitecture('floor', 'design'));
 assert.equal(frame.id, 'floor');
 assert.equal(locateContext.viewMode, 'design');
 const priorRequests = requests;
 assert(locateContext.locateArchitecture('w0', '3d'));
 if (mode === '2d') {
   const focus = vm.runInNewContext(compile('(' + effectContaining('src/app/dashboard/scene/SceneWorkspace.tsx', 'const pending = pendingMaterialFocus.current') + ')'), locateContext);
   locateContext.architectureDraft.selected = 'w0';
   focus();
   assert.equal(requests, priorRequests);
   const pending = locateContext.pendingMaterialFocus.current;
   locateContext.isThreeDPresentationComplete = true;
   focus();
   focus();
   assert.equal(locateContext.pendingMaterialFocus.current, null);
   locateContext.pendingMaterialFocus.current = pending;
   locateContext.selectedProjectId = 'other';
   focus();
   assert.equal(locateContext.pendingMaterialFocus.current, null);
   locateContext.selectedProjectId = '15';
   locateContext.pendingMaterialFocus.current = pending;
   locateContext.architectureDraft.selected = 'floor';
   focus();
   assert.equal(locateContext.pendingMaterialFocus.current, null);
 }
 assert.equal(requests, priorRequests + 1);
 assert.equal(locateContext.viewMode, '3d');
}
function effectContaining(file,needle){const ast=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let source;function visit(node){if(ts.isCallExpression(node)&&node.expression.getText(ast)==='useEffect'&&node.arguments[0]?.getText(ast).includes(needle))source=node.arguments[0].getText(ast);ts.forEachChild(node,visit);}visit(ast);assert(source);return source;}
const planContext={enabled:true,frameRequest:{id:'floor',sequence:1},framedRequest:{current:null},active:source,doc:source,entityPoints:properties.entityPoints,framePlan:navigation.framePlan,size:{width:900,height:400},setView:value=>planContext.result=value};
const frameEffect=vm.runInNewContext(compile('('+effectContaining('src/components/threed/design/DesignPlan.tsx','framedRequest.current = frameRequest')+')'),planContext);
frameEffect();assert.equal(planContext.result.scale,navigation.framePlan(properties.entityPoints(source,'floor'),planContext.size).scale);planContext.result=null;frameEffect();assert.equal(planContext.result,null,'Same request cannot override later pan/zoom or resizing.');
planContext.frameRequest={id:'floor',sequence:2};planContext.enabled=false;frameEffect();assert.equal(planContext.result,null);planContext.enabled=true;frameEffect();assert(planContext.result);
const mapContext={architectureFocus:{sequence:1,positions:[[1,2],[3,4]]},focusedArchitecture:{current:null},mapInstanceRef:{current:{fitBounds:(points,options)=>mapContext.result={points,options}}}};
const mapEffect=vm.runInNewContext(compile('('+effectContaining('src/components/map/LeafletMap.tsx','focusedArchitecture.current = architectureFocus.sequence')+')'),mapContext);mapEffect();assert.equal(mapContext.result.options.maxZoom,22);mapContext.result=null;mapEffect();assert.equal(mapContext.result,null);mapContext.architectureFocus=null;mapEffect();assert.equal(mapContext.focusedArchitecture.current,null);
console.log('PASS: Actual Project-keyed Assets selection/properties, mode-preserving Locate, plan framing and map fit callbacks.');

let workspaceAdapters=0;
function assertInventoryForwarding(node){
 if(ts.isJsxSelfClosingElement(node)&&node.tagName.getText(sceneAst)==='UnifiedMapView'){
  workspaceAdapters++;const attrs=node.attributes.properties.filter(ts.isJsxAttribute);assert(attrs.some(a=>a.name.getText(sceneAst)==='architectureFrameRequest'),'Both actual Dashboard viewport adapters must forward Locate, including geographic 2d.');
 }
 ts.forEachChild(node,assertInventoryForwarding);
}assertInventoryForwarding(sceneAst);assert.equal(workspaceAdapters,2);
