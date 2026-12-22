'use client';

import { useEffect, useMemo, useState } from 'react';
import type { RuntimeMarker } from '@/libraries/types/map';
import { readPhysicsSensorCuboids } from '@/libraries/services/threed/physics/sensor-cuboid-core';
import { getThreeDLabel } from '@/libraries/utils/map-helpers';
import {
  buildModelCategoryHierarchy,
  isModelCategorySelection,
  matchesModelCategory,
  type ThreeDModelCategoryOption,
  type ThreeDModelLibraryCategory,
} from '@/libraries/services/threed/models/model-library-collections-core';

interface ProjectAssetCollection {
  assetTypes: string[];
  visibleAssets: RuntimeMarker[];
  modelCategories: readonly ThreeDModelCategoryOption[];
  selectedCategory: string;
}

export function useProjectAssetCatalogCategories(viewerId: string | undefined, enabled: boolean) {
  const [request, setRequest] = useState(0);
  const [catalog, setCatalog] = useState<{
    viewerId: string;
    categories?: ThreeDModelCategoryOption[];
    failed?: boolean;
  }>();

  useEffect(() => {
    if (!enabled || !viewerId) return;
    const controller = new AbortController();
    fetch('/api/threed/models?scope=library&view=categories', {
      cache: 'no-store',
      signal: controller.signal,
    }).then(async response => {
      const result = await response.json();
      if (!response.ok || !result?.success || !Array.isArray(result.data)) {
        throw new Error('Unable to load Model Categories.');
      }
      if (!controller.signal.aborted) setCatalog({ viewerId, categories: result.data });
    }).catch(() => {
      if (controller.signal.aborted) return;
      setCatalog(previous => ({
        viewerId,
        categories: previous?.viewerId === viewerId ? previous.categories : undefined,
        failed: true,
      }));
    });
    return () => controller.abort();
  }, [viewerId, enabled, request]);

  const current = catalog?.viewerId === viewerId ? catalog : undefined;
  return {
    categories: enabled ? current?.categories : undefined,
    failed: enabled && current?.failed === true,
    retry: () => {
      if (!viewerId) return;
      setCatalog({ viewerId, categories: current?.categories });
      setRequest(value => value + 1);
    },
  };
}

export function useProjectAssetCollection(
  markers: RuntimeMarker[],
  search: string,
  typeFilter: string,
  modelCategoriesById?: Record<number, readonly ThreeDModelLibraryCategory[]>,
  libraryCategories?: readonly ThreeDModelCategoryOption[],
): ProjectAssetCollection {
  const categoriesByMarker = useMemo(() => new Map(markers.flatMap(marker => {
    if (marker.type !== 'models') return [];
    const id = marker.data?.modelId ?? marker.data?.id;
    return [[marker.id, { categories: modelCategoriesById?.[id] ?? [] }] as const];
  })), [markers, modelCategoriesById]);
  const modelCategories = useMemo(
    () => libraryCategories ?? buildModelCategoryHierarchy([...categoriesByMarker.values()]),
    [categoriesByMarker, libraryCategories],
  );
  const selectedCategory = isModelCategorySelection(typeFilter)
    && !modelCategories.some(category => category.slug === typeFilter) ? 'all' : typeFilter;
  return useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const assetTypes = Array.from(new Set(markers.map((marker) => marker.type)))
      .sort((left, right) => getThreeDLabel(left).localeCompare(getThreeDLabel(right)));
    const visibleAssets = markers
      .filter((marker) => (
        selectedCategory === 'all'
        || marker.type === selectedCategory
        || (isModelCategorySelection(selectedCategory) && matchesModelCategory(
          categoriesByMarker.get(marker.id)?.categories ?? [], selectedCategory,
        ))
      ) && (
        normalizedSearch.length === 0
        || marker.name.toLowerCase().includes(normalizedSearch)
        || getThreeDLabel(marker.type).toLowerCase().includes(normalizedSearch)
        || readPhysicsSensorCuboids(marker.metadata).some((sensor) => (
          sensor.name.toLowerCase().includes(normalizedSearch)
          || sensor.behavior.replaceAll('-', ' ').includes(normalizedSearch)
          || 'physics sensor cuboid'.includes(normalizedSearch)
        ))
      ))
      .sort((left, right) => (
        getThreeDLabel(left.type).localeCompare(getThreeDLabel(right.type))
        || left.name.localeCompare(right.name)
        || left.id.localeCompare(right.id)
      ));

    return { assetTypes, visibleAssets, modelCategories, selectedCategory };
  }, [markers, search, selectedCategory, categoriesByMarker, modelCategories]);
}
