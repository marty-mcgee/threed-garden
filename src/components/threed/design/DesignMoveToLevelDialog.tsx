'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { INCH, type DesignLevel } from '@/libraries/services/threed/design/document';

interface Props {
  levels: DesignLevel[];
  sourceLevelIds: ReadonlySet<string>;
  selectionCount: number;
  units: 'imperial' | 'metric';
  newLevel: DesignLevel;
  onClose: () => void;
  onMove: (destination: string | DesignLevel) => void;
}

// The space keeps this option distinct from any Level ID in a Design document.
const newLevelOption = 'New Level';

export function DesignMoveToLevelDialog({ levels, sourceLevelIds, selectionCount, units, newLevel, onClose, onMove }: Props) {
  const destinations = levels.filter(level => sourceLevelIds.size !== 1 || !sourceLevelIds.has(level.id));
  const canAdd = levels.length < 20;
  const factor = units === 'metric' ? .01 : INCH;
  const suffix = units === 'metric' ? 'cm' : 'in';
  const [destination, setDestination] = useState(!destinations.length && canAdd ? newLevelOption : '');
  const [name, setName] = useState(newLevel.name);
  const [elevation, setElevation] = useState(String(Number((newLevel.elevation / factor).toFixed(6))));
  const [error, setError] = useState('');
  const creating = destination === newLevelOption;
  const canMove = creating
    ? canAdd && Boolean(name.trim() && elevation.trim()) && Number.isFinite(Number(elevation))
    : destinations.some(level => level.id === destination);

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent layerClassName="z-[5100]" className="threed-workspace-panel threed-scene-panel-surface max-h-[calc(100dvh-2rem)] overflow-y-auto" onKeyDown={event => event.stopPropagation()}>
      <DialogHeader>
        <DialogTitle>Move to Level</DialogTitle>
        <DialogDescription>
          Move {selectionCount === 1 ? 'the selected object' : `${selectionCount} selected objects`}. X and Z stay in place. Each object keeps its height relative to its Level.
        </DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        if (!canMove) return;
        try {
          onMove(creating ? { ...newLevel, name: name.trim(), elevation: Number(elevation) * factor } : destination);
          onClose();
        } catch (error) {
          setError(error instanceof Error ? error.message : 'Unable to move the selected objects.');
        }
      }}>
        <label className="block space-y-1 text-sm">
          <span>Destination Level</span>
          <select aria-label="Destination Level" className="h-9 w-full rounded-md border border-input bg-background px-3" value={destination} onChange={event => {
            setDestination(event.target.value);
            setError('');
          }}>
            <option value="" disabled>Choose a Level</option>
            {destinations.map(level => <option key={level.id} value={level.id}>{level.name}</option>)}
            {canAdd && <option value={newLevelOption}>New Level</option>}
          </select>
        </label>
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
