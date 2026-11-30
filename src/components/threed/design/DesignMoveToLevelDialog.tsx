'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { INCH, type DesignLevel } from '@/libraries/services/threed/design/document';
import type { DesignOpeningPlacement } from '@/libraries/services/threed/design/object-properties';

interface DesignOpeningDestination {
  id: string;
  levelId: string;
  label: string;
  along: number;
  across?: number;
}

export interface DesignHostedOpeningMove {
  id: string;
  label: string;
  hostType: 'Wall' | 'Roof';
  hosts: DesignOpeningDestination[];
}

interface Props {
  levels: DesignLevel[];
  sourceLevelIds: ReadonlySet<string>;
  selectionCount: number;
  units: 'imperial' | 'metric';
  newLevel?: DesignLevel;
  openingMove?: DesignHostedOpeningMove;
  onClose: () => void;
  onMove: (destination: string | DesignLevel, target?: DesignOpeningPlacement) => void;
}

// The space keeps this option distinct from any Level ID in a Design document.
const newLevelOption = 'New Level';

export function DesignMoveToLevelDialog({ levels, sourceLevelIds, selectionCount, units, newLevel, openingMove, onClose, onMove }: Props) {
  const destinations = levels.filter(level => sourceLevelIds.size !== 1 || !sourceLevelIds.has(level.id));
  const canAdd = newLevel !== undefined && levels.length < 20;
  const factor = units === 'metric' ? .01 : INCH;
  const suffix = units === 'metric' ? 'cm' : 'in';
  const [destination, setDestination] = useState(!destinations.length && canAdd ? newLevelOption : '');
  const [name, setName] = useState(newLevel?.name ?? '');
  const [elevation, setElevation] = useState(newLevel ? String(Number((newLevel.elevation / factor).toFixed(6))) : '');
  const [hostId, setHostId] = useState('');
  const [along, setAlong] = useState('');
  const [across, setAcross] = useState('');
  const [error, setError] = useState('');
  const hostType = openingMove?.hostType;
  const onRoof = hostType === 'Roof';
  const alongLabel = onRoof ? 'Along Roof' : 'Offset along Wall';
  const availableHosts = openingMove?.hosts.filter(host => host.levelId === destination);
  const selectedHost = availableHosts?.find(host => host.id === hostId);
  const positionValid = selectedHost && along.trim() && Number.isFinite(Number(along))
    && (onRoof ? across.trim() && Number.isFinite(Number(across)) : Number(along) >= 0);
  const creating = destination === newLevelOption;
  const canMove = creating
    ? canAdd && Boolean(name.trim() && elevation.trim()) && Number.isFinite(Number(elevation))
    : destinations.some(level => level.id === destination)
      && (!openingMove || Boolean(positionValid));

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent layerClassName="z-[5100]" className="threed-workspace-panel threed-scene-panel-surface max-h-[calc(100dvh-2rem)] overflow-y-auto" onKeyDown={event => event.stopPropagation()}>
      <DialogHeader>
        <DialogTitle>Move to Level</DialogTitle>
        <DialogDescription>
          {openingMove
            ? `Choose a ${hostType} on another Level for the ${openingMove.label}. Adjust its position on the destination ${hostType}.`
            : <>Move {selectionCount === 1 ? 'the selected object' : `${selectionCount} selected objects`}. X and Z stay in place. Each object keeps its height relative to its Level.</>}
        </DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        if (!canMove) return;
        try {
          const level = creating && newLevel ? { ...newLevel, name: name.trim(), elevation: Number(elevation) * factor } : destination;
          const placement = selectedHost ? (onRoof
            ? { roofId: selectedHost.id, along: Number(along) * factor, across: Number(across) * factor }
            : { wallId: selectedHost.id, offset: Number(along) * factor }) : undefined;
          onMove(level, placement);
          onClose();
        } catch (error) {
          setError(error instanceof Error ? error.message : 'Unable to move the selected objects.');
        }
      }}>
        <label className="block space-y-1 text-sm">
          <span>Destination Level</span>
          <select aria-label="Destination Level" className="h-9 w-full rounded-md border border-input bg-background px-3" value={destination} onChange={event => {
            setDestination(event.target.value);
            setHostId('');
            setAlong('');
            setAcross('');
            setError('');
          }}>
            <option value="" disabled>Choose a Level</option>
            {destinations.map(level => <option key={level.id} value={level.id}>{level.name}</option>)}
            {canAdd && <option value={newLevelOption}>New Level</option>}
          </select>
        </label>
        {openingMove && availableHosts && destination && (availableHosts.length ? <>
          <label className="block space-y-1 text-sm">
            <span>Destination {hostType}</span>
            <select aria-label={`Destination ${hostType}`} className="h-9 w-full rounded-md border border-input bg-background px-3" value={hostId} onChange={event => {
              const host = availableHosts.find(item => item.id === event.target.value);
              setHostId(event.target.value);
              setAlong(host ? String(Number((host.along / factor).toFixed(6))) : '');
              setAcross(host?.across !== undefined ? String(Number((host.across / factor).toFixed(6))) : '');
              setError('');
            }}>
              <option value="" disabled>Choose a {hostType}</option>
              {availableHosts.map(host => <option key={host.id} value={host.id}>{host.label}</option>)}
            </select>
          </label>
          {selectedHost && <div className={onRoof ? 'grid gap-3 sm:grid-cols-2' : undefined}>
            <label className="block space-y-1 text-sm">
              <span>{alongLabel} ({suffix})</span>
              <Input aria-label={`${alongLabel} (${suffix})`} type="number" min={onRoof ? undefined : 0} step="any" required value={along} onChange={event => {
                setAlong(event.target.value);
                setError('');
              }} />
            </label>
            {onRoof && <label className="block space-y-1 text-sm">
              <span>Across Roof ({suffix})</span>
              <Input aria-label={`Across Roof (${suffix})`} type="number" step="any" required value={across} onChange={event => {
                setAcross(event.target.value);
                setError('');
              }} />
            </label>}
          </div>}
        </> : <p className="text-sm text-muted-foreground">Add a {hostType} on this Level before moving the {openingMove.label} here.</p>)}
        {openingMove && !destinations.length && <p className="text-sm text-muted-foreground">Add a {hostType} on another Level to move this {openingMove.label}.</p>}
        {creating && <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-sm">
            <span>New Level name</span>
            <Input aria-label="New Level name" maxLength={60} required value={name} onChange={event => setName(event.target.value)} />
          </label>
          <label className="block space-y-1 text-sm">
            <span>New Level elevation ({suffix})</span>
            <Input aria-label={`New Level elevation (${suffix})`} type="number" step="any" required value={elevation} onChange={event => setElevation(event.target.value)} />
          </label>
        </div>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!canMove}>Move Objects</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
