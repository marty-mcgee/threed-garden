import assert from 'node:assert/strict';
import { exampleGrowthTiming, runGrowthScenario, type GrowthInputs } from '../services/threed/simulations/plant-growth';
import { readPlantingOptions } from '../services/threed/plantings/plant-options';

const input: GrowthInputs = {
  start: 'seed',
  germination: 7,
  maturity: 75,
  harvest: 75,
  days: 90,
  leafy: false,
  dryDays: 18,
  otherStressDays: 0,
  wateringDay: 4,
};
const target = {
  projectId: '20',
  targetMarkerId: 'plantings-1',
  modelId: 2290,
};
const example = runGrowthScenario({
  ...input,
  ...exampleGrowthTiming,
}, target);
assert.equal(example.baseline.matureDay, 94);
assert.equal(example.baseline.readyDay, 94);
assert.equal(example.watered?.matureDay, 79);
assert.equal(example.baseline.at(100).stage, 'mature');
assert.equal(example.baseline.at(100).ready, true);
const run = runGrowthScenario(input, target);
assert.deepEqual(run.baseline.simulations.map(item => item.name), ['Seed', 'Growth', 'Planting', 'Plant']);
assert.equal(run.baseline.readyDay, null);
assert.equal(run.watered?.readyDay, 79);
assert.equal(run.watered?.at(10).stage, 'seedling');
assert.equal(run.watered?.at(28).transplant, true);
assert.equal(run.watered?.at(28).stage, 'vegetative');
assert.equal(run.watered?.at(28).pausedDays, 4);
assert.throws(() => run.baseline.at(91));
assert.deepEqual(runGrowthScenario(input, target).watered?.events, run.watered?.events);
const other = runGrowthScenario(input, {
  ...target,
  targetMarkerId: 'plantings-2',
});
assert(other.watered?.simulations.flatMap(item => item.actions).every(action => action.targetMarkerId === 'plantings-2'));
const actions = run.watered!.simulations.flatMap(item => item.actions);
assert(actions.every(action => action.targetMarkerId === 'plantings-1' && action.modelId === 2290));
assert(actions.some(action => action.action === 'plantAPlant' && action.day === 28));
assert(actions.some(action => action.action === 'watering' && action.day === 4));
for (const start of ['seed', 'seedling', 'vegetative', 'mature', 'dormant'] as const) {
  const stage = runGrowthScenario({
    ...input,
    start,
  }, target, true).baseline;
  assert.equal(stage.simulations.length, 1);
  if (start === 'vegetative') assert.equal(stage.endDay, 1);
  if (start === 'dormant') assert.equal(stage.readyDay, null);
}
assert.throws(() => runGrowthScenario({
  ...input,
  days: 0,
}, target));
assert(!runGrowthScenario({
  ...input,
  leafy: true,
}, target).watered!.events.some(event => event.stage === 'flowering'));

const long = runGrowthScenario({
  ...input,
  dryDays: 0,
  wateringDay: 25,
  days: 36500,
}, target).watered!;
const visited = new Set<number>();
for (let day = 0; day < long.endDay; day = long.playback(day).nextDay) {
  assert(!visited.has(day));
  visited.add(day);
}
assert(long.events.every(event => event.day === long.endDay || visited.has(event.day)));
assert.equal(long.playback(0).cue, 'sow');
assert.equal(long.playback(25).name, 'Planting');
assert.equal(long.playback(25).cue, 'water-transplant');
assert.equal(run.watered?.playback(4).cue, 'water');
assert.equal(run.baseline.playback(4).cue, undefined);
assert.equal(run.watered?.playback(28).cue, 'transplant');
assert.equal(long.playback(36500).name, 'Plant');
const original = globalThis.fetch;
try {
  globalThis.fetch = async url => {
    const offset = Number(new URL(String(url), 'https://example.invalid').searchParams.get('offset'));
    return Response.json({
      success: true,
      pagination: { total: 3 },
      data: [{
        id: offset + 1,
        commonName: 'Tomato',
        modelId: 2290,
        model: {
          id: 2290,
          isActive: offset !== 1,
        },
      }],
    });
  };
  const signal = new AbortController().signal;
  assert.deepEqual((await readPlantingOptions(signal, 2290)).map(item => item.id), [1, 3]);
  assert.deepEqual(await readPlantingOptions(signal, 2291), []);
} finally {
  globalThis.fetch = original;
}
console.log('Plant Growth Scenario and Model assignment checks passed.');
