// Actual Admin and Dashboard fields with React/HTTP doubles; no browser/server/database.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const cache=new Map();
function load(file,overrides={}){
 file=path.resolve(file);if(!Object.keys(overrides).length&&cache.has(file))return cache.get(file);
 const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,
 {exports,console,Date,Error,TextEncoder,AbortController,crypto:require('node:crypto').webcrypto,fetch:(...args)=>transport(...args),window:{confirm:()=>false},require(name){if(name==='@/components/layout/AppPageTitle')return {PageHeadingText:({children})=>children};if(name in overrides)return overrides[name];if(name.startsWith('.')||name.startsWith('@/')){let target=name.startsWith('@/')?path.resolve('src',name.slice(2)):path.resolve(path.dirname(file),name);if(!path.extname(target))target+='.ts';return load(target);}throw Error('Unexpected dependency '+name);}});
 if(!Object.keys(overrides).length)cache.set(file,exports);return exports;
}
let states=[],refs=[],cursor=0,refCursor=0,transport=()=>{throw Error('No mocked request expected');};
// Render the shared Project fields themselves. Only the UI primitives and
// external dependencies become inert nodes for these callback checks.
const jsx = (type, props) => typeof type === 'function' ? type(props) : {
  type,
  props: props ?? {},
};
const reactDouble={useState(initial){const i=cursor++;if(!(i in states))states[i]=typeof initial==='function'?initial():initial;return[states[i],next=>{states[i]=typeof next==='function'?next(states[i]):next;}];},useRef(initial){return refs[refCursor++]??(refs[refCursor-1]={current:initial});},useEffect(){}};
let idCursor = 0;
const appearance = load('src/components/project/SceneAppearanceFields.tsx', {
  react: {
    ...reactDouble,
    useId: () => 'appearance-' + idCursor++,
  },
  'react/jsx-runtime': {
    jsx,
    jsxs: jsx,
    Fragment: 'fragment',
  },
  'lucide-react': {
    Camera: 'Camera',
    LockKeyhole: 'LockKeyhole',
    Globe: 'Globe',
    Layers: 'Layers',
    RotateCcw: 'RotateCcw',
    Sun: 'Sun',
  },
  '@/components/admin/threed/models/ModelFieldHelp': { ModelFieldHelp: 'help' },
  '@/components/ui/button': { Button: 'button' },
  '@/components/ui/slider': { Slider: 'slider' },
});
const dashboard = load('src/components/map/panels/SceneAppearanceControls.tsx', {
  '@/components/project/SceneAppearanceFields': appearance,
  '@/components/admin/threed/models/ModelFieldHelp': { ModelFieldHelp: 'help' },
  '@/components/ui/button': { Button: 'button' },
  '@/components/threed/terrains/TerrainSummary': { TerrainSummary: 'TerrainSummary' },
  'lucide-react': { Palette: 'Palette' },
  'react/jsx-runtime': {
    jsx,
    jsxs: jsx,
    Fragment: 'fragment',
  },
});
const formControls = load('src/components/threed/shared/FormControls.tsx', {
  react: reactDouble,
  'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'fragment' },
  '@/components/ui/dialog': {},
  '@/components/ui/button': { Button: 'button' },
  'lucide-react': { Save: 'Save', RotateCcw: 'RotateCcw', Loader2: 'Loader2' },
});
let adminFields;
const components=load('src/components/admin/projects/ProjectConfigurations.tsx',{
 '@/components/threed/shared/FormControls': formControls,
 '@/components/project/SceneAppearanceFields': {
   SceneAppearanceFields(props) {
     adminFields = props;
     return appearance.SceneAppearanceFields(props);
   },
 },
 '@/components/admin/threed/models/ModelFieldHelp':{ModelFieldHelp:'help'},
 './ProjectMetaTagsFields': { ProjectMetaTagsFields: 'project-meta-tags' },
 react:reactDouble,
 'react/jsx-runtime':{jsx,jsxs:jsx},'next/link':{default:'link'},'lucide-react':Object.fromEntries(['Box','Settings2','Save','RotateCcw','Loader2','Layers'].map(key=>[key,key])),
 '@/components/ui/card':{Card:'card',CardContent:'content',CardHeader:'header',CardTitle:'title'},'@/components/ui/button':{Button:'button'},'@/components/ui/input':{Input:'input'},'@/components/project/ProjectMeasurementUnits':{ProjectMeasurementUnits:'units'},
});
const configCore=load('src/libraries/services/project/configuration.ts');
const view={version:1,savedAt:'2026-10-15T12:00:00.000Z',viewMode:'design',panelHeight:45,cameraMode:'stationary',threeD:{cameraPosition:{x:5,y:5,z:5},cameraTarget:{x:0,y:0,z:0},activeLayers:['models','designs'],availableLayers:['models','designs'],environment:'park',autoRotate:false,showGrid:false,showGizmo:false}};
// Admin can change the preset without replacing the Scene's lighting or camera.
view.threeD.visualSettings = {
  sun: 0,
  ambient: 0,
  reflections: 0.95,
  shadow: 0.2,
  skyFill: 0,
  accent: 0.75,
  accentDirection: 275,
  relief: 0,
  grassScale: 6.2,
  roughness: 0.85,
};
view.threeD.terrainLighting = 'palette';
view.threeD.showGraphicsBackend = true;
view.threeD.cameraFov = 63;
view.threeD.cameraZoom = 1.2;
view.threeD.groundMap = {
  groundMapId: 6,
  visualMode: 'image',
  centerX: -26,
  centerZ: 74,
  width: 540,
  length: 228,
  height: -6.9,
  rotationY: 73,
  opacity: .5,
};
const original={measurementUnits:'imperial',threeDViewState:view,threeDArchitecture:{retained:true},unrelated:{retained:true}};
const pageFile='src/app/admin/projects/[id]/page.tsx',pageAst=ts.createSourceFile(pageFile,fs.readFileSync(pageFile,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let saveSource;function visit(node){if(ts.isVariableDeclaration(node)&&node.name.getText(pageAst)==='updateProject')saveSource=node.initializer.getText(pageAst);ts.forEachChild(node,visit);}visit(pageAst);assert(saveSource);
let savedProject;
const parent={session:{user:{id:'owner'}},projectId:16,loadedModulesProjectId:16,moduleDraft:{},fetchProject:async()=>{},projectScopeRef:{current:16},formData:{name:'Original Project',description:'Description',isPublic:false,isActive:true},
 setIsSubmitting(){},router:{push(){}},showToast(){},fetch:(...args)=>transport(...args),setProject:value=>savedProject=value,setFormData:fn=>parent.formData=fn(parent.formData),Error};
parent.projectFeaturedImage = vm.runInNewContext(ts.transpileModule('('+pageAst.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'projectFeaturedImage').getText(pageAst)+')', {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText, {readProjectFeaturedImage:load('src/libraries/services/project/featured-image.ts').readProjectFeaturedImage, PROJECT_CAPTURES:load('src/libraries/config/project-showcase.ts').PROJECT_CAPTURES});
const saveProject=vm.runInNewContext(ts.transpileModule('('+saveSource+')',{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,parent);
let resets=0;
let props={project:{id:16,config:original,metersPerSceneUnit:'.3048',headingDegrees:'0',originLatitude:null,originLongitude:null},disabled:false,onSaved(){},onCalibrate(){},details:null,detailsDirty:false,onReset(){resets++;},onSave:saveProject};
function render(){cursor=refCursor=idCursor=0;return components.ProjectConfigurations(props);}
function all(node,predicate){if(Array.isArray(node))return node.flatMap(n=>all(n,predicate));if(!node||typeof node!=='object')return[];return [...(predicate(node)?[node]:[]),...all(node.props?.children,predicate)];}
function one(tree,predicate){const matches=all(tree,predicate);assert.equal(matches.length,1);return matches[0];}
const text=node=>typeof node==='string'||typeof node==='number'?String(node):Array.isArray(node)?node.map(text).join(' '):node&&typeof node==='object'?text(node.props?.children):'';
const flush=async()=>{for(let i=0;i<24;i++)await Promise.resolve();};
function readout(tree, label) {
  const row = one(tree, node => node.props?.['data-appearance-field'] === label);
  const controls = all(row, node => node.type === 'input' || node.type === 'slider' ||
    (node.type === 'button' && node.props['aria-pressed'] !== undefined));
  for (const control of controls) {
    assert.equal(control.props.disabled, true, label + ' is read-only in Admin.');
  }
  let value;
  if (label === 'Terrain lighting') {
    assert.equal(controls.length, 2);
    value = text(one(row, node => node.type === 'button' && node.props['aria-pressed'])).trim();
  } else if (label === 'Zoom') {
    value = text(one(row, node => node.type === 'span' && text(node).endsWith('×')));
  } else {
    const input = one(row, node => node.type === 'input');
    if (input.props.type === 'number') {
      const slider = one(row, node => node.type === 'slider');
      assert.equal(slider.props.value[0], Number(input.props.value), label + ' matches its slider.');
    }
    value = input.props.type === 'checkbox' ? (input.props.checked ? 'On' : 'Off') : String(input.props.value);
  }
  return {
    value,
    origin: row.props['data-origin'],
    inactive: row.props['data-inactive'],
  };
}
function legend(tree, name) {
 return text(one(tree, node => node.type === 'legend' && text(node).trim().startsWith(name)));
}
function renderDashboard(overrides = {}) {
  const scene = adminFields.saved;
  const hookCount = states.length;
  const adminCursor = cursor;
  const live = dashboard.SceneAppearanceControls({
    value: adminFields.value,
    saved: scene,
    disabled: false,
    toggles: adminFields.toggles,
    settings: scene.visualSettings,
    cameraFov: scene.cameraFov,
    showGraphicsBackend: scene.showGraphicsBackend,
    terrainLighting: scene.terrainLighting,
    ground: {
      enabled: false,
      available: true,
      size: 200,
      height: -0.1,
      unitLabel: 'ft',
      unitsPerSceneUnit: 1,
      onEnabled() {},
    },
    onCameraFov() {},
    onShowGraphicsBackend() {},
    terrain: null,
    ...overrides,
  });
  states.length = hookCount;
  cursor = adminCursor;
  return live;
}
function checkSharedFields(admin, sections) {
  const live = renderDashboard();
  function layout(tree) {
    const form = one(tree, node => node.props?.className?.split(' ').includes('project-scene-appearance'));
    return all(form, node => node.type === 'fieldset').map(panel => {
      const heading = text(one(panel, node => node.type === 'legend')).trim();
      const fields = all(panel, node => node.props?.['data-appearance-field'] ||
        ['slider', 'input', 'select'].includes(node.type) || node.props?.['aria-pressed'] !== undefined);
      return {
        section: sections.find(name => heading.startsWith(name)),
        controls: fields.map(node => node.props['data-appearance-field'] ?? node.props['aria-label'] ??
          (node.type === 'button' ? text(node) : node.props.type)),
      };
    });
  }
  assert.deepEqual(layout(live), layout(admin), 'Dashboard and Admin must keep the same sections and controls in order.');
  assert.equal(all(live, n => n.type === 'LockKeyhole').length, 0);
  assert.equal(all(admin, n => n.type === 'LockKeyhole').length, 11);
}
const architecturalLights = [
  ['Sky fill', 'skyFill', 0.45, 1],
  ['Accent light', 'accent', 0.55, 1],
  ['Accent direction', 'accentDirection', 120, 360],
  ['Surface relief', 'relief', 1.6, 3],
];
function checkArchitecturalLighting(admin) {
  for (const [label, key] of architecturalLights) {
    const field = readout(admin, label);
    assert.equal(field.value, String(view.threeD.visualSettings[key]));
    assert.equal(field.origin, 'Saved view');
    assert.equal(field.inactive, true, label + ' is inactive with an image preset.');
  }
  let settings = {
    grassScale: 6.2,
    roughness: 0.85,
  };
  let sunlight;
  const preview = (environment = 'threed-default') => renderDashboard({
    value: {
      ...adminFields.value,
      environment,
    },
    settings,
    setSettings(update) { settings = update(settings); },
    onSunlight(value) { sunlight = value; },
  });
  const control = (tree, label, type = 'input') => one(
    one(tree, n => n.props?.['data-appearance-field'] === label),
    n => n.type === type,
  ).props;
  const lightingGroup = tree => one(tree, n => n.type === 'details' &&
    all(n, child => child.type === 'summary' && text(child).trim() === 'Architectural lighting').length);
  for (const [label, azimuth, elevation, sun, ambient, shadow] of [
    ['Daylight', 330, 52, 2.1, 0.85, 0.85],
    ['Late afternoon', 72, 22, 2.6, 0.8, 1],
  ]) {
    const matches = n => n.type === 'button' && text(n).trim() === label;
    assert.equal(all(admin, matches).length, 0);
    one(preview(), matches).props.onClick();
    assert.deepEqual({ ...sunlight }, { azimuth, elevation });
    assert.deepEqual({ ...settings }, { grassScale: 6.2, roughness: 0.85, sun, ambient, shadow });
  }
  const group = lightingGroup(preview());
  assert.equal(group.props.open, true, 'Dashboard shows Architectural lighting by default.');
  assert.equal(lightingGroup(admin).props.open, true, 'Admin shows Architectural lighting by default.');
  for (const [label, , initial, max] of architecturalLights) {
    for (const type of ['input', 'slider']) {
      const field = control(group, label, type);
      assert(!field.disabled, label + ' is editable with ThreeD Default.');
      assert.equal(field.min, 0);
      assert.equal(field.max, max);
      assert.equal(type === 'input' ? Number(field.value) : field.value[0], initial);
    }
  }
  const direction = control(group, 'Accent direction');
  assert.equal(direction['aria-label'], 'Accent direction (°)');
  const setDirection = value => direction.onChange({
    currentTarget: {
      value: String(value),
      valueAsNumber: value,
    },
  });
  setDirection(360);
  assert.equal(settings.accentDirection, 360);
  setDirection(361);
  assert.equal(settings.accentDirection, 360);
  direction.onBlur();
  control(group, 'Sky fill', 'slider').onValueChange([0]);
  control(group, 'Surface relief', 'slider').onValueChange([0]);
  control(group, 'Accent light', 'slider').onValueChange([0]);
  const noAccent = preview();
  assert(control(noAccent, 'Accent direction').disabled);
  assert(!control(noAccent, 'Sky fill').disabled);
  for (const [label, key] of architecturalLights) {
    const expected = key === 'accentDirection' ? 360 : 0;
    assert.equal(settings[key], expected);
    assert.equal(Number(control(noAccent, label).value), expected);
  }
  control(noAccent, 'Accent light', 'slider').onValueChange([0.8]);
  assert(!control(preview(), 'Accent direction').disabled);
  const image = preview('park');
  for (const [label] of architecturalLights) {
    assert(control(image, label).disabled);
    assert(control(image, label, 'slider').disabled);
  }
  control(preview(), 'Ambient light', 'slider').onValueChange([0]);
  const noAmbient = preview();
  for (const [label, key] of architecturalLights) {
    assert.equal(Boolean(control(noAmbient, label).disabled), key !== 'relief');
  }
  one(noAmbient, n => n.type === 'button' && /^Reset\s+lighting$/.test(text(n).trim())).props.onClick();
  assert.deepEqual({ ...sunlight }, {
    azimuth: 0,
    elevation: 45,
  });
  assert.deepEqual({ ...settings }, {
    grassScale: 6.2,
    roughness: 0.85,
  });
  console.log('PASS: architectural lighting defaults, live edits, explicit zeros, inactive controls, scoped reset and read-only Admin values.');
}
(async()=>{
 let tree=render();assert(one(tree,n=>n.type==='link').props.href==='/dashboard/scene?projectId=16');
 assert(!text(tree).includes('Extend Terrain to map edges'));
 const environment = one(tree, n => n.props?.['aria-label'] === 'Scene Environment');
 assert.equal(environment.props.value, 'park');
 const sections = [
   'Canvas',
   'Lighting',
   'Camera',
   'Ground',
   'Interior view',
   'Scene Visibility',
 ];
 assert.deepEqual(all(tree, n => n.type === 'legend')
   .map(node => sections.find(name => text(node).trim().startsWith(name)))
   .filter(Boolean), sections);
 checkSharedFields(tree, sections);
 checkArchitecturalLighting(tree);
 const sectionFields = name => all(one(tree, node => node.type === 'fieldset' && node.props['aria-label'] === name),
   node => node.props?.['data-appearance-field']).map(node => node.props['data-appearance-field']);
 assert.deepEqual(sectionFields('Canvas'), ['Graphics backend label']);
 assert.deepEqual(sectionFields('Lighting'), [
   'Sun Direction',
   'Sun Elevation',
   'Sun intensity',
   'Ambient light',
   'Environment light',
   'Sun shadows',
   ...architecturalLights.map(([label]) => label),
   'Terrain lighting',
 ]);
 assert.deepEqual(sectionFields('Camera'), [
   'Auto-Rotate',
   'Orientation Gizmo',
   'Field of view',
   'Zoom',
 ]);
 assert.match(legend(tree, 'Canvas'), /Saved view/);
 assert.match(legend(tree, 'Lighting'), /Default/);
 assert.match(legend(tree, 'Camera'), /Saved view/);
 assert.equal(readout(tree, 'Graphics backend label').value, 'On');
 assert.equal(readout(tree, 'Sun intensity').value, '0');
 assert.match(readout(tree, 'Ambient light').origin, /Saved view/);
 assert.equal(readout(tree, 'Sun shadows').value, '0.2');
 assert.equal(readout(tree, 'Sun shadows').inactive, true);
 assert.equal(readout(tree, 'Terrain lighting').value, 'Saved colors');
 assert.equal(readout(tree, 'Field of view').value, '63');
 assert.equal(readout(tree, 'Zoom').value, '1.2×');
 assert.match(text(tree), /X 5 · Y 5 · Z 5/);
 assert(!text(tree).includes('Both lights are off.'));
 assert(!text(tree).includes('Unsaved Project changes'));
 environment.props.onChange({ target: { value: 'threed-default' } });
 tree = render();
 assert.match(legend(tree, 'Canvas'), /Unsaved/);
 assert.match(text(tree), /Both lights are off\./);
 assert.equal(readout(tree, 'Environment light').inactive, true);
 assert.equal(readout(tree, 'Environment light').value, '0.95');
 assert.equal(readout(tree, 'Accent direction').inactive, true);
 assert(!readout(tree, 'Surface relief').inactive);
 assert.match(text(tree), /Inactive/);
 const interior = one(tree, n => n.type === 'select' && n.props['aria-label'] === 'Interior view');
 interior.props.onChange({ target: { value: 'cutaway' } });
 one(tree,n=>n.type==='units').props.onChange('metric');tree=render();
 parent.formData={...parent.formData,name:'Renamed Project'};props.detailsDirty=true;tree=render();
 let finish,submitted;
 transport=(url,options)=>{assert.equal(url,'/api/project?id=16');submitted=JSON.parse(options.body);return new Promise(resolve=>finish=resolve);};
 one(tree,n=>n.type==='form').props.onSubmit({preventDefault(){}});tree=render();
 assert.equal(all(tree,n=>n.type==='button'&&n.props.type==='submit').length,1,'One save control for Project details and configuration.');
 const gridLabel=one(tree,n=>n.type==='label'&&text(n).trim()==='Grid');
 all(gridLabel,n=>n.type==='input')[0].props.onChange({target:{checked:true}});
 const previousScene = structuredClone(view.threeD);
 const accepted={...original,...configCore.projectConfigurationPatch(original,submitted.configuration)};
 parent.formData={...parent.formData,name:'Edited during Save'};
 finish({ok:true,json:async()=>({success:true,data:{id:16,name:'Renamed Project',description:'Description',isPublic:false,isActive:true,config:accepted}})});await flush();tree=render();
 assert.equal(one(tree,n=>n.type==='units').props.value,'metric');
 assert(text(tree).includes('Unsaved Project changes'),'Edits made during Save remain dirty.');
 assert.equal(parent.formData.name,'Edited during Save');assert.equal(savedProject.name,'Renamed Project');
 assert.equal(submitted.name,'Renamed Project');assert.equal(submitted.description,'Description');
 assert.equal(all(one(tree,n=>n.type==='label'&&text(n).trim()==='Grid'),n=>n.type==='input')[0].props.checked,true);
 assert.deepEqual(submitted.configuration.changes, {
   measurementUnits: 'metric',
   threeD: {
     environment: 'threed-default',
     interiorView: 'cutaway',
   },
 });
 const reopened = load('src/libraries/services/threed/markers/project-view-state-core.ts').readThreeDProjectViewStateFromConfig(accepted);
 assert.deepEqual(JSON.parse(JSON.stringify(reopened.threeD)), {
   ...previousScene,
   environment: 'threed-default',
   interiorView: 'cutaway',
 });
 for (const threeD of [
   { fitTerrainToMap: 1 },
   { interiorView: 'invalid' },
   { groundMap: {} },
   { visualSettings: view.threeD.visualSettings },
 ]) {
   assert.throws(() => configCore.projectConfigurationPatch(original, {
     expected: submitted.configuration.expected,
     changes: { threeD },
   }), configCore.ProjectConfigurationError);
 }
 transport=async(url,options)=>{submitted=JSON.parse(options.body);return {ok:false,json:async()=>({success:false,error:'Project settings changed in another window.'})};};
 one(tree,n=>n.type==='form').props.onSubmit({preventDefault(){}});await flush();tree=render();
 assert(text(tree).includes('Project settings changed in another window.'));assert(text(tree).includes('Unsaved Project changes'));
 assert.equal(parent.formData.name,'Edited during Save','Failed unified Save retains details too.');
 assert.equal(submitted.configuration.expected.measurementUnits,'metric');
 assert.equal(submitted.configuration.changes.threeD.showGrid,true);
 transport=()=>{throw Error('Cancel reload must not fetch or discard edits.');};
 one(tree,n=>n.type==='button'&&text(n).trim()==='Reload Configuration').props.onClick();await flush();assert(text(render()).includes('Unsaved Project changes'));
 one(tree,n=>n.type==='button'&&text(n).trim()==='Reset Changes').props.onClick();tree=render();assert.equal(resets,1);assert.equal(all(one(tree,n=>n.type==='label'&&text(n).trim()==='Grid'),n=>n.type==='input')[0].props.checked,false);
 states=[];refs=[];props={...props,detailsDirty:false,project:{...props.project,id:17,config:{unrelated:true}}};tree=render();
 assert.equal(one(tree,n=>n.type==='units').props.value,'imperial');assert(!text(tree).includes('Unsaved Project changes'));
 assert.equal(one(tree,n=>n.type==='link').props.href,'/dashboard/scene?projectId=17');
 assert.equal(all(tree,n=>n.type==='fieldset' && n.props.disabled).length,0);
 assert.equal(one(one(tree,n=>n.type==='label'&&text(n).trim()==='Simulations Panel'),n=>n.type==='input').props.checked,false);
 assert(one(tree,n=>n.type==='select'&&n.props['aria-label']==='Saved View Mode').props.value==='3d');
 props.detailsDirty=true;parent.projectId=parent.projectScopeRef.current=17;parent.formData={...parent.formData,name:'Details only'};tree=render();
 transport=async(url,options)=>{assert.equal(url,'/api/project?id=17');submitted=JSON.parse(options.body);return {ok:true,json:async()=>({success:true,data:{id:17,...parent.formData,config:{unrelated:true}}})};};
 one(tree,n=>n.type==='form').props.onSubmit({preventDefault(){}});await flush();
 assert.equal(submitted.name,'Details only');assert(!('configuration' in submitted),'Identity-only Save must not send an empty configuration patch.');
 parent.loadedModulesProjectId = 17;
 parent.moduleDraft = {threed:false, traffic:true};
 let refreshes = 0;
 parent.fetchProject = async () => { refreshes++; };
 await saveProject(undefined,new AbortController().signal);
 assert.deepEqual(submitted.moduleChanges,{threed:false,traffic:true});
 assert.equal(refreshes,1);
 parent.moduleDraft = {};
 console.log('PASS: one actual Project Save callback captures details/config together, retains pending/failed edits, resets both drafts, cancels Reload and isolates Projects. React/HTTP doubles only.');
 states=[];refs=[];props={...props,detailsDirty:false,project:{...props.project,id:17,config:{unrelated:{retained:true}}}};tree=render();
 const metadata = {version:1,enabled:true,tags:[{name:'author',content:'Project owner'}],revision:null};
 one(tree,n=>n.type==='project-meta-tags').props.onChange(metadata);tree=render();
 assert(text(tree).includes('Unsaved Project changes'));
 transport=async(url,options)=>{submitted=JSON.parse(options.body);return{ok:false,json:async()=>({success:false,error:'Retained metadata failure'})};};
 one(tree,n=>n.type==='form').props.onSubmit({preventDefault(){}});await flush();tree=render();
 assert.equal(submitted.configuration.changes.metaTags.tags[0].content,'Project owner');
 assert.equal(one(tree,n=>n.type==='project-meta-tags').props.value.tags[0].content,'Project owner');
 transport=async(url,options)=>{submitted=JSON.parse(options.body);const config={unrelated:{retained:true},...configCore.projectConfigurationPatch({unrelated:{retained:true}},submitted.configuration)};return{ok:true,json:async()=>({success:true,data:{id:17,...parent.formData,config}})};};
 one(tree,n=>n.type==='form').props.onSubmit({preventDefault(){}});await flush();tree=render();
 assert(one(tree,n=>n.type==='project-meta-tags').props.value.revision);
 assert(!text(tree).includes('Unsaved Project changes'));
 states=[];refs=[];props={...props,detailsDirty:false,project:{...props.project,id:null,config:{measurementUnits:'imperial'}}};tree=render();
 assert.equal(all(tree,n=>n.type==='link').length,0,'No Scene link may contain a nonexistent Project ID.');
 assert.equal(all(tree,n=>n.type==='button'&&text(n).trim()==='Reload Configuration').length,0);
 assert.equal(one(tree,n=>n.type==='button'&&n.props.type==='submit').props.children.at(-1),'Create Project');
 assert.equal(all(tree,n=>n.props?.['aria-label']==='Saved View Mode'||n.props?.id==='project-configurations'||n.type==='project-meta-tags').length,3);
 assert.equal(one(tree,n=>n.type==='project-meta-tags').props.disabled,false);
 assert.equal(one(tree, n => n.props?.['aria-label'] === 'Scene Environment').props.value, 'threed-default');
 assert.match(legend(tree, 'Canvas'), /Default/);
 assert.equal(readout(tree, 'Field of view').value, '45');
 for (const [label, , initial] of architecturalLights) {
   const field = readout(tree, label);
   assert.equal(field.origin, 'Default');
   assert.equal(field.value, String(initial));
 }
 assert(!text(tree).includes('Saved position and target'));

 const simulations = one(tree,n=>n.type==='label' && text(n).trim()==='Simulations Panel');
 assert.equal(one(simulations,n=>n.type==='input').props.checked,false);
 let submittedDefault;
 props.detailsDirty=true;props.onSave=async request=>{
   assert(!('environment' in request.changes.threeD), 'An untouched default needs no explicit environment override.');
   submittedDefault=request.changes.threeD.showSimulations;
   return configCore.projectConfigurationPatch({measurementUnits:'imperial'},request);
 };
 tree=render();tree.props.onSubmit({preventDefault(){}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(submittedDefault,false);
 const configured = configCore.projectConfigurationPatch({}, {
   expected: configCore.projectConfigurationStamp({}),
   changes: {
     measurementUnits: 'metric',
     viewMode: 'combined',
     cameraMode: 'follow',
     threeD: {
       environment: 'park',
       activeLayers: [],
       ground: { enabled: true, size: 115, height: -2 },
       sunlight: { azimuth: 180, elevation: 52 },
     },
     metaTags: metadata,
   },
 });
 states=[];refs=[];props={...props, detailsDirty:false, project:{...props.project, id:23, config:configured}};tree=render();
 assert.equal(one(tree,n=>n.props?.['aria-label']==='Saved View Mode').props.value,'combined');
 assert.equal(one(tree,n=>n.props?.['aria-label']==='Saved Camera Mode').props.value,'follow');
 assert.match(legend(tree, 'Lighting'), /Project Setup/);
 assert.equal(readout(tree, 'Sun intensity').value, '1.2');
 assert.match(readout(tree, 'Sun intensity').origin, /Default/);
 assert.equal(one(tree,n=>n.props?.['aria-label']==='Scene Environment').props.value,'park');
 assert.equal(one(tree,n=>n.type==='units').props.value,'metric');
 assert.equal(one(tree,n=>n.type==='project-meta-tags').props.value.tags[0].content,'Project owner');
 assert.equal(all(tree,n=>n.type==='fieldset' && n.props.disabled).length,0);
 assert(!text(tree).includes('Unsaved Project changes'));

 const inspectView = snapshot => {
   states = [];
   refs = [];
   props = {
     ...props,
     project: {
       ...props.project,
       config: {
         ...configured,
         threeDViewState: snapshot,
       },
     },
   };
   return render();
 };
 tree = inspectView({
   ...view,
   threeD: {
     ...view.threeD,
     showGraphicsBackend: false,
     cameraFov: undefined,
     cameraZoom: undefined,
     visualSettings: undefined,
     terrainLighting: undefined,
   },
 });
 assert.match(legend(tree, 'Lighting'), /Default/);
 assert.equal(readout(tree, 'Field of view').value, '45');
 assert.equal(readout(tree, 'Zoom').value, '1×');
 assert.equal(readout(tree, 'Terrain lighting').value, 'Scene lighting');
 assert.equal(readout(tree, 'Graphics backend label').value, 'Off');
 assert.match(readout(tree, 'Graphics backend label').origin, /Saved view/);
 assert.equal(one(tree, node => node.type === 'input' && node.props['aria-label'] === 'Sun Direction (°)').props.value, '0');
 assert(!text(tree).includes('Unsaved Project changes'));
 tree = inspectView({ ...view, threeD: undefined });
 assert.match(text(tree), /Save a 3D Scene view/);
 assert(!text(tree).includes('Field of view'));
 const disabledFor = label => all(tree, node => node.type === 'fieldset' && node.props.disabled &&
   all(node.props.children, child => child.props?.['aria-label'] === label).length > 0).length > 0;
 assert(disabledFor('Scene Environment'));
 assert(!disabledFor('Saved Camera Mode'));
 tree = inspectView({ ...view, version: 99 });
 assert(disabledFor('Scene Environment'));
 assert(disabledFor('Saved Camera Mode'));
 assert.match(text(tree), /saved workspace could not be read/);
 assert(!text(tree).includes('Field of view'));
 console.log('PASS: Project Scene Appearance sources, inactive lighting, zero intensities, legacy defaults and missing or invalid 3D views.');

 // The shared controls keep raw Admin number drafts until the browser validates
 // the form. A slider change must preserve the other angle's precision.
 let angleRequest;
 props.onSave = async request => {
   angleRequest = JSON.parse(JSON.stringify(request));
   return configCore.projectConfigurationPatch(props.project.config, request);
 };
 tree = inspectView(view);
 const angle = label => one(tree, node => node.type === 'input' && node.props['aria-label'] === label);
 const direction = () => angle('Sun Direction (°)').props;
 assert.equal(direction().required, true);
 assert.equal(direction().step, 'any');
 assert.match(text(one(tree, node => node.type === 'label' && node.props.htmlFor === direction().id)), /Sun Direction/);
 function editDirection(value) {
   const input = {
     value,
     valueAsNumber: value === '' ? NaN : Number(value),
   };
   direction().onChange({
     currentTarget: input,
     target: input,
   });
   tree = render();
 }
 editDirection('');
 assert.equal(direction().value, '');
 editDirection('294.25');
 const elevation = one(tree, node => node.type === 'slider' && node.props.thumbProps?.['aria-label'] === 'Sun Elevation (°) slider');
 assert(!elevation.props.disabled);
 elevation.props.onValueChange([74]);
 tree = render();
 assert.equal(direction().value, '294.25');
 assert.equal(angle('Sun Elevation (°)').props.value, '74');
 assert.match(legend(tree, 'Lighting'), /Unsaved/);
 assert.equal(angleRequest, undefined);
 tree.props.onSubmit({ preventDefault() {} });
 await flush();
 const sunlight = {
   azimuth: 294.25,
   elevation: 74,
 };
 assert.deepEqual(angleRequest.changes, { threeD: { sunlight } });
 tree = render();
 assert.match(legend(tree, 'Lighting'), /Saved view/);
 assert(!text(tree).includes('Unsaved Project changes'));
 assert.equal(readout(tree, 'Environment light').value, '0.95');
 assert.equal(readout(tree, 'Field of view').value, '63');
 console.log('PASS: shared Scene Appearance sections, locked Admin rows and explicit sunlight-only Save from number and slider edits.');

 const fieldUI = {
   react: reactDouble,
   'react/jsx-runtime': {
     jsx,
     jsxs: jsx,
     Fragment: 'fragment',
   },
   'lucide-react': new Proxy({}, { get: (_, key) => String(key) }),
   '@/components/admin/threed/models/ModelFieldHelp': { ModelFieldHelp: 'help' },
   '@/components/ui/card': {
     Card: 'card',
     CardContent: 'content',
     CardHeader: 'header',
   },
   '@/components/ui/input': { Input: 'input' },
   '@/components/ui/label': { Label: 'label' },
   '@/components/ui/switch': { Switch: 'switch' },
   '@/components/ui/textarea': { Textarea: 'textarea' },
 };
 const identity = load('src/components/project/ProjectIdentityFields.tsx', fieldUI);
 const hosts = {
   ...fieldUI,
   '@/components/project/ProjectIdentityFields': identity,
   '@/libraries/services/project/project-templates': load('src/libraries/services/project/project-templates.ts'),
 };
 const details = load('src/components/admin/projects/ProjectDetailsFields.tsx', hosts);
 const byId = (node, id) => one(node, item => item.props?.id === id).props;
 const editText = (input, value) => input.onChange({ target: { value } });
 function checkIdentity(node, prefix) {
   const fields = [
     ['name', 'Project Name', 'input'],
     ['description', 'Description', 'textarea'],
     ['public', 'Public Project', 'switch'],
   ];
   for (const [key, label, type] of fields) {
     const id = prefix + '-' + key;
     assert.equal(text(one(node, item => item.props?.htmlFor === id)), label);
     assert.equal(one(node, item => item.props?.id === id).type, type);
   }
   assert.match(text(one(node, item => item.props?.id === byId(node, prefix + '-public')['aria-describedby'])), /discover/);
 }
 const savedDetails = {
   name: 'Existing Project',
   description: 'A'.repeat(2100),
   featured_image: '/home/showcase/garden-project.png',
   isPublic: true,
   isActive: false,
 };
 let edited;
 const editDetails = disabled => details.ProjectDetailsFields({
   idPrefix: 'edit',
   value: savedDetails,
   disabled,
   onChange: next => { edited = next; },
 });
 const editor = editDetails(false);
 checkIdentity(editor, 'edit');
 assert.equal(byId(editor, 'edit-description').maxLength, undefined);
 assert.equal(byId(editor, 'edit-description').value, savedDetails.description);
 editText(byId(editor, 'edit-name'), 'Renamed');
 assert.deepEqual({ ...edited }, {
   ...savedDetails,
   name: 'Renamed',
 });
 const locked = editDetails(true);
 for (const key of ['name', 'description', 'featured-image', 'public', 'active']) {
   assert.equal(byId(locked, 'edit-' + key).disabled, true);
 }
 const navigation = [];
 const newPage = load('src/app/admin/projects/new/page.tsx', {
   ...hosts,
   'next/link': { default: 'link' },
   'next/navigation': { useRouter: () => ({ push: href => navigation.push(href) }) },
   '@/components/admin/projects/ProjectWeatherSettings': { NewProjectWeatherSettings: 'weather-settings' },
   '@/components/admin/projects/ProjectConfigurations': { ProjectConfigurations: 'configuration' },
   '@/components/admin/projects/ProjectDetailsFields': details,
   '@/components/ui/button': { Button: 'button' },
   '@/components/ui/tabs': {
     Tabs: 'tabs',
     TabsContent: 'tab-content',
     TabsList: 'tab-list',
     TabsTrigger: 'tab',
   },
   '@/components/ui/toast': {
     useToast: () => ({
       showToast() {},
       ToastComponent: null,
     }),
   },
 });
 states=[];refs=[];
 const renderNew=()=>{cursor=refCursor=0;return newPage.default();};
 tree=renderNew();assert.equal(one(tree,n=>n.type==='link').props.href,'/admin/projects');
 let setup=one(tree,n=>n.type==='configuration').props;
 checkIdentity(setup.details, 'new-project');
 const newField = key => byId(one(renderNew(), node => node.type === 'configuration').props.details, 'new-project-' + key);
 assert.equal(newField('active').checked, true);
 assert.equal(newField('public').checked, false);
 assert.equal(setup.project.id, null);
 editText(newField('featured-image'), savedDetails.featured_image);
 editText(newField('name'), 'New Scene Project');
 editText(newField('description'), 'Shared Setup');
 newField('public').onCheckedChange(true);
 newField('active').onCheckedChange(false);
 assert.equal(newField('module-threed').checked, true);
 newField('module-threed').onCheckedChange(false);
 assert.equal(newField('module-threed').checked, false);
 newField('module-threed').onCheckedChange(true);
 newField('module-traffic').onCheckedChange(true);
 newField('module-traffic').onCheckedChange(false);
 setup = one(renderNew(), node => node.type === 'configuration').props;
 let attempts=0;
 transport=async(url,options)=>{attempts++;assert.equal(url,'/api/project');assert.equal(options.method,'POST');submitted=JSON.parse(options.body);return{ok:true,json:async()=>({success:true,data:{id:23,...submitted,config:{measurementUnits:submitted.configuration.changes.measurementUnits}}})};};
 const created=await setup.onSave({expected:{savedAt:null,measurementUnits:'imperial'},changes:{measurementUnits:'metric'}},new AbortController().signal);
 assert.deepEqual(submitted, {
   name: 'New Scene Project',
   description: 'Shared Setup',
   featured_image: savedDetails.featured_image,
   isPublic: true,
   isActive: false,
   modules: ['threed'],
   configuration: {
     expected: {
       savedAt: null,
       measurementUnits: 'imperial',
     },
     changes: { measurementUnits: 'metric' },
   },
 });
 assert.equal(created.measurementUnits,'metric');assert.equal(navigation.at(-1),'/admin/projects/23');assert(!('threeDViewState' in submitted));assert(!('threeDArchitecture' in submitted));
 navigation.length=0;transport=async()=>({ok:false,json:async()=>({success:false,error:'Mock create failure'})});
 await assert.rejects(setup.onSave(undefined,new AbortController().signal),/Mock create failure/);
 assert.equal(newField('name').value, 'New Scene Project');
 assert.equal(newField('description').value, 'Shared Setup');
 assert.equal(newField('featured-image').value, savedDetails.featured_image);
 assert.equal(newField('active').checked, false);
 assert.equal(newField('public').checked, true);
 assert.equal(navigation.length, 0);
 assert.equal(newField('module-threed').checked, true);
 setup.onReset();
 assert.equal(newField('name').value, '');
 assert.equal(newField('active').checked, true);
 assert.equal(newField('module-threed').checked, true);
 editText(newField('name'), '   ');
 setup = one(renderNew(), node => node.type === 'configuration').props;
 await assert.rejects(setup.onSave(undefined,new AbortController().signal),/name is required/);assert.equal(attempts,1);
 console.log('PASS: shared New Setup fields/actions, create-only POST payload/redirect, no fabricated Scene state, reset, validation and failed-create draft retention.');

 // Exercise the same fields in Create from Template with its own limits and request.
 const { ProjectTemplateDialog } = load('src/components/map/panels/ProjectTemplateDialog.tsx', {
   '@/components/threed/shared/FormControls': formControls,
   ...hosts,
   '@/components/ui/button': { Button: 'button' },
   '@/components/ui/dialog': {
     Dialog: 'dialog',
     DialogContent: 'content',
     DialogHeader: 'header',
     DialogTitle: 'title',
   },
 });
 states = [];
 const createdViews = [];
 const createdPurposes = [];
 const renderTemplate = () => {
   cursor = 0;
   return ProjectTemplateDialog({
     open: true,
     onOpenChange: open => navigation.push(open),
     onCreated: (id, view, purpose) => {
       navigation.push(id);
       createdViews.push(view);
       createdPurposes.push(purpose);
     },
   });
 };
 const templateField = key => byId(renderTemplate(), 'template-project-' + key);
 const create = () => one(renderTemplate(), node => node.type === 'form').props.onSubmit({ preventDefault() {} });
 const template = renderTemplate();
 checkIdentity(template, 'template-project');
 assert.equal(templateField('public').checked, false);
 assert.equal(templateField('name').autoFocus, true);
 assert.equal(templateField('name').maxLength, 120);
 assert.equal(templateField('description').maxLength, 2000);
 assert.deepEqual(all(template, node => ['input', 'textarea', 'switch'].includes(node.type)).map(node => node.props.id), [
   'template-project-name',
   'template-project-description',
   'template-project-public',
 ]);
 editText(templateField('name'), ' My garden ');
 editText(templateField('description'), ' Line one\nLine two ');
 templateField('public').onCheckedChange(true);
 one(renderTemplate(), node => node.type === 'button' && text(node).includes('Blank Project')).props.onClick();
 const templateRequests = [];
 transport = (url, options) => new Promise(resolve => templateRequests.push({
   url,
   method: options.method,
   body: JSON.parse(options.body),
   resolve,
 }));
 const pending = create();
 for (const key of ['name', 'description', 'public']) assert.equal(templateField(key).disabled, true);
 one(renderTemplate(), node => node.type === 'dialog').props.onOpenChange(false);
 assert.equal(navigation.length, 0);
 const request = templateRequests[0];
 assert.equal(request.url, '/api/project/templates');
 assert.equal(request.method, 'POST');
 assert.deepEqual(request.body, {
   name: 'My garden',
   description: 'Line one\nLine two',
   isPublic: true,
   templateKey: 'blank',
 });
 request.resolve(Response.json({ error: 'Try again' }, { status: 409 }));
 await pending;
 assert.match(text(renderTemplate()), /Try again/);
 assert.equal(templateField('name').value, ' My garden ');
 assert.equal(templateField('description').value, ' Line one\nLine two ');
 assert.equal(templateField('public').checked, true);
 assert.equal(templateField('name').disabled, false);
 const retry = create();
 assert.deepEqual(templateRequests[1].body, request.body);
 templateRequests[1].resolve(Response.json({
   success: true,
   data: { project: { id: 24 } },
 }));
 await retry;
 assert.deepEqual(navigation, [false, '24']);
 assert.deepEqual(createdViews, [undefined]);
 assert.deepEqual(createdPurposes, [undefined]);
 const purposeField = () => byId(renderTemplate(), 'project-purpose');
 for (const [purpose, view] of [
   ['Home Design', 'design'],
   ['Garden Planning', '3d'],
   ['Construction Estimate', 'design'],
   ['Interactive Experience', '3d'],
   ['FarmBot Installation', 'design'],
   ['Start from Scratch', undefined],
 ]) {
   editText(templateField('name'), 'Sample');
   purposeField().onChange({ target: { value: purpose } });
   assert.equal(purposeField().value, purpose);
   assert(text(renderTemplate()).includes(purpose));
   const creating = create();
   assert.equal(purposeField().disabled, true);
   const latest = templateRequests.at(-1);
   assert.deepEqual(latest.body, {
     name: 'Sample',
     description: '',
     isPublic: false,
     templateKey: view ? 'threed-starter' : 'blank',
   });
   latest.resolve(Response.json({
     success: true,
     data: { project: { id: 25 } },
   }));
   await creating;
   assert.equal(createdViews.at(-1), view);
   assert.equal(createdPurposes.at(-1), purpose);
   assert.equal(purposeField().value, '');
 }
 console.log('PASS: six optional Project starting points, private defaults, existing template payloads, initial views and reset.');
 assert.equal(templateField('name').value, '');
 assert.equal(templateField('description').value, '');
 assert.equal(templateField('public').checked, false);
 console.log('PASS: Admin and template Project identity fields, visibility, editing limits, pending guards, failed drafts and distinct Save payloads.');
})().catch(error=>{console.error(error);process.exitCode=1;});
