import assert from 'node:assert/strict';
// @ts-ignore Node source extension.
import { defaultProjectSetup, parseProjectSetup, parseThreeDProjectViewState, resolveRestoredThreeDActiveLayers } from '../services/threed/markers/project-view-state-core.ts';
// @ts-ignore Node source extension.
import { resolveCharacterPhysics } from '../services/threed/characters/character-physics.ts';
// @ts-ignore Node source extension.
import { DEFAULT_THREE_D_ENVIRONMENT_PRESET_KEY, resolveThreeDEnvironmentPreset, THREE_D_ENVIRONMENT_PRESETS } from '../services/threed/environment-presets.ts';
const saved = {version:1, savedAt:new Date().toISOString(), viewMode:'3d', panelHeight:50, cameraMode:'orbit', threeD:{ cameraPosition:{x:1,y:2,z:3}, cameraTarget:{x:0,y:0,z:0}, activeLayers:['models'], environment:DEFAULT_THREE_D_ENVIRONMENT_PRESET_KEY, autoRotate:false, showGrid:false, showGizmo:true, sunlight:{azimuth:210,elevation:25}, ground:{enabled:true,size:300,height:-0.2}}};
assert.deepEqual(parseThreeDProjectViewState(JSON.parse(JSON.stringify(saved))).threeD, saved.threeD);
const setup = defaultProjectSetup();
const first = THREE_D_ENVIRONMENT_PRESETS[0];
assert.equal(DEFAULT_THREE_D_ENVIRONMENT_PRESET_KEY, 'threed-default');
assert.equal(setup.threeD.environment, 'threed-default');
assert.equal(first.key, 'threed-default');
assert.equal(first.label, 'ThreeD Default');
assert.equal(first.lightingPreset, null);
assert(!first.backgroundUrl && !first.proceduralSky);
assert.equal(resolveThreeDEnvironmentPreset('unregistered'), first);
const daylight = resolveThreeDEnvironmentPreset('default-daylight');
assert.equal(daylight.lightingPreset, 'park');
assert.equal(daylight.proceduralSky, true);
const withEnvironment = <T extends { threeD: object }>(state: T, environment: string) => ({
  ...state,
  threeD: {
    ...state.threeD,
    environment,
  },
});
for (const { key } of THREE_D_ENVIRONMENT_PRESETS) {
  assert.equal(parseProjectSetup(withEnvironment(setup, key)).threeD.environment, key);
  assert.equal(parseThreeDProjectViewState(withEnvironment(saved, key)).threeD?.environment, key);
}
assert.throws(() => parseProjectSetup(withEnvironment(setup, 'unregistered')));
assert.throws(() => parseThreeDProjectViewState(withEnvironment(saved, 'unregistered')));
const withVisualSettings = (visualSettings: unknown) => ({
  ...saved,
  threeD: { ...saved.threeD, visualSettings },
});
const visuals = {
  sun: 0,
  ambient: 1.5,
  reflections: 2,
  shadow: 0,
  skyFill: 0,
  accent: 1,
  accentDirection: 360,
  relief: 3,
  grassScale: 8,
  roughness: 0.35,
};
assert.deepEqual(parseThreeDProjectViewState(withVisualSettings(visuals)).threeD?.visualSettings, visuals);
for (const [key, max] of Object.entries({
  skyFill: 1,
  accent: 1,
  accentDirection: 360,
  relief: 3,
})) {
  for (const value of [-0.1, max + 0.1, NaN, Infinity, '1', null]) {
    assert.throws(() => parseThreeDProjectViewState(withVisualSettings({ [key]: value })));
  }
}
const withTerrainLighting = (terrainLighting: unknown) => ({
  ...saved,
  threeD: {
    ...saved.threeD,
    terrainLighting,
  },
});
assert.equal(parseThreeDProjectViewState(saved).threeD?.terrainLighting, undefined);
for (const mode of ['palette', 'scene']) {
  const reopened = parseThreeDProjectViewState(JSON.parse(JSON.stringify(withTerrainLighting(mode))));
  assert.equal(reopened.threeD?.terrainLighting, mode);
}
for (const mode of [null, true, 0, 'off', ['scene'], {}]) {
  assert.throws(() => parseThreeDProjectViewState(withTerrainLighting(mode)));
}
for (const invalid of [{ shadow: 1.1 }, { grassScale: 0 }, { sun: '1' }, { unknown: 1 }, null]) {
  assert.throws(() => parseThreeDProjectViewState(withVisualSettings(invalid)));
}
const multimedia = { open: true, albumId: 28, trackId: 71 };
assert.deepEqual(parseThreeDProjectViewState(JSON.parse(JSON.stringify({ ...saved, multimedia }))).multimedia, multimedia);
const reference = {
  mediaId: 93,
  view: {
    left: 120,
    top: 75,
    width: 860,
    height: 520,
    zoom: 150,
  },
};
for (const overlay of [reference, { mediaId: 93 }, { ...reference, library: true }]) {
  const fileWorkspace = { ...multimedia, open: false, reference: overlay };
  assert.deepEqual(parseThreeDProjectViewState(JSON.parse(JSON.stringify({ ...saved, multimedia: fileWorkspace }))).multimedia, fileWorkspace);
}
for (const invalid of [
  { mediaId: 0 },
  { mediaId: '93' },
  { ...reference, library: 'true' },
  { ...reference, src: 'https://untrusted.invalid/photo.png' },
  { ...reference, view: { ...reference.view, left: -1 } },
  { ...reference, view: { ...reference.view, width: 0 } },
  { ...reference, view: { ...reference.view, zoom: 401 } },
]) {
  assert.throws(() => parseThreeDProjectViewState({ ...saved, multimedia: { ...multimedia, reference: invalid } }));
}
assert.equal(parseThreeDProjectViewState(saved).multimedia, undefined, 'Legacy workspaces remain valid');
assert.deepEqual(parseThreeDProjectViewState({ ...saved, multimedia: { open: false, albumId: null, trackId: null } }).multimedia, { open: false, albumId: null, trackId: null });
for (const bad of [
  { ...multimedia, open: 'true' },
  { ...multimedia, albumId: '28' },
  { ...multimedia, trackId: 0 },
  { ...multimedia, trackId: 2_147_483_648 },
  { ...multimedia, albumId: null },
  { ...multimedia, fileUrl: 'https://untrusted.invalid/track.mp3' },
  { ...multimedia, playing: true },
]) assert.throws(() => parseThreeDProjectViewState({ ...saved, multimedia: bad }));
assert.deepEqual(parseThreeDProjectViewState({ ...saved, threeD: { ...saved.threeD, showLegend: true } }).threeD, saved.threeD, 'Legacy Legend preferences are ignored without changing supported workspace state');
for (const viewMode of ['3d', '2d', 'combined', 'design']) {
  const restored = parseThreeDProjectViewState(JSON.parse(JSON.stringify({ ...saved, viewMode })));
  assert.equal(restored.viewMode, viewMode);
  assert.deepEqual(restored.threeD, saved.threeD, 'Design mode must preserve the saved Scene state.');
}
assert.throws(() => parseThreeDProjectViewState({ ...saved, viewMode: 'unknown' }));
const overlayPositions = { sceneSetup: { x: 0.25, y: 0.5 }, multimedia: { x: 0.8, y: 0.3 }, details: { x: 0.75, y: 0.25 }, simulations: { x: 0.3, y: 0.5 }, scenarios: { x: 0, y: 1 }, tour: { x: 1, y: 0 }, sensorGroup: { x: 0.1, y: 0.2 }, sensors: { x: 1, y: 0.4 } };
assert.deepEqual(parseThreeDProjectViewState(JSON.parse(JSON.stringify({ ...saved, overlayPositions }))).overlayPositions, overlayPositions);
const allPositions = {
  ...overlayPositions,
  compass: {
    x: 0,
    y: 1,
  },
  weather: {
    x: 1,
    y: 0.25,
  },
  graphicsUsage: {
    x: 0.75,
    y: 0.5,
  },
};
assert.deepEqual(parseThreeDProjectViewState({
  ...saved,
  overlayPositions: allPositions,
}).overlayPositions, allPositions);
for (const id of Object.keys(allPositions)) {
  for (const invalid of [NaN, Infinity, -0.001, 1.01, '0', null, undefined]) {
    assert.throws(() => parseThreeDProjectViewState({
      ...saved,
      overlayPositions: {
        [id]: {
          x: 0.5,
          y: invalid,
        },
      },
    }));
  }
}
assert.equal(parseThreeDProjectViewState(saved).overlayPositions, undefined);
assert.equal(parseThreeDProjectViewState(saved).projectTourOpen, undefined);
for (const projectTourOpen of [true, false]) {
  assert.equal(parseThreeDProjectViewState({ ...saved, projectTourOpen }).projectTourOpen, projectTourOpen);
}
assert.throws(() => parseThreeDProjectViewState({ ...saved, projectTourOpen: 'true' }));
assert.equal(parseThreeDProjectViewState(saved).projectTour, undefined);
import { canManage, parseDefinition } from '../services/project/walkthrough-contract';
import { walkthroughLengths } from '../services/threed/markers/project-view-state-core';
import { walkthroughs } from '../../components/threed/tours/walkthroughs';
const definitions = walkthroughs(undefined, false, false);
assert.equal(Object.keys(definitions).length, 8);
for (const [id, guide] of Object.entries(definitions)) {
  if (id !== 'scene') assert.equal(guide.steps.length, walkthroughLengths[id as keyof typeof definitions]);
}
assert.equal(canManage('installation', false, true), false);
assert.equal(canManage('installation', true, false), true);
assert.equal(canManage('project', true, false), false);
assert.equal(canManage('project', false, true), true);
assert.equal(canManage('mine', false, false), true);
const sampleGuide = {
  name: 'Room',
  objective: 'Create a Wall',
  hints: [['Wall', 'Join two points.']],
};
assert.deepEqual(parseDefinition(sampleGuide), sampleGuide);
for (const invalid of [
  { hints: [] },
  { hints: [['#arbitrary', 'Select it']] },
  { hints: Array(13).fill(sampleGuide.hints[0]) },
  { userId: 'other' },
  { name: '   ' },
]) assert.throws(() => parseDefinition({ ...sampleGuide, ...invalid }));
const libraryTour = {
  guide: 'connected',
  stepIndex: 1,
  showPointers: true,
  progress: {
    connected: {
      stepIndex: 1,
      completed: [0],
    },
    home: {
      stepIndex: 3,
      completed: [1],
    },
  },
};
assert.deepEqual(parseThreeDProjectViewState({ ...saved, projectTour: libraryTour }).projectTour, libraryTour);
for (const invalid of [
  { extra: libraryTour.progress.home },
  { connected: { stepIndex: 1, completed: [3] } },
  { connected: { stepIndex: 1, completed: [0, 0] } },
  { connected: { stepIndex: 2, completed: [] } },
  { connected: { stepIndex: 1, completed: [], arbitrary: true } },
]) {
  assert.throws(() => parseThreeDProjectViewState({
    ...saved,
    projectTour: {
      ...libraryTour,
      progress: invalid,
    },
  }));
}
const tour = {
  guide: 'home',
  stepIndex: 6,
  showPointers: false,
};
for (const guide of ['home', 'scene']) {
  const projectTour = { ...tour, guide };
  assert.deepEqual(parseThreeDProjectViewState({ ...saved, projectTour }).projectTour, projectTour);
}
for (const change of [
  { guide: 'invalid' },
  { stepIndex: -1 },
  { stepIndex: 7 },
  { stepIndex: 1.5 },
  { stepIndex: '2' },
  { showPointers: 'true' },
  { extra: true },
]) {
  assert.throws(() => parseThreeDProjectViewState({ ...saved, projectTour: { ...tour, ...change } }));
}
assert.deepEqual(parseThreeDProjectViewState({ ...saved, overlayPositions: {} }).overlayPositions, {});
for (const bad of [{ unknown: { x: 0, y: 0 } }, { tour: { x: -1, y: 0 } }, { tour: { x: 0, y: Infinity } }, { tour: { x: '0', y: 0 } }]) {
  assert.throws(() => parseThreeDProjectViewState({ ...saved, overlayPositions: bad }));
}
assert.throws(() => parseThreeDProjectViewState({...saved, threeD:{...saved.threeD,ground:{enabled:true,size:Infinity,height:0}}}));
const legacy = {...saved,threeD:{...saved.threeD,sunlight:undefined,ground:undefined}};
assert.equal(parseThreeDProjectViewState(legacy).threeD?.ground,undefined);
assert.equal(resolveCharacterPhysics({walkSpeed:4}).walkSpeed,4);
assert.equal(resolveCharacterPhysics({clearance:100}).clearance,0.05);
assert.equal(resolveCharacterPhysics({mass:-1}).mass,resolveCharacterPhysics(null).mass);
console.log('PASS: Environment save round-trip, legacy compatibility, invalid state rejection and bounded Character settings');

const workspace = {selectedMarkerId:'models-example', panel:'assets', assetSearch:'ball', assetType:'models'};
const preset = {id:'view-1',name:'Field',position:{x:3,y:4,z:5},target:{x:0,y:0,z:0},layers:['models'],createdAt:saved.savedAt};
const expanded = {...saved, workspace, threeD:{...saved.threeD,showControls:true,viewPresets:[preset]}};
assert.deepEqual(parseThreeDProjectViewState(JSON.parse(JSON.stringify(expanded))).workspace,workspace);
assert.deepEqual(parseThreeDProjectViewState(expanded).threeD?.viewPresets,[preset]);
assert.equal(parseThreeDProjectViewState(saved).workspace,undefined);
assert.equal(parseThreeDProjectViewState(saved).threeD?.showControls,undefined);
for (const bad of [{...workspace,panel:'placement'}, {...workspace,assetSearch:'x'.repeat(201)}, {...workspace,selectedMarkerId:12}]) {
  assert.throws(()=>parseThreeDProjectViewState({...saved,workspace:bad}));
}
assert.throws(()=>parseThreeDProjectViewState({...expanded,threeD:{...expanded.threeD,showControls:'true'}}));
assert.throws(()=>parseThreeDProjectViewState({...expanded,threeD:{...expanded.threeD,viewPresets:[preset,preset]}}));
assert.throws(()=>parseThreeDProjectViewState({...expanded,threeD:{...expanded.threeD,viewPresets:[{...preset,position:{x:Infinity,y:0,z:0}}]}}));
console.log('PASS: Workspace/Controls/named-view round trip, legacy compatibility and bounded validation');

// Execute the actual page capture expression under both Save entry-point states.
const { readFileSync } = await import('node:fs');
const ts = (await import('typescript')).default;
const pageSource = ts.createSourceFile('page.tsx', readFileSync(new URL('../../app/dashboard/scene/SceneWorkspace.tsx', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let captureExpression = '';
function findWorkspace(node: import('typescript').Node) {
  if (ts.isPropertyAssignment(node) && node.name.getText(pageSource) === 'workspace' && ts.isObjectLiteralExpression(node.initializer)) if (node.initializer.properties.some(prop => ts.isPropertyAssignment(prop) && prop.name.getText(pageSource) === 'selectedMarkerId')) captureExpression = node.initializer.getText(pageSource);
  ts.forEachChild(node, findWorkspace);
}
findWorkspace(pageSource);
assert(captureExpression, 'Project Save workspace capture must exist');
const capture = new Function('isProjectSummaryOpen', 'isProjectAssetsOpen', 'selectedMarker', 'projectAssetSearch', 'projectAssetType', 'isModelLibraryOpen', `const groundMapInspector=null,groupInspector=null,sensorInspector=null; return (${captureExpression});`);
for (const assetsOpen of [true,false]) {
  for (const modelsOpen of [true,false]) {
    const toolbar = capture(false,assetsOpen,{id:'models-example'},'ball','models',modelsOpen);
    const dropdown = capture(true,assetsOpen,{id:'models-example'},'ball','models',modelsOpen);
    assert.deepEqual(dropdown,toolbar,'Temporary dropdown visibility must not change saved workspace');
    assert.equal(dropdown.panel,assetsOpen ? 'assets' : modelsOpen ? 'models' : 'none');
    assert.deepEqual(parseThreeDProjectViewState({...saved,workspace:dropdown}).workspace,toolbar);
  }
}
console.log('PASS: Actual dropdown/toolbar Save captures preserve identical underlying workspace');

for (const physicsDebug of [true, false]) {
  const state = {...saved, threeD:{...saved.threeD,physicsDebug}};
  assert.equal(parseThreeDProjectViewState(JSON.parse(JSON.stringify(state))).threeD?.physicsDebug,physicsDebug);
}
assert.equal(parseThreeDProjectViewState(saved).threeD?.physicsDebug ?? false,false);
assert.throws(()=>parseThreeDProjectViewState({...saved,threeD:{...saved.threeD,physicsDebug:1}}));
console.log('PASS: Physics Debug true/false persistence, legacy default and invalid value rejection');

const scenario = {
  panelOpen:true,
  selected:{id:17,projectId:15,name:'Soccer Practice',threedName:'ThreeD Soccer',setup:{version:1,kind:'soccer',environmentMarkerId:'models-field-1',sensorGroupId:'goals'}},
  guide:{kind:'soccer',environmentId:'models-field-1',groupId:'goals',farmbotId:''},
};
const scenarioRuntime = {projectId:15,active:{projectId:15,name:'Soccer Practice',kind:'soccer',environmentName:'Practice Pitch',groupId:'goals',groupName:'Imported sensors'},instructionVisible:true,sensorsVisible:true};
const withScenario = {...saved,scenario,threeD:{...saved.threeD,scenarioRuntime}};
const restoredScenario = parseThreeDProjectViewState(JSON.parse(JSON.stringify(withScenario)));
assert.deepEqual(restoredScenario.scenario,scenario);
assert.deepEqual(restoredScenario.threeD?.scenarioRuntime,scenarioRuntime);
assert.equal(parseThreeDProjectViewState(saved).scenario,undefined);
assert.equal(parseThreeDProjectViewState(saved).threeD?.scenarioRuntime,undefined);
for (const bad of [
  {...scenario,selected:{...scenario.selected,id:0}},
  {...scenario,selected:{...scenario.selected,setup:{...scenario.selected.setup,kind:'unknown'}}},
  {...scenario,guide:{...scenario.guide,environmentId:'x'.repeat(201)}},
  {...scenario,panelOpen:'true'},
]) assert.throws(()=>parseThreeDProjectViewState({...saved,scenario:bad}));
for (const bad of [
  {...scenarioRuntime,active:{...scenarioRuntime.active,projectId:0}},
  {...scenarioRuntime,projectId:0},
  {...scenarioRuntime,instructionVisible:'true'},
  {...scenarioRuntime,active:null,instructionVisible:true},
]) assert.throws(()=>parseThreeDProjectViewState({...saved,threeD:{...saved.threeD,scenarioRuntime:bad}}));
console.log('PASS: Scenario selection, Guide choices, started status and overlays round-trip with legacy and invalid-state handling');

// Workspace preference validation is exercised through the actual server parser.
const design = {plan:{x:-321,y:224,scale:73},levelId:'ground',selectedEntityId:'wall-1',showObjectLabels:false,showMeasurements:false,showAllLevels:true,showRoofs:false,gridSnap:true,split:62,sections:{'details:wall-1':false}};
const preferences = {...saved,design,workspace:{...workspace,inspector:{kind:'sensor',id:'sensor-1'}},threeD:{...saved.threeD,cameraZoom:1.4,cameraFov:60}};
const roundtrip = parseThreeDProjectViewState(JSON.parse(JSON.stringify(preferences)));
assert.equal(JSON.stringify(roundtrip.design),JSON.stringify({measurementUnits:'imperial',...design}));assert.equal(roundtrip.threeD?.cameraZoom,1.4);assert.equal(roundtrip.threeD?.cameraFov,60);assert.equal(roundtrip.workspace?.inspector?.id,'sensor-1');
for(const invalid of [{...design,plan:{...design.plan,scale:0}},{...design,sections:{'bad':'yes'}},{...design,split:99},{...design,plan:{...design.plan,x:Infinity}}]) assert.throws(()=>parseThreeDProjectViewState({...saved,design:invalid}));
assert.throws(()=>parseThreeDProjectViewState({...saved,threeD:{...saved.threeD,cameraFov:180}}));
console.log('PASS: Design pan/zoom, selection, split, section state, inspector reference and camera projection roundtrip with bounded validation.');

for (const visible of [false, true]) {
 const input = {...saved, threeD: {...saved.threeD, showSimulations: visible}};
 assert.equal(parseThreeDProjectViewState(JSON.parse(JSON.stringify(input))).threeD?.showSimulations, visible);
}
assert.equal(parseThreeDProjectViewState(saved).threeD?.showSimulations, undefined);

for (const visible of [false, true]) {
 const input = { ...saved, threeD: { ...saved.threeD, showGraphicsBackend: visible } };
 assert.equal(parseThreeDProjectViewState(JSON.parse(JSON.stringify(input))).threeD?.showGraphicsBackend, visible);
}
assert.equal(parseThreeDProjectViewState(saved).threeD?.showGraphicsBackend, undefined);
assert.throws(() => parseThreeDProjectViewState({ ...saved, threeD: { ...saved.threeD, showGraphicsBackend: 'false' } }));
assert.throws(() => parseThreeDProjectViewState({...saved, threeD: {...saved.threeD, showSimulations: 'false'}}));

assert.equal(parseThreeDProjectViewState(saved).threeD?.designTransparencyValue, undefined, 'Older Project snapshots can omit the percentage.');
for (const [enabled, value] of [[true, 0], [true, 100], [false, 37]] as const) {
 const input = { ...saved, threeD: { ...saved.threeD, designTransparency: enabled, designTransparencyValue: value } };
 const restored = parseThreeDProjectViewState(JSON.parse(JSON.stringify(input))).threeD;
 assert.equal(restored?.designTransparency, enabled);
 assert.equal(restored?.designTransparencyValue, value);
}
for (const invalid of [-1, 101, 12.5, '37', null, NaN, Infinity]) {
 assert.throws(() => parseThreeDProjectViewState({ ...saved, threeD: { ...saved.threeD, designTransparencyValue: invalid } }));
}
console.log('PASS: Scene transparency switch and percentage round-trip, including 0%, disabled settings, and legacy saves.');

// Designs is a Project Scene visibility layer, including within named-view snapshots.
const designPreset = {...preset,layers:['models','designs']};
const designView = {...expanded,threeD:{...expanded.threeD,activeLayers:['models','designs'],availableLayers:['models','designs'],viewPresets:[designPreset]}};
assert.deepEqual(parseThreeDProjectViewState(JSON.parse(JSON.stringify(designView))).threeD?.viewPresets,[designPreset]);
assert.deepEqual(resolveRestoredThreeDActiveLayers(['models'],['models'],['models','designs']),['models','designs']);
assert.deepEqual(resolveRestoredThreeDActiveLayers(['models'],['models','designs'],['models','designs']),['models']);
console.log('PASS: Designs layer/named-view parsing, legacy default visibility and saved hidden visibility');
