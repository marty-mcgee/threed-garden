// Render the production components against the same in-memory definition and outcomes.
const assert = require('node:assert/strict');
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
require('tsx/cjs');
const { SimulationResults, ActionSequence } = require('../../components/threed/simulations/SimulationResults.tsx');
const { ScenarioStep } = require('../../components/threed/simulations/ScenarioStep.tsx');
const { GrowthTimeline, GrowthTimelinePreview } = require('../../components/threed/simulations/GrowthTimeline.tsx');
const { runGrowthScenario, exampleGrowthTiming } = require('../services/threed/simulations/plant-growth.ts');
const render = (component, props) => renderToStaticMarkup(createElement(component, props));

const step = {
  actorMarkerId: 'character-7',
  targetMarkerId: 'ball-9',
  timeoutMs: 30000,
  onFailure: 'stop',
};
const definition = {
  version: 1,
  steps: [
    {
      ...step,
      id: 'run',
      action: 'runToTarget',
    },
    {
      ...step,
      id: 'kick',
      action: 'kickBall',
    },
  ],
  observations: [{
    id: 'goals',
    kind: 'sensor-group',
    sensorGroupId: 'north',
  }],
};
const observations = [{
  groupId: 'north',
  name: 'North goal',
  baseline: 3,
  final: 1,
  delta: -2,
  events: 4,
  countersReset: true,
  truncated: true,
  sensors: [{
    id: 'near',
    ownerMarkerId: 101,
    name: 'Near post',
    behavior: 'counter',
    baseline: 3,
    final: 1,
  }],
}];
const state = {
  simulationId: 17,
  revision: 3,
  phase: 'failed',
  outcomes: [{
    stepId: 'kick',
    action: 'kickBall',
    startedAt: 1000,
    endedAt: 1500,
    status: 'failed',
    closestGap: 0,
    reason: 'Contact missed',
  }],
};
const scene = {
  source: 'scene',
  simulation: {
    id: 17,
    revision: 3,
    definition,
  },
  observations,
  state,
};
const history = {
  source: 'history',
  definition,
  report: {
    ...state,
    observations,
  },
};
const dashboard = render(SimulationResults, scene);
const admin = render(SimulationResults, history);
for (const html of [dashboard, admin]) {
  assert.match(html, /1 of 2 outcomes/);
  assert.match(html, /Run to target.*No outcome reported.*Kick ball.*failed \(0\.50s\).*Contact missed/);
  assert.match(html, /Closest foot-to-ball gap 0\.000/);
  assert.match(html, /North goal.*Change -2.*4 events.*Counter reset observed.*Event report limit reached.*Near post/);
  assert.match(html, /cannot certify a goal/);
  assert.doesNotMatch(html, /<button|<input|<a /);
}
assert.match(admin, /Character marker character-7.*Target marker ball-9.*Owner #101/);
assert.doesNotMatch(dashboard, /character-7|Owner #101/);
const awaiting = render(SimulationResults, {
  ...history,
  report: null,
});
assert.match(awaiting, /Awaiting final report.*Awaiting report.*Awaiting final readings/);
assert.doesNotMatch(awaiting, /Running|aria-current|<progress/);
const running = render(SimulationResults, {
  ...scene,
  state: {
    ...state,
    phase: 'running',
    stepIndex: 0,
    outcomes: [],
  },
});
assert.match(running, /Running Action 1.*aria-current="step".*Run to target.*Kick ball.*Queued/);
assert.doesNotMatch(running, /Near post|Contact missed/);
for (const stale of [{ revision: 4 }, { simulationId: 18 }]) {
  assert.doesNotMatch(render(SimulationResults, {
    ...scene,
    state: {
      ...state,
      ...stale,
    },
  }), /Near post|Contact missed|<progress/);
}
assert.match(render(ActionSequence, {
  steps: definition.steps,
  currentIndex: 1,
  renderPreview: (_, index, label) => `Preview ${index + 1} · ${label}`,
}), /Preview 1 · Run to target.*aria-current="step".*Preview 2 · Kick ball/);

const member = {
  name: 'Run and Kick',
  index: 1,
  count: 2,
  parallel: true,
};
const readOnly = render(ScenarioStep, member);
assert.match(readOnly, /Runs with previous Simulation/);
assert.doesNotMatch(readOnly, /<button|<input/);
assert.match(render(ScenarioStep, {
  ...member,
  controls: {
    onGroup() {},
    onMove() {},
    onRemove() {},
  },
}), /Move step 2 up.*Remove step 2.*checked.*Run with previous Simulation/);

const plan = render(GrowthTimelinePreview, {
  plant: {
    daysToGermination: 7,
    daysToMaturity: 75,
    daysToHarvest: null,
  },
  stage: 'vegetative',
});
assert.match(plan, /Seed Simulation.*Growth Simulation.*aria-current="step".*Planting Simulation.*Start here.*Plant Simulation.*Days from sowing.*Unspecified/);
assert.doesNotMatch(plan, /<button|<input/);
assert.doesNotMatch(render(GrowthTimeline, {
  plan: {
    start: 'vegetative',
    transplanted: true,
  },
}), /Planting Simulation|Growth Simulation|Seed Simulation/);
const scenario = runGrowthScenario({
  ...exampleGrowthTiming,
  start: 'seed',
  leafy: false,
}, {
  targetMarkerId: 'planting-2',
  projectId: '20',
  modelId: 2290,
});
for (const branch of [scenario.baseline, scenario.watered]) {
  const day = branch.matureDay;
  const html = render(GrowthTimeline, {
    branch,
    day,
    onSeek: () => assert.fail('Rendering must never seek or execute a run'),
  });
  assert(html.includes(`Day ${day} / mature / Model #2290`));
  assert.match(html, /plantAPlant.*aria-current="step".*Plant Simulation.*Current/);
}
console.log('PASS shared Simulation Actions, live and historical Results, Sensor readings, Scenario controls and local Plant Growth timelines (offline React rendering).');
