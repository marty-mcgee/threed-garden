'use client';

import { createPortal } from 'react-dom';
import { AssetLibrary } from '@/components/threed/shared/AssetLibrary';

import { Sprout, Loader2, X } from 'lucide-react';

import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlantSummary } from '@/components/threed/plants/PlantSummary';
import { PlantingBedField, PlantSpacingField } from '@/components/threed/plants/PlantingFields';

import type { ThreeDPlantingOption } from '@/libraries/services/threed/plantings/plant-options';
export type { ThreeDPlantingOption };

export interface ThreeDPlantingBedOption {
  id: number;
  name?: string | null;
}

export interface ThreeDPlantingPlacementDraft {
  plantId: string;
  bedId: string;
  quantity: string;
  spacingInches: string;
  modelScale: string;
}

interface ThreeDModuleOption {
  id: number;
  name: string;
}

interface ThreeDPlantingPlacementPanelProps {
  isOpen: boolean;
  dockHost?: HTMLDivElement | null;
  projectModules: ThreeDModuleOption[];
  selectedModuleId: number | null;
  plants: ThreeDPlantingOption[];
  sourceModelName?: string;
  loadFailed?: boolean;
  beds: ThreeDPlantingBedOption[];
  draft: ThreeDPlantingPlacementDraft;
  loadingPlants: boolean;
  placementActive: boolean;
  placing: boolean;
  onSelectedModuleChange: (moduleId: number) => void;
  onDraftChange: (field: keyof ThreeDPlantingPlacementDraft, value: string) => void;
  onBeginPlacement: () => void;
  onCancelPlacement: () => void;
  onClose: () => void;
}

export function ThreeDPlantingPlacementPanel({
  isOpen,
  dockHost,
  projectModules,
  selectedModuleId,
  plants,
  sourceModelName,
  loadFailed,
  beds,
  draft,
  loadingPlants,
  placementActive,
  placing,
  onSelectedModuleChange,
  onDraftChange,
  onBeginPlacement,
  onCancelPlacement,
  onClose,
}: ThreeDPlantingPlacementPanelProps) {
  if (!isOpen) return null;

  const inputsDisabled = placementActive || placing;
  const selectedPlant = !loadingPlants && !loadFailed ? plants.find(plant => String(plant.id) === draft.plantId) : undefined;

  const panel = (
    <div className="threed-workspace-panel threed-scene-panel-surface absolute bottom-0 left-0 top-[38px] z-40 flex threed-scene-sidebar-size flex-col overflow-y-auto overscroll-contain [&>*]:shrink-0 rounded-md border p-3 shadow-xl backdrop-blur-md" role="region" aria-label="ThreeD Planting Placement" style={dockHost ? { position: 'relative', top: 0, left: 0, width: '100%', maxWidth: '100%', height: '100%' } : undefined}>
      <div className="mb-2 flex shrink-0 items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2"><Sprout aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" /><h2 className="text-sm font-semibold">Add ThreeD Planting</h2><ModelFieldHelp label="Add ThreeD Planting">Select a Plant, then choose its location in the ThreeD Scene.</ModelFieldHelp></div>
        <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label="Close Planting Placement" disabled={placing} onClick={onClose}>
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      {projectModules.length > 1 && (
        <label className="mb-2 block text-xs">
          <span className="mb-1 block text-muted-foreground">ThreeD Module</span>
          <select
            className="h-8 w-full min-w-0 max-w-full rounded-md border bg-background px-2 text-xs"
            value={selectedModuleId ?? ''}
            disabled={inputsDisabled || !!sourceModelName}
            onChange={(event) => onSelectedModuleChange(Number(event.target.value))}
          >
            {projectModules.map((module) => (
              <option key={module.id} value={module.id}>{module.name}</option>
            ))}
          </select>
        </label>
      )}

      <div className="grid shrink-0 grid-cols-2 gap-2 text-xs [&>label]:min-w-0">
        <label className="col-span-2">
          {sourceModelName && (
            <span className="mb-2 block text-xs">
              {sourceModelName} stays in place. Choose a separate spot for the Planting to avoid overlap.
            </span>
          )}
          <span className="mb-1 block text-muted-foreground">Plant</span>
          <select
            className="h-8 w-full min-w-0 max-w-full rounded-md border bg-background px-2 text-xs"
            value={draft.plantId}
            disabled={inputsDisabled || loadingPlants}
            onChange={(event) => onDraftChange('plantId', event.target.value)}
          >
            {loadingPlants && <option value="">Loading Plants…</option>}
            {!loadingPlants && !draft.plantId && <option value="">{loadFailed ? 'Plant list unavailable' : plants.length ? 'Choose a Plant' : 'No active Plants available'}</option>}
            {plants.map((plant) => (
              <option key={plant.id} value={plant.id}>
                {plant.commonName}{plant.variety ? ` — ${plant.variety}` : ''}
              </option>
            ))}
          </select>
        </label>
        {!loadingPlants && !loadFailed && plants.length > 0 && (
          <details className="col-span-2 min-w-0 rounded-md border p-2">
            <summary className="cursor-pointer font-medium">Browse Plants</summary>
            <div className="mt-2 max-h-72 overflow-y-auto overscroll-contain">
              <AssetLibrary label="Plants" icon={Sprout} busy={inputsDisabled}
                entries={plants.map(plant => {
                  const selected = String(plant.id) === draft.plantId;
                  return {
                    id: plant.id,
                    name: plant.commonName,
                    thumbnail: plant.thumbnailUrl || plant.imageUrl || plant.model?.thumbnailUrl,
                    personal: true,
                    detail: [plant.variety, plant.scientificName, plant.model?.modelName].filter(Boolean).join(' · '),
                    categories: plant.type ? [plant.type] : [],
                    selected,
                    action: selected ? 'Selected' : 'Select',
                    disabled: selected,
                    onAction: () => onDraftChange('plantId', String(plant.id)),
                  };
                })} />
            </div>
          </details>
        )}
        {sourceModelName && !loadingPlants && !loadFailed && !plants.length && (
          <p role="status" className="col-span-2 text-xs">No active Plant in your account uses this Model. Assign it to a Plant in Admin, then reopen placement.</p>
        )}
        {selectedPlant && <PlantSummary key={selectedPlant.id} plant={selectedPlant} />}
        <div className="col-span-2 min-w-0">
          <PlantingBedField label="Project Bed (optional)" emptyLabel="No Bed"
            beds={beds} value={draft.bedId} disabled={inputsDisabled}
            onChange={value => onDraftChange('bedId', value)} />
        </div>
        <label>
          <span className="mb-1 block text-muted-foreground">Quantity</span>
          <Input type="number" min="1" step="1" value={draft.quantity} disabled={inputsDisabled}
            className="h-8 min-w-0 text-xs" onChange={event => onDraftChange('quantity', event.target.value)} />
        </label>
        <PlantSpacingField value={draft.spacingInches} recommended={selectedPlant?.spacingInches}
          disabled={inputsDisabled} onChange={value => onDraftChange('spacingInches', value)} />
        <label>
          <span className="mb-1 block text-muted-foreground">Model scale</span>
          <Input type="number" step="0.01" value={draft.modelScale} disabled={inputsDisabled}
            className="h-8 min-w-0 text-xs" onChange={event => onDraftChange('modelScale', event.target.value)} />
        </label>
        {Number(draft.quantity) > 1 && (
          <p className="col-span-2 text-xs text-muted-foreground">
            Each plant gets its own Planting at placement.
            {draft.bedId && !draft.spacingInches && ' The Bed uses 12 in spacing by default.'}
            {draft.bedId && draft.spacingInches && Number(draft.spacingInches) === 0 && ' Set positive spacing for a Bed.'}
          </p>
        )}
      </div>

      <div className="mt-3 flex shrink-0 flex-wrap items-center justify-end gap-2 border-t pt-2">
        {placementActive && (
          <span className="w-full text-[11px] leading-relaxed text-emerald-600">Click the Scene ground to place the Planting.</span>
        )}
        <Button type="button" variant="outline" size="sm" className="h-7 text-xs" disabled={placing} onClick={onCancelPlacement}>
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-7 text-xs"
          disabled={!selectedModuleId || !selectedPlant || placementActive || placing}
          onClick={onBeginPlacement}
        >
          {placing ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
          Place Planting
        </Button>
      </div>
    </div>
  );
  return dockHost ? createPortal(panel, dockHost) : panel;
}
