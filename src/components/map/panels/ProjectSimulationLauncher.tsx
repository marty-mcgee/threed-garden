'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { FlaskConical, LoaderCircle, Play, Plus, RotateCw, Square, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { useToast } from '@/components/ui/toast';
import { useProjectOverlayPosition } from './ProjectOverlayLayout';
import { GrowthPlantingPicker } from './GrowthPlantingPicker';
import { ProjectSimulationControls } from './ProjectSimulationControls';
import { ProjectScenarioRuns, type ScenarioMemberResult, type TargetContactSequence } from './ProjectScenarioRuns';
import { getCharacterAnimationAvailability, subscribeCharacterAnimationAvailability } from '@/libraries/services/threed/animations/runtime-availability';
import { soccerSimulationReadiness, type SoccerSceneContext } from '@/libraries/services/threed/simulations/soccer-simulation-scene';
import { simulationLaunchParticipants, type SimulationLaunch, type SimulationLaunchSummary } from '@/libraries/services/threed/simulations/simulation-launch';
import { simulationActionLabel } from '@/libraries/services/threed/simulations/simulation-input';
import type { SoccerKickHandoff } from '@/libraries/services/threed/physics/soccer-kick-handoff';
import type { SimulationRunState } from '@/libraries/services/threed/simulations/soccer-simulation-runner';
import type { ThreeDPhysicsEventV1 } from '@/libraries/services/threed/physics/physics-event-core';

export type ScenarioActor = {
  markerId: string;
  characterId: number;
  target: NonNullable<SoccerSceneContext['target']>;
  onNavigationReady: () => void;
};
type GroupRun = { launch: SimulationLaunch; actor: ScenarioActor; groupIndex: number; ready: () => Promise<void>; onTargetContact?: () => void; report: PropsForGroup['report'] };
type PropsForGroup = { report: (busy: boolean, state: SimulationRunState | null, error?: string) => void };
type Props = { visible?: boolean; onVisibleChange?: (visible: boolean) => void; context: SoccerSceneContext; saveResults: boolean;
  onOpenGrowth?: (marker: SoccerSceneContext['markers'][number]) => void;
  groupActors?: readonly ScenarioActor[];
  onGroupPrepare?: (actors: readonly ScenarioActor[]) => void;
  onPrepare: (launch: SimulationLaunch) => void;
  subscribeSensors: (listener: (event: Readonly<ThreeDPhysicsEventV1>) => void) => () => void };
async function read(projectId: number, signal: AbortSignal, suffix = '') {
  const response = await fetch(`/api/project/simulations?projectId=${projectId}${suffix}`, { signal, cache: 'no-store' });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error || 'Project Simulations unavailable.');
  return result;
}

export function ProjectSimulationLauncher({ onOpenGrowth, context, saveResults, onPrepare, subscribeSensors, visible, onVisibleChange, groupActors, onGroupPrepare }: Props) {
  const overlay = useProjectOverlayPosition('simulations');
  const { showToast, ToastComponent } = useToast();
  const [rows, setRows] = useState<SimulationLaunchSummary[]>([]), [page, setPage] = useState(0), [total, setTotal] = useState(0);
  const [selectedId, setSelectedId] = useState(''), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [launch, setLaunch] = useState<SimulationLaunch | null>(null), [preparing, setPreparing] = useState(false);
  const [busy, setBusy] = useState(false), [state, setState] = useState<SimulationRunState | null>(null);
  const [runError, setRunError] = useState('');
  const [request, setRequest] = useState(0), [stopRequest, setStopRequest] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const preparedGroup = useRef<{ key: string; signal: AbortSignal; launches: Promise<{ launch: SimulationLaunch; verifiedAt: number }[]> } | null>(null);
  const [groupRuns, setGroupRuns] = useState<GroupRun[]>([]);
  const [releasedGroup, setReleasedGroup] = useState(0);
  const [sequenceBusy, setSequenceBusy] = useState(false);
  const sequenceController = useRef<AbortController | null>(null);
  const memberToken = useRef(0);
  const [controlsKey, setControlsKey] = useState(0);
  const member = useRef<{
    token: number;
    id: number;
    finish: (state: SimulationRunState) => void;
    fail: (message: string) => void;
  } | null>(null);
  const [localHidden, setLocalHidden] = useState(false);
  const hidden = visible === undefined ? localHidden : !visible;
  const setHidden = useCallback((value: boolean) => { setLocalHidden(value); onVisibleChange?.(!value); }, [onVisibleChange]);
  useEffect(() => {
    const toggle = (event: Event) => {
      if ((event as CustomEvent<{ projectId: number }>).detail?.projectId !== context.projectId) return;
      setHidden(false);
    };
    window.addEventListener('threed:simulation-panel', toggle);
    return () => window.removeEventListener('threed:simulation-panel', toggle);
  }, [context.projectId, setHidden]);
  const current = useRef(context); current.current = context;
  const lock = useRef(false), controller = useRef<AbortController | null>(null), pending = useRef<SimulationLaunch | null>(null);
  const actor = context.markers.find(marker => marker.id === launch?.simulation.definition.steps[0]?.actorMarkerId);
  const availability = useSyncExternalStore(subscribeCharacterAnimationAvailability,
    () => getCharacterAnimationAvailability(Number(actor?.data?.id), String(actor?.data?.model?.filePath ?? '')), () => null);
  const mapping = launch?.kickMappings.find(item => availability?.has(item.action.toLowerCase())) ?? null;
  const readiness = launch ? soccerSimulationReadiness(launch.simulation, context, mapping) : null;
  const onStatus = useCallback((running: boolean, next: SimulationRunState | null, message?: string) => {
    if (controlsKey !== memberToken.current) return;
    setBusy(running); setState(next); setRunError(message ?? '');
    const waiting = member.current;
    if (!waiting || waiting.token !== controlsKey || running) return;
    if (message) waiting.fail(message);
    else if (next && next.phase !== 'running' && next.simulationId === waiting.id) waiting.finish(next);
  }, [controlsKey]);

  useEffect(() => {
    const abort = new AbortController(); setLoading(true); setError('');
    read(context.projectId!, abort.signal, `&offset=${page * 25}`).then(result => {
      if (abort.signal.aborted) return;
      const count = Number(result.pagination.total);
      if (page && page * 25 >= count) { setPage(Math.max(0, Math.ceil(count / 25) - 1)); return; }
      setRows(result.data); setTotal(count);
      if (count === 1) setSelectedId(String(result.data[0].id));
      else if (!count) { setSelectedId(''); setLaunch(null); setState(null); }
      else if (refresh) setSelectedId(value => result.data.some((row: SimulationLaunchSummary) => String(row.id) === value) ? value : '');
    }).catch(cause => { if (!abort.signal.aborted) { setRows([]); setTotal(0); setSelectedId(''); setLaunch(null); setState(null); setError(cause instanceof Error ? cause.message : 'Project Simulations unavailable.'); } })
      .finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [context.projectId, page, refresh]);

  useEffect(() => () => { controller.current?.abort(); pending.current = null; lock.current = false; }, []);
  useEffect(() => {
    if (!preparing || !pending.current || !launch) return;
    if (!context.allowed || !context.ready || context.busy) { stop('Scene preparation was interrupted.'); return; }
    try {
      const participants = simulationLaunchParticipants(launch, context);
      if (context.controlledCharacterId !== participants.characterId || context.target?.markerId !== participants.target.markerId) {
        stop('Simulation participants changed during preparation.'); return;
      }
    } catch (cause) { stop(cause instanceof Error ? cause.message : 'Simulation participants are unavailable.'); return; }
    if (!readiness) { pending.current = null; lock.current = false; setPreparing(false); setBusy(true); setRequest(value => value + 1); }
  }, [preparing, launch, readiness, context.allowed, context.ready, context.busy]);
  useEffect(() => {
    if (!preparing) return;
    const timer = setTimeout(() => stop('The participants are not ready. Open Simulation details to review preparation.'), 20000);
    const cancel = () => stop('Simulation preparation was interrupted.');
    const input = (event: KeyboardEvent) => { if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight', 'Escape'].includes(event.code)) cancel(); };
    window.addEventListener('pagehide', cancel); window.addEventListener('keydown', input);
    return () => { clearTimeout(timer); window.removeEventListener('pagehide', cancel); window.removeEventListener('keydown', input); };
  }, [preparing]);

  function stop(reason?: string) {
    if (reason && member.current) member.current.fail(reason);
    else sequenceController.current?.abort();
    controller.current?.abort(); controller.current = null; pending.current = null; lock.current = false;
    setPreparing(false); setStopRequest(value => value + 1);
    if (reason) { setError(reason); showToast(reason, 'info'); }
  }
  useEffect(() => {
    const cancel = () => stop();
    window.addEventListener('threed:design:entered', cancel);
    return () => window.removeEventListener('threed:design:entered', cancel);
  }, []);
  async function start(id = selectedId, expectedTargetId?: string, scenarioResultRunId?: string, scenarioKickHandoff?: SoccerKickHandoff) {
    if (!id || lock.current || busy || !current.current.ready || current.current.busy || !current.current.allowed) {
      if (expectedTargetId) member.current?.fail('The Scene is unavailable or busy.');
      return;
    }
    const abort = new AbortController(); controller.current = abort; lock.current = true; setPreparing(true); setError(''); setRunError('');
    try {
      const result = await read(current.current.projectId!, abort.signal, `&id=${id}`);
      if (abort.signal.aborted) return;
      const next: SimulationLaunch = { ...result.data, scenarioResultRunId, scenarioKickHandoff };
      if (next.simulation.id !== Number(id) || next.simulation.projectId !== current.current.projectId) throw new Error('Project Simulation changed.');
      const participants = simulationLaunchParticipants(next, current.current);
      if (expectedTargetId && participants.target.markerId !== expectedTargetId) throw new Error('The Simulation target changed. Review the Scenario before running it again.');
      if (launch?.simulation.id === next.simulation.id && launch.simulation.revision !== next.simulation.revision) {
        setLaunch(next); throw new Error('This Simulation changed. Review Simulation details, then Run again.');
      }
      pending.current = next; setLaunch(next); setState(null); onPrepare(next);
    } catch (cause) {
      if (!abort.signal.aborted) { const message = cause instanceof Error ? cause.message : 'Simulation could not start.'; setError(message); showToast(message, 'error'); member.current?.fail(message); }
      pending.current = null; lock.current = false; setPreparing(false);
    }
  }

  function runScenarioMember(id: number, signal: AbortSignal, expectedTargetId: string | null, scenarioResultRunId?: string, kickHandoff?: SoccerKickHandoff): Promise<ScenarioMemberResult> {
    return new Promise((resolve, reject) => {
      if (signal.aborted) { reject(Error('Scenario stopped.')); return; }
      if (!expectedTargetId) { reject(Error('The saved Simulation target is unavailable.')); return; }
      const token = ++memberToken.current;
      const cleanup = () => { member.current = null; signal.removeEventListener('abort', cancel); };
      const cancel = () => { cleanup(); reject(Error('Scenario stopped.')); };
      member.current = {
        token,
        id,
        finish: state => {
          const name = activeName.current;
          cleanup();
          resolve({ name, state });
        },
        fail: message => { cleanup(); reject(Error(message)); },
      };
      signal.addEventListener('abort', cancel, { once: true });
      // A new child starts with no consumed request. Only the readiness check dispatches its first run.
      setSelectedId(String(id)); setLaunch(null); setState(null);
      setRequest(0); setStopRequest(0); setControlsKey(token);
      void start(String(id), expectedTargetId, scenarioResultRunId, kickHandoff);
    });
  }
  function prepareGroup(ids: readonly number[], signal: AbortSignal) {
    const projectId = current.current.projectId!;
    const key = [projectId, ...ids].join(':');
    const prepared = preparedGroup.current;
    if (prepared?.key === key && prepared.signal === signal) return prepared.launches;
    const launches = Promise.all(ids.map(async id => {
      const result = await read(projectId, signal, `&id=${id}`);
      return { launch: result.data as SimulationLaunch, verifiedAt: Date.now() };
    }));
    preparedGroup.current = { key, signal, launches };
    return launches;
  }
  function prefetchGroup(ids: readonly number[], signal: AbortSignal) {
    if (signal.aborted) return;
    const launches = prepareGroup(ids, signal);
    void launches.catch(() => {
      if (preparedGroup.current?.launches === launches) preparedGroup.current = null;
    });
  }

  const runContactSequence: TargetContactSequence = async (groups, signal, onStart) => {
    const members = groups.flat();
    if (members.length > 6 || new Set(members.map(member => member.targetMarkerId)).size !== 1) return null;
    const prepared = await prepareGroup(members.map(member => member.id), signal);
    const actors = new Set<string>();
    for (const { launch } of prepared) {
      const [run, kick, extra] = launch.simulation.definition.steps;
      if (run?.action !== 'runToTarget' || kick?.action !== 'kickBall' || extra || actors.has(run.actorMarkerId)) return null;
      actors.add(run.actorMarkerId);
    }
    return runGroup(members, signal, 'contact', { sizes: groups.map(group => group.length), onStart });
  };

  function runGroup(members: readonly { id: number; targetMarkerId: string | null; scenarioResultRunId?: string }[], signal: AbortSignal,
    kickHandoff?: SoccerKickHandoff, contactSequence?: { sizes: number[]; onStart: (groupIndex: number) => void }) {
    const abort = new AbortController();
    const cancel = () => abort.abort();
    signal.addEventListener('abort', cancel, { once: true });
    if (signal.aborted) cancel();
    let openIndex = -1;
    let memberOffset = 0;
    const groups = (contactSequence?.sizes ?? [members.length]).map(size => {
      const end = memberOffset + size;
      memberOffset = end;
      let release = () => {};
      const start = new Promise<void>(resolve => { release = resolve; });
      return { size, end, release, start, navigationReady: new Set<string>(), readyCount: 0, handedOff: new Set<string>(), timers: [] as (() => void)[] };
    });
    const onAbort = () => groups.forEach(group => group.release());
    abort.signal.addEventListener('abort', onAbort, { once: true });
    const open = (index: number) => {
      if (abort.signal.aborted || index !== openIndex + 1 || !groups[index]) return;
      openIndex = index;
      setReleasedGroup(index);
      groups[index].timers.forEach(startTimer => startTimer());
      contactSequence?.onStart(index);
    };
    const ids = members.map(member => member.id);
    const prefetched = prepareGroup(ids, signal);
    preparedGroup.current = null;
    const launches = prefetched.then(items => {
      if (abort.signal.aborted) throw Error('Scenario stopped.');
      if (items.every(item => Date.now() - item.verifiedAt <= 3000)) return items;
      const refreshed = prepareGroup(ids, signal);
      preparedGroup.current = null;
      return refreshed;
    }).then(items => items.map(({ launch }, index) => {
      const member = members[index];
      if (launch.simulation.id !== member.id || launch.simulation.definition.steps.some(
        step => step.action !== 'runToTarget' && step.action !== 'kickBall'
      )) throw Error('Simultaneous groups currently support Run to target and Kick ball Simulations.');
      const participants = simulationLaunchParticipants(launch, current.current);
      if (!member.targetMarkerId || member.targetMarkerId !== participants.target.markerId) throw Error('A Simulation target changed.');
      const markerId = launch.simulation.definition.steps[0].actorMarkerId;
      const groupIndex = groups.findIndex(group => index < group.end);
      const group = groups[groupIndex];
      const startWhenReady = () => {
        if (group.readyCount === group.size && group.navigationReady.size === group.size) group.release();
      };
      const actor: ScenarioActor = {
        ...participants,
        markerId,
        onNavigationReady: () => {
          group.navigationReady.add(markerId);
          startWhenReady();
        },
      };
      const ready = async () => {
        group.readyCount++;
        startWhenReady();
        await group.start;
        if (abort.signal.aborted) throw Error('The simultaneous group was stopped.');
      };
      const handOff = () => {
        group.handedOff.add(markerId);
        if (group.handedOff.size === group.size) open(groupIndex + 1);
      };
      return { launch: { ...launch, scenarioResultRunId: member.scenarioResultRunId, scenarioKickHandoff: kickHandoff }, actor, group, groupIndex, ready, handOff };
    }));
    const pendingRuns = launches.then(items => {
      if (abort.signal.aborted) throw Error('Scenario stopped.');
      if (new Set(items.map(item => item.actor.markerId)).size !== items.length) throw Error('Assign each overlapping Simulation a different Character.');
      onGroupPrepare?.(items.map(item => item.actor));
      const runs = items.map(({ launch, actor, group, groupIndex, ready, handOff }) => {
        let report: GroupRun['report'] = () => {};
        const result = new Promise<ScenarioMemberResult>((resolve, reject) => {
          let timeout: ReturnType<typeof setTimeout> | undefined;
          group.timers.push(() => { timeout = setTimeout(() => { reject(Error('A group member did not become ready.')); abort.abort(); }, 30_000); });
          const stopped = () => { clearTimeout(timeout); reject(Error('The simultaneous group was stopped.')); };
          abort.signal.addEventListener('abort', stopped, { once: true });
          report = (busy, state, error) => {
            if (busy && state?.phase === 'running') clearTimeout(timeout);
            if (busy || (!error && (!state || state.phase === 'running'))) return;
            clearTimeout(timeout);
            abort.signal.removeEventListener('abort', stopped);
            if (error) { reject(Error(error)); abort.abort(); }
            else {
              resolve({ name: launch.simulation.name, state: state! });
              if (state?.phase === 'cancelled') abort.abort();
              else handOff(); // A miss or timeout has no successful contact to wait for.
            }
          };
        });
        return { launch, actor, groupIndex, report, ready, onTargetContact: contactSequence ? handOff : undefined, result };
      });
      open(0);
      return runs;
    });
    const results = members.map((_, index) => pendingRuns.then(items => items[index].result));
    void pendingRuns.then(items => setGroupRuns(items)).catch(() => abort.abort());
    void Promise.allSettled(results).then(() => {
      signal.removeEventListener('abort', cancel);
      abort.signal.removeEventListener('abort', onAbort);
      setGroupRuns([]);
      onGroupPrepare?.([]);
    });
    return results;
  }
  const activeName = useRef('');
  activeName.current = launch?.simulation.name ?? '';

  function reload() {
    if (preparing || busy || lock.current || sequenceController.current) return;
    setPage(0); setSelectedId(''); setLaunch(null); setRequest(0); setStopRequest(0); setState(null); setRunError(''); setLoading(true);
    setRefresh(value => value + 1);
  }
  const sceneDisabledReason = loading ? 'Checking saved Simulations…' : !context.allowed ? 'This Project is unavailable.'
    : !context.ready ? 'Waiting for the Scene and physics to be ready.' : context.busy ? 'Finish placing or editing an asset to enable Run.' : null;
  const disabledReason = sceneDisabledReason ?? (!total ? 'No runnable Simulation is available in this Project.'
    : !selectedId ? 'Choose a Simulation to run.' : null);
  const sequenceDisabledReason = sceneDisabledReason ?? (preparing || busy ? 'A Simulation is already running.' : null);
  const selectedRow = rows.find(row => String(row.id) === selectedId);
  const draftParams = new URLSearchParams({ projectId: String(context.projectId) });

  return <div ref={overlay.ref as React.Ref<HTMLDivElement>} style={overlay.style} data-scene-hover-obstacle aria-label="Run Simulation" hidden={hidden} aria-hidden={hidden} inert={hidden}
    className={`threed-workspace-panel threed-toolbar-dropdown-surface absolute left-1/2 top-10 z-40 max-h-[calc(100%_-_4rem)] overflow-y-auto overscroll-contain w-[min(22rem,calc(100%_-_1.5rem))] -translate-x-1/2 space-y-2 rounded-lg border border-foreground/15 bg-background/85 p-2 text-center shadow-lg backdrop-blur-md transition-opacity pointer-events-auto opacity-100`}>
    <div {...overlay.handle} className={`${overlay.handle.className} flex items-center justify-between gap-3 text-left`}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><FlaskConical aria-hidden="true" className="h-4 w-4 text-cyan-600 dark:text-cyan-300" /> Simulations</h2>
      <span data-overlay-control><ModelFieldHelp label="Run Simulation">Run Simulation plays one saved set of Actions. The Scene supports Run and Kick with one Character and ball, and Multimedia commands with one Character and target object. Run Scenario plays its saved Simulations in order. Owners can open a saved Result for each Simulation.</ModelFieldHelp></span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
      {saveResults && <Button asChild variant="ghost" size="icon" className="h-7 w-7"><Link aria-label="Create Simulation" title="Create Simulation" href={`/admin/threed/simulations/new?${draftParams}`}><Plus aria-hidden="true" className="h-3.5 w-3.5" /></Link></Button>}
      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Refresh Simulations" title="Refresh Simulations" disabled={sequenceBusy || preparing || busy || loading} onClick={reload}><RotateCw className="h-3.5 w-3.5" /></Button>
      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Close Simulations" onClick={() => { stop(); setHidden(true); }}><X className="h-3.5 w-3.5" /></Button>
      </div>
    </div>
    {onOpenGrowth && context.allowed && (
      <GrowthPlantingPicker
        markers={context.markers.filter(marker => context.layers.has(marker.type) && (context.visibleMarkerIds?.has(marker.id) ?? true))}
        disabled={!context.ready || context.busy || preparing || busy || sequenceBusy}
        onOpen={marker => {
          setHidden(true);
          onOpenGrowth(marker);
        }}
      />
    )}
    {total > 1 && <label className="block text-left text-xs"><span className="sr-only">Simulation</span>
      <select aria-label="Simulation" value={selectedId} disabled={preparing || busy || loading || sequenceBusy} onChange={event => { setSelectedId(event.target.value); setLaunch(null); setRequest(0); setStopRequest(0); setState(null); setError(''); setRunError(''); }}
        className="h-8 w-full rounded-md border border-foreground/15 bg-background/60 px-2 text-xs">
        <option value="">Choose a Simulation to run</option>{selectedId && !rows.some(row => String(row.id) === selectedId) && <option value={selectedId}>{launch?.simulation.name ?? 'Selected Simulation'}</option>}
        {rows.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select>
      {total > 25 && <span className="mt-1 flex items-center justify-between"><Button variant="ghost" size="sm" disabled={!page || sequenceBusy || preparing || busy || loading} onClick={() => setPage(value => value - 1)}>Previous</Button>Page {page + 1} of {Math.ceil(total / 25)}<Button variant="ghost" size="sm" disabled={(page + 1) * 25 >= total || sequenceBusy || preparing || busy || loading} onClick={() => setPage(value => value + 1)}>Next</Button></span>}
    </label>}
    {total === 1 && selectedRow && <p className="text-left text-xs font-medium">{selectedRow.name}</p>}
    <Button className="h-8 w-full bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 disabled:bg-muted/60 disabled:text-muted-foreground"
      aria-busy={preparing || busy}
      aria-describedby="simulation-launch-status" disabled={sequenceBusy || (!preparing && !busy && !!disabledReason)} onClick={() => preparing || busy ? stop() : void start()}>
      {preparing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : busy ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      {preparing ? 'Preparing… · Stop' : busy ? 'Stop Simulation' : 'Run Simulation'}
    </Button>
    <div id="simulation-launch-status" role="status" className={error || runError || preparing || busy || state || sceneDisabledReason || !total ? 'text-left text-[11px]' : 'sr-only'}>
      {error || runError || (preparing ? readiness ?? 'Preparing the Simulation’s participants…' : busy ? (state?.phase === 'running' && launch ? `Running Action ${state.stepIndex + 1}: ${simulationActionLabel(launch.simulation.definition.steps[state.stepIndex]?.action ?? '')}` : 'Checking Simulation...')
        : disabledReason ?? (state ? `Simulation ${state.phase}${state.reason ? ` · ${state.reason}` : ''}` : `Ready · ${selectedRow?.name ?? launch?.simulation.name}`))}
    </div>
    {!loading && !error && !total && !preparing && !busy && <div className="mt-1 space-y-2 rounded-lg border border-foreground/15 bg-background/90 p-2 text-left text-xs backdrop-blur-md">
      {saveResults ? <>
        <ol className="list-inside list-decimal space-y-1 text-[11px]">
          <li>Choose the Character, target and Actions for the Simulation.</li>
          <li>Save the Simulation with Active enabled, then refresh here.</li>
        </ol>
        <div className="flex flex-wrap items-center gap-2">
          <Link className="text-emerald-700 underline dark:text-emerald-300" href={`/admin/threed/simulations/new?${draftParams}`}>Prepare Simulation</Link>
          <Link className="text-muted-foreground underline" href={`/admin/threed/simulations?projectId=${context.projectId}`}>Review saved Simulations</Link>
        </div>
      </> : <p>The Project owner needs to make an active Simulation available. Refresh after the owner saves it.</p>}
    </div>}
    {launch && <details className="mt-1 max-h-[min(28rem,calc(100dvh-13rem))] overflow-y-auto rounded-lg border border-foreground/15 bg-background/90 p-2 text-left text-xs backdrop-blur-md">
      <summary className="cursor-pointer">Simulation details · {launch.simulation.name}</summary>
      <ProjectSimulationControls key={controlsKey} context={context} subscribeSensors={subscribeSensors} launch={{ ...launch, saveResults, request, stopRequest, onStatus }} />
    </details>}
    {groupRuns.map(({ launch, actor, groupIndex, report, ready, onTargetContact }) => {
      const binding = groupActors?.find(item => item.markerId === actor.markerId);
      return <GroupSimulation key={launch.simulation.id} launch={launch} actor={actor} binding={binding}
        saveResults={saveResults} context={context} subscribeSensors={subscribeSensors} report={report} ready={ready} groupIndex={groupIndex} enabled={groupIndex <= releasedGroup} onTargetContact={onTargetContact} />;
    })}
    {context.projectId && <ProjectScenarioRuns key={context.projectId} projectId={context.projectId} saveResults={saveResults} refresh={refresh} visible={!hidden}
      disabled={!!sequenceDisabledReason} disabledReason={sequenceDisabledReason}
      controller={sequenceController} onActiveChange={setSequenceBusy} onStop={() => stop()} runSimulation={runScenarioMember} runGroup={onGroupPrepare ? runGroup : undefined}
      prepareGroup={onGroupPrepare ? prefetchGroup : undefined} runContactSequence={onGroupPrepare ? runContactSequence : undefined} />}
    {ToastComponent}
  </div>;
}

function GroupSimulation({ launch, actor, binding, context, saveResults, subscribeSensors, report, ready, enabled, onTargetContact }: GroupRun & {
  context: SoccerSceneContext; saveResults: boolean; subscribeSensors: Props['subscribeSensors']; binding?: ScenarioActor; enabled: boolean;
}) {
  const marker = context.markers.find(item => item.id === actor.markerId);
  const availability = useSyncExternalStore(subscribeCharacterAnimationAvailability,
    () => getCharacterAnimationAvailability(actor.characterId, String(marker?.data?.model?.filePath ?? '')), () => null);
  const mapping = launch.kickMappings.find(item => availability?.has(item.action.toLowerCase())) ?? null;
  const [started, setStarted] = useState(false);
  const scoped = { ...context, controlledCharacterId: binding?.characterId, target: binding?.target };
  const reason = soccerSimulationReadiness(launch.simulation, scoped, mapping);
  useEffect(() => { if (enabled && !reason) setStarted(true); }, [enabled, reason]);
  return <div hidden><ProjectSimulationControls context={scoped} subscribeSensors={subscribeSensors}
    launch={{ ...launch, request: started ? 1 : 0, stopRequest: 0, saveResults, onStatus: report, waitForGroupStart: ready, onTargetContact }} /></div>;
}
