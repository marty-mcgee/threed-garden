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

function inspectPlanting(readOnly: boolean, unavailable = false) {
  return renderToStaticMarkup(React.createElement(SceneTransformWorkspace, null, React.createElement(SessionProvider, {
    session: null,
    children: React.createElement(DetailsCard, {
      ...assetCardProps,
      readOnly,
      plantingSource: {
        plant: unavailable ? null : {
          commonName: 'Tomato',
          modelId: 7,
          harvestInstructions: 'Pick ripe fruit',
          daysToMaturity: 80,
          daysToGermination: 8,
        },
        model: {
          id: 7,
          modelName: 'Tomato plant',
          thumbnailUrl: '/current.png',
        },
        plantedDate: '2026-03-02',
        actualHarvestDate: '2026-05-23',
        growthStage: 'mature',
      },
      selected: {
        id: 'plantings-11',
        type: 'plantings',
        name: 'South row',
        position: {
          x: 3,
          y: 0,
          z: 5,
        },
        data: {
          id: 11,
          projectMarkerId: 11,
          bedId: 93,
          plantedDate: '2022-02-02',
          plant: {
            commonName: 'Old snapshot',
            harvestInstructions: 'Stale advice',
          },
        },
        metadata: { source: 'project-marker' },
      },
    }),
  })));
}
const ownerPlanting = inspectPlanting(false);
assert.match(ownerPlanting, /Pick ripe fruit/);
assert.match(ownerPlanting, /current\.png/);
assert.match(ownerPlanting, /2026-05-23/);
assert.match(ownerPlanting, /XYZ · 3, 0, 5/);
assert.match(ownerPlanting, /Unavailable Bed #93/);
assert.doesNotMatch(ownerPlanting, /2022-02-02|Stale advice|Old snapshot|Quantity|Spacing \(in\)/);
assert.doesNotMatch(inspectPlanting(true), /Pick ripe fruit|current\.png|<input|<select|<textarea|\/admin\//);
assert.doesNotMatch(inspectPlanting(false, true), /Old snapshot|Stale advice|aria-label="Plant summary"/);
console.log('PASS: the owner sees current Plant and harvest information alongside the Project marker position and Bed. Missing links and read-only views keep the existing limits.');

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
const openLibrary = new Function('NATURALISTIC_LIBRARY_SLUG', 'selectModelId', 'initialRole', 'fromProjectTour', 'fromProjectAssets',
  'MAPS_MODEL_CATEGORY_SLUG', 'STARTER_OBJECTS_CATEGORY_SLUG', 'categorySlug', ...librarySetters, libraryBody);
openLibrary('collection:naturalistic', undefined, 'object', false, false, 'maps', 'starter-objects', undefined, ...librarySetters.map(setter => () => libraryCalls.push(setter)));
assert(!libraryCalls.includes('setIsProjectSetupOpen') && !libraryCalls.includes('setIsScenariosOpen'), 'Model Library opening preserves overlays');
const guidedLibraryChanges = new Map<string, unknown>();
openLibrary('collection:naturalistic', undefined, 'environment', true, false, 'maps', 'starter-objects', undefined,
  ...librarySetters.map(setter => (value: unknown) => guidedLibraryChanges.set(setter, value)));
assert.equal(guidedLibraryChanges.get('setProjectTourLibrary'), 'models');
assert.equal(guidedLibraryChanges.get('setLibraryCategorySlug'), 'maps');
openLibrary('collection:naturalistic', undefined, 'object', true, false, 'maps', 'starter-objects', undefined,
  ...librarySetters.map(setter => (value: unknown) => guidedLibraryChanges.set(setter, value)));
assert.equal(guidedLibraryChanges.get('setLibraryCategorySlug'), 'collection:naturalistic', 'The Tour opens the Naturalistic Model Library by default');
assert.equal(guidedLibraryChanges.get('setLibraryModelSearch'), '');
openLibrary('collection:naturalistic', undefined, 'object', false, true, 'maps', 'starter-objects', undefined,
  ...librarySetters.map(setter => (value: unknown) => guidedLibraryChanges.set(setter, value)));
assert.equal(guidedLibraryChanges.get('setLibraryCategorySlug'), 'starter-objects');
assert.equal(guidedLibraryChanges.get('setProjectTourLibrary'), null);
assert.equal(guidedLibraryChanges.get('setModelLibraryFromAssets'), true);
openLibrary('collection:naturalistic', undefined, 'object', true, true, 'maps', 'starter-objects', 'category:15',
  ...librarySetters.map(setter => (value: unknown) => guidedLibraryChanges.set(setter, value)));
assert.equal(guidedLibraryChanges.get('setLibraryCategorySlug'), 'category:15', 'Browsing a catalog category carries its ID into the Model Library');
openLibrary('collection:naturalistic', undefined, 'object', false, false, 'maps', 'starter-objects', undefined,
  ...librarySetters.map(setter => (value: unknown) => guidedLibraryChanges.set(setter, value)));
assert.equal(guidedLibraryChanges.get('setLibraryCategorySlug'), 'collection:naturalistic');
openLibrary('collection:naturalistic', 42, 'object', false, false, 'maps', 'starter-objects', undefined,
  ...librarySetters.map(setter => (value: unknown) => guidedLibraryChanges.set(setter, value)));
assert.equal(guidedLibraryChanges.get('setLibraryCategorySlug'), 'all', 'Direct Model selection keeps non-plant Models accessible');
openLibrary('collection:naturalistic', undefined, 'object', false, true, 'maps', 'starter-objects', 'all',
  ...librarySetters.map(setter => (value: unknown) => guidedLibraryChanges.set(setter, value)));
assert.equal(guidedLibraryChanges.get('setLibraryCategorySlug'), 'collection:naturalistic', 'Generic Add Model opens Naturalistic from Project Assets');
const tourVisibility = page.match(/const showProjectTour = ([\s\S]+?);/)?.[1];
assert(tourVisibility, 'Project Tour visibility is available for the regression check');
const isTourVisible = new Function('isProjectSetupOpen', 'projectTourLibrary', 'isModelLibraryOpen',
  'modelLibraryFromAssets', 'isCharacterLibraryOpen', 'return ' + tourVisibility);
const source = guidedLibraryChanges.get('setProjectTourLibrary');
assert.equal(isTourVisible(true, source, true, guidedLibraryChanges.get('setModelLibraryFromAssets'), false), true,
  'Selecting Starter Objects in Project Assets keeps the open Tour visible');
assert.equal(isTourVisible(false, source, true, true, false), false, 'A closed Tour stays closed');
assert.equal(isTourVisible(true, 'models', true, false, false), false, 'The Tour button retains its existing library handoff');
assert.equal(isTourVisible(true, source, false, false, false), true, 'Closing the library keeps the Tour visible');
// A Tour opens automatically once, after loading an editable empty Project.
const tourEffectStart = page.indexOf('    if (loading || handledProjectTourAutoOpen.current === selectedProjectId) return;');
assert(tourEffectStart >= 0);
const tourEffectBody = page.slice(tourEffectStart, page.indexOf('  }, [', tourEffectStart));
const autoOpenTour = new Function('loading', 'handledProjectTourAutoOpen', 'selectedProjectId', 'initialProjectViewState', 'projectRuntimeMarkers', 'setIsProjectSetupOpen', 'setIsProjectAssetsOpen', tourEffectBody);
const opened: boolean[] = [];
const assetsOpened: boolean[] = [];
const recordAssetsOpen = (open: boolean) => assetsOpened.push(open);
const considered = { current: null };
const recordTourOpen = (open: boolean) => opened.push(open);
autoOpenTour(true, considered, '15', null, [], recordTourOpen, recordAssetsOpen);
assert.equal(considered.current, null);
autoOpenTour(false, considered, '15', null, [], recordTourOpen, recordAssetsOpen);
autoOpenTour(false, considered, '15', null, [1], recordTourOpen, recordAssetsOpen);
autoOpenTour(false, considered, '15', null, [], recordTourOpen, recordAssetsOpen);
assert.deepEqual(opened, [true]);
for (const saved of [{ projectTourOpen: false }, { projectTourOpen: true }, { scenario: { panelOpen: true } }]) {
  autoOpenTour(false, { current: null }, '15', saved, [], recordTourOpen, recordAssetsOpen);
}
autoOpenTour(false, { current: null }, '15', null, [1], recordTourOpen, recordAssetsOpen);
assert.deepEqual(opened, [true], 'Saved visibility and populated Scenes suppress automatic opening');
assert.deepEqual(assetsOpened, [true], 'Project Assets opens with the automatic Tour');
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
  preferences: {
    guide: 'scene' as const,
    stepIndex: 0,
    showPointers: true,
  },
  onPreferencesChange: markTourAction,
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
  onFrameModel: markTourAction,
  onSaveProject: markTourAction,
  saveMessage: 'Project saved',
  saveFailed: false,
};
const completedStart = renderToStaticMarkup(React.createElement(ProjectSetupPanel, {
  ...tourProps,
  preferences: {
    guide: 'start',
    stepIndex: 2,
    showPointers: false,
    progress: {
      start: {
        stepIndex: 2,
        completed: [1, 2],
      },
    },
  },
  evidence: {
    design: { walls: [], floors: [], openings: [] } as unknown as import('../services/threed/design/document').DesignDocument,
    designing: true,
    assets: true,
    assigned: false,
    priced: false,
    saved: false,
    savedDesign: false,
  },
}));
assert.match(completedStart, /Getting Started complete/);
assert.match(completedStart, /Next: Home Design/);
assert.match(completedStart, /Walkthrough Library/);
assert.match(completedStart, /inglenook-design-to-3d.mp4/);
const homeGuide = renderToStaticMarkup(React.createElement(ProjectSetupPanel, {
  ...tourProps,
  preferences: { ...tourProps.preferences, guide: 'home' },
}));
assert.match(homeGuide, /Draw the first room/);
assert.match(homeGuide, /Connect Wall Endpoints/);
assert.match(homeGuide, /Next Step/);
assert.match(homeGuide, /aria-label="Step hints"/);
assert.match(homeGuide, /Design Mode/);
assert.match(homeGuide, /Project Measurement Units/);
assert.match(homeGuide, /Hide Pointers/);
const resumedGuide = renderToStaticMarkup(React.createElement(ProjectSetupPanel, {
  ...tourProps,
  preferences: {
    guide: 'home',
    stepIndex: 4,
    showPointers: false,
  },
}));
assert.match(resumedGuide, /Connect the second room/);
assert.match(resumedGuide, /Show Pointers/);
assert.doesNotMatch(homeGuide, /Choose Environment/);
const outOfOrderTour = renderToStaticMarkup(React.createElement(ProjectSetupPanel, tourProps));
const testProps = { ...tourProps, hasEnvironment: true };
const modelPlaced = renderToStaticMarkup(React.createElement(ProjectSetupPanel, { ...testProps, hasCharacter: false }));
assert.match(modelPlaced, /Frame Placed Model/);
const pendingTour = renderToStaticMarkup(React.createElement(ProjectSetupPanel, testProps));
assert.match(pendingTour, /Frame Scene/);
assert.match(pendingTour, /aria-label="Step 4: Review Your Scene" aria-current="step"/);
assert.doesNotMatch(pendingTour, />Save Project<\/button>/);
const completedTour = renderToStaticMarkup(React.createElement(ProjectSetupPanel, {
  ...testProps,
  sceneReadiness: { hasGround: true, hasModel: true, hasCharacter: true },
}));
assert.match(completedTour, />Save Project<\/button>/);
assert.match(completedTour, /role="status"[^>]*>Project saved<\/p>/);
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
