'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { INCH, type DesignLevel } from '@/libraries/services/threed/design/document';
import type { MeasurementUnits } from '@/libraries/services/project/measurement-units';

function suggestedName(source: DesignLevel, levels: DesignLevel[]) {
  const base = `Copy of ${source.name}`;
  const names = new Set(levels.map(level => level.name.toLowerCase()));
  let name = base.slice(0, 60);
  for (let n = 2; names.has(name.toLowerCase()); n++) {
    const suffix = ` (${n})`;
    name = base.slice(0, 60 - suffix.length) + suffix;
  }
  return name;
}

interface Props {
  levels: DesignLevel[];
  initialSourceId: string;
  units: MeasurementUnits;
  onCopy: (sourceId: string, name: string, elevation: number) => void;
  onClose: () => void;
}

export function DesignDuplicateLevelDialog({ levels, initialSourceId, units, onCopy, onClose }: Props) {
  const [sourceId, setSourceId] = useState(initialSourceId);
  const [error, setError] = useState('');
  const source = levels.find(level => level.id === sourceId);
  const factor = units === 'metric' ? .01 : INCH;
  const suffix = units === 'metric' ? 'cm' : 'in';
  const suggestedElevation = Math.min(100, (source?.elevation ?? 0) + 108 * INCH);

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent layerClassName="z-[5100]" className="threed-workspace-panel threed-scene-panel-surface max-h-[calc(100dvh-2rem)] overflow-y-auto" onKeyDown={event => event.stopPropagation()}>
      <DialogHeader>
        <DialogTitle>Duplicate Level</DialogTitle>
        <DialogDescription>Copy the Level and its Design objects at the same X and Z positions. Set the elevation for the new Level.</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={event => {
        event.preventDefault();
        if (!source) return;
        const fields = new FormData(event.currentTarget);
        try {
          onCopy(source.id, String(fields.get('name')).trim(), Number(fields.get('elevation')) * factor);
          onClose();
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : 'Unable to duplicate this Level.');
        }
      }}>
        <label className="block space-y-1 text-sm">Source Level
          <select className="h-9 w-full rounded-md border border-input bg-background px-3" value={sourceId}
            onChange={event => { setSourceId(event.target.value); setError(''); }}>
            {levels.map(level => <option key={level.id} value={level.id}>{level.name}</option>)}
          </select>
        </label>
        {source && <div key={source.id} className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-sm">New Level name
            <Input name="name" required maxLength={60} defaultValue={suggestedName(source, levels)} />
          </label>
          <label className="block space-y-1 text-sm">New Level elevation ({suffix})
            <Input name="elevation" type="number" required step="any" defaultValue={Number((suggestedElevation / factor).toFixed(6))} />
          </label>
        </div>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!source}>Duplicate Level</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
