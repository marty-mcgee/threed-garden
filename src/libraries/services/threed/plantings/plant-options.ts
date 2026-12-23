export interface ThreeDPlantingOption {
  id: number;
  commonName: string;
  variety?: string | null;
  modelId?: number | null;
}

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
      options.set(plant.id, {
        id: plant.id,
        commonName: plant.commonName,
        variety: plant.variety,
        modelId: plant.modelId,
      });
    }
    offset += result.data.length;
    if (!Number.isSafeInteger(result.pagination?.total)) throw new Error('Missing Plant count.');
    if (!result.data.length || offset >= result.pagination.total) break;
  }
  return Array.from(options.values());
}
