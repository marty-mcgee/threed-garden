import { TextureLoader, RepeatWrapping, SRGBColorSpace, type Texture, BoxGeometry, BufferGeometry, Float32BufferAttribute, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Shape, ShapeUtils, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createDesignSurfaceTexture } from './surface-texture';
import { isFaceSurfaceTexture, WINDOW_FRAME_COLOR, DEFAULT_DECK_POST_HEIGHT, defaultSurfaceFinish, doorIsOpen, hingedDoorSwing, wallOpeningFace, insidePolygon, nearestRoofEdge, distance, entityElevation, entityLevelId, EPS, INCH, planObjectColor, polygonIssue, roofOpeningFootprint, roofProfile, signedArea, stairLayout, stairLocalOutline, wallFrame, wallHeightAt, wallPlanGeometry, type DesignDocument, type DesignFloor, type DesignOpening, type DesignRoof, type DesignRoofOpening, type DesignStairs, type DesignWall, type PlanPoint } from './document';
/** Same footprint drives SVG and 3D. Two-way corners miter; acute joins cap at 4 half-widths. */
export function wallFootprint(doc: DesignDocument, wall: DesignWall): PlanPoint[] {
  return wallPlanGeometry(doc, wall).footprint;
}
export function extrudePlan(points: PlanPoint[], height: number, bottom: number) {
  if (polygonIssue(points)) return null;
  const shape = new Shape(points.map(point => new Vector2(point.x, -point.z)));
  const geometry = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, steps: 1, curveSegments: 1 });
  geometry.rotateX(-Math.PI / 2); geometry.translate(0, bottom, 0); geometry.computeBoundingBox();
  return geometry;
}

/** Fit vertical posts under each occupied span, including returns on concave Decks. */
export function deckGeometry(points: PlanPoint[], thickness: number, bottom: number, postHeight = DEFAULT_DECK_POST_HEIGHT) {
  const slab = extrudePlan(points, thickness, bottom)!;
  if (postHeight <= EPS) return slab;
  const heading = Math.atan2(points[1].z - points[0].z, points[1].x - points[0].x);
  const cos = Math.cos(heading), sin = Math.sin(heading);
  const ring = points.map(p => {
    const x = p.x - points[0].x, z = p.z - points[0].z;
    return { x: x * cos + z * sin, z: z * cos - x * sin };
  });
  const axes = (low: number, high: number) => {
    const inset = Math.min(6 * INCH, (high - low) / 2);
    const span = high - low - 2 * inset;
    const intervals = Math.min(32, Math.ceil(span / (6 * 12 * INCH)));
    return Array.from({ length: intervals + 1 }, (_, i) => low + inset + i * span / Math.max(1, intervals));
  };
  const parts: BufferGeometry[] = [slab];
  const zs = ring.map(p => p.z);
  for (const z of axes(Math.min(...zs), Math.max(...zs))) {
    const crossings: number[] = [];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      if ((a.z > z) !== (b.z > z)) crossings.push(a.x + (z - a.z) * (b.x - a.x) / (b.z - a.z));
    });
    crossings.sort((a, b) => a - b);
    for (let i = 1; i < crossings.length; i += 2) {
      for (const x of axes(crossings[i - 1], crossings[i])) {
        const width = Math.min(4 * INCH, Math.SQRT2 * nearestRoofEdge({ x, z }, ring).gap);
        if (width <= EPS) continue;
        const box = new BoxGeometry(width, postHeight, width);
        const post = box.toNonIndexed();
        box.dispose();
        post.rotateY(-heading);
        post.translate(points[0].x + x * cos - z * sin, bottom - postHeight / 2, points[0].z + x * sin + z * cos);
        parts.push(post);
      }
    }
  }
  const geometry = mergeGeometries(parts)!;
  geometry.userData.deckPostStart = slab.getAttribute('position').count;
  geometry.computeBoundingBox();
  parts.forEach(part => part.dispose());
  return geometry;
}

/** Extrude a closed stepped profile, starting at the lower landing in either direction. */
function stairsGeometry(stairs: DesignStairs, anchor: PlanPoint, levelElevation: number) {
  if (stairs.outline) return outlinedStairsGeometry(stairs, anchor, levelElevation);
  const { count, rise, run } = stairLayout(stairs);
  const profile = new Shape();
  profile.moveTo(0, 0);
  for (let i = 0; i < count; i++) {
    const height = (i + 1) * Math.abs(rise);
    profile.lineTo(i * stairs.stepLength, height);
    profile.lineTo((i + 1) * stairs.stepLength, height);
  }
  profile.lineTo(run, 0);
  profile.closePath();
  const solid = new ExtrudeGeometry(profile, {
    depth: stairs.width,
    bevelEnabled: false,
  });
  const angle = stairs.direction * Math.PI / 180;
  const descending = stairs.endY < stairs.startY;
  solid.translate(0, 0, -stairs.width / 2);
  solid.rotateY(descending ? Math.PI - angle : -angle);
  solid.translate(
    anchor.x + (descending ? run * Math.cos(angle) : 0),
    levelElevation + Math.min(stairs.startY, stairs.endY),
    anchor.z + (descending ? run * Math.sin(angle) : 0),
  );
  solid.computeBoundingBox();
  return solid;
}

/** Slice the outline at every tread and vertex. Emit only the exposed boundary of the stepped solid. */
function outlinedStairsGeometry(stairs: DesignStairs, anchor: PlanPoint, levelElevation: number) {
  const { count, rise } = stairLayout(stairs);
  const breaks = Array.from({ length: count - 1 }, (_, index) => (index + 1) * stairs.stepLength);
  const strips = perimeterCutFaces([stairLocalOutline(stairs)], breaks);
  const positions: number[] = [];
  const vertex = (point: PlanPoint, y: number) => [point.x, y, point.z];
  const triangle = (a: number[], b: number[], c: number[]) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > 1e-12) positions.push(...a, ...b, ...c);
  };
  const wall = (a: PlanPoint, b: PlanPoint, bottom: number, top: number) => {
    triangle(vertex(a, bottom), vertex(a, top), vertex(b, bottom));
    triangle(vertex(b, bottom), vertex(a, top), vertex(b, top));
  };
  type Span = { low: number; high: number; height: number };
  const cuts = new Map<number, { left: Span[]; right: Span[] }>();
  function addSpan(x: number, side: 'left' | 'right', low: number, high: number, height: number) {
    const cut = cuts.get(x) ?? { left: [], right: [] };
    cut[side].push({ low, high, height });
    cuts.set(x, cut);
  }
  for (const [a, b, c, d] of strips) {
    const step = Math.min(count - 1, Math.floor((a.x + b.x) / (2 * stairs.stepLength)));
    const height = Math.abs(rise) * (rise > 0 ? step + 1 : count - step);
    triangle(vertex(a, 0), vertex(b, 0), vertex(c, 0));
    triangle(vertex(a, 0), vertex(c, 0), vertex(d, 0));
    triangle(vertex(a, height), vertex(c, height), vertex(b, height));
    triangle(vertex(a, height), vertex(d, height), vertex(c, height));
    wall(a, b, 0, height);
    wall(c, d, 0, height);
    addSpan(a.x, 'right', a.z, d.z, height);
    addSpan(b.x, 'left', b.z, c.z, height);
  }
  // A concave outline can have several occupied intervals at the same tread.
  for (const [x, { left, right }] of cuts) {
    const stops = [...new Set([...left, ...right].flatMap(span => [span.low, span.high]))].sort((a, b) => a - b);
    for (let j = 1; j < stops.length; j++) {
      const a = { x, z: stops[j - 1] }, b = { x, z: stops[j] }, middle = (a.z + b.z) / 2;
      const contains = (span: Span) => middle > span.low && middle < span.high;
      const leftHeight = left.find(contains)?.height ?? 0;
      const rightHeight = right.find(contains)?.height ?? 0;
      if (leftHeight > rightHeight) wall(a, b, rightHeight, leftHeight);
      if (rightHeight > leftHeight) wall(b, a, leftHeight, rightHeight);
    }
  }
  const solid = new BufferGeometry();
  solid.setAttribute('position', new Float32BufferAttribute(positions, 3));
  solid.rotateY(-stairs.direction * Math.PI / 180);
  solid.translate(anchor.x, levelElevation + Math.min(stairs.startY, stairs.endY), anchor.z);
  solid.computeVertexNormals();
  solid.computeBoundingBox();
  return solid;
}
/** Clip the shared miter footprint along the host axis, retaining its actual corner ends. */
function clipFootprint(points: PlanPoint[], project: (point: PlanPoint) => number, boundary: number, above: boolean) {
  const result: PlanPoint[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length], da = project(a) - boundary, db = project(b) - boundary;
    const insideA = above ? da >= -EPS : da <= EPS, insideB = above ? db >= -EPS : db <= EPS;
    if (insideA) result.push(a);
    if (insideA !== insideB) { const t = da / (da - db); result.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }); }
  }
  return result.filter((point, i) => result.findIndex(other => distance(point, other) < EPS) === i);
}
function ceilingFootprints(doc: DesignDocument, roof: DesignRoof) {
  if (!roof.appearance?.back) return [];
  const nodes = new Map(doc.nodes.map(node => [node.id, node]));
  return doc.floors
    .filter(floor => !floor.surface && entityElevation(doc, floor) <= entityElevation(doc, roof) + EPS)
    .map(floor => floor.vertices.map(id => nodes.get(id)!));
}

// Partition convex underside pieces at nearby floor boundaries. Classify the
// resulting regions against the union so overlapping storeys never double draw.
function ceilingRegions(piece: PlanPoint[], footprints: PlanPoint[][]) {
  let regions = [piece];
  for (const ring of footprints) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const length = distance(a, b);
      if (length <= EPS) continue;
      const side = (p: PlanPoint) => ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) / length;
      regions = regions.flatMap(region => {
        if (region.every(p => side(p) >= -EPS) || region.every(p => side(p) <= EPS)) return [region];
        for (const axis of ['x', 'z'] as const) {
          if (region.every(p => p[axis] < Math.min(a[axis], b[axis]) - EPS) ||
              region.every(p => p[axis] > Math.max(a[axis], b[axis]) + EPS)) return [region];
        }
        return [
          clipFootprint(region, side, 0, true),
          clipFootprint(region, side, 0, false),
        ];
      });
    }
  }
  return regions;
}

/** Triangulate before ridge clipping so concave footprints cannot bridge empty space. */
export function roofGeometry(doc: DesignDocument, roof: DesignRoof, render = false): BufferGeometry {
  const points = roof.vertices.map(id => doc.nodes.find(node => node.id === id)!);
  const holes = doc.roofOpenings.filter(opening => opening.roofId === roof.id).map(opening => roofOpeningFootprint(doc, opening));
  return roofSolid(points, holes, roofProfile(points, roof), roof.kind === 'gable', entityElevation(doc, roof), roof.thickness, render, render ? ceilingFootprints(doc, roof) : []);
}
/** Even-odd strips also cover cutouts that divide a roof into disconnected pieces. */
function perimeterCutFaces(rings: PlanPoint[][], breaks: number[] = []) {
  const xs = [...new Set([...rings.flat().map(p => p.x), ...breaks])].sort((a,b) => a-b);
  const edges = rings.flatMap(ring => ring.map((a,i) => ({a,b:ring[(i+1)%ring.length]})));
  const faces: PlanPoint[][] = [];
  for (let i=1;i<xs.length;i++) {
    const left = xs[i-1], right = xs[i], mid = (left+right)/2;
    if (right-left < EPS) continue;
    const crossings = edges.filter(({a,b}) => Math.min(a.x,b.x)<mid && Math.max(a.x,b.x)>mid).map(({a,b}) => {
      const z = (x:number) => a.z + (x-a.x)*(b.z-a.z)/(b.x-a.x);
      return { middle:z(mid), left:z(left), right:z(right) };
    }).sort((a,b)=>a.middle-b.middle);
    for (let j=0;j+1<crossings.length;j+=2) {
      const low=crossings[j], high=crossings[j+1];
      if (high.middle-low.middle <= EPS) continue;
      faces.push([{x:left,z:low.left},{x:right,z:low.right},{x:right,z:high.right},{x:left,z:high.left}]);
    }
  }
  return faces;
}
function roofSolid(outer: PlanPoint[], holes: PlanPoint[][], profile: ReturnType<typeof roofProfile>, splitRidge: boolean, base: number, thickness: number, render = false, footprints: PlanPoint[][] = []): BufferGeometry {
  let points = outer;
  if (signedArea(points) < 0) points = [...points].reverse();
  const rings = [points, ...holes.map(hole => signedArea(hole) > 0 ? [...hole].reverse() : hole)], vertices = rings.flat(), positions: number[] = [];
  const vertex = (point: PlanPoint, top: boolean) => [point.x, base + profile.height(point) + (top ? thickness : 0), point.z];
  const triangle = (a: number[], b: number[], c: number[]) => positions.push(...a, ...b, ...c);
  const dripEdges = new Set<number>();
  const soffits = new Set<number>();
  const touchesEdge = holes.some(hole => hole.some(p => nearestRoofEdge(p, outer).gap <= EPS));
  const faces = touchesEdge ? perimeterCutFaces(rings) : ShapeUtils.triangulateShape(rings[0].map(p => new Vector2(p.x, p.z)), rings.slice(1).map(ring => ring.map(p => new Vector2(p.x, p.z)))).map(face => face.map(index => vertices[index]));
  for (const source of faces) {
    const pieces = splitRidge ? [clipFootprint(source, profile.project, profile.ridge, true), clipFootprint(source, profile.project, profile.ridge, false)] : [source];
    for (let piece of pieces) {
      if (piece.length < 3 || Math.abs(signedArea(piece)) < EPS * EPS) continue;
      if (signedArea(piece) < 0) piece = [...piece].reverse();
      for (let i = 1; i < piece.length - 1; i++) {
        triangle(vertex(piece[0], true), vertex(piece[i + 1], true), vertex(piece[i], true));
      }
      for (const region of ceilingRegions(piece, footprints)) {
        if (region.length < 3 || Math.abs(signedArea(region)) < EPS * EPS) continue;
        const center = {
          x: region.reduce((sum, p) => sum + p.x, 0) / region.length,
          z: region.reduce((sum, p) => sum + p.z, 0) / region.length,
        };
        const exterior = footprints.length && !footprints.some(ring => insidePolygon(center, ring));
        for (let i = 1; i < region.length - 1; i++) {
          if (exterior) soffits.add(positions.length / 3);
          triangle(vertex(region[0], false), vertex(region[i], false), vertex(region[i + 1], false));
        }
      }
    }
  }
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], da = profile.project(a) - profile.ridge, db = profile.project(b) - profile.ridge;
    const edge: PlanPoint[] = [a];
    if (splitRidge && da * db < 0) { const t = da / (da - db); edge.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }); }
    edge.push(b);
    // Split fascia at shared boundary endpoints and omit coincident faces at the open mouth.
    const others = touchesEdge ? rings.filter(other => other !== ring) : [];
    for (const p of others.flat()) {
      if (distance(a,p)>EPS && distance(b,p)>EPS && nearestRoofEdge(p,[a,b]).gap <= EPS) edge.push(p);
    }
    if (edge.length > 2) edge.sort((p,q)=>distance(a,p)-distance(a,q));
    for (let j = 0; j < edge.length - 1; j++) {
      const mid = { x:(edge[j].x+edge[j+1].x)/2, z:(edge[j].z+edge[j+1].z)/2 };
      if (distance(edge[j],edge[j+1]) <= EPS || others.some(other => nearestRoofEdge(mid,other).gap <= EPS)) continue;
      const lowA = vertex(edge[j], false), lowB = vertex(edge[j + 1], false), highA = vertex(edge[j], true), highB = vertex(edge[j + 1], true);
      if (!render || ring !== points || thickness < .065) {
        triangle(lowA, highA, lowB);
        triangle(lowB, highA, highB);
        continue;
      }
      // Split the edge vertically. Keep the full authored volume at mitres,
      // cutouts and ridge endpoints while separating the metal drip cap.
      const lip = Math.min(.035, thickness / 4);
      const a = [highA[0], highA[1] - lip, highA[2]];
      const b = [highB[0], highB[1] - lip, highB[2]];
      dripEdges.add(positions.length / 3);
      dripEdges.add(positions.length / 3 + 3);
      triangle(a, highA, b);
      triangle(b, highA, highB);
      triangle(lowA, a, lowB);
      triangle(lowB, a, b);
    }
  }
  const geometry = new BufferGeometry(); geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  if (render) groupRoofFaces(geometry, dripEdges, soffits);
  return geometry;
}
function skylightGroup(doc: DesignDocument, opening: DesignRoofOpening) {
  const roof = doc.roofs.find(roof => roof.id === opening.roofId)!, points = roof.vertices.map(id => doc.nodes.find(node => node.id === id)!);
  const outer = roofOpeningFootprint(doc, opening), trim = Math.min(INCH, opening.width / 5, opening.length / 5);
  const inner = roofOpeningFootprint(doc, { ...opening, along: opening.along + trim, across: opening.across + trim, width: opening.width - 2 * trim, length: opening.length - 2 * trim });
  const profile = roofProfile(points, roof), base = entityElevation(doc, roof) + roof.thickness;
  const group = new Group(); group.name = opening.id; group.userData.designEntityId = opening.id;
  const rim = new Mesh(roofSolid(outer, [inner], profile, false, base, INCH), new MeshStandardMaterial({ color: WINDOW_FRAME_COLOR, roughness: .65 }));
  const glass = new Mesh(roofSolid(inner, [], profile, false, base + INCH / 2, .008), new MeshStandardMaterial({ color: '#8ed8f1', transparent: true, opacity: .28, depthWrite: false, roughness: .1 }));
  // Geometry is world-space so arbitrary host directions and pitch retain exact alignment.
  for (const mesh of [rim, glass]) { mesh.userData.designEntityId = opening.id; group.add(mesh); }
  return group;
}
/** Use the wall-face profile whenever a host has a polygonal aperture. */
function railingGeometry(doc: DesignDocument, wall: DesignWall, rail: NonNullable<DesignWall['railing']>) {
  const frame = wallFrame(doc, wall);
  const base = entityElevation(doc, wall);
  const spans = Math.max(1, Math.ceil(frame.length / rail.postSpacing));
  const parts: BoxGeometry[] = [];
  const direction = new Vector3(frame.dx * frame.length, rail.rise, frame.dz * frame.length);
  const cap = new BoxGeometry(direction.length(), wall.thickness, wall.thickness);
  // Pitch in the rail's vertical plane before rotating into its plan heading.
  cap.rotateZ(Math.atan2(rail.rise, frame.length));
  cap.rotateY(-Math.atan2(frame.dz, frame.dx));
  const middle = frame.point(frame.length / 2);
  cap.translate(middle.x, base + rail.rise / 2 + wall.height, middle.z);
  parts.push(cap);
  for (let i = 0; i <= spans; i++) {
    const fraction = i / spans;
    const point = frame.point(frame.length * fraction);
    const post = new BoxGeometry(rail.postWidth, wall.height, rail.postWidth);
    post.rotateY(-Math.atan2(frame.dz, frame.dx));
    post.translate(point.x, base + rail.rise * fraction + wall.height / 2, point.z);
    parts.push(post);
  }
  const geometry = mergeGeometries(parts)!;
  parts.forEach(part => part.dispose());
  return geometry;
}

// A T-junction along a shared edge can expose individual samples of the cap.
// Use the same subdivisions on both sides of stacked, coplanar wall faces.
function stackedWallCuts(doc: DesignDocument) {
  const walls = doc.walls.filter(wall => !wall.railing).map(wall => {
    const frame = wallFrame(doc, wall);
    const base = entityElevation(doc, wall);
    const openings = doc.openings.filter(opening => opening.wallId === wall.id);
    return {
      wall,
      frame,
      base,
      top: (wall.endHeight ?? wall.height) === wall.height ? base + wall.height : undefined,
      vertices: openings.flatMap(opening => wallOpeningFace(opening).map(p => frame.point(p.x))),
    };
  });
  const result = new Map<string, number[]>();
  for (const { wall, frame, base, top, vertices } of walls) {
    const cuts = new Set<number>();
    const cross = (p: PlanPoint) => (p.x - frame.start.x) * frame.dz - (p.z - frame.start.z) * frame.dx;
    for (const other of walls) {
      if (other.wall === wall || other.wall.thickness !== wall.thickness) continue;
      if (!vertices.length && !other.vertices.length) continue;
      const above = top !== undefined && Math.abs(other.base - top) < EPS;
      const below = other.top !== undefined && Math.abs(base - other.top) < EPS;
      if (!above && !below) continue;
      const { start, end } = other.frame;
      if (Math.abs(cross(start)) > EPS || Math.abs(cross(end)) > EPS) continue;
      for (const point of [start, end, ...wallFootprint(doc, other.wall), ...other.vertices]) {
        const at = frame.project(point);
        if (at > EPS && at < frame.length - EPS) cuts.add(at);
      }
    }
    if (cuts.size) result.set(wall.id, [...cuts].sort((a, b) => a - b));
  }
  return result;
}

export function wallGeometry(doc: DesignDocument, wall: DesignWall, render = false, sharedCuts: number[] = []): BufferGeometry {
  if (wall.railing) return railingGeometry(doc, wall, wall.railing);
  if (render && (sharedCuts.length || doc.openings.some(o => o.wallId === wall.id))) return cutWallGeometry(doc, wall, true, sharedCuts);
  if (doc.openings.some(o => o.wallId === wall.id && (o.kind === 'wall-cutout' || o.outline))) return cutWallGeometry(doc, wall);
  if (wall.endHeight !== undefined && wall.endHeight !== wall.height) return slopedWallGeometry(doc, wall);
  const points = wallFootprint(doc, wall), hosted = doc.openings.filter(o => o.wallId === wall.id);
  const elevation = entityElevation(doc, wall);
  if (!hosted.length) return extrudePlan(points, wall.height, elevation)!;
  const frame = wallFrame(doc, wall), axis = points.map(frame.project);
  const cuts = [...new Set([Math.min(...axis), Math.max(...axis), ...hosted.flatMap(o => [o.offset, o.offset + o.width])])].sort((a, b) => a - b);
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const left = cuts[i], right = cuts[i + 1], middle = (left + right) / 2;
    const footprint = clipFootprint(clipFootprint(points, frame.project, left, true), frame.project, right, false);
    const holes = hosted.filter(o => middle > o.offset && middle < o.offset + o.width);
    const heights = [...new Set([0, wall.height, ...holes.flatMap(o => [o.sill, o.sill + o.height])])].sort((a, b) => a - b);
    for (let j = 0; j < heights.length - 1; j++) {
      const low = heights[j], high = heights[j + 1], center = (low + high) / 2;
      if (holes.some(o => center > o.sill && center < o.sill + o.height)) continue;
      const part = extrudePlan(footprint, high - low, elevation + low); if (part) parts.push(part);
    }
  }
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('Unable to generate the host wall openings.');
  merged.computeBoundingBox(); return merged;
}
/** Slice at every opening vertex; the solid height bands vary linearly within each slice. */
function cutWallGeometry(doc: DesignDocument, wall: DesignWall, exteriorOnly = false, sharedCuts: number[] = []) {
  const frame = wallFrame(doc, wall), outline = wallFootprint(doc, wall);
  const length = distance(doc.nodes.find(n => n.id === wall.start)!, doc.nodes.find(n => n.id === wall.end)!);
  const base = entityElevation(doc, wall);
  const hosted = doc.openings.filter(o => o.wallId === wall.id);
  const holes = hosted.map(wallOpeningFace);
  const holePoints = holes.flat();
  // The rectangular wall path previously extruded each height band separately.
  // Preserve its channel 0 mapping when eliminating interior partition faces.
  const extruded = exteriorOnly && (wall.endHeight === undefined || wall.endHeight === wall.height)
    && hosted.every(opening => !opening.outline && opening.kind !== 'wall-cutout');
  const catalogUvs: number[] = [];
  let bandBase = base;
  const cuts = [...new Set([0, length, ...sharedCuts, ...outline.map(frame.project), ...holePoints.map(p => p.x)])].sort((a,b) => a-b);
  const positions: number[] = [];
  const triangle = (a: number[], b: number[], c: number[]) => {
    positions.push(...a, ...b, ...c);
    if (!extruded) return;
    const cap = a[1] === b[1] && b[1] === c[1];
    const across = a[0] === c[0] && a[2] === c[2] ? b : c;
    const alongX = Math.abs(across[0] - a[0]) > Math.abs(across[2] - a[2]);
    for (const [x, y, z] of [a, b, c]) {
      if (cap) catalogUvs.push(x, -z);
      else catalogUvs.push(alongX ? x : -z, 1 - (y - bandBase));
    }
  };
  for (let i=1;i<cuts.length;i++) {
    const left=cuts[i-1], right=cuts[i], mid=(left+right)/2;
    if (right-left<EPS) continue;
    let ring=clipFootprint(clipFootprint(outline,frame.project,left,true),frame.project,right,false);
    if (ring.length<3 || Math.abs(signedArea(ring))<EPS*EPS) continue;
    if (signedArea(ring)<0) ring=ring.reverse();
    const boundaries: ((x:number)=>number)[] = [()=>0, x=>wallHeightAt(wall,x,length)];
    for (const hole of holes) for (let j=0;j<hole.length;j++) {
      const a=hole[j], b=hole[(j+1)%hole.length];
      if (mid>Math.min(a.x,b.x) && mid<Math.max(a.x,b.x)) boundaries.push(x=>a.z+(b.z-a.z)*(x-a.x)/(b.x-a.x));
    }
    boundaries.sort((a,b)=>a(mid)-b(mid));
    for (let j=0;j+1<boundaries.length;j+=2) {
      const low=boundaries[j], high=boundaries[j+1];
      if (high(mid)-low(mid)<EPS) continue;
      const vertices=(height:(x:number)=>number)=>ring.map(p=>[p.x,base+height(frame.project(p)),p.z]);
      bandBase = base + low(mid);
      const bottom=vertices(low), top=vertices(high);
      for (let k=1;k+1<ring.length;k++) {
        triangle(top[0],top[k+1],top[k]); triangle(bottom[0],bottom[k],bottom[k+1]);
      }
      for (let k=0;k<ring.length;k++) {
        const n=(k+1)%ring.length;
        if (exteriorOnly && Math.abs(frame.project(ring[k]) - frame.project(ring[n])) < EPS) {
          const center = {
            x: (ring[k].x + ring[n].x) / 2,
            z: (ring[k].z + ring[n].z) / 2,
          };
          // Keep real wall ends. Between adjacent solid slices only the
          // vertical edges of an aperture expose a jamb to the viewer.
          if (nearestRoofEdge(center, outline).gap > EPS) {
            const x = frame.project(center);
            for (const hole of holes) for (let h = 0; h < hole.length; h++) {
              const a = hole[h], b = hole[(h + 1) % hole.length];
              if (Math.abs(a.x - x) > EPS || Math.abs(b.x - x) > EPS) continue;
              const from = Math.max(low(x), Math.min(a.z, b.z));
              const to = Math.min(high(x), Math.max(a.z, b.z));
              if (to - from < EPS) continue;
              const at = (index: number, y: number) => [ring[index].x, base + y, ring[index].z];
              triangle(at(k, from), at(k, to), at(n, from));
              triangle(at(n, from), at(k, to), at(n, to));
            }
            continue;
          }
        }
        if (exteriorOnly && Math.abs(frame.project(ring[k]) - frame.project(ring[n])) > EPS) {
          // A jamb on the adjacent slice can end partway up this side.
          // Retain its vertices here too, so both faces rasterize the same edge.
          const edge = (index: number) => {
            const x = frame.project(ring[index]);
            const heights = holePoints.filter(p => Math.abs(p.x - x) < EPS
              && p.z > low(x) + EPS && p.z < high(x) - EPS).map(p => p.z);
            return [...new Set(heights)].sort((a, b) => a - b)
              .map(y => [ring[index].x, base + y, ring[index].z]);
          };
          const start = edge(k), end = edge(n);
          if (start.length || end.length) {
            const face = [bottom[k], ...start, top[k], top[n], ...end.reverse(), bottom[n]];
            const center = bottom[k].map((v, axis) => (v + top[k][axis] + top[n][axis] + bottom[n][axis]) / 4);
            for (let i = 0; i < face.length; i++) triangle(face[i], face[(i + 1) % face.length], center);
            continue;
          }
        }
        triangle(bottom[k],top[k],bottom[n]); triangle(bottom[n],top[k],top[n]);
      }
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  if (extruded) geometry.setAttribute('uv', new Float32BufferAttribute(catalogUvs, 2));
  geometry.computeVertexNormals(); geometry.computeBoundingBox();
  return geometry;
}
/** Bounded axis/height partitions preserve miter ends and real openings without boolean meshes. */
function slopedWallGeometry(doc: DesignDocument, wall: DesignWall): BufferGeometry {
  const outline = wallFootprint(doc, wall), frame = wallFrame(doc, wall);
  const span = distance(doc.nodes.find(n => n.id === wall.start)!, doc.nodes.find(n => n.id === wall.end)!);
  const height = (point: PlanPoint) => wallHeightAt(wall, frame.project(point), span);
  const base = entityElevation(doc, wall), maximum = Math.max(wall.height, wall.endHeight!);
  const openings = doc.openings.filter(o => o.wallId === wall.id), axis = outline.map(frame.project);
  const cuts = [...new Set([Math.min(...axis), 0, span, Math.max(...axis), ...openings.flatMap(o => [o.offset, o.offset + o.width])])].sort((a, b) => a - b);
  const positions: number[] = [];
  const triangle = (a: number[], b: number[], c: number[]) => {
    const u = b.map((v, i) => v - a[i]), v = c.map((n, i) => n - a[i]);
    if (Math.hypot(u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]) > 1e-12) positions.push(...a, ...b, ...c);
  };
  for (let i = 0; i < cuts.length - 1; i++) {
    const left = cuts[i], right = cuts[i + 1];
    if (right - left < EPS) continue;
    const footprint = clipFootprint(clipFootprint(outline, frame.project, left, true), frame.project, right, false);
    const holes = openings.filter(o => (left + right) / 2 > o.offset && (left + right) / 2 < o.offset + o.width);
    const bands = [...new Set([0, maximum, ...holes.flatMap(o => [o.sill, o.sill + o.height])])].sort((a, b) => a - b);
    for (let j = 0; j < bands.length - 1; j++) {
      const low = bands[j], high = bands[j + 1];
      if (holes.some(o => (low + high) / 2 > o.sill && (low + high) / 2 < o.sill + o.height)) continue;
      // Each partition has a linear top, including constant-height miter extensions.
      const points = clipFootprint(footprint, height, low, true);
      // Split at the band ceiling, so no triangle crosses a top-profile crease.
      const split = points.some(p => height(p) < high - EPS) && points.some(p => height(p) > high + EPS);
      for (let ring of split ? [clipFootprint(points, height, high, false), clipFootprint(points, height, high, true)] : [points]) {
        if (ring.length < 3 || Math.abs(signedArea(ring)) < EPS * EPS) continue;
        if (signedArea(ring) < 0) ring = [...ring].reverse();
        const vertex = (p: PlanPoint, top: boolean) => [p.x, base + (top ? Math.min(high, height(p)) : low), p.z];
        const faces = ShapeUtils.triangulateShape(ring.map(p => new Vector2(p.x, p.z)), []);
        for (const [a, b, c] of faces) { triangle(vertex(ring[a], true), vertex(ring[c], true), vertex(ring[b], true)); triangle(vertex(ring[a], false), vertex(ring[b], false), vertex(ring[c], false)); }
        for (let k = 0; k < ring.length; k++) { const a = ring[k], b = ring[(k + 1) % ring.length]; triangle(vertex(a, false), vertex(a, true), vertex(b, false)); triangle(vertex(b, false), vertex(a, true), vertex(b, true)); }
      }
    }
  }
  const geometry = new BufferGeometry(); geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals(); geometry.computeBoundingBox(); return geometry;
}
function surfaceFrame(doc: DesignDocument, surface: DesignWall | DesignRoof | DesignFloor) {
  if ('start' in surface) return wallFrame(doc, surface);
  const points = surface.vertices.map(id => doc.nodes.find(node => node.id === id)!);
  const start = points[0];
  if (!('pitch' in surface)) {
    // The first edge also defines rotation in the Deck and Patio properties.
    const next = points[1];
    const length = distance(start, next);
    return {
      start,
      dx: (next.x - start.x) / length,
      dz: (next.z - start.z) / length,
    };
  }
  const angle = surface.direction * Math.PI / 180;
  const dx = Math.cos(angle), dz = Math.sin(angle);
  if (surface.kind !== 'gable') return {
    start,
    dx,
    dz,
  };
  // Both faces of a gable share an origin on the ridge.
  const profile = roofProfile(points, surface);
  const across = profile.ridge - profile.project(start);
  return {
    start: {
      x: start.x - dz * across,
      z: start.z + dx * across,
    },
    dx,
    dz,
  };
}

/** One UV unit is one metre on the face. Built-in maps use channel 1; uploaded maps own channel 0. */
function ensureDesignSurfaceUvs(geometry: BufferGeometry, doc: DesignDocument, surface: DesignWall | DesignRoof | DesignFloor, floors: Map<DesignFloor, PlanPoint[]>) {
  // Only infer an inside face from a shared, directed building floor edge.
  // Free-standing walls and ambiguous boundaries retain both painted faces.
  let inside = 0;
  let partition = false;
  const wall = 'start' in surface && !surface.railing ? surface : undefined;
  if (wall) {
    for (const [floor, points] of floors) {
      if (floor.levelId !== wall.levelId || floor.elevation !== wall.elevation) continue;
      const ring = floor.vertices;
      const i = ring.indexOf(wall.start);
      const direction = i < 0 ? 0 : ring[(i + 1) % ring.length] === wall.end ? 1
        : ring[(i + ring.length - 1) % ring.length] === wall.end ? -1 : 0;
      if (!direction) {
        // Treat both faces as painted only when the partition fits inside
        // the building floor. Exclude decks, patios and freestanding walls.
        const corners = wallFootprint(doc, wall);
        partition ||= corners.every((p, j) => {
          const q = corners[(j + 1) % corners.length];
          return insidePolygon(p, points) && insidePolygon({
            x: (p.x + q.x) / 2,
            z: (p.z + q.z) / 2,
          }, points);
        });
        continue;
      }
      const side = direction * Math.sign(signedArea(points));
      if (inside && side !== inside) {
        inside = 0;
        break;
      }
      inside = side;
    }
  }
  if (geometry.hasAttribute('uv1') && geometry.userData.inside === inside && geometry.userData.partition === partition) return;
  geometry.userData.partition = partition;
  geometry.userData.inside = inside;
  const { start, dx, dz } = surfaceFrame(doc, surface);
  const base = entityElevation(doc, surface);
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
  const uvs = geometry.getAttribute('uv1') ?? new Float32BufferAttribute(position.count * 2, 2);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) - start.x, y = position.getY(i) - base, z = position.getZ(i) - start.z;
    const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
    const horizontal = Math.hypot(nx, nz);
    const side = nz * dx - nx * dz;
    if (wall && (partition || Math.abs(side) < .999 || side * inside > 0)) {
      // Sample one board face for smooth painted returns and interior walls.
      uvs.setXY(i, .3, .075);
    } else if (wall) {
      // Anchor siding in scene metres across adjoining and stacked walls.
      const direction = dx < -EPS || (Math.abs(dx) < EPS && dz < 0) ? -1 : 1;
      uvs.setXY(i, direction * (position.getX(i) * dx + position.getZ(i) * dz), position.getY(i));
    } else if (geometry.userData.deckPostStart !== undefined && i >= geometry.userData.deckPostStart && horizontal > EPS) {
      // Each post is one timber. Follow its height and keep its width inside
      // a single board course, away from the staggered butt joints.
      const first = i - i % 3;
      const across = position.getX(i) * nz - position.getZ(i) * nx;
      const origin = position.getX(first) * nz - position.getZ(first) * nx;
      const other = position.getX(first + 1) * nz - position.getZ(first + 1) * nx;
      const last = position.getX(first + 2) * nz - position.getZ(first + 2) * nx;
      uvs.setXY(i, 1.8 + y, .024 + across - Math.min(origin, other, last));
    } else if (horizontal < EPS) {
      // A horizontal face has no uphill direction. Follow the object's plan axes.
      uvs.setXY(i, x * dx + z * dz, z * dx - x * dz);
    } else {
      // U follows a level contour; V follows the steepest ascent within the face.
      // Keep U aligned with the Wall or ridge on either side of the object.
      const sign = nz * dx - nx * dz < 0 ? -1 : 1;
      uvs.setXY(i, sign * (x * nz - z * nx) / horizontal, y * horizontal - ny * (x * nx + z * nz) / horizontal);
    }
  }
  uvs.needsUpdate = true;
  geometry.setAttribute('uv1', uvs);
}

/** Inset in metres so jambs keep a uniform thickness even on a steep or diagonal edge.
 * Reduce the trim when a narrow feature would collapse. Doors keep a flush threshold. */
function openingFrameInset(outer: PlanPoint[], trim: number, hasThreshold: boolean) {
  const normals = outer.map((a, i) => {
    const b = outer[(i + 1) % outer.length];
    const length = distance(a, b);
    return {
      x: (a.z - b.z) / length,
      z: (b.x - a.x) / length,
      inset: hasThreshold || a.z > EPS || b.z > EPS ? 1 : 0,
    };
  });
  for (let amount = trim; amount >= EPS; amount /= 2) {
    const inner = outer.map((p, i) => {
      const a = normals[(i + outer.length - 1) % outer.length], b = normals[i];
      const determinant = a.x * b.z - a.z * b.x;
      if (Math.abs(determinant) < 1e-10) return { x: p.x + b.x * b.inset * amount, z: p.z + b.z * b.inset * amount };
      return {
        x: p.x + amount * (a.inset * b.z - b.inset * a.z) / determinant,
        z: p.z + amount * (a.x * b.inset - b.x * a.inset) / determinant,
      };
    });
    // Once an inset crosses a narrow edge its endpoints can run backwards.
    const edgesAdvance = inner.every((p, i) => {
      const next = inner[(i + 1) % inner.length];
      return (next.z - p.z) * -normals[i].x + (next.x - p.x) * normals[i].z > EPS;
    });
    if (edgesAdvance && signedArea(inner) > 0 && !polygonIssue(inner)) return inner;
  }
  return outer;
}

function openingFaceSolid(face: PlanPoint[], depth: number) {
  const shape = new Shape(face.map(p => new Vector2(p.x, p.z)));
  return new ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}

/** Clip each triangle separately: a sliding or garage panel can have disconnected pieces.
 * Cancel shared triangle edges so clear glass has no interior faces along tessellation seams. */
function openingPanelSolid(face: PlanPoint[], depth: number, axis: 'x' | 'z', lo: number, hi: number) {
  const triangles = ShapeUtils.triangulateShape(face.map(p => new Vector2(p.x, p.z)), []);
  const positions: number[] = [];
  const edges = new Map<string, [PlanPoint, PlanPoint]>();
  const key = (p: PlanPoint) => Math.round(p.x * 1e8) + ',' + Math.round(p.z * 1e8);
  const vertex = (p: PlanPoint, front: boolean) => [p.x, p.z, (front ? .5 : -.5) * depth];
  for (const triangle of triangles) {
    const clipped = clipFootprint(triangle.map(i => face[i]), p => p[axis], lo, true);
    const part = clipFootprint(clipped, p => p[axis], hi, false);
    if (part.length < 3 || Math.abs(signedArea(part)) <= EPS * EPS) continue;
    if (signedArea(part) < 0) part.reverse();
    for (let i = 1; i < part.length - 1; i++) {
      positions.push(...vertex(part[0], true), ...vertex(part[i], true), ...vertex(part[i + 1], true));
      positions.push(...vertex(part[0], false), ...vertex(part[i + 1], false), ...vertex(part[i], false));
    }
    for (let i = 0; i < part.length; i++) {
      const a = part[i], b = part[(i + 1) % part.length];
      if (!edges.delete(key(b) + ':' + key(a))) edges.set(key(a) + ':' + key(b), [a, b]);
    }
  }
  if (!positions.length) return null;
  for (const [a, b] of edges.values()) {
    positions.push(...vertex(a, false), ...vertex(b, false), ...vertex(b, true));
    positions.push(...vertex(a, false), ...vertex(b, true), ...vertex(a, true));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

// Both outlined and rectangular panes use the same centred glass. A subtle
// vertical tint keeps the unlit interior legible without an environment map.
function windowGlass(geometry: BufferGeometry, opening: DesignOpening, render: boolean) {
  const tint = render && !opening.appearance?.texture && !opening.appearance?.color && opening.appearance?.transparency === undefined;
  if (tint) {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const positions = geometry.getAttribute('position');
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      const t = (positions.getY(i) - min.y) / Math.max(EPS, max.y - min.y);
      colors[3 * i] = .18 + .54 * t;
      colors[3 * i + 1] = .27 + .58 * t;
      colors[3 * i + 2] = .33 + .67 * t;
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  }
  return new MeshStandardMaterial({
    color: tint ? '#bed5de' : '#a7b6bb',
    vertexColors: tint,
    transparent: true,
    opacity: tint ? .64 : .28,
    depthWrite: false,
    roughness: .08,
    metalness: tint ? .16 : .58,
  });
}

function buildOutlinedOpening(group: Group, opening: DesignOpening, outline: PlanPoint[], thickness: number, depth: number, trim: number, material: MeshStandardMaterial, render: boolean) {
  const outer = outline.map(p => ({ x: p.x * opening.width, z: p.z * opening.height }));
  if (signedArea(outer) < 0) outer.reverse();
  const inner = openingFrameInset(outer, trim, opening.kind === 'window');
  const add = (name: string, geometry: BufferGeometry, surface: MeshStandardMaterial) => {
    const mesh = new Mesh(geometry, surface);
    mesh.name = name;
    mesh.userData.designEntityId = opening.id;
    group.add(mesh);
    return mesh;
  };
  const rim: BufferGeometry[] = [];
  for (let i = 0; i < outer.length; i++) {
    const next = (i + 1) % outer.length;
    const face = [outer[i], outer[next], inner[next], inner[i]];
    if (Math.abs(signedArea(face)) > EPS * EPS) rim.push(openingFaceSolid(face, depth));
  }
  if (rim.length) {
    add('frame', mergeGeometries(rim, false)!, material);
    rim.forEach(geometry => geometry.dispose());
  }
  const open = doorIsOpen(opening);
  if (opening.kind === 'window') {
    const pane = openingFaceSolid(inner, .008);
    add('glazing', pane, windowGlass(pane, opening, render));
  } else if (opening.operation === 'garage') {
    const panelMaterial = new MeshStandardMaterial({
      color: WINDOW_FRAME_COLOR,
      roughness: .7,
    });
    const height = Math.max(...inner.map(p => p.z));
    for (let index = 0; index < 4; index++) {
      const low = (index + .0075) * height / 4, high = (index + .9925) * height / 4;
      const geometry = openingPanelSolid(inner, Math.min(.04, thickness / 2), 'z', low, high);
      if (!geometry) continue;
      const panel = add('panel-' + index, geometry, panelMaterial);
      if (open) {
        panel.rotation.x = -Math.PI / 2;
        panel.position.y = height;
      }
    }
  } else if (opening.operation === 'slidingGlass' || opening.operation === 'slidingWood') {
    const panelMaterial = new MeshStandardMaterial(opening.operation === 'slidingGlass'
      ? { color: '#8ed8f1', transparent: true, opacity: .32, depthWrite: false, roughness: .1 }
      : {
          color: WINDOW_FRAME_COLOR,
          roughness: .85,
        });
    const left = Math.min(...inner.map(p => p.x)), right = Math.max(...inner.map(p => p.x));
    const width = (right - left) / 2;
    for (const index of [0, 1]) {
      const low = left + index * width, high = low + width;
      const geometry = openingPanelSolid(inner, thickness / 8, 'x', low, high);
      if (!geometry) continue;
      const panel = add('panel-' + index, geometry, panelMaterial);
      panel.position.set(open && index === 1 ? -width : 0, 0, (index - .5) * thickness / 2);
      const stile = openingPanelSolid(inner, thickness / 6, 'x', index ? low : high - trim / 2, index ? low + trim / 2 : high);
      if (stile) add('stile-' + index, stile, material).position.copy(panel.position);
    }
  } else {
    const leaf = add('leaf', openingFaceSolid(inner, .035), material);
    if (open) {
      const { openZ } = hingedDoorSwing(opening, trim);
      const endHinge = opening.hingeSide === 'end';
      const jambs = inner.map(p => p.x);
      const hingeX = endHinge ? Math.max(...jambs) : Math.min(...jambs);
      leaf.geometry.translate(-hingeX, 0, 0);
      leaf.position.x = hingeX;
      leaf.rotation.y = (endHinge ? 1 : -1) * Math.sign(openZ) * Math.PI / 2;
    }
  }
}

// Keep the pane on the wall centreline. A recessed stop outlines the glass on
// both sides, so reversing the host wall does not reverse the reveal.
function windowDetail(group: Group, opening: DesignOpening, thickness: number, trim: number, depth: number) {
  const outline = opening.outline ?? [
    { x: 0, z: 0 },
    { x: 1, z: 0 },
    { x: 1, z: 1 },
    { x: 0, z: 1 },
  ];
  const outer = outline.map(p => ({
    x: p.x * opening.width,
    z: p.z * opening.height,
  }));
  if (signedArea(outer) < 0) outer.reverse();
  const inner = openingFrameInset(outer, trim, true);
  if (inner === outer) return;
  const bead = openingFrameInset(inner, trim * .55, true);
  // A narrow projecting casing casts a shadow over the reveal. Keep both
  // faces inside the authored outline, including sloped and concave heads.
  const casing = outer.map((point, i) => ({
    x: point.x + (inner[i].x - point.x) * .68,
    z: point.z + (inner[i].z - point.z) * .68,
  }));
  // Leave a reveal even on the thinnest permitted wall.
  const flush = opening.framePosition === 'flush';
  const limit = opening.framePosition !== 'outset' ? thickness * .12 : Infinity;
  const projection = Math.min(trim * .45, .022, limit);
  const sillDepth = Math.min(trim, limit);
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < inner.length; i++) {
    const j = (i + 1) % inner.length;
    const sillEdge = outer[i].z < EPS && outer[j].z < EPS;
    if (!flush && !sillEdge) {
      const strip = [outer[i], outer[j], casing[j], casing[i]];
      for (const side of [-1, 1]) {
        parts.push(openingFaceSolid(strip, projection).translate(0, 0, side * (depth + projection) / 2));
      }
    }
    if (bead !== inner) parts.push(openingFaceSolid([inner[i], inner[j], bead[j], bead[i]], Math.min(thickness * .5, .055)));
    if (!flush && sillEdge) {
      const sill = [outer[i], outer[j], inner[j], inner[i]];
      for (const side of [-1, 1]) {
        parts.push(openingFaceSolid(sill, sillDepth).translate(0, 0, side * (depth + sillDepth) / 2));
      }
    }
  }
  if (!parts.length) return;
  const detail = new Mesh(mergeGeometries(parts, false)!, new MeshStandardMaterial({
    color: '#d7d9d5',
    roughness: .42,
  }));
  parts.forEach(part => part.dispose());
  detail.name = 'window-stop-and-sill';
  detail.userData.designEntityId = opening.id;
  group.add(detail);
}

function openingGroup(doc: DesignDocument, opening: DesignOpening, render: boolean) {
  const wall = doc.walls.find(w => w.id === opening.wallId)!, frame = wallFrame(doc, wall), start = frame.point(opening.offset);
  const group = new Group(); group.name = opening.id; group.userData.designEntityId = opening.id;
  group.position.set(start.x, entityElevation(doc, wall) + opening.sill, start.z); group.rotation.y = -Math.atan2(frame.dz, frame.dx);
  const trim = Math.min(2 * INCH, opening.width / 5, opening.height / 5);
  // Preserve the original collision envelope and the centreline of moving panels.
  const position = render ? opening.framePosition ?? 'inset' : 'outset';
  const depth = position === 'outset' ? wall.thickness + INCH
    : position === 'flush' ? wall.thickness : wall.thickness * .64;
  const material = new MeshStandardMaterial({
    color: WINDOW_FRAME_COLOR,
    roughness: .65,
  });
  if (render && opening.kind === 'window') windowDetail(group, opening, wall.thickness, trim, depth);
  if (opening.outline) {
    buildOutlinedOpening(group, opening, opening.outline, wall.thickness, depth, trim, material, render);
    return group;
  }
  const box = (width: number, height: number, thickness: number, x: number, y: number, mat = material) => {
    const mesh = new Mesh(new BoxGeometry(width, height, thickness), mat); mesh.position.set(x, y, 0); mesh.userData.designEntityId = opening.id; group.add(mesh); return mesh;
  };
  box(trim, opening.height, depth, trim / 2, opening.height / 2);
  box(trim, opening.height, depth, opening.width - trim / 2, opening.height / 2);
  box(opening.width - 2 * trim, trim, depth, opening.width / 2, opening.height - trim / 2);
  if (opening.kind === 'window') {
    box(opening.width - 2 * trim, trim, depth, opening.width / 2, trim / 2);
    const pane = new BoxGeometry(opening.width - 2 * trim, opening.height - 2 * trim, .008);
    const glass = new Mesh(pane, windowGlass(pane, opening, render));
    glass.name = 'glazing';
    glass.position.set(opening.width / 2, opening.height / 2, 0);
    glass.userData.designEntityId = opening.id;
    group.add(glass);
  } else if (opening.operation === 'garage') {
    const height = opening.height - trim;
    const width = opening.width - 2 * trim;
    const panelHeight = height / 4;
    const thickness = Math.min(.04, wall.thickness / 2);
    const panelMaterial = new MeshStandardMaterial({
      color: WINDOW_FRAME_COLOR,
      roughness: .7,
    });
    const open = doorIsOpen(opening);
    for (let index = 0; index < 4; index++) {
      const center = (index + .5) * panelHeight;
      const panel = box(width, panelHeight * .985, thickness, opening.width / 2,
        open ? height : center, panelMaterial);
      if (open) {
        panel.rotation.x = Math.PI / 2;
        panel.position.z = -center;
      }
    }
  } else if (opening.operation === 'slidingGlass' || opening.operation === 'slidingWood') {
    const width = (opening.width - 2 * trim) / 2;
    const height = opening.height - trim;
    const glass = opening.operation === 'slidingGlass';
    const panel = new MeshStandardMaterial(glass
      ? { color: '#8ed8f1', transparent: true, opacity: .32, depthWrite: false, roughness: .1 }
      : {
          color: WINDOW_FRAME_COLOR,
          roughness: .85,
        });
    for (const index of [0, 1]) {
      const x = trim + ((doorIsOpen(opening) ? 0 : index) + .5) * width;
      const z = (index - .5) * wall.thickness / 2;
      box(width, height, wall.thickness / 8, x, height / 2, panel).position.z = z;
      box(trim / 2, height, wall.thickness / 6, x + (index ? -1 : 1) * (width / 2 - trim / 4), height / 2).position.z = z;
    }
  } else {
    const open = doorIsOpen(opening);
    const { hingeX, latchX, openZ } = hingedDoorSwing(opening, trim);
    const leaf = box(opening.width - 2 * trim, opening.height - trim, .035,
      open ? hingeX : (hingeX + latchX) / 2, (opening.height - trim) / 2);
    if (open) {
      leaf.rotation.y = -Math.sign((latchX - hingeX) * openZ) * Math.PI / 2;
      leaf.position.z = openZ / 2;
    }
  }
  return group;
}
function disposeOpening(group: Group) {
  const materials = new Set<MeshStandardMaterial>();
  group.traverse(object => { if (object instanceof Mesh) { object.geometry.dispose(); materials.add(object.material as MeshStandardMaterial); } });
  for (const material of materials) material.dispose();
  group.clear();
}
/** Three raycasts do not inherently exclude invisible ancestors. Keep hidden levels unpickable. */
function respectVisibility(object: Group | Mesh) {
  object.traverse(child => {
    if (!(child instanceof Mesh)) return;
    child.raycast = function (raycaster, intersections) {
      let owner: typeof child | null = this;
      while (owner) { if (!owner.visible) return; owner = owner.parent as typeof child | null; }
      Mesh.prototype.raycast.call(this, raycaster, intersections);
    };
  });
}
// Partition only the render mesh. Preserve the original position and UV order.
function groupRoofFaces(geometry: BufferGeometry, dripEdges: Set<number>, soffits: Set<number>) {
  const normal = geometry.getAttribute('normal');
  const faces: number[][] = [[], [], [], [], []];
  for (let i = 0; i < normal.count; i += 3) {
    const y = normal.getY(i);
    faces[soffits.has(i) ? 4 : dripEdges.has(i) ? 3 : y > EPS ? 0 : y < -EPS ? 1 : 2].push(i, i + 1, i + 2);
  }
  let start = 0;
  faces.forEach((indices, index) => {
    if (indices.length) geometry.addGroup(start, indices.length, index);
    start += indices.length;
  });
  geometry.setIndex(faces.flat());
}

function groupSurfaceFaces(geometry: BufferGeometry, doc: DesignDocument, solid: DesignWall | DesignFloor | DesignRoof) {
  if (geometry.userData.faceFinish) return;
  const { dx, dz, start } = surfaceFrame(doc, solid);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = new Float32BufferAttribute(position.count * 2, 2);
  const groups: number[][] = [[], [], []];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) - start.x;
    const z = position.getZ(i) - start.z;
    const y = position.getY(i);
    const side = normal.getZ(i) * dx - normal.getX(i) * dz;
    const ny = normal.getY(i);
    // Metre-based UVs avoid the constant interior siding sample on channel 1.
    const across = z * dx - x * dz;
    uv.setXY(i, x * dx + z * dz, 'start' in solid ? y : 'pitch' in solid
      ? across / Math.max(Math.abs(ny), EPS) : across);
    if (i % 3 === 0 && !('pitch' in solid)) {
      const sign = 'start' in solid ? side : ny;
      groups[sign > .999 ? 1 : sign < -.999 ? 2 : 0].push(i, i + 1, i + 2);
    }
  }
  geometry.setAttribute('uv2', uv);
  // Roof groups already separate upper face, underside, fascia and drip cap.
  if (!('pitch' in solid)) {
    geometry.clearGroups();
    let startIndex = 0;
    groups.forEach((indices, index) => {
      if (indices.length) geometry.addGroup(startIndex, indices.length, index);
      startIndex += indices.length;
    });
    geometry.setIndex(groups.flat());
  }
  geometry.userData.faceFinish = true;
}

function disposeSolid(mesh: Mesh<BufferGeometry, MeshStandardMaterial | MeshStandardMaterial[]>) {
  mesh.geometry.dispose();
  for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose();
}

export interface DesignExteriorView {
  masonryLevelId?: string;
}

// Keep the previous image-preset scale. ThreeD Default uses a separate gain
// per pattern so fine wood grain stays quieter than deep paving joints.
const reliefBySurface = {
  roof: {
    base: .05,
    strength: 1.35,
  },
  masonry: {
    base: .025,
    strength: .9,
  },
  patio: {
    base: .025,
    strength: 1.2,
  },
  deck: {
    base: .025,
    strength: .5,
  },
} as const;

function ensureObjectUvs(geometry: BufferGeometry) {
  if (geometry.hasAttribute('uv') && !geometry.userData.emptyObjectUvs) return false;
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv') ?? new Float32BufferAttribute(position.count * 2, 2);
  for (let i = 0; i < position.count; i++) {
    const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i));
    uv.setXY(i, nx > ny && nx > nz ? position.getZ(i) : position.getX(i), ny >= nx && ny >= nz ? position.getZ(i) : position.getY(i));
  }
  geometry.setAttribute('uv', uv);
  uv.needsUpdate = true;
  delete geometry.userData.emptyObjectUvs;
  return true;
}

/** Retained mesh owners; unchanged signatures keep their geometry and GPU resources. */
export class DesignGeometryCache {
  readonly group = new Group();
  private textures = new Map<string, Texture>();
  private reliefScales = new Map<MeshStandardMaterial, { base: number; strength: number }>();
  private reliefUvs = new WeakMap<BufferGeometry, {
    original: Float32Array;
    channels: string;
    version: number;
  }>();
  private relief?: number;
  private entries = new Map<string, { signature: string; mesh: Mesh<BufferGeometry, MeshStandardMaterial | MeshStandardMaterial[]> }>();
  private openings = new Map<string, { signature: string; group: Group }>();
  private skylights = new Map<string, { signature: string; group: Group }>();
  constructor(private readonly purpose: 'render' | 'collision' = 'render') {}

  /** Adjust existing material uniforms without rebuilding the Design or accumulating scale. */
  setRelief(amount?: number) {
    const changedMode = (amount === undefined) !== (this.relief === undefined);
    this.relief = amount;
    for (const [material, scale] of this.reliefScales) {
      material.bumpScale = amount === undefined ? scale.base : scale.strength * amount;
    }
    if (changedMode) {
      for (const { mesh } of this.entries.values()) {
        this.alignRelief(mesh.geometry, Array.isArray(mesh.material) ? mesh.material : [mesh.material]);
      }
    }
  }

  // Three's node bump sampler uses UV0 for derivatives even when the color
  // texture uses UV1 (native) or UV2 (side finish). Groups have disjoint
  // vertices. Mirror only the relevant faces and retain uploaded texture UVs.
  private alignRelief(geometry: BufferGeometry, materials: MeshStandardMaterial[]) {
    const previous = this.reliefUvs.get(geometry);
    const supported = materials.some(material => this.reliefScales.has(material));
    // The node shader chooses attributes on first compile. Provide UV0 even
    // when an image preset is active before switching to ThreeD Default.
    if (supported && !geometry.hasAttribute('uv')) {
      // Match a missing attribute's zero coordinates until a catalog Texture
      // needs its own projection. Keep the same buffer across preset changes.
      geometry.setAttribute('uv', new Float32BufferAttribute(geometry.getAttribute('position').count * 2, 2));
      geometry.userData.emptyObjectUvs = true;
    }
    const active = this.relief !== undefined && supported;
    if (!active && !previous) return;
    const channels = materials.map(material => this.reliefScales.has(material) ? material.bumpMap!.channel : 0).join(',');
    const native = geometry.getAttribute('uv1');
    const version = native instanceof Float32BufferAttribute ? native.version : 0;
    if (active && previous?.channels === channels && previous.version === version) return;
    const uv = geometry.getAttribute('uv');
    const original = previous?.original ?? new Float32Array(uv.array);
    if (previous) uv.array.set(original);
    if (active) {
      this.reliefUvs.set(geometry, {
        original,
        channels,
        version,
      });
      const copy = (material: MeshStandardMaterial, start: number, count: number) => {
        if (!this.reliefScales.has(material)) return;
        const source = geometry.getAttribute('uv' + material.bumpMap!.channel);
        for (let i = start; i < start + count; i++) {
          const index = geometry.index?.getX(i) ?? i;
          uv.setXY(index, source.getX(index), source.getY(index));
        }
      };
      if (materials.length === 1) copy(materials[0], 0, geometry.index?.count ?? uv.count);
      else for (const group of geometry.groups) copy(materials[group.materialIndex ?? 0], group.start, group.count);
    } else {
      this.reliefUvs.delete(geometry);
    }
    uv.needsUpdate = true;
  }

  update(doc: DesignDocument, selected: string | null, visibleLevelId?: string | string[], showRoofs = true, transparent = false, transparencyValue = 50, exterior?: DesignExteriorView) {
    const desired = new Set<string>(), nodes = new Map(doc.nodes.map(node => [node.id, node]));
    const updateSolid = (id: string, signature: string, color: string, build: () => BufferGeometry, roofFaces = false) => {
      desired.add(id);
      let entry = this.entries.get(id);
      if (!entry) {
        const geometry = build();
        const surface = new MeshStandardMaterial({
          color,
          roughness: .85,
        });
        const mesh = new Mesh(geometry, roofFaces ? [
          surface,
          new MeshStandardMaterial({
            color,
            roughness: .88,
          }),
          new MeshStandardMaterial({
            color,
            roughness: .66,
          }),
          new MeshStandardMaterial({
            color,
            roughness: .48,
          }),
          new MeshStandardMaterial({
            color,
            roughness: .88,
          }),
        ] : surface);
        respectVisibility(mesh);
        mesh.name = id; mesh.userData.designEntityId = id;
        entry = { mesh, signature }; this.entries.set(id, entry); this.group.add(mesh);
      } else if (entry.signature !== signature) {
        const next = build();
        entry.mesh.geometry.dispose();
        entry.mesh.geometry = next;
        entry.signature = signature;
      }
    };
    const masonryLevel = this.purpose === 'render' ? exterior?.masonryLevelId : undefined;
    const wallCuts = this.purpose === 'render' ? stackedWallCuts(doc) : undefined;
    const update = (id: string, points: PlanPoint[], height: number, bottom: number, floor: boolean, wall?: DesignWall, roof?: DesignRoof, postHeight?: number) => {
      if (polygonIssue(points)) return;
      const sharedCuts = wallCuts?.get(id) ?? [];
      const signature = JSON.stringify([
        sharedCuts,
        points,
        height,
        bottom,
        postHeight,
        wall ? [wall.railing, wall.endHeight, wall.start, wall.end, doc.openings.filter(o => o.wallId === id)] : [],
        roof ? [roof.kind, roof.pitch, roof.direction] : [],
        roof && this.purpose === 'render' ? ceilingFootprints(doc, roof) : [],
        roof ? doc.roofOpenings.filter(o => o.roofId === id) : [],
      ]);
      updateSolid(id, signature, roof ? '#927b9f' : floor ? '#536b83' : '#ccd4dd',
        () => roof ? roofGeometry(doc, roof, this.purpose === 'render') : wall ? wallGeometry(doc, wall, this.purpose === 'render', sharedCuts) : postHeight !== undefined ? deckGeometry(points, height, bottom, postHeight) : extrudePlan(points, height, bottom)!, Boolean(roof) && this.purpose === 'render');
    };
    for (const wall of doc.walls) update(wall.id, wallFootprint(doc, wall), wall.height, entityElevation(doc, wall), false, wall);
    for (const floor of doc.floors) {
      const points = floor.vertices.map(id => nodes.get(id)!);
      const bottom = entityElevation(doc, floor) - floor.thickness;
      const postHeight = floor.surface === 'deck' ? floor.postHeight ?? DEFAULT_DECK_POST_HEIGHT : undefined;
      // Terrain owns the fill beneath the authored slab and posts.
      update(floor.id, points, floor.thickness, bottom, true, undefined, undefined, postHeight);
    }
    for (const roof of doc.roofs) update(roof.id, roof.vertices.map(id => nodes.get(id)!), roof.thickness, entityElevation(doc, roof), false, undefined, roof);
    for (const stairs of doc.stairs ?? []) {
      const anchor = nodes.get(stairs.anchor)!;
      const level = doc.levels.find(item => item.id === stairs.levelId)!;
      const signature = JSON.stringify([anchor, level.elevation, stairs.direction, stairs.startY, stairs.endY, stairs.width, stairs.stepLength, stairs.stepHeight, stairs.outline]);
      updateSolid(stairs.id, signature, planObjectColor({ ...stairs, appearance: undefined }), () => stairsGeometry(stairs, anchor, level.elevation));
    }
    for (const [id, entry] of this.entries) if (!desired.has(id)) { this.group.remove(entry.mesh); disposeSolid(entry.mesh); this.entries.delete(id); }
    const framedOpenings = doc.openings.filter(o => o.kind !== 'wall-cutout');
    const openingIds = new Set(framedOpenings.map(o => o.id));
    for (const opening of framedOpenings) {
      const wall = doc.walls.find(w => w.id === opening.wallId)!;
      const signature = JSON.stringify([
        opening,
        wall.thickness,
        entityElevation(doc, wall),
        nodes.get(wall.start),
        nodes.get(wall.end),
      ]);
      let entry = this.openings.get(opening.id);
      if (entry?.signature !== signature) {
        if (entry) { this.group.remove(entry.group); disposeOpening(entry.group); }
        entry = { signature, group: openingGroup(doc, opening, this.purpose === 'render') }; respectVisibility(entry.group); this.openings.set(opening.id, entry); this.group.add(entry.group);
      }
    }
    for (const [id, entry] of this.openings) if (!openingIds.has(id)) { this.group.remove(entry.group); disposeOpening(entry.group); this.openings.delete(id); }
    const skylightIds = new Set<string>();
    for (const opening of doc.roofOpenings.filter(opening => opening.kind === 'skylight')) {
      skylightIds.add(opening.id);
      const roof = doc.roofs.find(roof => roof.id === opening.roofId)!;
      const signature = JSON.stringify([
        opening,
        roof.kind,
        roof.pitch,
        roof.direction,
        roof.thickness,
        entityElevation(doc, roof),
        roof.vertices.map(id => nodes.get(id)),
      ]);
      let entry = this.skylights.get(opening.id);
      if (entry?.signature !== signature) {
        if (entry) { this.group.remove(entry.group); disposeOpening(entry.group); }
        entry = { signature, group: skylightGroup(doc, opening) }; respectVisibility(entry.group); this.skylights.set(opening.id, entry); this.group.add(entry.group);
      }
    }
    for (const [id, entry] of this.skylights) if (!skylightIds.has(id)) { this.group.remove(entry.group); disposeOpening(entry.group); this.skylights.delete(id); }
    if (this.purpose === 'collision') return;
    this.reliefScales.clear();
    const entities = new Map([...doc.walls, ...doc.floors, ...doc.roofs, ...doc.openings, ...doc.roofOpenings, ...(doc.stairs ?? [])].map(entity => [entity.id, entity]));
    const usedTextures = new Set<string>();
    const floors = new Map<DesignFloor, PlanPoint[]>();
    for (const floor of doc.floors) {
      if (!floor.surface) floors.set(floor, floor.vertices.map(id => nodes.get(id)!));
    }
    this.group.traverse(object => {
      if (!(object instanceof Mesh)) return;
      const entity = entities.get(object.userData.designEntityId);
      const appearance = entity?.appearance;
      const solid = entity && ('start' in entity || 'vertices' in entity) ? entity : undefined;
      const masonry = masonryLevel && solid && 'start' in solid && !solid.railing && solid.levelId === masonryLevel;
      const finish = masonry ? 'masonry' : solid && defaultSurfaceFinish(solid);
      let map: Texture | null = null;
      let bumpMap: Texture | null = null;
      if (appearance?.texture) {
        const url = appearance.texture;
        usedTextures.add(url);
        map = this.textures.get(url) ?? null;
        if (!map) {
          map = new TextureLoader().load(url);
          map.wrapS = map.wrapT = RepeatWrapping;
          map.colorSpace = SRGBColorSpace;
          this.textures.set(url, map);
        }
        if (ensureObjectUvs(object.geometry)) this.reliefUvs.delete(object.geometry);
      } else if (solid && finish) {
        usedTextures.add(finish);
        map = this.textures.get(finish) ?? null;
        if (!map) {
          map = createDesignSurfaceTexture(finish);
          this.textures.set(finish, map);
        }
        ensureDesignSurfaceUvs(object.geometry, doc, solid, floors);
        bumpMap = map;
      }
      const roof = solid && 'pitch' in solid;
      if (solid && (appearance?.front || appearance?.back || (!roof && Array.isArray(object.material)))) {
        groupSurfaceFaces(object.geometry, doc, solid);
        if (!Array.isArray(object.material)) {
          const base = object.material;
          object.material = [
            base,
            base.clone(),
            base.clone(),
          ];
        }
      }
      const surfaceColor = entity && 'surface' in entity && entity.surface ? planObjectColor(entity) : undefined;
      const highlighted = entity?.id === selected;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const [index, material] of materials.entries()) {
        const slot = roof ? index : index - 1;
        const face = slot === 0 ? appearance?.front : slot === 1 ? appearance?.back : undefined;
        const trim = roof && index > 0 && !appearance?.texture && !face;
        let colorMap = trim || face ? null : map;
        let relief = trim || face ? null : bumpMap;
        if (face?.texture) {
          const key = JSON.stringify(['face', face.texture, face.scale ?? 1, face.rotation ?? 0]);
          usedTextures.add(key);
          colorMap = this.textures.get(key) ?? null;
          if (!colorMap) {
            colorMap = isFaceSurfaceTexture(face.texture) ? createDesignSurfaceTexture(face.texture) : new TextureLoader().load(face.texture);
            colorMap.channel = 2;
            colorMap.repeat.divideScalar(face.scale ?? 1);
            colorMap.rotation = (face.rotation ?? 0) * Math.PI / 180;
            colorMap.wrapS = colorMap.wrapT = RepeatWrapping;
            colorMap.colorSpace = SRGBColorSpace;
            this.textures.set(key, colorMap);
          }
          if (isFaceSurfaceTexture(face.texture)) relief = colorMap;
        }
        material.userData.designAppearance ??= { roughness: material.roughness, color: material.color.getHex(), opacity: material.opacity, transparent: material.transparent, depthWrite: material.depthWrite };
        const original = material.userData.designAppearance;
        // At a stacked wall joint, grazing cap fragments can win the depth
        // test against the facade. Bias by slope only, without moving vertices.
        if (finish === 'wall' || finish === 'masonry') {
          material.polygonOffset = true;
          material.polygonOffsetFactor = 1;
        }
        material.color.set(face ? face.color ?? '#ffffff' : appearance?.color ?? (appearance?.texture ? '#ffffff' : surfaceColor ?? original.color));
        // One paint family across gables, shed roofs, returns and perimeter cuts.
        // Values are linear-light factors for soffit, fascia and drip cap.
        if (trim) material.color.multiplyScalar(index === 1 || index === 4 ? 1.25 : index === 2 ? 1.75 : .62);
        // Lift dark gable fascia away from the drip cap without tinting uploaded finishes.
        if (trim && index === 2 && solid.kind === 'gable') {
          material.color.multiplyScalar(.90).addScalar(.10);
        }

        // Keep selection off painted faces and shingles. Downward-facing
        // paint gets a neutral bounce contribution in shadowed rooms.
        if (roof && index !== 3) {
          const bounce = index === 1 && face && !face.texture ? .42 : 0;
          material.emissive.copy(material.color).multiplyScalar(bounce);
        } else if (highlighted && surfaceColor && !appearance?.texture) {
          material.emissive.copy(material.color).multiplyScalar(.35);
        } else {
          material.emissive.set(highlighted ? '#125e69' : '#000000');
        }
        if (material.map !== colorMap || material.bumpMap !== relief) {
          material.map = colorMap;
          material.bumpMap = relief;
          material.needsUpdate = true;
        }
        material.roughness = face?.roughness ?? original.roughness;
        const surface = face?.texture ?? finish;
        if (relief && surface && isFaceSurfaceTexture(surface)) {
          // Keep the subtle siding courses independent of the hard finishes.
          if (surface === 'wall') material.bumpScale = .006;
          else {
            const scale = reliefBySurface[surface];
            this.reliefScales.set(material, scale);
            material.bumpScale = this.relief === undefined ? scale.base : scale.strength * this.relief;
          }
        }
        if (face ? face.texture === 'masonry' : finish === 'masonry') {
          if (material.roughnessMap !== relief) {
            material.roughnessMap = relief;
            material.needsUpdate = true;
          }
        } else if (material.roughnessMap) {
          material.roughnessMap = null;
          material.needsUpdate = true;
        }
        const defaultOpacity = transparent ? Math.min(original.opacity, 1 - transparencyValue / 100) : original.opacity;
        material.opacity = appearance?.transparency === undefined ? defaultOpacity : 1 - appearance.transparency / 100;
        const nextTransparent = material.opacity < 1;
        if (material.transparent !== nextTransparent) material.needsUpdate = true;
        material.transparent = nextTransparent;

        material.depthWrite = nextTransparent ? false : true;
      }
      this.alignRelief(object.geometry, materials);
      // The sun shadow map is opaque. Keep glazing and faded Design objects out of it.
      const opaque = materials.every(material => !material.transparent);
      object.castShadow = opaque;
      object.receiveShadow = opaque;
    });
    for (const [url, texture] of this.textures) if (!usedTextures.has(url)) { texture.dispose(); this.textures.delete(url); }
    // Visibility is a view choice, not deletion: retain mesh owners and GPU resources.
    const roofIds = new Set([...doc.roofs.map(roof => roof.id), ...doc.roofOpenings.map(opening => opening.id)]);
    for (const child of this.group.children) child.visible = (visibleLevelId === undefined || (Array.isArray(visibleLevelId) ? visibleLevelId.includes(entityLevelId(doc, child.name)!) : entityLevelId(doc, child.name) === visibleLevelId)) && (showRoofs || !roofIds.has(child.name));
  }
  dispose() {
    this.reliefScales.clear();
    for (const texture of this.textures.values()) texture.dispose(); this.textures.clear(); for (const entry of this.entries.values()) { disposeSolid(entry.mesh); } for (const entry of this.openings.values()) disposeOpening(entry.group); for (const entry of this.skylights.values()) disposeOpening(entry.group); this.skylights.clear(); this.openings.clear(); this.entries.clear(); this.group.clear(); }
}
