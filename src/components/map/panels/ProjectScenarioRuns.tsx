'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { useScenarioRunSlot } from './ScenarioRunSlot';
import { isSoccerKickHandoff, soccerKickHandoffLabels, scenarioTargetHandoffHelp, type SoccerKickHandoff } from '@/libraries/services/threed/physics/soccer-kick-handoff';
import { scenarioGroups } from '@/libraries/services/threed/scenarios/scenario-input';
import { Button } from '@/components/ui/button';
import type { SimulationRunState } from '@/libraries/services/threed/simulations/soccer-simulation-runner';
import { simulationResultJournal } from '@/libraries/services/threed/simulations/simulation-result-journal';

type SequenceMember = {
  scenarioResultRunId?: string;
  threedId?: number;
  id: number;
  name: string | null;
  targetName: string | null;
  targetMarkerId: string | null;
};
type Sequence = { id: number | null; name: string; kickHandoff?: SoccerKickHandoff; simulationIds: number[]; parallelWithPrevious?: number[]; members: SequenceMember[] };
export type TargetContactSequence = (groups: readonly SequenceMember[][], signal: AbortSignal, onStart: (groupIndex: number) => void) => Promise<Promise<ScenarioMemberResult>[] | null>;
export type ScenarioMemberResult = { name: string; state: SimulationRunState };
type Result = ScenarioMemberResult & { index: number; resultId?: number; saveStatus?: 'Saving Result…' | 'Result not saved' | 'Save unconfirmed' };
type Props = {
  projectId: number;
  disabled: boolean;
  disabledReason?: string | null;
  saveResults: boolean;
  refresh: number;
  visible: boolean;
  controller: React.RefObject<AbortController | null>;
  onActiveChange: (active: boolean) => void;
  onStop: () => void;
  prepareGroup?: (ids: readonly number[], signal: AbortSignal) => void;
  runGroup?: (members: readonly SequenceMember[], signal: AbortSignal, kickHandoff?: SoccerKickHandoff) => Promise<ScenarioMemberResult>[];
  runContactSequence?: TargetContactSequence;
  runSimulation: (id: number, signal: AbortSignal, targetMarkerId: string | null, scenarioResultRunId?: string, kickHandoff?: SoccerKickHandoff) => Promise<ScenarioMemberResult>;
};

async function recordRun(method: 'POST' | 'PATCH', payload: Record<string, unknown>) {
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch('/api/project/scenario-runs', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
        signal: AbortSignal.timeout(10000),
      });
    } catch (error) {
      if (attempt === 0) continue;
      throw error;
    }
    if (response.status >= 500 && attempt === 0) continue;
    const body = await response.json();
    if (!response.ok) throw Error(body.error || 'Could not record Scenario run.');
    return body;
  }
}

async function readSequences(projectId: number, signal: AbortSignal): Promise<Sequence[]> {
  const response = await fetch(`/api/project/simulation-sequences?projectId=${projectId}`, { signal, cache: 'no-store' });
  const body = await response.json();
  if (!response.ok || !body.success || !Array.isArray(body.data)) throw Error(body.error || 'Could not load Scenarios.');
  return body.data;
}

async function readDraftChoices(projectId: number, signal: AbortSignal): Promise<SequenceMember[]> {
  const choices: SequenceMember[] = [];
  let offset = 0;
  do {
    const response = await fetch(`/api/project/simulations?projectId=${projectId}&includeTargets=1&offset=${offset}`, { signal, cache: 'no-store' });
    const body = await response.json();
    if (!response.ok || !body.success || !Array.isArray(body.data)) throw Error(body.error || 'Could not load runnable Simulations.');
    choices.push(...body.data);
    offset += body.data.length;
    if (!body.data.length || offset >= body.pagination.total) break;
  } while (!signal.aborted);
  return choices;
}

function draftSequence(ids: number[], choices: SequenceMember[]): Sequence {
  const byId = new Map(choices.map(choice => [choice.id, choice]));
  return {
    id: null,
    name: 'Unsaved Scenario',
    simulationIds: ids,
    members: ids.map(id => byId.get(id) ?? { id, name: null, targetMarkerId: null, targetName: null }),
  };
}

function sameMembers(first: Sequence, second: Sequence) {
  return first.kickHandoff === second.kickHandoff
    && JSON.stringify(first.parallelWithPrevious ?? []) === JSON.stringify(second.parallelWithPrevious ?? [])
    && first.members.length === second.members.length && first.members.every((member, index) => {
    const other = second.members[index];
    return member.id === other.id && member.targetMarkerId === other.targetMarkerId;
  });
}

function unavailableReason(sequence: Sequence) {
  for (const member of sequence.members) {
    if (!member.name) return `Simulation #${member.id} is unavailable. Update the sequence to run it.`;
    if (!member.targetMarkerId || !member.targetName) return `${member.name} needs an available target before the Scenario can run.`;
  }
  if (scenarioGroups(sequence.simulationIds, sequence.parallelWithPrevious).some(group => group.length > 6 || new Set(group).size !== group.length)) {
    return 'Use up to six different Simulations in each simultaneous group.';
  }
  return sequence.members.length ? null : sequence.id === null ? 'Add a Simulation to run this Scenario.' : 'This Scenario has no saved Simulations.';
}

// Wait for the actual database acknowledgement before advancing past an owner run.
function savedResult(run: SimulationRunState, signal: AbortSignal): Promise<number> {
  return new Promise((resolve, reject) => {
    const check = () => {
      const entry = simulationResultJournal.list().find(item => item.start.runId === run.runId);
      if (signal.aborted || !entry || entry.status === 'error') {
        cleanup();
        reject(Error(signal.aborted ? 'Scenario stopped.' : entry?.error || 'Simulation Result unavailable.'));
      } else if (entry.status === 'saved' && entry.resultId) {
        cleanup();
        resolve(entry.resultId);
      }
    };
    const unsubscribe = simulationResultJournal.subscribe(check);
    const cleanup = () => { unsubscribe(); signal.removeEventListener('abort', check); };
    signal.addEventListener('abort', check, { once: true });
    check();
  });
}

export function ProjectScenarioRuns({ projectId, disabled, disabledReason, saveResults, refresh, visible, controller, onActiveChange, onStop, prepareGroup, runGroup, runContactSequence, runSimulation }: Props) {
  const [choices, setChoices] = useState<Sequence[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [message, setMessage] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(false);
  const [runSequence, setRunSequence] = useState<Sequence | null>(null);
  const [currentIndices, setCurrentIndices] = useState<number[]>([]);
  const [parallel, setParallel] = useState<number[]>([]);
  const [kickHandoff, setKickHandoff] = useState<SoccerKickHandoff>();
  const [draftIds, setDraftIds] = useState<number[]>([]);
  const [catalog, setCatalog] = useState<SequenceMember[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [draftName, setDraftName] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState('');
  const [savedRevision, setSavedRevision] = useState(0);
  const saveLock = useRef(false);
  const slot = useScenarioRunSlot();
  const selectedId = slot?.projectId === projectId ? slot.scenarioId : null;
  const editingDraft = slot?.projectId === projectId && slot.scenarioId === null;
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; controller.current?.abort(); };
  }, [controller]);
  useEffect(() => {
    if (!visible && !selectedId) return;
    const abort = new AbortController();
    setLoading(true);
    setLoadError('');
    readSequences(projectId, abort.signal).then(rows => {
      if (!abort.signal.aborted) { setChoices(rows); setLoadError(''); }
    }).catch(error => {
      if (!abort.signal.aborted) { setChoices([]); setLoadError(error.message); }
    }).finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [projectId, refresh, visible, selectedId, savedRevision]);

  useEffect(() => {
    if (!editingDraft) return;
    const abort = new AbortController();
    setCatalogLoading(true);
    setCatalogError('');
    readDraftChoices(projectId, abort.signal).then(members => {
      if (!abort.signal.aborted) setCatalog(members);
    }).catch(error => {
      if (!abort.signal.aborted) setCatalogError(error.message);
    }).finally(() => { if (!abort.signal.aborted) setCatalogLoading(false); });
    return () => abort.abort();
  }, [editingDraft, projectId, refresh, catalogRevision]);

  function moveDraftMember(index: number, offset: -1 | 1) {
    if (controller.current) return;
    setDraftIds(previous => {
      const destination = index + offset;
      if (destination < 0 || destination >= previous.length) return previous;
      const next = [...previous];
      [next[index], next[destination]] = [next[destination], next[index]];
      return next;
    });
  }

  // A stopped wait or a later save retry can still produce a report for this attempt.
  useEffect(() => {
    const pending = results.filter(result => result.saveStatus === 'Result not saved' || result.saveStatus === 'Save unconfirmed');
    if (!pending.length) return;
    const reconcile = () => {
      const saved = simulationResultJournal.list().filter(entry =>
        entry.status === 'saved' && entry.resultId && pending.some(result => result.state.runId === entry.start.runId));
      if (saved.length) setResults(previous => previous.map(result => {
        const entry = saved.find(item => item.start.runId === result.state.runId);
        return entry ? { ...result, resultId: entry.resultId, saveStatus: undefined } : result;
      }));
    };
    const unsubscribe = simulationResultJournal.subscribe(reconcile);
    reconcile();
    return unsubscribe;
  }, [results]);

  async function replay(choice: Sequence) {
    if (disabled || controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    onActiveChange(true);
    setActive(true);
    setRunSequence(choice);
    setCurrentIndices([]);
    setResults([]);
    setMessage(`Loading ${choice.name}…`);
    let position = 0;
    let historyId: string | undefined;
    let finishStatus: 'completed' | 'failed' = 'failed';
    try {
      let sequence: Sequence | undefined;
      if (choice.id === null) {
        const members = await readDraftChoices(projectId, abort.signal);
        if (abort.signal.aborted) return;
        setCatalog(members);
        sequence = { ...draftSequence(choice.simulationIds, members), parallelWithPrevious: choice.parallelWithPrevious, kickHandoff: choice.kickHandoff };
      } else {
        const rows = await readSequences(projectId, abort.signal);
        if (abort.signal.aborted) return;
        setChoices(rows);
        sequence = rows.find(row => row.id === choice.id);
      }
      if (!sequence?.simulationIds.length) throw Error('This Scenario is unavailable or has no Simulations.');
      const unavailable = unavailableReason(sequence);
      if (unavailable) throw Error(unavailable);
      if (!sameMembers(sequence, choice)) throw Error('The Simulation order, grouping, target or Target Handoff changed. Review the updated sequence and run again.');
      if (saveResults) {
        const runId = crypto.randomUUID();
        const history = await recordRun('POST', {
          runId,
          projectId,
          scenarioId: sequence.id,
          simulationIds: sequence.simulationIds,
          parallelWithPrevious: sequence.parallelWithPrevious ?? [],
          kickHandoff: sequence.kickHandoff,
        });
        historyId = runId;
        sequence = { ...sequence, members: sequence.members.map((member, index) => ({
          ...member, scenarioResultRunId: history.resultRunIds[index],
        })) };
      }
      setRunSequence(sequence);
      let completed = 0;
      const groups = scenarioGroups(sequence.members.map((member, index) => ({ member, index })), sequence.parallelWithPrevious);
      const showGroup = (groupIndex: number, overlapping = false) => {
        const group = groups[groupIndex];
        const indices = group.map(entry => entry.index);
        setCurrentIndices(previous => overlapping ? [...previous, ...indices] : indices);
        position = indices[0] + 1;
        setMessage(group.length === 1
          ? `${sequence.name} · ${position} of ${sequence.members.length} · ${group[0].member.name}`
          : `${sequence.name} · Running Simulations ${position}-${indices.at(-1)! + 1} together`);
      };
      const saveOutcome = async (run: Promise<ScenarioMemberResult>, index: number) => {
        const result = await run;
        if (!mounted.current) return false;
        const entry: Result = { ...result, index, saveStatus: saveResults ? 'Saving Result…' : undefined };
        setResults(previous => [...previous, entry].sort((a, b) => a.index - b.index));
        if (saveResults) {
          const update = (patch: Pick<Result, 'resultId' | 'saveStatus'>) => {
            if (mounted.current) setResults(previous => previous.map(item => item.state.runId === result.state.runId ? { ...item, ...patch } : item));
          };
          try { update({ resultId: await savedResult(result.state, abort.signal), saveStatus: undefined }); }
          catch (error) { update({ saveStatus: abort.signal.aborted ? 'Save unconfirmed' : 'Result not saved' }); throw error; }
        }
        if (result.state.phase === 'cancelled') throw Error(result.state.reason || 'Simulation cancelled.');
        return result.state.phase === 'completed';
      };
      const contactRuns = sequence.kickHandoff === 'contact' && groups.length > 1
        ? await runContactSequence?.(groups.map(group => group.map(entry => entry.member)), abort.signal, groupIndex => showGroup(groupIndex, true))
        : null;
      if (contactRuns) {
        completed = (await Promise.all(contactRuns.map(saveOutcome))).filter(Boolean).length;
        position = sequence.members.length;
      } else for (const [groupIndex, group] of groups.entries()) {
        if (abort.signal.aborted) return;
        showGroup(groupIndex);
        if (group.length > 1 && !runGroup) throw Error('Simultaneous groups require the 3D Scene.');
        const runs = group.length > 1 ? runGroup!(group.map(entry => entry.member), abort.signal, sequence.kickHandoff)
          : [runSimulation(group[0].member.id, abort.signal, group[0].member.targetMarkerId, group[0].member.scenarioResultRunId, sequence.kickHandoff)];
        const following = groups[groupIndex + 1];
        let prefetched = false;
        const outcomes = await Promise.allSettled(runs.map(async (run, offset) => {
          const result = await run;
          if (!prefetched && mounted.current && following?.length > 1 && !abort.signal.aborted) {
            prefetched = true;
            prepareGroup?.(following.map(entry => entry.member.id), abort.signal);
          }
          return saveOutcome(Promise.resolve(result), group[offset].index);
        }));
        if (!mounted.current || abort.signal.aborted) return;
        const rejected = outcomes.find(result => result.status === 'rejected');
        if (rejected?.status === 'rejected') throw rejected.reason;
        completed += outcomes.filter(result => result.status === 'fulfilled' && result.value).length;
        position = group.at(-1)!.index + 1;
      }
      if (!mounted.current || abort.signal.aborted) return;
      finishStatus = completed === position ? 'completed' : 'failed';
      setMessage(`${sequence.name} finished · ${completed} of ${position} Simulations completed successfully.`);
    } catch (error) {
      if (mounted.current) setMessage(abort.signal.aborted ? 'Scenario stopped.' : `Scenario stopped${position ? ` at Simulation ${position}` : ''}. ${error instanceof Error ? error.message : 'Could not continue.'}`);
    } finally {
      const stopped = abort.signal.aborted;
      let historyError = '';
      if (historyId) {
        try { await recordRun('PATCH', { runId: historyId, projectId, status: stopped ? 'cancelled' : finishStatus }); }
        catch { historyError = ' The Scenario run outcome could not be confirmed in Billing.'; }
      }
      if (controller.current === abort) controller.current = null;
      if (mounted.current) {
        if (stopped) setMessage('Scenario stopped.' + historyError);
        else if (historyError) setMessage(previous => previous + historyError);
        onActiveChange(false);
        setActive(false);
      }
      abort.abort();
    }
  }

  const preview = editingDraft ? { ...draftSequence(draftIds, catalog), parallelWithPrevious: parallel, kickHandoff } : choices.find(choice => choice.id === selectedId);
  const sameScenario = !!runSequence && !!preview && runSequence.id === preview.id;
  const showRun = sameScenario && (active || sameMembers(runSequence, preview));
  const selected = active && showRun ? runSequence : preview;
  async function saveDraft() {
    if (!editingDraft || !saveResults || !preview || saveLock.current || controller.current || unavailableReason(preview)) return;
    const name = draftName.trim();
    const threedId = preview.members[0].threedId;
    if (!name) return setSaveFeedback('Enter a Scenario name to save.');
    if (!threedId || preview.members.some(member => member.threedId !== threedId)) {
      return setSaveFeedback('Choose Simulations from one ThreeD module to save this Scenario.');
    }
    const guide = slot?.guide;
    saveLock.current = true;
    setSavingDraft(true);
    setSaveFeedback('');
    try {
      const response = await fetch('/api/threed/scenarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          threedId,
          name,
          slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 100).replace(/^-|-$/g, '') || 'scenario-' + crypto.randomUUID(),
          isActive: true,
          setup: {
            version: 1,
            kind: guide?.kind ?? 'outline',
            environmentMarkerId: guide?.environmentId || null,
            sensorGroupId: guide?.kind === 'soccer' ? guide.groupId || null : null,
            simulationIds: preview.simulationIds,
            ...(preview.kickHandoff ? { kickHandoff: preview.kickHandoff } : {}),
            ...(parallel.length ? { parallelWithPrevious: parallel } : {}),
          },
        }),
      });
      const body = await response.json();
      if (!response.ok || !body.success || !body.data?.id) throw Error(body.error || 'Could not save Scenario.');
      setSavedRevision(value => value + 1);
      setSaveFeedback(`Saved a copy as ${name}. Open it with Change Scenario.`);
    } catch (error) {
      setSaveFeedback(error instanceof Error ? error.message : 'Could not save Scenario.');
    } finally {
      saveLock.current = false;
      setSavingDraft(false);
    }
  }

  const firstTarget = selected?.members[0];
  const sharedTarget = firstTarget?.targetMarkerId && firstTarget.targetName
    && selected?.members.every(member => member.name && member.targetMarkerId === firstTarget.targetMarkerId)
    ? firstTarget.targetName : null;
  const runButton = (choice: Sequence, primary = false) => <Button key={choice.id} type="button" variant="default" size="sm"
    aria-label={`Run Scenario: ${choice.name}`}
    className={`bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 ${primary ? 'h-8' : 'h-auto min-h-8 w-full whitespace-normal py-1.5'}`}
    title={unavailableReason(choice) ?? disabledReason ?? undefined} disabled={disabled || (choice.id === null ? catalogLoading || !!catalogError : loading) || active || !!unavailableReason(choice)}
    onClick={() => void replay(choice)}>{primary ? 'Run Scenario' : `Run Scenario: ${choice.name}`}</Button>;
  const resultLink = ({ resultId, state }: Result) => resultId
    ? <Link className="whitespace-nowrap underline underline-offset-2" href={`/admin/threed/simulation-results/${state.runId}`}>Result #{resultId}</Link>
    : null;
  if (!choices.length && !message && !loadError && !selectedId && !editingDraft) return null;
  return <section aria-label="Scenario sequences" className="space-y-1 border-t border-foreground/15 pt-2 text-left text-xs">
    {(choices.length > 0 || message || loadError) && <h3 className="font-semibold">Saved Scenarios</h3>}
    {loadError && <p role="alert">{loadError}</p>}
    {choices.map(choice => runButton(choice))}
    {slot && selected && createPortal(<section aria-label={`${selected.name} sequence`} className="space-y-2 rounded-md border border-foreground/15 bg-background/40 p-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-semibold">Simulation sequence <span className="font-normal text-muted-foreground">({selected.members.length})</span></h4>
          {sharedTarget && <p className="mt-0.5 text-muted-foreground">Target · {sharedTarget}</p>}
        </div>

      </div>
      {editingDraft && <div className="space-y-1">
        <label className="block font-medium">Add Simulation to sequence
          <select aria-label="Add Simulation to sequence" value="" className="mt-1 block h-8 w-full rounded-md border border-foreground/15 bg-background/60 px-2 font-normal"
            disabled={active || catalogLoading || !!catalogError || !catalog.length || draftIds.length >= 100}
            onChange={event => {
              const id = Number(event.target.value);
              if (id && !controller.current) setDraftIds(previous => previous.length < 100 ? [...previous, id] : previous);
            }}>
            <option value="">Available Simulations</option>
            {catalog.map(choice => <option key={choice.id} value={choice.id} disabled={!choice.name || !choice.targetMarkerId || !choice.targetName}>{choice.name ?? `Simulation #${choice.id}`}{!choice.targetMarkerId && ' · Target unavailable'}</option>)}
          </select>
        </label>
        {catalogLoading && <p role="status">Loading runnable Simulations…</p>}
        {catalogError && <div role="alert" className="space-y-1"><p>{catalogError}</p><Button type="button" size="sm" variant="outline" onClick={() => setCatalogRevision(value => value + 1)}>Reload Simulation choices</Button></div>}
        {!catalogLoading && !catalogError && !catalog.length && <p>This Project has no runnable Simulations.</p>}
        {draftIds.length >= 100 && <p>The sequence contains the maximum of 100 steps.</p>}
      </div>}
      {(!editingDraft || (!catalogLoading && !catalogError && catalog.length > 0)) && unavailableReason(selected) && <p role="status" className="text-amber-700 dark:text-amber-300">{unavailableReason(selected)}</p>}
      {disabled && disabledReason && !active && <p role="status">{disabledReason}</p>}
      <ol aria-label="Ordered Simulations" className="list-decimal space-y-1 pl-5">
        {selected.members.map((member, index) => {
          const result = showRun ? results.find(item => item.index === index) : undefined;
          const current = showRun && active && currentIndices.includes(index);
          return <li key={index} aria-current={current ? 'step' : undefined} className="pl-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className={current ? 'font-semibold' : undefined}>{result?.name ?? member.name ?? `Unavailable Simulation #${member.id}`}</span>
              {editingDraft && <div className="flex shrink-0 gap-1">
                <Button type="button" size="icon" variant="outline" className="h-6 w-6" aria-label={`Move step ${index + 1} up`} disabled={active || index === 0} onClick={() => moveDraftMember(index, -1)}><ArrowUp className="size-3.5" /></Button>
                <Button type="button" size="icon" variant="outline" className="h-6 w-6" aria-label={`Move step ${index + 1} down`} disabled={active || index === selected.members.length - 1} onClick={() => moveDraftMember(index, 1)}><ArrowDown className="size-3.5" /></Button>
                <Button type="button" size="icon" variant="ghost" className="h-6 w-6" aria-label={`Remove step ${index + 1}`} disabled={active} onClick={() => {
                  if (controller.current) return;
                  setDraftIds(previous => previous.filter((_, position) => position !== index));
                  setParallel(previous => previous.filter(value => value !== index).map(value => value > index ? value - 1 : value).filter(value => value > 0));
                }}><X className="size-3.5" /></Button>
              </div>}
              {result ? <span className="text-muted-foreground">{result.state.phase}{result.state.reason ? ` · ${result.state.reason}` : ''} {result.saveStatus ?? resultLink(result)}</span>
                : current ? <span className="font-medium text-emerald-700 dark:text-emerald-300">Running…</span>
                : showRun && <span className="text-muted-foreground">{active ? 'Queued' : currentIndices.includes(index) ? 'Stopped' : 'Not run'}</span>}
            </div>
            {editingDraft && index > 0 ? <label className="flex items-center gap-2">
              <input type="checkbox" checked={parallel.includes(index)} disabled={active || savingDraft}
                onChange={event => setParallel(previous => event.target.checked
                  ? [...previous, index].sort((a, b) => a - b) : previous.filter(value => value !== index))} />
              Run with previous Simulation
            </label> : selected.parallelWithPrevious?.includes(index) && <p className="text-muted-foreground">Runs with previous Simulation</p>}
            {!sharedTarget && member.name && <p className="text-muted-foreground">{member.targetMarkerId && member.targetName ? `Target · ${member.targetName}` : 'Target unavailable'}</p>}
          </li>;
        })}
      </ol>
      {editingDraft && selected.members.length > 0 ? <label className="block font-medium">
        Target Handoff
        <select className="mt-1 block h-8 w-full rounded-md border border-foreground/15 bg-background/60 px-2 font-normal"
          value={kickHandoff ?? ''} disabled={active || savingDraft}
          onChange={event => { const value = event.target.value; setKickHandoff(isSoccerKickHandoff(value) ? value : undefined); }}>
          <option value="">Use Simulation Settings</option>
          {Object.entries(soccerKickHandoffLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <span className="block font-normal text-muted-foreground">{scenarioTargetHandoffHelp}</span>
      </label> : selected.kickHandoff && <p className="text-muted-foreground">Target Handoff · {soccerKickHandoffLabels[selected.kickHandoff]}</p>}
      {editingDraft && saveResults && <input aria-label="Scenario name" placeholder="Scenario name (required to save)"
        className="h-8 w-full rounded-md border border-foreground/15 bg-background/60 px-2" maxLength={120}
        value={draftName} disabled={savingDraft} onChange={event => { setDraftName(event.target.value); setSaveFeedback(''); }} />}
      <div className="flex flex-wrap gap-2">
        {showRun && active
          ? <Button type="button" variant="outline" size="sm" onClick={onStop}>Stop Scenario</Button>
          : runButton(selected, true)}
        {editingDraft && saveResults && <Button type="button" variant="outline" size="sm"
          disabled={savingDraft || active || catalogLoading || !!catalogError || !!unavailableReason(selected)}
          onClick={() => void saveDraft()}>{savingDraft ? 'Saving…' : 'Save Scenario'}</Button>}
      </div>
      {editingDraft && saveFeedback && <p role="status">{saveFeedback}</p>}
      {sameScenario && message && (showRun || !results.length) && <p role="status">{message}</p>}
    </section>, slot.element)}
    {slot && selectedId && !selected && createPortal(loadError
      ? <p role="alert" className="text-xs text-destructive">{loadError}</p>
      : <p role="status" className="text-xs text-muted-foreground">{loading ? 'Loading Simulations…' : 'No Simulations in this Scenario.'}</p>, slot.element)}
    {active && <Button type="button" variant="outline" size="sm" onClick={onStop}>Stop Scenario</Button>}
    {message && <p role="status">{message}</p>}
    {!!results.length && <ol aria-label="Scenario results" className="list-inside list-decimal space-y-1">{results.map(result =>
      <li key={result.state.runId}>{result.name} · {result.state.phase}{result.state.reason ? ` · ${result.state.reason}` : ''}{result.saveStatus && ` · ${result.saveStatus}`}{result.resultId && <> · {resultLink(result)}</>}</li>)}</ol>}
  </section>;
}
