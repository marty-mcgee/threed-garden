import {
  generateTerrainDefinition,
  maxTerrainGridSize,
  maxTerrainReliefM,
  updateTerrainAuthoring,
  type TerrainDefinition,
} from '@/libraries/services/threed/terrains/terrain-core';

export function terrainGenerationDraft(definition: TerrainDefinition) {
  const recipe = definition.appearance.generation;
  return {
    seed: String(recipe?.seed ?? 1),
    reliefM: String(recipe?.reliefM ?? 2),
    hillSize: String(recipe?.hillSize ?? 1),
    detailPercent: String(Number(((recipe?.detail ?? 0.35) * 100).toFixed(10))),
    smoothingM: String(recipe?.transitionRadiusM ?? 0),
    width: String(definition.widthM),
    length: String(definition.lengthM),
    columns: String(definition.columns),
    rows: String(definition.rows),
  };
}

export type TerrainGenerationDraft = ReturnType<typeof terrainGenerationDraft>;

export function validateGenerationDraft(draft: TerrainGenerationDraft) {
  if (Object.values(draft).some(value => !value.trim() || !Number.isFinite(Number(value)))) {
    return 'Complete all generation fields with finite numbers.';
  }
  if (!Number.isSafeInteger(Number(draft.seed))) return 'Seed must be a safe whole number.';
  if ([draft.columns, draft.rows].some(value => !Number.isInteger(Number(value)) || Number(value) < 2 || Number(value) > maxTerrainGridSize)) {
    return `Columns and Rows must be whole numbers from 2 to ${maxTerrainGridSize}.`;
  }
  if ([draft.width, draft.length].some(value => Number(value) < 0.01 || Number(value) > 1000)) {
    return 'Width and length must be between 0.01 and 1000 metres.';
  }
  if (Number(draft.smoothingM) < 0 || Number(draft.smoothingM) > 1000) return 'Smoothing radius must be between 0 and 1000 metres.';
  if (Number(draft.reliefM) < 0 || Number(draft.reliefM) > maxTerrainReliefM) return `Relief height must be between 0 and ${maxTerrainReliefM} metres.`;
  if (Number(draft.hillSize) < 0.5 || Number(draft.hillSize) > 4) return 'Hill size must be between 0.5 and 4.';
  if (Number(draft.detailPercent) < 0 || Number(draft.detailPercent) > 100) return 'Surface detail must be between 0 and 100%.';
  return '';
}

/** Called only after confirmation. Replay edits against the new base as one history entry. */
export function regenerateTerrain(definition: TerrainDefinition, draft: TerrainGenerationDraft): TerrainDefinition {
  const error = validateGenerationDraft(draft);
  if (error) throw new Error(error);
  const recipe = definition.appearance.generation;
  const radius = Number(draft.smoothingM);
  const next = generateTerrainDefinition(Number(draft.seed), Number(draft.width), Number(draft.length), Number(draft.columns), Number(draft.rows), {
    reliefM: Number(draft.reliefM),
    hillSize: Number(draft.hillSize),
    detail: Number(draft.detailPercent) / 100,
    ...(radius || recipe?.transitionRadiusM !== undefined ? { transitionRadiusM: radius } : {}),
  });
  const oldBase = definition.appearance.authoring?.baseHeightsM ?? definition.heightsM;
  if (next.widthM === definition.widthM
    && next.lengthM === definition.lengthM
    && next.columns === definition.columns
    && next.rows === definition.rows
    && JSON.stringify(next.appearance.generation) === JSON.stringify(recipe)
    && next.heightsM.every((height, index) => height === oldBase[index])) {
    return definition;
  }
  const appearance = { ...definition.appearance };
  delete appearance.authoring;
  delete appearance.noiseRecipe;
  appearance.generation = next.appearance.generation;
  const base = {
    ...next,
    appearance,
  };
  const operations = definition.appearance.authoring?.operations;
  return operations?.length ? updateTerrainAuthoring(base, operations) : base;
}
