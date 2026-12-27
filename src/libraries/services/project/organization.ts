export const statuses = [
  'Planning',
  'In progress',
  'In review',
  'Complete',
] as const;

export const emptyOrganization = {
  favorite: false,
  archived: false,
  collection: '',
  client: '',
  status: '' as '' | typeof statuses[number],
  tags: [] as string[],
};

export type Organization = typeof emptyOrganization;
export type OrganizationRow = {
  projectId: number;
  revision: number;
  details: Organization;
};

export function validId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2147483647;
}

function text(value: unknown, limit: number) {
  if (typeof value !== 'string' || value.length > limit || /[\u0000-\u001f]/.test(value)) throw new Error('Invalid text');
  return value.trim();
}

export function parseOrganization(value: unknown): Organization {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
    Object.keys(value).some(key => !Object.hasOwn(emptyOrganization, key))) throw new Error('Invalid fields');
  const row = value as Organization;
  if (typeof row.favorite !== 'boolean' || typeof row.archived !== 'boolean' ||
    !(row.status === '' || statuses.includes(row.status)) || !Array.isArray(row.tags) || row.tags.length > 12) {
    throw new Error('Invalid organization');
  }
  return {
    favorite: row.favorite,
    archived: row.archived,
    collection: text(row.collection, 80),
    client: text(row.client, 100),
    status: row.status,
    tags: [...new Set(row.tags.map(tag => text(tag, 32)).filter(Boolean))],
  };
}

export function clientPortfolios(rows: Organization[]) {
  const counts = new Map<string, number>();
  for (const { client } of rows) counts.set(client, (counts.get(client) ?? 0) + 1);
  return [...counts].sort(([left], [right]) => left.localeCompare(right));
}

export function matchesOrganization(details: Organization, filter: string, query: string) {
  if (details.archived !== (filter === 'Archived') || (filter === 'Favorites' && !details.favorite)) return false;
  if (filter.startsWith('Status:') && details.status !== filter.slice(7)) return false;
  if (filter.startsWith('Collection:') && details.collection !== filter.slice(11)) return false;
  return [details.client, details.collection, details.status, ...details.tags]
    .join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
}
