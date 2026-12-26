/** Owner-only Project estimate. Prices are per purchase unit in USD. */
export const bases = [
  'Net wall area · one face',
  'Wall length',
  'Wall volume',
  'Railing plan length',
  'Floor area',
  'Floor volume',
  'Deck area',
  'Deck volume',
  'Patio area',
  'Patio volume',
  'Driveway area',
  'Driveway volume',
  'Net roof area',
  'Windows',
  'Doors',
  'Skylights',
  'Stair steps',
  'Landscape area',
  'Landscape volume',
  'Landscape perimeter',
  'Landscape count',
] as const;

export type Basis = typeof bases[number];
export type Product = {
  material: string;
  basis: Basis;
  units: 'imperial' | 'metric';
  purchaseUnit: string;
  coverage: string;
  whole: boolean;
  price: string;
  supplier: string;
  region: string;
  sku: string;
};
export type MaterialRule = Product & {
  id: string;
  assembly: string;
  level: string;
  sources: string[];
  waste: string;
  layers: string;
};
export const costFields = [
  'labor',
  'equipment',
  'delivery',
  'tax',
  'overhead',
  'contingency',
] as const;
export type Costs = Record<typeof costFields[number], string>;
export type EstimateDraft = {
  rules: MaterialRule[];
  costs: Costs;
};
export type Revision = EstimateDraft & {
  date: string;
  name: string;
  quantities: number[];
};
export type ProjectEstimate = EstimateDraft & {
  version: 1;
  revisions: Revision[];
};

export function emptyEstimate(): ProjectEstimate {
  return {
    version: 1,
    rules: [],
    revisions: [],
    costs: {
      labor: '0',
      equipment: '0',
      delivery: '0',
      tax: '0',
      overhead: '0',
      contingency: '0',
    },
  };
}

export class EstimateError extends Error {}

function invalid(message = 'Invalid Materials & Estimates data.'): never {
  throw new EstimateError(message);
}
function fields(input: unknown, keys: string[]) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || Object.keys(input).length !== keys.length
    || !keys.every(key => Object.hasOwn(input, key))) invalid();
  return input as Record<string, unknown>;
}
function text(input: unknown, limit = 96) {
  if (typeof input !== 'string' || input.length > limit || /[\u0000-\u001f]/.test(input)) invalid();
  return input;
}
function id(input: unknown) {
  if (typeof input !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(input)) invalid();
  return input;
}
function list<T>(input: unknown, max: number, parse: (value: unknown) => T): T[] {
  if (!Array.isArray(input) || input.length > max) invalid('Invalid list or too many entries in estimate.');
  return input.map(parse);
}
function decimal(input: unknown, max: number) {
  if (typeof input !== 'string' || (input !== '' && !/^(?:\d{1,9}(?:\.\d{0,6})?|\.\d{1,6})$/.test(input))
    || Number(input) > max) invalid('Use a nonnegative amount within range and up to six decimal places.');
  return input;
}

function product(row: Record<string, unknown>): Product {
  if (!bases.includes(row.basis as Basis) || (row.units !== 'metric' && row.units !== 'imperial')
    || typeof row.whole !== 'boolean') invalid();
  return {
    material: text(row.material),
    basis: row.basis as Basis,
    units: row.units,
    purchaseUnit: text(row.purchaseUnit, 32),
    coverage: decimal(row.coverage, 1_000_000),
    whole: row.whole,
    price: decimal(row.price, 10_000_000),
    supplier: text(row.supplier),
    region: text(row.region),
    sku: text(row.sku),
  };
}
const productKeys = [
  'material',
  'basis',
  'units',
  'purchaseUnit',
  'coverage',
  'whole',
  'price',
  'supplier',
  'region',
  'sku',
];

export function parseCatalog(input: unknown) {
  const file = fields(input, ['version', 'currency', 'products']);
  if (file.version !== 1 || file.currency !== 'USD') invalid('Use a version 1 USD supplier catalog.');
  const products = list(file.products, 1000, item => {
    const entry = product(fields(item, productKeys));
    if (![entry.material, entry.purchaseUnit, entry.supplier, entry.region, entry.sku, entry.price].every(value => value.trim())
      || Number(entry.coverage) <= 0) invalid('Each product needs a supplier, region, SKU, material, purchase unit, coverage and price.');
    return entry;
  });
  if (!products.length) invalid('Catalog is empty.');
  const keys = products.map(item => JSON.stringify([item.supplier, item.region, item.sku]));
  if (new Set(keys).size !== products.length) invalid('Duplicate supplier, region and SKU in catalog.');
  return products;
}

export function parseMaterialRule(value: unknown): MaterialRule {
  const row = fields(value, [...productKeys, 'id', 'assembly', 'level', 'sources', 'waste', 'layers']);
  const sources = list(row.sources, 2000, id);
  if (new Set(sources).size !== sources.length) invalid();
  return {
    ...product(row),
    id: id(row.id),
    assembly: text(row.assembly),
    level: row.level === '' ? '' : id(row.level),
    sources,
    waste: decimal(row.waste, 100),
    layers: decimal(row.layers, 100),
  };
}
function draft(row: Record<string, unknown>): EstimateDraft {
  const costs = fields(row.costs, [...costFields]);
  const rules = list(row.rules, 200, parseMaterialRule);
  if (new Set(rules.map(item => item.id)).size !== rules.length) invalid();
  return {
    rules,
    costs: {
      labor: decimal(costs.labor, 100_000_000),
      equipment: decimal(costs.equipment, 100_000_000),
      delivery: decimal(costs.delivery, 100_000_000),
      tax: decimal(costs.tax, 100),
      overhead: decimal(costs.overhead, 100),
      contingency: decimal(costs.contingency, 100),
    },
  };
}

export function parseEstimate(value: unknown): ProjectEstimate {
  const row = fields(value, ['version', 'rules', 'costs', 'revisions']);
  if (row.version !== 1) invalid();
  if (new TextEncoder().encode(JSON.stringify(value)).length > 262144) invalid('Estimate exceeds 256 KiB. Export and remove older revisions before saving.');
  const dates = new Set<string>();
  return {
    version: 1,
    ...draft(row),
    revisions: list(row.revisions, 20, entry => {
      const record = fields(entry, ['date', 'name', 'rules', 'costs', 'quantities']);
      const data = draft(record);
      const date = text(record.date, 32);
      const name = text(record.name);
      if (!Number.isFinite(Date.parse(date)) || new Date(date).toISOString() !== date || dates.has(date) || !name.trim()) invalid();
      dates.add(date);
      const quantities = list(record.quantities, 200, amount => {
        if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > Number.MAX_SAFE_INTEGER) invalid();
        return amount;
      });
      if (quantities.length !== data.rules.length) invalid();
      return {
        ...data,
        name,
        date,
        quantities,
      };
    }),
  };
}
