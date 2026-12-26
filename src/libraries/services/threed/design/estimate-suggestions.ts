import { adjacentFloorSides, type DesignDocument } from './document';
import type { Basis, MaterialRule, Product } from './estimate-contract';
import { assemblies, eligibleSources, newRule, type Measurements } from './material-estimate';

type Suggestion = {
  basis: Basis;
  material: string;
  assembly: string;
  level: string;
  layers: string;
  reason: string;
  optional: boolean;
  dimension: Measurements[number]['dimension'];
  sources: Measurements[number]['sources'];
};

const singleMaterials = {
  Windows: 'Window',
  Doors: 'Door',
  Skylights: 'Skylight',
  'Deck area': 'Decking',
  'Patio area': 'Patio finish',
  'Driveway area': 'Driveway finish',
  'Railing plan length': 'Railing',
  'Stair steps': 'Stair tread',
} as const;

export function suggestMaterials(doc: DesignDocument, rows: Measurements, rules: MaterialRule[]) {
  const assigned = new Set<string>();
  for (const rule of rules) {
    if (rule.basis.startsWith('Landscape ') && !rule.sources.length) continue;
    const ids = new Set(rule.sources);
    for (const source of eligibleSources(rows, rule)) {
      if (!ids.size || ids.has(source.id)) assigned.add(source.id);
    }
  }
  const groups = new Map<string, Suggestion>();
  const walls = new Map(doc.walls.map(wall => [wall.id, wall]));
  for (const row of rows) {
    const basis = row.label as Basis;
    for (const source of row.sources) {
      if (assigned.has(source.id) || source.value <= 0) continue;
      function propose(material: string, assembly = '', reason = '', optional = false, layers = '1') {
        const key = JSON.stringify([source.level, basis, assembly, material]);
        let group = groups.get(key);
        if (!group) {
          group = {
            basis,
            material,
            assembly,
            level: source.level,
            layers,
            reason,
            optional,
            dimension: row.dimension,
            sources: [],
          };
          groups.set(key, group);
        }
        group.sources.push(source);
      }
      if (basis === 'Net wall area · one face') {
        const sides = adjacentFloorSides(doc, walls.get(source.id)!);
        if (!sides.size) {
          propose('Wall finish', 'Unclassified wall', 'No shared indoor floor edge. Check which face needs a finish.', true);
          continue;
        }
        const exterior = sides.size === 1;
        const assembly = exterior ? 'Exterior wall' : 'Interior partition';
        const reason = exterior ? 'Indoor floor on one side. Confirm exterior exposure.' : 'Indoor floors on both sides.';
        for (const material of [...assemblies[assembly], 'Paint']) {
          const both = !exterior && (material === 'Drywall' || material === 'Paint');
          propose(material, assembly, reason, false, both ? '2' : '1');
        }
      } else if (basis === 'Net roof area') {
        for (const material of assemblies['Roof covering']) propose(material, 'Roof covering', 'Confirm roof finish and waterproofing.');
      } else if (basis === 'Floor area') {
        for (const material of assemblies['Finished floor']) propose(material, 'Finished floor');
      } else if (basis === 'Floor volume') {
        propose('Concrete', 'Slab', 'Only include confirmed concrete slabs. Check modeled thickness and foundation scope.', true);
      } else if (Object.hasOwn(singleMaterials, basis)) {
        propose(singleMaterials[basis as keyof typeof singleMaterials]);
      }
    }
  }
  return {
    groups: Array.from(groups.values()),
    assigned: assigned.size,
  };
}

export function suggestedRule(group: Suggestion, units: Product['units'], ids: string[]): MaterialRule {
  const selected = new Set(ids);
  const sources = group.sources.filter(item => selected.has(item.id)).map(item => item.id);
  // An empty sources list means all current and future matches in the editor.
  if (!sources.length) throw new Error('Select at least one object for the suggested material.');
  return {
    ...newRule(group.basis, units, group.material),
    assembly: group.assembly,
    level: group.level,
    layers: group.layers,
    sources,
  };
}
