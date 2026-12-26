import { EstimateError, parseMaterialRule, type MaterialRule } from './estimate-contract';
import type { Measurements } from './material-estimate';

export type LibraryMaterial = Omit<MaterialRule, 'id' | 'level' | 'sources'>;
export type LibraryEntry = {
  name: string;
  kind: 'Material' | 'Assembly';
  items: LibraryMaterial[];
};
export type SavedLibraryEntry = LibraryEntry & {
  id: number;
  revision: number;
  isPublic: boolean;
  sharedProjectId: number | null;
};

export function parseLibraryEntry(input: unknown): LibraryEntry {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new EstimateError('Expected a Library entry.');
  const row = input as Record<string, unknown>;
  if (Object.keys(row).some(key => !['kind', 'name', 'items'].includes(key))
    || typeof row.name !== 'string' || !row.name.trim() || row.name.length > 96 || /[\u0000-\u001f]/.test(row.name)
    || !Array.isArray(row.items) || row.items.length > 200
    || (row.kind !== 'Material' && row.kind !== 'Assembly')
    || (row.kind === 'Material' ? row.items.length !== 1 : row.items.length < 2)) {
    throw new EstimateError('Check the Library name and item count.');
  }
  const items = row.items.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item) || 'id' in item || 'sources' in item || 'level' in item) {
      throw new EstimateError('Library specifications cannot contain Project assignments.');
    }
    const rule = parseMaterialRule({
      ...item,
      id: 'library',
      level: '',
      sources: [],
    });
    if (!rule.material.trim() || !rule.purchaseUnit.trim() || !Number(rule.coverage) || !Number(rule.layers) || !rule.waste) {
      throw new EstimateError('Complete material, unit, coverage, layers and waste before saving.');
    }
    return libraryMaterial(rule);
  });
  return {
    name: row.name.trim(),
    kind: row.kind,
    items,
  };
}

export function sharedSpecification(item: LibraryMaterial): LibraryMaterial {
  const { material, basis, units, coverage, purchaseUnit, whole, layers, waste } = item;
  return {
    material,
    basis,
    units,
    coverage,
    purchaseUnit,
    whole,
    layers,
    waste,
    assembly: '',
    price: '',
    supplier: '',
    sku: '',
    region: '',
  };
}

// Copy purchase specifications only. Project geometry and costs stay with their owner.
export function libraryMaterial(rule: MaterialRule): LibraryMaterial {
  return {
    material: rule.material,
    assembly: rule.assembly,
    basis: rule.basis,
    units: rule.units,
    coverage: rule.coverage,
    purchaseUnit: rule.purchaseUnit,
    whole: rule.whole,
    layers: rule.layers,
    waste: rule.waste,
    price: rule.price,
    supplier: rule.supplier,
    region: rule.region,
    sku: rule.sku,
  };
}

export function libraryEntries(rules: MaterialRule[]): LibraryEntry[] {
  const entries = new Map<string, LibraryEntry>();
  const groups = new Map<string, MaterialRule[]>();
  function include(entry: LibraryEntry) {
    entries.set(JSON.stringify(entry), entry);
  }
  for (const rule of rules) {
    if (rule.material.trim()) include({
      name: rule.material,
      kind: 'Material',
      items: [libraryMaterial(rule)],
    });
    if (!rule.assembly.trim()) continue;
    // Generated assemblies can repeat on different Levels or distinct object selections.
    const scope = JSON.stringify([rule.assembly, rule.level, [...rule.sources].sort()]);
    const group = groups.get(scope) ?? [];
    group.push(rule);
    groups.set(scope, group);
  }
  for (const group of groups.values()) {
    if (group.length < 2 || group.some(rule => !rule.material.trim())) continue;
    include({
      name: group[0].assembly,
      kind: 'Assembly',
      items: group.map(libraryMaterial),
    });
  }
  return Array.from(entries.values());
}

export function libraryTargets(entry: LibraryEntry, rows: Measurements) {
  const matches = entry.items.map(item => rows.find(row => row.label === item.basis)?.sources ?? []);
  const sets = matches.slice(1).map(sources => new Set(sources.map(source => source.id)));
  return (matches[0] ?? []).filter(source => sets.every(ids => ids.has(source.id)));
}

export function copyLibraryEntry(entry: LibraryEntry, rows: Measurements, ids: string[]): MaterialRule[] {
  const targets = new Set(libraryTargets(entry, rows).map(source => source.id));
  if (!ids.length || ids.some(id => !targets.has(id))) throw new Error('Choose matching objects in this Design.');
  return entry.items.map(item => ({
    ...item,
    assembly: entry.kind === 'Assembly' ? entry.name : '',
    id: crypto.randomUUID(),
    level: '',
    sources: [...new Set(ids)],
  }));
}
