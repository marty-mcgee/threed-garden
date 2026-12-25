'use client';

import { useState } from 'react';
import { Sprout } from 'lucide-react';
import { AssetThumbnail } from '@/components/threed/shared/AssetLibrary';
import { GrowthTimelinePreview } from '@/components/threed/simulations/GrowthTimeline';
import type { PlantModelPreview, PlantProfile } from '@/libraries/services/threed/plantings/plant-options';
import { growthMilestones, growthStages } from '@/libraries/services/threed/simulations/plant-growth';

export interface PlantingPreview {
  growthStage?: string | null;
  plantedDate?: string | null;
  expectedGerminationDate?: string | null;
  expectedHarvestDate?: string | null;
  actualHarvestDate?: string | null;
  customModelId?: number | null;
  model?: PlantModelPreview | null;
  bedName?: string | null;
  positionX?: number | string | null;
  positionY?: number | string | null;
  positionZ?: number | string | null;
}

function PlantingDates({ planting }: { planting: PlantingPreview }) {
  const dates = [
    ['Planted', planting.plantedDate],
    ['Expected germination', planting.expectedGerminationDate],
    ['Expected harvest', planting.expectedHarvestDate],
    ['Harvested', planting.actualHarvestDate],
  ] as const;
  if (!dates.some(([, date]) => date)) return null;
  return (
    <dl className="flex flex-wrap gap-x-3 gap-y-1 border-t pt-2 tabular-nums">
      {dates.map(([label, date]) => date && (
        <div key={label}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd><time dateTime={date}>{date.slice(0, 10)}</time></dd>
        </div>
      ))}
    </dl>
  );
}

function PlantGrowthStages({ plant, stage }: { plant: PlantProfile; stage?: string | null }) {
  const [day, setDay] = useState<number | null>(null);
  const start = growthStages.find(value => value === stage) ?? 'seed';
  const germination = plant.daysToGermination;
  const maturity = plant.daysToMaturity;
  const milestones = germination != null && maturity != null && Number.isSafeInteger(germination)
    && Number.isSafeInteger(maturity) && germination > 0 && maturity <= 36_500
    ? growthMilestones({
      start,
      germination,
      maturity,
      leafy: plant.type === 'Herb',
    }) : [];
  const valid = milestones.length > 0 && milestones.every((step, index) => !index || step.age > milestones[index - 1].age);
  if (!valid || maturity == null || start === 'dormant') {
    return <GrowthTimelinePreview plant={plant} stage={stage} />;
  }
  const age = day ?? milestones.find(step => step.stage === start)?.age ?? 0;
  const preview = milestones.findLast(step => step.age <= age)?.stage;

  return (
    <GrowthTimelinePreview plant={plant} stage={preview}>
      <div className="mb-2 space-y-1 rounded-md bg-muted/40 p-2">
        <label className="block">
          <span className="font-medium">Preview day {age} · {preview}</span>
          <input aria-label="Preview growth day" type="range" min={0} max={maturity} value={age}
            onChange={event => setDay(Number(event.target.value))} className="block w-full accent-emerald-600" />
        </label>
        <div className="flex flex-wrap justify-between gap-2">
          <button type="button" className="underline" onClick={() => setDay(0)}>Seed</button>
          <button type="button" className="underline" onClick={() => setDay(maturity)}>Maturity · day {maturity}</button>
        </div>
        <p className="text-muted-foreground">Local preview with evenly spaced stages after germination. Transplant and stress pauses are excluded.</p>
      </div>
    </GrowthTimelinePreview>
  );
}

/** Use only the Model assigned to this Plant or the explicit Planting override. */
export function PlantSummary({ plant, planting, showTimeline = true }: {
  plant: PlantProfile;
  planting?: PlantingPreview;
  showTimeline?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const modelId = planting?.customModelId ?? plant.modelId;
  const linked = planting && (planting.model !== undefined || planting.customModelId != null) ? planting.model : plant.model;
  const model = linked?.id === modelId ? linked : null;
  const modelImage = model?.thumbnailUrl || model?.imageTopViewUrl;
  const image = modelImage || plant.thumbnailUrl || plant.imageUrl;
  const label = modelImage ? 'Model preview' : 'Plant photo';
  const botanical = [plant.type, plant.family, plant.growthHabit].filter(Boolean).join(' · ');
  const position = [planting?.positionX, planting?.positionY, planting?.positionZ];
  const hasPosition = position.every(value => value != null && value !== '' && Number.isFinite(Number(value)));
  const spacing = [
    plant.spacingInches != null && `${plant.spacingInches} in between plants`,
    plant.rowSpacingInches != null && `${plant.rowSpacingInches} in between rows`,
    plant.plantingDepthInches && `${plant.plantingDepthInches} in deep`,
  ].filter(Boolean).join(' · ');

  return (
    <section aria-label="Plant summary" className="col-span-full min-w-0 space-y-2 rounded-md border bg-muted/20 p-2 text-xs [overflow-wrap:anywhere]">
      <div className="flex items-start gap-2">
        {image ? (
          <button type="button" className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-background"
            title={label} aria-label={label} aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
            <AssetThumbnail src={image} icon={Sprout} />
          </button>
        ) : <Sprout aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-300" />}
        <div className="min-w-0 space-y-0.5">
          <p className="font-semibold">{plant.commonName}{plant.variety && ` · ${plant.variety}`}</p>
          {plant.scientificName && <p className="italic">{plant.scientificName}</p>}
          {botanical && <p className="text-muted-foreground">{botanical}</p>}
          {plant.plantId && <p className="text-muted-foreground">Plant ID · {plant.plantId}</p>}
          <p className="text-muted-foreground">
            {modelId == null ? 'No Model assigned' : <>
              {planting?.customModelId != null ? 'Custom Model' : 'Model'} #{modelId}
              {model?.modelName && ` · ${model.modelName}`}
              {!modelImage && ' · Preview unavailable'}
            </>}
          </p>
        </div>
      </div>
      {image && expanded && (
        <figure className="min-w-0 text-center">
          <div className="flex h-44 items-center justify-center"><AssetThumbnail src={image} icon={Sprout} /></div>
          <figcaption className="text-muted-foreground">{label}</figcaption>
        </figure>
      )}
      {spacing && <p><span className="font-medium">Plant guide</span> · {spacing}</p>}
      {planting && <>
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {planting.growthStage && <span className="capitalize">Stage · {planting.growthStage}</span>}
          {planting.bedName && <span>Bed · {planting.bedName}</span>}
          {hasPosition && <span className="tabular-nums">XYZ · {position.join(', ')}</span>}
        </div>
        <PlantingDates planting={planting} />
      </>}
      {showTimeline && <PlantGrowthStages
        key={[plant.type, plant.daysToGermination, plant.daysToMaturity, planting?.growthStage].join('/')}
        plant={plant} stage={planting?.growthStage} />}
      {plant.harvestInstructions && (
        <details>
          <summary className="cursor-pointer py-1 font-medium">Harvest instructions</summary>
          <p className="whitespace-pre-wrap">{plant.harvestInstructions}</p>
        </details>
      )}
    </section>
  );
}
