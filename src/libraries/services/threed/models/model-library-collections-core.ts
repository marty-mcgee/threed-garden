export interface ThreeDModelCategoryNode {
  id: number;
  name: string;
  slug: string;
  parentId: number | null;
  sortOrder?: number;
}

export interface ThreeDModelLibraryCategory extends ThreeDModelCategoryNode {
  ancestors?: readonly ThreeDModelCategoryNode[];
  isStarterCategory?: boolean;
}

export interface CategorizedThreeDModel {
  id: number;
  modelName: string;
  categories: readonly ThreeDModelLibraryCategory[];
  libraryReadiness: { status: 'ready' | 'needs_configuration' | 'unavailable' };
}

// Virtual Library collection. Keep its key distinct from saved category IDs.
export const NATURALISTIC_LIBRARY_SLUG = 'collection:naturalistic';

export const STARTER_OBJECTS_CATEGORY_SLUG = 'starter-objects';

export const MAPS_MODEL_CATEGORY_SLUG = 'maps';

export interface ThreeDModelCategoryOption {
  slug: string;
  name: string;
  modelCount: number;
  depth?: number;
  path?: string;
  label?: string;
  isMaps?: boolean;
  sourceSlug?: string;
}

export function isModelCategorySelection(value: string): boolean {
  return /^category:[1-9]\d*$/.test(value);
}

function modelCategoryKey(id: number): string {
  return `category:${id}`;
}

function categoryNodes(categories: readonly ThreeDModelLibraryCategory[]): ThreeDModelCategoryNode[] {
  return categories.flatMap(category => [...(category.ancestors ?? []), category]);
}

export function matchesModelCategory(
  categories: readonly ThreeDModelLibraryCategory[],
  value: string,
): boolean {
  return categoryNodes(categories).some(category => isModelCategorySelection(value)
    ? modelCategoryKey(category.id) === value
    : category.slug === value);
}

/** Each entry is a Library Model or a placed Model instance. */
export function buildModelCategoryHierarchy(
  entries: readonly { categories: readonly ThreeDModelLibraryCategory[] }[],
): ThreeDModelCategoryOption[] {
  const byId = new Map<number, ThreeDModelCategoryNode>();
  const counts = new Map<number, number>();
  for (const { categories } of entries) {
    const seen = new Set<number>();
    for (const node of categoryNodes(categories)) {
      if (node.slug === STARTER_OBJECTS_CATEGORY_SLUG || seen.has(node.id)) continue;
      seen.add(node.id);
      byId.set(node.id, node);
      counts.set(node.id, (counts.get(node.id) ?? 0) + 1);
    }
  }

  const children = new Map<number | null, ThreeDModelCategoryNode[]>();
  const orderedNodes = [...byId.values()].sort((left, right) => (
    (left.sortOrder ?? 0) - (right.sortOrder ?? 0)
    || left.name.localeCompare(right.name)
    || left.id - right.id
  ));
  for (const node of orderedNodes) {
    const parentId = node.parentId !== null && byId.has(node.parentId) ? node.parentId : null;
    const siblings = children.get(parentId) ?? [];
    siblings.push(node);
    children.set(parentId, siblings);
  }

  const options: ThreeDModelCategoryOption[] = [];
  const visited = new Set<number>();
  function visit(node: ThreeDModelCategoryNode, parents: ThreeDModelCategoryNode[]) {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    const lineage = [...parents, node];
    options.push({
      slug: modelCategoryKey(node.id),
      name: node.name,
      modelCount: counts.get(node.id) ?? 0,
      depth: parents.length,
      path: lineage.map(category => category.name).join(' › '),
      isMaps: lineage.some(category => category.slug === MAPS_MODEL_CATEGORY_SLUG),
      sourceSlug: node.slug,
    });
    for (const child of children.get(node.id) ?? []) visit(child, lineage);
  }
  for (const root of children.get(null) ?? []) visit(root, []);
  // Display records from a legacy cyclic hierarchy once, even without a root.
  for (const node of orderedNodes) visit(node, []);

  const nameCounts = new Map<string, number>();
  const pathCounts = new Map<string, number>();
  for (const { name, path } of options) {
    const nameKey = name.toLowerCase();
    const pathKey = (path ?? name).toLowerCase();
    nameCounts.set(nameKey, (nameCounts.get(nameKey) ?? 0) + 1);
    pathCounts.set(pathKey, (pathCounts.get(pathKey) ?? 0) + 1);
  }
  return options.map(option => {
    const path = option.path ?? option.name;
    const samePath = (pathCounts.get(path.toLowerCase()) ?? 0) > 1;
    const sameName = (nameCounts.get(option.name.toLowerCase()) ?? 0) > 1;
    return {
      ...option,
      label: samePath ? `${path} (#${option.slug.slice('category:'.length)})` : sameName ? path : option.name,
    };
  });
}

function isNaturalisticModel(model: CategorizedThreeDModel): boolean {
  if (model.libraryReadiness.status !== 'ready' || matchesModelCategory(model.categories, MAPS_MODEL_CATEGORY_SLUG)) return false;
  if (matchesModelCategory(model.categories, 'naturalistic')) return true;

  // Existing Design vegetation shares its Nature categories with stylized assets.
  // A positive match avoids pulling in ground features, tree trunks or fauna.
  return (/^Design: Tree /i.test(model.modelName) && matchesModelCategory(model.categories, 'threeds-nature-trees'))
    || (/^Design: /i.test(model.modelName) && matchesModelCategory(model.categories, 'threeds-nature-plants-and-flowers'));
}

function isStarterObject(model: CategorizedThreeDModel): boolean {
  return model.libraryReadiness.status === 'ready'
    && model.categories.some(category => category.slug === STARTER_OBJECTS_CATEGORY_SLUG && category.isStarterCategory)
    && !matchesModelCategory(model.categories, MAPS_MODEL_CATEGORY_SLUG);
}

export function buildThreeDModelCategoryOptions(
  models: readonly CategorizedThreeDModel[],
): ThreeDModelCategoryOption[] {
  const categories = buildModelCategoryHierarchy(models);
  const naturalisticCount = models.filter(isNaturalisticModel).length;
  const mapCategories = categories.filter(category => category.sourceSlug === MAPS_MODEL_CATEGORY_SLUG);
  return [
    ...(naturalisticCount ? [{
      slug: NATURALISTIC_LIBRARY_SLUG,
      name: 'Naturalistic Model Library',
      modelCount: naturalisticCount,
    }] : []),
    { slug: STARTER_OBJECTS_CATEGORY_SLUG, name: 'Starter Objects', modelCount: models.filter(isStarterObject).length },
    ...(mapCategories.length === 1 ? [] : [{
      slug: MAPS_MODEL_CATEGORY_SLUG,
      name: mapCategories.length ? 'All Maps' : 'Maps',
      modelCount: models.filter(model => matchesModelCategory(model.categories, MAPS_MODEL_CATEGORY_SLUG)).length,
      isMaps: true,
    }]),
    ...categories,
  ];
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
    if (categorySlug === NATURALISTIC_LIBRARY_SLUG) return isNaturalisticModel(model);
    if (categorySlug === STARTER_OBJECTS_CATEGORY_SLUG) return isStarterObject(model);
    return matchesModelCategory(model.categories, categorySlug);
  });
}
