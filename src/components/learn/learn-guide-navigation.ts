import { LEARN_SEARCH_LIMIT } from '@/libraries/services/learn/contracts';

export const learnGuidePageSizes = [20, 40, 60] as const;
export const learnGuideOffsetLimit = 1_000_000;

export interface LearnGuideNavigation {
  search: string;
  limit: number;
  offset: number;
}

const defaultLimit = learnGuidePageSizes[0];

export function readLearnGuideNavigation(get: (key: string) => unknown): LearnGuideNavigation {
  const search = get('search');
  const limit = get('limit');
  const offset = get('offset');
  const offsetNumber = typeof offset === 'string' && /^\d{1,7}$/.test(offset) ? Number(offset) : 0;
  return {
    search: typeof search === 'string' ? search.trim().slice(0, LEARN_SEARCH_LIMIT) : '',
    limit: learnGuidePageSizes.find(size => String(size) === limit) ?? defaultLimit,
    offset: offsetNumber <= learnGuideOffsetLimit ? offsetNumber : 0,
  };
}

export function learnGuideNavigationQuery({ search, limit, offset }: LearnGuideNavigation) {
  const query = new URLSearchParams();
  if (search) query.set('search', search);
  if (limit !== defaultLimit) query.set('limit', String(limit));
  if (offset) query.set('offset', String(offset));
  return query.size ? `?${query}` : '';
}
