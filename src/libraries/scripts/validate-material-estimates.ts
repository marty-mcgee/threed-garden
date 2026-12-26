import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newDesign, validateDesign } from '../services/threed/design/document';
import { emptyEstimate, parseCatalog, parseEstimate } from '../services/threed/design/estimate-contract';
import { suggestMaterials, suggestedRule } from '../services/threed/design/estimate-suggestions';
import {
  buildAssembly,
  calculateEstimate,
  comparableOffer,
  estimateCsv,
  landscapePresets,
  landscapeRules,
  measureEstimate,
  newRule,
} from '../services/threed/design/material-estimate';

const doc = validateDesign({
  ...newDesign(),
  nodes: [
    { id: 'a', x: 0, z: 0 },
    { id: 'b', x: 3.048, z: 0 },
    { id: 'c', x: 3.048, z: 3.048 },
    { id: 'd', x: 0, z: 3.048 },
  ],
  floors: [{
    id: 'floor',
    levelId: 'ground',
    vertices: ['a', 'b', 'c', 'd'],
    thickness: 0.1524,
    elevation: 0,
  }],
});
const rows = measureEstimate(doc);
for (const name of Object.keys(landscapePresets) as (keyof typeof landscapePresets)[]) {
  const garden = emptyEstimate();
  garden.rules = landscapeRules(name, ['floor'], 'imperial');
  for (const rule of garden.rules) rule.price = '1';
  if (name === 'Planting') {
    assert.equal(calculateEstimate(garden, rows).valid, false);
    garden.rules[0].coverage = '3';
  }
  const priced = calculateEstimate(parseEstimate(garden), rows);
  assert(priced.valid);
  const expected = new Map([
    ['Landscape area', 100],
    ['Landscape volume', 50],
    ['Landscape perimeter', 40],
    ['Landscape count', 1],
  ]);
  for (const line of priced.lines) assert(Math.abs(line.measured - expected.get(line.rule.basis)!) < 1e-8);
  if (name === 'Planting') assert.equal(priced.lines[0].order, 34);
  garden.rules[0].sources = [];
  assert.equal(calculateEstimate(garden, rows).valid, false);
  assert.equal(calculateEstimate(garden, rows).lines[0].sources.length, 0);
}
const wall = {
  id: 'outer',
  start: 'a',
  end: 'b',
  levelId: 'ground',
  height: 3,
  thickness: .15,
  elevation: 0,
};
const house = validateDesign({
  ...doc,
  nodes: [
    ...doc.nodes,
    { id: 'e', x: 6, z: 0 },
    { id: 'f', x: 6, z: 3.048 },
    { id: 'g', x: 8, z: 0 },
  ],
  floors: [
    ...doc.floors,
    {
      ...doc.floors[0],
      id: 'second',
      vertices: ['b', 'e', 'f', 'c'],
    },
  ],
  walls: [
    wall,
    { ...wall, id: 'partition', start: 'b', end: 'c' },
    { ...wall, id: 'unknown', start: 'e', end: 'g' },
  ],
});
const measured = measureEstimate(house);
const proposed = suggestMaterials(house, measured, []);
const siding = proposed.groups.find(group => group.material === 'Siding')!;
assert.deepEqual(siding.sources.map(source => source.id), ['outer']);
const partition = proposed.groups.find(group => group.assembly === 'Interior partition' && group.material === 'Drywall')!;
assert.equal(partition.layers, '2');
assert.equal(partition.sources[0].id, 'partition');
assert(proposed.groups.find(group => group.assembly === 'Unclassified wall')?.optional);
assert(proposed.groups.find(group => group.material === 'Concrete')?.optional);
assert.throws(() => suggestedRule(siding, 'imperial', []));
const floor = proposed.groups.find(group => group.material === 'Flooring')!;
const one = suggestedRule(floor, 'metric', ['floor']);
assert.deepEqual(one.sources, ['floor']);
assert.equal(one.price, '');
const remaining = suggestMaterials(house, measured, [one]);
assert.deepEqual(remaining.groups.find(group => group.material === 'Flooring')?.sources.map(source => source.id), ['second']);
const generated = proposed.groups.map(group => suggestedRule(group, 'imperial', group.sources.map(source => source.id)));
assert.equal(suggestMaterials(house, measured, generated).groups.length, 0);
assert(!suggestMaterials(house, measured, [newRule('Wall length', 'metric')]).groups.some(group => group.basis.includes('wall')));
const generatedDraft = parseEstimate({ ...emptyEstimate(), rules: generated });
assert.equal(calculateEstimate(generatedDraft, measured).valid, false);
console.log('PASS: floor adjacency, optional slab and uncertain walls, explicit sources, existing assignments and repeat generation.');
const draft = emptyEstimate();
const flooring = {
  ...newRule('Floor area', 'imperial', 'Oak'),
  price: '10.25',
  waste: '10',
  whole: true,
  purchaseUnit: 'box',
  coverage: '20',
};
draft.rules.push(flooring);
draft.costs = {
  labor: '100',
  equipment: '20',
  delivery: '10',
  tax: '10',
  overhead: '10',
  contingency: '5',
};
const estimate = calculateEstimate(draft, rows);
assert.equal(estimate.lines[0].order, 6);
assert.deepEqual(estimate.totals, {
  Materials: 6150,
  Labor: 10000,
  Equipment: 2000,
  Delivery: 1000,
  'Materials tax': 615,
  Overhead: 1977,
  Contingency: 1087,
  Total: 22829,
});
assert.equal(estimate.unassigned.size, 0);
assert.equal(calculateEstimate(draft, []).valid, false);
assert.equal(calculateEstimate(draft, [], [100]).totals.Total, 22829);
flooring.waste = '0';
assert.equal(calculateEstimate(draft, rows).lines[0].order, 5);
flooring.price = '';
assert.equal(calculateEstimate(draft, rows).valid, false);
flooring.price = '0';
assert.equal(calculateEstimate(draft, rows).valid, true);
flooring.coverage = '0';
assert.equal(calculateEstimate(draft, rows).valid, false);
flooring.coverage = '20';
flooring.sources = ['missing'];
assert.equal(calculateEstimate(draft, rows).valid, false);
flooring.sources = ['floor'];
flooring.level = 'elsewhere';
assert.equal(calculateEstimate(draft, rows).valid, false);
flooring.level = 'ground';
flooring.material = '=1+1';
assert(estimateCsv('Example', calculateEstimate(draft, rows)).includes('"\'=1+1"'));
assert.equal(buildAssembly('Interior partition', 'metric')[0].layers, '2');
const catalog = JSON.parse(readFileSync('public/templates/materials-catalog.json', 'utf8'));
assert.equal(parseCatalog(catalog)[0].sku, 'EXAMPLE-001');
const product = parseCatalog(catalog)[0];
const board = {
  ...newRule(product.basis, product.units),
  ...product,
};
assert(comparableOffer(board, { ...product, region: 'Another region' }));
assert(!comparableOffer(board, { ...product, coverage: '48' }));
assert(!comparableOffer(board, { ...product, supplier: 'Different supplier' }));
assert.throws(() => parseCatalog({ ...catalog, products: [product, product] }));
assert.throws(() => parseCatalog({ ...catalog, currency: 'CAD' }));
assert.throws(() => parseCatalog({ ...catalog, products: [{ ...catalog.products[0], price: '-1' }] }));
assert.deepEqual(parseEstimate(draft), draft);
assert.throws(() => parseEstimate({ ...draft, projectId: 1 }));
assert.throws(() => parseEstimate({ ...draft, rules: [flooring, flooring] }));
assert.throws(() => parseEstimate({ ...draft, costs: { ...draft.costs, tax: '101' } }));
assert.throws(() => parseEstimate({ ...draft, rules: [{ ...flooring, coverage: 'Infinity' }] }));
assert.throws(() => parseEstimate({ ...draft, rules: [{ ...flooring, sources: ['floor', 'floor'] }] }));
console.log('PASS: Design estimate geometry, package rounding, construction costs, missing sources and prices, supplier contract and CSV.');
