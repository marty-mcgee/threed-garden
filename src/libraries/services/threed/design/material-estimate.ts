import { distance, signedArea, type DesignDocument } from './document';
import { METRES_PER_FOOT } from '../scene-units';
import { materialQuantities } from './material-quantities';
import { costFields, type Basis, type EstimateDraft, type MaterialRule, type Product } from './estimate-contract';

export function unit(basis: Basis, units: Product['units']) {
  const length = units === 'metric' ? 'm' : 'ft';
  if (basis.includes('area')) return length + '²';
  if (basis.includes('volume')) return length + '³';
  return basis.includes('length') || basis === 'Landscape perimeter' ? length : 'each';
}

export const landscapePresets = {
  Soil: [
    ['Planting soil', 'Landscape volume'],
  ],
  Planting: [
    ['Plants', 'Landscape area'],
  ],
  'Raised beds': [
    ['Bed edging', 'Landscape perimeter'],
    ['Bed fill', 'Landscape volume'],
  ],
  Irrigation: [
    ['Perimeter tubing', 'Landscape perimeter'],
    ['Connection kit', 'Landscape count'],
  ],
  Paving: [
    ['Pavers', 'Landscape area'],
    ['Base aggregate', 'Landscape volume'],
  ],
  Fencing: [
    ['Fence run', 'Landscape perimeter'],
  ],
  'FarmBot installation': [
    ['Mounting kit', 'Landscape count'],
    ['Bed supports', 'Landscape perimeter'],
  ],
} as const;

export function landscapeRules(name: keyof typeof landscapePresets, ids: string[], units: Product['units']) {
  return landscapePresets[name].map(([material, basis]) => ({
    ...newRule(basis, units, material),
    assembly: name,
    sources: [...new Set(ids)],
    ...(name === 'Planting' ? {
      whole: true,
      purchaseUnit: 'plant',
      coverage: '',
    } : {}),
  }));
}

export function newRule(basis: Basis, units: Product['units'], material = ''): MaterialRule {
  return {
    id: crypto.randomUUID(),
    basis,
    units,
    material,
    purchaseUnit: unit(basis, units),
    whole: unit(basis, units) === 'each',
    coverage: '1',
    price: '',
    waste: '0',
    layers: '1',
    assembly: '',
    level: '',
    sources: [],
    supplier: '',
    region: '',
    sku: '',
  };
}

export const assemblies = {
  'Exterior wall': [
    'Siding',
    'Insulation',
    'Drywall',
  ],
  'Interior partition': [
    'Drywall',
    'Acoustic insulation',
  ],
  'Roof covering': [
    'Underlayment',
    'Shingles',
  ],
  'Finished floor': [
    'Underlayment',
    'Flooring',
  ],
  'Slab foundation': [
    'Concrete',
    'Vapor barrier',
  ],
};
export function buildAssembly(name: keyof typeof assemblies, units: Product['units']) {
  const basis: Record<keyof typeof assemblies, Basis> = {
    'Roof covering': 'Net roof area',
    'Finished floor': 'Floor area',
    'Slab foundation': 'Floor area',
    'Interior partition': 'Net wall area · one face',
    'Exterior wall': 'Net wall area · one face',
  };
  return assemblies[name].map(material => ({
    ...newRule(name === 'Slab foundation' && material === 'Concrete' ? 'Floor volume' : basis[name], units, material),
    assembly: name,
    layers: name === 'Interior partition' && material === 'Drywall' ? '2' : '1',
  }));
}

export function measureEstimate(doc: DesignDocument) {
  const levels = new Map<string, string>();
  for (const host of [...doc.floors, ...doc.walls, ...doc.roofs, ...(doc.stairs ?? [])]) levels.set(host.id, host.levelId);
  for (const item of doc.openings) levels.set(item.id, levels.get(item.wallId)!);
  for (const item of doc.roofOpenings) levels.set(item.id, levels.get(item.roofId)!);
  const quantities = materialQuantities(doc);
  if (doc.floors.length) {
    const nodes = new Map(doc.nodes.map(node => [node.id, node]));
    const surfaces = doc.floors.map(floor => {
      const points = floor.vertices.map(id => nodes.get(id)!);
      const area = Math.abs(signedArea(points));
      return {
        id: floor.id,
        name: floor.name || floor.id,
        values: {
          'Landscape area': area,
          'Landscape volume': area * floor.thickness,
          'Landscape perimeter': points.reduce((sum, point, index) => sum + distance(point, points[(index + 1) % points.length]), 0),
          'Landscape count': 1,
        },
      };
    });
    for (const [label, dimension] of [
      ['Landscape area', 2],
      ['Landscape volume', 3],
      ['Landscape perimeter', 1],
      ['Landscape count', 0],
    ] as const) {
      const sources = surfaces.map(surface => ({
        id: surface.id,
        name: surface.name,
        value: surface.values[label],
      }));
      quantities.push({
        label,
        dimension,
        sources,
        total: sources.reduce((sum, source) => sum + source.value, 0),
      });
    }
  }
  return quantities.map(row => ({
    ...row,
    sources: row.sources.map(source => ({
      ...source,
      level: levels.get(source.id)!,
    })),
  }));
}
export type Measurements = ReturnType<typeof measureEstimate>;
/** A price is comparable only when it buys the same quantity of the same product. */
export function comparableOffer(rule: MaterialRule, product: Product) {
  return rule.sku === product.sku && rule.supplier === product.supplier
    && rule.basis === product.basis && rule.units === product.units
    && rule.purchaseUnit === product.purchaseUnit && rule.whole === product.whole
    && Number(rule.coverage) === Number(product.coverage);
}
export function eligibleSources(rows: Measurements, rule: MaterialRule) {
  return rows.find(row => row.label === rule.basis)?.sources.filter(source => !rule.level || source.level === rule.level) ?? [];
}

const roundCents = (amount: number) => Math.round(amount + Number.EPSILON * amount);
export function calculateEstimate(draft: EstimateDraft, rows: Measurements, frozen?: number[]) {
  const covered = new Set<string>();
  const lines = draft.rules.map((rule, index) => {
    const selected = new Set(rule.sources);
    const requiresSelection = rule.basis.startsWith('Landscape ');
    const sources = eligibleSources(rows, rule).filter(item => selected.size ? selected.has(item.id) : !requiresSelection);
    const dimension = rows.find(row => row.label === rule.basis)?.dimension ?? 0;
    const measured = frozen?.[index] ?? sources.reduce((sum, item) => sum + item.value, 0)
      / (rule.units === 'metric' ? 1 : METRES_PER_FOOT ** dimension);
    const problems: string[] = [];
    if (!frozen && (!sources.length || (selected.size && sources.length !== selected.size))) problems.push('Check missing or moved objects');
    if (!rule.material.trim()) problems.push('Name the material');
    if (!rule.purchaseUnit.trim() || !Number(rule.coverage) || !Number(rule.layers) || rule.waste === '') problems.push('Check coverage, layers, waste and unit');
    if (!problems.length) for (const source of sources) covered.add(source.id);
    const needed = measured * Number(rule.layers) * (1 + Number(rule.waste) / 100) / Number(rule.coverage);
    // Remove unit conversion noise at exact package boundaries.
    const quantity = rule.whole ? Math.ceil(needed - 4 * Number.EPSILON * needed) : needed;
    const order = !problems.length && Number.isFinite(quantity) && quantity >= 0 ? quantity : null;
    if (rule.price === '') problems.push('Enter a price');
    const amount = order === null || rule.price === '' ? null : roundCents(order * Number(rule.price) * 100);
    if (amount !== null && !Number.isSafeInteger(amount)) problems.push('Amount exceeds supported range');
    return {
      rule,
      measured,
      sources,
      order,
      amount: problems.length ? null : amount,
      problems,
    };
  });
  const unassigned = new Map<string, string>();
  if (!frozen) for (const row of rows) {
    for (const source of row.sources) if (!covered.has(source.id)) unassigned.set(source.id, source.name);
  }
  const materials = lines.reduce((sum, line) => sum + (line.amount ?? 0), 0);
  const { costs } = draft;
  const labor = roundCents(Number(costs.labor) * 100);
  const equipment = roundCents(Number(costs.equipment) * 100);
  const delivery = roundCents(Number(costs.delivery) * 100);
  const tax = roundCents(materials * Number(costs.tax) / 100);
  const direct = materials + labor + equipment + delivery + tax;
  const overhead = roundCents(direct * Number(costs.overhead) / 100);
  const contingency = roundCents((direct + overhead) * Number(costs.contingency) / 100);
  const total = direct + overhead + contingency;
  const totals = {
    Materials: materials,
    Labor: labor,
    Equipment: equipment,
    Delivery: delivery,
    'Materials tax': tax,
    Overhead: overhead,
    Contingency: contingency,
    Total: total,
  };
  const valid = Number.isSafeInteger(total) && !costFields.some(key => costs[key] === '') && lines.length > 0 && lines.every(line => !line.problems.length);
  return {
    lines,
    totals,
    valid,
    unassigned,
  };
}
export type EstimateReport = ReturnType<typeof calculateEstimate>;
export const dollars = (cents: number) => Number.isSafeInteger(cents)
  ? (cents / 100).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
  }) : 'Out of range';

export function estimateCsv(title: string, report: EstimateReport) {
  const escape = (value: string) => '"' + (/^\s*[=+@-]/.test(value) ? "'" : '') + value.replaceAll('"', '""') + '"';
  const records = [
    [title, report.valid ? 'Assigned items' : 'Incomplete estimate', 'USD'],
    ['Assembly', 'Material', 'Basis', 'Scope', 'Source IDs', 'Measured', 'Unit', 'Layers', 'Waste %', 'Coverage', 'Whole packs', 'Order', 'Purchase unit', 'Price USD', 'Cost USD', 'Supplier', 'Region', 'SKU', 'Review'],
    ...report.lines.map(({ rule, measured, sources, order, amount, problems }) => [
      rule.assembly,
      rule.material,
      rule.basis,
      rule.level || 'Entire Project',
      (sources.length ? sources.map(item => item.id) : rule.sources).join(' '),
      String(measured),
      unit(rule.basis, rule.units),
      rule.layers,
      rule.waste,
      rule.coverage,
      rule.whole ? 'Yes' : 'No',
      order === null ? '' : String(order),
      rule.purchaseUnit,
      rule.price,
      amount === null ? '' : (amount / 100).toFixed(2),
      rule.supplier,
      rule.region,
      rule.sku,
      problems.join('. '),
    ]),
    ...Object.entries(report.totals).map(([label, cents]) => [
      !report.valid && label === 'Total' ? 'Priced subtotal' : label,
      Number.isSafeInteger(cents) ? (cents / 100).toFixed(2) : 'Out of range',
    ]),
    ...Array.from(report.unassigned, ([key, name]) => ['Unassigned', key, name]),
  ];
  return records.map(row => row.map(escape).join(',')).join('\r\n');
}
