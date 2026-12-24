import type { TerrainDefinition, TerrainDrawing } from '@/libraries/services/threed/terrains/terrain-core';

export interface StraightGradeDraft {
  width: string;
  blend: string;
}

type Section = Pick<TerrainDrawing, 'radiusM' | 'feather' | 'outline'>;

// The existing drawing contract stores a radius of 0.01 to 1,000 metres.
export const maxGradeWidth = 2000;

export function gradeWidthRanges(surface: TerrainDefinition) {
  // From any starting point on the site, both sides of a centered grade
  // can reach the opposite corner. Keep that scale stable throughout a drag.
  const span = Math.min(surface.widthM, surface.lengthM);
  const reach = 2 * Math.hypot(surface.widthM, surface.lengthM);
  const site = Math.min(maxGradeWidth, Math.max(1, Math.ceil(reach)));
  return {
    site,
    options: [...new Set([
      Math.min(site, Math.max(1, Math.ceil(span))),
      site,
      maxGradeWidth,
    ])],
  };
}

function metres(value: number) {
  return String(Number(value.toFixed(4)));
}

// Width always describes the outer boundary. Blending consumes part of that
// width without moving the sides, including when an old drawing is reopened.
export function straightGradeDraft({ radiusM, feather, outline }: Section): StraightGradeDraft {
  return {
    width: outline ? String(2 * radiusM) : metres(2 * radiusM),
    blend: metres(radiusM * feather),
  };
}

export function wideSlopeDraft(surface: TerrainDefinition): StraightGradeDraft {
  const span = Math.min(surface.widthM, surface.lengthM);
  const width = Math.min(maxGradeWidth, Math.max(0.02, span * 0.7));
  return {
    width: metres(width),
    blend: metres(width / 7),
  };
}

export function straightGradeSection(draft: StraightGradeDraft, original?: Section): Section | undefined {
  const width = Number(draft.width);
  const blend = Number(draft.blend);
  const radiusM = width / 2;
  if (!draft.width.trim() || !draft.blend.trim() || !Number.isFinite(radiusM) || !Number.isFinite(blend) || width < 0 || blend < 0) return;
  if (original) {
    // Keep the precise saved falloff when only the elevations changed.
    const saved = straightGradeDraft(original);
    if (draft.width === saved.width && draft.blend === saved.blend) {
      return {
        radiusM: original.radiusM,
        feather: original.feather,
      };
    }
  }
  if (width < 0.02 || width > maxGradeWidth || blend > radiusM) return;
  return {
    radiusM,
    feather: blend / radiusM,
  };
}

export function straightGradeRun(surface: TerrainDefinition, points: TerrainDrawing['points'], squareEnds = false) {
  if (points.length !== 2) return;
  const [start, end] = points;
  const lengthM = Math.hypot(end.xM - start.xM, end.zM - start.zM);
  if (!Number.isFinite(lengthM) || lengthM < 0.01) return;
  // A rectangle can grow only perpendicular to the run. Measure clearance
  // along this axis in the rotated map's frame. Rounded caps grow in all directions.
  const [a, b] = planEndpoints(surface, points);
  const nx = (a.z - b.z) / lengthM;
  const nz = (b.x - a.x) / lengthM;
  const marginX = surface.widthM / 2 - Math.max(Math.abs(a.x), Math.abs(b.x));
  const marginZ = surface.lengthM / 2 - Math.max(Math.abs(a.z), Math.abs(b.z));
  const rectangleRadius = Math.min(
    Math.abs(nx) < 1e-10 ? Infinity : marginX / Math.abs(nx),
    Math.abs(nz) < 1e-10 ? Infinity : marginZ / Math.abs(nz),
  );
  // Project the rotated site onto the normal of the run. Allow for the
  // centerline being off-center in either direction, without moving the bars.
  const projection = surface.widthM * Math.abs(nx) + surface.lengthM * Math.abs(nz);
  const coverage = projection + 2 * Math.abs(a.x * nx + a.z * nz);
  return {
    lengthM,
    clearanceM: squareEnds ? rectangleRadius : Math.min(marginX, marginZ),
    fitWidth: Math.max(0, Math.min(maxGradeWidth, Math.floor(rectangleRadius * 20000 + 1e-8) / 10000)),
    coverWidth: Math.ceil(coverage * 10000 - 1e-8) / 10000,
  };
}

export type PlanPoint = { x: number; z: number };
export type GradeOutline = NonNullable<TerrainDrawing['outline']>;
export type GradeShape = {
  points: TerrainDrawing['points'];
  outline: GradeOutline;
  radiusM: number;
};

// The dialog uses the height map axes. The saved endpoints stay in the
// original grid, even if the site is rotated or offset from that grid.
export function planEndpoints(surface: TerrainDefinition, points: TerrainDrawing['points']) {
  const e = surface.mapEdges;
  return points.map(({ xM, zM }) => ({
    x: e ? e.cos * xM + e.sin * zM + e.offsetX : xM,
    z: e ? -e.sin * xM + e.cos * zM + e.offsetZ : zM,
  }));
}

export function planCorners([a, b]: PlanPoint[], radiusM: number, outline?: GradeOutline) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const ratio = radiusM / Math.hypot(dx, dz);
  const corners = outline ?? [
    {
      along: 0,
      across: -1,
    },
    {
      along: 1,
      across: -1,
    },
    {
      along: 1,
      across: 1,
    },
    {
      along: 0,
      across: 1,
    },
  ];
  return corners.map(({ along, across }) => ({
    x: a.x + dx * along - dz * ratio * across,
    z: a.z + dz * along + dx * ratio * across,
  }));
}

export type GradeDirection = 'line' | 'right' | 'left' | 'down' | 'up';

// Round trips through a rotated plan can put a point a fraction of a
// nanometre beyond the saved coordinate or radius limit.
function atDrawingLimit(value: number) {
  return Math.abs(Math.abs(value) - 1000) < 1e-9 ? Math.sign(value) * 1000 : value;
}

function gridPoint(surface: TerrainDefinition, { x, z }: PlanPoint) {
  const e = surface.mapEdges;
  return {
    xM: e ? atDrawingLimit(e.cos * (x - e.offsetX) - e.sin * (z - e.offsetZ)) : x,
    zM: e ? atDrawingLimit(e.sin * (x - e.offsetX) + e.cos * (z - e.offsetZ)) : z,
  };
}

export function clampCorner(surface: TerrainDefinition, point: PlanPoint, line: PlanPoint[]): PlanPoint {
  // The saved drawing limits are in the source grid, independent of the site rim.
  const source = gridPoint(surface, point);
  const xM = Math.min(1000, Math.max(-1000, source.xM));
  const zM = Math.min(1000, Math.max(-1000, source.zM));
  const bounded = xM === source.xM && zM === source.zM ? point : planEndpoints(surface, [{ xM, zM }])[0];
  if (line.length !== 2) return bounded;
  const [a, b] = line.map(p => gridPoint(surface, p));
  const length = Math.hypot(b.xM - a.xM, b.zM - a.zM);
  if (!length) return line[0];
  const ux = (b.xM - a.xM) / length;
  const uz = (b.zM - a.zM) / length;
  const along = (xM - a.xM) * ux + (zM - a.zM) * uz;
  const across = (zM - a.zM) * ux - (xM - a.xM) * uz;
  if (along >= 0 && along <= length && Math.abs(across) <= 1000) return bounded;
  // Slide along the nearest end bar without crossing either locked plane.
  const distance = Math.min(length, Math.max(0, along));
  const x = a.xM + ux * distance;
  const z = a.zM + uz * distance;
  const tx = -uz * across;
  const tz = ux * across;
  const scale = Math.max(0, Math.min(1,
    across ? 1000 / Math.abs(across) : Infinity,
    tx ? (Math.sign(tx) * 1000 - x) / tx : Infinity,
    tz ? (Math.sign(tz) * 1000 - z) / tz : Infinity,
  ));
  return planEndpoints(surface, [{
    xM: x + tx * scale,
    zM: z + tz * scale,
  }])[0];
}

export function gradePlanBounds(surface: TerrainDefinition, points: PlanPoint[]) {
  const xs = points.map(p => p.x);
  const zs = points.map(p => p.z);
  const left = Math.min(-surface.widthM / 2, ...xs);
  const right = Math.max(surface.widthM / 2, ...xs);
  const top = Math.min(-surface.lengthM / 2, ...zs);
  const bottom = Math.max(surface.lengthM / 2, ...zs);
  const width = right - left;
  const length = bottom - top;
  return {
    x: left - width * .15,
    z: top - length * .15,
    width: width * 1.3,
    length: length * 1.3,
  };
}

// A shape can cross or surround the Terrain without a single corner on it.
// Clip a temporary copy for validation only. Save the complete original outline.
export function gradeOverlapsSite(surface: TerrainDefinition, corners: PlanPoint[]) {
  let polygon = corners;
  for (const axis of ['x', 'z'] as const) {
    const half = (axis === 'x' ? surface.widthM : surface.lengthM) / 2;
    for (const sign of [-1, 1]) {
      if (polygon.length < 3) return false;
      const clipped: PlanPoint[] = [];
      let a = polygon[polygon.length - 1];
      for (const b of polygon) {
        const da = half - sign * a[axis];
        const db = half - sign * b[axis];
        if ((da > 0) !== (db > 0)) {
          const fraction = da / (da - db);
          clipped.push({
            x: a.x + (b.x - a.x) * fraction,
            z: a.z + (b.z - a.z) * fraction,
          });
        }
        if (db > 0) clipped.push(b);
        a = b;
      }
      polygon = clipped;
    }
  }
  const twiceArea = polygon.reduce((sum, p, i) => {
    const q = polygon[(i + 1) % polygon.length];
    return sum + p.x * q.z - p.z * q.x;
  }, 0);
  return Math.abs(twiceArea) > 1e-10;
}

// A wider custom outline can move entirely off the site. For rounded
// drawings include the two caps as well as the rectangle between them.
export function gradeTouchesSite(surface: TerrainDefinition, points: TerrainDrawing['points'], radiusM: number, squareEnds: boolean, outline?: GradeOutline) {
  const line = planEndpoints(surface, points);
  if (line.length !== 2) return false;
  const dx = (p: PlanPoint) => Math.max(0, Math.abs(p.x) - surface.widthM / 2);
  const dz = (p: PlanPoint) => Math.max(0, Math.abs(p.z) - surface.lengthM / 2);
  if (!squareEnds && line.some(p => Math.hypot(dx(p), dz(p)) < radiusM)) return true;
  return gradeOverlapsSite(surface, planCorners(line, radiusM, outline));
}

export function planAxis(corners: PlanPoint[], direction: GradeDirection, line: PlanPoint[]) {
  if (direction === 'line') return line;
  if (!corners.length) return [];
  const xs = corners.map(p => p.x);
  const zs = corners.map(p => p.z);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...zs);
  const bottom = Math.max(...zs);
  const x = (left + right) / 2;
  const z = (top + bottom) / 2;
  const ends = direction === 'right' || direction === 'left'
    ? [{ x: left, z }, { x: right, z }]
    : [{ x, z: top }, { x, z: bottom }];
  return direction === 'left' || direction === 'up' ? ends.reverse() : ends;
}

export function gradeShape(surface: TerrainDefinition, corners: PlanPoint[], axis: PlanPoint[], locked?: TerrainDrawing['points']): GradeShape | undefined {
  if (corners.length < 3 || axis.length !== 2) return;
  const [a, b] = axis;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.01) return;
  const offsets = corners.map(({ x, z }) => ({
    along: ((x - a.x) * dx + (z - a.z) * dz) / (length * length),
    lateral: ((z - a.z) * dx - (x - a.x) * dz) / length,
  }));
  if (offsets.some(p => p.along < -1e-8 || p.along > 1 + 1e-8)) return;
  const span = Math.max(0.01, ...offsets.map(p => Math.abs(p.lateral)));
  const radiusM = atDrawingLimit(span);
  const points = locked ?? axis.map(p => gridPoint(surface, p));
  if (radiusM > 1000 || points.some(p => Math.max(Math.abs(p.xM), Math.abs(p.zM)) > 1000)) return;
  return {
    points,
    radiusM,
    outline: offsets.map(({ along, lateral }) => ({
      along: along < 1e-8 ? 0 : along > 1 - 1e-8 ? 1 : along,
      across: lateral / span,
    })),
  };
}
