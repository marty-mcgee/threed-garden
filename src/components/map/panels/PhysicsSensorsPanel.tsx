'use client';
import { BookOpen, Goal, Plus, Radio, RotateCcw, X } from 'lucide-react';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Button } from '@/components/ui/button';
import type { useProjectOverlayPosition } from './ProjectOverlayLayout';
import { sensorMemberKey, type SensorMember, type SensorCounterState } from '@/libraries/services/threed/physics/sensor-counter-core';

export interface PhysicsSensorSetupActions {
  disabled: boolean;
  addSensor: (groupId?: string) => void;
  newGroup: () => void;
  openScenarios: () => void;
}

interface PhysicsSensorsPanelProps {
  setup?: PhysicsSensorSetupActions;
  counterGroupId?: string;
  sensorsOverlay: ReturnType<typeof useProjectOverlayPosition>;
  visibleCounterGroups: readonly (readonly [string, { name: string; members: readonly SensorMember[] }])[];
  counterGroupName?: string;
  onClearFilter?: () => void;
  clearFilterLabel?: string;
  sensorCounterState: SensorCounterState;
  resetSensorCounterState: () => void;
  onClose: () => void;
}

/** Rendering only: subscriptions, counts and overlay position remain Scene-owned. */
export function PhysicsSensorsPanel({ sensorsOverlay, visibleCounterGroups, counterGroupId, counterGroupName, onClearFilter, clearFilterLabel, sensorCounterState, resetSensorCounterState, onClose, setup }: PhysicsSensorsPanelProps) {
  return (
    <section ref={sensorsOverlay.ref} style={sensorsOverlay.style} data-scene-hover-obstacle aria-label="Physics Sensors" className="threed-workspace-panel threed-scene-panel-surface absolute right-0 top-10 z-50 flex max-h-[calc(100%_-_4rem)] w-72 max-w-full flex-col overflow-hidden rounded-lg border border-foreground/15 text-xs text-foreground shadow-xl backdrop-blur-md">
      <header {...sensorsOverlay.handle} className={`${sensorsOverlay.handle.className} flex shrink-0 items-center justify-between gap-2 px-3 py-2`}>
        <div className="flex items-center gap-2"><h2 className="flex items-center gap-2 text-sm font-semibold"><Radio aria-hidden="true" className="h-4 w-4 text-cyan-600 dark:text-cyan-300" />Physics Sensors</h2><span data-overlay-control><ModelFieldHelp label="Physics Sensors">Counts continue while this panel is closed. Save Project to keep them after reload. Reset All Counts applies across the Project.</ModelFieldHelp></span></div>
        <div className="flex shrink-0 items-center gap-1"><button type="button" disabled={!visibleCounterGroups.length} onClick={resetSensorCounterState} aria-label="Reset All Counts" title="Reset All Counts" className="rounded p-1 text-foreground/70 hover:bg-foreground/10 disabled:opacity-40"><RotateCcw className="h-4 w-4" /></button><button type="button" onClick={onClose} aria-label="Close Physics Sensors" className="rounded p-1 text-foreground/70 hover:bg-foreground/10"><X className="h-4 w-4" /></button></div>
      </header>
      <div className="min-h-0 space-y-2 overflow-y-auto overscroll-contain px-3 pb-3 [scrollbar-width:thin]">
        {counterGroupName && <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-cyan-500/25 px-2 py-1.5">
          <span className="break-words font-medium">{counterGroupName}</span>
          {onClearFilter && <button type="button" onClick={onClearFilter} className="underline underline-offset-2">{clearFilterLabel}</button>}
        </div>}
        {!visibleCounterGroups.length && <p className="text-foreground/65">{counterGroupName
          ? 'No entry counters in this group.'
          : 'No entry counters configured for this Scene.'}</p>}
        {setup && <div className="flex flex-wrap gap-1.5" data-overlay-control>
          <Button type="button" variant="success" size="sm" className="h-7 gap-1 px-2 text-xs" disabled={setup.disabled}
            onClick={() => setup.addSensor(counterGroupId || undefined)}><Plus aria-hidden="true" className="size-3.5" /> Add Physics Sensor</Button>
          <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" disabled={setup.disabled}
            onClick={setup.newGroup}>New Sensor Group</Button>
        </div>}
        {visibleCounterGroups.map(([id, group]) => <details key={id} open className="rounded border border-foreground/10 p-2">
          <summary className="cursor-pointer text-foreground/80">{counterGroupName ? 'Entry Counts' : group.name}</summary>
          <div className="mt-2 space-y-1">{group.members.map(member => <div key={sensorMemberKey(member)} className="flex items-start justify-between gap-3">
            <span className="min-w-0 break-words">{member.name}</span>
            <span className="shrink-0 tabular-nums">{sensorCounterState.counts[sensorMemberKey(member)] ?? 0}</span>
          </div>)}</div>
        </details>)}
        <details className="rounded border border-foreground/10 p-2">
          <summary className="cursor-pointer font-medium"><Goal aria-hidden="true" className="mr-1 inline size-3.5 text-cyan-600 dark:text-cyan-300" /> Soccer Goal Walkthrough</summary>
          <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-muted-foreground">
            <li>Create a Sensor Group, then add a Physics Sensor to the field or a goal Model. Select the same group for both goals.</li>
            <li>Choose <strong>Count Entries</strong> and <strong>Movable Balls</strong>. Use <strong>Place Sensor</strong> to pick the goal mouth in 3D. Set its width, height, and depth to cover the opening, then select <strong>Save Sensor</strong>. Repeat for the opposite goal.</li>
            <li>Roll the ball through each goal and check its count here. For a one-way counter, set <strong>Accepted Travel Direction</strong> from the field into the net.</li>
            <li>Choose the group in the Scenario. For saved Simulation Results, select both goal sensors under <strong>Target Sensors</strong> in each Simulation. To aim a kick, choose <strong>Towards</strong> or <strong>Away From</strong> on the Kick action and select the goal sensor.</li>
          </ol>
          {setup && <Button type="button" variant="outline" size="sm" className="mt-2 h-7 gap-1 px-2 text-xs" onClick={setup.openScenarios}>
            <BookOpen aria-hidden="true" className="size-3.5" /> Open Scenarios
          </Button>}
        </details>
        <details className="rounded border border-foreground/10 p-2">
          <summary className="cursor-pointer font-medium">Sensor Rules</summary>
          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-muted-foreground">
            <li><strong>Trigger</strong> reports an entry or exit. <strong>Count Entries</strong> also adds a live count for each accepted entry.</li>
            <li>The detection filter picks which bodies qualify. A one-way sensor also checks the travel direction.</li>
            <li>A body has to exit before it can count again. Sensor Groups organize the readings and supply the choices for Simulation reports.</li>
          </ul>
        </details>
      </div>
    </section>
  );
}
