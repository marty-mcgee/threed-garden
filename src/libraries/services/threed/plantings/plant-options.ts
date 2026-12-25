import type { threedModels, threedPlants } from '@/libraries/schema/threed';

type Plant = typeof threedPlants.$inferSelect;
type Model = typeof threedModels.$inferSelect;

export type PlantModelPreview = Pick<Model, 'id'> &
  Partial<Pick<Model, 'modelName' | 'thumbnailUrl' | 'imageTopViewUrl'>>;

export type PlantProfile = Pick<Plant, 'commonName'> & Partial<Pick<Plant,
  | 'id'
  | 'plantId'
  | 'scientificName'
  | 'variety'
  | 'family'
  | 'type'
  | 'growthHabit'
  | 'daysToGermination'
  | 'daysToMaturity'
  | 'daysToHarvest'
  | 'spacingInches'
  | 'rowSpacingInches'
  | 'plantingDepthInches'
  | 'harvestInstructions'
  | 'thumbnailUrl'
  | 'imageUrl'
  | 'modelId'
>> & {
  model?: PlantModelPreview | null;
};

export type ThreeDPlantingOption = PlantProfile & Pick<Plant, 'id'>;

/** Read the owner's current active Plants. Only exact assignments qualify. */
export async function readPlantingOptions(signal: AbortSignal, modelId?: number) {
  const options = new Map<number, ThreeDPlantingOption>();
  let offset = 0;
  while (true) {
    const response = await fetch('/api/threed/plants?isActive=true&status=active&limit=100&offset=' + offset, {
      signal,
      cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok || !result?.success || !Array.isArray(result.data)) throw new Error('Unable to load active Plants.');
    for (const plant of result.data) {
      if (modelId !== undefined && (plant.modelId !== modelId || plant.model?.id !== modelId || !plant.model.isActive)) continue;
      const model = plant.modelId != null && plant.model?.id === plant.modelId ? plant.model : null;
      options.set(plant.id, {
        id: plant.id,
        plantId: plant.plantId,
        commonName: plant.commonName,
        scientificName: plant.scientificName,
        variety: plant.variety,
        family: plant.family,
        type: plant.type,
        growthHabit: plant.growthHabit,
        daysToGermination: plant.daysToGermination,
        daysToMaturity: plant.daysToMaturity,
        daysToHarvest: plant.daysToHarvest,
        spacingInches: plant.spacingInches,
        rowSpacingInches: plant.rowSpacingInches,
        plantingDepthInches: plant.plantingDepthInches,
        harvestInstructions: plant.harvestInstructions,
        thumbnailUrl: plant.thumbnailUrl,
        imageUrl: plant.imageUrl,
        modelId: plant.modelId,
        model: model && {
          id: model.id,
          modelName: model.modelName,
          thumbnailUrl: model.thumbnailUrl,
          imageTopViewUrl: model.imageTopViewUrl,
        },
      });
    }
    offset += result.data.length;
    if (!Number.isSafeInteger(result.pagination?.total)) throw new Error('Missing Plant count.');
    if (!result.data.length || offset >= result.pagination.total) break;
  }
  return Array.from(options.values());
}
