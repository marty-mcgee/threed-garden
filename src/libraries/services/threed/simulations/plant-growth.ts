import { scenarioGroups } from '../scenarios/scenario-input';
import { getThreeDActionTargetCapabilities } from '../orchestration/action-target-core';
import type { SimulationStep } from './simulation-input';
import type { threedModels, threedPlants } from '../../../schema/threed';

export type PlantTiming = Partial<Pick<typeof threedPlants.$inferSelect,
  'commonName' | 'type' | 'daysToGermination' | 'daysToMaturity' | 'daysToHarvest'>>;

export type GrowthTarget = Pick<SimulationStep, 'targetMarkerId'> & {
  projectId: string;
  modelId: typeof threedModels.$inferSelect.id | null;
};

/** Local growth runs use elapsed days. They never enter the saved Action or Result contracts. */
export const growthStages = [
  'seed',
  'seedling',
  'vegetative',
  'flowering',
  'fruiting',
  'mature',
  'dormant',
] as const;
export type GrowthStage = typeof growthStages[number];
export type GrowthPreview = {
  markerId: string;
  projectId: string;
  stage: GrowthStage;
  cue?: GrowthCue;
  modelId: number | null;
};
export function growthStage(value: unknown): GrowthStage {
  return growthStages.find(stage => stage === value) ?? 'seedling';
}

export const exampleGrowthTiming = {
  germination: 7,
  maturity: 75,
  harvest: 75,
  days: 100,
  dryDays: 18,
  otherStressDays: 0,
  wateringDay: 4,
} as const;

export type GrowthCue = 'harvest' | 'sow' | 'water' | 'transplant' | 'water-transplant';

export interface GrowthInputs {
  start: GrowthStage;
  transplanted?: boolean;
  germination: number;
  maturity: number;
  harvest: number;
  days: number;
  leafy: boolean;
  dryDays: number;
  wateringDay: number | null;
  otherStressDays: number;
}

export function growthInputError(input: GrowthInputs): string | null {
  const { germination, maturity, harvest, days, dryDays, otherStressDays, wateringDay } = input;
  if (![germination, maturity, harvest, days].every(value => Number.isSafeInteger(value) && value > 0 && value <= 36500)) {
    return 'Enter whole days from 1 to 36,500 for germination, maturity, harvest and duration.';
  }
  if (maturity - germination < (plannedStages(input).length - 2) || harvest < germination) {
    return 'Allow a day for each stage between germination and maturity. Harvest cannot precede germination.';
  }
  if (![dryDays, otherStressDays].every(value => Number.isSafeInteger(value) && value >= 0) || dryDays + otherStressDays > days) {
    return 'Stress days must be whole, nonnegative and fit within the run.';
  }
  if (wateringDay !== null && (!Number.isSafeInteger(wateringDay) || wateringDay < 1 || wateringDay > days)) {
    return 'Choose a watering day within the run.';
  }
  return null;
}

export interface GrowthEvent {
  day: number;
  stage: GrowthStage;
  ready: boolean;
  water: boolean;
  transplant: boolean;
  condition: 'dormant' | 'dry' | 'other stress' | 'growing';
  pausedDays: number;
}

/** Even intervals are an explicit planning assumption, not a crop-specific prediction. */
export function plannedStages({ start, leafy }: Pick<GrowthInputs, 'start' | 'leafy'>) {
  return growthStages.filter(stage => stage !== 'dormant' &&
    (!leafy || (stage !== 'flowering' && stage !== 'fruiting') || stage === start));
}

/** Biological age before transplant and stress pauses, shared with the catalog preview. */
export function growthMilestones(input: Pick<GrowthInputs, 'start' | 'leafy' | 'germination' | 'maturity'>) {
  const { germination, maturity } = input;
  const stages = plannedStages(input);
  return stages.map((stage, i) => ({
    stage,
    age: i === 0 ? 0 : germination + Math.floor((maturity - germination) * (i - 1) / (stages.length - 2)),
  }));
}

export const growthSimulations = [
  'Seed',
  'Growth',
  'Planting',
  'Plant',
] as const;
type Simulation = typeof growthSimulations[number];

export function scenarioStages(input: Pick<GrowthInputs, 'start' | 'transplanted'>) {
  if (input.start === 'seed') return growthSimulations.slice();
  if (input.start === 'seedling') return growthSimulations.slice(1);
  if (input.start === 'vegetative' && !input.transplanted) return growthSimulations.slice(2);
  return growthSimulations.slice(3);
}

function simulateGrowth(input: GrowthInputs, single: boolean, target: GrowthTarget) {
  const error = growthInputError(input);
  if (error) throw new Error(error);
  const { start, days, harvest, dryDays, wateringDay, otherStressDays } = input;
  const milestones = growthMilestones(input);
  const initial = milestones.find(item => item.stage === start)?.age ?? 0;
  const drought = wateringDay === null ? dryDays : Math.min(dryDays, wateringDay - 1);
  const dormant = start === 'dormant';
  let transplantDay: number | null = null;
  function sample(day: number): GrowthEvent {
    const pausedDays = dormant ? day : Math.min(day, drought) + Math.max(0, Math.min(day - dryDays, otherStressDays));
    const transplantPause = transplantDay !== null && day >= transplantDay &&
      transplantDay > drought && !(transplantDay > dryDays && transplantDay <= dryDays + otherStressDays) ? 1 : 0;
    const age = initial + day - pausedDays - transplantPause;
    return {
      day,
      stage: dormant ? 'dormant' : milestones.findLast(item => item.age <= age)!.stage,
      ready: !dormant && age >= harvest,
      water: day === wateringDay,
      condition: dormant ? 'dormant' : day > 0 && day <= drought ? 'dry'
        : day > dryDays && day <= dryDays + otherStressDays ? 'other stress' : 'growing',
      pausedDays: pausedDays + transplantPause,
      transplant: day === transplantDay,
    };
  }

  // Each Simulation consumes the previous one's outcome on the same Scenario clock.
  function runStageSimulation(name: Simulation, initial: GrowthEvent) {
    let outcome = initial;
    const changes: GrowthEvent[] = [];
    if (name === 'Planting') transplantDay = initial.day + 1;
    while (outcome.day < days) {
      const next = sample(outcome.day + 1);
      if (next.transplant || next.stage !== outcome.stage || next.ready !== outcome.ready || next.water ||
          next.condition !== outcome.condition || next.day === days) changes.push(next);
      outcome = next;
      if (name === 'Planting' || (name !== 'Plant' && next.stage !== initial.stage)) break;
    }
    // Target-only previews never fabricate a Character actor or dispatch world writes.
    const actions: (GrowthTarget & { action: SimulationStep['action'] | 'previewStage'; day: number; stage: GrowthStage })[] = [];
    function record(action: typeof actions[number]['action'], event: GrowthEvent) {
      if (action !== 'previewStage' && !getThreeDActionTargetCapabilities('plantings')?.moduleActions.some(value => value === action)) {
        throw new Error('Unsupported Planting Action.');
      }
      actions.push({
        ...target,
        action,
        day: event.day,
        stage: event.stage,
      });
    }
    record(name === 'Seed' ? 'digAndPlantSeeds' : 'previewStage', initial);
    for (const event of changes) {
      if (event.water) record('watering', event);
      if (event.transplant) record('plantAPlant', event);
      if (event.stage !== initial.stage && actions.at(-1)?.stage !== event.stage) record('previewStage', event);
    }
    return {
      actions,
      name,
      startDay: initial.day,
      outcome,
      changes,
    };
  }

  let cursor = sample(0);
  const events = [cursor];
  const simulations: ReturnType<typeof runStageSimulation>[] = [];
  for (const [name] of scenarioGroups(scenarioStages(input))) {
    if (cursor.day >= days) break;
    const result = runStageSimulation(name, cursor);
    simulations.push(result);
    events.push(...result.changes);
    cursor = result.outcome;
    if (single) break;
  }
  const endDay = cursor.day;
  // Advance large time spans without skipping short Simulations or coincident Actions.
  function playback(day: number) {
    const simulation = simulations.find(item => item.outcome.day >= day && item.startDay <= day)!;
    const actions = simulation.actions.filter(action => action.day === day);
    const water = actions.some(action => action.action === 'watering');
    const transplant = actions.some(action => action.action === 'plantAPlant');
    const cue: GrowthCue | undefined = transplant ? (water ? 'water-transplant' : 'transplant')
      : water ? 'water' : actions.some(action => action.action === 'digAndPlantSeeds') ? 'sow' : undefined;
    const nextEvent = events.find(event => event.day > day);
    return {
      name: simulation.name,
      cue,
      nextDay: Math.min(day + Math.ceil(endDay / 100), nextEvent?.day ?? endDay),
      holdMs: cue ? 1200 : actions.length || day === simulation.outcome.day ? 700 : 160,
    };
  }
  return {
    at(day: number) {
      if (!Number.isInteger(day) || day < 0 || day > endDay) throw new Error('Day outside the simulation.');
      return sample(day);
    },
    playback,
    events,
    simulations,
    endDay,
    paused: cursor.pausedDays,
    matureDay: events.find(event => event.stage === 'mature')?.day ?? null,
    readyDay: events.find(event => event.ready)?.day ?? null,
  };
}

export function runGrowthScenario(inputs: GrowthInputs, target: GrowthTarget, single = false) {
  if (!target.targetMarkerId.trim() || !target.projectId.trim()) throw new Error('Choose a Project Planting.');
  const binding = Object.freeze({ ...target });
  const snapshot = Object.freeze({ ...inputs });
  return {
    snapshot,
    binding,
    single,
    baseline: simulateGrowth({
      ...snapshot,
      wateringDay: null,
    }, single, binding),
    watered: snapshot.wateringDay === null ? null : simulateGrowth(snapshot, single, binding),
  };
}
