'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, CircleAlert, Goal, Map as MapIcon, Pencil, Plus, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { sensorMemberKey } from '@/libraries/services/threed/physics/sensor-counter-core';
import { saveProjectSensorGroup } from '@/libraries/services/threed/physics/sensor-group-client';
import type { SensorGroup } from '@/libraries/services/threed/physics/sensor-group-core';
import { readSoccerGoalSensors } from '@/libraries/services/threed/physics/soccer-goal-target';
import {
  checkScenarioGoalAssignments,
  type ScenarioGoalAssignment,
} from '@/libraries/services/threed/scenarios/scenario-goal-requirements';
import { ModelFieldHelp } from '../models/ModelFieldHelp';

export type ScenarioGoalMarker = {
  id: number;
  markerId: string;
  markerType: string;
  threedId: number;
  name: string;
  isActive: boolean;
  isVisible?: boolean;
  metadata?: unknown;
};

type Props = {
  projectId: string;
  threedId: string;
  scenarioId?: number;
  savedSimulationIds: readonly number[];
  simulationIds: readonly number[];
  markers: readonly ScenarioGoalMarker[];
  groups: readonly SensorGroup[];
  groupId: string;
  loading: boolean;
  error: string;
  revision: number;
  onRefresh: () => void;
  onGroupChange: (id: string) => void;
  onGroupsSaved: (groups: SensorGroup[], id: string) => void;
};

export function ScenarioGoalTracking({
  projectId, threedId, scenarioId, savedSimulationIds, simulationIds, markers, groups,
  groupId, loading, error, revision, onRefresh, onGroupChange, onGroupsSaved,
}: Props) {
  const group = groups.find(item => item.id === groupId);
  const [groupDraft, setGroupDraft] = useState<{ id: string; name: string; mode: 'create' | 'rename' } | null>(null);
  const [savingGroup, setSavingGroup] = useState(false);
  const [groupError, setGroupError] = useState('');
  const [groupStatus, setGroupStatus] = useState('');
  const groupRequest = useRef<AbortController | null>(null);
  useEffect(() => () => groupRequest.current?.abort(), []);

  const [assignmentState, setAssignmentState] = useState<{ key: string; rows?: ScenarioGoalAssignment[]; error?: string }>();
  const assignmentKey = [projectId, scenarioId, revision, savedSimulationIds.join(',')].join(':');
  const readAssignments = Boolean(group && scenarioId && savedSimulationIds.length);
  useEffect(() => {
    if (!readAssignments) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ projectId, scenarioId: String(scenarioId) });
    void fetch('/api/project/simulation-sequences?' + query, { signal: controller.signal, cache: 'no-store' }).then(async response => {
      const result = await response.json();
      if (!response.ok || !result.success || !Array.isArray(result.data)) throw Error('Could not load Simulation Goal observations.');
      const rows: unknown = result.data.find((item: { id: number }) => item.id === scenarioId)?.goalAssignments;
      if (!Array.isArray(rows)) throw Error('Saved Simulation Goal observations are unavailable.');
      if (!controller.signal.aborted) setAssignmentState({ key: assignmentKey, rows });
    }).catch(cause => {
      if (!controller.signal.aborted) setAssignmentState({ key: assignmentKey, error: cause instanceof Error ? cause.message : 'Could not load Goal observations.' });
    });
    return () => controller.abort();
  }, [assignmentKey, projectId, readAssignments, scenarioId]);

  const activeMarkers = markers.filter(marker => String(marker.threedId) === threedId && marker.isActive && marker.isVisible !== false);
  const goals = group ? activeMarkers.flatMap(marker => readSoccerGoalSensors(marker.markerType, marker.metadata)
    .filter(sensor => sensor.groupId === group.id)
    .map(sensor => ({ ...sensor, ownerMarkerId: marker.id, ownerName: marker.name }))) : [];
  const currentAssignments = assignmentState?.key === assignmentKey ? assignmentState : undefined;
  const selectedIds = new Set(simulationIds);
  const assignments = checkScenarioGoalAssignments(
    currentAssignments?.rows?.filter(row => selectedIds.has(row.simulationId)) ?? [], groupId, goals,
  );
  const newMembers = [...selectedIds].filter(id => !savedSimulationIds.includes(id)).length;
  const available = Boolean(projectId && !loading && !error);

  async function saveGroup() {
    if (!groupDraft?.name.trim() || !available || groupRequest.current) return;
    const controller = new AbortController();
    groupRequest.current = controller;
    setSavingGroup(true);
    setGroupError('');
    const { id, mode } = groupDraft;
    const name = groupDraft.name.trim();
    try {
      const updated = await saveProjectSensorGroup(projectId, { id, name }, 'upsert', AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]));
      if (controller.signal.aborted) return;
      onGroupsSaved(updated, id);
      setGroupDraft(null);
      setGroupStatus(mode === 'create' ? 'Sensor Group saved. Use Save Changes to keep the group with this Scenario.' : 'Sensor Group name saved.');
    } catch (cause) {
      if (!controller.signal.aborted) setGroupError(cause instanceof Error ? cause.message : 'Could not save Sensor Group.');
    } finally {
      if (groupRequest.current === controller) groupRequest.current = null;
      if (!controller.signal.aborted) setSavingGroup(false);
    }
  }

  return <section aria-labelledby="scenario-goal-tracking" className="admin-editor-panel space-y-3 rounded-md border p-3">
    <div className="flex flex-wrap items-center gap-2">
      <h2 id="scenario-goal-tracking" className="flex items-center gap-1.5 font-semibold">
        <Goal aria-hidden="true" className="size-4 text-cyan-700 dark:text-cyan-300" /> Goal Tracking
      </h2>
      <ModelFieldHelp label="Goal Tracking">Goal Sensors count movable-ball entries. The selected group saves with the Scenario. Individual Simulation Results include observations configured under Target Sensors.</ModelFieldHelp>
      <div className="ml-auto flex flex-wrap gap-1.5">
        {projectId && <Button asChild type="button" variant="outline" size="sm" className="h-7">
          <Link href={'/dashboard/scene?projectId=' + projectId} target="_blank" rel="noopener">
            <MapIcon aria-hidden="true" className="size-3.5" /> Place Goal Sensors in Scene
          </Link>
        </Button>}
        <Button type="button" variant="outline" size="sm" className="h-7" disabled={!projectId || loading || savingGroup} onClick={onRefresh}>
          <RefreshCw aria-hidden="true" className="size-3.5" /> Refresh Goal Setup
        </Button>
      </div>
    </div>
    <div className="flex flex-wrap items-end gap-2">
      <div className="min-w-36 max-w-sm flex-1">
        <Label htmlFor="scenario-sensor-group">Sensor Group</Label>
        <select id="scenario-sensor-group" className="mt-1 w-full rounded border bg-background p-2 text-xs"
          value={groupId} disabled={!available || savingGroup} onChange={event => {
            setGroupDraft(null);
            setGroupError('');
            setGroupStatus('');
            onGroupChange(event.target.value);
          }}>
          <option value="">Choose a Sensor Group</option>
          {groupId && !group && <option value={groupId}>{loading ? 'Loading saved group…' : 'Unavailable group (' + groupId + ')'}</option>}
          {groups.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </div>
      <Button type="button" variant="outline" size="sm" className="h-8" disabled={!available || savingGroup}
        onClick={() => { setGroupError(''); setGroupStatus(''); setGroupDraft({ id: crypto.randomUUID(), name: '', mode: 'create' }); }}>
        <Plus aria-hidden="true" className="size-3.5" /> New Sensor Group
      </Button>
      {group && <Button type="button" variant="outline" size="sm" className="h-8" disabled={!available || savingGroup}
        onClick={() => { setGroupError(''); setGroupStatus(''); setGroupDraft({ id: group.id, name: group.name, mode: 'rename' }); }}>
        <Pencil aria-hidden="true" className="size-3.5" /> Rename Group
      </Button>}
    </div>
    {groupDraft && <div className="space-y-2 rounded border p-2">
      <Label htmlFor="scenario-goal-group-name">Group Name</Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input id="scenario-goal-group-name" className="max-w-sm" value={groupDraft.name} disabled={savingGroup} maxLength={80}
          onChange={event => setGroupDraft({ ...groupDraft, name: event.target.value })} />
        <Button type="button" variant="success" size="sm" disabled={savingGroup || !available || !groupDraft.name.trim()}
          onClick={() => void saveGroup()}>{savingGroup ? 'Saving Group…' : 'Save Group'}</Button>
        <Button type="button" variant="outline" size="sm" disabled={savingGroup} onClick={() => { setGroupDraft(null); setGroupError(''); }}>Cancel Group Edit</Button>
      </div>
      {groupError && <p role="alert" className="text-destructive">{groupError}</p>}
    </div>}
    {groupStatus && <p role="status" className="text-muted-foreground">{groupStatus}</p>}
    {loading ? <p role="status" className="text-muted-foreground">Loading Project Goal Sensors…</p>
      : error ? <p className="text-muted-foreground">Refresh Goal Setup to check the group and counters.</p>
        : !group ? <p className="text-muted-foreground">Choose the Project group that contains the field’s goal counters.</p>
          : <>
            <div className="space-y-1 rounded border p-2">
              <h3 className="font-medium">Goal Sensors · {goals.length}</h3>
              {goals.length < 2 && <p className="text-amber-700 dark:text-amber-300">Add two movable-ball entry counters in this group to open the field guide.</p>}
              {!!goals.length && <ul className="divide-y divide-border">
                {goals.map(goal => <li key={sensorMemberKey(goal)} className="flex flex-wrap items-center justify-between gap-x-2 py-1">
                  <span className="break-words">{goal.name}</span><span className="break-words text-muted-foreground">{goal.ownerName}</span>
                </li>)}
              </ul>}
            </div>
            <div className="space-y-1 rounded border p-2">
              <h3 className="font-medium">Simulation Goal Observations</h3>
              {!simulationIds.length && <p className="text-muted-foreground">Add kicking Simulations to check their Goal observations.</p>}
              {readAssignments && !currentAssignments && <p role="status" className="text-muted-foreground">Checking saved Goal observations…</p>}
              {readAssignments && currentAssignments?.error && <p role="alert" className="text-destructive">{currentAssignments.error}</p>}
              {readAssignments && currentAssignments?.rows && !assignments.length && selectedIds.size > newMembers && <p className="text-muted-foreground">The selected saved Simulations have no Kick Actions to check.</p>}
              {!!assignments.length && <ul className="divide-y divide-border">
                {assignments.map(row => {
                  const character = activeMarkers.find(marker => marker.markerType === 'characters' && marker.markerId === row.actorMarkerId);
                  const ready = Boolean(character && row.complete);
                  return <li key={row.simulationId} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                    <div className="min-w-0 break-words">
                      <span className="font-medium">{character?.name ?? row.simulationName ?? 'Simulation #' + row.simulationId}</span>
                      <p className={'flex items-start gap-1 ' + (ready ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300')}>
                        {ready ? <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0" /> : <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />}
                        {ready ? row.counters.map(counter => counter.name).join(' · ') : !row.simulationName ? 'Simulation unavailable.' : !character ? 'Character unavailable.' : 'Select two Goal Sensors in Target Sensors.'}
                      </p>
                    </div>
                    {row.simulationName && <Button asChild variant="outline" size="sm" className="h-7">
                      <Link href={'/admin/threed/simulations/' + row.simulationId} target="_blank" rel="noopener">
                        Edit Simulation<span className="sr-only"> {row.simulationName} (opens in a new tab)</span>
                      </Link>
                    </Button>}
                  </li>;
                })}
              </ul>}
              {newMembers > 0 && <p className="text-muted-foreground">Save the Scenario to check newly added Simulations.</p>}
            </div>
          </>}
  </section>;
}
