import L from 'leaflet';
import { terrainPlanPaint } from '@/components/threed/design/terrain-plan';
import type { PlanPoint } from '@/libraries/services/threed/design/document';
import type { ProjectTerrainSurface } from '@/libraries/services/threed/terrains/terrain-core';

export type ProjectMapPoint = (point: PlanPoint) => [number, number];

// Project the centre and both axes into Leaflet's fixed-zoom pixel space.
// One affine transform keeps every contour registered with the plan without
// running a geodesic calculation for each vertex during pan and zoom.
export function terrainMapOverlay(map: L.Map, surface: ProjectTerrainSurface, mapPoint: ProjectMapPoint) {
  const { definition, placement } = surface;
  const { widthM, lengthM } = definition;
  const angle = placement.rotationYDeg * Math.PI / 180;
  const cos = Math.cos(angle) * placement.scale;
  const sin = Math.sin(angle) * placement.scale;
  const origin = mapPoint({
    x: placement.centerXM,
    z: placement.centerZM,
  });
  const zoom = 18;
  const center = map.project(origin, zoom);
  function project(x: number, z: number) {
    const [lat, lng] = mapPoint({
      x: placement.centerXM + x * cos + z * sin,
      z: placement.centerZM + z * cos - x * sin,
    });
    // Keep a site that crosses the antimeridian in one copy of the map.
    const longitude = lng + 360 * Math.round((origin[1] - lng) / 360);
    return map.project([lat, longitude], zoom);
  }
  const across = project(widthM / 2, 0).subtract(project(-widthM / 2, 0));
  const down = project(0, lengthM / 2).subtract(project(0, -lengthM / 2));
  const width = Math.abs(across.x) + Math.abs(down.x);
  const height = Math.abs(across.y) + Math.abs(down.y);
  if (!width || !height) return;
  const half = L.point(width / 2, height / 2);
  const bounds = L.latLngBounds(
    map.unproject(center.subtract(half), zoom),
    map.unproject(center.add(half), zoom),
  );

  const document = map.getContainer().ownerDocument;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.pointerEvents = 'none';
  svg.style.overflow = 'visible';
  const site = document.createElementNS(ns, 'g');
  site.setAttribute('transform', `matrix(${across.x / widthM} ${across.y / widthM} ${down.x / lengthM} ${down.y / lengthM} ${half.x} ${half.y})`);
  svg.append(site);

  // Apply translucency to the combined paint once. Otherwise adjacent
  // nested bands blend into one another instead of the basemap.
  const paint = terrainPlanPaint(definition);
  const colors = document.createElementNS(ns, 'g');
  colors.setAttribute('opacity', '0.36');
  site.append(colors);
  const outline = document.createElementNS(ns, 'rect');
  outline.setAttribute('x', String(-widthM / 2));
  outline.setAttribute('y', String(-lengthM / 2));
  outline.setAttribute('width', String(widthM));
  outline.setAttribute('height', String(lengthM));
  const base = outline.cloneNode() as SVGRectElement;
  base.setAttribute('fill', paint.base);
  base.setAttribute('fill-opacity', String(paint.opacity));
  colors.append(base);
  for (const layer of paint.layers) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', layer.path);
    path.setAttribute('fill', layer.fill);
    path.setAttribute('fill-opacity', String(layer.opacity));
    path.setAttribute('fill-rule', 'evenodd');
    colors.append(path);
  }
  outline.setAttribute('fill', 'none');
  outline.setAttribute('stroke', '#115e59');
  outline.setAttribute('stroke-opacity', '0.85');
  outline.setAttribute('stroke-width', '1.5');
  outline.setAttribute('vector-effect', 'non-scaling-stroke');
  site.append(outline);
  return L.svgOverlay(svg, bounds, { interactive: false });
}
