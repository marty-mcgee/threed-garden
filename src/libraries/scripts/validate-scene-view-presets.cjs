// Execute the actual Scene handlers and snapshot provider without React scheduling,
// network, database, Canvas or device access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const compile = text => ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

for (const name of ['ThreeDScene', 'ThreeDDesign']) {
  const file = `src/components/map/${name}.tsx`;
  const ast = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const expressions = {};
  let hydrate, provider, inventory, designVisibility, restoreTransparency, restoreTransparencyDeps, restoreSettings, providerDeps;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isArrayBindingPattern(node.name) && node.name.elements[0]?.getText(ast) === 'viewPresets') expressions.viewPresets = node.initializer.getText(ast);
    if (ts.isVariableDeclaration(node) && ['saveCurrentView', 'deleteViewPreset', 'viewPresets', 'availableLayers', 'savedDesignTransparencyValue'].includes(node.name.getText(ast))) {
      expressions[node.name.getText(ast)] = node.initializer.getText(ast);
      if (node.name.getText(ast) === 'availableLayers') inventory = node.initializer.arguments[0].getText(ast);
    }
    if (ts.isCallExpression(node) && node.expression.getText(ast) === 'useLayoutEffect' && node.arguments[0]?.getText(ast).includes('setViewPresets(')) hydrate = node.arguments[0].getText(ast);
    if (ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect') {
      const effect = node.arguments[0]?.getText(ast);
      if (effect?.includes('setDesignTransparencyValue(')) {
        restoreTransparency = effect;
        restoreTransparencyDeps = node.arguments[1]?.getText(ast);
      }
      if (effect?.includes('setVisualSettings(')) restoreSettings = effect;
      if (effect?.includes('onViewStateProviderChange(() =>')) providerDeps = node.arguments[1]?.getText(ast);
    }
    if (ts.isCallExpression(node) && node.expression.getText(ast) === 'onViewStateProviderChange' && node.arguments[0]?.getText(ast).includes('cameraPosition:')) provider = node.arguments[0].getText(ast);
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === 'DesignSceneObjects') {
      designVisibility = node.attributes.properties.find(prop => prop.name?.getText(ast) === 'visible')?.initializer.expression.getText(ast);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert(hydrate && provider && inventory && designVisibility, name);
  const pose = { x: 3, y: 4, z: 5 };
  const context = {
    initialViewState: { viewPresets: [] }, viewPresets: [], viewPresetsRef: { current: [] },
    controlsRef: { current: { object: { position: pose, zoom: 1, fov: 45 }, target: { x: 0, y: 0, z: 0 } } },
    newPresetName: 'Field', activeLayers: new Set(['models', 'designs']), availableLayers: ['models', 'designs'],
    projectId: 15, sensorCounterStateRef: { current: { counts: {}, occupied: [] } },
    interiorView: 'paint',
    terrainLighting: 'palette',
    envPreset: 'sunset', sunlight: {}, visualSettings: {}, extraGround: {}, groundMap: {}, autoRotate: false,
    showGrid: false, showSimulations: true, designTransparency: false, designTransparencyValue: 37, showGizmoCube: true, showGraphicsBackend: false, showControls: false,
    physicsDebug: false, activeScenario: null, scenarioInstructionVisible: false, showSensors: false,
    setViewPresets(value) { context.pendingRender = value; },
    setDesignTransparencyValue(value) { context.designTransparencyValue = value; },
    setNewPresetName() {}, setShowPresetDialog() {}, confirm: () => true,
    alert(message) { throw Error(message); },
    useState(initial) { return [initial, () => {}]; },
    markers: [{ type: 'models' }], architecture: {}, normalizeSceneLayerType: type => type,
  };
  if (name === 'ThreeDScene') {
    context.envPreset = 'threed-default';
    context.visualSettings = {
      skyFill: 0,
      accent: 0.75,
      accentDirection: 270,
      relief: 0,
    };
    context.setVisualSettings = value => { context.visualSettings = value; };
  }
  const evaluate = source => vm.runInNewContext(compile(`(${source})`), context);
  const capture = evaluate(provider);
  const save = evaluate(expressions.saveCurrentView);
  const remove = evaluate(expressions.deleteViewPreset);
  save();
  // A Project Save can use the previously registered provider before passive
  // effect re-registration. It must see the just-added view immediately.
  assert.equal(context.viewPresets.length, 0, 'Simulated render has not committed yet');
  const saved = JSON.parse(JSON.stringify(capture()));
  if (name === 'ThreeDScene') {
    assert.match(providerDeps, /\bvisualSettings\b/);
    assert.deepEqual(saved.visualSettings, context.visualSettings);
    context.visualSettings = {};
    context.initialViewState = saved;
    evaluate(restoreSettings)();
    assert.deepEqual(capture().visualSettings, saved.visualSettings, 'Reopen restores architectural lighting, including explicit zeros.');
    context.cameraAngle = 63;
    context.controlsRef.current.object.fov = undefined;
    assert.equal(capture().cameraFov, 63, 'Capture uses the current lens if the camera temporarily lacks a field of view.');
    context.controlsRef.current.object.fov = 52;
    assert.equal(capture().cameraFov, 52);
    assert.match(providerDeps, /\bcameraAngle\b/);
    assert.equal(saved.interiorView, 'paint');
    assert.equal(saved.terrainLighting, 'palette');
    assert.match(providerDeps, /\bterrainLighting\b/);
    assert.match(providerDeps, /\binteriorView\b/);
  }
  assert.equal(saved.viewPresets.length, 1, name);
  assert.equal(saved.viewPresets[0].name, 'Field');
  assert.deepEqual(saved.viewPresets[0].layers, ['models', 'designs']);
  if (name === 'ThreeDScene') {
    assert.equal(saved.showGraphicsBackend, false, 'Project Save captures a hidden graphics backend label.');
    assert.match(providerDeps, /\bshowGraphicsBackend\b/, 'The Save provider tracks graphics backend label visibility.');
    assert.equal(saved.designTransparencyValue, 37, 'The slider value is captured even while transparency is off.');
    assert.match(providerDeps, /\bdesignTransparencyValue\b/, 'Changing only the percentage refreshes the Save provider.');
    assert.match(restoreTransparencyDeps, /\bprojectId\b/, 'Project changes restore the percentage even if the saved value is identical.');
    for (const value of [37, 0, undefined]) {
      context.initialViewState = { ...saved, designTransparencyValue: value };
      context.savedDesignTransparencyValue = evaluate(expressions.savedDesignTransparencyValue);
      evaluate(restoreTransparency)();
      assert.equal(capture().designTransparencyValue, value ?? 50);
    }
  }
  context.initialViewState = saved;
  assert.equal(evaluate(expressions.viewPresets)[0].length, 1, 'Reopen starts from saved views, not an empty snapshot');
  evaluate(hydrate)();
  assert.equal(capture().viewPresets.length, 1);
  remove(saved.viewPresets[0].id);
  assert.equal(capture().viewPresets.length, 0, 'Immediate capture also preserves deletion');
  context.initialViewState = undefined;
  context.projectId = 16;
  evaluate(hydrate)();
  assert.equal(capture().viewPresets.length, 0, 'Next Project cannot inherit prior presets');
  if (name === 'ThreeDScene') {
    evaluate(restoreSettings)();
    assert.equal(Object.keys(capture().visualSettings).length, 0, 'A new Project cannot inherit architectural lighting.');
  }
  assert.deepEqual(Array.from(evaluate(inventory)()), ['designs', 'models']);
  assert.equal(evaluate(designVisibility), true);
  context.activeLayers.delete('designs');
  assert.equal(evaluate(designVisibility), false);
}
console.log('PASS: immediate named-view add/delete capture, saved-view hydration, Project isolation and Designs layer forwarding in both owners.');
