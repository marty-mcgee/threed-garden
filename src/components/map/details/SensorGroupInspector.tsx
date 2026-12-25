'use client';

import type { CSSProperties } from 'react';
import { Goal, Radio, X } from 'lucide-react';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { useProjectOverlayPosition } from '@/components/map/panels/ProjectOverlayLayout';
import { SceneOverlay } from '@/components/map/panels/SceneOverlay';
import type { RuntimeMarker } from '@/libraries/types/map';
import { readSoccerGoalSensors } from '@/libraries/services/threed/physics/soccer-goal-target';
import { readPhysicsSensorCuboids } from '@/libraries/services/threed/physics/sensor-cuboid-core';
import { SensorGroupEditor, useSensorGroups } from '@/components/threed/physics/SensorGroupsWorkspace';

/** Metadata inspection only: opening this panel does not alter sensor participation. */
export function SensorGroupInspector({ groupId, markers, leftOffsetRem, onClose, onSelectSensor, onSelectGroup, onWatchGroup, editingDisabled }: {
  groupId: string;
  markers: RuntimeMarker[];
  leftOffsetRem: number;
  onClose: () => void;
  onSelectGroup: (id: string) => void;
  onSelectSensor: (marker: RuntimeMarker, sensorId: string | null) => void;
  onWatchGroup: (id: string) => void;
  editingDisabled: boolean;
}) {
  const overlay = useProjectOverlayPosition('sensorGroup');
  const workspace = useSensorGroups();
  const group = workspace?.groups.find(item => item.id === groupId);
  const members = groupId ? markers.flatMap(marker => {
    const goalSensors = readSoccerGoalSensors(marker.type, marker.metadata);
    const cuboids = readPhysicsSensorCuboids(marker.metadata);
    const volume = goalSensors.find(sensor => sensor.id === 'model-volume' && !cuboids.some(cuboid => cuboid.id === sensor.id));
    return [...cuboids, ...(volume ? [volume] : [])].filter(sensor => sensor.groupId === groupId).map(sensor => ({
      marker,
      sensor,
      wholeModel: sensor === volume,
      isGoal: marker.isActive && marker.isVisible !== false && goalSensors.some(goal => goal.id === sensor.id),
    }));
  }) : [];
  const counters = members.filter(member => member.sensor.behavior === 'counter').length;
  return <SceneOverlay
    overlay={overlay}
    label="Sensor Group details"
    moveLabel="Move Sensor Group details"
    resetKey={groupId}
    icon={<Radio aria-hidden="true" className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-300" />}
    heading={group?.name ?? 'New Sensor Group'}
    help={<ModelFieldHelp label="Sensor Groups">Assign sensors to a group from their sensor settings. Open Environment ? Show Sensors to watch entry counts. Group names save immediately; sensor membership saves with the sensor.</ModelFieldHelp>}
    close={
      <button type="button" onClick={onClose} aria-label="Close Sensor Group details" className="rounded p-1 hover:bg-foreground/10"><X className="h-4 w-4" /></button>
    }
    className="threed-workspace-panel threed-details-surface threed-inspector absolute top-[38px] left-[clamp(0px,var(--threed-inspector-left),100%_-_18rem)] z-40 flex max-h-[calc(100%-2.25rem)] w-72 max-w-full flex-col overflow-hidden rounded-lg border border-foreground/15 text-foreground shadow-xl"
    style={{
      '--threed-inspector-left': `${leftOffsetRem}rem`,
      backgroundColor: 'var(--threed-details-background)',
    } as CSSProperties}
  >
    <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-2">
      {group && <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold">Sensors · {members.length}</h3>
          <button type="button" onClick={() => onWatchGroup(groupId)} className="rounded border border-foreground/15 px-2 py-1 text-xs hover:bg-foreground/10">Watch Live Counts</button>
        </div>
        {!!members.length && <p className="mb-2 text-xs text-muted-foreground">{counters} entry {counters === 1 ? 'counter' : 'counters'}</p>}
        <div className="space-y-1">
          {members.map(({ marker, sensor, wholeModel, isGoal }) => <button key={marker.id + ':' + sensor.id} type="button"
            disabled={editingDisabled} onClick={() => onSelectSensor(marker, wholeModel ? null : sensor.id)} className="block w-full rounded border border-foreground/15 p-2 text-left text-xs hover:bg-foreground/10 disabled:opacity-50">
            <span className="flex items-center gap-1.5 font-medium">{isGoal && <Goal aria-hidden="true" className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-300" />}{sensor.name}</span>
            <span className="block text-muted-foreground">{marker.name} · {isGoal ? 'Goal Sensor' : sensor.behavior === 'counter' ? 'Entry Counter' : 'Trigger'}</span>
          </button>)}
        </div>
        {!members.length && <p className="text-xs text-foreground/65">Assign a sensor to this group from its sensor settings.</p>}
      </div>}
      <SensorGroupEditor key={groupId} initialGroupId={groupId} showHelp={false} disabled={editingDisabled} canDelete={!members.length} onSelectGroup={onSelectGroup} />
    </div>
  </SceneOverlay>;
}
