// Offline render and boundary checks. No browser, database, file downloads or Scene.
const assert = require('node:assert/strict');
require('tsx/cjs');
const React = require('react');
globalThis.React = React;
const { renderToStaticMarkup } = require('react-dom/server');
const { PlantSummary } = require('../../components/threed/plants/PlantSummary');
const { PlantingBedField, PlantSpacingField } = require('../../components/threed/plants/PlantingFields');
const { PlantingInstanceEditor } = require('../../components/map/details/PlantingInstanceEditor');
const { ThreeDPlantingPlacementPanel } = require('../../components/map/panels/ThreeDPlantingPlacementPanel');
const { plantFormData, plantFormPreview } = require('../../components/admin/threed/plants/plant-form');
const { readPlantingOptions } = require('../services/threed/plantings/plant-options');
const { growthMilestones } = require('../services/threed/simulations/plant-growth');

const plant = {
  id: 8,
  commonName: 'Tomato',
  scientificName: 'Solanum lycopersicum',
  variety: 'Roma',
  family: 'Solanaceae',
  type: 'Vegetable',
  modelId: 27,
  model: {
    id: 27,
    modelName: 'Tomato · Naturalistic',
    thumbnailUrl: '/tomato.png',
    isActive: true,
    metadata: { internal: true },
  },
  daysToGermination: 7,
  daysToMaturity: 75,
  daysToHarvest: 80,
  spacingInches: 18,
  rowSpacingInches: 30,
  plantingDepthInches: '0.5',
  harvestInstructions: 'Pick ripe fruit',
};
const planting = {
  growthStage: 'mature',
  plantedDate: '2026-03-03',
  expectedHarvestDate: '2026-05-22',
  actualHarvestDate: '2026-05-24',
  bedName: 'South',
  positionX: 0,
  positionY: 1,
  positionZ: -4,
};
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));

async function test() {
  const original = globalThis.fetch;
  let option;
  try {
    globalThis.fetch = async (url, init) => {
      assert.match(url, /^\/api\/threed\/plants\?isActive=true/);
      assert.equal(init.method, undefined);
      return Response.json({
        success: true,
        data: [plant],
        pagination: { total: 1 },
      });
    };
    [option] = await readPlantingOptions(new AbortController().signal, plant.modelId);
    assert.equal(option.model.metadata, undefined);
    assert.equal(option.model.thumbnailUrl, '/tomato.png');
  } finally {
    globalThis.fetch = original;
  }

  const summary = render(PlantSummary, { plant: option, planting });
  for (const text of [
    'Solanum lycopersicum',
    'Roma',
    'Solanaceae',
    'Tomato · Naturalistic',
    '/tomato.png',
    '18 in between plants',
    '30 in between rows',
    '0.5 in deep',
    'Bed · South',
    'XYZ · 0, 1, -4',
    'Preview day 75 · mature',
    'Maturity · day 75',
    '2026-05-22',
    '2026-05-24',
    'Pick ripe fruit',
  ]) assert.ok(summary.includes(text), text);

  const override = render(PlantSummary, {
    plant,
    planting: {
      customModelId: 32,
      model: { id: 32, imageTopViewUrl: '/custom.png' },
    },
  });
  assert.match(override, /Custom Model #32/);
  assert.match(override, /\/custom.png/);
  assert.doesNotMatch(override, /\/tomato.png/);
  const missing = render(PlantSummary, { plant, planting: { customModelId: 35 } });
  assert.match(missing, /Preview unavailable/);
  assert.doesNotMatch(missing, /\/tomato.png/);
  assert.doesNotMatch(render(PlantSummary, { plant: { commonName: 'Unknown' } }), /type="range"|NaN/);
  assert.doesNotMatch(render(PlantSummary, { plant, planting: { growthStage: 'dormant' } }), /type="range"/);
  assert.deepEqual(growthMilestones({
    start: 'seed',
    germination: 7,
    maturity: 75,
    leafy: true,
  }).map(step => step.stage), ['seed', 'seedling', 'vegetative', 'mature']);

  const draft = plantFormData(plant);
  draft.rawData = '{';
  draft.daysToMaturity = '90';
  const preview = plantFormPreview(draft, plant.model);
  assert.match(render(PlantSummary, { plant: preview }), /Maturity · day 90/);
  assert.equal(plant.daysToMaturity, 75);
  assert.equal(draft.rawData, '{');

  const beds = [{ id: 2, name: 'South' }];
  const panel = {
    isOpen: true,
    projectModules: [],
    selectedModuleId: 5,
    plants: [option],
    beds,
    draft: {
      plantId: '8',
      bedId: '2',
      quantity: '4',
      spacingInches: '',
      modelScale: '1',
    },
  };
  const placement = render(ThreeDPlantingPlacementPanel, panel);
  assert.match(placement, /aria-label="Plant summary"/);
  assert.match(placement, /Plant Growth Scenario/);
  assert.match(placement, /Use 18 in/);
  assert.match(placement, /Each plant gets its own Planting/);
  assert.match(placement, /12 in spacing by default/);
  assert.match(placement, /value="2" selected="">South/);
  const busy = render(ThreeDPlantingPlacementPanel, { ...panel, placing: true });
  assert.match(busy, /<button[^>]*disabled=""[^>]*>Use 18 in/);
  assert.doesNotMatch(render(ThreeDPlantingPlacementPanel, { ...panel, loadFailed: true }), /aria-label="Plant summary"/);

  let field;
  const spacing = PlantSpacingField({
    value: '',
    recommended: 18,
    disabled: false,
    onChange: value => { field = value; },
  });
  assert.equal(field, undefined);
  spacing.props.children[1].props.onClick();
  assert.equal(field, '18');
  const bed = PlantingBedField({
    beds,
    value: '2',
    disabled: false,
    onChange: value => { field = value; },
  });
  bed.props.children[1].props.onChange({ target: { value: '' } });
  assert.equal(field, '');

  const instance = render(PlantingInstanceEditor, {
    markerId: 51,
    initialModelScale: 1,
    initialPosition: { x: 0, y: 1, z: -4 },
    initialBedId: 91,
    beds,
  });
  assert.match(instance, /Unavailable Bed #91/);
  assert.match(instance, /Save Planting/);
  assert.doesNotMatch(instance, /Quantity|Spacing/);
  console.log('PASS shared Plant profiles, Model previews, growth stages, dates, Bed and spacing selection, separate Scene placement and instance controls.');
}
test().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
