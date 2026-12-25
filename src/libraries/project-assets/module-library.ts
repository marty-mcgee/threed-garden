interface Catalog {
  assetType: string;
  fetchEndpoint: string;
  nameField: string;
  displayFields: string[];
}

export interface ModuleAsset {
  id: number;
  name: string;
  type: string;
  detail: string;
  categories: string[];
  thumbnail?: string;
  assigned: boolean;
  publicLibrary: boolean;
}

function text(value: unknown) {
  if (typeof value === 'number') return String(value);
  return typeof value === 'string' ? value.trim() : '';
}

function thumbnail(model: unknown) {
  return model && typeof model === 'object' && 'thumbnailUrl' in model ? text(model.thumbnailUrl) : '';
}

function categoryNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => typeof item?.name === 'string' && item.name ? [item.name] : []);
}

// Use each catalog's owner list. The Scene's public templates are not assignable records here.
function describe(row: Record<string, unknown>, config: Catalog, assigned: Set<number>): ModuleAsset {
  const id = row.id;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) throw new Error('Invalid asset ID.');
  const type = config.assetType;
  const model = type === 'threed_models';
  const categories = model ? categoryNames(row.categories) : [];
  const kind = text(row.plantType) || text(row.bedType) || text(row.characterType) || text(row.type) || text(row.shape) || text(row.modelType) || text(row.status);
  if (!categories.length && kind) categories.push(kind);
  let name = text(row[config.nameField]);
  const details = config.displayFields.slice(1).map(field => text(row[field]));
  if (type === 'threed_plantings') {
    const plant = row.plant;
    const bed = row.bed;
    details.length = 0;
    if (text(row.name)) {
      details.push(name);
      name = text(row.name);
    }
    if (plant && typeof plant === 'object' && 'commonName' in plant) details.push(text(plant.commonName));
    if (bed && typeof bed === 'object' && 'name' in bed) details.push(text(bed.name));
  }
  if (type === 'threed_plants') details.push(text(row.variety));
  if (type === 'threed_farmbots') details.push(text(row.assetCode));
  return {
    id,
    name: name || `Asset #${id}`,
    type,
    detail: details.filter(value => value && !categories.includes(value)).join(' · '),
    categories,
    thumbnail: text(row.thumbnailUrl) || text(row.imageUrl) || thumbnail(row.model),
    publicLibrary: model && row.isPublic === true && row.isLibraryItem === true && row.isActive === true && row.status === 'active',
    assigned: assigned.has(id),
  };
}

async function readPage(url: string, signal?: AbortSignal) {
  const response = await fetch(url, {
    signal,
    cache: 'no-store',
  });
  const result = await response.json();
  if (!response.ok || result?.success !== true || !Array.isArray(result.data)) throw new Error('Asset list unavailable.');
  return result as { data: Record<string, unknown>[]; pagination?: { total: unknown } };
}

export async function readModuleLibrary(projectId: number, moduleId: number, config: Catalog, signal: AbortSignal, userId: string) {
  const query = new URLSearchParams({
    projectId: String(projectId),
    moduleId: String(moduleId),
    moduleType: 'threed',
    assetType: config.assetType,
  });
  const assignments = await readPage('/api/project/assets?' + query, signal);
  const assigned = new Set<number>();
  for (const item of assignments.data) {
    if (item.projectId === projectId && item.moduleId === moduleId && item.moduleType === 'threed'
        && item.assetType === config.assetType && item.isActive === true && typeof item.assetId === 'number') {
      assigned.add(item.assetId);
    }
  }
  const items = await readCatalog(config.fetchEndpoint, row => {
    // A Task can be readable in the public catalog without being assignable by this owner.
    if (config.assetType === 'threed_tasks' && (!userId || row.userId !== userId)) return;
    return describe(row, config, assigned);
  }, signal);
  return items.sort((a, b) => Number(b.assigned) - Number(a.assigned));
}

export function readActiveFarmBots() {
  return readCatalog('/api/threed/farmbots?isActive=true', row => ({
    id: Number(row.id),
    name: text(row.name),
    assetCode: text(row.assetCode),
    status: text(row.status),
  }));
}

async function readCatalog<T extends { id: number }>(
  endpoint: string,
  project: (row: Record<string, unknown>) => T | undefined,
  signal?: AbortSignal,
) {
  const entries: T[] = [];
  const ids = new Set<number>();
  let offset = 0;
  // Keep only the card fields, never accumulate full Model/File payloads between pages.
  while (true) {
    const { data, pagination } = await readPage(`${endpoint}${endpoint.includes('?') ? '&' : '?'}limit=100&offset=${offset}`, signal);
    // Some SQL count results (including Tasks) arrive as decimal strings.
    const raw = pagination?.total;
    const total = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw;
    if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0) throw new Error('Missing asset count.');
    for (const row of data) {
      const id = row.id;
      if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1 || ids.has(id)) {
        throw new Error('Asset list changed while loading. Try again.');
      }
      ids.add(id);
      const asset = project(row);
      if (asset) entries.push(asset);
    }
    offset += data.length;
    if (offset >= total) break;
    if (!data.length) throw new Error('Incomplete asset list.');
  }
  return entries;
}
