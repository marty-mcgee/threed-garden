'use client';

import type { CSSProperties, Ref } from 'react';
import { Mountain, X } from 'lucide-react';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { DetailsCardSection } from './DetailsCardSection';
import { DetailsSectionScope } from './PersistentDetails';
import { useProjectOverlayPosition } from '../panels/ProjectOverlayLayout';
import { TerrainRemovalAction } from '@/components/threed/terrains/TerrainRemovalAction';
import { TerrainSummary } from '@/components/threed/terrains/TerrainSummary';
import type { ProjectTerrainSurface } from '@/libraries/services/threed/terrains/terrain-core';

export function TerrainDetailsCard({ fitted, surface, savedPlacement, projectId, canEdit, leftOffsetRem, onChange, onChoose, onClose, onSave, saving }: {
  surface: ProjectTerrainSurface;
  fitted?: ProjectTerrainSurface;
  savedPlacement: ProjectTerrainSurface['placement'] | null;
  projectId: string;
  canEdit: boolean;
  leftOffsetRem: number;
  onChange: (surface: ProjectTerrainSurface | null) => void;
  onChoose: () => void;
  onClose: () => void;
  onSave: () => void;
  saving: boolean;
}) {
  const overlay = useProjectOverlayPosition('details');
  const style: CSSProperties = {
    left: `${leftOffsetRem}rem`,
    backgroundColor: 'var(--threed-details-background, rgba(17, 26, 40, 0.5))',
    ...overlay.style,
  };

  return <DetailsSectionScope.Provider value={`${projectId}:terrain:${surface.placement.terrainId}`}>
    <div ref={overlay.ref as Ref<HTMLDivElement>} data-positioned={overlay.style ? 'true' : undefined} className="flex flex-col threed-workspace-panel threed-details-surface threed-inspector absolute top-[38px] z-40 max-h-[calc(100%-38px)] w-[min(18rem,calc(100vw-1.5rem))] overflow-hidden rounded-lg border border-foreground/15 text-foreground shadow-xl pointer-events-auto [scrollbar-width:thin]" style={style}>
      <div {...overlay.handle} aria-label="Move Terrain DetailsCard" className={`${overlay.handle.className} shrink-0 flex items-start justify-between gap-2 border-b border-foreground/10 px-3 py-3`}>
        <div className="flex min-w-0 items-center gap-2"><Mountain aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-500" /><strong className="min-w-0 break-words text-sm">{surface.name}</strong><ModelFieldHelp label="Terrain DetailsCard">Choose a saved revision and Save Project to retain the assignment. Edit the surface and placement in Admin Terrains.</ModelFieldHelp></div>
        <button type="button" onClick={onClose} aria-label="Close Terrain DetailsCard" className="flex h-7 w-7 shrink-0 items-center justify-center rounded hover:bg-foreground/10"><X className="h-4 w-4" /></button>
      </div>
      <div className="min-h-0 overflow-y-auto px-2 pb-2 text-xs">
        <DetailsCardSection title="Terrain summary" defaultOpen>
          <TerrainSummary surface={fitted ?? surface} savedPlacement={savedPlacement} checkLatest={canEdit} />
        </DetailsCardSection>
        <DetailsCardSection title="Terrain information">
          <p>Project Models remain separate. Set a flat Model platform above the Terrain with that Model&apos;s placement controls, then save the Project to retain both.</p>
          {canEdit && <a href={`/admin/threed/terrains/${surface.placement.terrainId}`} target="_blank" rel="noopener noreferrer" className="inline-block underline">Edit Terrain definition in Admin<span className="sr-only"> (opens in a new tab)</span></a>}
        </DetailsCardSection>
        {canEdit && <div className="mt-3 flex flex-wrap gap-2 border-t border-foreground/10 pt-3">
          <button type="button" disabled={saving} onClick={onSave} className="rounded bg-emerald-700 px-2 py-1.5 text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save Project'}</button>
          <button type="button" disabled={saving} onClick={onChoose} className="rounded border px-2 py-1.5">Compare or change Terrain</button>
          <TerrainRemovalAction disabled={saving} onRemove={() => { onChange(null); onClose(); }} className="rounded border px-2 py-1.5" />

        </div>}
      </div>
    </div>
  </DetailsSectionScope.Provider>;
}
