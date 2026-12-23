'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  exampleGrowthTiming,
  growthInputError,
  growthStage,
  growthStages,
  growthSimulations,
  runGrowthScenario,
  scenarioStages,
  type GrowthInputs,
  type PlantTiming,
  type GrowthPreview,
  type GrowthStage,
} from '@/libraries/services/threed/simulations/plant-growth';
import { DetailsCardSection } from './DetailsCardSection';



interface Props {
  markerId: string;
  projectId: string;
  plant?: PlantTiming;
  modelId: number | null;
  stage?: string;
  scenarioName?: string;
  onPreview: (preview: GrowthPreview | null) => void;
}

const fields = [
  ['germination', 'Germination day'],
  ['maturity', 'Maturity day'],
  ['harvest', 'Harvest day'],
  ['days', 'Run duration'],
  ['dryDays', 'Initial dry days'],
  ['otherStressDays', 'Other stress days'],
] as const;
const inputClass = 'mt-1 h-8 w-full min-w-0 rounded border bg-background px-2 text-xs';
type Run = ReturnType<typeof runGrowthScenario>;

export function PlantGrowthPreview({ markerId, projectId, modelId, plant, stage, scenarioName, onPreview }: Props) {
  const saved = growthStage(stage);
  const [transplanted, setTransplanted] = useState(false);
  const [manual, setManual] = useState<GrowthStage | null>(null);
  const [values, setValues] = useState(() => ({
    germination: String(plant?.daysToGermination ?? ''),
    maturity: String(plant?.daysToMaturity ?? ''),
    harvest: String(plant?.daysToHarvest ?? ''),
    days: String(plant?.daysToHarvest ?? plant?.daysToMaturity ?? 90),
    dryDays: '0',
    otherStressDays: '0',
    wateringDay: '',
  }));
  const [leafy, setLeafy] = useState(plant?.type === 'Herb');
  const [run, setRun] = useState<Run | null>(null);
  const [day, setElapsed] = useState(0);
  const [picked, setPicked] = useState(false);
  function setDay(value: number) {
    setPicked(false);
    setElapsed(value);
  }
  const [watered, setWatered] = useState(false);
  const [playing, setPlaying] = useState(false);
  const input: GrowthInputs = {
    start: manual ?? saved,
    transplanted,
    germination: Number(values.germination),
    maturity: Number(values.maturity),
    harvest: Number(values.harvest),
    days: Number(values.days),
    dryDays: Number(values.dryDays),
    otherStressDays: Number(values.otherStressDays),
    wateringDay: values.wateringDay ? Number(values.wateringDay) : null,
    leafy,
  };
  const error = growthInputError(input);
  const branch = watered && run?.watered ? run.watered : run?.baseline;
  const dayLimit = branch?.endDay ?? 0;
  const current = branch?.at(Math.min(day, dayLimit));
  function launch(single: boolean) {
    setRun(runGrowthScenario(input, {
      targetMarkerId: markerId,
      projectId,
      modelId,
    }, single));
    setDay(0);
    setPlaying(true);
  }
  const shown = current?.stage ?? manual;
  const frame = branch?.playback(day);
  const cue = picked ? 'harvest' : frame?.cue;
  useEffect(() => {
    onPreview(shown ? {
      markerId,
      projectId,
      modelId,
      stage: shown,
      cue,
    } : null);
    return () => onPreview(null);
  }, [markerId, projectId, modelId, shown, cue, onPreview]);
  useEffect(() => {
    if (!playing || !frame) return;
    if (day >= dayLimit) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setDay(frame.nextDay), frame.holdMs);
    return () => window.clearTimeout(timer);
  }, [day, playing, frame?.nextDay, frame?.holdMs, dayLimit]);

  function reset() {
    setPlaying(false);
    setRun(null);
    setManual(null);
    setTransplanted(false);
    setDay(0);
    setWatered(false);
  }

  return (
    <DetailsCardSection title="Plant Growth Scenario" className="order-1" defaultOpen>
      <div className="space-y-2 text-xs">
        <p>{scenarioName ? 'Farming Scenario · ' + scenarioName : plant?.commonName ?? 'Planting'} · Local preview only</p>
        <p>{modelId ? 'Model #' + modelId : 'Basic shape'} / {markerId}</p>
        <label className="block">Growth Stage
          <select className={inputClass} value={shown ?? saved} disabled={!!run}
            onChange={event => {
              setManual(growthStage(event.target.value));
              setTransplanted(false);
            }}>
            {growthStages.map(value => <option key={value} value={value}>{value}{value === saved ? ' (current)' : ''}</option>)}
          </select>
        </label>
        <p className="text-muted-foreground">Only this marker changes. Closing the card discards the preview and Results.</p>
        {!run && <>
          <label className="block">First Simulation
            <select className={inputClass} value={scenarioStages(input)[0]} onChange={event => {
              const name = event.target.value;
              setTransplanted(name === 'Plant');
              setManual(name === 'Seed' ? 'seed' : name === 'Growth' ? 'seedling' : 'vegetative');
            }}>
              {growthSimulations.map(name => <option key={name}>{name}</option>)}
            </select>
          </label>
          <p>Seed ends at germination. Growth reaches the vegetative stage. Planting simulates one transplant day in place. Plant continues through the remaining days.</p>
          <p>Enter days from sowing. The run starts at the first day of the selected stage. Intermediate stages use equal intervals. Dormancy stays paused.</p>
          <div className="grid grid-cols-2 gap-2">
            {fields.map(([field, label]) => (
              <label key={field}>{label}
                <input type="number" className={inputClass} min={field.endsWith('Days') ? 0 : 1} max={36500}
                  value={values[field]} onChange={event => setValues({ ...values, [field]: event.target.value })} />
              </label>
            ))}
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={leafy}
            onChange={event => setLeafy(event.target.checked)} />Leaf harvest without flowering or fruit</label>
          <label className="block">Compare watering on day (optional)
            <input type="number" min={1} max={input.days} value={values.wateringDay} className={inputClass}
              onChange={event => setValues({ ...values, wateringDay: event.target.value })} />
          </label>
          <p className="text-muted-foreground">Dry days pause growth until simulated watering or the end of the dry period. Other stress days follow it. Enter your estimate for light, temperature or soil stress. This is an illustrative timeline.</p>
          <Button size="sm" type="button" variant="outline" onClick={() => setValues({
            germination: String(exampleGrowthTiming.germination),
            maturity: String(exampleGrowthTiming.maturity),
            harvest: String(exampleGrowthTiming.harvest),
            days: String(exampleGrowthTiming.days),
            dryDays: String(exampleGrowthTiming.dryDays),
            otherStressDays: String(exampleGrowthTiming.otherStressDays),
            wateringDay: String(exampleGrowthTiming.wateringDay),
          })}>Use example timing</Button>
          {error && <p role="status">{error}</p>}
          <p className="font-semibold">Scenario sequence</p>
          <ol className="list-decimal pl-5">{scenarioStages(input).map(stage => (
            <li key={stage} className="capitalize">{stage} Simulation</li>
          ))}</ol>
          <p>Run the first Simulation alone, or continue through the sequence up to the duration limit.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={!!error} onClick={() => launch(true)}>Run Simulation</Button>
            <Button type="button" size="sm" disabled={!!error} onClick={() => launch(false)}>Run Scenario</Button>
          </div>
        </>}
        {run && branch && current && <>
          <p className="font-semibold">Results · Day {day} of {dayLimit} · {current.stage}</p>
          <p className="font-semibold">{frame?.name} Simulation
            {cue && ' / ' + ({ harvest: 'Harvest preview', sow: 'Sowing seed', water: 'Watering', transplant: 'Transplanting', 'water-transplant': 'Watering and transplanting' })[cue]}
          </p>
          <p>{current.transplant ? 'Simulated transplant' : current.condition} / {current.pausedDays} paused days so far</p>
          {branch.matureDay !== null && (
            <Button size="sm" type="button" variant="outline" onClick={() => {
              setPlaying(false);
              setDay(branch.matureDay!);
            }}>Show mature plant on day {branch.matureDay}</Button>
          )}
          {branch.readyDay !== null && (
            <Button size="sm" type="button" variant="outline" onClick={() => {
              setPlaying(false);
              setDay(branch.readyDay!);
            }}>Show harvest readiness on day {branch.readyDay}</Button>
          )}
          {!run.single && branch.matureDay === null && current.stage !== 'dormant' && (
            <p>This run ends before maturity. Increase the duration or reduce stress days.</p>
          )}
          {current.ready && current.stage === 'mature' && !run.snapshot.leafy && (
            <div>
              <Button size="sm" type="button" onClick={() => {
                setPlaying(false);
                setPicked(!picked);
              }}>{picked ? 'Restore ripe fruit' : 'Preview harvest'}</Button>
              <p>Hides fruit on supported Naturalistic Models. No harvest is saved.</p>
            </div>
          )}
          <p>{run.single ? 'Simulation' : 'Scenario'} Actions / preview only</p>
          <ol>{branch.simulations.map(simulation => (
            <li key={simulation.name}>
              {simulation.name} Simulation / days {simulation.startDay} to {simulation.outcome.day}
              {simulation.actions.map(action => (
                <button type="button" className="block text-left underline" key={action.action + action.day}
                  onClick={() => {
                    setPlaying(false);
                    setDay(action.day);
                  }}>
                  Day {action.day} / {action.action === 'previewStage' ? action.stage : action.action}
                  {action.modelId && ' / Model #' + action.modelId}
                </button>
              ))}
            </li>
          ))}</ol>
          <input aria-label="Simulated day" type="range" className="w-full" min={0} max={dayLimit} value={day}
            onChange={event => {
              setPlaying(false);
              setDay(Number(event.target.value));
            }} />
          <Button type="button" size="sm" variant="outline" onClick={() => {
            if (day === dayLimit) setDay(0);
            setPicked(false);
            setPlaying(!playing);
          }}>{playing ? 'Pause' : day === dayLimit ? 'Replay' : 'Play'}</Button>
          <p>{current.ready ? 'Projected harvest ready' : 'Not yet ready'} · No harvest or watering is recorded.</p>
          {[run.baseline, run.watered].map((result, index) => result && (
            <button type="button" key={index} aria-pressed={watered === !!index}
              className="block w-full rounded border p-2 text-left aria-pressed:border-emerald-500"
              onClick={() => {
                setDay(Math.min(day, result.endDay));
                setWatered(!!index);
              }}>
              {index ? 'Water on day ' + run.snapshot.wateringDay : 'Baseline'} · {result.paused} paused days
              <br />{result.readyDay === null ? 'No harvest within run' : 'Projected harvest on day ' + result.readyDay}
            </button>
          ))}
          <details><summary>Growth history</summary><ol>{branch.events.map(event => <li key={event.day}>
            <button type="button" className="py-1 text-left underline" onClick={() => {
              setPlaying(false);
              setDay(event.day);
            }}>Day {event.day} · {event.stage}{event.transplant ? ' / Transplant' : ''}{event.water ? ' · Water' : ''}{event.ready ? ' · Ready' : ''}</button>
          </li>)}</ol></details>
        </>}
        <Button size="sm" type="button" variant="outline" disabled={!run && !manual} onClick={reset}>
          {run ? (run.single ? 'End Simulation and discard' : 'End Scenario and discard') : 'Discard preview'}
        </Button>
      </div>
    </DetailsCardSection>
  );
}
