import { stairFootprint, type DesignDocument, type PlanPoint } from '@/libraries/services/threed/design/document';
import { terrainHeightAt, type ProjectTerrainSurface } from '@/libraries/services/threed/terrains/terrain-core';

// Approximate the loss of ambient light below low structures. The mask is
// terrain-local, independent of camera and sun, and never participates in picking.
export function paintTerrainContact(
  canvas: HTMLCanvasElement,
  surface: ProjectTerrainSurface,
  design?: DesignDocument,
  visibleLevelId?: string | string[],
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { definition, placement } = surface;
  const { centerXM, centerZM, rotationYDeg, scale } = placement;
  const width = definition.widthM * scale;
  const length = definition.lengthM * scale;
  const density = Math.min(canvas.width / width, canvas.height / length);
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!design) return;
  const levels = new Map(design.levels.map(level => [level.id, level.elevation]));
  const visible = visibleLevelId === undefined ? null : new Set([visibleLevelId].flat());
  const nodes = new Map(design.nodes.map(node => [node.id, node]));
  ctx.save();
  ctx.scale(canvas.width / width, canvas.height / length);
  ctx.translate(width / 2, length / 2);
  ctx.rotate(rotationYDeg * Math.PI / 180);
  ctx.translate(-centerXM, -centerZM);
  ctx.shadowColor = 'black';
  ctx.fillStyle = 'black';
  ctx.lineCap = 'round';
  const shade = (points: PlanPoint[], bottom: number, top: number, thickness = 0) => {
    if (!points.length) return;
    let x = 0;
    let z = 0;
    for (const point of points) {
      x += point.x;
      z += point.z;
    }
    const ground = terrainHeightAt(definition, placement, x / points.length, z / points.length);
    if (ground === null || top < ground - .05) return;
    const gap = Math.max(0, bottom - ground);
    if (gap >= 1.25) return;
    ctx.globalAlpha = .7 * (1 - gap / 1.25);
    ctx.shadowBlur = Math.min(24, (.36 + gap * .45) * density);
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].z);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].z);
    if (thickness) {
      ctx.lineWidth = thickness + .08;
      ctx.stroke();
    } else {
      ctx.closePath();
      ctx.fill();
    }
  };
  for (const floor of design.floors) {
    if (visible && !visible.has(floor.levelId) || floor.appearance?.transparency) continue;
    const top = levels.get(floor.levelId)! + floor.elevation;
    shade(floor.vertices.map(id => nodes.get(id)!), top - floor.thickness, top);
  }
  for (const wall of design.walls) {
    if (wall.railing || wall.appearance?.transparency || visible && !visible.has(wall.levelId)) continue;
    const bottom = levels.get(wall.levelId)! + wall.elevation;
    shade([nodes.get(wall.start)!, nodes.get(wall.end)!], bottom, bottom + wall.height, wall.thickness);
  }
  for (const stair of design.stairs ?? []) {
    if (visible && !visible.has(stair.levelId) || stair.appearance?.transparency) continue;
    const base = levels.get(stair.levelId)!;
    shade(stairFootprint(design, stair), base + Math.min(stair.startY, stair.endY), base + Math.max(stair.startY, stair.endY));
  }
  ctx.restore();
}
