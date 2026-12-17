import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRequire } from 'node:module';
import { DetailsCard } from '../../components/map/details/DetailsCard';
import assert from 'node:assert/strict';
import { PhysicsSensorCuboidsEditor } from '../../components/map/details/PhysicsSensorCuboidsEditor';
import { SceneTransformWorkspace } from '../../components/threed/transform/SceneTransformWorkspace';
import { ProjectSetupPanel } from '../../components/map/panels/ProjectSetupPanel';
(globalThis as any).React = React;
const sensor = (id:string,name:string) => ({id,name,behavior:'counter',detection:'movable-ball',groupId:null,position:{x:0,y:1,z:0},width:2,height:2,depth:.35,rotationY:0});
const props = {markerId:1,ownerKey:'15:models:1',ownerPose:{position:{x:0,y:0,z:0},rotation:[0,0,0]},initialMetadata:{physicsSensorCuboids:[sensor('a','Entrance A'),sensor('b','Entrance B')]},saving:false,placementSensorId:null,placementResult:null,onBeginPlacement:()=>{},onCancelPlacement:()=>{},onZoomToSensor:()=>{},onSave:async()=>true,onSelectSensor:()=>{}};
const render = (id:string|null) => renderToStaticMarkup(React.createElement(SceneTransformWorkspace,null,React.createElement(PhysicsSensorCuboidsEditor,{...props,selectedSensorId:id} as any)));
const parent=render(null);
assert(parent.includes('Entrance A') && parent.includes('Entrance B'));
assert(!parent.includes('type="number"'));
const first=render('a');
assert(first.includes('value="Entrance A"') && !first.includes('Entrance B'));
assert(first.includes('Move Sensor') && first.includes('Zoom to Sensor') && first.includes('Transform Sensor'));
assert.equal((first.match(/type="number"/g)||[]).length,7);
const second=render('b');
assert(second.includes('value="Entrance B"') && !second.includes('Entrance A'));
assert(first.indexOf('Save Sensor')<first.indexOf('value="Entrance A"'));
console.log('PASS: parent lists both sensors without forms; each sensor inspector renders only its own seven transform fields and actions.');


// Match the session context used by the TSX components loaded through CommonJS.
const { SessionProvider } = createRequire(import.meta.url)('next-auth/react') as typeof import('next-auth/react');
const noAction = () => {};
const assetCardProps = {
  readOnly: true,
  projectId: '25',
  onClose: noAction,
  sceneAvailable: true,
  controlledCharacterId: null,
  liveControlledCharacterPosition: null,
  onTakeControl: noAction,
  onReleaseControl: noAction,
  onZoomCenter: noAction,
  onSetActionTarget: noAction,
  onDuplicateModel: noAction,
  onDuplicateCharacter: noAction,
  onUpdateModelInstance: noAction,
  onDeleteModelInstance: noAction,
  onMoveModelToggle: noAction,
  onUpdateCharacterPosition: noAction,
  onDeleteCharacterInstance: noAction,
  onUpdateBedInstance: noAction,
  onDeleteBedInstance: noAction,
  onUpdatePlantingInstance: noAction,
  onDeletePlantingInstance: noAction,
  onUpdateFarmBotInstance: noAction,
  onDeleteFarmBotInstance: noAction,
  onUpdatePhysicsSensors: async () => true,
  onBeginPhysicsSensorPlacement: noAction,
  onCancelPhysicsSensorPlacement: noAction,
};
for (const type of ['models', 'characters', 'beds', 'plantings', 'farmbots']) {
  const markup = renderToStaticMarkup(React.createElement(SessionProvider, {
    session: null,
    children: React.createElement(DetailsCard, {
      ...assetCardProps,
      selected: {
        id: `${type}-instance`,
        type,
        name: `Shared ${type} asset`,
        position: { x: 3, y: 0, z: 5 },
        data: { id: 7, modelId: 9, instanceId: 7, projectMarkerId: 7, isMovable: true, filePath: '/fixture.fbx' },
        metadata: { source: 'project-marker' },
      },
    }),
  }));
  assert(markup.includes(`Shared ${type} asset`));
  assert(markup.includes('X:3.0 Y:0.0 Z:5.0'));
  assert(markup.includes('Zoom and center marker') && markup.includes('Close marker details'));
  assert.doesNotMatch(markup, /<input|<select|<textarea|\/admin\/|Take Control|Use as Action Target|Duplicate Model|Duplicate Character|Transform Sensor/);
}
console.log('PASS: shared Models, Characters, Beds, Plantings and FarmBots render inspection details without owner controls.');

// Exercise the actual page handlers with state-setter spies: menu operations
// must not clear selection or dismiss the independent Assets workspace.
const { readFileSync } = await import('node:fs');
const page = readFileSync('src/app/dashboard/scene/SceneWorkspace.tsx', 'utf8');
for (const name of ['openCharacterLibrary', 'openFarmBotLibrary', 'openPlantingPlacement', 'openBedPlacement']) {
  const start = page.indexOf(`  const ${name} = useCallback(`);
  const end = page.indexOf('\n  }, [', start);
  assert(start >= 0 && end > start);
  const body = page.slice(start, end);
  assert(!body.includes('setIsProjectSetupOpen(false)') && !body.includes('setIsScenariosOpen(false)'), `${name} preserves Project overlays`);
}
const libraryStart = page.indexOf('  const openModelLibrary = useCallback(async (');
const libraryBodyStart = page.indexOf(') => {', libraryStart) + 6;
const libraryBody = page.slice(libraryBodyStart, page.indexOf('    if (loadingLibraryModels)', libraryBodyStart));
assert(libraryStart >= 0);
const librarySetters = [...new Set(libraryBody.match(/\bset[A-Z]\w*/g) ?? [])];
const libraryCalls: string[] = [];
new Function('initialRole', 'fromProjectTour', ...librarySetters, libraryBody)('object', false, ...librarySetters.map(setter => () => libraryCalls.push(setter)));
assert(!libraryCalls.includes('setIsProjectSetupOpen') && !libraryCalls.includes('setIsScenariosOpen'), 'Model Library opening preserves overlays');
const guidedLibraryChanges = new Map<string, unknown>();
new Function('initialRole', 'fromProjectTour', ...librarySetters, libraryBody)('environment', true,
  ...librarySetters.map(setter => (value: unknown) => guidedLibraryChanges.set(setter, value)));
assert.equal(guidedLibraryChanges.get('setProjectTourLibrary'), 'models');
assert.equal(guidedLibraryChanges.get('setLibraryCategorySlug'), 'all');
assert.equal(guidedLibraryChanges.get('setLibraryView'), 'environments');
new Function('initialRole', 'fromProjectTour', ...librarySetters, libraryBody)('object', true,
  ...librarySetters.map(setter => (value: unknown) => guidedLibraryChanges.set(setter, value)));
assert.equal(guidedLibraryChanges.get('setLibraryView'), 'starter');
assert.equal(guidedLibraryChanges.get('setLibraryModelSearch'), '');
// A Tour opens automatically once, after loading an editable empty Project.
const tourEffectStart = page.indexOf('    if (loading || handledProjectTourAutoOpen.current === selectedProjectId) return;');
assert(tourEffectStart >= 0);
const tourEffectBody = page.slice(tourEffectStart, page.indexOf('  }, [', tourEffectStart));
const autoOpenTour = new Function('loading', 'handledProjectTourAutoOpen', 'selectedProjectId', 'initialProjectViewState', 'projectRuntimeMarkers', 'setIsProjectSetupOpen', tourEffectBody);
const opened: boolean[] = [];
const considered = { current: null };
const recordTourOpen = (open: boolean) => opened.push(open);
autoOpenTour(true, considered, '15', null, [], recordTourOpen);
assert.equal(considered.current, null);
autoOpenTour(false, considered, '15', null, [], recordTourOpen);
autoOpenTour(false, considered, '15', null, [1], recordTourOpen);
autoOpenTour(false, considered, '15', null, [], recordTourOpen);
assert.deepEqual(opened, [true]);
for (const saved of [{ projectTourOpen: false }, { projectTourOpen: true }, { scenario: { panelOpen: true } }]) {
  autoOpenTour(false, { current: null }, '15', saved, [], recordTourOpen);
}
autoOpenTour(false, { current: null }, '15', null, [1], recordTourOpen);
assert.deepEqual(opened, [true], 'Saved visibility and populated Scenes suppress automatic opening');
for (const name of ['openProjectAssets', 'openProjectSetup', 'handleEnvironmentControlsOpenChange']) {
  const start = page.indexOf(`const ${name} = useCallback(`);
  assert(start >= 0);
  const bodyStart = page.indexOf('=> {', start) + 4;
  const bodyEnd = page.indexOf('\n  }, [', bodyStart);
  assert(bodyEnd > bodyStart);
  const body = page.slice(bodyStart, bodyEnd);
  const setters = [...new Set(body.match(/\bset[A-Z]\w*/g) ?? [])];
  const calls: [string, unknown][] = [];
  const execute = new Function('open', 'selectedProjectId', 'handledProjectTourAutoOpen', ...setters, body);
  execute(true, '15', { current: null }, ...setters.map(setter => (value: unknown) => calls.push([setter, value])));
  assert(!calls.some(([setter]) => setter === 'setSelectedMarker' || setter === 'setSensorInspector' || setter === 'setGroupInspector'), `${name} preserves inspector selection`);
  assert(!calls.some(([setter, value]) => setter === 'setIsProjectAssetsOpen' && value === false), `${name} preserves Assets visibility`);
}
assert(!page.includes('hidden={isProjectSummaryOpen || (viewMode'));
assert(!/hidden=\{isProjectSummaryOpen\}[^>]*>\s*<ProjectAssetsPanel/.test(page));
console.log('PASS: Assets, Tour and Environment handlers preserve inspector selection and independent Assets visibility; summary cannot hide either workspace.');

for (const name of ['onSetupMenuOpenChange', 'onOpenScenarios', 'onTrigger']) {
  const start = page.indexOf(`${name}={`);
  assert(start >= 0);
  const bodyStart = page.indexOf('=> {', start) + 4;
  const bodyEnd = page.indexOf('\n          }}', bodyStart);
  assert(bodyEnd > bodyStart);
  const body = page.slice(bodyStart, bodyEnd);
  const setters = [...new Set(body.match(/\bset[A-Z]\w*/g) ?? [])];
  const calls: [string, unknown][] = [];
  new Function('open', 'selectedProjectId', 'handledProjectTourAutoOpen', ...setters, body)(true, '15', { current: null }, ...setters.map(setter => (value: unknown) => calls.push([setter, value])));
  assert(!calls.some(([setter]) => ['setSelectedMarker', 'setSensorInspector', 'setGroupInspector', 'setIsProjectAssetsOpen'].includes(setter)));
  if (name === 'onSetupMenuOpenChange' || name === 'onTrigger') {
    assert(!calls.some(([setter]) => ['setIsProjectSetupOpen', 'setIsScenariosOpen'].includes(setter)), 'Setup preserves open overlays for dimming');
  } else {
    assert(!calls.some(([setter]) => setter === 'setIsProjectSetupOpen'), 'Opening Scenarios preserves Tour');
    assert(calls.some(([setter, value]) => setter === 'setIsScenariosOpen' && value === true));
  }
}
const markTourAction = () => {};
const tourProps = {
  isOpen: true,
  hasThreeDModule: true,
  hasEnvironment: false,
  canChooseStarterGround: true,
  onChooseStarterGround: markTourAction,
  onChooseTerrain: markTourAction,
  hasCharacter: true,
  hasSceneModel: true,
  onClose: markTourAction,
  onAddEnvironment: markTourAction,
  onAddCharacter: markTourAction,
  onOpenModelLibrary: markTourAction,
  onOpenProjectSettings: markTourAction,
  controlsBusy: false,
  onFrameScene: markTourAction,
  onSaveProject: markTourAction,
};
const outOfOrderTour = renderToStaticMarkup(React.createElement(ProjectSetupPanel, tourProps));
const testProps = { ...tourProps, hasEnvironment: true };
const pendingTour = renderToStaticMarkup(React.createElement(ProjectSetupPanel, testProps));
assert.match(pendingTour, /Frame Scene/);
assert.match(pendingTour, /aria-label="Step 4: Review Your Scene" aria-current="step"/);
assert.doesNotMatch(pendingTour, />Save Project<\/button>/);
const completedTour = renderToStaticMarkup(React.createElement(ProjectSetupPanel, {
  ...testProps,
  sceneReadiness: { hasGround: true, hasModel: true, hasCharacter: true },
}));
assert.match(completedTour, />Save Project<\/button>/);
assert.match(completedTour, /href="\/learn\/guides\/project-video-walkthroughs"/);
assert.doesNotMatch(pendingTour, /Watch Project Walkthroughs/);
assert.match(completedTour, /role="progressbar"[^>]*aria-valuenow="4"/);
assert.match(outOfOrderTour, /Recommended Next . Step (?:<!-- -->)?1/);
assert.match(outOfOrderTour, /role="progressbar"[^>]*aria-valuenow="2"/);
assert.match(outOfOrderTour, /aria-label="Step 1: Choose Environment" aria-current="step"/);
assert.match(outOfOrderTour, /Step 3: Add a Character \(Complete\)/);

for (const option of ['Flat Grass', 'Flat Soil', 'Choose Terrain', 'Browse Environment Models']) {
  assert(outOfOrderTour.includes(option), option);
}
const tourSource = readFileSync('src/components/map/panels/ProjectSetupPanel.tsx', 'utf8');
assert(!tourSource.includes('ScenarioGuidance'), 'Scenarios is not nested inside Tour');
assert(!page.includes('ProjectScenarioSceneCard'), 'saved Scenario definitions must not mount automatically over the Scene');
const scenariosPanel = readFileSync('src/components/map/panels/ProjectScenariosPanel.tsx', 'utf8');
for (const source of [tourSource, scenariosPanel, readFileSync('src/components/map/panels/ProjectSimulationLauncher.tsx', 'utf8')]) {
  assert(!source.includes('opacity-20'), 'Menus must not dim open overlays');
  assert(!source.includes('inert={obscured'), 'Menus must not disable open overlays');
}
assert(scenariosPanel.includes('<ScenarioGuidance projectId={projectId}'), 'the Setup Guide mounts in the opt-in Scenarios panel');
assert(scenariosPanel.includes('<ProjectScenarioLoadDialog open={loadOpen}'), 'the Load Scenario chooser mounts in the opt-in Scenarios panel');
assert(!scenariosPanel.includes('<ThreeDScenariosCRUD'), 'the Scene panel does not duplicate the saved Scenario CRUD list');
console.log('PASS: Setup and Scenarios preserve Assets/inspector state; the Setup Guide and Load Scenario chooser only mount in the opt-in Scenarios panel.');
