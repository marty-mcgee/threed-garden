'use client';

import { useMemo } from 'react';
import type { ThreeDModelLibraryItem } from '@/libraries/types/threed';
import {
  buildThreeDModelCategoryOptions,
  filterThreeDModelLibrary,
  MAPS_MODEL_CATEGORY_SLUG,
} from '@/libraries/services/threed/models/model-library-collections-core';

export function useThreeDModelLibraryCategories(
  models: ThreeDModelLibraryItem[],
  categorySlug: string,
  inspectedModelId: number | null,
  search: string,
) {
  const categories = useMemo(() => buildThreeDModelCategoryOptions(models), [models]);
  const selectedCategorySlug = categories.find(category => category.slug === categorySlug)?.slug
    ?? (categorySlug === MAPS_MODEL_CATEGORY_SLUG
      ? categories.find(category => category.sourceSlug === MAPS_MODEL_CATEGORY_SLUG)?.slug
      : undefined)
    ?? 'all';
  const inspectedModel = models.find(model => model.id === inspectedModelId) ?? null;
  const visibleModels = useMemo(
    () => filterThreeDModelLibrary(models, selectedCategorySlug, search),
    [models, selectedCategorySlug, search],
  );

  return { categories, selectedCategorySlug, inspectedModel, visibleModels };
}
