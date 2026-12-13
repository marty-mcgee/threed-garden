'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { ScenarioRunSlot } from './ScenarioRunSlot';
import { BookOpen, CheckCircle2, Circle, Goal, LayoutTemplate, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isProjectModelMovableBall } from '@/libraries/services/threed/models/project-model-instance-core';
import type { RuntimeMarker } from '@/libraries/types/map';
import { evaluateScenario, type ScenarioKind, type ScenarioStart } from '@/libraries/services/threed/scenario-core';
import { physicsSensorOwnerId } from '../details/physics-sensor-owner';
import { MAX_SENSOR_COUNT, readPhysicsSensorCuboids } from '@/libraries/services/threed/physics/sensor-cuboid-core';
import { readSoccerGoalSensors } from '@/libraries/services/threed/physics/soccer-goal-target';
import { checkScenarioGoalAssignments, type ScenarioGoalAssignment } from '@/libraries/services/threed/scenarios/scenario-goal-requirements';
import { useSensorGroups } from '@/components/threed/physics/SensorGroupsWorkspace';
import { useFarmBotLiveState } from '@/components/map/hooks/useFarmBotLiveState';
import type { ProjectScenarioGuideState, ProjectScenarioSelection } from '@/libraries/services/threed/markers/project-view-state-core';

export interface ScenarioGoalTools {
  editingDisabled: boolean;
  onOpenGroup: (groupId: string) => void;
  onOpenSensor: (marker: RuntimeMarker, sensorId: string | null, newGoalGroupId?: string) => void;
  onWatchGroup: (groupId: string) => void;
}

function isPlacedModel(marker: RuntimeMarker) {
  return marker.type === 'models' && physicsSensorOwnerId(marker) !== null;
}

function Observation({ marker, projectId }: { marker: RuntimeMarker; projectId: string }) {
  const { state, loading, error } = useFarmBotLiveState({ projectId, farmbotId: Number(marker.data?.id) });
  return <p className="rounded-md bg-sky-500/10 px-2.5 py-2 text-xs" role="status">{marker.name}: {error ? 'Observation unavailable' : state ? state.condition : loading ? 'Reading observation…' : 'No observation available'}.</p>;
}

export function ScenarioGuidance({ markers, projectId, loadedScenario, editingDraft, guide, onGuideChange, onChooseTemplate, onOpenDraft, onClearLoaded, onStartScenario, duplicateAction, goalTools }: {
  markers: RuntimeMarker[];
  projectId: string;
  loadedScenario: ProjectScenarioSelection | null;
  editingDraft: boolean;
  duplicateAction?: ReactNode;
  goalTools: ScenarioGoalTools;
  guide: ProjectScenarioGuideState;
  onGuideChange: (guide: ProjectScenarioGuideState) => void;
  onChooseTemplate: () => void;
  onOpenDraft: () => void;
  onClearLoaded: () => void;
  onStartScenario: (scenario: ScenarioStart) => void;
}) {
  const { kind, environmentId, groupId, farmbotId } = guide;
  const soccerScenario = kind === 'soccer' && loadedScenario?.setup?.kind === 'soccer' ? loadedScenario.id : null;
  const hasGroup = !!groupId;
  const [refresh, setRefresh] = useState(0);
  const [savedAssignments, setSavedAssignments] = useState<{ key: string; rows: ScenarioGoalAssignment[]; error?: string } | null>(null);
  const assignmentKey = [projectId, soccerScenario, refresh].join(':');
  useEffect(() => {
    if (!soccerScenario || !hasGroup) return;
    const request = new AbortController();
    const query = new URLSearchParams({ projectId, scenarioId: String(soccerScenario) });
    void fetch('/api/project/simulation-sequences?' + query, { signal: request.signal, cache: 'no-store' }).then(async response => {
      const result = await response.json();
      if (!response.ok || !result.success || !Array.isArray(result.data)) throw Error('Could not check Character Goal Sensors.');
      const scenario = result.data.find((item: { id: number }) => item.id === soccerScenario);
      if (scenario && !Array.isArray(scenario.goalAssignments)) throw Error('Character Goal Sensors are unavailable.');
      if (!request.signal.aborted) setSavedAssignments({ key: assignmentKey, rows: scenario?.goalAssignments ?? [] });
    }).catch(error => {
      if (!request.signal.aborted) setSavedAssignments({ key: assignmentKey, rows: [], error: error instanceof Error ? error.message : 'Goal Sensors unavailable.' });
    });
    return () => request.abort();
  }, [projectId, soccerScenario, assignmentKey, hasGroup]);

  const workspace = useSensorGroups();
  const groups = workspace && !workspace.loading ? workspace.groups : [];
  const selectedGroup = groups.find(group => group.id === groupId);
  const active = markers.filter(marker => marker.isActive);
  const checks = evaluateScenario({ kind, environmentId, groupId, groupIds: groups.map(group => group.id),
    assets: markers.map(marker => ({ id: marker.id, type: marker.type, active: marker.isActive && (kind !== 'soccer' || marker.isVisible !== false),
      ball: isProjectModelMovableBall(marker.metadata), sensors: readSoccerGoalSensors(marker.type, marker.metadata) })) });
  const counterChoices = active.filter(marker => marker.isVisible !== false).flatMap(marker => {
    const ownerMarkerId = Number(marker.data?.projectMarkerId ?? marker.data?.id);
    if (!Number.isSafeInteger(ownerMarkerId) || ownerMarkerId < 1) return [];
    return readSoccerGoalSensors(marker.type, marker.metadata).map(sensor => ({
      ownerMarkerId,
      marker,
      id: sensor.id,
      name: sensor.name,
      groupId: sensor.groupId,
    }));
  });
  const goals = selectedGroup ? counterChoices.filter(counter => counter.groupId === selectedGroup.id) : [];
  const field = active.find(marker => marker.id === environmentId && isPlacedModel(marker)
    && marker.isVisible !== false && !isProjectModelMovableBall(marker.metadata));
  const fieldAtCapacity = !!field && readPhysicsSensorCuboids(field.metadata).length >= MAX_SENSOR_COUNT;
  const currentAssignments = savedAssignments?.key === assignmentKey ? savedAssignments : null;
  const assignmentChecks = checkScenarioGoalAssignments(currentAssignments?.rows ?? [], groupId, counterChoices).map(row => {
    const actor = active.find(marker => marker.id === row.actorMarkerId && marker.type === 'characters' && marker.isVisible !== false);
    return { ...row, actor, complete: row.complete && !!actor };
  });
  const needsAssignments = !!soccerScenario && (!currentAssignments || !!currentAssignments.error || !!assignmentChecks.length);
  if (needsAssignments) checks.push({
    id: 'character-goals',
    label: 'Select two distinct goal counters for each Character',
    complete: !!groupId && !!currentAssignments && !currentAssignments.error && assignmentChecks.every(row => row.complete),
  });
  const observed = active.find(marker => marker.type === 'farmbots' && marker.id === farmbotId);
  const completed = checks.filter(check => check.complete).length;
  const inputClass = 'mt-1.5 w-full rounded-md border border-foreground/15 bg-background/50 px-2.5 py-2 text-xs text-foreground';
  const guideLabel = kind === 'soccer' ? 'field guide' : 'farm guide';
  const disclosureTitle = kind === 'soccer' ? 'Field and goal tracking' : 'Farm exploration and observations';
  return <section className="mt-3 space-y-3" aria-label="Scenario guidance">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
        <BookOpen aria-hidden="true" className="h-4 w-4 shrink-0 text-violet-700 dark:text-violet-300" />
        <span className="break-words">{editingDraft ? 'Unsaved Scenario' : loadedScenario?.name ?? 'Choose a Scenario'}</span>
      </h3>
      <div className="flex flex-wrap items-center gap-1">
        <Button type="button" size="sm" variant="outline" className="h-7 gap-1.5 text-xs" onClick={onChooseTemplate}><LayoutTemplate aria-hidden="true" className="h-3.5 w-3.5" />{loadedScenario || editingDraft ? 'Change Scenario' : 'Choose Scenario'}</Button>
        {duplicateAction}
        {!editingDraft && <Button type="button" size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={onOpenDraft}><Plus aria-hidden="true" className="h-3.5 w-3.5" />New Scenario</Button>}
        {(loadedScenario || editingDraft) && <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label={editingDraft ? 'Leave unsaved Scenario' : 'Clear selected Scenario'} onClick={onClearLoaded}><X aria-hidden="true" className="h-3.5 w-3.5" /></Button>}
      </div>
    </div>
    {(loadedScenario || editingDraft) && <ScenarioRunSlot projectId={Number(projectId)} scenarioId={loadedScenario?.id ?? null} guide={editingDraft ? guide : undefined} />}
    {loadedScenario && <Link className="inline-block text-xs text-muted-foreground underline" href={`/admin/threed/scenarios/${loadedScenario.id}`}>Edit Scenario</Link>}
    {(editingDraft || (loadedScenario?.setup && loadedScenario.setup.kind !== 'outline')) && <details key={loadedScenario?.id ?? 'draft'} className="rounded-lg border border-foreground/15 p-2.5">
      <summary className="cursor-pointer text-xs font-semibold">{disclosureTitle} <span className="font-normal text-muted-foreground">(optional)</span></summary>
      <div className="mt-3 space-y-3">
        {environmentId && !active.some(marker => marker.type === 'models' && marker.id === environmentId) && <p role="status" className="text-xs text-amber-700 dark:text-amber-300">The guide Model is missing or inactive. Choose an assigned Model.</p>}
        {kind === 'soccer' && groupId && workspace && !workspace.loading && !workspace.error && !groups.some(group => group.id === groupId) && <p role="status" className="text-xs text-amber-700 dark:text-amber-300">The guide’s Sensor Group is missing. Choose a Project group for goal tracking.</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block text-xs font-medium">Guide type
            <select className={inputClass} value={kind} onChange={event => onGuideChange({ ...guide, kind: event.target.value as ScenarioKind })}>
              <option value="soccer">Soccer</option><option value="farming">Farming</option>
            </select>
          </label>
          <label className="block text-xs font-medium">{kind === 'soccer' ? 'Field Model' : 'Environment Model'}
            <select className={inputClass} value={environmentId} onChange={event => onGuideChange({ ...guide, environmentId: event.target.value })}>
              <option value="">Choose an assigned Model</option>
              {environmentId && !active.some(marker => marker.type === 'models' && marker.id === environmentId) && <option value={environmentId}>Missing Model ({environmentId})</option>}
              {active.filter(marker => marker.type === 'models').map(marker => <option key={marker.id} value={marker.id}>{marker.name}</option>)}
            </select>
          </label>
          {kind === 'soccer' && <label className="block text-xs font-medium">Sensor Group
            <select className={inputClass} value={groupId} onChange={event => onGuideChange({ ...guide, groupId: event.target.value })} disabled={!workspace || workspace.loading}>
              <option value="">{workspace?.loading ? 'Loading groups…' : !workspace ? 'Groups unavailable' : 'Choose a group'}</option>
              {groupId && !groups.some(group => group.id === groupId) && <option value={groupId}>Missing group ({groupId})</option>}
              {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
            </select>
          </label>}
        </div>
        {kind === 'soccer' && <section aria-label="Goal Sensors" className="space-y-2 rounded-lg border border-foreground/10 bg-background/30 p-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 font-semibold"><Goal aria-hidden="true" className="h-4 w-4 text-cyan-700 dark:text-cyan-300" />Goal Sensors</h4>
            <div className="flex flex-wrap gap-1">
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs"
                disabled={goalTools.editingDisabled || !workspace || workspace.loading}
                onClick={() => goalTools.onOpenGroup(selectedGroup?.id ?? '')}>{selectedGroup ? 'Manage Group' : 'New Sensor Group'}</Button>
              {selectedGroup && <Button type="button" variant="outline" size="sm" className="h-7 text-xs"
                onClick={() => goalTools.onWatchGroup(selectedGroup.id)}>Watch Live Counts</Button>}
            </div>
          </div>
          {workspace?.error && <p role="alert" className="text-amber-700 dark:text-amber-300">{workspace.error}</p>}
          {selectedGroup ? <>
            <p className="text-muted-foreground">{goals.length} ball-entry {goals.length === 1 ? 'counter' : 'counters'} in {selectedGroup.name}.</p>
            {!!goals.length && <ul className="divide-y divide-foreground/10">{goals.map(goal => <li key={goal.ownerMarkerId + ':' + goal.id} className="flex items-center justify-between gap-2 py-1.5">
              <span className="min-w-0 break-words"><span className="font-medium">{goal.name}</span><span className="block text-muted-foreground">{goal.marker.name}</span></span>
              {isPlacedModel(goal.marker) && <Button type="button" variant="outline" size="sm" className="h-7 shrink-0 text-xs"
                disabled={goalTools.editingDisabled} aria-label={'Edit ' + goal.name + ' on ' + goal.marker.name}
                onClick={() => goalTools.onOpenSensor(goal.marker, goal.id === 'model-volume' ? null : goal.id)}>Edit</Button>}
            </li>)}</ul>}
            {field && !fieldAtCapacity ? <Button type="button" variant="outline" size="sm" className="h-7 gap-1 text-xs"
              disabled={goalTools.editingDisabled} onClick={() => goalTools.onOpenSensor(field, '__new__', selectedGroup.id)}>
              <Plus aria-hidden="true" className="h-3.5 w-3.5" /> Add Goal Sensor to Field
            </Button> : <p className="text-muted-foreground">{fieldAtCapacity
              ? 'The field has reached its Sensor limit. Edit an existing Sensor, or add one to a goal Model.'
              : 'Choose a visible, placed Field Model to add a Goal Sensor here.'}</p>}
          </> : <p className="text-muted-foreground">Choose a Sensor Group to set up the field’s goals.</p>}
          {loadedScenario?.setup?.kind === 'soccer' && loadedScenario.setup.sensorGroupId !== (groupId || null) &&
            <p className="text-muted-foreground">To keep this group with the saved Scenario, select it in Edit Scenario.</p>}
        </section>}
        <div className="rounded-lg border border-foreground/10 bg-background/30 p-2.5">
          <div className="mb-2 flex items-center justify-between gap-2"><span className="flex items-center gap-1.5 text-xs font-semibold"><Goal aria-hidden="true" className="h-4 w-4 text-sky-700 dark:text-sky-300" /> {kind === 'soccer' ? 'Goal tracking checks' : 'Farm guide checks'}</span><span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300">{completed} / {checks.length} ready</span></div>
          <ul className="space-y-1.5 text-xs">{checks.map(check => <li key={check.id} className="flex items-start gap-2"><span className="sr-only">{check.complete ? 'Ready: ' : 'Needed: '}</span>{check.complete ? <CheckCircle2 aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" /> : <Circle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300" />}<div className={check.complete ? 'text-foreground/75' : 'text-foreground'}>{check.label}{check.id === 'counters' && <details className="mt-1">
              <summary className="cursor-pointer underline">How to set up goal counters</summary>
              <p className="mt-1">Add a Goal Sensor to the field, then place and size it across one goal mouth. Add another at the opposite end. Use Watch Live Counts to test each goal by rolling the ball through it.</p>
            </details>}</div></li>)}</ul>
        </div>
        {needsAssignments && <section aria-label="Character Goal Sensors" className="rounded-lg border border-foreground/10 p-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold">Character Goal Sensors</h4>
            {groupId && currentAssignments && <Button type="button" variant="outline" size="sm" className="h-7" onClick={() => setRefresh(value => value + 1)}>Refresh assignments</Button>}
          </div>
          <p className="mt-1 text-muted-foreground">In each Simulation, choose the two Goal Sensors under Target Sensors to include their readings in its saved Result. With simultaneous runs, readings can overlap.</p>
          {!groupId ? <p className="mt-1 text-muted-foreground">Choose the Sensor Group to check each Character.</p>
            : !currentAssignments ? <p role="status" className="mt-1 text-muted-foreground">Checking saved assignments...</p>
              : currentAssignments.error ? <p role="alert" className="mt-1 text-amber-700 dark:text-amber-300">{currentAssignments.error}</p>
                : <ul className="mt-1 divide-y divide-foreground/10">{assignmentChecks.map(row => {
                  return <li key={row.simulationId} className="flex flex-wrap items-baseline justify-between gap-x-2 py-1.5">
                    <div>
                      <span className="font-medium">{row.actor?.name ?? row.simulationName ?? ('Simulation #' + row.simulationId)}</span>
                      <p className={row.complete ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-300'}>{row.complete
                        ? row.counters.map(counter => counter.name).join(' / ')
                        : row.actor ? 'Select exactly two counters from this group.' : 'The saved Character is unavailable.'}</p>
                    </div>
                    {row.simulationName && <Link className="underline" href={'/admin/threed/simulations/' + row.simulationId}>Edit Simulation<span className="sr-only"> {row.simulationName}</span></Link>}
                  </li>;
                })}</ul>}
        </section>}
        {completed !== checks.length && <p role="status" className="text-xs text-muted-foreground">Complete the remaining guide checks to open the {guideLabel}.</p>}
        <div className="flex items-center">
          <Button type="button" size="sm" className="h-7 gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-500" disabled={completed !== checks.length}
            onClick={() => {
              if ((!editingDraft && !loadedScenario?.setup) || completed !== checks.length) return;
              const environmentName = active.find(marker => marker.id === environmentId && marker.type === 'models')?.name ?? 'the selected Model';
              const groupName = groups.find(group => group.id === groupId)?.name ?? 'the selected Sensor Group';
              onStartScenario({ projectId: Number(projectId), ...(loadedScenario ? { scenarioId: loadedScenario.id, threedId: loadedScenario.threedId } : {}),
                environmentMarkerId: environmentId, name: loadedScenario?.name ?? 'Unsaved Scenario', kind, environmentName, groupId: kind === 'soccer' ? groupId : '', groupName });
            }}><BookOpen aria-hidden="true" className="h-3.5 w-3.5" /> {kind === 'soccer' ? 'Open field guide' : 'Open farm guide'}</Button>
        </div>
        {kind === 'farming' && <>
          <label className="block text-xs font-medium">FarmBot observation (optional)
            <select className={inputClass} value={farmbotId} onChange={event => onGuideChange({ ...guide, farmbotId: event.target.value })}>
              <option value="">Choose an assigned FarmBot</option>
              {active.filter(marker => marker.type === 'farmbots').map(marker => <option key={marker.id} value={marker.id}>{marker.name}</option>)}
            </select>
          </label>
          {observed && <Observation key={observed.id} marker={observed} projectId={projectId} />}
        </>}
      </div>
    </details>}
  </section>;
}
