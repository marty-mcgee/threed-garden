'use client';

import { useRef, useState } from 'react';
import { TriangleAlert, MountainSnow } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { maxTerrainGridSize, maxTerrainReliefM, terrainSaveGridError, type TerrainDefinition } from '@/libraries/services/threed/terrains/terrain-core';
import { TerrainHelp } from './TerrainHelp';
import { regenerateTerrain, terrainGenerationDraft, validateGenerationDraft, type TerrainGenerationDraft } from './terrain-generation';

interface Props {
  definition: TerrainDefinition;
  disabled: boolean;
  onGenerate: (next: TerrainDefinition) => void;
}

export function TerrainGenerationDialog({ definition, disabled, onGenerate }: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  const [draft, setDraft] = useState<TerrainGenerationDraft | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const validation = draft ? validateGenerationDraft(draft) : '';
  const gridWarning = draft && !validation ? terrainSaveGridError(Number(draft.columns), Number(draft.rows)) : '';

  function changeOpen(open: boolean) {
    setDraft(open ? terrainGenerationDraft(definition) : null);
    setConfirming(false);
    setError('');
  }

  function confirmGeneration() {
    if (!draft || !confirming || disabled || validation) return;
    try {
      onGenerate(regenerateTerrain(definition, draft));
      changeOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not generate Terrain.');
      setConfirming(false);
    }
  }

  function field(key: keyof TerrainGenerationDraft, label: string, help: string, step: number, min?: number, max?: number) {
    return <label className="grid min-w-0 gap-1 text-xs font-medium">
      <TerrainHelp content={help}>
        <span tabIndex={0} className="w-fit cursor-help rounded-sm focus-visible:outline focus-visible:outline-1">{label}</span>
      </TerrainHelp>
      <Input type="number" className="h-8 text-sm" min={min} max={max} step={step} value={draft?.[key] ?? ''} onChange={event => {
        const value = event.target.value;
        setDraft(current => current && {
          ...current,
          [key]: value,
        });
        setError('');
      }} />
    </label>;
  }

  return <Dialog open={draft !== null} onOpenChange={changeOpen}>
    <DialogTrigger asChild>
      <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" disabled={disabled}>
        <MountainSnow className="size-3.5" />Generate Terrain
      </Button>
    </DialogTrigger>
    {draft && <DialogContent
      role={confirming ? 'alertdialog' : 'dialog'}
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
      onOpenAutoFocus={event => {
        event.preventDefault();
        title.current?.focus();
      }}
    >
      {confirming ? <>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <TriangleAlert className="size-5" />Destructive Edit
          </DialogTitle>
          <DialogDescription className="text-left text-foreground">
            Generating Terrain will replace the current base heights, including any imported grades, with a new {draft.columns} × {draft.rows} grid covering {draft.width} × {draft.length} m.
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Existing brush strokes and drawings will be replayed on the new base. Saved revisions stay unchanged. {gridWarning || 'Use Save Changes to keep the result.'}
        </p>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline" autoFocus>Cancel</Button></DialogClose>
          <Button type="button" variant="destructive" disabled={disabled} onClick={confirmGeneration}>Replace base</Button>
        </DialogFooter>
      </> : <>
        <DialogHeader>
          <DialogTitle ref={title} tabIndex={-1} className="outline-none">Generate Terrain</DialogTitle>
          <DialogDescription>
            Set up the base height grid. You’ll review the replacement before it changes the Terrain.
          </DialogDescription>
        </DialogHeader>
        <form noValidate className="grid gap-4" onSubmit={event => {
          event.preventDefault();
          if (!disabled && !validation) setConfirming(true);
        }}>
          <fieldset className="grid grid-cols-2 gap-3">
            <legend className="mb-2 text-sm font-semibold">Landscape</legend>
            {field('seed', 'Seed', 'The same seed and settings reproduce the same base.', 1)}
            {field('reliefM', 'Relief height (m)', 'Zero creates a flat base. Larger values increase the height of hills.', 0.1, 0, maxTerrainReliefM)}
            {field('hillSize', 'Hill size', 'Larger values make wider hills.', 0.1, 0.5, 4)}
            {field('detailPercent', 'Surface detail (%)', 'Controls fine variations in the generated heights.', 5, 0, 100)}
            {field('smoothingM', 'Smoothing radius (m)', 'Use zero for no smoothing. Values above the grid spacing soften transitions. The sculpting brush has its own radius.', 0.01, 0, 1000)}
          </fieldset>
          <fieldset className="grid grid-cols-2 gap-3 border-t pt-2">
            <legend className="pr-2 text-sm font-semibold">Base grid</legend>
            {field('width', 'Base width (m)', 'Sets the base width. Imported map placement stays unchanged.', 0.01, 0.01, 1000)}
            {field('length', 'Base length (m)', 'Sets the base length. Imported map placement stays unchanged.', 0.01, 0.01, 1000)}
            {field('columns', 'Columns', 'More samples across the width increase detail and storage size.', 1, 2, maxTerrainGridSize)}
            {field('rows', 'Rows', 'More samples along the length increase detail and storage size.', 1, 2, maxTerrainGridSize)}
            {gridWarning && <p role="status" className="col-span-full text-destructive">{gridWarning}</p>}
          </fieldset>
          {validation || error
            ? <p role="alert" className="text-sm text-destructive">{validation || error}</p>
            : <p className="text-xs tabular-nums text-muted-foreground">
              Grid spacing {(Number(draft.width) / (Number(draft.columns) - 1)).toFixed(2)} × {(Number(draft.length) / (Number(draft.rows) - 1)).toFixed(2)} m
            </p>}
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">Cancel</Button></DialogClose>
            <Button type="submit" variant="success" disabled={disabled || Boolean(validation)}>Generate</Button>
          </DialogFooter>
        </form>
      </>}
    </DialogContent>}
  </Dialog>;
}
