/** ThreeD Module Learn: shared App guides, edited only by active Super Admins. */
import type { LearnGuideRecord } from '@/libraries/schema/learn';

type GuideFields = Pick<LearnGuideRecord,
  'title' | 'slug' | 'summary' | 'content' | 'sortOrder' | 'isActive' | 'isPublished' | 'isPublic'
>;

export type LearnGuideInput = Omit<GuideFields, 'isPublic'> & {
  isPublic?: boolean;
  categoryIds?: number[];
};

export type LearnGuideUpdate = Pick<LearnGuideRecord, 'id' | 'revision'>
  & Pick<GuideFields, 'title' | 'slug'>
  & Partial<Omit<LearnGuideInput, 'title' | 'slug'>>;

export type LearnGuide = GuideFields & Pick<LearnGuideRecord, 'id' | 'revision'> & {
  categoryIds: number[];
  createdAt: string;
  updatedAt: string;
};

export type LearnGuideRow = Omit<LearnGuide, 'content' | 'categoryIds'> & {
  categories: Pick<LearnCategory, 'id' | 'name' | 'isActive'>[];
};
export type PublicLearnGuide = Pick<LearnGuide, 'title' | 'slug' | 'summary' | 'content' | 'updatedAt'>;
export type PublicLearnGuideRow = Omit<PublicLearnGuide, 'content'>;
export interface LearnGuidePage<T> {
  data: T[];
  pagination: { total: number; limit: number; offset: number };
}

export const learnGuideSorts = [
  'title',
  'slug',
  'categories',
  'sortOrder',
  'isActive',
  'isPublished',
  'updatedAt',
] as const;
export type LearnGuideSort = typeof learnGuideSorts[number];
export const LEARN_CONTENT_LIMIT = 100_000;
export const LEARN_SUMMARY_LIMIT = 500;
export const LEARN_TITLE_LIMIT = 255;
export const LEARN_SLUG_LIMIT = 120;
export const LEARN_SEARCH_LIMIT = 200;

export const LEARN_CATEGORY_NAME_LIMIT = 120;
export const LEARN_CATEGORY_DESCRIPTION_LIMIT = 2000;
export const LEARN_GUIDE_CATEGORY_LIMIT = 200;

export interface LearnCategoryInput {
  name: string;
  slug: string;
  description: string | null;
  parentId: number | null;
  sortOrder: number;
  isActive: boolean;
}

export interface LearnCategory extends LearnCategoryInput {
  id: number;
  revision: string;
}
