export interface ThreeDModelLibraryCategory {
  id: number;
  name: string;
  slug: string;
  parentId: number | null;
  isStarterCategory?: boolean;
}

export interface CategorizedThreeDModel {
  id: number;
  modelName: string;
  categories: readonly ThreeDModelLibraryCategory[];
  libraryReadiness: { status: 'ready' | 'needs_configuration' | 'unavailable' };
}

export const STARTER_OBJECTS_CATEGORY_SLUG = 'starter-objects';

export const MAPS_MODEL_CATEGORY_SLUG = 'maps';

export interface ThreeDModelCategoryOption {
  slug: string;
  name: string;
  modelCount: number;
}

function isStarterObject(model: CategorizedThreeDModel): boolean {
  return model.libraryReadiness.status === 'ready'
    && model.categories.some(category => category.slug === STARTER_OBJECTS_CATEGORY_SLUG && category.isStarterCategory)
    && !model.categories.some(category => category.slug === MAPS_MODEL_CATEGORY_SLUG);
}

export function buildThreeDModelCategoryOptions(
  models: readonly CategorizedThreeDModel[],
): ThreeDModelCategoryOption[] {
  const categories = new Map<string, ThreeDModelCategoryOption>();

  for (const model of models) {
    const seenCategories = new Set<string>();
    for (const { slug, name } of model.categories) {
      if (slug === 'all' || slug === STARTER_OBJECTS_CATEGORY_SLUG || seenCategories.has(slug)) continue;
      seenCategories.add(slug);
      const existing = categories.get(slug);
      if (existing) existing.modelCount += 1;
      else categories.set(slug, { slug, name, modelCount: 1 });
    }
  }

  if (!categories.has(MAPS_MODEL_CATEGORY_SLUG)) {
    categories.set(MAPS_MODEL_CATEGORY_SLUG, { slug: MAPS_MODEL_CATEGORY_SLUG, name: 'Maps', modelCount: 0 });
  }
  categories.set(STARTER_OBJECTS_CATEGORY_SLUG, {
    slug: STARTER_OBJECTS_CATEGORY_SLUG,
    name: 'Starter Objects',
    modelCount: models.filter(isStarterObject).length,
  });

  return [...categories.values()].sort((left, right) => (
    left.name.localeCompare(right.name) || left.slug.localeCompare(right.slug)
  ));
}

export function filterThreeDModelLibrary<T extends CategorizedThreeDModel>(
  models: readonly T[],
  categorySlug: string,
  search: string,
): T[] {
  const normalizedSearch = search.trim().toLowerCase();
  return models.filter(model => {
    if (normalizedSearch && !model.modelName.toLowerCase().includes(normalizedSearch)) return false;
    if (categorySlug === 'all') return true;
    if (categorySlug === STARTER_OBJECTS_CATEGORY_SLUG) return isStarterObject(model);
    return model.categories.some(category => category.slug === categorySlug);
  });
}
