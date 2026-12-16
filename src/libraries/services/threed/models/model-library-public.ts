import { and, eq } from 'drizzle-orm';
import { threedModels } from '@/libraries/schema/threed';
import { readModelFallbackShape } from './model-fallback-core';
import { readModelSource, validModelSource } from './model-source-core';

export function publicModelLibraryConditions() {
  return and(
    eq(threedModels.isPublic, true),
    eq(threedModels.isLibraryItem, true),
    eq(threedModels.isActive, true),
    eq(threedModels.status, 'active'),
  )!;
}

export function modelLibraryRenderingMetadata(model: Parameters<typeof readModelSource>[0]) {
  const { metadata } = model;
  return {
    fallbackShape: readModelFallbackShape(metadata),
    ...(validModelSource(metadata) && (metadata as Record<string, unknown>).activeSource !== undefined
      ? { activeSource: readModelSource(model) }
      : {}),
  };
}
