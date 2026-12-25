import type { ReactNode } from 'react';
import {
  simulationActionLabel,
  type SimulationDefinition,
  type SimulationStep,
} from '@/libraries/services/threed/simulations/simulation-input';
import type { SimulationResultReport } from '@/libraries/services/threed/simulations/simulation-result-input';
import type { SimulationRunState, SoccerSimulation } from '@/libraries/services/threed/simulations/soccer-simulation-runner';
import type { SimulationSensorObservation } from '@/libraries/services/threed/simulations/soccer-simulation-scene';

type ActionProps = {
  steps: SimulationDefinition['steps'];
  currentIndex?: number;
  renderPreview?: (step: SimulationStep, index: number, label: string) => ReactNode;
  renderContext?: (step: SimulationStep) => ReactNode;
  history?: boolean;
  run?: SimulationRunState | SimulationResultReport | null;
};

/** The Admin clip preview supplies its own controls. Run outcomes always use the saved Action ID. */
export function ActionSequence({ steps, currentIndex, renderPreview, renderContext, history, run }: ActionProps) {
  return (
    <ol aria-label="Ordered Simulation Actions"
      className={renderPreview ? 'flex max-h-44 gap-2 overflow-auto pb-1' : 'space-y-1 text-xs'}>
      {steps.map((step, index) => {
        const label = simulationActionLabel(step.action);
        const current = index === currentIndex;
        if (renderPreview) return (
          <li key={step.id} aria-current={current ? 'step' : undefined} className="min-w-44 flex-1">
            {renderPreview(step, index, label)}
          </li>
        );
        const outcome = run?.outcomes.find(item => item.stepId === step.id);
        const pending = current ? 'Running' : run?.phase === 'running' ? 'Queued'
          : run ? 'No outcome reported' : history ? 'Awaiting report' : null;
        return (
          <li key={step.id} aria-current={current ? 'step' : undefined}
            className="min-w-0 space-y-1 rounded-md border px-2 py-1.5 [overflow-wrap:anywhere] aria-[current=step]:border-cyan-500">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2">
              <span className="font-medium">{index + 1}. {label}{renderContext?.(step)}</span>
              {outcome ? <span className={outcome.status === 'completed' ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}>
                {outcome.status} ({((outcome.endedAt - outcome.startedAt) / 1000).toFixed(2)}s)
              </span> : pending && <span className="text-muted-foreground">{pending}</span>}
            </div>
            <div className="flex flex-wrap gap-x-3 text-muted-foreground">
              {history && <>
                <span>Character marker {step.actorMarkerId}</span>
                <span>Target marker {step.targetMarkerId}</span>
              </>}
              <span>Timeout {step.timeoutMs / 1000}s · {step.onFailure} on failure</span>
            </div>
            {outcome?.reason && <p>{outcome.reason}</p>}
            {outcome?.closestGap !== undefined && <p>Closest foot-to-ball gap {outcome.closestGap.toFixed(3)} Scene units</p>}
          </li>
        );
      })}
    </ol>
  );
}

function SensorObservations({ sources, readings, pending, history }: {
  sources: SimulationDefinition['observations'];
  readings: SimulationSensorObservation[];
  pending: boolean;
  history: boolean;
}) {
  if (!sources.length) return <p className="text-muted-foreground">No observations were configured.</p>;
  return (
    <div className="space-y-2 text-xs [overflow-wrap:anywhere]">
      <p className="text-muted-foreground">Browser readings during the run use shared counters. A completed kick and Sensor counts cannot certify a goal or prove causation.</p>
      <ul className="space-y-1">
        {sources.map((source, index) => {
          const group = readings.find(item => item.groupId === source.sensorGroupId);
          return (
            <li key={source.id} className="space-y-1 rounded-md border p-2">
              <p className="font-medium">{group?.name ?? (history ? source.sensorGroupId : `Sensor group ${index + 1}`)}</p>
              <p className="text-muted-foreground">{source.sensors ? `${source.sensors.length} selected Sensors` : 'All Sensors in group'}</p>
              {group ? <>
                <p className="tabular-nums">Baseline {group.baseline} · Final {group.final} · Change {group.delta} · {group.events} events</p>
                {group.countersReset && <p>Counter reset observed.</p>}
                {group.truncated && <p>Event report limit reached.</p>}
                <ul>{group.sensors.map(sensor => (
                  <li key={`${sensor.ownerMarkerId}:${sensor.id}`}>
                    {sensor.name} ({sensor.behavior}) · {sensor.baseline} to {sensor.final}
                    {history && <span className="text-muted-foreground"> / Owner #{sensor.ownerMarkerId}, Sensor {sensor.id}</span>}
                  </li>
                ))}</ul>
              </> : <p>{pending ? 'Awaiting final readings.' : 'No observation reported.'}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type Props = {
  source: 'history';
  definition: SimulationDefinition;
  report: SimulationResultReport | null;
} | {
  source: 'scene';
  simulation: Pick<SoccerSimulation, 'id' | 'revision' | 'definition'>;
  state: SimulationRunState | null;
  observations: SimulationSensorObservation[];
  renderContext?: ActionProps['renderContext'];
  statusInLauncher?: boolean;
};

/** Presentation only. Callers own execution, capture, history access, links and retries. */
export function SimulationResults(props: Props) {
  const history = props.source === 'history';
  const definition = history ? props.definition : props.simulation.definition;
  const run = history ? props.report
    : props.state?.simulationId === props.simulation.id && props.state.revision === props.simulation.revision ? props.state : null;
  const running = run?.phase === 'running';
  const currentIndex = running ? run.stepIndex : undefined;
  const observations = history ? props.report?.observations : run && !running ? props.observations : undefined;
  const sensors = <SensorObservations sources={definition.observations} readings={observations ?? []}
    pending={!run || running} history={history} />;
  return (
    <div className="min-w-0 space-y-2 text-left text-xs">
      <div className="space-y-1" role="status">
        {history && !run && <p className="text-amber-700 dark:text-amber-300">
          Awaiting final report. The browser session may have ended. This is not a live activity indicator.
        </p>}
        {run && <>
          {(history || !props.statusInLauncher) && <>
            <p className="font-medium">{currentIndex !== undefined ? `Running Action ${currentIndex + 1}` : `Simulation ${run.phase}`}</p>
            {run.reason && <p>{run.reason}</p>}
          </>}
          {!!definition.steps.length && <div className="flex items-center gap-2">
            <progress aria-label="Action outcomes received" value={run.outcomes.length} max={definition.steps.length}
              className="h-1.5 min-w-0 flex-1 accent-cyan-500" />
            <span className="tabular-nums">{run.outcomes.length} of {definition.steps.length} outcomes</span>
          </div>}
        </>}
      </div>
      {history && <h2 className="font-semibold">Captured Actions and outcomes</h2>}
      <ActionSequence steps={definition.steps} currentIndex={currentIndex} run={run} history={history}
        renderContext={history ? undefined : props.renderContext} />
      {history ? <>
        <h2 className="font-semibold">Sensor observations</h2>
        {sensors}
      </> : !!run && !!definition.observations.length && <details>
        <summary className="cursor-pointer py-1">Sensor observations during run</summary>
        {sensors}
      </details>}
    </div>
  );
}
