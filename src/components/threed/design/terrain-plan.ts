import { sculptedSiteGrid, terrainElevationColor, type TerrainDefinition } from '@/libraries/services/threed/terrains/terrain-core';

// The Plan is in map-local metres. The enclosing SVG group owns the Project
// transform. Cut triangles and original samples both start in pad coordinates.
function planMesh(definition: TerrainDefinition) {
  const { columns, rows, mapEdges: edge } = definition;
  const grid = sculptedSiteGrid(definition);
  const count = grid ? grid.positions.length / 3 : columns * rows;
  const x = new Float64Array(count);
  const z = new Float64Array(count);
  const heights = new Float64Array(count);
  const sea = definition.appearance.elevationColors?.seaLevelM ?? 0;
  const rim = new Uint8Array(count);
  const width = edge?.width ?? definition.widthM;
  const length = edge?.length ?? definition.lengthM;
  const halfX = (grid ? definition.widthM : width) / 2;
  const halfZ = (grid ? definition.lengthM : length) / 2;
  const stations = new Map<string, number>();
  const aliases = new Map<number, number>();
  let relief = 1;
  for (let i = 0; i < count; i++) {
    const px = grid ? grid.positions[3 * i] : (i % columns / (columns - 1) - .5) * width;
    const pz = grid ? grid.positions[3 * i + 2] : (Math.floor(i / columns) / (rows - 1) - .5) * length;
    const height = grid ? grid.positions[3 * i + 1] : definition.heightsM[i];
    heights[i] = height - sea;
    relief = Math.max(relief, Math.abs(height));
    x[i] = edge ? px * edge.cos + pz * edge.sin + edge.offsetX : px;
    z[i] = edge ? pz * edge.cos - px * edge.sin + edge.offsetZ : pz;
    // A flat extension needs no faces. Its height is already the base fill.
    const rx = grid ? x[i] : px;
    const rz = grid ? z[i] : pz;
    rim[i] = (rx <= -halfX + 1e-8 ? 1 : rx >= halfX - 1e-8 ? 2 : 0)
      | (rz <= -halfZ + 1e-8 ? 4 : rz >= halfZ - 1e-8 ? 8 : 0);
    // At e.g. 90 degrees the clipped mesh can have a cut and an original
    // vertex at the exact same station. Weld only the Plan's boundary IDs.
    if (grid && rim[i]) {
      const key = Math.round(rx * 1e8) + ',' + Math.round(rz * 1e8);
      const existing = stations.get(key);
      if (existing === undefined) stations.set(key, i);
      else aliases.set(i, existing);
    }
  }

  const faces = grid && aliases.size ? Uint32Array.from(grid.indices, id => aliases.get(id) ?? id)
    : grid?.indices ?? new Uint32Array((columns - 1) * (rows - 1) * 6);
  if (!grid) {
    let i = 0;
    for (let row = 0; row < rows - 1; row++) {
      for (let column = 0; column < columns - 1; column++) {
        const a = row * columns + column;
        const c = a + columns;
        // Same diagonal as terrainHeightAt, including saddle points.
        faces[i++] = a;
        faces[i++] = c;
        faces[i++] = a + 1;
        faces[i++] = a + 1;
        faces[i++] = c;
        faces[i++] = c + 1;
      }
    }
  }
  const boundary: number[] = [];
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i];
    const b = faces[i + 1];
    const c = faces[i + 2];
    if (rim[a] & rim[b]) boundary.push(a, b);
    if (rim[b] & rim[c]) boundary.push(b, c);
    if (rim[c] & rim[a]) boundary.push(c, a);
  }
  return {
    x,
    z,
    heights,
    faces,
    boundary,
    relief,
  };
}

// A crossing belongs to the shared edge, even when it lands exactly on a
// vertex. Joining by edge ID keeps neighbouring peaks and holes distinct.
function contour(mesh: ReturnType<typeof planMesh>, threshold: number, below: boolean, strict: boolean) {
  const { x, z, heights, faces, boundary } = mesh;
  const count = heights.length;
  const inside = new Uint8Array(count);
  let any = false;
  for (let i = 0; i < count; i++) {
    const above = strict ? heights[i] > threshold : heights[i] >= threshold;
    if (above !== below) {
      inside[i] = 1;
      any = true;
    }
  }
  if (!any) return '';

  const next = new Map<number, number>();
  const edge = (a: number, b: number) => (Math.min(a, b) + 1) * count + Math.max(a, b);
  function cross(a: number, b: number, c: number) {
    const ab = edge(a, b);
    const ac = edge(a, c);
    if (inside[a]) next.set(ab, ac);
    else next.set(ac, ab);
  }
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i];
    const b = faces[i + 1];
    const c = faces[i + 2];
    if (inside[a] === inside[b]) {
      if (inside[c] !== inside[a]) cross(c, a, b);
    } else if (inside[a] === inside[c]) cross(b, c, a);
    else cross(a, b, c);
  }
  // Close contours that run out to an edited perimeter.
  for (let i = 0; i < boundary.length; i += 2) {
    const a = boundary[i];
    const b = boundary[i + 1];
    if (inside[a] || inside[b]) next.set(inside[a] ? a : edge(a, b), inside[b] ? b : edge(a, b));
  }

  const paths: string[] = [];
  for (const start of next.keys()) {
    const points: string[] = [];
    let id = start;
    while (next.has(id)) {
      const a = id < count ? id : Math.floor(id / count) - 1;
      const b = id % count;
      const t = id < count ? 0 : (threshold - heights[a]) / (heights[b] - heights[a]);
      const px = Math.round((x[a] + t * (x[b] - x[a])) * 1e6) / 1e6;
      const pz = Math.round((z[a] + t * (z[b] - z[a])) * 1e6) / 1e6;
      const point = px + ',' + pz;
      if (points[points.length - 1] !== point) points.push(point);
      const to = next.get(id)!;
      next.delete(id);
      id = to;
    }
    if (id === start && points.length >= 3) paths.push('M' + points.join(' ') + 'Z');
  }
  return paths.join('');
}

function buildPaint(definition: TerrainDefinition) {
  const { color, elevationColors: palette } = definition.appearance;
  const mesh = planMesh(definition);
  const layers: { path: string; fill: string; opacity: number }[] = [];
  if (palette) {
    // Paint away from zero in both directions. The untouched map extension
    // therefore always has the exact saved color for zero metres.
    let previous = terrainElevationColor(palette, palette.seaLevelM, color);
    palette.bands.forEach((band, index) => {
      if (index && band.enabled === false) return;
      const current = band.enabled === false ? color : band.color;
      if (current === previous) return;
      // Sea level itself belongs to Water. Higher bands include their start.
      const threshold = index ? band.fromM : 0;
      const below = index ? -palette.seaLevelM >= threshold : -palette.seaLevelM > 0;
      const path = contour(mesh, threshold, below, index === 0);
      if (path) {
        const layer = {
          path,
          fill: below ? previous : current,
          opacity: 1,
        };
        if (below) layers.unshift(layer);
        else layers.push(layer);
      }
      previous = current;
    });
  } else {
    // Keep the translucent relief of uncolored Terrains. Each nested tint
    // contributes the same amount to the existing 48% maximum opacity.
    const steps = 12;
    for (let i = 0; i < steps; i++) {
      const threshold = (i + .5) * mesh.relief / steps;
      const opacity = .48 / (steps - .48 * i);
      for (const below of [false, true]) {
        const path = contour(mesh, below ? -threshold : threshold, below, below);
        if (path) layers.push({
          path,
          fill: below ? '#091423' : '#f8fafc',
          opacity,
        });
      }
    }
  }
  return {
    base: palette ? terrainElevationColor(palette, 0, color) : color,
    opacity: palette ? 1 : .8,
    layers,
  };
}

// Plan and Map can display the same immutable Terrain revision together.
// Cache the SVG paths only. The temporary mesh and crossing maps can be freed.
const paints = new WeakMap<TerrainDefinition, ReturnType<typeof buildPaint>>();

export function terrainPlanPaint(definition: TerrainDefinition) {
  const cached = paints.get(definition);
  if (cached) return cached;
  const paint = buildPaint(definition);
  paints.set(definition, paint);
  return paint;
}
