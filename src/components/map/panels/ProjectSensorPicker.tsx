'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useSensorGroups } from '@/components/threed/physics/SensorGroupsWorkspace';
import type { RuntimeMarker } from '@/libraries/types/map';
import { MAX_SENSOR_COUNT, readPhysicsSensorCuboids } from '@/libraries/services/threed/physics/sensor-cuboid-core';
import { physicsSensorOwnerId } from '../details/physics-sensor-owner';

export function ProjectSensorPicker({ markers, preferredIds, initialGroupId, disabled, onClose, onConfigure }: {
  markers: readonly RuntimeMarker[];
  preferredIds: readonly string[];
  initialGroupId: string;
  disabled: boolean;
  onClose: () => void;
  onConfigure: (marker: RuntimeMarker, groupId: string) => void;
}) {
  const workspace = useSensorGroups();
  const owners = markers.filter(marker => marker.isActive && marker.isVisible !== false && physicsSensorOwnerId(marker) !== null)
    .map(marker => ({ marker, atCapacity: readPhysicsSensorCuboids(marker.metadata).length >= MAX_SENSOR_COUNT }));
  const [ownerId, setOwnerId] = useState(() => preferredIds.find(id => owners.some(owner => owner.marker.id === id && !owner.atCapacity)) ?? '');
  const [groupId, setGroupId] = useState(initialGroupId);
  const owner = owners.find(item => item.marker.id === ownerId && !item.atCapacity);
  const groups = workspace?.groups ?? [];
  const unavailableGroup = !!groupId && !groups.some(group => group.id === groupId);
  const ready = Boolean(owner && !disabled && (!groupId || (!workspace?.loading && !unavailableGroup)));

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="threed-workspace-panel threed-toolbar-dropdown-surface sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Add Physics Sensor</DialogTitle>
        <DialogDescription>Choose the placed asset that will own the sensor. For soccer goals, choose the field or a goal Model.</DialogDescription>
      </DialogHeader>
      <div className="space-y-3 text-xs">
        <div className="space-y-1.5">
          <Label htmlFor="scene-sensor-owner">Attach to Asset</Label>
          <select id="scene-sensor-owner" className="w-full rounded-md border bg-background px-2 py-2" value={owner ? ownerId : ''}
            onChange={event => setOwnerId(event.target.value)}>
            <option value="">Choose a placed asset</option>
            {owners.map(({ marker, atCapacity }) => <option key={marker.id} value={marker.id} disabled={atCapacity}>
              {marker.name}{atCapacity && ' (Sensor limit reached)'}
            </option>)}
          </select>
          {!owners.length && <p className="text-muted-foreground">Place a Model or another supported asset in the Scene to add its first sensor.</p>}
          {!!owners.length && owners.every(item => item.atCapacity) && <p className="text-muted-foreground">All eligible assets have reached their Sensor limit.</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="scene-sensor-group">Sensor Group</Label>
          <select id="scene-sensor-group" className="w-full rounded-md border bg-background px-2 py-2" value={groupId}
            onChange={event => setGroupId(event.target.value)}>
            <option value="">Ungrouped</option>
            {unavailableGroup && <option value={groupId}>{workspace?.loading ? 'Loading Selected Group' : 'Unavailable group'}</option>}
            {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
          </select>
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
        <Button type="button" variant="success" size="sm" disabled={!ready} onClick={() => { if (owner && ready) onConfigure(owner.marker, groupId); }}>
          Configure Sensor
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
