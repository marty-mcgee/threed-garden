'use client';

import { createPortal } from 'react-dom';
import { UserRound, Loader2, X } from 'lucide-react';

import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Button } from '@/components/ui/button';
import type { ThreeDCharacterLibraryItem } from '@/libraries/types/threed';

interface ThreeDModuleOption {
  id: number;
  name: string;
}

interface ThreeDCharacterLibraryPanelProps {
  isOpen: boolean;
  dockHost?: HTMLDivElement | null;
  projectModules: ThreeDModuleOption[];
  selectedModuleId: number | null;
  onSelectedModuleChange: (moduleId: number) => void;
  characters: ThreeDCharacterLibraryItem[];
  placedCharacterIds: ReadonlySet<number>;
  loading: boolean;
  placing: boolean;
  fromProjectTour?: boolean;
  fromProjectAssets?: boolean;
  onRetry?: () => void;
  placementCharacter: ThreeDCharacterLibraryItem | null;
  onSelectCharacter: (character: ThreeDCharacterLibraryItem) => void;
  onDuplicateCharacter: (character: ThreeDCharacterLibraryItem) => void;
  onCancelPlacement: () => void;
  onClose: () => void;
}

export function ThreeDCharacterLibraryPanel({
  isOpen,
  dockHost,
  projectModules,
  selectedModuleId,
  onSelectedModuleChange,
  characters,
  placedCharacterIds,
  loading,
  placing,
  fromProjectTour,
  fromProjectAssets,
  onRetry,
  placementCharacter,
  onSelectCharacter,
  onDuplicateCharacter,
  onCancelPlacement,
  onClose,
}: ThreeDCharacterLibraryPanelProps) {
  if (!isOpen) return null;

  const panel = (
    <div className="threed-workspace-panel threed-scene-panel-surface absolute bottom-0 left-0 top-[38px] z-40 flex threed-scene-sidebar-size flex-col overflow-hidden rounded-md border p-3 shadow-xl backdrop-blur-md" role="region" aria-label="ThreeD Character Library" style={dockHost ? { position: 'relative', top: 0, height: '100%' } : undefined}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2"><UserRound aria-hidden="true" className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-300" /><h2 className="text-sm font-semibold">ThreeD Character Library</h2><ModelFieldHelp label="ThreeD Character Library">Place one of your Characters or duplicate a public Character, then choose its spawn location in the Scene.</ModelFieldHelp></div>
        <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label="Close Character Library" disabled={placing} onClick={onClose}>
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      {(fromProjectTour || fromProjectAssets) && (
        <Button type="button" variant="outline" size="sm" className="mb-2 self-start text-xs" disabled={placing} onClick={onClose}>
          {fromProjectAssets ? 'Back to Project Assets' : 'Back to Project Tour'}
        </Button>
      )}

      {projectModules.length > 1 && (
        <label className="mb-2 block text-xs">
          <span className="mb-1 block text-muted-foreground">ThreeD Module</span>
          <select
            className="h-8 w-full min-w-0 max-w-full rounded-md border bg-background px-2 text-xs"
            value={selectedModuleId ?? ''}
            disabled={placing}
            onChange={(event) => onSelectedModuleChange(Number(event.target.value))}
          >
            {projectModules.map((module) => (
              <option key={module.id} value={module.id}>{module.name}</option>
            ))}
          </select>
        </label>
      )}

      {placementCharacter && (
        <div className="mb-2 flex flex-wrap items-center justify-end gap-2 rounded border border-violet-500/40 [&>span]:w-full [&>span]:break-words [&>span]:[overflow-wrap:anywhere] bg-violet-500/10 p-2 text-xs">
          <span>
            Placing <strong>{placementCharacter.name}</strong>
            {' '}with {placementCharacter.libraryAccess.runtime} runtime
            {placing ? '…' : ' — click the ground'}
          </span>
          <Button type="button" variant="outline" size="sm" className="h-6 text-[10px]" disabled={placing} onClick={onCancelPlacement}>
            Cancel
          </Button>
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain pr-1">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading Characters…
          </div>
        ) : onRetry ? (
          <div className="space-y-2 py-6 text-center text-xs">
            <p role="alert">Unable to load the Character Library.</p>
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>Retry</Button>
          </div>
        ) : characters.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            No eligible Character Library items are available. Character models must be active and classified for Character use.
          </p>
        ) : characters.map((character) => {
          const isPlaced = placedCharacterIds.has(Number(character.id));
          return (
            <div key={character.id} className="flex items-center gap-2 rounded border p-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-violet-500/10 text-violet-600">
                {character.libraryAccess.runtime === 'ecctrl' ? '🎮' : '🧚'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="break-words text-xs font-medium [overflow-wrap:anywhere]">{character.name}</div>
                <div className="text-[10px] uppercase text-muted-foreground">
                  {fromProjectTour
                    ? character.libraryAccess.runtime === 'ecctrl' ? 'Playable' : 'Autonomous'
                    : character.canManage ? character.libraryAccess.runtime : 'Public'} · {character.type ?? 'character'}
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                className="h-7 text-xs"
                disabled={!selectedModuleId || placing || isPlaced}
                onClick={() => character.canManage ? onSelectCharacter(character) : onDuplicateCharacter(character)}
              >
                {isPlaced ? 'Placed' : character.canManage ? 'Place' : 'Duplicate'}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
  return dockHost ? createPortal(panel, dockHost) : panel;
}
