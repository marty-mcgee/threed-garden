import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import { activeSuperAdminScope } from '@/libraries/auth/super-admin';
import { db } from '@/libraries/db/client';
import { User } from '@/libraries/schema/auth';
import { threedModels, threedModelCategories, threedModelCategoryAssignments } from '@/libraries/schema/threed';
import {
  STARTER_OBJECTS_CATEGORY_SLUG,
  type ThreeDModelCategoryNode,
  type ThreeDModelLibraryCategory,
} from './model-library-collections-core';

const categoryFields = {
  id: threedModelCategories.id,
  userId: threedModelCategories.userId,
  name: threedModelCategories.name,
  slug: threedModelCategories.slug,
  parentId: threedModelCategories.parentId,
  sortOrder: threedModelCategories.sortOrder,
};

type OwnedCategory = ThreeDModelCategoryNode & { userId: string };

function categoryNode({ id, name, slug, parentId, sortOrder }: OwnedCategory): ThreeDModelCategoryNode {
  return { id, name, slug, parentId, sortOrder };
}

async function readAncestors(categories: (OwnedCategory & { isActive: boolean })[]) {
  const resolved = new Map<number, OwnedCategory>(
    categories.filter(({ isActive }) => isActive).map((category) => [category.id, category]),
  );
  const requested = new Map<string, Set<number>>();
  let children: OwnedCategory[] = categories;

  // Fetch only missing parent references, grouped by owner and depth.
  while (children.length > 0) {
    const parentIdsByOwner = new Map<string, number[]>();
    for (const { parentId, userId } of children) {
      if (parentId === null || resolved.get(parentId)?.userId === userId) continue;
      const seen = requested.get(userId) ?? new Set<number>();
      if (seen.has(parentId)) continue;
      seen.add(parentId);
      requested.set(userId, seen);
      const ids = parentIdsByOwner.get(userId) ?? [];
      ids.push(parentId);
      parentIdsByOwner.set(userId, ids);
    }
    if (parentIdsByOwner.size === 0) break;

    children = await db.select(categoryFields).from(threedModelCategories).where(and(
      eq(threedModelCategories.isActive, true),
      or(...Array.from(parentIdsByOwner, ([userId, ids]) => and(
        eq(threedModelCategories.userId, userId),
        inArray(threedModelCategories.id, ids),
      ))),
    ));
    for (const parent of children) resolved.set(parent.id, parent);
  }

  return resolved;
}

/** `modelIds` must already be authorized by the caller's Model read policy. */
export async function readModelCategories(modelIds: number[], activeOnly = false) {
  const byModel = new Map<number, ThreeDModelLibraryCategory[]>();
  if (modelIds.length === 0) return byModel;

  const rows = await db.select({
    ...categoryFields,
    modelId: threedModelCategoryAssignments.modelId,
    isActive: threedModelCategories.isActive,
    isStarterCategory: sql<boolean>`(${eq(threedModelCategories.slug, STARTER_OBJECTS_CATEGORY_SLUG)}
      and ${eq(threedModelCategories.isActive, true)}
      and ${activeSuperAdminScope()})`,
  }).from(threedModelCategoryAssignments)
    .innerJoin(threedModelCategories, and(
      eq(threedModelCategoryAssignments.categoryId, threedModelCategories.id),
      eq(threedModelCategoryAssignments.userId, threedModelCategories.userId),
    ))
    .innerJoin(threedModels, and(
      eq(threedModels.id, threedModelCategoryAssignments.modelId),
      eq(threedModels.userId, threedModelCategoryAssignments.userId),
    ))
    .innerJoin(User, eq(User.id, threedModelCategories.userId))
    .where(and(
      inArray(threedModelCategoryAssignments.modelId, modelIds),
      activeOnly ? eq(threedModelCategories.isActive, true) : undefined,
    ))
    .orderBy(asc(threedModelCategories.sortOrder), asc(threedModelCategories.name), asc(threedModelCategories.id));
  const ancestorById = await readAncestors(rows);

  for (const row of rows) {
    const ancestors: ThreeDModelCategoryNode[] = [];
    const seen = new Set([row.id]);
    let parent = row.parentId === null ? undefined : ancestorById.get(row.parentId);
    while (parent && parent.userId === row.userId && !seen.has(parent.id)) {
      ancestors.push(categoryNode(parent));
      seen.add(parent.id);
      parent = parent.parentId === null ? undefined : ancestorById.get(parent.parentId);
    }

    const categories = byModel.get(row.modelId) ?? [];
    categories.push({
      ...categoryNode(row),
      ...(ancestors.length ? { ancestors: ancestors.reverse() } : {}),
      ...(row.isStarterCategory ? { isStarterCategory: true } : {}),
    });
    byModel.set(row.modelId, categories);
  }

  return byModel;
}
