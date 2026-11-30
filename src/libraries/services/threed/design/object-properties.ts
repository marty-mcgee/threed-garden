import { INCH, stairEnvelope, stairFootprint, stairLayout, stairNormalizedOutline, cutoutBounds, entityLevelId, moveNodes, openingFootprint, roofFrame, roofOpeningFootprint, roundMetres, validateDesign, wallFrame, wallPlanGeometry, type DesignDocument, type DesignLevel, type DesignStairs, type PlanPoint } from './document';

export function entityPoints(doc: DesignDocument, id: string | null): PlanPoint[] {
  const wall = doc.walls.find(e => e.id === id), polygon = doc.floors.find(e => e.id === id) ?? doc.roofs.find(e => e.id === id);
  const opening = doc.openings.find(e => e.id === id), roofOpening = doc.roofOpenings.find(e => e.id === id);
  const stair = doc.stairs?.find(item => item.id === id);
  if (stair) return stairFootprint(doc, stair);
  if (opening) return openingFootprint(doc, opening);
  if (roofOpening) return roofOpeningFootprint(doc, roofOpening);
  return (wall ? [wall.start, wall.end] : polygon?.vertices ?? []).map(key => doc.nodes.find(node => node.id === key)!);
}
export function objectProperties(doc: DesignDocument, id: string | null) {
  const stair = doc.stairs?.find(item => item.id === id);
  if (stair) {
    const [startLeft, , endRight] = stairEnvelope(doc, stair);
    return {
      x: (startLeft.x + endRight.x) / 2,
      z: (startLeft.z + endRight.z) / 2,
      width: stair.width,
      depth: stairLayout(stair).run,
      rotation: stair.direction,
    };
  }
  const points = entityPoints(doc, id); if (!points.length) return null;
  const minX = Math.min(...points.map(p => p.x)), maxX = Math.max(...points.map(p => p.x)), minZ = Math.min(...points.map(p => p.z)), maxZ = Math.max(...points.map(p => p.z));
  const a = points[0], b = points[1];
  return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, width: maxX - minX, depth: maxZ - minZ, rotation: (Math.atan2(b.z - a.z, b.x - a.x) * 180 / Math.PI + 360) % 360 };
}
type StairFootprintSettings = Pick<DesignStairs, 'direction' | 'stepLength' | 'width' | 'outline'>;

/** Apply the new anchor and dimensions together, including any necessary detachment. */
export function setStairFootprint(doc: DesignDocument, id: string, start: PlanPoint, footprint: StairFootprintSettings, freshAnchorId?: string): DesignDocument {
  const stair = doc.stairs?.find(item => item.id === id);
  const anchor = doc.nodes.find(node => node.id === stair?.anchor);
  if (!stair || !anchor) throw new Error('Select a flight of Stairs to transform it.');
  const movesAnchor = roundMetres(start.x) !== anchor.x || roundMetres(start.z) !== anchor.z;
  const { direction, stepLength, width } = footprint;
  const outline = footprint.outline ?? stair.outline;
  if (!movesAnchor && direction === stair.direction && stepLength === stair.stepLength && width === stair.width && outline === stair.outline) return doc;
  const shared = movesAnchor && (doc.walls.some(wall => wall.start === anchor.id || wall.end === anchor.id)
    || doc.floors.some(floor => floor.vertices.includes(anchor.id))
    || doc.roofs.some(roof => roof.vertices.includes(anchor.id))
    || doc.stairs?.some(item => item.id !== id && item.anchor === anchor.id));
  const updatedAnchor = {
    id: shared ? freshAnchorId ?? crypto.randomUUID() : anchor.id,
    x: start.x,
    z: start.z,
  };
  let nodes = doc.nodes;
  if (movesAnchor) nodes = shared ? [...nodes, updatedAnchor] : nodes.map(node => node.id === anchor.id ? updatedAnchor : node);
  return validateDesign({
    ...doc,
    version: outline && doc.version < 15 ? 15 : doc.version,
    nodes,
    stairs: doc.stairs?.map(item => item.id === id ? {
      ...item,
      anchor: updatedAnchor.id,
      direction,
      stepLength,
      width,
      ...(outline && { outline }),
    } : item),
  });
}

/** Position a single flight by the center of its starting edge. */
export function setStairPosition(doc: DesignDocument, id: string, axis: 'x' | 'z', value: number): DesignDocument {
  const stair = doc.stairs?.find(item => item.id === id);
  const anchor = doc.nodes.find(node => node.id === stair?.anchor);
  if (!stair || !anchor) throw new Error('Select a flight of Stairs to position it.');
  return setStairFootprint(doc, id, { ...anchor, [axis]: value }, stair);
}

/** Refit the saved frame around points expressed in the original flight's coordinates. */
export function setStairOutline(doc: DesignDocument, stair: DesignStairs, points?: PlanPoint[], freshAnchorId?: string): DesignDocument {
  if (!points) {
    if (!stair.outline) return doc;
    const { outline, ...flight } = stair;
    return validateDesign({ ...doc, stairs: doc.stairs?.map(item => item.id === stair.id ? flight : item) });
  }
  if (JSON.stringify(points) === JSON.stringify(stairNormalizedOutline(stair))) return doc;
  const anchor = doc.nodes.find(node => node.id === stair.anchor)!;
  const { count, run } = stairLayout(stair);
  const xs = points.map(point => point.x);
  const zs = points.map(point => point.z);
  const minX = Math.min(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  const stepLength = Math.max(INCH, (Math.max(...xs) - minX) * stair.stepLength);
  const width = Math.max(INCH, (maxZ - minZ) * stair.width);
  const centerZ = (minZ + maxZ) / 2;
  const along = minX * run;
  const across = (centerZ - .5) * stair.width;
  const angle = stair.direction * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return setStairFootprint(doc, stair.id, {
    x: anchor.x + cos * along - sin * across,
    z: anchor.z + sin * along + cos * across,
  }, {
    direction: stair.direction,
    stepLength,
    width,
    outline: points.map(point => ({
      x: roundMetres((point.x - minX) * run / (stepLength * count)),
      z: roundMetres(.5 + (point.z - centerZ) * stair.width / width),
    })),
  }, freshAnchorId);
}

export type ObjectEdit = { field: 'x' | 'z' | 'width' | 'depth' | 'rotation' | 'length'; value: number } | { field: 'flipX' | 'flipZ' };
/** Transform authoritative shared corners, never a generated mesh or reusable Model. */
export function editObject(doc: DesignDocument, id: string, edit: ObjectEdit): DesignDocument {
  const wall = doc.walls.find(e => e.id === id), polygon = doc.floors.find(e => e.id === id) ?? doc.roofs.find(e => e.id === id);
  const props = objectProperties(doc, id);
  const stair = doc.stairs?.find(item => item.id === id);
  if (stair && props) {
    const center = {
      x: edit.field === 'x' ? edit.value : props.x,
      z: edit.field === 'z' ? edit.value : props.z,
    };
    const footprint = {
      direction: stair.direction,
      stepLength: stair.stepLength,
      width: stair.width,
    };
    switch (edit.field) {
      case 'width': footprint.width = edit.value; break;
      case 'length':
      case 'depth': footprint.stepLength = roundMetres(edit.value / stairLayout(stair).count); break;
      case 'rotation': footprint.direction = edit.value; break;
      case 'flipX': footprint.direction = (540 - stair.direction) % 360; break;
      case 'flipZ': footprint.direction = (360 - stair.direction) % 360; break;
    }
    const angle = footprint.direction * Math.PI / 180;
    const halfRun = stairLayout({ ...stair, ...footprint }).run / 2;
    return setStairFootprint(doc, id, {
      x: center.x - Math.cos(angle) * halfRun,
      z: center.z - Math.sin(angle) * halfRun,
    }, {
      ...footprint,
      outline: edit.field === 'flipX' || edit.field === 'flipZ'
        ? stair.outline?.map(point => ({ ...point, z: roundMetres(1 - point.z) }))
        : stair.outline,
    });
  }
  if (!props || (!wall && !polygon)) throw new Error('Use the hosted opening offsets to move this object.');
  const keys = wall ? [wall.start, wall.end] : polygon!.vertices;
  const roof = doc.roofs.find(e => e.id === id), holes = doc.roofOpenings.filter(e => e.roofId === id);
  if (holes.length && (edit.field === 'width' || edit.field === 'depth')) throw new Error('Resize roof corners individually while it has openings. Roof-frame rectangles cannot be stretched on world axes.');
  let sx = 1, sz = 1, angle = 0, dx = 0, dz = 0;
  if (edit.field === 'x') dx = edit.value - props.x;
  if (edit.field === 'z') dz = edit.value - props.z;
  if (edit.field === 'rotation') angle = (edit.value - props.rotation) * Math.PI / 180;
  if (edit.field === 'flipX') sx = -1;
  if (edit.field === 'flipZ') sz = -1;
  if (edit.field === 'width' || edit.field === 'depth') {
    const current = props[edit.field]; if (current < .000001 || edit.value <= 0) throw new Error('This extent cannot be resized.');
    if (edit.field === 'width') sx = edit.value / current; else sz = edit.value / current;
  }
  if (edit.field === 'length' && wall) {
    const a = doc.nodes.find(n => n.id === wall.start)!, b = doc.nodes.find(n => n.id === wall.end)!, length = Math.hypot(b.x - a.x, b.z - a.z);
    sx = sz = edit.value / length;
  }
  const transform = (p: PlanPoint) => { const x = (p.x - props.x) * sx, z = (p.z - props.z) * sz; return { x: props.x + x * Math.cos(angle) - z * Math.sin(angle) + dx, z: props.z + x * Math.sin(angle) + z * Math.cos(angle) + dz }; };
  let next = moveNodes(doc, new Map(keys.map(key => [key, transform(doc.nodes.find(n => n.id === key)!)])));
  if (roof) {
    const direction = roof.direction * Math.PI / 180, x = Math.cos(direction) * sx, z = Math.sin(direction) * sz;
    const degrees = ((Math.atan2(z, x) + angle) * 180 / Math.PI + 360) % 360;
    const updated = { ...roof, direction: degrees };
    next = { ...next, roofs: next.roofs.map(r => r.id === id ? updated : r) };
    const frame = roofFrame(next, updated);
    next = { ...next, roofOpenings: next.roofOpenings.map(hole => {
      if (hole.roofId !== id) return hole;
      const corners = roofOpeningFootprint(doc, hole).map(transform).map(frame.local);
      if (hole.outline) return { ...hole, ...cutoutBounds(corners) };
      return { ...hole, along: Math.min(...corners.map(p => p.along)), across: Math.min(...corners.map(p => p.across)) };
    }) };
  }
  return validateDesign(next);
}

/** Split each boundary node once so selected shapes retain their shared corners. */
export function detachDesignSelectionNodes(doc: DesignDocument, selected: ReadonlySet<string>, makeId: () => string) {
  const moving = new Set<string>(), stationary = new Set<string>();
  for (const shape of [...doc.walls, ...doc.floors, ...doc.roofs, ...(doc.stairs ?? [])]) {
    const refs = selected.has(shape.id) ? moving : stationary;
    const ids = 'vertices' in shape ? shape.vertices : 'anchor' in shape ? [shape.anchor] : [shape.start, shape.end];
    for (const id of ids) refs.add(id);
  }
  const replacements = new Map<string, string>();
  for (const id of moving) if (stationary.has(id)) replacements.set(id, makeId());
  const remap = (id: string) => replacements.get(id) ?? id;
  const movableBase = replacements.size ? {
    ...doc,
    nodes: [...doc.nodes, ...doc.nodes.filter(node => replacements.has(node.id)).map(node => ({ ...node, id: remap(node.id) }))],
    walls: doc.walls.map(wall => selected.has(wall.id) ? { ...wall, start: remap(wall.start), end: remap(wall.end) } : wall),
    floors: doc.floors.map(floor => selected.has(floor.id) ? { ...floor, vertices: floor.vertices.map(remap) } : floor),
    roofs: doc.roofs.map(roof => selected.has(roof.id) ? { ...roof, vertices: roof.vertices.map(remap) } : roof),
    ...(doc.stairs && { stairs: doc.stairs.map(stair => selected.has(stair.id) ? { ...stair, anchor: remap(stair.anchor) } : stair) }),
  } : doc;
  return { movableBase, nodes: [...moving].map(remap) };
}

/** Reassign selected shapes to a Level with their plan positions and relative elevations intact. */
export function moveDesignSelectionToLevel(doc: DesignDocument, selected: ReadonlySet<string>, destination: string | DesignLevel, makeId: () => string): DesignDocument {
  const levelId = typeof destination === 'string' ? destination : destination.id;
  const exists = doc.levels.some(level => level.id === levelId);
  if (typeof destination === 'string' && !exists) throw new Error('Choose an existing Level.');
  if (typeof destination !== 'string' && exists) throw new Error('The new Level already exists.');
  if (!selected.size) throw new Error('Select Design objects to move to a Level.');

  const sourceLevels = new Map([...doc.walls, ...doc.floors, ...doc.roofs, ...(doc.stairs ?? [])].map(shape => [shape.id, shape.levelId]));
  const hosts = new Map([
    ...doc.openings.map(opening => [opening.id, opening.wallId] as const),
    ...doc.roofOpenings.map(opening => [opening.id, opening.roofId] as const),
  ]);
  const moving = new Set<string>();
  for (const id of selected) {
    const source = sourceLevels.get(id);
    if (source) {
      if (source !== levelId) moving.add(id);
    } else {
      const host = hosts.get(id);
      if (!host) throw new Error('A selected Design object is unavailable.');
      if (!selected.has(host)) throw new Error('Select the host Wall or Roof to move its opening to another Level.');
    }
  }
  if (!moving.size) return doc;
  const { movableBase } = detachDesignSelectionNodes(doc, moving, makeId);
  const assignLevel = <T extends { id: string; levelId: string }>(shape: T) => moving.has(shape.id) ? { ...shape, levelId } : shape;
  return validateDesign({
    ...movableBase,
    levels: typeof destination === 'string' ? doc.levels : [...doc.levels, destination],
    walls: movableBase.walls.map(assignLevel),
    floors: movableBase.floors.map(assignLevel),
    roofs: movableBase.roofs.map(assignLevel),
    ...(movableBase.stairs && { stairs: movableBase.stairs.map(assignLevel) }),
  });
}

export type DesignOpeningPlacement =
  | { wallId: string; offset: number }
  | { roofId: string; along: number; across: number };

/** Transfer one opening through its chosen host, then validate the whole Design. */
export function moveDesignOpeningToLevel(doc: DesignDocument, openingId: string, levelId: string, placement: DesignOpeningPlacement): DesignDocument {
  const onWall = 'wallId' in placement;
  const openings = onWall ? doc.openings : doc.roofOpenings;
  const sourceLevel = entityLevelId(doc, openingId);
  if (!sourceLevel || !openings.some(item => item.id === openingId)) throw new Error('The selected opening is unavailable for this host type.');
  const hosts = onWall ? doc.walls : doc.roofs;
  const hostId = onWall ? placement.wallId : placement.roofId;
  if (sourceLevel === levelId || !hosts.some(host => host.id === hostId && host.levelId === levelId)) {
    throw new Error(`Choose a ${onWall ? 'Wall' : 'Roof'} on a different Level.`);
  }
  if ('wallId' in placement) {
    return validateDesign({
      ...doc,
      openings: doc.openings.map(item => item.id === openingId
        ? { ...item, wallId: placement.wallId, offset: placement.offset } : item),
    });
  }
  return validateDesign({
    ...doc,
    roofOpenings: doc.roofOpenings.map(item => item.id === openingId
      ? { ...item, roofId: placement.roofId, along: placement.along, across: placement.across } : item),
  });
}

/** Project the opening center into each destination host's frame. The final fit is validated on submit. */
export function designOpeningMoveOptions(doc: DesignDocument, openingId: string) {
  const opening = doc.openings.find(item => item.id === openingId) ?? doc.roofOpenings.find(item => item.id === openingId);
  if (!opening) return;
  if ('wallId' in opening) {
    const source = doc.walls.find(wall => wall.id === opening.wallId);
    if (!source) return;
    const center = wallFrame(doc, source).point(opening.offset + opening.width / 2);
    const hosts = doc.walls.flatMap((wall, index) => {
      if (wall.levelId === source.levelId) return [];
      const frame = wallFrame(doc, wall);
      const { startClearance, endClearance } = opening.kind === 'wall-cutout'
        ? { startClearance: 0, endClearance: 0 } : wallPlanGeometry(doc, wall);
      return [{
        id: wall.id,
        levelId: wall.levelId,
        name: wall.name ?? `Wall ${index + 1}`,
        origin: frame.start,
        along: Math.max(startClearance, Math.min(frame.project(center) - opening.width / 2, frame.length - endClearance - opening.width)),
      }];
    });
    const label = opening.kind === 'door' ? 'Door' : opening.kind === 'window' ? 'Window' : 'Wall Cutout';
    return { id: openingId, sourceLevelId: source.levelId, hostType: 'Wall' as const, label, hosts };
  }
  const source = doc.roofs.find(roof => roof.id === opening.roofId);
  if (!source) return;
  const center = roofFrame(doc, source).point(opening.along + opening.width / 2, opening.across + opening.length / 2);
  const hosts = doc.roofs.flatMap((roof, index) => {
    if (roof.levelId === source.levelId) return [];
    const frame = roofFrame(doc, roof);
    const local = frame.local(center);
    return [{
      id: roof.id,
      levelId: roof.levelId,
      name: roof.name ?? `Roof ${index + 1}`,
      origin: frame.point(0, 0),
      along: local.along - opening.width / 2,
      across: local.across - opening.length / 2,
    }];
  });
  return { id: openingId, sourceLevelId: source.levelId, hostType: 'Roof' as const, label: opening.kind === 'skylight' ? 'Skylight' : 'Roof Cutout', hosts };
}

/** Copy each referenced node once, including nodes shared across selected shapes. */
export function duplicateDesignSelection(doc: DesignDocument, selected: ReadonlySet<string>, makeId: () => string) {
  const nodes = [...doc.nodes];
  const sourceNodes = new Map(nodes.map(node => [node.id, node]));
  let dx = .3048;
  let dz = .3048;
  const singleWall = selected.size === 1 && doc.walls.find(wall => selected.has(wall.id));
  if (singleWall) {
    const start = sourceNodes.get(singleWall.start)!;
    const end = sourceNodes.get(singleWall.end)!;
    const length = Math.hypot(end.x - start.x, end.z - start.z);
    const spacing = Math.max(.3048, singleWall.thickness + .0254);
    dx = (start.z - end.z) / length * spacing;
    dz = (end.x - start.x) / length * spacing;
  }
  const nodeIds = new Map<string, string>();
  const copies = new Map<string, string>();
  function copyId(id: string) {
    const next = makeId();
    copies.set(id, next);
    return next;
  }
  function copyNode(id: string) {
    const known = nodeIds.get(id);
    if (known) return known;
    const source = sourceNodes.get(id);
    if (!source) throw Error('Missing Design point.');
    const next = makeId();
    nodeIds.set(id, next);
    nodes.push({ id: next, x: roundMetres(source.x + dx), z: roundMetres(source.z + dz) });
    return next;
  }
  function polygons<T extends DesignDocument['floors'][number] | DesignDocument['roofs'][number]>(items: T[]) {
    return items.filter(item => selected.has(item.id)).map(item => ({
      ...item, id: copyId(item.id), vertices: item.vertices.map(copyNode)
    }));
  }
  const walls = doc.walls.filter(w => selected.has(w.id)).map(w => ({
    ...w, id: copyId(w.id), start: copyNode(w.start), end: copyNode(w.end)
  }));
  const floors = polygons(doc.floors);
  const roofs = polygons(doc.roofs);
  const stairs = (doc.stairs ?? []).filter(s => selected.has(s.id)).map(s => ({
    ...s, id: copyId(s.id), anchor: copyNode(s.anchor)
  }));
  const openings = doc.openings.filter(o => copies.has(o.wallId)).map(o => ({
    ...o, id: copyId(o.id), wallId: copies.get(o.wallId)!
  }));
  const roofOpenings = doc.roofOpenings.filter(o => copies.has(o.roofId)).map(o => ({
    ...o, id: copyId(o.id), roofId: copies.get(o.roofId)!
  }));
  let next = validateDesign({
    ...doc, nodes, walls: [...doc.walls, ...walls], floors: [...doc.floors, ...floors],
    roofs: [...doc.roofs, ...roofs], openings: [...doc.openings, ...openings],
    roofOpenings: [...doc.roofOpenings, ...roofOpenings],
    ...(doc.stairs ? { stairs: [...doc.stairs, ...stairs] } : {})
  });
  // Standalone openings stay on their existing host. Try adjacent free positions.
  for (const o of [...doc.openings, ...doc.roofOpenings]) {
    if (!selected.has(o.id) || copies.has(o.id)) continue;
    const id = copyId(o.id);
    const candidates: DesignDocument[] = [];
    if ('wallId' in o) {
      for (const peer of next.openings.filter(p => p.wallId === o.wallId)) {
        for (const offset of [peer.offset + peer.width + .025401, peer.offset - o.width - .025401]) {
          candidates.push({ ...next, openings: [...next.openings, { ...o, id, offset }] });
        }
      }
    } else {
      for (const peer of next.roofOpenings.filter(p => p.roofId === o.roofId)) {
        for (const [along, across] of [[peer.along + peer.width + .025401, peer.across], [peer.along - o.width - .025401, peer.across], [peer.along, peer.across + peer.length + .025401], [peer.along, peer.across - o.length - .025401]]) {
          candidates.push({ ...next, roofOpenings: [...next.roofOpenings, { ...o, id, along, across }] });
        }
      }
    }
    let placed = false;
    for (const candidate of candidates) {
      try { next = validateDesign(candidate); placed = true; break; } catch { /* Try the next adjacent location. */ }
    }
    if (!placed) throw Error('No suitable adjacent space for this opening. Select its host to duplicate them together.');
  }
  if (![...selected].every(id => copies.has(id))) throw Error('Select existing Design objects to duplicate.');
  return { document: next, copies };
}
