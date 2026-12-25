import type { ReactNode } from 'react';
import {
  growthSimulations,
  growthStages,
  scenarioStages,
  type GrowthInputs,
  type PlantTiming,
  type runGrowthScenario,
} from '@/libraries/services/threed/simulations/plant-growth';

type TimelineProps = {
  plan: Pick<GrowthInputs, 'start' | 'transplanted'>;
  branch?: never;
} | {
  plan?: never;
  branch: ReturnType<typeof runGrowthScenario>['baseline'];
  day: number;
  onSeek: (day: number) => void;
} | {
  plan?: never;
  branch?: never;
  stage?: string | null;
};

const descriptions = {
  Seed: 'Sow through germination',
  Growth: 'Seedling to vegetative growth',
  Planting: 'Simulated transplant in place for one day',
  Plant: 'Continue toward maturity and harvest',
};

/** A plan is not a run. Only an actual local playback branch has elapsed days and seek controls. */
export function GrowthTimeline(props: TimelineProps) {
  const stage = 'stage' in props ? growthStages.find(value => value === props.stage) : undefined;
  const names = props.branch ? props.branch.simulations.map(item => item.name)
    : props.plan ? scenarioStages(props.plan) : growthSimulations;
  const current = props.branch ? props.branch.playback(props.day).name
    : stage ? scenarioStages({ start: stage })[0] : undefined;
  return (
    <ol aria-label="Plant Growth Scenario timeline" className="space-y-1 text-xs">
      {names.map((name, index) => {
        const simulation = props.branch?.simulations[index];
        return (
          <li key={name} aria-current={current === name ? 'step' : undefined}
            className="border-l-2 border-border pl-2 aria-[current=step]:border-emerald-500">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-medium">{name} Simulation</span>
              {current === name && <span className="text-emerald-700 dark:text-emerald-300">
                {simulation ? 'Current' : 'Start here'}
              </span>}
              {simulation && <span className="tabular-nums">Days {simulation.startDay} to {simulation.outcome.day}</span>}
            </div>
            {props.branch && simulation ? simulation.actions.map(action => (
              <button type="button" className="block py-1 text-left underline underline-offset-2"
                key={action.action + action.day} onClick={() => props.onSeek(action.day)}>
                Day {action.day} / {action.action === 'previewStage' ? action.stage : action.action}
                {action.modelId && ' / Model #' + action.modelId}
              </button>
            )) : <p className="text-muted-foreground">{name === 'Plant' && (stage ?? props.plan?.start) === 'dormant'
              ? 'Growth pauses during dormancy' : descriptions[name]}</p>}
          </li>
        );
      })}
    </ol>
  );
}

/** Catalog values are measured from sowing. Do not infer missing dates or create a simulated marker. */
export function GrowthTimelinePreview({ plant, stage, children }: {
  plant: Pick<PlantTiming, 'daysToGermination' | 'daysToMaturity' | 'daysToHarvest'>;
  stage?: string | null;
  children?: ReactNode;
}) {
  return (
    <details className="min-w-0 text-xs">
      <summary className="cursor-pointer py-1 font-medium">Plant Growth Scenario</summary>
      {children}
      <GrowthTimeline stage={stage} />
      <p className="mt-2 text-muted-foreground">Days from sowing</p>
      <dl className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
        <div><dt>Germination</dt><dd>{plant.daysToGermination ?? 'Unspecified'}</dd></div>
        <div><dt>Maturity</dt><dd>{plant.daysToMaturity ?? 'Unspecified'}</dd></div>
        <div><dt>Harvest</dt><dd>{plant.daysToHarvest ?? 'Unspecified'}</dd></div>
      </dl>
    </details>
  );
}
