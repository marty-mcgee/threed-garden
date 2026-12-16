'use client';

import { useMemo } from 'react';
import type { ThreeDModelLibraryItem } from '@/libraries/types/threed';
import {
  buildThreeDModelLibraryCollections,
  filterThreeDModelLibrary,
  filterModelLibraryView,
  type ModelLibraryView,
  type ThreeDModelLibraryCollection as ModelLibraryCollection,
} from '@/libraries/services/threed/models/model-library-collections-core';

interface ThreeDModelLibraryCollection {
  collections: ModelLibraryCollection[];
  modelCount: number;
  selectedCategorySlug: string;
  inspectedModel: ThreeDModelLibraryItem | null;
  visibleModels: ThreeDModelLibraryItem[];
}

export function useThreeDModelLibraryCollection(
  models: ThreeDModelLibraryItem[],
  categorySlug: string,
  inspectedModelId: number | null,
  search: string,
  view: ModelLibraryView,
): ThreeDModelLibraryCollection {
  return useMemo(() => {
    const inspectedModel = models.find((model) => model.id === inspectedModelId) ?? null;
    const availableModels = filterModelLibraryView(models, view);
    const collections = buildThreeDModelLibraryCollections(availableModels);
    const selectedCategorySlug = collections.some((collection) => collection.slug === categorySlug) ? categorySlug : 'all';
    const visibleModels = filterThreeDModelLibrary(availableModels, selectedCategorySlug, search, 'all');

    return { collections, modelCount: availableModels.length, selectedCategorySlug, inspectedModel, visibleModels };
  }, [categorySlug, inspectedModelId, models, search, view]);
}
