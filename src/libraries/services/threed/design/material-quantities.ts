import { METRES_PER_FOOT } from '../scene-units';
import {
  distance,
  floorSurfaceLabel,
  roofOpeningFootprint,
  signedArea,
  stairLayout,
  wallOpeningFace,
  type DesignDocument,
} from './document';

type Dimension = 0 | 1 | 2 | 3;
type Contribution = {
  id: string;
  name: string;
  value: number;
};
type Quantity = {
  label: string;
  dimension: Dimension;
  total: number;
  sources: Contribution[];
};

/** Measure each native host once, independently of visibility and rendered meshes. */
export function materialQuantities(doc: DesignDocument, levelId?: string) {
  const rows = new Map<string, Quantity>();
  const nodes = new Map(doc.nodes.map(node => [node.id, node]));
  const area = (ids: string[]) => Math.abs(signedArea(ids.map(id => nodes.get(id)!)));
  const includes = (host: { levelId: string }) => levelId === undefined || host.levelId === levelId;
  function add(label: string, dimension: Dimension, entity: { id: string; name?: string }, value: number) {
    const row: Quantity = rows.get(label) ?? {
      label,
      dimension,
      total: 0,
      sources: [],
    };
    row.total += value;
    row.sources.push({
      id: entity.id,
      name: entity.name || entity.id,
      value,
    });
    rows.set(label, row);
  }

  const walls = new Map(doc.walls.filter(includes).map(wall => [wall.id, wall]));
  const wallCuts = new Map<string, number>();
  for (const opening of doc.openings) {
    if (!walls.has(opening.wallId)) continue;
    const cut = Math.abs(signedArea(wallOpeningFace(opening)));
    wallCuts.set(opening.wallId, (wallCuts.get(opening.wallId) ?? 0) + cut);
    if (opening.kind === 'door') add('Doors', 0, opening, 1);
    if (opening.kind === 'window') add('Windows', 0, opening, 1);
  }
  for (const wall of walls.values()) {
    const length = distance(nodes.get(wall.start)!, nodes.get(wall.end)!);
    if (wall.railing) {
      add('Railing plan length', 1, wall, length);
      continue;
    }
    const gross = length * (wall.height + (wall.endHeight ?? wall.height)) / 2;
    const net = gross - (wallCuts.get(wall.id) ?? 0);
    add('Wall length', 1, wall, length);
    add('Net wall area · one face', 2, wall, net);
    add('Wall volume', 3, wall, net * wall.thickness);
  }
  for (const floor of doc.floors.filter(includes)) {
    const label = floorSurfaceLabel(floor);
    const surface = area(floor.vertices);
    add(label + ' area', 2, floor, surface);
    add(label + ' volume', 3, floor, surface * floor.thickness);
  }
  const roofs = new Map(doc.roofs.filter(includes).map(roof => [roof.id, roof]));
  const roofCuts = new Map<string, number>();
  for (const opening of doc.roofOpenings) {
    if (!roofs.has(opening.roofId)) continue;
    const cut = Math.abs(signedArea(roofOpeningFootprint(doc, opening)));
    roofCuts.set(opening.roofId, (roofCuts.get(opening.roofId) ?? 0) + cut);
    if (opening.kind === 'skylight') add('Skylights', 0, opening, 1);
  }
  for (const roof of roofs.values()) {
    // Both gable planes have the same rise per 12 units of horizontal run.
    const slope = roof.kind === 'flat' ? 1 : Math.hypot(1, roof.pitch / 12);
    add('Net roof area', 2, roof, (area(roof.vertices) - (roofCuts.get(roof.id) ?? 0)) * slope);
  }
  for (const stair of (doc.stairs ?? []).filter(includes)) {
    add('Stair steps', 0, stair, stairLayout(stair).count);
  }
  return Array.from(rows.values());
}

export function formatQuantity(value: number, dimension: Dimension, units: 'imperial' | 'metric') {
  if (!dimension) return String(value);
  const scaled = units === 'metric' ? value : value / METRES_PER_FOOT ** dimension;
  const suffix = units === 'metric' ? 'm' : 'ft';
  const number = scaled > 0 && scaled < 0.01 ? '<0.01' : scaled.toFixed(2);
  return number + ' ' + suffix + (dimension === 2 ? '²' : dimension === 3 ? '³' : '');
}
